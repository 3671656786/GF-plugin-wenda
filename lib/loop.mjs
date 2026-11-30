/* ============================================================
 * lib/loop.mjs —— 本群循环任务引擎（v1.4.3）
 * ------------------------------------------------------------
 * 职责：存储、调度、恢复循环任务；发送走插件传入的回调（主动消息）。
 * 设计要点：
 *  · 每组任务独立存 <dataPath>/问答系统/循环任务/<群openid>.json
 *  · 任务 ID = 数组下标 + 1，删除后自动补位（保证 ID 连续唯一）
 *  · 轮次：按 ID 升序逐条执行；每条任务「间隔」= 上一条消息到本条消息的秒数
 *  · 一轮结束（全部任务发完）后，等待「组间隔」秒再开下一轮
 *  · 用「下次执行时间戳」落盘，重载后按剩余时间恢复，不补发错过的轮次
 *  · 主动消息回调由 index.mjs 提供，引擎不直接触碰 ctx.actions.call
 * ============================================================ */
import fs from 'node:fs';
import path from 'node:path';

const 目录名 = '问答系统';
const 子目录 = '循环任务';
const 默认组间隔 = 60;
// 官方文档：个人/企业认证 Bot 维度 60/qpm，但单关系维度仍为 20/qpm（≈每 3 秒 1 条），
// 且每群每天最多 1000 条。循环任务瓶颈在单关系维度，认证不会放宽，故最小间隔固定 3 秒。
const 最小间隔 = 3;
const 最大间隔 = 9999;

function 群文件(n, gid) {
  const 根 = String(n?.dataPath || '').trim();
  if (!根) return '';
  const 群 = String(gid || '').trim().replace(/[\\/:*?"<>|]/g, '_') || 'unknown';
  return path.join(根, 目录名, 子目录, `${群}.json`);
}

export function 读组(n, gid) {
  const p = 群文件(n, gid);
  if (!p || !fs.existsSync(p)) return null;
  try {
    const o = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!o || typeof o !== 'object') return null;
    return {
      开启: !!o.开启,
      通知: !!o.通知,
      组间隔: Number(o.组间隔) >= 1 && Number(o.组间隔) <= 最大间隔 ? Number(o.组间隔) : 默认组间隔,
      任务: Array.isArray(o.任务) ? o.任务.filter((x) => x && typeof x === 'object') : [],
      游标: Number.isInteger(o.游标) && o.游标 >= 0 ? o.游标 : 0,
      下次: Number(o.下次) || 0,
      创建者: String(o.创建者 || ''),
      优先用户: String(o.优先用户 || ''),
    };
  } catch { return null; }
}

export function 写组(n, gid, 组) {
  const p = 群文件(n, gid);
  if (!p) return false;
  try {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, `${JSON.stringify(组, null, 2)}\n`, 'utf8');
    return true;
  } catch { return false; }
}

export function 删组(n, gid) {
  const p = 群文件(n, gid);
  if (!p || !fs.existsSync(p)) return false;
  try { fs.unlinkSync(p); return true; } catch { return false; }
}

export function 全群列表(n) {
  const 目 = path.join(String(n?.dataPath || '').trim(), 目录名, 子目录);
  if (!fs.existsSync(目)) return [];
  try {
    return fs.readdirSync(目).filter((f) => /\.json$/i.test(f)).map((f) => f.replace(/\.json$/i, ''));
  } catch { return []; }
}

export function 校验间隔(秒, { 允许零 = false } = {}) {
  const v = Number(秒);
  if (!Number.isFinite(v) || !Number.isInteger(v)) return { ok: false, reason: '间隔需为整数秒' };
  if (允许零 && v === 0) return { ok: true, value: 0 };
  if (v < 最小间隔 || v > 最大间隔) return { ok: false, reason: `间隔需为 **${最小间隔}–${最大间隔}** 的整数秒` };
  return { ok: true, value: v };
}

/** 任务条目：{ id, 间隔, 内容, mention } —— id 即下标+1，删除后自动补位 */
export function 加任务(组, 间隔秒, 内容, mention = '') {
  const 任 = { 间隔: 间隔秒, 内容: String(内容 ?? ''), mention: String(mention ?? '') };
  组.任务.push(任);
  组.游标 = 0;
  return 组.任务.length;
}

export function 删任务(组, id) {
  const i = Number(id) - 1;
  if (!Number.isInteger(i) || i < 0 || i >= 组.任务.length) return false;
  组.任务.splice(i, 1);
  if (组.游标 >= 组.任务.length) 组.游标 = 0;
  return true;
}

export function 设任务(组, id, 字段, 值) {
  const i = Number(id) - 1;
  if (!Number.isInteger(i) || i < 0 || i >= 组.任务.length) return false;
  组.任务[i][字段] = 值;
  return true;
}

/** 计算下一次执行的绝对时间戳（毫秒） */
export function 下次时间(组, now = Date.now()) {
  if (!组.任务.length) return 0;
  // 游标 0 且刚开轮：从「组间隔」起算；其余任务按本任务的「间隔」起算
  const 秒 = 组.游标 === 0 ? 组.组间隔 : (组.任务[组.游标]?.间隔 || 最小间隔);
  return now + 秒 * 1000;
}

/* ------------------------------------------------------------ 调度器 */
const 定时器 = new Map(); // gid -> { handle, ctx }
let 发送器 = null;        // async (ctx, gid, 任务, 组) => void
let 记录器 = null;

export function 配置({ 发送, 日志 } = {}) {
  if (typeof 发送 === 'function') 发送器 = 发送;
  if (typeof 日志 === 'function') 记录器 = 日志;
}

function 清(gid) {
  const t = 定时器.get(gid);
  if (t && t.handle) { try { clearTimeout(t.handle); } catch {} }
  定时器.delete(gid);
}

export function 停止(n, gid) { 清(gid); }

export function 停止全部() { for (const gid of [...定时器.keys()]) 清(gid); }

/** 安排下一个 tick；ctx 必须传入（定时器回调里要用） */
export function 安排(n, gid) {
  清(gid);
  const 组 = 读组(n, gid);
  if (!组 || !组.开启 || !组.任务.length || !组.下次) return;
  const 延迟 = Math.max(0, 组.下次 - Date.now());
  const handle = setTimeout(() => {
    定时器.delete(gid);
    推进(n, gid).catch((e) => 记录器?.(`[GF_qa] 循环任务推进失败 ${gid}: ${e?.message || e}`));
  }, 延迟);
  handle.unref?.();
  定时器.set(gid, { handle, ctx: n });
}

/** 推进一条：发当前任务 → 游标+1 → 落下次时间 → 再安排 */
export async function 推进(n, gid) {
  const 组 = 读组(n, gid);
  if (!组 || !组.开启 || !组.任务.length) return;
  const 任 = 组.任务[组.游标];
  if (!任) { 组.游标 = 0; 写组(n, gid, 组); return 安排(n, gid); }
  if (typeof 发送器 === 'function') {
    try { await 发送器(n, gid, 任, 组); }
    catch (e) { 记录器?.(`[GF_qa] 循环任务发送失败 ${gid}: ${e?.message || e}`); }
  }
  组.游标 += 1;
  if (组.游标 >= 组.任务.length) 组.游标 = 0;
  组.下次 = 下次时间(组, Date.now());
  写组(n, gid, 组);
  安排(n, gid);
}

/** 开轮：重置游标，立即或按首任务间隔发第一条 */
export function 开轮(n, gid, { 立即 = true } = {}) {
  const 组 = 读组(n, gid);
  if (!组 || !组.任务.length) return false;
  组.游标 = 0;
  组.下次 = 立即 ? Date.now() : 下次时间(组, Date.now());
  写组(n, gid, 组);
  安排(n, gid);
  return true;
}

/** 重载恢复：扫描全部开启的组，按剩余时间继续（不补发错过的轮次） */
export function 恢复(n) {
  let 数量 = 0;
  for (const gid of 全群列表(n)) {
    const 组 = 读组(n, gid);
    if (!组 || !组.开启 || !组.任务.length) continue;
    if (!组.下次 || 组.下次 < Date.now() - 5 * 60 * 1000) 组.下次 = Date.now() + 最小间隔 * 1000;
    写组(n, gid, 组);
    安排(n, gid);
    数量 += 1;
  }
  return 数量;
}

export const 限制 = { 最小间隔, 最大间隔, 默认组间隔 };
