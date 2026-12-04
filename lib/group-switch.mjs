/* ============================================================
 * lib/group-switch.mjs —— 问答系统「群总开关」（v1.5.7）
 * ------------------------------------------------------------
 * 需求：主人可关闭指定群使用问答系统；关闭后该群完全静默——
 *      菜单、问答、所有指令一律不输出任何消息（比板块开关更彻底）。
 * 权限：仅主人（固定操作者 + masters），由 index.mjs 的 P() 校验；
 *      本模块只负责存取，不做权限判断。
 * 存储：<dataPath>/问答系统/群开关.json
 *      { "<群openid>": true }  —— 只记录「已关闭」的群，未出现 = 开启
 *      true = 关闭（与板块开关的 false=关相反，这里语义更直观）。
 * 默认全开、本群隔离、只写 dataPath。
 * ============================================================ */
import fs from 'node:fs';
import path from 'node:path';

function 文件(n) {
  const 根 = String(n?.dataPath || '').trim();
  if (!根) return '';
  return path.join(根, '问答系统', '群开关.json');
}

/** 群号清洗：只做路径安全化，保留可读的群 openid；空值归 unknown */
export function 洗群(gid) {
  return String(gid ?? '').trim().replace(/[\\/:*?"<>|]/g, '_').slice(0, 120) || 'unknown';
}

export function 读(n) {
  const p = 文件(n);
  if (!p || !fs.existsSync(p)) return {};
  try {
    const o = JSON.parse(fs.readFileSync(p, 'utf8'));
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch { return {}; }
}

function 写(n, o) {
  const p = 文件(n);
  if (!p) return false;
  try {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, `${JSON.stringify(o, null, 2)}\n`, 'utf8');
    return true;
  } catch { return false; }
}

/** 是否关闭（默认 false = 开启） */
export function 已关(n, gid) {
  return 读(n)[洗群(gid)] === true;
}

/** 关闭指定群（幂等） */
export function 关(n, gid) {
  const o = 读(n);
  o[洗群(gid)] = true;
  return 写(n, o);
}

/** 开启指定群：删除记录（幂等） */
export function 开(n, gid) {
  const o = 读(n);
  delete o[洗群(gid)];
  return 写(n, o);
}

/** 已关闭的群号列表 */
export function 关闭列表(n) {
  const o = 读(n);
  return Object.keys(o).filter((k) => o[k] === true);
}
