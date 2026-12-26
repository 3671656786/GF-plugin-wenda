import ln from "node:crypto";
import w from "node:fs";
import d from "node:path";
import {
  仓库 as 更新仓库, 插件ID as 更新插件ID, 下载源表 as 更新下载源表,
  取源 as 取更新源, 比较版本 as 比较更新版本, 查发布 as 查最新发布,
  读更新配置 as 读更新设置, 写更新配置 as 写更新设置, 读包版本 as 读本地版本,
  解析安装源目录, 执行更新, 当前版本 as 运行时版本
} from "./lib/update.mjs";
import { 注册网页后台, 读GitHub令牌 } from "./lib/web-console.mjs";
import {
  读组 as 循环读组, 写组 as 循环写组, 删组 as 循环删组, 全群列表 as 循环全群,
  校验间隔 as 循环校验间隔, 加任务 as 循环加任务, 删任务 as 循环删任务, 设任务 as 循环设任务,
  下次时间 as 循环下次时间, 配置 as 循环配置, 安排 as 循环安排, 停止 as 循环停止,
  停止全部 as 循环停止全部, 开轮 as 循环开轮, 推进 as 循环推进, 恢复 as 循环恢复, 限制 as 循环限制
} from "./lib/loop.mjs";
import {
  记录 as 消息记录, 选取 as 消息选取, 清理 as 消息清理, 统计 as 消息统计
} from "./lib/msgid.mjs";
import {
  板块表 as 板块列表, 归一 as 板块归一, 开 as 板块开, 关 as 板块关,
  是否开 as 板块是否开, 状态 as 板块状态, 是仅主人 as 板块仅主人,
  读值 as 板块读值, 设置 as 板块设置
} from "./lib/section.mjs";
import {
  入队 as 延时入队, 配置 as 延时配置, 恢复 as 延时恢复, 停止全部 as 延时停止
} from "./lib/delay.mjs";
import {
  已关 as 群已关, 关 as 群关, 开 as 群开, 关闭列表 as 群关闭列表
} from "./lib/group-switch.mjs";

function R(n) { return String(n ?? "").trim(); }

// 版本号从磁盘 package.json 回读，避免硬编码常量报出编译时的旧版本
function 本插件版本(n) {
  try {
    const dir = String(n?.pluginPath || "").trim();
    if (dir) {
      const v = R(JSON.parse(w.readFileSync(d.join(dir, "package.json"), "utf8")).version);
      if (v) return v;
    }
  } catch {}
  try { return R(JSON.parse(w.readFileSync(new URL("./package.json", import.meta.url), "utf8")).version); } catch {}
  return "1.8.0";
}

function getConfig(n) {
  const e = R(n.configPath);
  if (!e || !w.existsSync(e)) return {};
  try { return JSON.parse(w.readFileSync(e, "utf-8")); } catch { return {}; }
}

function saveConfig(n, updater) {
  const e = R(n.configPath);
  if (!e) return false;
  try {
    const config = getConfig(n);
    updater(config);
    w.writeFileSync(e, JSON.stringify(config, null, 2), "utf-8");
    return true;
  } catch { return false; }
}

function Tn(n) {
  const config = getConfig(n);
  return R(config?.ownerOpenId) || "6E0B188704AC0611617425B687DB9034";
}

function getMasters(n) {
  const config = getConfig(n);
  return Array.isArray(config.masters) ? config.masters.filter(Boolean) : [];
}

function getBotOpenId(n) {
  const config = getConfig(n);
  if (config?.botOpenId) return R(config.botOpenId);
  try {
    return R(n?.account?.openid || n?.robot?.openid || n?.botOpenId || n?.selfOpenId || "");
  } catch { return ""; }
}

function getAtReplySetting(n, t) {
  const config = getConfig(n);
  if (t.scope === "group") {
    if (config.replyAtGroups && config.replyAtGroups[t.group_openid] !== undefined) {
      return config.replyAtGroups[t.group_openid];
    }
    return config.replyAtGlobal !== false;
  }
  if (config.replyAtPrivate !== undefined) return config.replyAtPrivate;
  return config.replyAtGlobal !== false;
}

function setAtReplySetting(n, t, val) {
  return saveConfig(n, (config) => {
    if (t.scope === "group") {
      if (!config.replyAtGroups) config.replyAtGroups = {};
      config.replyAtGroups[t.group_openid] = val;
    } else {
      config.replyAtPrivate = val;
    }
  });
}

function j(n) {
  const e = n.author && typeof n.author == "object" ? n.author : {};
  return R(n.user_openid ?? n.group_member_openid ?? n.member_openid ?? n.op_member_openid ?? n.openid ?? e.user_openid ?? e.member_openid ?? e.union_openid ?? e.id);
}

function S(n) { return R(n.group_openid ?? n.group_open_id); }

function On(n) {
  const e = String(n ?? "").trim().toLowerCase();
  return e === "member" || e === "admin" || e === "owner" ? e : "";
}

function pn(n) {
  const e = n.author && typeof n.author == "object" ? n.author : {};
  return On(e.member_role ?? n.member_role);
}

const I = new Map();

function Gn(n, e, t, r) {
  const o = R(n), i = R(e);
  if (!o || !i) return;
  let s = I.get(o);
  s || (s = new Map(), I.set(o, s));
  const c = s.get(i);
  c !== t && (s.set(i, t), c && r?.info?.(`[GF_qa] 群身份变更 ${i} ${c}→${t}`));
}

function dn(n, e) {
  const t = R(n.t);
  if (t && t !== "GROUP_AT_MESSAGE_CREATE" && t !== "GROUP_MESSAGE_CREATE" && t !== "GROUP_MEMBER_ADD") return;
  const r = S(n), o = j(n), i = pn(n);
  !r || !o || !i || Gn(r, o, i, e);
}

function In(n) {
  const e = S(n), t = j(n);
  if (!e || !t) return;
  const r = I.get(e);
  r?.has(t) && (r.delete(t), r.size === 0 && I.delete(e));
}

function Un(n) {
  const e = pn(n);
  if (e) return e;
  const t = S(n), r = j(n);
  return !t || !r ? "" : I.get(t)?.get(r) || "";
}

/** v1.5.0：从用户 openid 反查其最近所在的群（群身份缓存 I: 群→用户→角色） */
function 查用户所在群(n, openid) {
  const r = R(openid);
  if (!r) return "";
  for (const [群, 成员表] of I) if (成员表?.get(r)) return 群;
  return "";
}

function isOwnerOnly(n, e) {
  const t = Tn(n), r = j(e);
  return !!t && !!r && t === r;
}

function P(n, e) {
  if (isOwnerOnly(n, e)) return true;
  const r = j(e);
  if (!r) return false;
  return getMasters(n).includes(r);
}

function Y(n, e) { return P(n, e); }

function B(n, e) {
  if (P(n, e)) return !0;
  const t = Un(e);
  return t === "owner" || t === "admin";
}

const J = "问答系统";

// 群总开关指令（v1.5.7）：仅作用于当前群，关闭后该群完全静默，仅主人可操作。
// 「开启本群使用」是关闭群里的唯一放行口令（恢复通道），否则关了再也开不了。
const CMD_关本群 = /^关闭本群使用$/;
const CMD_开本群 = /^开启本群使用$/;
const CMD_查群开关 = /^查看群开关$/;
// v1.6.0：取机器人自身 OpenID（主人可用），@机器人发这条即可拿到并填入配置
const CMD_机器人ID = /^(我的机器人ID|机器人openid|机器人ID|取机器人ID)$/i;
// v1.6.1：设置自身机器人 OpenID（仅主人），写入 config.botOpenId
const CMD_设置机器人ID = /^设置机器人ID[#\s]+(\S+)$/i;
// v1.6.0：模糊问答「是否处理有艾特的消息」开关（群级、默认开、群主/管理员可控）
const 键_模糊处理艾特 = "模糊问答处理艾特";
const CMD_关模糊艾特 = /^关闭模糊问答艾特$/;
const CMD_开模糊艾特 = /^开启模糊问答艾特$/;
const CMD_查模糊艾特 = /^查看模糊问答艾特$/;
// v1.7.9：复读开关（仅主人）+ 识别全量消息开关（主人/群主/管理员）+ 忽略问答子项
const 键_复读 = "复读功能";
const 键_识别全量消息 = "识别全量消息";
const 键_全量忽略问答 = "全量消息忽略问答";
const CMD_关复读 = /^关闭复读$/;
const CMD_开复读 = /^开启复读$/;
const CMD_查复读 = /^查看复读$/;
const CMD_关识别全量 = /^关闭识别全量消息$/;
const CMD_开识别全量 = /^开启识别全量消息$/;
const CMD_查识别全量 = /^查看识别全量消息$/;
const CMD_开忽略问答 = /^开启全量忽略问答$/;
const CMD_关忽略问答 = /^关闭全量忽略问答$/;

function Ln(n) { w.mkdirSync(d.dirname(n), { recursive: !0 }); }

function Q(n) {
  const e = String(n.dataPath || "").trim();
  if (e) return e;
  const t = String(n.pluginPath || "").trim();
  return t ? d.join(t, "data") : d.resolve("data");
}

function mn(n) {
  // v1.5.0：禁止 "." / ".." 作为目录名，防止网页 API 传 scope=".." 跳出问答系统目录
  return String(n ?? "").trim()
    .replace(/[\\/:*?"<>|]/g, "_")
    .replace(/\.\./g, "_")       // 连续点号 → 下划线，阻断路径穿越
    .replace(/^\.+|\.+$/g, "")   // 首尾点号去掉
    .slice(0, 120) || "unknown";
}

function k(n, e, t) { return d.join(Q(n), J, mn(e), `${t}.json`); }

function gn(n, e) { return d.join(Q(n), J, mn(e), "撤回时间.json"); }

function Z(n, e) {
  const t = A(gn(n, e)).seconds;
  if (t == null || t === "" || !/^\d+$/.test(t)) return 0;
  const r = Number(t);
  return !Number.isInteger(r) || r < 0 || r > 600 ? 0 : r;
}

function Dn(n, e, t) { U(gn(n, e), { seconds: String(t) }); }

function x(n) { return d.join(Q(n), J, "图片数据"); }

function V(n) { return d.join(x(n), "urls.json"); }

function z(n, e, t) {
  const r = d.basename(String(e || "").trim()), o = String(t || "").trim();
  if (!r || !/^https?:\/\//i.test(o)) return;
  const i = A(V(n));
  i[r] = o, U(V(n), i);
}

function Fn(n, e) {
  const t = d.basename(String(e || "").trim());
  return t && A(V(n))[t] || "";
}

function A(n) {
  try {
    if (!w.existsSync(n)) return {};
    const e = JSON.parse(w.readFileSync(n, "utf-8"));
    if (!e || typeof e != "object" || Array.isArray(e)) return {};
    const t = {};
    for (const [r, o] of Object.entries(e)) t[String(r)] = String(o ?? "");
    return t;
  } catch { return {}; }
}

function U(n, e) {
  Ln(n), w.writeFileSync(n, `${JSON.stringify(e, null, 2)}\n`, "utf-8");
}

function q(n, e) {
  return {
    精准: A(k(n, e, "精准")),
    模糊: A(k(n, e, "模糊")),
    自由: A(k(n, e, "自由")),
    延时精准: A(k(n, e, "延时精准")),
    延时模糊: A(k(n, e, "延时模糊")),
    延时毫秒精准: A(k(n, e, "延时毫秒精准")),
    延时毫秒模糊: A(k(n, e, "延时毫秒模糊"))
  };
}

function Bn(n, e, t, r) {
  const o = A(k(n, e, t));
  if (Object.prototype.hasOwnProperty.call(o, r)) return o[r];
}

/**
 * 查重（v1.5.0 修正）：只检查「会与当前问题同时生效」的范围——全局 + 当前范围。
 * 每个群是独立作用域：A 群设了「1」不应阻止 B 群也设「1」（v1.4.2 扫全部范围导致误报）。
 * 命中匹配顺序见 Ee()：先「全局」再当前范围，所以这两处重复才会造成命中错乱。
 * 返回 { 范围, 类型, 答案 } 或 null。
 */
function 查重问题(n, 问题, 当前范围, 当前类型) {
  const 词 = String(问题 ?? '');
  if (!词.trim()) return null;
  const 类型表 = ["精准", "模糊", "自由", "延时精准", "延时模糊", "延时毫秒精准", "延时毫秒模糊"];
  const 当前 = String(当前范围 ?? '').trim();
  let 范围表;
  if (当前 === "全局") {
    // 全局问答对所有范围生效，会遮蔽任何群的同名问答 → 必须查全部范围（含所有群）
    范围表 = ["全局", "私聊"];
    const 根目录 = d.join(Q(n), J);
    try {
      if (w.existsSync(根目录)) for (const f of w.readdirSync(根目录, { withFileTypes: true })) {
        if (f.isDirectory() && !["图片数据", "延时队列", "循环任务", "板块开关"].includes(f.name)) 范围表.push(f.name);
      }
    } catch { /* 读不到目录就只查内置范围 */ }
  } else {
    // 本群 / 私聊问答：只查会同时生效的「全局 + 当前范围」，其他群彼此隔离
    范围表 = ["全局", 当前].filter(Boolean);
  }
  for (const 范 of [...new Set(范围表)]) for (const 类 of 类型表) {
    const o = A(k(n, 范, 类));
    if (Object.prototype.hasOwnProperty.call(o, 词)) return { 范围: 范, 类型: 类, 答案: o[词] };
  }
  return null;
}

function 查重提示(命中) {
  return `问题「${F(命中.范围)} · ${命中.类型}」中已经存在完全相同的问题，不支持重复添加；如需修改请先删除原来的。`;
}

function qn(n, e, t, r, o) {
  const i = k(n, e, t), s = A(i);
  s[r] = o, U(i, s);
}

function Nn(n, e, t, r) {
  const o = k(n, e, t), i = A(o);
  return Object.prototype.hasOwnProperty.call(i, r) ? (delete i[r], U(o, i), !0) : !1;
}

function N(n, e, t) { U(k(n, e, t), {}); }

function zn(n, e) {
  N(n, "全局", e), N(n, "私聊", e);
  const t = d.join(Q(n), J);
  let r = 0;
  try {
    if (!w.existsSync(t)) return 0;
    // v1.5.0：排除插件自用子目录，避免被误当作群目录写入空问答文件
    const 非群目录 = ["全局", "私聊", "图片数据", "延时队列", "循环任务", "板块开关"];
    for (const o of w.readdirSync(t, { withFileTypes: !0 }))
      o.isDirectory() && !非群目录.includes(o.name) && (N(n, o.name, e), r += 1);
  } catch (o) { n.logger?.warn?.("[GF_qa] 清空全部扫描失败", o?.message || o); }
  return r;
}

function v(n) {
  const e = String(n ?? ""), t = [], r = /\[img:([^\]]+)\]/g;
  let o = 0, i;
  for (; (i = r.exec(e)) !== null; ) {
    i.index > o && t.push({ kind: "text", text: e.slice(o, i.index) });
    const s = String(i[1] || "").trim();
    s && t.push({ kind: "img", file: s }), o = r.lastIndex;
  }
  return o < e.length && t.push({ kind: "text", text: e.slice(o) }), t.length ? t : [{ kind: "text", text: e }];
}

function Hn(n, e = 80) {
  const t = String(n ?? "").replace(/\[img:[^\]]+\]/g, "[图片]").replace(/\s+/g, " ").trim();
  return t.length <= e ? t || "[图片]" : `${t.slice(0, e)}…`;
}

const hn = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.6261.95 Safari/537.36";

function Jn(n, e) { return { code: 0, msg: "success", data: { url: e, source: n } }; }

function K(n) { return { code: -1, msg: n }; }

function Qn() {
  const n = ln.randomBytes(16).toString("hex");
  return `${n.slice(0, 8)}-${n.slice(8, 12)}-4${n.slice(12, 15)}-${n.slice(16, 20)}-${n.slice(20, 32)}`;
}

function Wn(n) {
  const e = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let t = "";
  for (let r = 0; r < n; r++) t += e[Math.floor(Math.random() * e.length)];
  return t;
}

function on(n) {
  let e = Buffer.from(n, "utf8").toString("base64");
  const t = (e.match(/=/g) || []).length;
  e = e.replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "") + String(t);
  const r = Math.floor(e.length / 2);
  return e.slice(r) + e.slice(0, r);
}

function Yn(n) {
  return { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", webp: "image/webp" }[n.toLowerCase()] || "application/octet-stream";
}

async function Kn(n) {
  if (n.buffer && n.buffer.length > 0) {
    const e = n.filename || `upload_${Date.now()}.jpg`;
    return { buffer: n.buffer, filename: e };
  }
  if (n.filepath) {
    const e = d.isAbsolute(n.filepath) ? n.filepath : d.resolve(n.filepath);
    if (!w.existsSync(e)) throw new Error("文件不存在");
    const t = w.readFileSync(e), r = n.filename || d.basename(e);
    return { buffer: t, filename: r };
  }
  if (n.url) {
    const e = await fetch(n.url, { redirect: "follow", headers: { "User-Agent": hn, Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8" } });
    if (!e.ok) throw new Error(`下载图片失败 HTTP ${e.status}`);
    const t = await e.arrayBuffer(), r = Buffer.from(t);
    let o = n.filename || "upload.jpg";
    try { const a = new URL(n.url), u = d.basename(a.pathname); u && u.includes(".") && (o = u); } catch {}
    const i = String(e.headers.get("content-type") || "").split(";")[0].trim().toLowerCase(), c = { "image/png": "png", "image/gif": "gif", "image/jpeg": "jpg", "image/jpg": "jpg", "image/webp": "webp", "image/bmp": "bmp" }[i];
    return c && (o = `${String(o).replace(/\.[^.]+$/, "") || "upload"}.${c}`), { buffer: r, filename: o };
  }
  throw new Error("缺少图片内容（buffer / filepath / url）");
}

async function Xn(n, e) {
  const t = d.extname(e).replace(/^\./, "").toLowerCase();
  if (!["jpg", "jpeg", "png", "gif", "bmp"].includes(t)) throw new Error("58同城不支持该格式");
  const r = `58Anonymous${Qn()}`, o = { user_id: r, source: "14", im_token: r, client_version: "1.0", client_type: "pcweb", os_type: "Chrome", os_version: "122.0.6261.95", appid: "10140-mcs@jitmouQrcHs", extend_flag: "0", unread_index: "1", sdk_version: "6432", device_id: r, xxzl_smartid: "", id58: "CkwAd2e0U3tBNxbRAzQ2Ag==" };
  const i = on(new URLSearchParams(o).toString());
  const s = on(JSON.stringify({ sender_id: r, sender_source: 14, to_id: "10002", to_source: 100, file_suffixs: [t] }));
  const c = `https://im.58.com/msg/get_pic_upload_url?params=${encodeURIComponent(i)}&version=j1.0`;
  const u = await (await fetch(c, { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8", Origin: "https://ai.58.com", Referer: "https://ai.58.com/pc/", "User-Agent": hn }, body: s })).text();
  const f = JSON.parse(u);
  if (f?.error_code !== 0 || !f?.data?.upload_info?.[0]?.url) throw new Error(f?.error_msg || "58同城获取上传地址失败");
  const p = String(f.data.upload_info[0].url);
  const y = await fetch(p, { method: "PUT", headers: { "Content-Type": Yn(t) }, body: new Uint8Array(n) });
  if (!y.ok) throw new Error(`58同城上传失败 HTTP ${y.status}`);
  const g = "/nowater/im/", $ = p.indexOf(g);
  if ($ < 0) throw new Error("58同城上传地址解析失败");
  const M = p.slice($ + g.length).split("?")[0];
  return `https://pic${Math.floor(Math.random() * 8) + 1}.58cdn.com.cn/nowater/im/${M}`;
}

async function Vn(n, e) {
  const t = new FormData();
  t.append("name", e), t.append("uuid", `o_${Wn(27)}`), t.append("sign", String(Math.floor(Date.now() / 1e3))), t.append("file", new Blob([new Uint8Array(n)]), e);
  const o = await (await fetch("https://img.wnflb2023.com/application/upload.php", { method: "POST", body: t, headers: { Referer: "https://img.wnflb2023.com/" } })).json();
  if (o?.code === 200 && o?.url) return String(o.url);
  throw new Error(o?.message || "fuliba 上传失败");
}

async function Zn(n, e) {
  const t = new FormData();
  t.append("image", new Blob([new Uint8Array(n)]), e);
  const o = await (await fetch("https://imgdd.com/upload", { method: "POST", body: t, headers: { Referer: "https://imgdd.com/" } })).json();
  if (o?.url) return String(o.url);
  throw new Error(o?.message || "IMGDD 上传失败");
}

async function wn(n) {
  let e, t;
  try { ({ buffer: e, filename: t } = await Kn(n)); } catch (i) { return K(i instanceof Error ? i.message : String(i)); }
  if (e.length > 10 * 1024 * 1024) return K("文件最大10M");
  const r = [{ source: "cdn58", fn: () => Xn(e, t) }, { source: "pngcm", fn: () => Vn(e, t) }, { source: "imgdd", fn: () => Zn(e, t) }], o = [];
  for (const i of r) {
    try { const s = await i.fn(); return Jn(i.source, s); }
    catch (s) { o.push(`${i.source}: ${s instanceof Error ? s.message : String(s)}`); }
  }
  return K(o.join(" | ") || "全部图床上传失败");
}

function h(n) { return String(n ?? "").trim(); }

/* ============================================================
 * 耗时后缀（仿 GF-plugin-xjyl v3.3.24 实现，保持统计口径一致）
 *   响应用时 = 服务器处理用时（收到事件 → 完成回复），原口径不变
 *   回复耗时 = 端到端延时（QQ 消息发送 → 完成回复），含网络 + 排队
 * 起点登记见 标记请求开始()；两行均为灰色引用块，超 60 秒不显示。
 * ============================================================ */
let 本次请求开始 = 0;
let 本次消息发送 = 0;

function 标记请求开始(event) {
  const now = Date.now();
  本次请求开始 = now;
  本次消息发送 = 0;
  try {
    const d = (event && event.d) || {};
    const data = (event && event.data) || {};
    const 候选 = [event && event.timestamp, d.timestamp, data.timestamp];
    for (const v of 候选) {
      if (v === undefined || v === null || v === "") continue;
      let ms = 0;
      if (typeof v === "number" || /^\d+$/.test(String(v))) {
        const ts = Number(v);
        if (!Number.isFinite(ts) || ts <= 0) continue;
        ms = ts < 1e12 ? ts * 1000 : ts; // 秒 → 毫秒
      } else {
        const parsed = Date.parse(String(v));
        if (Number.isFinite(parsed)) ms = parsed;
      }
      // 只接受「距今 0 ~ 5 分钟」的时间，未来/过旧一律忽略
      if (ms && ms <= now + 2000 && now - ms <= 5 * 60 * 1000) { 本次消息发送 = ms; break; }
    }
  } catch { /* 解析异常 → 走兜底 */ }
  if (!本次消息发送) 本次消息发送 = 本次请求开始;
}

function 合法耗时(起点) {
  if (!起点) return null;
  const 差 = Date.now() - 起点;
  return Number.isFinite(差) && 差 >= 0 && 差 <= 60000 ? 差 : null;
}

function 耗时后缀() {
  const 用 = 合法耗时(本次请求开始);
  let 回 = 合法耗时(本次消息发送);
  if (回 === null && 用 !== null) 回 = 用;
  let s = "";
  if (用 !== null) s += "\n\n> 响应用时: " + 用 + "ms";
  if (回 !== null) s += "\n> 回复耗时: " + 回 + "ms";
  return s;
}

const _n = /<@!?([A-Za-z0-9_]+)>/g;

function xn(n) { return n.replace(_n, "").replace(/\s+/g, " ").trim(); }

/* 官方（bot.qq.com/.../text-chain.html）：@用户新语法 <qqbot-at-user id="" />，
   旧语法 <@userid> 标注「即将弃用」。两条都兼容生成。 */
function 艾特标签(openid) {
  const id = R(openid);
  return id ? `<qqbot-at-user id="${id}" />` : "";
}

/** 只剥掉消息开头的「@机器人」标记（官方：content 已去除机器人前缀，兼容个别宿主未去除）；
 *  正文里的 @其他用户标记保留，交给答案解析处理。首尾只去换行/制表，不压缩内部空格。 */
// v1.6.5：官方全量消息 GROUP_MESSAGE_CREATE 的 content **不去除 @机器人前缀**，且 @标记
// 可能出现在开头（带前导空格）、中间或末尾（如「问答系统<@机器人>」）。AT 事件则已去除。
// 旧正则要求标记在串首，导致结尾/带空格的 @ 剥不掉 → 指令全不匹配、没反应。
// 关键：只剥「@当前机器人自身」的标记，@其他人的标记必须保留（取被艾特者/答案艾特依赖它）。
const 开头机器人艾特 = /^[\s\u3000]*(?:<qqbot-at-user[^>]*>|<@!?[A-Za-z0-9_-]+>)[\s\u3000]*/i;

/** 从正文任意位置剥掉指向「当前机器人自身」的 @标记；保留 @其他人的标记。 */
function 剥自身艾特(文, n) {
  const 自身 = new Set();
  const 配 = R(getBotOpenId(n));
  if (配) 自身.add(配);
  for (const m of (Array.isArray(n?.mentions) ? n.mentions : [])) {
    if (m && m.is_you === true) { const id = R(m.member_openid || m.id || m.user_openid); if (id) 自身.add(id); }
  }
  if (!自身.size) return 文; // 不知道自身 ID → 不动，交回开头正则处理
  let 结果 = String(文 ?? "")
    .replace(/<qqbot-at-user[^>]*id=["']([^"']+)["'][^>]*>/gi, (全, id) => 自身.has(R(id)) ? "" : 全)
    .replace(/<@!?([A-Za-z0-9_-]+)>/g, (全, id) => 自身.has(R(id)) ? "" : 全);
  // 裸 @openid（无尖括号，个别客户端/引用场景）：仅当紧跟已知自身 ID 时剥掉，避免误伤 @普通用户名
  for (const id of 自身) 结果 = 结果.replace(new RegExp(`@${id.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}`, 'g'), "");
  return 结果;
}

function yn(n) {
  return 剥自身艾特(String(n.content ?? ""), n)
    .replace(开头机器人艾特, "")
    .replace(/^[\r\n]+|[\r\n]+$/g, "");
}

/**
 * 从答案和 event 里取真正的「被艾特者」OpenID。
 * 关键：必须排除机器人自身与触发者——否则「@机器人 添加…#答案#@某人」会把开头的 @机器人
 * 当成被艾特者（现象：命中后只 @机器人自己，不是答案里设置的人）。
 * 优先级：答案正文里的 @标记 → event.mentions[] → 剥掉机器人头后的正文。
 */
/** 仅正文模式：循环任务的@只认「任务内容里明确写的@」，不看 event.mentions 兜底——
 *  全量消息里 mentions 常带无关群友，会把他们误存进任务 mention，导致循环任务随机@群友。 */
function 取被艾特者(n, 答案文本 = '', 仅正文 = false) {
  const 排除 = new Set();
  const 配置机器人 = R(getConfig(n).botOpenId);
  if (配置机器人) 排除.add(配置机器人);
  // v1.6.8：@机器人自身标记可能出现在 content 任意位置（开头/末尾，全量消息不去前缀）。
  // 旧逻辑只排除串首的@，导致末尾的@机器人被当成「被艾特者」存进循环任务 mention。
  // 只排除「确认为机器人自身」的 ID（mentions.is_you / 配置 botOpenId），不能排除 content 里所有<@id>，
  // 否则正文里真正 @ 的人也会被吃掉。
  for (const m of (Array.isArray(n?.mentions) ? n.mentions : [])) {
    if (m && m.is_you === true) { const id = R(m.member_openid || m.id || m.user_openid); if (id) 排除.add(id); }
  }
  // 头ID 保留（兼容没有 is_you 的宿主）：串首@的那个也算机器人自身
  const 头 = String(n?.content ?? '').match(/^(?:<qqbot-at-user[^>]*id=["']([^"']+)["'][^>]*>|<@!?([A-Za-z0-9_-]+)>)/i);
  const 头ID = R((头 && (头[1] || 头[2])) || '');
  if (头ID) 排除.add(头ID);
  const 触发 = R((n?.author?.member_openid) || (n?.author?.user_openid) || j(n));
  if (触发) 排除.add(触发);

  const 结果 = [];
  const 收 = (id) => {
    id = R(id);
    if (id && !排除.has(id) && !结果.includes(id)) 结果.push(id);
  };
  const 收标记 = (文) => {
    const s = String(文 || '');
    for (const x of s.match(/<qqbot-at-user[^>]*id=["']([^"']+)["'][^>]*>/gi) || []) 收((x.match(/id=["']([^"']+)["']/i) || [])[1]);
    for (const x of s.match(/<@!?([A-Za-z0-9_-]+)>/g) || []) 收(x.replace(/<@!?|>/g, ''));
  };

  // ① 答案正文里 @ 了谁（最准确：直接对应「设置的答案」）
  收标记(答案文本);
  if (!仅正文) {
    // ② 官方 mentions[]（群聊用 member_openid）
    // v1.5.2：官方字段 bot=是否机器人、is_you=是否@的当前bot。
    // 只跳过 is_you（当前机器人自己）；其他官方机器人 bot=true 也应识别（用户 @ 别的机器人取 ID）。
    for (const m of (Array.isArray(n?.mentions) ? n.mentions : [])) {
      if (!m || m.is_you === true) continue;
      收(m.member_openid || m.user_openid || m.id || m.union_openid);
    }
    // ③ 兜底：剥掉开头机器人 @ 的正文，只看最后一个 # 之后的答案段
    if (!结果.length) {
      const 正 = String(n?.content ?? '').replace(开头机器人艾特, '');
      const i = 正.lastIndexOf('#');
      收标记(i >= 0 ? 正.slice(i + 1) : 正);
    }
  }
  return 结果;
}

/** 取消息里所有被艾特的用户（官方 mentions[]，排除当前机器人自己 is_you，其他机器人保留），含昵称 */
function 取被艾特详情(n) {
  const 列 = Array.isArray(n?.mentions) ? n.mentions : [];
  const 结果 = [], 见 = new Set();
  for (const m of 列) {
    // 官方文档：bot=是否机器人，is_you=是否@的当前bot。只排除当前 bot，其他机器人正常返回。
    if (!m || m.is_you === true) continue;
    const id = R(m.member_openid || m.user_openid || m.id || m.union_openid);
    if (!id || 见.has(id)) continue;
    见.add(id);
    结果.push({ id, 名: R(m.username || m.member_nickname || '') });
  }
  return 结果;
}

/**
 * v1.6.0：全量消息里判断「这条 @ 是不是发给本机器人的」。
 * 官方（group_at_message_create）：群@事件只推给被@的机器人；全量 GROUP_MESSAGE_CREATE
 * 则群里每个机器都会收到，mentions[] 里 bot=true 的条目即被@的机器人，is_you 表示是否当前 bot。
 * 规则（用户确认）：
 *   · @事件 GROUP_AT_MESSAGE_CREATE → 只推给被@者，一律处理。
 *   · 全量事件 mentions 里没有机器人 → 普通聊天/只@人，照常处理（多机器都回）。
 *   · 全量事件 @的就是我（is_you 或匹配已配置 botOpenId）→ 处理。
 *   · 全量事件 @的是别的机器人 → 完全静默（含菜单），避免抢答。
 *   · 未配置 botOpenId 且 is_you 缺失 → 无法判断，照常处理（维持现状，安全兜底）。
 * 返回 true=应处理，false=静默。
 */
/**
 * v1.6.0：判断消息是否带 @（官方 mentions[] 或正文里的 @标记）。
 * 用于「模糊问答是否处理有艾特的消息」开关；正文标记兜底兼容个别宿主未填 mentions。
 */
function 消息有艾特(e) {
  if (Array.isArray(e?.mentions) && e.mentions.length) return true;
  return /<qqbot-at-user\b|<@!?[A-Za-z0-9_-]+>/.test(String(e?.content ?? ""));
}

function 该我处理(n, e, t) {
  if (t.scope !== "group") return true;
  const 事件 = String(e?.t ?? "").toUpperCase();
  if (事件 === "GROUP_AT_MESSAGE_CREATE") return true; // @事件只推给被@机器人
  if (事件 !== "GROUP_MESSAGE_CREATE") return true;
  const 列 = Array.isArray(e?.mentions) ? e.mentions : [];
  const 机器人 = 列.filter((m) => m && m.bot === true);
  if (!机器人.length) return true; // 没@任何机器人 → 普通消息，照常处理
  if (机器人.some((m) => m.is_you === true)) return true; // 官方明确@的是当前bot
  const 我 = R(getBotOpenId(n));
  if (!我) return true; // 未配置自身ID → 无法判断，维持现状照常处理
  if (机器人.some((m) => R(m.member_openid || m.id || m.user_openid) === 我)) return true; // @的是我
  return false; // @的是别的机器人 → 静默
}

/** 剥掉答案正文里的官方艾特标记，其余字符（含内部空格）原样保留 */
function 剥艾特标记(文) {
  return String(文 ?? "")
    .replace(/<qqbot-at-user[^>]*>/gi, "")
    .replace(/<@!?[A-Za-z0-9_-]+>/g, "")
    // v1.6.6：答案里「#@openid」这种裸@（@标记前带#时客户端会渲染成裸@）剥不掉，
    // 导致「测试#@FBFFE…」原样显示成裸ID（用户截图「艾特不显示」）。连 # 一起剥，避免残留孤立的 #。
    .replace(/#@[A-Za-z0-9_-]{16,}/g, "")
    // 独立的裸 @openid（QQ openid 为 32 位十六进制）也剥掉，避免误伤 @普通用户名
    .replace(/@[A-Fa-f0-9]{32}\b/g, "");
}

/**
 * v1.5.9：把正文里残留的旧语法 <@openid> 升级为官方新语法 <qqbot-at-user id=""/>。
 * 官方文档（text-chain.html）：旧 <@userid> 即将弃用，群聊 @用户仅 markdown 生效。
 * 历史任务内容（尤其「设置循环内容」写入的旧标记）在发送前统一转换，避免原样显示成文本。
 */
function 升级艾特标记(文) {
  return String(文 ?? "").replace(/<@!?([A-Za-z0-9_-]+)>/g, (_, id) => 艾特标签(id));
}

function vn(n) { return xn(String(n.content ?? "")); }

// 指令前缀兼容：允许用 / 或 ／ 开头，例如 /问答系统、/添加精准问答#你好#你好呀
// 只去掉开头的 / 与空白，保留答案尾部的空格（原实现 .trim() 会把「#答案 」的尾部空格吃掉）
function stripSlash(n) { return String(n ?? "").replace(/^[\s\/／]+/, "").replace(/[\r\n]+$/g, ""); }

function ne(n) {
  const e = h(n.t);
  return e === "GROUP_AT_MESSAGE_CREATE" || e === "GROUP_MESSAGE_CREATE" || e === "C2C_MESSAGE_CREATE";
}

function ee(n) {
  const e = h(n.t), t = h(n.id);
  if (e === "GROUP_AT_MESSAGE_CREATE" || e === "GROUP_MESSAGE_CREATE") {
    const r = S(n);
    if (!r) throw new Error("缺少 group_openid");
    return { scope: "group", group_openid: r, msg_id: t || void 0 };
  }
  if (e === "C2C_MESSAGE_CREATE") {
    const r = j(n);
    if (!r) throw new Error("缺少 user_openid");
    return { scope: "c2c", user_openid: r, msg_id: t || void 0 };
  }
  throw new Error(`无法识别发送目标，事件类型: ${e || "未知"}`);
}

async function E(n, e, t = {}) {
  if (!n.actions?.call) throw new Error("GF_qa: 插件上下文未就绪");
  return n.actions.call(e, t, n.adapterName);
}

const te = 5;

function sn(n) { delete n.msg_id, delete n.event_id, delete n.next_msg_seq; }

function re(n) { return n.includes("被动回复") && n.includes("超过限制"); }

function oe(n) {
  if (n.scope === "group") {
    if (!n.group_openid) throw new Error("缺少 group_openid");
    return `/v2/groups/${n.group_openid}/messages`;
  }
  if (!n.user_openid) throw new Error("缺少 user_openid");
  return `/v2/users/${n.user_openid}/messages`;
}

function bn(n) {
  if (n.scope === "group") {
    if (!n.group_openid) throw new Error("缺少 group_openid");
    return `/v2/groups/${n.group_openid}`;
  }
  if (!n.user_openid) throw new Error("缺少 user_openid");
  return `/v2/users/${n.user_openid}`;
}

function nn(n, e) {
  if (e.scope === "group") {
    if (!e.group_openid) throw new Error("缺少 group_openid");
    n.group_openid = e.group_openid;
    return;
  }
  if (!e.user_openid) throw new Error("缺少 user_openid");
  n.openid = e.user_openid;
}

function ie(n) {
  if (!n.msg_id && !n.event_id) return;
  const e = n.next_msg_seq ?? 1;
  return n.next_msg_seq = e + 1, e;
}

function cn(n, e, t) {
  const r = { ...e };
  return nn(r, n), n.event_id ? r.event_id = n.event_id : n.msg_id && (r.msg_id = n.msg_id, t != null && (r.msg_seq = t)), r;
}

function se(n) { return !n.msg_id && !n.event_id ? !0 : (n.next_msg_seq ?? 1) > te; }

const ce = 3.5 * 1024 * 1024, ae = 10002432;

function D(n, e) { return ln.createHash(n).update(e).digest("hex"); }

async function ue(n, e, t) {
  const r = { file_type: 1, srv_send_msg: !1, file_data: t.toString("base64"), url: "" };
  nn(r, e);
  const o = bn(e), i = await E(n, `${o}/files`, r), s = h(i?.file_info);
  if (!s) throw new Error("富媒体上传未返回 file_info");
  return s;
}

async function fe(n, e, t, r) {
  const o = D("md5", t), i = D("sha1", t), s = D("md5", t.subarray(0, Math.min(t.length, ae))), c = bn(e), a = await E(n, `${c}/upload_prepare`, { file_type: 1, file_size: String(t.length), file_name: r, md5: o, sha1: i, md5_10m: s });
  const u = h(a?.upload_id);
  if (!u) throw new Error("upload_prepare 未返回 upload_id");
  const f = Array.isArray(a.parts) ? a.parts : [];
  if (!f.length) throw new Error("upload_prepare 未返回分片 parts");
  const p = Number(a.block_size) || 5 * 1024 * 1024, y = [...f].sort((m, b) => (typeof m.index == "number" ? m.index : 0) - (typeof b.index == "number" ? b.index : 0));
  let g = 0;
  for (const m of y) {
    const b = typeof m.index == "number" ? m.index : 0, rn = h(m.presigned_url);
    if (!rn) throw new Error(`分片 ${b} 缺少预签名 URL`);
    const Pn = Number(m.block_size) || Math.min(p, t.length - g), L = t.subarray(g, Math.min(g + Pn, t.length));
    g += L.length;
    const W = await fetch(rn, { method: "PUT", body: new Uint8Array(L) });
    if (!W.ok) { const Cn = await W.text().catch(() => ""); throw new Error(`分片 PUT 失败 ${W.status}: ${Cn.slice(0, 200)}`); }
    await E(n, `${c}/upload_part_finish`, { upload_id: u, part_index: b, block_size: String(L.length), md5: D("md5", L) });
  }
  const $ = { file_type: 1, srv_send_msg: !1, upload_id: u, file_name: r };
  nn($, e);
  const M = await E(n, `${c}/files`, $), C = h(M?.file_info);
  if (!C) throw new Error("分片合并未返回 file_info");
  return C;
}

function Sn(n, e) {
  const t = d.basename(h(e));
  if (!t) throw new Error("图片文件名为空");
  return d.join(x(n), t);
}

async function le(n, e, t) {
  if (!w.existsSync(t)) throw new Error(`本地图片不存在: ${t}`);
  const r = w.readFileSync(t);
  if (!r.length) throw new Error(`本地图片为空: ${t}`);
  const o = d.basename(t) || "image.png";
  if (r.length <= ce)
    try { return await ue(n, e, r); } catch (i) { n.logger?.warn?.("[GF_qa] file_data 上传失败，改分片:", i?.message || i); }
  return fe(n, e, r, o);
}

function $n(n, e = 96) {
  const t = String(n || "").trim();
  return t ? `![图#${e}px #${e}px](${t})` : "";
}

function pe(n) {
  try {
    const e = new URL(n).hostname.toLowerCase();
    return e.includes("qq.com") || e.includes("gtimg") || e.includes("qpic.cn") ? !1 : /^https?:\/\//i.test(n);
  } catch { return !1; }
}

async function En(n, e, t) {
  const r = Fn(n, e);
  if (r && pe(r)) return r;
  const o = Sn(n, e);
  if (w.existsSync(o)) {
    const s = await wn({ filepath: o, filename: d.basename(o) });
    if (s.code === 0 && s.data?.url) return z(n, e, s.data.url), s.data.url;
    n.logger?.warn?.("[GF_qa] 图床上传失败:", s.msg);
  }
  const i = String(r || "").trim();
  return /^https?:\/\//i.test(i) ? (r || z(n, e, i), i) : "";
}

async function An(n, e, t = 96) {
  const r = v(e);
  let o = "";
  for (const i of r) {
    if (i.kind === "text") { o += i.text; continue; }
    const s = await En(n, i.file);
    o += s ? `\n${$n(s, t)}\n` : " [图片] ";
  }
  return o.trim();
}

async function an(n, e, t, r) {
  const o = oe(e);
  // 纯文本（msg_type=0）：复读无艾特时用，content 原样发送，不加任何额外文字
  if (t.kind === "plain") return E(n, o, cn(e, { msg_type: 0, content: String(t.content ?? "") }, r));
  if (t.kind === "markdown") {
    const i = { content: "1", msg_type: 2, markdown: { content: t.content } };
    t.keyboard && (i.keyboard = { content: t.keyboard });
    return E(n, o, cn(e, i, r));
  }
  const i = await le(n, e, t.absPath);
  return E(n, o, cn(e, { msg_type: 7, media: { file_info: i } }, r));
}

async function Rn(n, e, t) {
  se(e) && (e.msg_id || e.event_id) && sn(e);
  const r = !!(e.msg_id || e.event_id), o = ie(e);
  try { return await an(n, e, t, o); }
  catch (i) {
    const s = i instanceof Error ? i.message : String(i);
    if (r && re(s)) return sn(e), n.logger?.warn?.("[GF_qa] 被动超限，改为主动重试:", s), an(n, e, t, void 0);
    throw i;
  }
}

async function G(n, e, t, r, 类型 = "markdown") {
  if (类型 === "plain") {
    // 复读无艾特：纯文本原样发送，不 trim、不加任何额外文字
    const 原 = String(t ?? "");
    return 原 ? Mn(await Rn(n, e, { kind: "plain", content: 原 })) : [];
  }
  const o = String(t ?? "").trim();
  return o ? Mn(await Rn(n, e, { kind: "markdown", content: o, keyboard: r })) : [];
}

/** 纯文本发送（msg_type=0），主动消息：不带 msg_id，循环任务用 */
async function G主动纯文本(n, e, t) {
  const o = String(t ?? "");
  if (!o) return [];
  const 目标 = { scope: e.scope, group_openid: e.group_openid, user_openid: e.user_openid };
  sn(目标); // 确保不带 msg_id / event_id → 主动消息
  return Mn(await Rn(n, 目标, { kind: "plain", content: o }));
}

/**
 * 循环任务发送：优先用缓存的 msg_id 被动回复（最新优先 / 优先用户，v1.5.4 起不再随机），不可用则回退主动。
 * 被动回复 60 分钟内、每条最多 5 次（管理员 50），官方全量模式事件 id 可用于被动回复。
 */
// v1.5.9：判断是否有艾特标签——必须用 \b 而非 "<qqbot-at-user "（后者漏判）；
// 两种语法都认，命中即走 Markdown（官方：群聊 @用户仅 markdown 生效）。
const 有艾特标签 = (文) => /<qqbot-at-user\b|<@!?[A-Za-z0-9_-]+>/.test(String(文 || ""));

async function G循环(n, gid, 文本, 优先用户 = '') {
  const 目标 = { scope: "group", group_openid: gid };
  // 兜底：外部传入的文本若仍含旧语法，统一升级，确保走 Markdown 且 @ 生效
  const 正文 = 升级艾特标记(文本);
  const 带艾特 = 有艾特标签(正文);
  const 命中 = 消息选取(gid, 优先用户);
  if (命中) {
    try {
      // 把 msg_id 放到目标上，cn() 才会写进请求体；msg_seq 用选取时占用的序号
      const 被动目标 = { ...目标, msg_id: 命中.id };
      // 无艾特用纯文本（msg_type=0），有艾特才用 Markdown（官方 text-chain）
      const 体 = 带艾特
        ? { content: "1", msg_type: 2, markdown: { content: 正文 } }
        : { content: 正文, msg_type: 0 };
      return await Mn(await E(n, oe(被动目标), cn(被动目标, 体, 命中.seq)));
    } catch (e) {
      n.logger?.warn?.("[GF_qa] 循环任务被动回复失败，回退主动:", e?.message || e);
    }
  }
  // 回退主动：纯文本优先（无艾特），有艾特标签则 Markdown
  return 带艾特 ? G主动MD(n, 目标, 正文) : G主动纯文本(n, 目标, 正文);
}

/** Markdown 主动消息（<qqbot-at-user> 艾特只在 Markdown 中生效，官方 text-chain 文档） */
async function G主动MD(n, e, t) {
  const o = String(t ?? "").trim();
  if (!o) return [];
  const 目标 = { scope: e.scope, group_openid: e.group_openid, user_openid: e.user_openid };
  sn(目标);
  return Mn(await Rn(n, 目标, { kind: "markdown", content: o }));
}

async function de(n, e, t) { return Mn(await Rn(n, e, { kind: "image", absPath: t })); }

function me(n) {
  if (!n || typeof n != "object") return "";
  const e = n, t = e.data && typeof e.data == "object" ? e.data : e;
  return h(t.id ?? t.msg_id ?? t.message_id ?? e.id ?? e.msg_id ?? "");
}

function Mn(n) {
  const e = me(n);
  return e ? [e] : [];
}

async function ge(n, e, t) {
  const r = h(t);
  if (!r) throw new Error("message_id 为空");
  if (e.scope === "group") {
    const i = h(e.group_openid);
    if (!i) throw new Error("缺少 group_openid");
    return E(n, `/v2/groups/${i}/messages/${r}`, { __method: "DELETE" });
  }
  const o = h(e.user_openid);
  if (!o) throw new Error("缺少 user_openid");
  return E(n, `/v2/users/${o}/messages/${r}`, { __method: "DELETE" });
}

const H = new Set();

function en(n, e, t, r) {
  const o = t.map(h).filter(Boolean);
  if (!o.length || !Number.isInteger(r) || r < 1 || r > 600) return;
  const i = { scope: e.scope, group_openid: e.group_openid, user_openid: e.user_openid };
  const s = setTimeout(() => {
    H.delete(s), (async () => {
      for (const c of o) try { await ge(n, i, c); } catch (a) { n.logger?.warn?.("[GF_qa] 撤回失败:", a?.message || a); }
    })();
  }, r * 1e3);
  H.add(s);
}

function he() { for (const n of H) clearTimeout(n); H.clear(); }

async function we(n, e, t, r) {
  let o = "";
  const i = [];
  for (const a of t) {
    if (a.kind === "text") { o += a.text; continue; }
    const u = await En(n, a.file);
    u ? o += `\n${$n(u, 240)}\n` : i.push(a.file);
  }
  // v1.6.6：艾特标签与答案正文放同一行（空格相接），仿照循环任务——此前用 \n\n 导致
  // @ 单独一行、文字另起一行（用户截图现象）。耗时后缀自带 \n\n，仍是独立灰块，不受影响。
  const s = [String(r || "").trim(), o.trim()].filter(Boolean).join(" "), c = [];
  s && c.push(...await G(n, e, s));
  for (const a of i) c.push(...await de(n, e, Sn(n, a)));
  return c;
}

const T = 3500;

async function _e(n, e, t) {
  const r = String(t ?? "").trim();
  if (!r) return [];
  const o = [];
  if (r.length <= T) return o.push(...await G(n, e, r)), o;
  let i = r;
  for (; i.length; ) {
    if (i.length <= T) { o.push(...await G(n, e, i)); break; }
    let s = i.lastIndexOf(`\n`, T);
    s < T / 2 && (s = T), o.push(...await G(n, e, i.slice(0, s))), i = i.slice(s).replace(/^\n+/, "");
  }
  return o;
}

function ye(n) {
  const e = n, t = e.d && typeof e.d == "object" ? e.d : void 0, r = e.attachments ?? t?.attachments;
  if (!Array.isArray(r)) return [];
  const o = [];
  for (const i of r) {
    if (!i || typeof i != "object") continue;
    const s = i, c = h(s.url);
    if (!/^https?:\/\//i.test(c)) continue;
    const a = h(s.content_type ?? s.contentType).toLowerCase(), u = h(s.filename ?? s.file_name);
    (a.startsWith("image/") || /\.(jpe?g|png|gif|webp|bmp)(?:$|\?)/i.test(u) || /\.(jpe?g|png|gif|webp|bmp)(?:$|\?)/i.test(c)) && o.push({ url: c, filename: u, content_type: a });
  }
  return o;
}

function be(n) {
  const e = { "image/png": "png", "image/gif": "gif", "image/jpeg": "jpg", "image/jpg": "jpg", "image/webp": "webp", "image/bmp": "bmp" };
  if (e[n.content_type]) return e[n.content_type];
  const t = n.filename.match(/\.(jpe?g|png|gif|webp|bmp)$/i) || n.url.match(/\.(jpe?g|png|gif|webp|bmp)(?:$|\?)/i);
  return t ? t[1].toLowerCase().replace("jpeg", "jpg") : "png";
}

async function Se(n, e) {
  const t = ye(e);
  if (!t.length) return [];
  const r = x(n);
  w.mkdirSync(r, { recursive: !0 });
  const o = [];
  for (const i of t) {
    const s = await fetch(i.url);
    if (!s.ok) throw new Error(`第 ${o.length + 1} 张图片下载失败 HTTP ${s.status}`);
    const c = Buffer.from(await s.arrayBuffer());
    if (!c.length) throw new Error(`第 ${o.length + 1} 张图片为空`);
    const a = be(i), u = `${Date.now()}_${Math.floor(Math.random() * 9e4 + 1e4)}.${a}`;
    w.writeFileSync(d.join(r, u), c);
    const f = await wn({ buffer: c, filename: u });
    f.code === 0 && f.data?.url ? z(n, u, f.data.url) : (n.logger?.warn?.("[GF_qa] 图床失败，暂用原链:", f.msg), /^https?:\/\//i.test(i.url) && z(n, u, i.url)), o.push(u);
  }
  return o;
}

// 多答案延时问答存储：答案之间用 \u0003 分隔；延迟字段为「首延迟\u0004答案间隔」
const 多答分隔 = '\u0003', 延迟分隔 = '\u0004';
function parseStoredEntry(raw) {
  if (raw == null) return null;
  let at = undefined;
  let mention = '';
  let content = String(raw);
  // \u0002mention=<openid>：记录添加这条问答时被 @ 的用户，回复时据此生成艾特
  const mIdx = content.lastIndexOf('\u0002mention=');
  if (mIdx >= 0) { mention = content.slice(mIdx + 9); content = content.slice(0, mIdx); }
  const atIdx = content.lastIndexOf('\u0001at=');
  if (atIdx >= 0) { const flag = content.slice(atIdx + 4); at = flag === '1'; content = content.slice(0, atIdx); }
  const parts = content.split('\u0000');
  const answerField = parts[0] || '';
  const delayField = parts[1] || '0';
  // 多答案：answers = 按 \u0003 拆开的全部答案；gap = 答案之间的延迟
  const answers = answerField.includes(多答分隔) ? answerField.split(多答分隔) : [];
  const delayParts = delayField.split(延迟分隔);
  const delay = parseInt(delayParts[0], 10) || 0;
  const gap = delayParts.length > 1 ? (parseInt(delayParts[1], 10) || 0) : 0;
  // 延迟字段原样返回：毫秒延迟() 靠 \u0004 区分「旧秒版(×1000)」与「新毫秒版(不乘)」
  return { answer: answers[0] || answerField, delay, at, mention, answers, gap, 延迟字段: delayField };
}

/**
 * 秒/毫秒的延迟统一成毫秒。
 * 旧格式：延时(秒)问答的 delay 存的是秒 → 需要 ×1000；
 * 新格式（v1.4.0 多答案）：fnDelay 统一存毫秒，且延迟字段带 \u0004 间隔标记 → 不能再 ×1000。
 * 用 \u0004 做版本区分，避免秒版多答案被放大 1000 倍导致插件「卡住」。
 */
function 毫秒延迟(p) {
  return String(p?.延迟字段 || '').includes('\u0004') ? p.delay : p.delay * 1000;
}

function $e(n, e) {
  if (!e) return null;
  const 组 = (p) => ({ answer: p.answer, delay: 0, at: p.at, mention: p.mention, answers: p.answers, gap: p.gap });
  if (n.精准[e]) return { type: "精准", ...组(parseStoredEntry(n.精准[e])) };
  // v1.8.0：自由问答 = 前缀替换式——命中以问题开头的最长前缀，把剩余文本原样拼到答案后。
  // 例：问题「你好」答案「你」，发「你好哈哈」→「你哈哈」；答案里的 @ 由 mention 元数据保留。
  let 最长前缀 = null;
  for (const t of Object.keys(n.自由 || {})) {
    if (t && e.startsWith(t) && (最长前缀 === null || t.length > 最长前缀.length)) 最长前缀 = t;
  }
  if (最长前缀 !== null) {
    const p = parseStoredEntry(n.自由[最长前缀]);
    const 剩余 = e.slice(最长前缀.length);
    return { type: "自由", ...组(p), answer: `${p.answer || ""}${剩余}` };
  }
  for (const t of Object.keys(n.模糊)) if (t && e.includes(t)) return { type: "模糊", ...组(parseStoredEntry(n.模糊[t])) };
  if (n.延时精准[e]) { const p = parseStoredEntry(n.延时精准[e]); return { type: "延时精准", answer: p.answer, delay: 毫秒延迟(p), at: p.at, mention: p.mention, answers: p.answers, gap: p.gap }; }
  for (const t of Object.keys(n.延时模糊)) if (t && e.includes(t)) { const p = parseStoredEntry(n.延时模糊[t]); return { type: "延时模糊", answer: p.answer, delay: 毫秒延迟(p), at: p.at, mention: p.mention, answers: p.answers, gap: p.gap }; }
  if (n.延时毫秒精准[e]) { const p = parseStoredEntry(n.延时毫秒精准[e]); return { type: "延时毫秒精准", answer: p.answer, delay: p.delay, at: p.at, mention: p.mention, answers: p.answers, gap: p.gap }; }
  for (const t of Object.keys(n.延时毫秒模糊)) if (t && e.includes(t)) { const p = parseStoredEntry(n.延时毫秒模糊[t]); return { type: "延时毫秒模糊", answer: p.answer, delay: p.delay, at: p.at, mention: p.mention, answers: p.answers, gap: p.gap }; }
  return null;
}

function Ee(n, e, t) {
  if (!e) return null;
  const r = ["全局", t];
  for (const o of r) { const i = $e(q(n, o), e); if (i != null) return { ...i, scope: o }; }
  return null;
}

const Ae = 3;

function Re(n) {
  const e = v(n);
  let t = 0, r = "";
  for (const s of e) s.kind === "img" ? t += 1 : r += s.text;
  const o = r.replace(/\r\n/g, `\n`), i = o.length ? Math.ceil(o.split(`\n`).length / 4) : 0;
  return Math.max(1, i + t);
}

function Me(n, e) {
  if (!n.length) return [];
  const t = Math.max(1, e), r = [];
  let o = [], i = 0;
  for (const s of n) o.length > 0 && i + s.cost > t && (r.push(o), o = [], i = 0), o.push(s), i += s.cost;
  return o.length && r.push(o), r;
}

function kn(n, e) {
  const t = String(n ?? ""), r = e == null || e === "" ? t : e, o = encodeURIComponent(t), i = encodeURIComponent(r);
  return `<qqbot-cmd-input text="${o}" show="${i}" reference="false"/>`;
}

// ============ ⌨️ 键盘按钮（非蓝字，点击把指令填入聊天输入框） ============
// type=2 为「指令按钮」：点击后把 action.data 的内容填进输入框。
// enter=false → 只填入、不自动发送；改成 true 则点一下就直接发出。
function kbBtn(id, label, data, style = 1) {
  const t = String(label ?? "").slice(0, 20) || "按钮";
  return {
    id: String(id),
    render_data: { label: t, visited_label: t, style },
    action: {
      type: 2,
      permission: { type: 2 },
      data: String(data ?? "").slice(0, 100),
      enter: false,
      unsupport_tips: "当前客户端不支持此操作"
    }
  };
}

function buildKeyboard(rows) {
  const r = (Array.isArray(rows) ? rows : []).filter((x) => Array.isArray(x) && x.length).slice(0, 5);
  if (!r.length) return void 0;
  return { rows: r.map((row) => ({ buttons: row.slice(0, 5) })) };
}

// 主菜单底部的「常用功能」按钮
const MAIN_KEYBOARD = buildKeyboard([[
  kbBtn("qa_btn_menu", "问答菜单", "问答菜单"),
  kbBtn("qa_btn_list", "问答词列表", "问答词列表#1"),
  kbBtn("qa_btn_me", "我的账号", "我的账号"),
  kbBtn("qa_btn_help", "❓ 帮助", "问答系统-帮助", 0)
]]);

// 各板块菜单底部的键盘按钮（点击把指令填进聊天栏，不自动发送）
const BACK_ROW = [kbBtn("qa_btn_back", "⬅️ 返回主菜单", "问答系统", 0)];

const KB_MASTER = buildKeyboard([
  [kbBtn("qa_m_add", "加主人", "加主人+OpenID"), kbBtn("qa_m_del", "删主人", "删主人+OpenID")],
  [kbBtn("qa_m_list", "查看主人列表", "查看主人列表", 0), kbBtn("qa_m_clear", "清空主人", "清空主人", 0)],
  [kbBtn("qa_m_gs", "🚫 群使用开关", "问答系统-群开关", 0), kbBtn("qa_m_gsv", "查看群开关", "查看群开关", 0)],
  BACK_ROW
]);

const KB_GROUP = buildKeyboard([
  [kbBtn("qa_g_add_p", "添加精准", "添加精准问答#问题#答案"), kbBtn("qa_g_add_f", "添加模糊", "添加模糊问答#问题#答案"), kbBtn("qa_g_add_z", "添加自由", "添加自由问答#问题#答案")],
  [kbBtn("qa_g_del_p", "删除精准", "删除精准问答#问题", 0), kbBtn("qa_g_del_f", "删除模糊", "删除模糊问答#问题", 0), kbBtn("qa_g_del_z", "删除自由", "删除自由问答#问题", 0)],
  [kbBtn("qa_g_list", "问答词列表", "问答词列表#1", 0), kbBtn("qa_g_clr_p", "清空精准", "清空精准问答", 0), kbBtn("qa_g_clr_f", "清空模糊", "清空模糊问答", 0), kbBtn("qa_g_clr_z", "清空自由", "清空自由问答", 0)],
  [kbBtn("qa_g_time", "撤回时间", "设置本群答案撤回时间#115", 0)],
  BACK_ROW
]);

const KB_GLOBAL = buildKeyboard([
  [kbBtn("qa_w_add_p", "添加精准", "添加全局精准问答#问题#答案"), kbBtn("qa_w_add_f", "添加模糊", "添加全局模糊问答#问题#答案"), kbBtn("qa_w_add_z", "添加自由", "添加全局自由问答#问题#答案")],
  [kbBtn("qa_w_del_p", "删除精准", "删除全局精准问答#问题", 0), kbBtn("qa_w_del_f", "删除模糊", "删除全局模糊问答#问题", 0), kbBtn("qa_w_del_z", "删除自由", "删除全局自由问答#问题", 0)],
  [kbBtn("qa_w_list", "问答词列表", "问答词列表#1", 0), kbBtn("qa_w_clr_p", "清空精准", "清空全局精准问答", 0), kbBtn("qa_w_clr_f", "清空模糊", "清空全局模糊问答", 0), kbBtn("qa_w_clr_z", "清空自由", "清空全局自由问答", 0)],
  [kbBtn("qa_w_time", "撤回时间", "设置全局答案撤回时间#115", 0)],
  BACK_ROW
]);

const KB_PRIVATE = buildKeyboard([
  [kbBtn("qa_p_add_p", "添加精准", "添加私聊精准问答#问题#答案"), kbBtn("qa_p_add_f", "添加模糊", "添加私聊模糊问答#问题#答案"), kbBtn("qa_p_add_z", "添加自由", "添加私聊自由问答#问题#答案")],
  [kbBtn("qa_p_del_p", "删除精准", "删除私聊精准问答#问题", 0), kbBtn("qa_p_del_f", "删除模糊", "删除私聊模糊问答#问题", 0), kbBtn("qa_p_del_z", "删除自由", "删除私聊自由问答#问题", 0)],
  [kbBtn("qa_p_list", "问答词列表", "问答词列表#1", 0), kbBtn("qa_p_clr_p", "清空精准", "清空私聊精准问答", 0), kbBtn("qa_p_clr_f", "清空模糊", "清空私聊模糊问答", 0), kbBtn("qa_p_clr_z", "清空自由", "清空私聊自由问答", 0)],
  [kbBtn("qa_p_time", "撤回时间", "设置私聊答案撤回时间#115", 0)],
  BACK_ROW
]);

const KB_DELAY = buildKeyboard([
  [kbBtn("qa_d_add_p", "延时精准", "添加延时精准问答#问题#答案#60"), kbBtn("qa_d_add_f", "延时模糊", "添加延时模糊问答#问题#答案#60")],
  [kbBtn("qa_d_addm_p", "毫秒精准", "添加延时毫秒精准问答#问题#答案#5000"), kbBtn("qa_d_addm_f", "毫秒模糊", "添加延时毫秒模糊问答#问题#答案#5000")],
  [kbBtn("qa_d_del_p", "删延时精准", "删除延时精准问答#问题", 0), kbBtn("qa_d_del_f", "删延时模糊", "删除延时模糊问答#问题", 0), kbBtn("qa_d_delm_p", "删毫秒精准", "删除延时毫秒精准问答#问题", 0), kbBtn("qa_d_delm_f", "删毫秒模糊", "删除延时毫秒模糊问答#问题", 0)],
  [kbBtn("qa_d_clr", "清空延时精准", "清空延时精准问答", 0), kbBtn("qa_d_clrm", "清空延时模糊", "清空延时模糊问答", 0), kbBtn("qa_d_clrm_p", "清空毫秒精准", "清空延时毫秒精准问答", 0), kbBtn("qa_d_clrm_f", "清空毫秒模糊", "清空延时毫秒模糊问答", 0)],
  BACK_ROW
]);

const KB_CLEAR = buildKeyboard([
  [kbBtn("qa_c_p", "清空全部精准", "清空全部精准问答", 0), kbBtn("qa_c_f", "清空全部模糊", "清空全部模糊问答", 0)],
  BACK_ROW
]);

// v1.5.1：补齐全菜单键盘按钮（此前 循环/板块/取ID/复读 四个菜单只有蓝字、无按钮）
const KB_LOOP = buildKeyboard([
  [kbBtn("qa_l_on", "▶️ 开启任务", "开启循环任务"), kbBtn("qa_l_off", "⏹️ 关闭任务", "关闭循环任务")],
  [kbBtn("qa_l_view", "📋 查看任务", "查看循环任务", 0), kbBtn("qa_l_add", "➕ 添加任务", "添加循环任务#3#示例内容")],
  [kbBtn("qa_l_notice_on", "开启通知", "开启循环通知"), kbBtn("qa_l_notice_off", "关闭通知", "关闭循环通知")],
  [kbBtn("qa_l_set优", "设优先用户", "设置循环优先用户#OPENID"), kbBtn("qa_l_see优", "查看优先用户", "查看循环优先用户", 0), kbBtn("qa_l_clr优", "清除优先用户", "清除循环优先用户", 0)],
  BACK_ROW
]);

const KB_SECTION = buildKeyboard([
  [kbBtn("qa_s_view", "📋 查看开关", "查看板块开关", 0), kbBtn("qa_s_g1", "关本群问答", "关闭本群问答", 0), kbBtn("qa_s_g2", "开本群问答", "开启本群问答")],
  [kbBtn("qa_s_d1", "关延时问答", "关闭本群延迟问答", 0), kbBtn("qa_s_d2", "开延时问答", "开启本群延迟问答")],
  [kbBtn("qa_s_w1", "关全局问答", "关闭全局问答", 0), kbBtn("qa_s_w2", "开全局问答", "开启全局问答")],
  [kbBtn("qa_s_p1", "关私聊问答", "关闭私聊问答", 0), kbBtn("qa_s_p2", "开私聊问答", "开启私聊问答")],
  [kbBtn("qa_s_fa1", "关模糊艾特", "关闭模糊问答艾特", 0), kbBtn("qa_s_fa2", "开模糊艾特", "开启模糊问答艾特")],
  [kbBtn("qa_s_rp1", "关复读", "关闭复读", 0), kbBtn("qa_s_rp2", "开复读", "开启复读")],
  [kbBtn("qa_s_fq1", "关全量识别", "关闭识别全量消息", 0), kbBtn("qa_s_fq2", "开全量识别", "开启识别全量消息")],
  [kbBtn("qa_s_iq1", "忽略问答", "开启全量忽略问答", 0), kbBtn("qa_s_iq2", "问答照常", "关闭全量忽略问答")],
  BACK_ROW
]);

const KB群开关 = buildKeyboard([
  [kbBtn("qa_gs_close", "关闭本群使用", "关闭本群使用", 0), kbBtn("qa_gs_open", "开启本群使用", "开启本群使用")],
  [kbBtn("qa_gs_view", "查看群开关", "查看群开关", 0)],
  BACK_ROW
]);

const KB_ID = buildKeyboard([
  [kbBtn("qa_i_me", "我的 OpenID", "我的账号", 0), kbBtn("qa_i_his", "他的 OpenID", "他的openid")],
  [kbBtn("qa_i_bot", "🤖 机器人ID", "机器人ID", 0), kbBtn("qa_i_botset", "设置机器人ID", "设置机器人ID#OPENID", 0)],
  BACK_ROW
]);

const KB_REPEAT = buildKeyboard([
  [kbBtn("qa_rp_hi", "复读示例", "复读+你好"), kbBtn("qa_rp_at", "复读并艾特", "复读+@")],
  BACK_ROW
]);

const KB_HELP = buildKeyboard([
  [kbBtn("qa_h_qa", "基础问答", "问答系统-本群"), kbBtn("qa_h_delay", "延时问答", "问答系统-延时")],
  [kbBtn("qa_h_loop", "循环任务", "问答系统-循环"), kbBtn("qa_h_sec", "板块开关", "问答系统-板块")],
  BACK_ROW
]);

function kbReply(n, scope) {
  const rows = [];
  if (n.owner) rows.push([kbBtn("qa_r_g", "切换全局回复模式", "切换全局回复模式")]);
  if (scope === "group") rows.push([kbBtn("qa_r_b", "切换本群回复模式", "切换本群回复模式")]);
  if (n.owner) rows.push([kbBtn("qa_r_p", "切换私聊回复模式", "切换私聊回复模式", 0)]);
  rows.push(BACK_ROW);
  return buildKeyboard(rows);
}

function l(n, e) { return `- ${kn(n, e)}`; }

function ke(n) {
  const e = j(n);
  return e ? 艾特标签(e) : "";
}

function tn(n, e) {
  const t = String(e ?? "").trim();
  const content = n?.t === "C2C_MESSAGE_CREATE" ? "" : `${ke(n)}`;
  return content ? `${content}\n${t}`.trim() : t;
}

async function _(n, e, t, r, o) {
  return G(n, e, tn(t, `${r}${耗时后缀()}`), o);
}

async function je(n, e, t, r, o) { const i = await _(n, e, t, r); return en(n, e, i, Z(n, o)), i; }

async function Pe(n, e, t, r, o) {
  const i = await _e(n, e, tn(t, `${r}${耗时后缀()}`));
  return en(n, e, i, Z(n, o)), i;
}

function jn(n, e) { return e.scope === "group" ? S(n) || "unknown" : "私聊"; }

function X(n) { return l(`设置${n}答案撤回时间#115`, `设置${n}答案撤回时间#120`); }

function un(n, e, t) {
  if (P(n, e)) return true;
  if (t.scope === "group") return B(n, e);
  return false;
}

function O(n, e) { n.length && n.push("***"), n.push(...e); }

/* ============================================================
 * 星甲同款视觉语言（v1.3.4）：
 *   ## 大标题       —— 面板主题，一眼定位
 *   **▍分区**        —— 黑色加粗小标题，划分板块
 *   > 灰色引用块      —— 承载说明、细节、次要信息
 *   蓝色 <qqbot-cmd-input> —— 可点击指令（kn() 已实现）
 * 原则：正常字讲结论，灰字讲细节，蓝字给操作。
 * ============================================================ */
function 大标题(文) { return `## ${文}`; }
function 分区(文) { return `**▍${文}**`; }
function 灰块(行组) {
  return (Array.isArray(行组) ? 行组 : [行组]).map((x) => {
    const t = String(x ?? "");
    return t === "" ? ">" : `> ${t}`;
  }).join("\n");
}
function 灰混(部件) {
  return (Array.isArray(部件) ? 部件 : []).map((x) => {
    const t = String((x && x[0]) ?? "");
    return x && x[1] === false ? `**${t}**` : (t === "" ? ">" : `> ${t}`);
  }).join("\n");
}
function 蓝链(项) {
  return (Array.isArray(项) ? 项 : [])
    .filter((x) => x && x[0])
    .map((x) => kn(x[0], x[1] || x[0]))
    .join("  ");
}
function 页脚() { return 灰块(["点击蓝字直接填入指令，也可点底部按钮。"]); }
function 反馈(标题, 行组) { return `${分区(标题)}\n${灰块(行组)}`; }

// ============ 普通用户专属菜单 ============
function CeUser() {
  return [
    大标题("问答系统 · 使用指南"),
    "",
    分区("你可以"),
    灰块(["本群已开启问答功能，发送问答词即刻得到对应回答。", "有些答案会延迟回复，请稍等片刻。"]),
    "",
    分区("查看本群问答"),
    灰块([蓝链([["问答词列表#1", "点击查看本群问答"]])]),
    "",
    分区("我的账号"),
    灰块([蓝链([["我的账号", "点击获取你的 OpenID"]])]),
    "",
    页脚(),
  ].join("\n");
}

// ============ 主菜单 ============
function CeMain(n) {
  const identity = n.fixedOwner ? "固定操作者" : (n.owner ? "主人" : "群管理员");
  const e = [
    大标题("问答系统 · 主菜单"),
    "",
    分区("当前身份"),
    灰块([`**${identity}**`]),
    "",
    分区("板块导航"),
  ];
  const 板块 = [];
  if (n.fixedOwner) 板块.push(["主人管理", "添加 / 删除主人，查看列表", [["问答系统-主人", "👑 主人管理"]]]);
  if (n.owner || (n.group && n.manageGroup)) 板块.push(["回复模式", "全局 / 本群 / 私聊独立设置", [["问答系统-回复", "🎭 回复模式"]]]);
  if (n.group && n.manageGroup) 板块.push(["本群问答", "添加 / 删除 / 清空本群词库", [["问答系统-本群", "📚 本群问答"]]]);
  if (n.owner) {
    板块.push(["全局问答", "添加 / 删除 / 清空全局词库", [["问答系统-全局", "🌍 全局问答"]]]);
    板块.push(["私聊问答", "添加 / 删除 / 清空私聊词库", [["问答系统-私聊", "💬 私聊问答"]]]);
  }
  if (n.group && n.manageGroup) 板块.push(["延时问答", "秒 / 毫秒两种延迟", [["问答系统-延时", "⏱️ 延时问答"]]]);
  if (n.group && n.manageGroup) 板块.push(["循环任务", "本群定时循环 · 主动消息", [["问答系统-循环", "🔁 循环任务"]]]);
  if (n.owner) {
    板块.push(["取 ID", "取被艾特用户的 OpenID（多个）", [["问答系统-取ID", "🆔 取 ID"]]]);
    板块.push(["复读", "只发送原文，仅主人可用", [["问答系统-复读", "🔁 复读"]]]);
  }
  if (n.owner) 板块.push(["清空操作", "一键清空全部词库（不可撤销）", [["问答系统-清空", "🗑️ 清空操作"]]]);
  if (n.owner) 板块.push(["群使用开关", "关闭指定群（关闭后全群静默，仅主人可开）", [["问答系统-群开关", "🚫 群使用开关"]]]);
  if (n.group && n.manageGroup) 板块.push(["板块开关", "本群各板块独立开关", [["问答系统-板块", "⚙️ 板块开关"]]]);
  for (const [名, 说明, 链接] of 板块) e.push(灰块([`**${名}** · ${说明}`, 蓝链(链接)]), "");
  if (n.owner) {
    e.push(分区("版本与更新"));
    e.push(灰块([
      "检查最新版本与官方签名：",
      蓝链([["问答检查更新", "检查更新"], ["问答版本", "当前版本"], ["问答更新源", "下载源"]]),
    ]), "");
  }
  e.push(分区("快速查看"));
  e.push(灰块([蓝链([["问答词列表#1", "查看问答词列表"], ["我的账号", "我的 OpenID"]])]), "");
  if (n.owner) {
    const 工具 = [];
    工具.push(["问答系统-取ID", "取被艾特者 ID"]);
    工具.push(["问答系统-复读", "复读"]);
    工具.push(["问答系统-群开关", "🚫 群使用开关"]);
    if (工具.length) e.push(灰块(["主人工具：", 蓝链(工具)]), "");
  }
  e.push(灰块(["指令前可加 `/`，例如 `/问答系统`、`/添加精准问答#你好#你好呀`。"]));
  e.push(灰块([蓝链([["问答系统-帮助", "❓ 使用教程 / 全部板块说明"]])]), "");
  e.push(页脚());
  return e.join("\n");
}

// ============ 👑 主人管理 ============
function CeMaster(n) {
  const masters = getMasters(n);
  return [
    大标题("主人管理"),
    "",
    分区("当前"),
    灰块([`固定操作者：${蓝链([[Tn(n), Tn(n)]])  }`, `其他主人：${masters.length} 位`]),
    "",
    分区("添加主人"),
    灰块(["格式 `加主人+OpenID`，加号 / 空格 / # 可省略。", 蓝链([["加主人+OpenID", "加主人+OpenID"]])]),
    "",
    分区("删除主人"),
    灰块(["格式 `删主人+OpenID`，可省略加号。", 蓝链([["删主人+OpenID", "删主人+OpenID"]])]),
    "",
    分区("其他操作"),
    灰块([蓝链([["查看主人列表", "查看主人列表"], ["清空主人", "清空主人"]])]),
    "",
    分区("群使用开关（仅主人）"),
    灰块([
      "关闭后该群**不输出任何消息（含菜单）**，仅主人可用「开启本群使用」恢复。",
      蓝链([
        ["关闭本群使用", "关闭本群使用"], ["开启本群使用", "开启本群使用"],
        ["查看群开关", "查看群开关"],
      ]),
    ]),
    "",
    页脚(),
  ].join("\n");
}

// ============ 🎭 回复模式 ============
function CeReply(n) {
  const e = [大标题("回复模式"), ""];
  if (n.owner) e.push(分区("全局"), 灰块([`当前：**${n.atReplyGlobal ? "带艾特" : "纯文本"}**`, 蓝链([["切换全局回复模式", "切换全局回复模式"]])]), "");
  if (n.group && n.manageGroup) e.push(分区("本群"), 灰块([`当前：**${n.atReplyGroup ? "带艾特" : "纯文本"}**`, 蓝链([["切换本群回复模式", "切换本群回复模式"]])]), "");
  if (n.owner) e.push(分区("私聊"), 灰块([`当前：**${n.atReplyPrivate ? "带艾特" : "纯文本"}**`, 蓝链([["切换私聊回复模式", "切换私聊回复模式"]])]), "");
  e.push(分区("优先级"), 灰块(["单条答案后缀 > 范围模式 > 全局模式。"]), "", 页脚());
  return e.join("\n");
}

// ============ 📚 本群问答 ============
function CeGroup(n, t) {
  const groupId = t && t.group_openid ? t.group_openid : "unknown";
  const rt = Z(n, groupId);
  return [
    大标题("本群问答"),
    "",
    分区("当前"),
    灰块([`撤回时间：**${rt === 0 ? "不撤回" : rt + " 秒"}**`]),
    "",
    分区("添加"),
    灰块([蓝链([["添加精准问答#问题#答案", "添加精准"], ["添加模糊问答#问题#答案", "添加模糊"], ["添加自由问答#问题#答案", "添加自由"]])]),
    "",
    分区("删除 / 清空"),
    灰块([蓝链([["删除精准问答#问题", "删精准"], ["删除模糊问答#问题", "删模糊"], ["删除自由问答#问题", "删自由"], ["清空精准问答", "清精准"], ["清空模糊问答", "清模糊"], ["清空自由问答", "清自由"]])]),
    "",
    分区("设置"),
    灰块([蓝链([["设置本群答案撤回时间#115", "撤回时间"]])]),
    "",
    分区("单条艾特控制"),
    灰块(["答案末尾加 `#N@` = 纯文本，加 `#Y@` = 带艾特。"]),
    "",
    页脚(),
  ].join("\n");
}

// ============ 🌍 全局问答 ============
function CeGlobal(n) {
  const rt = Z(n, "全局");
  return [
    大标题("全局问答"),
    "",
    分区("当前"),
    灰块([`撤回时间：**${rt === 0 ? "不撤回" : rt + " 秒"}**`]),
    "",
    分区("添加"),
    灰块([蓝链([["添加全局精准问答#问题#答案", "添加精准"], ["添加全局模糊问答#问题#答案", "添加模糊"], ["添加全局自由问答#问题#答案", "添加自由"]])]),
    "",
    分区("删除 / 清空"),
    灰块([蓝链([["删除全局精准问答#问题", "删精准"], ["删除全局模糊问答#问题", "删模糊"], ["删除全局自由问答#问题", "删自由"], ["清空全局精准问答", "清精准"], ["清空全局模糊问答", "清模糊"], ["清空全局自由问答", "清自由"]])]),
    "",
    分区("设置"),
    灰块([蓝链([["设置全局答案撤回时间#115", "撤回时间"]])]),
    "",
    页脚(),
  ].join("\n");
}

// ============ 💬 私聊问答 ============
function CePrivate(n) {
  const rt = Z(n, "私聊");
  return [
    大标题("私聊问答"),
    "",
    分区("当前"),
    灰块([`撤回时间：**${rt === 0 ? "不撤回" : rt + " 秒"}**`]),
    "",
    分区("添加"),
    灰块([蓝链([["添加私聊精准问答#问题#答案", "添加精准"], ["添加私聊模糊问答#问题#答案", "添加模糊"], ["添加私聊自由问答#问题#答案", "添加自由"]])]),
    "",
    分区("删除 / 清空"),
    灰块([蓝链([["删除私聊精准问答#问题", "删精准"], ["删除私聊模糊问答#问题", "删模糊"], ["删除私聊自由问答#问题", "删自由"], ["清空私聊精准问答", "清精准"], ["清空私聊模糊问答", "清模糊"], ["清空私聊自由问答", "清自由"]])]),
    "",
    分区("设置"),
    灰块([蓝链([["设置私聊答案撤回时间#115", "撤回时间"]])]),
    "",
    页脚(),
  ].join("\n");
}

// ============ ⏱️ 延时问答 ============
function CeDelay(n) {
  return [
    大标题("延时问答"),
    "",
    分区("单答案 · 延时秒（最长 60 秒）"),
    灰块([蓝链([
      ["添加延时精准问答#问题#答案#60", "加精准"], ["添加延时模糊问答#问题#答案#60", "加模糊"],
      ["删除延时精准问答#问题", "删精准"], ["删除延时模糊问答#问题", "删模糊"],
      ["清空延时精准问答", "清精准"], ["清空延时模糊问答", "清模糊"],
    ])]),
    "",
    分区("单答案 · 延时毫秒（最长 60000 毫秒）"),
    灰块([蓝链([
      ["添加延时毫秒精准问答#问题#答案#5000", "加精准"], ["添加延时毫秒模糊问答#问题#答案#5000", "加模糊"],
      ["删除延时毫秒精准问答#问题", "删精准"], ["删除延时毫秒模糊问答#问题", "删模糊"],
      ["清空延时毫秒精准问答", "清精准"], ["清空延时毫秒模糊问答", "清模糊"],
    ])]),
    "",
    分区("多答案 · 最多 5 条（蓝字直接填入）"),
    灰块([
      "格式：`添加延时毫秒精准问答#问题#答案1[…#答案5]#首延迟毫秒#答案间隔毫秒`",
      "首延迟最低 1 毫秒（秒版 1 秒）；**答案之间间隔最低 1 秒**（毫秒版 1000）。",
      "每条答案单独一条消息回复；多答案不支持图片 / 视频 / 文件附件。",
      "点下方蓝字填入指令，再把「问题 / 答案 / 延迟」替换掉即可。",
    ]),
    "",
    灰块([
      "**秒版**（延迟单位：秒）",
      `1 个 ${蓝链([["添加延时精准问答#问题#答案1#1", "精准"], ["添加延时模糊问答#问题#答案1#1", "模糊"]])}`,
      `2 个 ${蓝链([["添加延时精准问答#问题#答案1#答案2#1#1", "精准"], ["添加延时模糊问答#问题#答案1#答案2#1#1", "模糊"]])}`,
      `3 个 ${蓝链([["添加延时精准问答#问题#答案1#答案2#答案3#1#1", "精准"], ["添加延时模糊问答#问题#答案1#答案2#答案3#1#1", "模糊"]])}`,
      `4 个 ${蓝链([["添加延时精准问答#问题#答案1#答案2#答案3#答案4#1#1", "精准"], ["添加延时模糊问答#问题#答案1#答案2#答案3#答案4#1#1", "模糊"]])}`,
      `5 个 ${蓝链([["添加延时精准问答#问题#答案1#答案2#答案3#答案4#答案5#1#1", "精准"], ["添加延时模糊问答#问题#答案1#答案2#答案3#答案4#答案5#1#1", "模糊"]])}`,
      "",
      "**毫秒版**（延迟单位：毫秒）",
      `1 个 ${蓝链([["添加延时毫秒精准问答#问题#答案1#1000", "精准"], ["添加延时毫秒模糊问答#问题#答案1#1000", "模糊"]])}`,
      `2 个 ${蓝链([["添加延时毫秒精准问答#问题#答案1#答案2#1000#1000", "精准"], ["添加延时毫秒模糊问答#问题#答案1#答案2#1000#1000", "模糊"]])}`,
      `3 个 ${蓝链([["添加延时毫秒精准问答#问题#答案1#答案2#答案3#1000#1000", "精准"], ["添加延时毫秒模糊问答#问题#答案1#答案2#答案3#1000#1000", "模糊"]])}`,
      `4 个 ${蓝链([["添加延时毫秒精准问答#问题#答案1#答案2#答案3#答案4#1000#1000", "精准"], ["添加延时毫秒模糊问答#问题#答案1#答案2#答案3#答案4#1000#1000", "模糊"]])}`,
      `5 个 ${蓝链([["添加延时毫秒精准问答#问题#答案1#答案2#答案3#答案4#答案5#1000#1000", "精准"], ["添加延时毫秒模糊问答#问题#答案1#答案2#答案3#答案4#答案5#1000#1000", "模糊"]])}`,
    ]),
    "",
    分区("单条艾特控制"),
    灰块(["答案末尾加 `#N@` = 纯文本，加 `#Y@` = 带艾特。", "例：`添加延时精准问答#问题#答案#60#N@`"]),
    "",
    页脚(),
  ].join("\n");
}

// ============ 🔁 循环任务菜单（保持现有 UI：大标题/分区/灰块/蓝字/页脚） ============
function CeLoop(n, 组) {
  const st = 组 || { 开启: false, 通知: false, 组间隔: 60, 任务: [], 优先用户: '' };
  return [
    大标题("循环任务 · 本群"),
    "",
    分区("状态"),
    灰块([
      `任务开关：**${st.开启 ? "已开启" : "已关闭"}** · 轮前通知：**${st.通知 ? "开启" : "关闭"}**`,
      `组间隔：**${st.组间隔} 秒** · 任务数：**${st.任务.length}**`,
      `被动回复：${st.优先用户 ? `优先用户 \`${st.优先用户}\`` : "最新消息优先"}`,
      "发送策略：优先用本群最近消息的 msg_id **被动回复**（每条最多 5 次 / 管理员 50 次，60 分钟有效）；优先用户无可用消息会找其他用户，完全没有则**回退主动消息**（每群每天最多 1000 条）。",
      "间隔下限 3 秒（官方单关系 20/qpm 限制，个人认证不提高）",
    ]),
    "",
    分区("开关"),
    灰块([蓝链([
      ["开启循环任务", "开启任务"], ["关闭循环任务", "关闭任务"],
      ["开启循环通知", "开启通知"], ["关闭循环通知", "关闭通知"],
    ])]),
    "",
    分区("查看 / 删除 / 清空"),
    灰块([蓝链([
      ["查看循环任务", "查看全部"], ["查看循环任务#1", "查看 ID 1"],
      ["删除循环任务#1", "删 ID 1"], ["清空循环任务", "清空本群"],
    ])]),
    "",
    分区("添加任务"),
    灰块([
      "格式：`添加循环任务#间隔秒#内容`（内容里的 @ 会被识别）",
      蓝链([["添加循环任务#3#示例内容", "添加示例任务"]]),
    ]),
    "",
    分区("修改任务"),
    灰块([
      "设置循环间隔#任务ID#秒数、设置循环内容#任务ID#新内容",
      "设置循环时间#秒数（一轮结束后到下一轮的等待）",
      蓝链([["设置循环间隔#1#5", "改间隔"], ["设置循环内容#1#新内容", "改内容"], ["设置循环时间#60", "改组间隔"]]),
    ]),
    "",
    分区("被动回复 · 优先用户"),
    灰块([
      "设置循环优先用户#openid（留空则按最新消息优先）；查看循环优先用户；清除循环优先用户",
      蓝链([["设置循环优先用户#OPENID", "设优先"], ["查看循环优先用户", "查看优先"], ["清除循环优先用户", "清除优先"]]),
    ]),
    "",
    分区("执行规则"),
    灰块(["按 ID 1→2→3… 依次执行；全部跑完才等「组间隔」开下一轮。", "删除中间 ID 后，后面的 ID 自动补位。"]),
    "",
    页脚(),
  ].join("\n");
}

// ============ ⚙️ 板块开关（仅主人/群主/管理员） ============
function Ce板块(n, gid) {
  const 列 = 板块状态(n, gid);
  return [
    大标题("问答板块开关 · 本群"),
    "",
    分区("状态（默认全开）"),
    灰块(列.map((x) => `${x.开 ? "✅" : "❌"} **${x.键}** · ${x.开 ? "开启" : "关闭"}${x.仅主人 ? "（仅主人）" : ""}`)),
    "",
    分区("本群问答 / 本群延迟问答 / 自由问答"),
    灰块([蓝链([
      ["关闭本群问答", "关本群问答"], ["开启本群问答", "开本群问答"],
      ["关闭本群延迟问答", "关本群延迟"], ["开启本群延迟问答", "开本群延迟"],
      ["关闭自由问答", "关自由问答"], ["开启自由问答", "开自由问答"],
    ])]),
    "",
    分区("全局问答 / 私聊问答（仅主人）"),
    灰块([蓝链([
      ["关闭全局问答", "关全局问答"], ["开启全局问答", "开全局问答"],
      ["关闭私聊问答", "关私聊问答"], ["开启私聊问答", "开私聊问答"],
    ])]),
    "",
    分区("模糊问答 · 艾特消息（v1.6.0）"),
    灰块([
      `当前：**${板块是否开(n, gid, 键_模糊处理艾特) ? "处理" : "不处理"}**带 @ 的消息（默认处理）。`,
      "关闭后带 @ 的消息不触发模糊 / 延时模糊 / 延时毫秒模糊问答，精准问答不受影响。",
      蓝链([
        ["关闭模糊问答艾特", "关闭模糊问答艾特"], ["开启模糊问答艾特", "开启模糊问答艾特"],
        ["查看模糊问答艾特", "查看模糊问答艾特"],
      ]),
    ]),
    "",
    分区("复读 / 识别全量消息（v1.7.9）"),
    灰块([
      `复读：**${板块读值(n, gid, 键_复读, true) ? "开启" : "关闭"}**（默认开、仅主人）；识别全量消息：**${板块读值(n, gid, 键_识别全量消息, true) ? "开启" : "关闭"}**（默认开）。`,
      `关闭识别全量消息后只认带 @ 的消息，忽略不带 @ 的指令、问答**${板块读值(n, gid, 键_全量忽略问答, false) ? "也忽略" : "照常触发"}**；私聊不受影响。`,
      蓝链([
        ["关闭复读", "关闭复读"], ["开启复读", "开启复读"], ["查看复读", "查看复读"],
      ]),
      蓝链([
        ["关闭识别全量消息", "关闭识别全量消息"], ["开启识别全量消息", "开启识别全量消息"], ["查看识别全量消息", "查看识别全量消息"],
      ]),
      蓝链([
        ["开启全量忽略问答", "开启全量忽略问答"], ["关闭全量忽略问答", "关闭全量忽略问答"],
      ]),
    ]),
    "",
    灰块([蓝链([["查看板块开关", "查看状态"]])]),
    "",
    分区("说明"),
    灰块(["**关闭后该板块的问答不再回复**，但添加 / 删除 / 查看等管理功能照常可用。", "本群问答 / 本群延迟问答：主人 / 群主 / 管理员可操作。", "全局问答 / 私聊问答：仅主人可操作。"]),
    "",
    页脚(),
  ].join("\n");
}

// ============ 🚫 群使用开关（仅主人，v1.5.7） ============
function Ce群开关(n) {
  const 列 = 群关闭列表(n);
  return [
    大标题("群使用开关 · 仅主人"),
    "",
    分区("已关闭的群"),
    灰块(列.length ? 列.map((x) => `🚫 \`${x}\``) : ["当前没有关闭任何群（默认全部开启）。"]),
    "",
    分区("关闭 / 开启本群"),
    灰块([
      "关闭后该群**不输出任何消息，连菜单都没有**；仅主人可用「开启本群使用」恢复。",
      蓝链([
        ["关闭本群使用", "关闭本群使用"], ["开启本群使用", "开启本群使用"],
        ["查看群开关", "查看群开关"],
      ]),
    ]),
    "",
    页脚(),
  ].join("\n");
}

// ============ 🆔 取 ID（仅主人） ============
function Ce取ID(n) {
  return [
    大标题("取 ID · 被艾特用户"),
    "",
    分区("用法"),
    灰块([
      "发 `他的openid` 并 @ 一个或多个用户，机器人会列出他们的 OpenID。",
      "仅主人可用；支持一次取多个。",
    ]),
    "",
    分区("示例"),
    灰块([蓝链([["他的openid", "取 ID（再 @ 用户）"], ["我的账号", "取自己的 OpenID"]])]),
    "",
    分区("机器人 OpenID（v1.6.0）"),
    灰块([
      "发 `机器人ID` 并 **@你自己这个机器人**，即可取到它自己的 OpenID（结果标 ✅ 的）。",
      "拿到后用 `设置机器人ID#OpenID` 写入配置（仅主人），全量消息里 @别的机器人就会自动静默。",
      蓝链([["机器人ID", "取机器人ID（再@机器人）"], ["设置机器人ID#OPENID", "设置机器人ID"]]),
    ]),
    "",
    页脚(),
  ].join("\n");
}

// ============ 🔁 复读（仅主人） ============
function Ce复读(n) {
  return [
    大标题("复读 · 仅主人"),
    "",
    分区("用法"),
    灰块([
      "发 `复读+内容`，机器人只发送原文，不加任何额外文字。",
      "无艾特 → 纯文本；有艾特 → Markdown 并保留艾特标签。",
      "仅主人可用，群主 / 管理员不能使用。",
    ]),
    "",
    分区("示例"),
    灰块([蓝链([["复读+你好", "复读示例"], ["复读+@", "复读并艾特（再补内容）"]])]),
    "",
    页脚(),
  ].join("\n");
}

// ============ 🗑️ 清空操作 ============
function CeClear(n) {
  return [
    大标题("清空操作"),
    "",
    分区("注意"),
    灰块(["**以下操作不可撤销，请谨慎使用。**", "会同时清空全局、私聊、所有群目录的对应库；仅最高主人可执行。"]),
    "",
    分区("执行"),
    灰块([蓝链([["清空全部精准问答", "清空全部精准"], ["清空全部模糊问答", "清空全部模糊"]])]),
    "",
    页脚(),
  ].join("\n");
}

const Te = /^(添加|删除|清空)(?!.*延时毫秒)(?!.*延时)(精准|模糊|自由)问答(?:#([^\r\n#]+)(?:#([\s\S]*))?)?$/, Oe = /^(添加|删除|清空)(?!.*延时毫秒)(?!.*延时)(全局|私聊)(精准|模糊|自由)问答(?:#([^\r\n#]+)(?:#([\s\S]*))?)?$/, Ge = /^清空全部(精准|模糊|自由)问答$/, Ie = /^(问答词列表|详细问答词列表)(?:#([^\r\n#]*))?$/, Ue = /^设置(本群|私聊|全局)答案撤回时间(?:#([^\r\n#]*))?$/, Le = /^添加(?:全局|私聊)?(?:精准|模糊|自由)问答#[^\r\n#]*#/, De = /^添加(?:全局|私聊)?(?:精准|模糊|自由)问答#[^\r\n#]+/;
const Ee2 = /^(添加|删除|清空)延时(精准|模糊)问答(?:#([^\r\n#]+)(?:#([\s\S]*))?)?$/;
const EeMs = /^(添加|删除|清空)延时毫秒(精准|模糊)问答(?:#([^\r\n#]+)(?:#([\s\S]*))?)?$/;

// ============ ❓ 帮助菜单：所有板块使用教程（v1.5.1） ============
function Ce帮助(n) {
  return [
    大标题("问答系统 · 使用教程"),
    "",
    分区("① 基础问答（精准 / 模糊 / 自由）"),
    灰块([
      "添加精准问答#问题#答案（完全一致才触发）",
      "添加模糊问答#关键词#答案（答案含关键词即触发）",
      "添加自由问答#问题#答案（以问题开头即触发，把剩余文字拼到答案后；支持群聊和全局，也支持私聊）",
      "自由问答不受回复模式控制：答案里有 @ 就艾特指定的人，没有就普通消息输出。",
      "范围前缀：`全局` / `私聊` 放「问答」前，如 `添加全局精准问答#问#答`。",
      "模糊问答开关：发 `关闭模糊问答艾特` 后，带 @ 的消息不触发模糊问答（默认处理，群主/管理员可设）。",
      "复读开关：`关闭复读` / `开启复读` / `查看复读`（默认开、本群隔离、仅主人）。",
      "识别全量消息：`关闭识别全量消息` 后只认带 @ 的消息；默认忽略不带 @ 的指令、问答照常，发 `开启全量忽略问答` 可连问答一起忽略（本群隔离、群主/管理员可设，私聊不受影响）。",
    ]),
    蓝链([["添加精准问答#你好#你好呀", "示例"], ["添加自由问答#你好#你", "自由示例"], ["问答词列表#1", "查看词库"]]),
    "",
    分区("② 延时问答（秒 / 毫秒）"),
    灰块([
      "添加延时精准问答#问题#答案#首延迟秒#答案间隔秒",
      "添加延时毫秒精准问答#问题#答案#首延迟毫秒#间隔毫秒",
      "单答案可省略间隔；多答案 1–5 条，间隔≥1 秒。",
    ]),
    蓝链([["问答系统-延时", "进入延时板块"]]),
    "",
    分区("③ 循环任务（本群定时）"),
    灰块([
      "添加循环任务#间隔秒#内容 → 开启循环任务",
      "按 ID 顺序发送，跑完一轮等「组间隔」；可设优先用户用被动回复。",
    ]),
    蓝链([["问答系统-循环", "进入循环板块"]]),
    "",
    分区("④ 板块开关（关闭=不回复）"),
    灰块([
      "关闭/开启本群问答、关闭/开启本群延迟问答",
      "关闭/开启全局问答、关闭/开启私聊问答（这两个仅主人）",
      "关闭后该板块问答不再回复，管理功能照常可用。",
    ]),
    蓝链([["问答系统-板块", "进入板块开关"]]),
    "",
    分区("⑤ 取 ID / 复读（仅主人）"),
    灰块([
      "发 `他的openid` 并 @ 一人或多人 → 列出他们的 OpenID",
      "发 `设置机器人ID#OpenID` → 写入你自己这个机器人的 ID（仅主人，多机器人同群用来识别 @自己；ID 从网页控制台或宿主处获取）",
      "发 `机器人ID` 并 @你自己（当前机器人）→ 取它自己的 OpenID（标✅的），再用 `设置机器人ID#ID` 写入",
      "发 `复读+内容` → 机器人只发原文，不加额外文字",
    ]),
    蓝链([["问答系统-取ID", "取 ID"], ["问答系统-复读", "复读"]]),
    "",
    分区("⑥ 回复模式 / 撤回"),
    灰块([
      "切换全局 / 本群 / 私聊回复模式：带艾特 或 纯文本",
      "设置本群答案撤回时间#秒数（0 为不撤回）",
    ]),
    蓝链([["问答系统-回复", "进入回复模式"]]),
    "",
    分区("⑦ 主人管理 / 清空 / 更新"),
    灰块([
      `加主人+OpenID、删主人+OpenID、查看主人列表（仅主人）`,
      "群使用开关：关闭本群使用 → 该群不输出任何消息（含菜单），仅主人发「开启本群使用」恢复",
      "清空全部精准问答 / 清空全部模糊问答（不可撤销）",
      "问答检查更新 / 问答版本 / 问答更新源（含官方签名验证）",
    ]),
    蓝链([["问答系统-主人", "主人管理"], ["问答系统-群开关", "🚫 群使用开关"], ["问答系统-清空", "清空操作"]]),
    "",
    分区("⑧ 通用说明"),
    灰块(["所有指令前可加 `/`，如 `/问答系统`。", "输入「问答系统」打开主菜单，点蓝字进入各板块。"]),
    蓝链([["问答系统", "返回主菜单"], ["我的账号", "我的 OpenID"]]),
    "",
    页脚(),
  ].join("\n");
}

const CMD_SUB = /^问答系统[-\s_]?(主人|回复|本群|全局|私聊|延时|循环|取ID|取id|复读|板块|群开关|帮助|清空)(管理)?$/;
const CMD_MAIN = /^问答系统$/;

const CMD_ADD_MASTER = /^加主人[\s+#：:]*(\S+)$/;
const CMD_DEL_MASTER = /^删主人[\s+#：:]*(\S+)$/;
const CMD_ADD_MASTER_EMPTY = /^加主人[\s+#：:]*$/;
const CMD_DEL_MASTER_EMPTY = /^删主人[\s+#：:]*$/;
const CMD_LIST_MASTER = /^查看主人列表$/;
const CMD_CLEAR_MASTER = /^清空主人$/;

// ============ 在线更新指令（仿星甲 / kzt） ============
const CMD_UPDATE_CHECK = /^(?:问答)?(?:检查更新|更新插件)$/;
const CMD_UPDATE_CONFIRM = /^(?:问答)?确认更新(?:#([\s\S]+))?$/;
const CMD_UPDATE_CANCEL = /^(?:问答)?取消更新$/;
const CMD_UPDATE_SOURCE = /^(?:问答)?更新源(?:#([\s\S]+))?$/;
const CMD_VERSION = /^(?:问答)?版本(?:信息|查询)?$/;
const 更新待确认 = new Map();

function parseAtSuffix(str) {
  if (str.endsWith("#N@")) return { content: str.slice(0, -3), at: false };
  if (str.endsWith("#Y@")) return { content: str.slice(0, -3), at: true };
  return { content: str, at: undefined };
}

function Fe(n) {
  const e = String(n ?? "").trim();
  if (!/^\d+$/.test(e)) return { ok: !1 };
  const t = Number(e);
  return !Number.isInteger(t) || t < 0 || t > 600 ? { ok: !1 } : { ok: !0, seconds: t };
}

function Be(n) {
  const e = String(n ?? "").trim();
  if (!e || !/^\d+$/.test(e)) return 1;
  const t = Number(e);
  return !Number.isInteger(t) || t < 1 ? 1 : t;
}

function qe(n, e, t) {
  const r = P(n, e), o = t.scope === "group", i = [], s = (c, a, u) => {
    const f = Object.entries(a || {});
    f.length && i.push({ title: c, total: f.length, deleteFill: u, entries: f });
  };
  if (r) {
    const c = q(n, "全局");
    s("全局精准问答", c.精准, (a) => `删除全局精准问答#${a}`), s("全局模糊问答", c.模糊, (a) => `删除全局模糊问答#${a}`), s("全局自由问答", c.自由, (a) => `删除全局自由问答#${a}`);
    s("全局延时精准问答", c.延时精准, (a) => `删除延时精准问答#${a}`), s("全局延时模糊问答", c.延时模糊, (a) => `删除延时模糊问答#${a}`);
    s("全局延时毫秒精准问答", c.延时毫秒精准, (a) => `删除延时毫秒精准问答#${a}`), s("全局延时毫秒模糊问答", c.延时毫秒模糊, (a) => `删除延时毫秒模糊问答#${a}`);
  }
  if (o) {
    const c = q(n, S(e) || "unknown");
    s("本群精准问答", c.精准, (a) => `删除精准问答#${a}`), s("本群模糊问答", c.模糊, (a) => `删除模糊问答#${a}`), s("本群自由问答", c.自由, (a) => `删除自由问答#${a}`);
    s("本群延时精准问答", c.延时精准, (a) => `删除延时精准问答#${a}`), s("本群延时模糊问答", c.延时模糊, (a) => `删除延时模糊问答#${a}`);
    s("本群延时毫秒精准问答", c.延时毫秒精准, (a) => `删除延时毫秒精准问答#${a}`), s("本群延时毫秒模糊问答", c.延时毫秒模糊, (a) => `删除延时毫秒模糊问答#${a}`);
  } else if (r) {
    const c = q(n, "私聊");
    s("私聊精准问答", c.精准, (a) => `删除私聊精准问答#${a}`), s("私聊模糊问答", c.模糊, (a) => `删除私聊模糊问答#${a}`), s("私聊自由问答", c.自由, (a) => `删除私聊自由问答#${a}`);
    s("私聊延时精准问答", c.延时精准, (a) => `删除私聊延时精准问答#${a}`), s("私聊延时模糊问答", c.延时模糊, (a) => `删除私聊延时模糊问答#${a}`);
    s("私聊延时毫秒精准问答", c.延时毫秒精准, (a) => `删除私聊延时毫秒精准问答#${a}`), s("私聊延时毫秒模糊问答", c.延时毫秒模糊, (a) => `删除私聊延时毫秒模糊问答#${a}`);
  }
  return i;
}

function Ne(n) {
  const e = [];
  for (const t of n) t.entries.forEach(([r, o], i) => {
    e.push({ title: t.title, total: t.total, index: i + 1, question: r, answer: o, deleteFill: t.deleteFill(r), cost: Re(o) });
  });
  return e;
}

/**
 * 列表展示用的答案清洗（v1.5.1）：
 * 存储 raw = 答案正文 + \u0000首延迟\u0004间隔 + \u0001at=0/1 + \u0002mention=xxx
 * 之前直接把 raw 塞进 An()，导致「答案92000 0」「mention=BF86...」裸露。
 * 用 parseStoredEntry 正确剥离，只显示正文；多答案用「 / 」连接。
 */
function 列表答案正文(raw) {
  const p = parseStoredEntry(raw);
  if (!p) return "";
  // parseStoredEntry 的 answer 是第一条；多答案需要全部展示
  const 正文 = Array.isArray(p.answers) && p.answers.length ? p.answers.join(" / ") : p.answer;
  return String(正文 ?? "");
}

// 问答列表项：问题用正常黑字，答案与操作放灰色引用块（星甲同款层次）
async function ze(n, e, t, r) {
  if (!r.length) return "";
  // v1.6.7：测试问答按钮此前填入旧语法 <@!ID> 前缀，QQ 输入框不识别、原样显示成乱码文本
  // （用户截图），且旧语法官方已标注即将弃用。全量消息下不带 @ 也能触发问答，故只填问题文本。
  let o = `${大标题(`${e}（${t}）`)}\n`;
  for (const i of r) {
    const 纯答案 = 列表答案正文(i.answer);
    const s = await An(n, 纯答案, 96);
    const testBtn = kn(i.question, "测试问答");
    o += `\n${分区(`${i.index}. ${i.question}`)}\n`;
    o += 灰块([s || Hn(纯答案), `删除：${kn(i.deleteFill, "删除")}　测试：${testBtn}`]) + "\n";
  }
  return o;
}

function He(n, e, t) {
  const r = [`第 ${e}/${t} 页`];
  return 灰块([
    ...r,
    ...(e > 1 ? [kn(`${n}#${e - 1}`, "上一页")] : []),
    ...(e < t ? [kn(`${n}#${e + 1}`, "下一页")] : []),
  ]);
}

function F(n) { return n === "全局" || n === "私聊" ? n : "本群"; }

async function Je(n, e, t, r, 仅正文 = false) {
  const o = yn(e);
  // 保留空格：只用 trim 判断是否为空，真正入库的 c 原样保留（含前后/中间空格）
  let c = typeof r === "string" ? r : "";
  if (!c.trim()) {
    const i = o.match(Le), s = o.match(De);
    c = i ? o.slice(i[0].length) : "";
  }
  c = 剥艾特标记(c); // 去掉 <qqbot-at-user …/> / <@openid>，openid 另存元数据
  let a = [];
  try { a = await Se(n, e); } catch (f) { return { ok: !1, error: f?.message || "图片下载失败，添加已取消" }; }
  let u = c;
  for (const f of a) u += `[img:${f}]`;
  const 被艾特 = 取被艾特者(e, r, 仅正文);
  // 只有艾特没有文字也算有效答案：回复时会渲染成 @用户 标签
  const 有内容 = u.trim().length > 0 || 被艾特.length > 0;
  return 有内容 ? t.trim() ? { ok: !0, content: u, mention: 被艾特.join(",") } : { ok: !1, error: "必填参数缺失！请带上问题。" } : { ok: !1, error: "答案不能为空～文字或图片至少要有一样哦" };
}

async function fn(n, e, t, r, o, i, s, c, delay = 0, atOverride = undefined) {
  const fileSuffix = delay > 0 ? `延时${o}` : o;
  if (r === "添加") {
    let at = atOverride, answer = c;
    if (at === undefined) { const parsed = parseAtSuffix(answer); answer = parsed.content; at = parsed.at; }
    const a = await Je(n, e, s, answer, fileSuffix === "自由");
    if (a.ok === !1) return await _(n, t, e, 反馈("添加失败", [a.error])), !0;
    const 重复 = 查重问题(n, s, i, fileSuffix);
    if (重复 != null) return await _(n, t, e, 反馈("添加失败 · 问题重复", [查重提示(重复)])), !0;
    let finalContent = a.content;
    if (delay > 0) finalContent = `${finalContent}\u0000${delay}`;
    if (at !== undefined) finalContent = `${finalContent}\u0001at=${at ? 1 : 0}`;
    if (a.mention) finalContent = `${finalContent}\u0002mention=${a.mention}`;
    qn(n, i, fileSuffix, s, finalContent);
    const f = F(i), p = await An(n, a.content, 96);
    const 明细 = [`**问：** ${s}`, `**答：** ${p}`];
    if (delay > 0) 明细.push(`**延迟：** ${delay} 秒`);
    if (fileSuffix === "自由") {
      明细.push("**说明：** 此问答设置支持群聊和全局；以问题开头即触发，剩余文字拼在答案后。答案含 @ 才艾特指定的人，否则普通消息输出（不受回复模式控制）。");
    } else {
      明细.push(`**回复模式：** ${at === undefined ? "使用默认" : (at ? "艾特" : "纯文本")}`);
    }
    return await je(n, t, e, 反馈(`已新增 ${f}${fileSuffix}问答`, 明细), jn(e, t)), !0;
  }
  return r === "删除" ? s ? Nn(n, i, fileSuffix, s) ? (await _(n, t, e, 反馈(`已删除 ${F(i)}${fileSuffix}问答`, [`问题：\`${s}\``])), !0) : (await _(n, t, e, 反馈("删除失败", ["没有这个问题，可先发「问答词列表」查看。"])), !0) : (await _(n, t, e, 反馈("参数缺失", ["请带上要删除的问题。"])), !0) : r === "清空" ? (N(n, i, fileSuffix), await _(n, t, e, 反馈(`已清空 ${F(i)}${fileSuffix}问答`, ["该范围词库已清空。"])), !0) : !1;
}

async function fnMs(n, e, t, r, o, i, s, c, delayMs = 0, atOverride = undefined) {
  const fileSuffix = delayMs > 0 ? `延时毫秒${o}` : o;
  if (r === "添加") {
    let at = atOverride, answer = c;
    if (at === undefined) { const parsed = parseAtSuffix(answer); answer = parsed.content; at = parsed.at; }
    const a = await Je(n, e, s, answer);
    if (a.ok === !1) return await _(n, t, e, 反馈("添加失败", [a.error])), !0;
    const 重复 = 查重问题(n, s, i, fileSuffix);
    if (重复 != null) return await _(n, t, e, 反馈("添加失败 · 问题重复", [查重提示(重复)])), !0;
    let finalContent = a.content;
    if (delayMs > 0) finalContent = `${finalContent}\u0000${delayMs}`;
    if (at !== undefined) finalContent = `${finalContent}\u0001at=${at ? 1 : 0}`;
    qn(n, i, fileSuffix, s, finalContent);
    const f = F(i), p = await An(n, a.content, 96);
    const 明细 = [`**问：** ${s}`, `**答：** ${p}`];
    if (delayMs > 0) 明细.push(`**延迟：** ${delayMs} 毫秒`);
    if (fileSuffix === "自由") {
      明细.push("**说明：** 此问答设置支持群聊和全局；以问题开头即触发，剩余文字拼在答案后。答案含 @ 才艾特指定的人，否则普通消息输出（不受回复模式控制）。");
    } else {
      明细.push(`**回复模式：** ${at === undefined ? "使用默认" : (at ? "艾特" : "纯文本")}`);
    }
    return await je(n, t, e, 反馈(`已新增 ${f}${fileSuffix}问答`, 明细), jn(e, t)), !0;
  }
  return r === "删除" ? s ? Nn(n, i, fileSuffix, s) ? (await _(n, t, e, 反馈(`已删除 ${F(i)}${fileSuffix}问答`, [`问题：\`${s}\``])), !0) : (await _(n, t, e, 反馈("删除失败", ["没有这个问题，可先发「问答词列表」查看。"])), !0) : (await _(n, t, e, 反馈("参数缺失", ["请带上要删除的问题。"])), !0) : r === "清空" ? (N(n, i, fileSuffix), await _(n, t, e, 反馈(`已清空 ${F(i)}${fileSuffix}问答`, ["该范围词库已清空。"])), !0) : !1;
}

/**
 * 解析延时问答的答案段（v1.4.0）。
 * 旧格式：答案#延迟[#N@|#Y@]
 * 新格式：答案1#...#答案N#首延迟#间隔延迟[#N@|#Y@]（N=1..5，末尾两段均为数字）
 * 返回 { 答案组, 首延迟, 间隔, at }，不合法返回 null（原因在 reason）。
 */
function 解析延时答案(ans, 单位) {
  // 首答案延迟下限：毫秒版 1 毫秒，秒版 1 秒
  // 答案之间的间隔下限：统一 1 秒（毫秒版 1000 毫秒）——这是用户明确区分的口径
  const 上限 = 单位 === '秒' ? 60 : 60000;
  const 首下限 = 1;
  const 间隔下限 = 单位 === '秒' ? 1 : 1000;
  let 段 = String(ans ?? '').split('#').map((x) => x);
  while (段.length && 段[段.length - 1] === '') 段.pop();
  let at;
  const 尾 = 段[段.length - 1];
  if (尾 === 'N@' || 尾 === 'Y@') { at = 尾 === 'Y@'; 段.pop(); }
  if (段.length < 2) return { reason: `格式不正确：至少要有「问题#答案#延迟」` };
  const 是数 = (x) => /^\d+$/.test(String(x ?? '').trim());
  let 答案组, 首延迟, 间隔;
  if (段.length >= 3 && 是数(段[段.length - 1]) && 是数(段[段.length - 2])) {
    答案组 = 段.slice(0, -2);
    首延迟 = Number(段[段.length - 2]);
    间隔 = Number(段[段.length - 1]);
  } else {
    答案组 = 段.slice(0, -1);
    首延迟 = Number(段[段.length - 1]);
    间隔 = 0;
  }
  if (!是数(段[段.length - 1])) return { reason: `格式不正确：最后一段需为整数${单位}` };
  if (!Number.isFinite(首延迟) || 首延迟 < 首下限 || 首延迟 > 上限)
    return { reason: `首延迟需为 **${首下限}–${上限}** 的整数${单位}` };
  if (答案组.length > 1) {
    // 只有多答案才校验「答案之间间隔」；单答案时 0 表示无间隔，合法
    if (!Number.isFinite(间隔) || 间隔 < 间隔下限 || 间隔 > 上限)
      return { reason: `答案间隔需为 **${间隔下限}–${上限}** 的整数${单位}（不得小于 1 秒）` };
  }
  if (答案组.length < 1 || 答案组.length > 5) return { reason: '延迟问答支持 1–5 个答案' };
  return { 答案组, 首延迟, 间隔, at };
}

/**
 * 多答案延时问答（v1.4.0）：一次添加 1–5 个答案，命中后分多条消息被动回复。
 * 参数：o=精准/模糊, i=范围标识, s=问题, 答案组=数组, 首延迟/间隔=毫秒（均≥1000）。
 * 存储：答案用 \u0003 分隔，延迟字段为「首延迟\u0004间隔」；与旧单答案格式完全兼容。
 */
async function fnDelay(n, e, t, r, o, i, s, 答案组, 首延迟, 间隔, atOverride = undefined, 单位 = '毫秒') {
  const fileSuffix = 单位 === '秒' ? `延时${o}` : `延时毫秒${o}`;
  if (r === "添加") {
    const 答组 = (Array.isArray(答案组) ? 答案组 : [答案组]).map((x) => String(x ?? ''));
    if (答组.length < 1 || 答组.length > 5) return await _(n, t, e, 反馈("添加失败", ["延迟问答最多支持 5 个答案。"])), !0;
    if (ye(e).length) return await _(n, t, e, 反馈("添加失败", ["多答案延时问答不支持带附件（图片 / 视频 / 文件）。"])), !0;
    let at = atOverride;
    const 清洗 = 答组.map((x) => {
      let a = x;
      if (at === undefined) { const p = parseAtSuffix(a); a = p.content; if (at === undefined) at = p.at; }
      return 剥艾特标记(a);
    });
    const 被艾特 = 取被艾特者(e, 答组.join(' '));
    const 人 = 被艾特.join(',');
    if (!清洗.some((x) => x.trim()) && !人) return await _(n, t, e, 反馈("添加失败", ["答案不能为空～文字或图片至少要有一样哦"])), !0;
    const 重复 = 查重问题(n, s, i, fileSuffix);
    if (重复 != null) return await _(n, t, e, 反馈("添加失败 · 问题重复", [查重提示(重复)])), !0;
    let finalContent = 清洗.join(多答分隔);
    finalContent = `${finalContent}\u0000${首延迟}${延迟分隔}${间隔}`;
    if (at !== undefined) finalContent = `${finalContent}\u0001at=${at ? 1 : 0}`;
    if (人) finalContent = `${finalContent}\u0002mention=${人}`;
    qn(n, i, fileSuffix, s, finalContent);
    const 明细 = [`**问：** ${s}`];
    for (let k = 0; k < 清洗.length; k += 1) 明细.push(`**答${k + 1}：** ${await An(n, 清洗[k], 60)}`);
    明细.push(`**首延迟：** ${首延迟} 毫秒`, `**答案间隔：** ${间隔} 毫秒`, `**回复模式：** ${at === undefined ? "使用默认" : (at ? "艾特" : "纯文本")}`);
    return await je(n, t, e, 反馈(`已新增 ${F(i)}${fileSuffix}问答 · ${清洗.length} 条答案`, 明细), jn(e, t)), !0;
  }
  return r === "删除" ? s ? Nn(n, i, fileSuffix, s) ? (await _(n, t, e, 反馈(`已删除 ${F(i)}${fileSuffix}问答`, [`问题：\`${s}\``])), !0) : (await _(n, t, e, 反馈("删除失败", ["没有这个问题，可先发「问答词列表」查看。"])), !0) : (await _(n, t, e, 反馈("参数缺失", ["请带上要删除的问题。"])), !0) : r === "清空" ? (N(n, i, fileSuffix), await _(n, t, e, 反馈(`已清空 ${F(i)}${fileSuffix}问答`, ["该范围词库已清空。"])), !0) : !1;
}

async function Qe(n, e, t, r, o) {
  const i = P(n, e), s = t.scope === "group", c = qe(n, e, t);
  if (!c.length) return !i && !s ? "" : 反馈("暂无问答", [i ? "当前范围还没有问答，先添加一条吧。" : "本群还没有问答，联系群主或管理员添加。"]);
  const a = Ne(c), u = c.length * Ae, f = Me(a, u), p = f.length;
  if (!p) return 反馈("暂无问答", [i ? "当前范围还没有问答，先添加一条吧。" : "本群还没有问答，联系群主或管理员添加。"]);
  if (r > p) return 反馈("页码越界", [`共 ${p} 页，请重新选择页码。`]);
  const y = f[r - 1] || [], g = [];
  for (const m of y) {
    const b = g[g.length - 1];
    b && b.title === m.title ? b.items.push(m) : g.push({ title: m.title, total: m.total, items: [m] });
  }
  const $ = [];
  for (const m of g) $.push(await ze(n, m.title, m.total, m.items));
  const M = $.filter(Boolean).join("\n\n"), C = He(o, r, p);
  return C ? `${M}\n\n${C}` : M;
}

// ============ 在线更新：检查 / 确认 / 风险确认 / 下载源 ============
function 签名摘要(签) {
  if (!签) return "⚠️ 签名信息未获取";
  return `${签.官方已验证 ? "✅ 官方签名已验证" : "⚠️ 官方签名未通过"}：${签.原因 || ""}`;
}
function 更新键(n, e) { return `${j(e) || "unknown"}@${e.scope || "c2c"}`; }

async function 检查更新(n, e, t, 目标版本 = "") {
  const 当前 = 本插件版本(n);
  const 源 = 取更新源(读更新设置(n.dataPath).源);
  const 查 = await 查最新发布(目标版本, 读GitHub令牌(n));
  if (!查.ok) {
    await _(n, t, e, 反馈("检查更新失败", [
      `当前版本：**v${当前}**`,
      查.原因,
      `发布页：https://github.com/${更新仓库}/releases`,
    ]), buildKeyboard([[kbBtn("qa_up_retry", "重新检查", "问答检查更新"), kbBtn("qa_up_src", "切换下载源", "问答更新源")]]));
    return;
  }
  const 比较 = 比较更新版本(查.版本, 当前);
  const 签 = 查.签名;
  更新待确认.set(更新键(n, e), { 版本: 查.版本, 源: 源.键, 到期: Date.now() + 10 * 60 * 1000 });
  const 文本 = [
    大标题("问答系统 · 在线更新"),
    "",
    分区("版本对比"),
    灰块([
      `当前 **v${当前}** → 最新 **v${查.版本}**`,
      `状态：**${比较 > 0 ? "发现新版本" : 比较 < 0 ? "目标是旧版本" : "已是最新版本"}**`,
    ]),
    "",
    分区("官方签名"),
    灰块([签名摘要(签)]),
    "",
    分区("详情"),
    灰块([
      `下载源：${源.名}`,
      查.发布时间 ? `发布时间：${String(查.发布时间).slice(0, 10)}` : "",
      查.资产大小 ? `包大小：${Math.round(查.资产大小 / 1024)} KB` : "",
    ].filter(Boolean)),
    "",
    灰块([
      "更新会替换插件文件并自动重载，聊天会短暂中断，问答数据不会丢失。",
      比较 > 0 || 比较 < 0 ? "确认无误请点【确认更新】；若签名未通过，会要求再次确认风险。" : "",
    ].filter(Boolean)),
  ].join("\n");
  await _(n, t, e, 文本, buildKeyboard([
    [kbBtn("qa_up_go", "确认更新", "确认更新"), kbBtn("qa_up_risk", "承担风险更新", "确认更新#风险")],
    [kbBtn("qa_up_src", "切换下载源", "问答更新源"), kbBtn("qa_up_cancel", "取消更新", "取消更新", 0)],
  ]));
}

async function 执行确认更新(n, e, t, 参数文本 = "") {
  const 段 = String(参数文本 || "").split("#").map((x) => x.trim()).filter(Boolean);
  const 接受风险 = 段.some((x) => /^风险$|风险确认|确认风险|acceptRisk/i.test(x));
  const 指定版本 = 段.find((x) => /^v?\d+\.\d+\.\d+$/i.test(x))?.replace(/^v/i, "") || "";
  const 待 = 更新待确认.get(更新键(n, e));
  更新待确认.delete(更新键(n, e));
  if (!指定版本 && (!待 || 待.到期 < Date.now())) {
    await _(n, t, e, 反馈("无法确认更新", ["请先发「问答检查更新」查看版本，再发「确认更新」。"]));
    return;
  }
  const 目标版本 = 指定版本 || 待.版本;
  const 当前 = 本插件版本(n);
  if (比较更新版本(目标版本, 当前) <= 0) {
    await _(n, t, e, 反馈("版本检查未通过", [`目标版本 v${目标版本} 不高于当前版本 v${当前}；每次更新都必须升版本号。`]));
    return;
  }
  const 安装源 = 解析安装源目录(n);
  const 插件目录 = String(n.pluginPath || "").trim();
  if (!插件目录 || !w.existsSync(插件目录)) { await _(n, t, e, 反馈("更新已取消", ["识别不到插件运行目录。"])); return; }
  if (!安装源) { await _(n, t, e, 反馈("更新已取消", ["识别不到安装源目录 plugins/GF-plugin-wenda；只写运行副本会被重载时的旧文件覆盖回去。"])); return; }
  await _(n, t, e, 反馈("正在更新", [`目标版本：**v${目标版本}**`, "下载、校验、备份需要一点时间，请稍候…"]));
  const 结果 = await 执行更新({
    插件目录, 安装源目录: 安装源, dataPath: n.dataPath, 目标版本,
    源键: 指定版本 ? 取更新源(读更新设置(n.dataPath).源).键 : (待?.源 || 取更新源(读更新设置(n.dataPath).源).键),
    允许无签名: 接受风险, 令牌: 读GitHub令牌(n),
  });
  if (!结果.ok) {
    const 提示 = 反馈(`更新失败 · ${结果.阶段}`, [
      结果.原因 || "",
      结果.需要风险确认 ? "如确认来源可信并愿意承担风险，请发「确认更新#风险」继续。" : "",
    ].filter(Boolean));
    await _(n, t, e, 提示, buildKeyboard([[kbBtn("qa_up_risk2", "承担风险更新", "确认更新#风险"), kbBtn("qa_up_cancel2", "取消更新", "取消更新", 0)]]));
    return;
  }
  await _(n, t, e, 反馈(`已更新到 v${结果.新版本}`, [
    `旧版本：**v${结果.旧版本 || "未知"}**`,
    `下载源：${结果.下载源}`,
    `${签名摘要(结果.签名)}${结果.风险已确认 ? "（你已确认承担风险）" : ""}`,
    "备份位置：插件目录同级的 .bak-* 目录",
    "插件将在 2.5 秒后自动重载。",
  ]));
  setTimeout(async () => {
    try {
      const pm = n.pluginManager;
      if (pm && typeof pm.reloadPlugin === "function") await pm.reloadPlugin(更新插件ID);
      else n.logger?.warn?.("[GF_qa] 宿主未提供 pluginManager.reloadPlugin，请手动重载插件");
    } catch (err) { n.logger?.error?.("[GF_qa] 自更新后重载失败:", err); }
  }, 2500);
}

async function 切换更新源(n, e, t, 参数 = "") {
  const 键 = String(参数 || "").trim().toLowerCase();
  if (键) {
    if (!更新下载源表.some((x) => x.键 === 键)) { await _(n, t, e, 反馈("切换失败", ["未知下载源，可选：direct / api / ghproxy / catmak。"])); return; }
    写更新设置(n.dataPath, { 源: 键 });
    await _(n, t, e, 反馈("下载源已切换", [`当前：**${取更新源(键).名}**（${键}）`]));
    return;
  }
  const 当前 = 取更新源(读更新设置(n.dataPath).源).键;
  await _(n, t, e, [
    大标题("下载源"),
    "",
    分区("可选源"),
    灰块([
      ...更新下载源表.map((x) => `${x.键 === 当前 ? "**当前**" : "·"} ${x.键} — ${x.名}`),
      "点击按钮直接切换；选好后发「问答检查更新」。",
    ]),
  ].join("\n"), buildKeyboard([更新下载源表.map((x) => kbBtn(`qa_src_${x.键}`, x.名, `问答更新源#${x.键}`))]));
}

/**
 * 板块开关指令（v1.4.6；v1.8.0 新增自由问答板块）：
 *   开启/关闭本群问答、本群延迟问答（兼容"延时"）、自由问答、
 *   全局问答、私聊问答（后两个仅主人）、查看板块开关。
 * 本群隔离、默认全开。
 */
async function 处理板块开关(n, e, t, r) {
  // 把「开启本群问答」等指令归一成「开启板块#本群问答」
  let 规 = r;
  const 直接 = r.match(/^(开启|关闭)(本群问答|本群延迟问答|本群延时问答|自由问答|全局问答|私聊问答)$/);
  if (直接) 规 = `${直接[1]}板块#${直接[2]}`;
  const 开板 = 规.match(/^开启板块#?(.+)$/);
  const 关板 = 规.match(/^关闭板块#?(.+)$/);
  const 查看 = /^查看板块开关$/.test(r);
  if (!开板 && !关板 && !查看) return false;
  if (t.scope !== "group") { await _(n, t, e, 反馈("范围限制", ["板块开关仅支持在群聊中使用。"])); return true; }
  if (!B(n, e)) { await _(n, t, e, 反馈("权限不足", ["只有主人或本群群主 / 管理员才能操作板块开关。"])); return true; }
  // 防跨群泄露：拿不到群号就拒绝，绝不用 "unknown" 当键（否则所有异常事件共享同一开关）
  const gid = S(e);
  if (!gid) { await _(n, t, e, 反馈("操作失败", ["无法定位本群，请稍后重试。"])); return true; }
  if (查看) {
    const 列 = 板块状态(n, gid).map((x) => `**${x.键}** · ${x.开 ? "开启" : "关闭"}${x.仅主人 ? "（仅主人）" : ""}`);
    await _(n, t, e, 反馈("板块开关 · 本群", 列));
    return true;
  }
  const 名 = 开板 ? 开板[1] : 关板[1];
  const 键 = 板块归一(名);
  if (!键) {
    await _(n, t, e, 反馈("操作失败", [`没有这个板块：「${名}」。`, `可用板块：${板块列表.map((x) => x.键).join('、')}。`]));
    return true;
  }
  if (板块仅主人(键) && !P(n, e)) {
    await _(n, t, e, 反馈("权限不足", [`「${键}」仅主人可以操作。`]));
    return true;
  }
  if (开板) 板块开(n, gid, 键); else 板块关(n, gid, 键);
  await _(n, t, e, 反馈(开板 ? "板块已开启" : "板块已关闭", [`「${键}」已${开板 ? "开启" : "关闭"}。`]));
  return true;
}

/**
 * 群总开关（v1.5.7）：仅主人可关闭/开启**当前群**使用问答系统。
 *  关闭本群使用 / 开启本群使用：操作当前群（需群聊）。
 *  查看群开关：列出所有已关闭的群（仅主人）。
 * 关闭后该群完全静默，恢复只能由主人在该群发「开启本群使用」——见入口拦截。
 * 返回 true 表示已消费该指令。
 */
async function 处理群开关(n, e, t, r) {
  const 关本 = CMD_关本群.test(r);
  const 开本 = CMD_开本群.test(r);
  const 查看 = CMD_查群开关.test(r);
  if (!关本 && !开本 && !查看) return false;

  // 仅主人（固定操作者 + masters），群主/管理员不行
  if (!P(n, e)) {
    await _(n, t, e, 反馈("权限不足", ["群使用开关仅主人可操作，群主 / 管理员不能使用。"]));
    return true;
  }
  if (查看) {
    const 列 = 群关闭列表(n);
    await _(n, t, e, 反馈("群开关 · 已关闭的群", 列.length
      ? 列.map((x) => `🚫 \`${x}\``)
      : ["当前没有关闭任何群。"]));
    return true;
  }
  if (t.scope !== "group") {
    await _(n, t, e, 反馈("范围限制", ["本群开关仅支持在群聊中使用。"]));
    return true;
  }
  const gid = S(e) || "unknown";
  const 要开 = 开本;
  if (要开) 群开(n, gid); else 群关(n, gid);
  await _(n, t, e, 反馈(要开 ? "群使用已开启" : "群使用已关闭", [
    `本群（\`${gid}\`）已${要开 ? "开启" : "关闭"}问答系统。`,
    要开 ? "本群已恢复正常回复。" : "关闭后本群**不输出任何消息（含菜单）**；如要恢复，请主人在本群发「开启本群使用」。",
  ]));
  return true;
}

/**
 * 模糊问答「是否处理有艾特的消息」开关（v1.6.0）。
 * 权限：主人 + 本群群主/管理员（B）；仅群聊；默认开。
 * 关：带 @ 的消息不触发三种模糊问答（模糊 / 延时模糊 / 延时毫秒模糊），精准问答不受影响。
 */
async function 处理模糊艾特开关(n, e, t, r) {
  const 关 = CMD_关模糊艾特.test(r);
  const 开 = CMD_开模糊艾特.test(r);
  const 查 = CMD_查模糊艾特.test(r);
  if (!关 && !开 && !查) return false;
  if (t.scope !== "group") {
    await _(n, t, e, 反馈("范围限制", ["本开关仅支持在群聊中使用。"]));
    return true;
  }
  if (!B(n, e)) {
    await _(n, t, e, 反馈("权限不足", ["只有主人或本群群主 / 管理员才能操作此开关。"]));
    return true;
  }
  // 防跨群泄露：拿不到群号就拒绝，绝不用 "unknown" 当键（否则所有异常事件共享同一开关）
  const gid = S(e);
  if (!gid) {
    await _(n, t, e, 反馈("操作失败", ["无法定位本群，请稍后重试。"]));
    return true;
  }
  if (查) {
    const 当前 = 板块是否开(n, gid, 键_模糊处理艾特) ? "开启" : "关闭";
    await _(n, t, e, 反馈("模糊问答 · 艾特消息", [`当前：**${当前}**（默认开启）。`, 蓝链([
      [开 ? "✅ 已开启" : "开启模糊问答艾特", "开启模糊问答艾特"],
      [关 ? "❌ 已关闭" : "关闭模糊问答艾特", "关闭模糊问答艾特"],
    ])]));
    return true;
  }
  if (开) 板块开(n, gid, 键_模糊处理艾特); else 板块关(n, gid, 键_模糊处理艾特);
  await _(n, t, e, 反馈(开 ? "模糊问答艾特已开启" : "模糊问答艾特已关闭", [
    `本群模糊问答处理带 @ 的消息已${开 ? "开启" : "关闭"}。`,
    开 ? "带 @ 的消息会照常触发模糊问答。" : "带 @ 的消息不再触发模糊问答（精准问答与其他功能照常）。",
  ]));
  return true;
}

/**
 * v1.7.9：复读开关 + 识别全量消息开关（含忽略问答子项）。
 * 本群隔离、默认开/默认不忽略问答；严格按 S(e) 取群号，拿不到就拒绝，防跨群泄露。
 * 复读开关仅主人 P；识别全量消息及其子项 主人+群主/管理员 B。
 */
async function 处理新开关(n, e, t, r) {
  const 关复读 = CMD_关复读.test(r), 开复读 = CMD_开复读.test(r), 查复读 = CMD_查复读.test(r);
  const 关全量 = CMD_关识别全量.test(r), 开全量 = CMD_开识别全量.test(r), 查全量 = CMD_查识别全量.test(r);
  const 开忽问 = CMD_开忽略问答.test(r), 关忽问 = CMD_关忽略问答.test(r);
  if (!关复读 && !开复读 && !查复读 && !关全量 && !开全量 && !查全量 && !开忽问 && !关忽问) return false;
  if (t.scope !== "group") {
    await _(n, t, e, 反馈("范围限制", ["以上开关仅支持在群聊中使用。"]));
    return true;
  }
  const 仅主人 = 关复读 || 开复读 || 查复读;
  if (仅主人 ? !P(n, e) : !B(n, e)) {
    await _(n, t, e, 反馈("权限不足", [仅主人 ? "复读开关仅主人可用。" : "只有主人或本群群主 / 管理员才能操作此开关。"]));
    return true;
  }
  const gid = S(e);
  if (!gid) { await _(n, t, e, 反馈("操作失败", ["无法定位本群，请稍后重试。"])); return true; }

  if (查复读 || 开复读 || 关复读) {
    const 当前 = 板块读值(n, gid, 键_复读, true);
    if (开复读) 板块设置(n, gid, 键_复读, true);
    else if (关复读) 板块设置(n, gid, 键_复读, false);
    const 现 = 开复读 ? true : 关复读 ? false : 当前;
    await _(n, t, e, 反馈(查复读 ? "复读开关" : 现 ? "复读已开启" : "复读已关闭", [
      `本群复读功能：**${现 ? "开启" : "关闭"}**（默认开启）。`,
      蓝链([[现 ? "✅ 已开启" : "开启复读", "开启复读"], [现 ? "关闭复读" : "❌ 已关闭", "关闭复读"]]),
    ]));
    return true;
  }

  const 全量 = 板块读值(n, gid, 键_识别全量消息, true);
  const 忽问 = 板块读值(n, gid, 键_全量忽略问答, false);
  if (开忽问 || 关忽问) {
    板块设置(n, gid, 键_全量忽略问答, 开忽问);
    await _(n, t, e, 反馈(开忽问 ? "全量忽略问答已开启" : "全量忽略问答已关闭", [
      `当前识别全量消息：**${全量 ? "开启" : "关闭"}**；忽略不带 @ 的问答：**${开忽问 ? "开启" : "关闭"}**（默认关闭）。`,
      "仅当「识别全量消息」关闭时生效；带 @ 的消息与私聊不受影响。",
    ]));
    return true;
  }
  if (查全量) {
    await _(n, t, e, 反馈("识别全量消息", [
      `当前：**${全量 ? "开启" : "关闭"}**（默认开启）。`,
      `关闭后只识别带 @ 的消息；不带 @ 的管理指令已忽略，问答**${忽问 ? "也忽略" : "照常触发"}**。`,
      蓝链([
        [全量 ? "✅ 已开启" : "开启识别全量消息", "开启识别全量消息"],
        [全量 ? "关闭识别全量消息" : "❌ 已关闭", "关闭识别全量消息"],
        [忽问 ? "❌ 已忽略问答" : "开启全量忽略问答", "开启全量忽略问答"],
        [忽问 ? "关闭全量忽略问答" : "✅ 问答照常", "关闭全量忽略问答"],
      ]),
    ]));
    return true;
  }
  if (开全量) 板块设置(n, gid, 键_识别全量消息, true);
  else 板块设置(n, gid, 键_识别全量消息, false);
  const 现 = 开全量;
  await _(n, t, e, 反馈(现 ? "识别全量消息已开启" : "识别全量消息已关闭", [
    现 ? "本群恢复识别所有消息（带不带 @ 均处理）。" : "本群现在只识别带 @ 的消息；不带 @ 的管理指令已忽略，问答照常触发。",
    现 ? "" : `如需连问答也忽略，发「开启全量忽略问答」（当前：**${忽问 ? "已忽略" : "照常触发"}**）。`,
    蓝链([[现 ? "✅ 已开启" : "开启识别全量消息", "开启识别全量消息"], [现 ? "关闭识别全量消息" : "❌ 已关闭", "关闭识别全量消息"]]),
  ].filter(Boolean)));
  return true;
}

/**
 * 循环任务指令处理（v1.4.3）。返回 true 表示已消费该指令。
 * 权限：主人 + 本群群主/管理员（B）；仅群聊；发送全部走主动消息。
 */
async function 处理循环指令(n, e, t, r, rRaw) {
  const 循 = r.match(/^(开启|关闭)循环任务$/);
  const 通 = r.match(/^(开启|关闭)循环通知$/);
  const 清 = /^清空循环任务$/.test(r);
  const 看 = r.match(/^查看循环任务(?:#(\d+))?$/);
  const 删 = r.match(/^删除循环任务#(\d+)$/);
  const 加 = r.match(/^添加循环任务#(\d+)#([\s\S]+)$/);
  const 改隔 = r.match(/^设置循环间隔#(\d+)#(\d+)$/);
  const 改文 = r.match(/^设置循环内容#(\d+)#([\s\S]+)$/);
  const 改时 = r.match(/^设置循环时间#(\d+)$/);
  const 设优 = r.match(/^设置循环优先用户#([\s\S]*)$/);
  const 看优 = /^查看循环优先用户$/.test(r);
  const 清优 = /^清除循环优先用户$/.test(r);
  if (!循 && !通 && !清 && !看 && !删 && !加 && !改隔 && !改文 && !改时 && !设优 && !看优 && !清优) return false;

  if (t.scope !== "group") {
    await _(n, t, e, 反馈("范围限制", ["循环任务仅支持在群聊中使用。"]));
    return true;
  }
  if (!B(n, e)) {
    await _(n, t, e, 反馈("权限不足", ["只有主人或本群群主/管理员才能使用循环任务。"]));
    return true;
  }
  const gid = S(e) || "unknown";

  // 开关：开轮（立即发第一条）/ 停止并落盘
  if (循) {
    const 开 = 循[1] === "开启";
    const 组 = 循环读组(n, gid) || { 开启: false, 通知: false, 组间隔: 60, 任务: [], 游标: 0, 下次: 0, 创建者: "" };
    组.开启 = 开;
    if (!开) { 组.下次 = 0; 循环停止(n, gid); }
    循环写组(n, gid, 组);
    if (开 && 组.任务.length) 循环开轮(n, gid, { 立即: true });
    const 提 = 开 ? (组.任务.length ? `已开启，本轮将从第 1 条开始执行。` : "已开启，请先添加任务。") : "已关闭，本群循环任务停止。";
    await _(n, t, e, 反馈(开 ? "循环任务已开启" : "循环任务已关闭", [提]));
    return true;
  }

  if (通) {
    const 开 = 通[1] === "开启";
    const 组 = 循环读组(n, gid) || { 开启: false, 通知: false, 组间隔: 60, 任务: [], 游标: 0, 下次: 0, 创建者: "" };
    组.通知 = 开;
    循环写组(n, gid, 组);
    await _(n, t, e, 反馈(开 ? "轮前通知已开启" : "轮前通知已关闭", [开 ? "每轮开始前会发送一条通知到本群。" : "不再发送轮前通知。"]));
    return true;
  }

  if (清) {
    循环停止(n, gid);
    循环删组(n, gid);
    await _(n, t, e, 反馈("已清空循环任务", ["本群全部任务已删除，开关与设置已重置。"]));
    return true;
  }

  if (看) {
    const 组 = 循环读组(n, gid);
    if (!组 || !组.任务.length) { await _(n, t, e, 反馈("暂无循环任务", ["先发「添加循环任务#间隔秒#内容」。"])); return true; }
    const id = 看[1] ? Number(看[1]) : 0;
    if (id && (id < 1 || id > 组.任务.length)) { await _(n, t, e, 反馈("查看失败", [`没有 ID ${id} 的任务，当前共 ${组.任务.length} 条。`])); return true; }
    const 行 = id ? [组.任务[id - 1]] : 组.任务;
    const 明细 = 行.map((x, k) => `**${id || k + 1}.** 间隔 ${x.间隔} 秒 · ${x.mention ? "含艾特 · " : ""}${x.内容.slice(0, 60)}${x.内容.length > 60 ? "…" : ""}`);
    明细.unshift(`状态：**${组.开启 ? "运行中" : "已关闭"}** · 通知：**${组.通知 ? "开" : "关"}** · 组间隔：**${组.组间隔} 秒**`);
    await _(n, t, e, 反馈(`循环任务${id ? ` #${id}` : "列表"}`, 明细));
    return true;
  }

  if (删) {
    const 组 = 循环读组(n, gid);
    if (!组 || !循环删任务(组, 删[1])) { await _(n, t, e, 反馈("删除失败", ["没有这个 ID，可先发「查看循环任务」。"])); return true; }
    循环写组(n, gid, 组);
    if (组.开启 && 组.任务.length) 循环开轮(n, gid, { 立即: true });
    await _(n, t, e, 反馈("已删除循环任务", [`ID ${删[1]} 已删除，后面的 ID 已自动补位。`]));
    return true;
  }

  if (加) {
    const 校 = 循环校验间隔(加[1]);
    if (!校.ok) { await _(n, t, e, 反馈("添加失败", [校.reason])); return true; }
    const 内容原 = String(加[2] || "");
    const 被艾特 = 取被艾特者(e, 内容原, true).join(",");
    const 内容 = 剥艾特标记(内容原);
    if (!内容.trim() && !被艾特) { await _(n, t, e, 反馈("添加失败", ["任务内容不能为空。"])); return true; }
    const 组 = 循环读组(n, gid) || { 开启: false, 通知: false, 组间隔: 60, 任务: [], 游标: 0, 下次: 0, 创建者: "" };
    const 新ID = 循环加任务(组, 校.value, 内容, 被艾特);
    if (!组.创建者) 组.创建者 = j(e) || "";
    循环写组(n, gid, 组);
    if (组.开启) 循环开轮(n, gid, { 立即: true });
    await _(n, t, e, 反馈("已添加循环任务", [`ID：**${新ID}**`, `间隔：**${校.value} 秒**`, `内容：**${await An(n, 内容, 80)}**`, 被艾特 ? "艾特：已识别" : ""]));
    return true;
  }

  if (改隔 || 改文 || 改时) {
    const 组 = 循环读组(n, gid);
    if (!组) { await _(n, t, e, 反馈("设置失败", ["本群还没有循环任务。"])); return true; }
    if (改时) {
      const v = Number(改时[1]);
      if (!Number.isInteger(v) || v < 1 || v > 循环限制.最大间隔) { await _(n, t, e, 反馈("设置失败", [`组间隔需为 1–${循环限制.最大间隔} 的整数秒。`])); return true; }
      组.组间隔 = v;
      循环写组(n, gid, 组);
      await _(n, t, e, 反馈("已设置组间隔", [`一轮结束后等待 **${v} 秒** 再开下一轮。`]));
      return true;
    }
    const id = 改隔 ? 改隔[1] : 改文[1];
    // v1.5.0：设置间隔也走统一校验（3–9999 秒），与添加时一致，避免绕过频控下限
    if (改隔) {
      const 校 = 循环校验间隔(改隔[2]);
      if (!校.ok) { await _(n, t, e, 反馈("设置失败", [校.reason])); return true; }
    }
    // v1.5.9：设置内容必须与「添加循环任务」走同样的艾特处理——
    // 识别正文里的 @ → 存进 mention 字段 → 从正文剥掉标记。
    // 否则旧语法 <@id> 残留在正文，发送时 G循环 检测不到新语法 → 走纯文本 → @ 显示成文本失效。
    if (改文) {
      const 内容原 = String(改文[2] || "");
      const 被艾特 = 取被艾特者(e, 内容原, true).join(",");
      const 内容 = 剥艾特标记(内容原);
      if (!内容.trim() && !被艾特) { await _(n, t, e, 反馈("设置失败", ["任务内容不能为空。"])); return true; }
      const 任务 = 组.任务[Number(id) - 1];
      if (!任务) { await _(n, t, e, 反馈("设置失败", [`没有 ID ${id} 的任务。`])); return true; }
      任务.内容 = 内容;
      任务.mention = 被艾特;
      循环写组(n, gid, 组);
      await _(n, t, e, 反馈("已设置任务内容", [`ID **${id}** 已更新。`, 被艾特 ? "艾特：已识别" : ""]));
      return true;
    }
    if (!循环设任务(组, id, "间隔", Number(改隔[2]))) {
      await _(n, t, e, 反馈("设置失败", [`没有 ID ${id} 的任务。`])); return true;
    }
    循环写组(n, gid, 组);
    await _(n, t, e, 反馈("已设置任务间隔", [`ID **${id}** 已更新。`]));
    return true;
  }

  if (设优 || 看优 || 清优) {
    const 组 = 循环读组(n, gid) || { 开启: false, 通知: false, 组间隔: 60, 任务: [], 游标: 0, 下次: 0, 创建者: "", 优先用户: '' };
    if (设优) {
      组.优先用户 = R(设优[1]);
      循环写组(n, gid, 组);
      const 统 = 消息统计(gid, 组.优先用户);
      await _(n, t, e, 反馈("已设置循环优先用户", [
        组.优先用户 ? `优先 OpenID：\`${组.优先用户}\`` : "已清除优先用户，恢复最新消息优先。",
        组.优先用户
          ? `优先用户消息：**${统.总数}** 条 · 可被动回复 **${统.可回复}** 次`
          : `本群缓存消息：**${统.全群总数}** 条 · 可被动回复 **${统.全群可回复}** 次`,
        组.优先用户 ? `非优先用户消息：**${统.非优先总数}** 条 · 可被动回复 **${统.非优先可回复}** 次` : null,
        组.优先用户 ? "说明：优先用户无可用时，会自动退而使用非优先用户的消息；都没有才回退主动消息。" : null,
        "说明：消息最多缓存 100 条 / 60 分钟；每发一条消息，触发者的新消息也会被缓存，故「可回复次数」会增长。",
      ].filter(Boolean)));
      return true;
    }
    if (看优) {
      const 统 = 消息统计(gid, 组.优先用户);
      await _(n, t, e, 反馈("循环优先用户", [
        组.优先用户 ? `优先 OpenID：\`${组.优先用户}\`` : "未设置优先用户（当前按最新消息优先）。",
        组.优先用户
          ? `优先用户消息：**${统.总数}** 条 · 可被动回复 **${统.可回复}** 次`
          : `本群缓存消息：**${统.全群总数}** 条 · 可被动回复 **${统.全群可回复}** 次`,
        组.优先用户
          ? `非优先用户可用消息：**${统.非优先总数}** 条 · 可被动回复 **${统.非优先可回复}** 次`
          : null,
      ].filter(Boolean)));
      return true;
    }
    组.优先用户 = '';
    循环写组(n, gid, 组);
    await _(n, t, e, 反馈("已清除循环优先用户", ["恢复按最新消息挑选可用消息。"]));
    return true;
  }
  return false;
}

async function We(n, e, t) {
  // 命令匹配与答案保留分开：trimEnd 只用于匹配指令（否则「 /问答系统 」尾部空格会让正则不匹配），
  // 原串 rRaw 保留空格，供添加问答时原样入库。
  const rRaw = stripSlash(yn(e));
  const r = rRaw.trimEnd();
  // 被 trimEnd 去掉的尾部空白，回填到答案里，保证「#答案 」的空格原样入库
  const 尾空白 = rRaw.slice(r.length);
  if (!r) return !1;

  // ============ 群总开关（v1.5.7，仅主人；关闭后全群静默） ============
  if (await 处理群开关(n, e, t, r)) return !0;

  // ============ 板块开关（v1.4.6，本群、默认开、主人/群主/管理员） ============
  // 注意：关闭板块 = 该板块的问答「不回复」，管理指令照常可用，不在 We 这里拦截。
  if (await 处理板块开关(n, e, t, r)) return !0;

  // ============ 模糊问答艾特开关（v1.6.0，本群、默认开、群主/管理员） ============
  if (await 处理模糊艾特开关(n, e, t, r)) return !0;

  // ============ 复读 / 识别全量消息开关（v1.7.9，本群隔离、默认开） ============
  if (await 处理新开关(n, e, t, r)) return !0;

  // ============ 循环任务（v1.4.3） ============
  if (await 处理循环指令(n, e, t, r, rRaw)) return !0;

  // ============ 复读（仅主人；纯文本 / 有艾特用 Markdown） ============
  const 复读 = rRaw.match(/^复读([\s\S]*)$/);
  if (复读) {
    // v1.7.9：复读开关（本群、默认开、仅主人可控），关闭后完全静默
    const 复读群 = S(e);
    if (复读群 && !板块读值(n, 复读群, 键_复读, true)) return !0;
    if (!P(n, e)) { await _(n, t, e, 反馈("权限不足", ["复读仅主人可用，群主 / 管理员不能使用。"])); return !0; }
    let 文 = 复读[1];
    // 支持「复读+内容」「复读＋内容」「复读 内容」，只剥掉紧贴「复读」的分隔符
    文 = 文.replace(/^[+＋\s\u3000]+/, "");
    if (!文.trim()) { await _(n, t, e, 反馈("复读失败", ["请提供要复读的内容，例如「复读+你好」。"])); return !0; }
    const 被艾特 = 取被艾特者(e, 文);
    const 纯文 = 剥艾特标记(文);
    if (被艾特.length) {
      // 有艾特：<qqbot-at-user> 只在 Markdown 生效（官方 text-chain 文档）
      const 标签 = 被艾特.map(艾特标签).filter(Boolean).join(" ");
      await G(n, t, `${标签}\n${纯文}`);
    } else {
      // 无艾特：纯文本 msg_type=0，不加任何额外文字
      await G(n, t, 纯文, void 0, "plain");
    }
    return !0;
  }

  // ============ 取 ID（仅主人；支持多个艾特） ============
  // 正文里的 @ 标记（<qqbot-at-user …/> / <@openid>）先剥掉再匹配，openid 从 event.mentions[] 取
  const 取ID = /^他的openid(?:[+＋]?\s*)?$/i.test(剥艾特标记(r).trim());
  if (取ID) {
    if (!P(n, e)) { await _(n, t, e, 反馈("权限不足", ["取 ID 仅主人可用。"])); return !0; }
    const 人 = 取被艾特详情(e);
    if (!人.length) {
      await _(n, t, e, 反馈("取 ID 失败", ["没有识别到被艾特的用户。", "请发「他的openid」并 @ 一个或多个用户。"]));
      return !0;
    }
    // v1.5.2：每个 openid 渲染成动态蓝字按钮，点击自动填入聊天栏（方便复制）
    const 明细 = 人.map((x) => `${x.名 ? `**${x.名}** · ` : ""}${蓝链([[x.id, x.id]])}`);
    明细.push("", "提示：点上面的蓝色 OpenID 即可自动填入聊天栏，方便复制。", `共 **${人.length}** 位。`);
    await _(n, t, e, 反馈("被艾特用户的 OpenID", 明细));
    return !0;
  }

  // ============ 设置自身机器人 OpenID（仅主人，v1.6.1） ============
  // 实测全量消息里 @机器人时 mentions 含自身（is_you=true），可靠 @ 取到自己的 ID。
  const 设机器ID = CMD_设置机器人ID.exec(r);
  if (设机器ID) {
    if (!P(n, e)) { await _(n, t, e, 反馈("权限不足", ["设置机器人 ID 仅主人可用。"])); return !0; }
    const id = R(设机器ID[1]);
    if (!id || !/^[A-Za-z0-9_-]{4,128}$/.test(id)) {
      await _(n, t, e, 反馈("设置失败", ["OpenID 格式不合法（4–128 位字母、数字、下划线或连字符）。", "格式：`设置机器人ID#OpenID`。"]));
      return !0;
    }
    const ok写 = saveConfig(n, (cfg) => { cfg.botOpenId = id; });
    if (!ok写) { await _(n, t, e, 反馈("设置失败", ["配置写入失败，请检查宿主配置是否可写，或改用网页控制台。"])); return !0; }
    await _(n, t, e, 反馈("机器人 ID 已设置", [
      `已写入 \`${id}\`。`,
      "此后全量消息里 @别的机器人会自动静默；@自己照常回复。",
      蓝链([["机器人ID", "查看当前 ID"]]),
    ]));
    return !0;
  }

  // ============ 取机器人自身 OpenID（仅主人，v1.6.0） ============
  // 用途：多机器人同群时，填入 botOpenId 配置以识别「@的是不是我」。
  if (CMD_机器人ID.test(r)) {
    if (!P(n, e)) { await _(n, t, e, 反馈("权限不足", ["取机器人 ID 仅主人可用。"])); return !0; }
    const 列 = Array.isArray(e?.mentions) ? e.mentions : [];
    // 优先 is_you（官方：是否@的当前bot），其次 bot=true 的机器人条目
    // 实测（全量 GROUP_MESSAGE_CREATE）：@机器人时 mentions[] 含机器人自身且 is_you=true。
    // 因此优先取 is_you=true 的条目作为「我自己」；bot=true 但 is_you≠true 的是别的机器人。
    const 自身条目 = (列.find((m) => m && m.is_you === true));
    const 自身ID = R(自身条目 && (自身条目.member_openid || 自身条目.id || 自身条目.user_openid || 自身条目.union_openid));
    const 其它 = 列.filter((m) => m && m.bot === true && m.is_you !== true);
    const 见 = new Set();
    const 机器人 = [];
    if (自身ID) { 见.add(自身ID); 机器人.push({ id: 自身ID, 名: R(自身条目.username || 自身条目.member_nickname || "") || "本机器人", 是自身: true }); }
    for (const m of 其它) {
      const id = R(m.member_openid || m.id || m.user_openid || m.union_openid);
      if (id && !见.has(id)) { 见.add(id); 机器人.push({ id, 名: R(m.username || m.member_nickname || ""), 是自身: false }); }
    }
    // ctx 里能读到的自身 ID 也列出来（若事件没带机器人条目）
    const 宿主ID = R(getBotOpenId(n));
    if (宿主ID && !见.has(宿主ID)) 机器人.push({ id: 宿主ID, 名: "宿主提供的机器人 ID", 是自身: true });
    if (!机器人.length) {
      await _(n, t, e, 反馈("取机器人 ID 失败", [
        "没有识别到机器人。",
        "请 @ 一个机器人（@你自己即可取到自己的 ID）后再发「机器人ID」。",
        "或直接用 `设置机器人ID#OpenID` 写入（ID 可从网页控制台或宿主处获取）。",
      ]));
      return !0;
    }
    const 明细 = 机器人.map((x) => `${x.是自身 ? "✅ **你自己**" : "⚠️ 其他机器人"} · ${x.名 ? `**${x.名}** · ` : ""}${蓝链([[x.id, x.id]])}`);
    明细.push("");
    const 我的 = 机器人.find((x) => x.是自身 && (x.id !== 宿主ID || x.id === 自身ID));
    if (我的) {
      const 已配 = 宿主ID === 我的.id;
      明细.push(已配
        ? `上面标 ✅ 的就是你自己这个机器人的 ID（当前配置已是它）。如需重写，点蓝字一键填入。`
        : `上面标 ✅ 的就是你自己这个机器人的 ID——点蓝字一键填入设置指令即可写入配置。`);
      明细.push(蓝链([[`设置机器人ID#${我的.id}`, "一键填入设置指令"]]));
    } else {
      明细.push("把你自己的机器人 ID 用 `设置机器人ID#OpenID` 写入配置即可。");
    }
    const 其他数 = 机器人.filter((x) => !x.是自身).length;
    if (其他数) 明细.push(`另有 ${其他数} 个其他机器人，标 ⚠️ 的**不要**填进配置。`);
    await _(n, t, e, 反馈("机器人 OpenID", 明细));
    return !0;
  }

  // ============ 在线更新（仅主人） ============
  if (CMD_UPDATE_CHECK.test(r)) {
    if (!P(n, e)) return true;
    const m = r.match(CMD_UPDATE_CHECK);
    await 检查更新(n, e, t);
    return true;
  }
  if (CMD_UPDATE_CONFIRM.test(r)) {
    if (!P(n, e)) return true;
    const m = r.match(CMD_UPDATE_CONFIRM);
    await 执行确认更新(n, e, t, m[1] || "");
    return true;
  }
  if (CMD_UPDATE_CANCEL.test(r)) {
    if (!P(n, e)) return true;
    更新待确认.delete(更新键(n, e));
    await _(n, t, e, 反馈("已取消更新", ["待确认状态已清除。"]));
    return true;
  }
  if (CMD_UPDATE_SOURCE.test(r)) {
    if (!P(n, e)) return true;
    const m = r.match(CMD_UPDATE_SOURCE);
    await 切换更新源(n, e, t, m[1] || "");
    return true;
  }
  if (CMD_VERSION.test(r)) {
    await _(n, t, e, 反馈("问答系统 · 版本信息", [
      `当前版本：**v${本插件版本(n)}**`,
      `仓库：https://github.com/${更新仓库}`,
      `发布页：https://github.com/${更新仓库}/releases`,
      "主人发「问答检查更新」可检查最新版本。",
    ]));
    return true;
  }

  // ============ 主人管理指令 ============
  if (CMD_ADD_MASTER_EMPTY.test(r)) {
    if (!isOwnerOnly(n, e)) { await _(n, t, e, 反馈("权限不足", ["只有固定操作者才能添加主人。"])); return true; }
    await _(n, t, e, 反馈("添加主人", ["格式：`加主人+OpenID`，加号 / 空格 / # 可省略。", "例：`加主人 6E0B188704AC0611617425B687DB9034`"]));
    return true;
  }

  if (CMD_DEL_MASTER_EMPTY.test(r)) {
    if (!isOwnerOnly(n, e)) { await _(n, t, e, 反馈("权限不足", ["只有固定操作者才能删除主人。"])); return true; }
    await _(n, t, e, 反馈("删除主人", ["格式：`删主人+OpenID`，加号 / 空格 / # 可省略。", "例：`删主人 6E0B188704AC0611617425B687DB9034`"]));
    return true;
  }

  if (CMD_ADD_MASTER.test(r)) {
    if (!isOwnerOnly(n, e)) { await _(n, t, e, 反馈("权限不足", ["只有固定操作者才能添加主人。"])); return true; }
    const m = r.match(CMD_ADD_MASTER);
    const newOpenid = (m[1] || "").trim();
    if (newOpenid.length < 8) { await _(n, t, e, 反馈("添加失败", ["OpenID 长度异常，请检查后重试。"])); return true; }
    if (newOpenid === Tn(n)) { await _(n, t, e, 反馈("无需添加", ["该 OpenID 就是固定操作者本人。"])); return true; }
    const masters = getMasters(n);
    if (masters.includes(newOpenid)) { await _(n, t, e, 反馈("无需添加", ["该 OpenID 已在主人列表中。"])); return true; }
    const ok = saveConfig(n, (config) => { if (!Array.isArray(config.masters)) config.masters = []; config.masters.push(newOpenid); });
    if (!ok) { await _(n, t, e, 反馈("保存失败", ["请检查配置文件是否可写。"])); return true; }
    await _(n, t, e, 反馈("已添加主人", [`\`${newOpenid}\``]));
    return true;
  }

  if (CMD_DEL_MASTER.test(r)) {
    if (!isOwnerOnly(n, e)) { await _(n, t, e, 反馈("权限不足", ["只有固定操作者才能删除主人。"])); return true; }
    const m = r.match(CMD_DEL_MASTER);
    const target = (m[1] || "").trim();
    const masters = getMasters(n);
    if (!masters.includes(target)) { await _(n, t, e, 反馈("移除失败", ["该 OpenID 不在主人列表中。"])); return true; }
    const ok = saveConfig(n, (config) => { config.masters = (config.masters || []).filter((x) => x !== target); });
    if (!ok) { await _(n, t, e, 反馈("保存失败", ["请检查配置文件是否可写。"])); return true; }
    await _(n, t, e, 反馈("已移除主人", [`\`${target}\``]));
    return true;
  }

  if (CMD_LIST_MASTER.test(r)) {
    if (!isOwnerOnly(n, e)) return true;
    const masters = getMasters(n);
    const 固定 = 蓝链([[Tn(n), Tn(n)]]);
    if (!masters.length) { await _(n, t, e, 反馈("主人列表", [`固定操作者：${固定}`, "其他主人：暂无"])); return true; }
    const list = masters.map((m, i) => `${i + 1}. ${蓝链([[m, m]])}`);
    await _(n, t, e, 反馈("主人列表", [`固定操作者：${固定}`, `其他主人（${masters.length} 位）：`, ...list]));
    return true;
  }

  if (CMD_CLEAR_MASTER.test(r)) {
    if (!isOwnerOnly(n, e)) return true;
    const masters = getMasters(n);
    if (!masters.length) { await _(n, t, e, 反馈("无需清空", ["主人列表已经为空。"])); return true; }
    const ok = saveConfig(n, (config) => { config.masters = []; });
    if (!ok) { await _(n, t, e, 反馈("保存失败", ["请检查配置文件是否可写。"])); return true; }
    await _(n, t, e, 反馈("已清空主人", ["其他主人已全部移除，固定操作者保留。"]));
    return true;
  }
  // ========================================================

  if (r === "我的账号") {
    const openid = j(e);
    if (!openid) { await _(n, t, e, "无法获取你的 OpenID，请稍后再试。"); return true; }
    // v1.7.8：改走 _()→tn() 标准路径——tn() 在 C2C 私聊下自动去掉 @标签。
    // 旧代码手动拼 ke(e)（<qqbot-at-user>），私聊不支持 @用户，导致发送被拒/静默。
    await _(n, t, e, 反馈("我的 OpenID", [`点下面蓝色文字可复制：`, 蓝链([[openid, openid]])]));
    return true;
  }

  if (r === "切换全局回复模式") {
    if (!P(n, e)) return true;
    const cur = getAtReplySetting(n, { scope: "global" });
    const ok = saveConfig(n, (config) => { config.replyAtGlobal = !cur; });
    if (!ok) { await _(n, t, e, 反馈("保存失败", ["请稍后重试或检查配置文件权限。"])); return true; }
    await _(n, t, e, 反馈("全局回复模式已切换", [`当前：**${!cur ? "带艾特" : "纯文本"}**`]));
    return true;
  }

  if (r === "切换本群回复模式") {
    if (t.scope !== "group" || !B(n, e)) return true;
    const cur = getAtReplySetting(n, t);
    const ok = setAtReplySetting(n, t, !cur);
    if (!ok) { await _(n, t, e, 反馈("保存失败", ["请稍后重试或检查配置文件权限。"])); return true; }
    await _(n, t, e, 反馈("本群回复模式已切换", [`当前：**${!cur ? "带艾特" : "纯文本"}**`]));
    return true;
  }

  if (r === "切换私聊回复模式") {
    if (!P(n, e)) return true;
    const cur = getAtReplySetting(n, { scope: "c2c" });
    const ok = setAtReplySetting(n, { scope: "c2c" }, !cur);
    if (!ok) { await _(n, t, e, 反馈("保存失败", ["请稍后重试或检查配置文件权限。"])); return true; }
    await _(n, t, e, 反馈("私聊回复模式已切换", [`当前：**${!cur ? "带艾特" : "纯文本"}**`]));
    return true;
  }

  // 普通用户专属菜单
  if (r === "问答菜单" || r === "问答帮助" || r === "问答指南") {
    await _(n, t, e, CeUser());
    return true;
  }

  // ============ 板块指令 ============
  const subMatch = r.match(CMD_SUB);
  if (subMatch) {
    const section = subMatch[1];
    const isOwner = P(n, e);
    const isGroupAdmin = t.scope === "group" && B(n, e);

    if (section === "主人") {
      if (!isOwnerOnly(n, e)) { await _(n, t, e, 反馈("权限不足", ["只有固定操作者才能打开主人管理板块。"])); return true; }
      await _(n, t, e, CeMaster(n), KB_MASTER);
      return true;
    }

    if (section === "板块") {
      if (!B(n, e)) { await _(n, t, e, 反馈("权限不足", ["只有主人或本群群主/管理员才能打开板块开关。"])); return true; }
      await _(n, t, e, Ce板块(n, S(e)), KB_SECTION);
      return true;
    }

    if (section === "群开关") {
      if (!isOwner) { await _(n, t, e, 反馈("权限不足", ["群使用开关仅主人可用。"])); return true; }
      await _(n, t, e, Ce群开关(n), KB群开关);
      return true;
    }

    if (section === "帮助") {
      await _(n, t, e, Ce帮助(n), KB_HELP);
      return true;
    }

    if (section === "取ID" || section === "取id") {
      if (!isOwner) { await _(n, t, e, 反馈("权限不足", ["取 ID 仅主人可用。"])); return true; }
      await _(n, t, e, Ce取ID(n), KB_ID);
      return true;
    }

    if (section === "复读") {
      if (!isOwner) { await _(n, t, e, 反馈("权限不足", ["复读仅主人可用。"])); return true; }
      await _(n, t, e, Ce复读(n), KB_REPEAT);
      return true;
    }

    if (section === "循环") {
      if (t.scope !== "group") { await _(n, t, e, 反馈("范围限制", ["循环任务仅支持在群聊中使用。"])); return true; }
      if (!B(n, e)) { await _(n, t, e, 反馈("权限不足", ["只有主人或本群群主/管理员才能打开循环任务板块。"])); return true; }
      await _(n, t, e, CeLoop(n, 循环读组(n, S(e))), KB_LOOP);
      return true;
    }

    if (section === "清空") {
      if (!isOwner) { await _(n, t, e, 反馈("权限不足", ["只有主人才能打开清空操作板块。"])); return true; }
      await _(n, t, e, CeClear(n), KB_CLEAR);
      return true;
    }

    if (section === "全局" || section === "私聊") {
      if (!isOwner) { await _(n, t, e, 反馈("权限不足", [`只有主人才能打开${section}问答板块。`])); return true; }
      await _(n, t, e, section === "全局" ? CeGlobal(n) : CePrivate(n), section === "全局" ? KB_GLOBAL : KB_PRIVATE);
      return true;
    }

    if (section === "本群") {
      if (t.scope !== "group") { await _(n, t, e, 反馈("范围限制", ["本群问答板块仅支持在群聊中使用。"])); return true; }
      if (!B(n, e)) { await _(n, t, e, 反馈("权限不足", ["你不是本群群主或管理员，无法打开本群问答板块。"])); return true; }
      await _(n, t, e, CeGroup(n, t), KB_GROUP);
      return true;
    }

    if (section === "延时") {
      if (t.scope !== "group") { await _(n, t, e, 反馈("范围限制", ["延时问答板块仅支持在群聊中使用。"])); return true; }
      if (!B(n, e)) { await _(n, t, e, 反馈("权限不足", ["你不是本群群主或管理员，无法打开延时问答板块。"])); return true; }
      await _(n, t, e, CeDelay(n), KB_DELAY);
      return true;
    }

    if (section === "回复") {
      if (!isOwner && !isGroupAdmin) { await _(n, t, e, 反馈("权限不足", ["你没有权限打开回复模式板块。"])); return true; }
      const cfg = getConfig(n);
      await _(n, t, e, CeReply({
        owner: isOwner,
        group: t.scope === "group",
        manageGroup: isGroupAdmin,
        atReplyGlobal: cfg.replyAtGlobal !== false,
        atReplyGroup: t.scope === "group" ? getAtReplySetting(n, t) : false,
        atReplyPrivate: cfg.replyAtPrivate !== undefined ? cfg.replyAtPrivate : (cfg.replyAtGlobal !== false)
      }), kbReply({ owner: isOwner }, t.scope));
      return true;
    }
    return true;
  }

  // ============ 主菜单 ============
  if (CMD_MAIN.test(r)) {
    const isOwner = P(n, e);
    const isGroupAdmin = t.scope === "group" && B(n, e);
    if (!isOwner && !isGroupAdmin) {
      await _(n, t, e, 反馈("权限不足", ["你没有管理权限。", "如需使用说明，请发「问答菜单」。"]));
      return true;
    }
    const cfg = getConfig(n);
    await _(n, t, e, CeMain({
      owner: isOwner,
      fixedOwner: isOwnerOnly(n, e),
      group: t.scope === "group",
      manageGroup: isGroupAdmin,
      atReplyGlobal: cfg.replyAtGlobal !== false,
      atReplyGroup: t.scope === "group" ? getAtReplySetting(n, t) : false,
      atReplyPrivate: cfg.replyAtPrivate !== undefined ? cfg.replyAtPrivate : (cfg.replyAtGlobal !== false)
    }), MAIN_KEYBOARD);
    return true;
  }

  const o = r.match(Ie);
  if (o) {
    const u = o[1] || "问答词列表", f = Be(String(o[2] || "")), p = await Qe(n, e, t, f, u);
    if (p) await Pe(n, t, e, p, jn(e, t));
    return true;
  }

  const i = r.match(Ue);
  if (i) {
    const u = i[1];
    if (u === "本群") { if (t.scope !== "group" || !B(n, e)) return !0; }
    else if (!Y(n, e)) return !0;
    const f = Fe(String(i[2] || ""));
    if (!f.ok) return await _(n, t, e, 反馈("设置失败", ["撤回时间需为 **0–600** 的整数秒；0 表示不撤回。"])), !0;
    const p = u === "本群" ? S(e) || "unknown" : u;
    return Dn(n, p, f.seconds), await _(n, t, e, 反馈("撤回时间已设置", [`范围：**${u}**`, `当前：**${f.seconds === 0 ? "不撤回" : f.seconds + " 秒"}**`])), !0;
  }

  const c = r.match(Ge);
  if (c) {
    if (!Y(n, e)) return !0;
    const u = c[1], f = zn(n, u);
    return await _(n, t, e, 反馈(`已清空全部${u}问答`, ["全局：已清空", "私聊：已清空", `群聊目录：${f} 个`])), !0;
  }

  const cMs = r.match(EeMs);
  if (cMs) {
    const op = cMs[1], type = cMs[2], q = String(cMs[3] || ""), ans = String(cMs[4] || "") + 尾空白;
    if (op === "添加" && t.scope === "group" && !B(n, e) || (op !== "添加" && !B(n, e) && !Y(n, e))) return true;
    if (t.scope !== "group") return true;
    if (op === "添加") {
      const 拆 = 解析延时答案(ans, '毫秒');
      if (拆.reason) return await _(n, t, e, 反馈("格式不正确", [拆.reason, "格式：`添加延时毫秒精准问答#问题#答案1[#答案2…]#首延迟毫秒#答案间隔毫秒`"])), true;
      const g = S(e) || "unknown";
      return fnDelay(n, e, t, "添加", type, g, q, 拆.答案组, 拆.首延迟, 拆.间隔, 拆.at);
    } else if (op === "删除") { const g = S(e) || "unknown"; return fnDelay(n, e, t, "删除", type, g, q, [], 1000, 0); }
    else if (op === "清空") { const g = S(e) || "unknown"; return fnDelay(n, e, t, "清空", type, g, "", [], 1000, 0); }
    return true;
  }

  const cDelay = r.match(Ee2);
  if (cDelay) {
    const op = cDelay[1], type = cDelay[2], q = String(cDelay[3] || ""), ans = String(cDelay[4] || "") + 尾空白;
    if (op === "添加" && t.scope === "group" && !B(n, e) || (op !== "添加" && !B(n, e) && !Y(n, e))) return true;
    if (t.scope !== "group") return true;
    if (op === "添加") {
      const 拆 = 解析延时答案(ans, '秒');
      if (拆.reason) return await _(n, t, e, 反馈("格式不正确", [拆.reason, "格式：`添加延时精准问答#问题#答案1[#答案2…]#首延迟秒#答案间隔秒`"])), true;
      const g = S(e) || "unknown";
      return fnDelay(n, e, t, "添加", type, g, q, 拆.答案组, 拆.首延迟 * 1000, 拆.间隔 * 1000, 拆.at, '秒');
    } else if (op === "删除") { const g = S(e) || "unknown"; return fnDelay(n, e, t, "删除", type, g, q, [], 1000, 0, undefined, '秒'); }
    else if (op === "清空") { const g = S(e) || "unknown"; return fnDelay(n, e, t, "清空", type, g, "", [], 1000, 0, undefined, '秒'); }
    return true;
  }

  const cNormal = r.match(Oe);
  if (cNormal) {
    if (!Y(n, e)) return !0;
    const u = cNormal[1], f = cNormal[2], p = cNormal[3], y = String(cNormal[4] || ""), g = String(cNormal[5] || "") + 尾空白;
    return fn(n, e, t, u, p, f, y, g, 0);
  }

  const a = r.match(Te);
  if (a) {
    if (t.scope !== "group" || !B(n, e)) return !0;
    const u = a[1], f = a[2], p = String(a[3] || ""), y = String(a[4] || "") + 尾空白, g = S(e) || "unknown";
    return fn(n, e, t, u, f, g, p, y, 0);
  }

  return !1;
}

async function Ye(n, e, t) {
  const r = vn(e);
  if (!r) return !1;
  const o = t.scope === "group" ? S(e) || "unknown" : "私聊", i = Ee(n, r, o);
  if (i == null) return !1;
  // 板块开关（v1.4.7）：关闭 = 该板块问答「不回复」，管理功能不受影响。
  // 命中问答按「范围 + 是否延迟」映射到四个板块；本群开关在群事件时读。
  {
    const 是延迟 = /^延时/.test(i.type);
    let 板 = null;
    if (i.scope === "全局") 板 = "全局问答";
    else if (i.scope === "私聊") 板 = "私聊问答";
    else if (i.type === "自由") 板 = "自由问答";
    else 板 = 是延迟 ? "本群延迟问答" : "本群问答";
    // v1.5.0：开关指令只在群里操作、按当前群落盘；私聊触发时也读同一个群键。
    // 私聊事件无 group_openid，需从作者 openid 反查其所在群（若拿不到则跳过检查，避免误关）。
    let 开关群 = t.scope === "group" ? (S(e) || "") : "";
    if (!开关群 && t.scope !== "group") {
      try { 开关群 = 查用户所在群(n, j(e)) || ""; } catch { /* 查不到就跳过 */ }
    }
    if (开关群 && !板块是否开(n, 开关群, 板)) return !1; // 静默不回复
  }
  // v1.6.0：模糊问答「是否有艾特」开关——关闭后，带 @ 的消息不触发模糊问答（含三种模糊类型）。
  // 默认开（不做任何事）；只在本群生效；精准问答不受影响。
  if (/模糊/.test(i.type)) {
    const 开关群 = t.scope === "group" ? (S(e) || "") : "";
    if (开关群 && 消息有艾特(e) && !板块是否开(n, 开关群, 键_模糊处理艾特)) return !1;
  }
  // 回复模式（截图里的「纯文本 / 带艾特」）：单条答案后缀 > 范围模式 > 全局模式
  // v1.8.0：自由问答不受回复模式控制——只看答案本身有没有 @：有就@指定的人，没有就普通消息输出。
  const 是自由 = i.type === "自由";
  const atReply = 是自由 ? false : (i.at !== undefined ? i.at : getAtReplySetting(n, t));
  // 支持多个被艾特者：元数据里用英文逗号分隔，逐个生成官方 <qqbot-at-user> 标签
  const 被艾特组 = String(i.mention || '').split(',').map((x) => R(x)).filter(Boolean);
  const 艾特串 = 被艾特组.map(艾特标签).filter(Boolean).join(' ');

  let prefix = "";
  // v1.7.8：官方明确 C2C 私聊不支持 <qqbot-at-user>（HTTP 400 code 40034106）。
  // 私聊下 prefix 一律留空——@触发者、@被艾特者都不能带，答案正文照常发送。
  if (t.scope !== "c2c") {
    if (是自由) {
      prefix = 艾特串; // 只渲染答案里明确写的 @，不加 @触发者、不看回复模式
    } else if (艾特串) {
      // 答案中带被艾特用户时：
      //  · 回复模式=纯文本 → 只艾特答案里的那些人（全部）
      //  · 回复模式=带艾特 → 同时艾特触发者 + 答案里的所有人
      prefix = atReply ? `${ke(e)} ${艾特串}`.trim() : 艾特串;
    } else if (atReply) {
      prefix = `${ke(e)}`;
    }
  }
  // 多答案延时问答：每条答案单独一条消息（被动回复 msg_seq 1..N，最多 5 条）。
  // v1.4.8：等待不再阻塞 plugin_onmessage（宿主 30 秒硬超时），改为落盘后台队列。
  const 多答 = Array.isArray(i.answers) && i.answers.length > 1;
  const 答案组 = 多答 ? i.answers : [i.answer];
  const 是延时 = /^延时/.test(i.type);
  if (是延时 && (i.delay > 0 || i.gap > 0)) {
    // 计算每条的绝对发送时间：首条 = now + 首延迟；后续 = 上一条 + 间隔
    const now = Date.now();
    let 时刻 = now;
    const 条目 = 答案组.map((答案, k) => {
      时刻 += (k === 0 ? i.delay : i.gap);
      let 文本 = 答案;
      if ((atReply || 是自由) && k === 答案组.length - 1) 文本 += 耗时后缀();
      return { 片段: v(文本), 发送时间: 时刻, 序号: k + 1 };
    });
    延时入队(n, {
      scope: t.scope,
      group_openid: t.group_openid,
      user_openid: t.user_openid,
      msg_id: t.msg_id || "",
      prefix,
      撤回秒: Z(n, i.scope),
      条目,
    });
    // 立即返回，宿主不超时；发送由后台队列按时间执行
    return true;
  }
  // 非延时（或延迟为 0）：保持原同步发送
  let 全部消息 = [];
  for (let k = 0; k < 答案组.length; k += 1) {
    let 文本 = 答案组[k];
    if ((atReply || 是自由) && k === 答案组.length - 1) 文本 += 耗时后缀();
    const 发 = await we(n, t, v(文本), prefix);
    全部消息 = 全部消息.concat(发);
  }
  en(n, t, 全部消息, Z(n, i.scope)), !0;
  return true;
}

const Ke = [
  { key: "ownerOpenId", type: "string", label: "固定操作者 OpenID", description: "唯一固定操作者，可以添加/删除其他主人；全局 / 私聊问答仅此 openid 或主人列表成员可改", default: "6E0B188704AC0611617425B687DB9034", placeholder: "6A511E72CB258111C323EBD3EE3A081B" },
  { key: "botOpenId", type: "string", label: "机器人 OpenID（可选）", description: "多机器人同群时必填：填你自己这个机器人的 OpenID（不是其他机器人的），用于识别「@的是不是我」——全量消息里 @别的机器人会自动静默不抢答。获取方法：群里发「机器人ID」并 @你自己这个机器人，结果中标 ✅ 的就是你的 ID；再用聊天指令「设置机器人ID#OpenID」写入（仅主人）。", default: "", placeholder: "例如：A1B2C3D4E5F6..." },
  { key: "replyAtGlobal", type: "boolean", label: "全局回复带艾特", description: "全局默认是否带艾特，默认开启", default: true },
  { key: "replyAtPrivate", type: "boolean", label: "私聊回复带艾特", description: "私聊环境是否带艾特，默认开启", default: true }
], xe = Ke;

/** 循环任务发送器：主动消息，遵循全局「纯文本 / 带艾特」设置，支持内容里的艾特 */
async function 发循环消息(n, gid, 任, 组) {
  // v1.5.7：群被主人关闭后，后台循环任务也不得输出任何消息（含轮前通知）
  if (群已关(n, gid)) return;
  const 目标 = { scope: "group", group_openid: gid };
  // 轮前通知：每轮开始前一次，先于第一条任务
  if (组.游标 === 0 && 组.通知) await G主动纯文本(n, 目标, `⏰ 本轮循环任务即将开始（共 ${组.任务.length} 条）`);
  // v1.6.4：循环任务的艾特与「回复模式」彻底解耦——用户明确要求过，之前被 reintroduce。
  // 循环任务该@谁，只由任务本身决定：添加/设置任务时识别进 mention 的人 + 内容里的 @标记。
  // 不再读 getAtReplySetting，也不再无条件@创建者：纯文本任务就该纯文本发出。
  const 被艾特 = String(任.mention || '').split(',').map((x) => R(x)).filter(Boolean);
  const 标签 = [...new Set(被艾特)].map(艾特标签).filter(Boolean).join(' ');
  // v1.5.9：历史任务内容里可能残留旧语法 <@id>（如旧版「设置循环内容」写入的），
  // 发送前统一升级为新语法，确保 G循环 走 Markdown、@ 生效。
  const 内容 = 升级艾特标记(任.内容);
  const 正文 = 标签 ? `${标签}\n${内容}` : 内容;
  // 优先用户：设置后只用该用户最新消息做被动回复；未设置则按最新优先挑缓存消息
  await G循环(n, gid, 正文, R(组.优先用户 || ''));
}

/** 延时队列发送器：拼好的片段 + 前缀，走被动回复（msg_seq 1..N），并登记撤回 */
async function 发延时条目(n, 目标, 片段, 前缀, 撤回秒) {
  // v1.5.7：延时期间群可能被关闭，发送前再查一次，关闭则不输出
  if (目标 && 目标.group_openid && 群已关(n, 目标.group_openid)) return;
  const 消息 = await we(n, 目标, 片段, 前缀);
  en(n, 目标, 消息, 撤回秒);
}

async function ve(n) {
  n.logger?.info?.(`[GF_qa] 官方问答插件已加载 v${本插件版本(n)}`);
  延时配置({ 发送: 发延时条目, 日志: (x) => n.logger?.warn?.(x) });
  try { const 数 = 延时恢复(n); if (数) n.logger?.info?.(`[GF_qa] 已恢复 ${数} 组延时问答`); }
  catch (e) { n.logger?.warn?.("[GF_qa] 延时队列恢复失败:", e?.message || e); }
  循环配置({ 发送: 发循环消息, 日志: (x) => n.logger?.warn?.(x) });
  try { 循环恢复(n); } catch (e) { n.logger?.warn?.("[GF_qa] 循环任务恢复失败:", e?.message || e); }
  try {
    注册网页后台(n, {
      当前版本: () => 本插件版本(n),
      固定操作者: () => Tn(n),
      主人列表: () => getMasters(n),
      问答根: () => d.join(Q(n), J),
      读问答: (scope, type) => A(k(n, scope, type)),
      写问答: (scope, type, obj) => U(k(n, scope, type), obj),
    });
  } catch (err) { n.logger?.warn?.("[GF_qa] 网页控制台注册失败:", err?.message || err); }
}

async function nt(n) { he(), 循环停止全部(), 延时停止(), n.logger?.info?.("[GF_qa] 插件已卸载"); }

async function et(n, e) {
  if (!e || typeof e != "object" || (dn(e, n.logger), !ne(e))) return;
  e._startTime = Date.now();
  标记请求开始(e);
  let t;
  try { t = ee(e); }
  catch (r) { n.logger?.warn?.("[GF_qa] 无法解析发送目标:", r?.message || r); return; }
  // ===== 群总开关（v1.5.7）：关闭的群完全静默 =====
  // 必须在 We（菜单/指令）与 Ye（问答）之前拦截，否则菜单会漏出去。
  // 唯一放行：主人在本群发「开启本群使用」——恢复通道，避免关了再也开不了。
  if (t.scope === "group") {
    const 本群 = S(e) || String(t.group_openid || "");
    if (本群 && 群已关(n, 本群)) {
      let 放行 = false;
      try {
        const 文本 = stripSlash(yn(e)).trim();
        放行 = P(n, e) && CMD_开本群.test(文本);
      } catch { 放行 = false; }
      if (!放行) return; // 完全静默：菜单 / 问答 / 指令 / 权限提示一律不输出
    }
  }
  // v1.6.0：全量消息里若 @ 的是别的机器人 → 完全静默，避免多机器人抢答
  try { if (!该我处理(n, e, t)) return; } catch { /* 判断异常时不拦截，维持现状 */ }
  // 缓存本群消息 ID（官方全量模式事件 id 可用于被动回复），供循环任务按最新优先/优先用户使用
  try { if (t.scope === "group") 消息记录(n, e); } catch { /* 缓存失败不影响正常回复 */ }
  // v1.7.9：识别全量消息开关（本群、默认开、私聊不受影响）。关闭后只认带 @ 的消息：
  // 默认忽略不带 @ 的管理指令、问答照常；手动开「全量忽略问答」后连问答一起忽略。
  // 放行本组开关指令给有权限者，避免关了之后无法恢复或用菜单蓝链调整配套设置。
  let 跳过指令 = false;
  if (t.scope === "group") {
    const 本群 = S(e);
    if (本群 && !板块读值(n, 本群, 键_识别全量消息, true) && !消息有艾特(e)) {
      let 放行 = false;
      try {
        const 文本 = stripSlash(yn(e)).trimEnd();
        放行 = (P(n, e) && (CMD_开复读.test(文本) || CMD_关复读.test(文本) || CMD_查复读.test(文本)))
          || (B(n, e) && (CMD_开识别全量.test(文本) || CMD_关识别全量.test(文本) || CMD_查识别全量.test(文本)
            || CMD_开忽略问答.test(文本) || CMD_关忽略问答.test(文本)));
      } catch { 放行 = false; }
      if (!放行) {
        if (板块读值(n, 本群, 键_全量忽略问答, false)) return; // 指令 + 问答全部静默
        跳过指令 = true; // 默认只忽略指令，问答继续
      }
    }
  }
  try {
    if (!跳过指令 && await We(n, e, t)) return;
    await Ye(n, e, t);
  } catch (r) { n.logger?.error?.("[GF_qa] 处理消息失败:", r?.message || r); }
}

async function tt(n, e) {
  if (!e || typeof e != "object") return;
  const t = String(e.t ?? "").trim();
  if (t === "GROUP_MEMBER_REMOVE") { In(e); return; }
  t === "GROUP_MEMBER_ADD" && dn(e, n.logger);
}

export {
  nt as plugin_cleanup,
  Ke as plugin_config_schema,
  xe as plugin_config_ui,
  ve as plugin_init,
  tt as plugin_onevent,
  et as plugin_onmessage
};