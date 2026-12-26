/* ============================================================
 * lib/section.mjs —— 问答系统板块独立开关（v1.4.6）
 * ------------------------------------------------------------
 * 口径：只针对「问答类」四个板块——本群问答、本群延迟问答、全局问答、私聊问答；
 *      本群隔离、数据存 dataPath、默认全开。
 *      权限：本群问答 / 本群延迟问答 = 主人 + 群主 + 管理员；
 *            全局问答 / 私聊问答 = 仅主人（在 index.mjs 校验）。
 * 存储：<dataPath>/问答系统/板块开关/<群openid>.json  { 板块键: false }
 *      只记录「关闭」的板块，未出现 = 开。
 * ============================================================ */
import fs from 'node:fs';
import path from 'node:path';

// 只给问答与延迟问答加开关
export const 板块表 = [
  { 键: '本群问答', 别: ['本群问答'], 仅主人: false },
  { 键: '本群延迟问答', 别: ['本群延迟问答', '本群延时问答', '延迟问答', '延时问答'], 仅主人: false },
  { 键: '自由问答', 别: ['自由问答'], 仅主人: false },
  { 键: '全局问答', 别: ['全局问答'], 仅主人: true },
  { 键: '私聊问答', 别: ['私聊问答'], 仅主人: true },
];

function 群文件(n, gid) {
  const 根 = String(n?.dataPath || '').trim();
  if (!根) return '';
  const 群 = String(gid || '').trim().replace(/[\\/:*?"<>|]/g, '_') || 'unknown';
  return path.join(根, '问答系统', '板块开关', `${群}.json`);
}

export function 读(n, gid) {
  const p = 群文件(n, gid);
  if (!p || !fs.existsSync(p)) return {};
  try {
    const o = JSON.parse(fs.readFileSync(p, 'utf8'));
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch { return {}; }
}

function 写(n, gid, o) {
  const p = 群文件(n, gid);
  if (!p) return false;
  try { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, `${JSON.stringify(o, null, 2)}\n`, 'utf8'); return true; }
  catch { return false; }
}

/** 归一化板块名到标准键 */
export function 归一(名) {
  const s = String(名 ?? '').trim().toLowerCase();
  if (!s) return null;
  for (const b of 板块表) if (b.别.some((x) => x.toLowerCase() === s) || b.键.toLowerCase() === s) return b.键;
  return null;
}

export function 开(n, gid, 键) { const o = 读(n, gid); delete o[键]; return 写(n, gid, o); }
export function 关(n, gid, 键) { const o = 读(n, gid); o[键] = false; return 写(n, gid, o); }
export function 是否开(n, gid, 键) { return 读(n, gid)[键] !== false; }
/** 群级布尔开关读写：支持任意默认值（默认开的开关用 true，默认关的用 false） */
export function 读值(n, gid, 键, 默认 = true) { const o = 读(n, gid); return 键 in o ? o[键] !== false : !!默认; }
export function 设置(n, gid, 键, 值) { const o = 读(n, gid); o[键] = !!值; return 写(n, gid, o); }
export function 状态(n, gid) { const o = 读(n, gid); return 板块表.map((b) => ({ 键: b.键, 开: o[b.键] !== false, 仅主人: b.仅主人 })); }
export function 是仅主人(键) { const b = 板块表.find((x) => x.键 === 键); return !!(b && b.仅主人); }
