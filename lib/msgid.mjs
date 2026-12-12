/* ============================================================
 * lib/msgid.mjs —— 群内消息 ID 缓存 + 被动回复选择器（v1.4.4）
 * ------------------------------------------------------------
 * 背景：官方「群消息（全量模式）」GROUP_MESSAGE_CREATE 的事件体 id
 *       「可用于被动回复和撤回」，开启「接收所有消息」后每群每条消息都会推送。
 *       被动回复限制：60 分钟有效、每条消息最多 5 次（管理员 50 次）。
 *
 * 职责：
 *   1. 缓存每个群最近收到的消息 { id, openid, 时间, 已用次数, 管理员 }
 *   2. 循环任务发送时按策略挑一条可用的 msg_id：
 *      · 设了「优先用户」→ 先取该用户最近一条；没有可用则找其他用户；再没有才回退主动
 *      · 未设置 → 按最新优先挑一条（v1.5.4 起，此前为随机）
 *   3. 无可用（无缓存 / 过期 / 超限）→ 返回 null，由调用方回退主动消息
 * 存储：内存（重启即失效，被动 msg_id 本身也只在 60 分钟内有效）
 * ============================================================ */
const 有效期 = 60 * 60 * 1000;
const 上限普通 = 5;
const 上限管理员 = 50;
const 每群上限 = 100;
let 插入序号 = 0;

/** 群 openid -> [{ id, openid, 时间, 序, 已用, 上限 }] */
const 缓存 = new Map();

export function 记录(n, 事件) {
  const 群 = String(事件?.group_openid ?? '').trim();
  const id = String(事件?.id ?? '').trim();
  if (!群 || !id) return;
  const 人 = String(事件?.author?.member_openid || 事件?.author?.id || '').trim();
  const 角色 = String(事件?.author?.member_role || '').trim();
  const 上限 = (角色 === 'owner' || 角色 === 'admin') ? 上限管理员 : 上限普通;
  清过期(群); // v1.5.4：写入前先剔除过期条目，避免缓存里堆积死数据
  const 列 = 缓存.get(群) || [];
  const 旧 = 列.find((x) => x.id === id);
  if (旧) { 旧.时间 = Date.now(); 缓存.set(群, 列); return; }
  列.push({ id, openid: 人, 时间: Date.now(), 序: ++插入序号, 已用: 0, 上限 });
  while (列.length > 每群上限) 列.shift();
  缓存.set(群, 列);
}

function 可用(x) {
  return x && x.id && Date.now() - x.时间 < 有效期 && x.已用 < x.上限;
}

/** v1.5.4：把某群过期条目真正从缓存删除（此前只是 filter 跳过，内存里一直留着） */
function 清过期(群) {
  const 列 = 缓存.get(群);
  if (!列 || !列.length) return;
  const 活 = 列.filter((x) => x.id && Date.now() - x.时间 < 有效期 && x.已用 < x.上限);
  if (活.length !== 列.length) 缓存.set(群, 活);
}

// 一律按「最新优先」排序：时间降序，同时间按插入序号降序
function 按最新(列) { return [...列].sort((a, b) => (b.时间 - a.时间) || (b.序 - a.序)); }

/** 挑选一条可用的 msg_id 并占用一次；返回 { id, seq } 或 null。
 *  参数「随机」自 v1.5.4 起已弃用（改为最新优先），保留仅为兼容旧调用签名。 */
export function 选取(群, 优先openid = '', 随机 = Math.random) {
  const gid = String(群 ?? '').trim();
  清过期(gid);
  const 列 = (缓存.get(gid) || []).filter(可用);
  if (!列.length) return null;
  const 优 = String(优先openid ?? '').trim();
  let 选;
  if (优) {
    // 优先用户最新一条；没有可用则退而找其他用户的最新一条；都没有才回退主动
    选 = 按最新(列.filter((x) => x.openid === 优))[0] || 按最新(列)[0];
  } else {
    // v1.5.4：无优先用户也按最新优先（此前随机）
    选 = 按最新(列)[0];
  }
  if (!选 || !可用(选)) return null;
  // v1.5.4：占用一次即「可回复次数 -1」（已用 +1，统计里的 上限-已用 实时递减）
  选.已用 += 1;
  return { id: 选.id, seq: 选.已用 };
}

/** 清理某群 / 全部过期缓存 */
export function 清理(群) {
  if (群) 缓存.delete(String(群));
  else for (const [gid, 列] of [...缓存]) 缓存.set(gid, 列.filter(可用));
}

export function 统计(群, openid = '') {
  const gid = String(群 ?? '').trim();
  清过期(gid); // v1.5.4：统计前先剔除过期条目
  const 群列 = (缓存.get(gid) || []).filter(可用);
  const 人 = String(openid ?? '').trim();
  // v1.5.1：传 openid 时只统计该用户在本群的可用消息（此前无论传不传都是全群合计，
  // 设置优先用户后显示「可用缓存 X 条」是全群口径，误导）
  const 列 = 人 ? 群列.filter((x) => x.openid === 人) : 群列;
  const 全群总数 = 群列.length;
  const 全群可回复 = 群列.reduce((s, x) => s + (x.上限 - x.已用), 0);
  const 总数 = 列.length;
  const 可回复 = 列.reduce((s, x) => s + (x.上限 - x.已用), 0);
  // v1.5.4：非优先用户 = 全群 - 优先用户（优先用户无可用时会退而用他们）
  return {
    总数,
    可回复,
    全群总数,
    全群可回复,
    非优先总数: 全群总数 - 总数,
    非优先可回复: 全群可回复 - 可回复,
  };
}

export const 限制 = { 有效期, 上限普通, 上限管理员, 每群上限 };
