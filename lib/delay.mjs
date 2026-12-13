/* ============================================================
 * lib/delay.mjs —— 落盘延时队列（v1.4.8）
 * ------------------------------------------------------------
 * 背景：宿主对 plugin_onmessage 有 30 秒硬超时（实测 30002ms 放弃等待）。
 *      原实现在事件处理里 await setTimeout 等首延迟/答案间隔，多答案最坏
 *      60 + 4×60 = 300 秒，必然触发超时警告。
 *
 * 方案：延时问答入队后立即返回，等待与发送放到后台定时器：
 *   · 每条任务落盘 <dataPath>/问答系统/延时队列/<id>.json
 *   · 定时器按「发送时间」绝对值触发，发一条更新一次盘
 *   · 重载后 恢复() 重新排程；msg_id 清空 → 回退主动消息（被动凭据重启后不可靠）
 *   · 保持现有上限（首延迟/间隔 60 秒 / 60000 毫秒），不改动用户配置
 * ============================================================ */
import fs from 'node:fs';
import path from 'node:path';

// 跨平台：用分段 path.join 而非硬编码 '问答系统/延时队列'，
// 避免 Windows 上生成 C:\data\问答系统/延时队列 这种混合分隔符（Node 虽能处理，但不规范）。
const 定时器 = new Map(); // id -> handle

function 队根(n) { return path.join(String(n?.dataPath || '').trim(), '问答系统', '延时队列'); }
function 队文件(n, id) { return path.join(队根(n), `${String(id).replace(/[^\w-]/g, '')}.json`); }

export function 全部(n) {
  const 根 = 队根(n);
  if (!fs.existsSync(根)) return [];
  try { return fs.readdirSync(根).filter((f) => /\.json$/i.test(f)).map((f) => f.replace(/\.json$/i, '')); }
  catch { return []; }
}

export function 读(n, id) {
  const p = 队文件(n, id);
  if (!p || !fs.existsSync(p)) return null;
  try {
    const o = JSON.parse(fs.readFileSync(p, 'utf8'));
    return o && typeof o === 'object' && Array.isArray(o.条目) ? o : null;
  } catch { return null; }
}

export function 写(n, id, o) {
  const p = 队文件(n, id);
  if (!p) return false;
  try { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, `${JSON.stringify(o, null, 2)}\n`, 'utf8'); return true; }
  catch { return false; }
}

export function 删(n, id) {
  const p = 队文件(n, id);
  if (!p || !fs.existsSync(p)) return false;
  try { fs.unlinkSync(p); return true; } catch { return false; }
}

let 发送器 = null, 记录器 = null;
export function 配置({ 发送, 日志 } = {}) {
  if (typeof 发送 === 'function') 发送器 = 发送;
  if (typeof 日志 === 'function') 记录器 = 日志;
}

function 停(id) {
  const h = 定时器.get(id);
  if (h) { try { clearTimeout(h); } catch {} 定时器.delete(id); }
}

/** 入队：立即写盘并排程，不阻塞调用方 */
export function 入队(n, 任务) {
  const id = `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const o = { ...任务, id, 下一条: 0 };
  写(n, id, o);
  排(n, id);
  return id;
}

function 排(n, id) {
  停(id);
  const o = 读(n, id);
  if (!o) return;
  if (o.下一条 >= o.条目.length) { 删(n, id); return; }
  const 条 = o.条目[o.下一条];
  const 延迟 = Math.max(0, Number(条.发送时间 || 0) - Date.now());
  const h = setTimeout(() => {
    定时器.delete(id);
    执行(n, id).catch((e) => 记录器?.(`[GF_qa] 延时队列执行失败 ${id}: ${e?.message || e}`));
  }, 延迟);
  h.unref?.(); // 不阻止进程退出，测试友好
  定时器.set(id, h);
}

async function 执行(n, id) {
  const o = 读(n, id);
  if (!o) return;
  const 条 = o.条目[o.下一条];
  if (!条) { 删(n, id); return; }
  const 目标 = { scope: o.scope, group_openid: o.group_openid, user_openid: o.user_openid };
  if (o.msg_id) 目标.msg_id = o.msg_id;
  目标.next_msg_seq = 条.序号 || (o.下一条 + 1);
  try {
    if (发送器) await 发送器(n, 目标, 条.片段 || [], o.prefix || '', Number(o.撤回秒) || 0);
  } catch (e) { 记录器?.(`[GF_qa] 延时条目发送失败 ${id}: ${e?.message || e}`); }
  const 最新 = 读(n, id);
  if (!最新) return;
  最新.下一条 += 1;
  if (最新.下一条 >= 最新.条目.length) 删(n, id);
  else { 写(n, id, 最新); 排(n, id); }
}

/** 重载恢复：重新排程未发条目；msg_id 清空 → 回退主动 */
export function 恢复(n) {
  let 数 = 0;
  for (const id of 全部(n)) {
    const o = 读(n, id);
    if (!o) continue;
    o.msg_id = ''; // 重启后被动回复凭据不可靠，回退主动消息
    写(n, id, o);
    排(n, id);
    数 += 1;
  }
  return 数;
}

export function 停止全部() { for (const id of [...定时器.keys()]) 停(id); }
