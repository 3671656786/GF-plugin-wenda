/* ============================================================
 * 问答系统 · 控制台内嵌页面（webui/remote.js）
 * 设计系统 v2（UI 重构）：移动优先 · 自然流 · 一套规则贯通全端
 *   · 根容器 min-height:100dvh 不再锁 height/overflow，杜绝内嵌裁剪
 *   · auto-fit 网格自动 1→4 列，移除层层 max-width 补丁与重复表格卡片规则
 *   · 桌面 sticky 侧栏 / 手机固定 TabBar，同源导航数据
 *   · 安全区 env(safe-area-inset-*)、触控 >=44px、输入 16px 防 iOS 缩放
 * 契约：React 由宿主 importmap 注入；默认导出组件收到
 *   { apiBase, moduleBase, fetch, navigate, pluginId, accountKey, pagePath }
 * 无第三方 UI 库：仅 React + 自注入 CSS。
 * ============================================================ */
import React, { useCallback, useEffect, useMemo, useState } from 'react';

const h = React.createElement;
const 令牌键 = 'wenda-token';

const CSS = `/* ============ 设计令牌 ============ */
.qa-admin{--ink:#0b1220;--text:#0f172a;--heading:#1e293b;--muted:#64748b;--accent:#0f766e;--accent-2:#0d9488;--accent-soft:rgba(15,118,110,.12);--ok:#059669;--warn:#b45309;--fail:#dc2626;--card:rgba(255,255,255,.68);--line:rgba(255,255,255,.62);--radius:16px;--radius-sm:10px;--font:"Manrope","PingFang SC","Microsoft YaHei",system-ui,sans-serif;--mono:ui-monospace,Consolas,monospace;--sidebar-w:228px;--tabbar-h:4rem;--safe-b:env(safe-area-inset-bottom,0px);--safe-t:env(safe-area-inset-top,0px);box-sizing:border-box;display:flex;flex-direction:column;min-height:100dvh;width:100%;color:var(--text);font-family:var(--font);font-size:14px;line-height:1.6;background:radial-gradient(1000px 560px at 6% -8%,rgba(45,212,191,.3),transparent 56%),radial-gradient(820px 500px at 98% 2%,rgba(56,189,248,.22),transparent 54%),radial-gradient(700px 460px at 72% 112%,rgba(165,243,252,.2),transparent 52%),linear-gradient(160deg,#e0f2fe,#ecfeff 44%,#e0f7f4)}
.qa-admin *,.qa-admin *::before,.qa-admin *::after{box-sizing:border-box}
.qa-admin *{scrollbar-width:thin;scrollbar-color:rgba(15,118,110,.3) transparent}

/* ============ 桌面侧栏（sticky，不锁死整页高度） ============ */
.qa-admin .sidebar{position:sticky;top:0;align-self:flex-start;width:var(--sidebar-w);flex:0 0 var(--sidebar-w);height:100dvh;display:flex;flex-direction:column;gap:4px;padding:20px 14px;overflow:auto;background:rgba(255,255,255,.5);backdrop-filter:blur(18px);border-right:1px solid rgba(255,255,255,.55)}
.qa-admin .brand{font-weight:800;font-size:1.4rem;padding:6px 10px 20px;line-height:1.15;color:var(--heading)}
.qa-admin .brand .mark{background:linear-gradient(120deg,#0f766e,#0d9488,#38bdf8);-webkit-background-clip:text;background-clip:text;color:transparent}
.qa-admin .brand small{display:block;margin-top:8px;font-size:10px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#64748b99}
.qa-admin .nav-label{font-size:10px;color:#64748bbb;letter-spacing:.16em;text-transform:uppercase;padding:14px 10px 6px;font-weight:700}
.qa-admin .nav-item{display:flex;align-items:center;gap:10px;width:100%;padding:11px 13px;border-radius:12px;border:1px solid transparent;background:transparent;color:#334155e0;font:inherit;font-size:13px;font-weight:600;text-align:left;cursor:pointer;transition:background .2s,color .2s,transform .15s}
.qa-admin .nav-item:hover{background:rgba(255,255,255,.75);color:var(--heading);transform:translateX(2px)}
.qa-admin .nav-item.active{background:rgba(20,184,166,.16);border-color:rgba(45,212,191,.45);color:#0f766e;box-shadow:0 6px 18px rgba(20,184,166,.16)}
.qa-admin .nav-item .ico{font-size:1.12rem;width:1.5em;text-align:center;flex:0 0 auto}
.qa-admin .nav-foot{margin-top:auto;padding:14px 10px;font-size:11px;color:#94a3b8;line-height:1.5}

/* ============ 主内容（自然流，页面整体滚动） ============ */
.qa-admin .main{flex:1;min-width:0;display:flex;flex-direction:column;gap:16px;padding:26px 30px 42px}
.qa-admin .page-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px}
.qa-admin .page-title{margin:0;font-weight:800;font-size:clamp(1.35rem,1rem + 1.2vw,1.8rem);letter-spacing:-.01em;line-height:1.3;color:var(--heading)}
.qa-admin .page-sub{margin:0;font-size:12px;color:var(--muted)}

/* ============ 统计卡：auto-fit 自适应 1→4 列 ============ */
.qa-admin .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,206px),1fr));gap:14px}
.qa-admin .stat-card,.qa-admin .panel{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:18px;backdrop-filter:blur(16px);box-shadow:0 10px 30px rgba(148,163,184,.22)}
.qa-admin .stat-card{display:flex;flex-direction:column;gap:5px;position:relative;overflow:hidden;transition:transform .2s,box-shadow .2s}
.qa-admin .stat-card::after{content:"";position:absolute;left:0;right:0;top:0;height:3px;background:linear-gradient(90deg,var(--accent),#2dd4bf);opacity:.75}
.qa-admin .stat-card:hover{transform:translateY(-3px);box-shadow:0 16px 36px rgba(148,163,184,.34)}
.qa-admin .stat-card .label{color:#475569;font-size:12px;font-weight:700;letter-spacing:.02em}
.qa-admin .stat-card .value{font-size:clamp(1.4rem,1.1rem + 1vw,1.72rem);font-weight:800;color:#0d9488;font-variant-numeric:tabular-nums;line-height:1.2}
.qa-admin .stat-card .hint{color:#94a3b8;font-size:11px}

/* ============ 面板 / 分栏：auto-fit 双列 ============ */
.qa-admin .panel h3{margin:0 0 12px;font-size:1.02rem;font-weight:800;color:var(--heading);display:flex;align-items:center;gap:8px}
.qa-admin .split{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:16px}
.qa-admin .split>.panel{display:flex;flex-direction:column;min-height:150px}
.qa-admin .quote{color:var(--muted);background:rgba(15,23,42,.045);border-left:3px solid var(--accent-2);padding:10px 12px;border-radius:0 10px 10px 0;font-size:12px;line-height:1.65;margin-top:12px}

/* ============ 工具栏 ============ */
.qa-admin .toolbar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:12px;border-radius:14px;background:rgba(255,255,255,.55);border:1px solid rgba(255,255,255,.6);backdrop-filter:blur(10px);box-shadow:0 8px 22px rgba(148,163,184,.18)}
.qa-admin .toolbar label{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:700;color:#1e293b;background:rgba(255,255,255,.5);border:1px solid rgba(255,255,255,.55);border-radius:10px;padding:6px 10px}
.qa-admin .row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:12px}

/* ============ 表单控件 ============ */
.qa-admin input,.qa-admin select,.qa-admin textarea{border:1px solid rgba(15,23,42,.12);background:rgba(255,255,255,.82);border-radius:10px;padding:9px 11px;font:inherit;font-size:13px;color:var(--text);outline:none;transition:border-color .2s,box-shadow .2s}
.qa-admin input:focus,.qa-admin select:focus,.qa-admin textarea:focus{border-color:#14b8a6;box-shadow:0 0 0 3px rgba(20,184,166,.16)}
.qa-admin .search{min-width:190px;flex:1}
.qa-admin textarea{width:100%;min-height:96px;resize:vertical;line-height:1.6}
.qa-admin label.field{display:block;margin:12px 0 5px;font-size:12px;font-weight:700;color:#334155}
.qa-admin .field-hint{font-size:11px;color:#94a3b8;font-weight:400;margin-left:6px}

/* ============ 按钮 ============ */
.qa-admin .btn{font:inherit;font-size:13px;font-weight:700;border-radius:var(--radius-sm);padding:10px 15px;cursor:pointer;transition:background .2s,border-color .2s,color .2s,transform .15s,box-shadow .2s;white-space:nowrap}
.qa-admin .btn:hover:not(:disabled){transform:translateY(-1px)}
.qa-admin .btn:active:not(:disabled){transform:translateY(0)}
.qa-admin .btn:disabled{opacity:.5;cursor:not-allowed}
.qa-admin .btn-ghost{background:rgba(255,255,255,.6);border:1px solid rgba(15,118,110,.28);color:#0f766e}
.qa-admin .btn-ghost:hover{background:#ffffffb8}
.qa-admin .btn-solid{background:linear-gradient(135deg,var(--accent),var(--accent-2));color:#fff;border:0;box-shadow:0 8px 20px rgba(15,118,110,.32)}
.qa-admin .btn-secondary{background:rgba(255,255,255,.7);border:1px solid rgba(15,23,42,.12);color:var(--text)}
.qa-admin .btn-danger{background:rgba(220,38,38,.1);border:1px solid rgba(220,38,38,.32);color:var(--fail)}
.qa-admin .btn-move{background:rgba(14,165,233,.12);border:1px solid rgba(14,165,233,.32);color:#0369a1}

/* ============ 徽标 / 进度 ============ */
.qa-admin .chip{display:inline-block;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;background:var(--accent-soft);color:var(--accent-2);white-space:nowrap}
.qa-admin .chip.group{background:rgba(224,242,254,.85);color:#0369a1}
.qa-admin .chip.priv{background:rgba(255,228,230,.85);color:#be123c}
.qa-admin .chip.ok{background:rgba(5,150,105,.14);color:var(--ok)}
.qa-admin .chip.warn{background:rgba(180,83,9,.14);color:var(--warn)}
.qa-admin .chip.fail{background:rgba(220,38,38,.14);color:var(--fail)}
.qa-admin .progress{height:10px;border-radius:999px;background:rgba(15,23,42,.1);overflow:hidden;border:1px solid rgba(255,255,255,.5)}
.qa-admin .progress>i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--accent),#2dd4bf);transition:width .3s}
.qa-admin .progress.fail>i{background:linear-gradient(90deg,#b91c1c,#dc2626)}
.qa-admin .progress.done>i{background:linear-gradient(90deg,#047857,#10b981)}

/* ============ 表格（桌面） ============ */
.qa-admin .tablewrap{overflow:auto;border:1px solid var(--line);border-radius:14px;background:rgba(255,255,255,.4)}
.qa-admin table{width:100%;border-collapse:collapse;font-size:12px}
.qa-admin th,.qa-admin td{text-align:left;padding:11px 13px;border-bottom:1px solid rgba(15,23,42,.07);vertical-align:top;word-break:break-word;overflow-wrap:anywhere}
.qa-admin th{color:var(--muted);font-size:11px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;background:rgba(255,255,255,.45);position:sticky;top:0;backdrop-filter:blur(8px)}
.qa-admin tr:last-child td{border-bottom:0}
.qa-admin tbody tr{transition:background .15s}
.qa-admin tbody tr:hover{background:rgba(255,255,255,.4)}
.qa-admin .empty{padding:32px 16px;text-align:center;color:var(--muted);font-size:13px}

/* ============ 操作按钮组 / 移动弹窗 ============ */
.qa-admin .ops{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.qa-admin .ops .btn{padding:7px 11px;font-size:12px;min-height:34px}
.qa-admin .move-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px}
.qa-admin .move-grid label{display:flex;flex-direction:column;gap:6px;font-size:12px;font-weight:700;color:#334155}
.qa-admin .move-grid select,.qa-admin .move-grid input{width:100%}
.qa-admin .move-note{font-size:12px;color:var(--muted);line-height:1.65}
.qa-admin .move-note b{color:#0f766e}

/* ============ 弹窗 ============ */
.qa-admin .mask{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(11,18,32,.5);backdrop-filter:blur(5px)}
.qa-admin .modal{width:min(600px,100%);max-height:min(88dvh,780px);overflow:auto;border-radius:18px;border:1px solid rgba(255,255,255,.6);background:rgba(255,255,255,.92);backdrop-filter:blur(20px);box-shadow:0 24px 60px rgba(15,23,42,.32);padding:22px}
.qa-admin .modal h3{margin:0 0 6px;font-size:1.1rem;color:var(--heading);font-weight:800}
.qa-admin .modal>label{display:block;font-size:12px;color:var(--muted);margin:12px 0 5px;font-weight:700}
.qa-admin .modal>label.row{display:flex;align-items:center;margin:14px 0 0}
.qa-admin .modal .row label{margin:0;color:#334155}
.qa-admin .modal .modal-actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end;margin-top:18px}
.qa-admin .checkline{display:flex;align-items:center;gap:9px;margin-top:14px;font-size:12px;color:#475569;cursor:pointer;min-height:44px}
.qa-admin .checkline input{width:17px;height:17px;min-height:0;flex:0 0 auto;accent-color:#0f766e}

/* ============ Toast ============ */
.qa-admin .toast{position:fixed;left:50%;top:calc(16px + var(--safe-t));transform:translate(-50%) translateY(-10px);z-index:90;background:rgba(11,18,32,.92);color:#fff;padding:11px 18px;border-radius:12px;font-size:13px;font-weight:600;opacity:0;pointer-events:none;transition:opacity .22s,transform .22s;max-width:min(90vw,400px);text-align:center;backdrop-filter:blur(12px);box-shadow:0 12px 30px rgba(15,23,42,.3)}
.qa-admin .toast.show{opacity:1;transform:translate(-50%) translateY(0)}
.qa-admin .toast.err{background:rgba(127,29,29,.94)}

/* ============ 移动底部 TabBar（手机显示） ============ */
.qa-admin .mobile-tabbar{display:none}

/* ============ 登录页：独立居中布局 ============ */
.qa-login-root{display:flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:100dvh;padding:max(20px,var(--safe-t)) 20px max(20px,var(--safe-b));color:#0f172a;font:14px/1.6 "Manrope","PingFang SC","Microsoft YaHei",system-ui,sans-serif;background:radial-gradient(900px 520px at 8% -6%,rgba(45,212,191,.3),transparent 55%),radial-gradient(760px 460px at 98% 2%,rgba(56,189,248,.2),transparent 52%),linear-gradient(160deg,#e0f2fe,#ecfeff 44%,#e0f7f4)}
.qa-login-root .login-center{width:min(400px,100%);margin:auto}
.qa-login-root .login-card{box-sizing:border-box;width:100%;background:rgba(255,255,255,.72);border:1px solid rgba(255,255,255,.7);border-radius:20px;padding:28px 24px;backdrop-filter:blur(20px);box-shadow:0 22px 50px rgba(15,23,42,.2)}
.qa-login-root .login-card h2{margin:0 0 8px;font-size:1.3rem;font-weight:800;color:#1e293b}
.qa-login-root .login-card p{margin:0 0 20px;font-size:12px;color:#64748b}
.qa-login-root .login-card .login-field{display:block;margin:0 0 8px;font-size:12px;font-weight:700;color:#334155}
.qa-login-root .login-card input{display:block;width:100%;box-sizing:border-box;margin-bottom:14px;min-height:46px;padding:10px 12px;border:1px solid rgba(15,23,42,.14);border-radius:11px;background:rgba(255,255,255,.9);font-size:16px;color:#0f172a;outline:none}
.qa-login-root .login-card input:focus{border-color:#14b8a6;box-shadow:0 0 0 3px rgba(20,184,166,.16)}
.qa-login-root .login-card .btn{display:block;width:100%;min-height:46px;border:0;border-radius:11px;background:linear-gradient(135deg,#0f766e,#0d9488);color:#fff;font-size:14px;font-weight:700;cursor:pointer;box-shadow:0 10px 22px rgba(15,118,110,.32)}
.qa-login-root .login-card .btn:disabled{opacity:.5;cursor:not-allowed}
.qa-login-root .toast{position:fixed;left:50%;top:calc(16px + var(--safe-t));transform:translate(-50%) translateY(-8px);z-index:90;background:rgba(11,18,32,.92);color:#fff;padding:10px 16px;border-radius:12px;font-size:13px;font-weight:600;opacity:0;pointer-events:none;transition:opacity .22s,transform .22s;max-width:min(90vw,360px);text-align:center}
.qa-login-root .toast.show{opacity:1;transform:translate(-50%) translateY(0)}
.qa-login-root .toast.err{background:rgba(127,29,29,.94)}

/* ============ 手机 / 平板竖屏 ≤820px：一套规则贯通 ============ */
@media(max-width:820px){
  .qa-admin .sidebar{display:none}
  .qa-admin .main{padding:16px 14px calc(var(--tabbar-h) + var(--safe-b) + 20px)}
  .qa-admin .page-head{display:block}
  .qa-admin .page-sub{margin-top:4px}
  .qa-admin .mobile-tabbar{position:fixed;left:12px;right:12px;bottom:calc(8px + var(--safe-b));z-index:40;display:flex;gap:4px;justify-content:space-around;padding:6px;border-radius:18px;background:rgba(255,255,255,.74);backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.7);box-shadow:0 14px 36px rgba(15,23,42,.24)}
  .qa-admin .mobile-tab{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;border:1px solid transparent;background:transparent;border-radius:13px;padding:8px 3px;min-height:52px;font:inherit;font-size:10px;font-weight:700;color:#64748b;cursor:pointer;transition:background .2s,color .2s}
  .qa-admin .mobile-tab .ico{font-size:1.15rem;line-height:1}
  .qa-admin .mobile-tab.active{color:#0f766e;background:rgba(20,184,166,.16);border-color:rgba(45,212,191,.42)}
  .qa-admin input,.qa-admin select,.qa-admin textarea{font-size:16px;min-height:44px;padding:10px 12px}
  .qa-admin textarea{min-height:110px}
  .qa-admin .btn{min-height:44px;padding:11px 15px}
  .qa-admin .toolbar{gap:8px;padding:10px}
  .qa-admin .toolbar label{flex:1 1 44%;min-width:0;justify-content:space-between}
  .qa-admin .toolbar label select,.qa-admin .toolbar label input{min-width:0;max-width:100%;flex:1}
  .qa-admin .search{flex:1 1 55%;min-width:0;width:auto}
  .qa-admin .toolbar>.btn{flex:0 0 auto}
  .qa-admin .split{grid-template-columns:minmax(0,1fr)}
  /* 表格转卡片：全文件仅此一处，字段名来自 data-label */
  .qa-admin .tablewrap{overflow:visible;border:0;background:transparent;border-radius:0}
  .qa-admin table,.qa-admin tbody,.qa-admin tr,.qa-admin td{display:block;width:100%;min-width:0}
  .qa-admin thead{display:none}
  .qa-admin tbody tr{background:rgba(255,255,255,.62);border:1px solid rgba(255,255,255,.7);border-radius:14px;margin-bottom:11px;padding:12px 14px;box-shadow:0 5px 16px rgba(148,163,184,.18)}
  .qa-admin tbody tr:last-child{margin-bottom:0}
  .qa-admin td{border:0;padding:6px 0;display:flex;gap:10px;align-items:flex-start;text-align:left;font-size:12px}
  .qa-admin td::before{content:attr(data-label);flex:0 0 48px;color:#64748b;font-size:11px;font-weight:700;padding-top:2px}
  .qa-admin td.empty{display:block;text-align:center;padding:24px 0}
  .qa-admin td.empty::before{content:none}
  .qa-admin .ops{gap:8px}
  .qa-admin .ops .btn{flex:1 1 auto;min-height:44px;padding:11px 12px;font-size:13px}
  .qa-admin .move-grid{grid-template-columns:minmax(0,1fr)}
  .qa-admin .modal{padding:18px;max-height:90dvh}
  .qa-admin .modal .row>input,.qa-admin .modal .row>select{flex:1 1 100%;min-width:0}
  .qa-admin .modal .modal-actions .btn{flex:1 1 auto}
  .qa-admin .toast{font-size:14px;max-width:92vw}
}

/* ============ 窄手机 ≤560px ============ */
@media(max-width:560px){
  .qa-admin .main{padding:14px 12px calc(var(--tabbar-h) + var(--safe-b) + 16px)}
  .qa-admin .toolbar label{flex:1 1 100%}
  .qa-admin .search{flex:1 1 100%}
  .qa-admin .toolbar>.btn{flex:1 1 100%;width:100%}
  .qa-admin .stat-card .value{font-size:1.4rem}
  .qa-admin .panel{padding:15px}
  .qa-admin td::before{flex-basis:52px}
  .qa-admin .mobile-tabbar{left:8px;right:8px}
  .qa-admin .mobile-tab{font-size:9px}
}

/* ============ 横屏矮屏：TabBar 不遮挡内容 ============ */
@media(max-height:520px) and (max-width:820px){
  .qa-admin .mobile-tabbar{padding:4px;bottom:calc(4px + var(--safe-b))}
  .qa-admin .mobile-tab{min-height:40px;padding:5px 3px}
  .qa-admin .main{padding-left:16px;padding-right:16px}
}
`;

function 注入样式() {
  if (document.getElementById('qa-admin-style')) return;
  const s = document.createElement('style');
  s.id = 'qa-admin-style';
  s.textContent = CSS;
  document.head.appendChild(s);
}

const 页签项 = [
  { k: 'overview', icon: '📊', n: '概览', sub: '版本与数据总览' },
  { k: 'qa', icon: '📚', n: '问答管理', sub: '增删改查 · 移动' },
  { k: 'update', icon: '🔄', n: '在线更新', sub: '检查 · 签名验证' },
  { k: 'security', icon: '🔐', n: '安全', sub: 'Token · 密码' },
];
const 类型选项 = ['精准', '模糊', '延时精准', '延时模糊', '延时毫秒精准', '延时毫秒模糊'];
const 源选项 = [
  { k: 'direct', n: 'GitHub 直连' }, { k: 'api', n: 'GitHub 官方 API' },
  { k: 'ghproxy', n: 'gh-proxy 加速' }, { k: 'catmak', n: 'catmak 加速' },
];

export default function WendaConsole(props) {
  注入样式();
  const base = String(props.apiBase || '').replace(/\/$/, '') + '/wenda';
  const 请求 = props.fetch || fetch;
  const [令牌, set令牌] = useState(() => { try { return localStorage.getItem(令牌键) || ''; } catch { return ''; } });
  const [已登录, set已登录] = useState(false);
  const [默认密码, set默认密码] = useState(true);
  const [密码, set密码] = useState('');
  const [旧密码, set旧密码] = useState('');
  const [新密码, set新密码] = useState('');
  const [忙, set忙] = useState(false);
  const [toast, setToast] = useState(null);
  const [页签, set页签] = useState('overview');
  const [总览, set总览] = useState(null);
  const [问答, set问答] = useState(null);
  const [范围, set范围] = useState('');
  const [类型, set类型] = useState('精准');
  const [搜索, set搜索] = useState('');
  const [编辑, set编辑] = useState(null);
  const [覆盖, set覆盖] = useState(false);
  const [移动, set移动] = useState(null);
  const [覆盖目标, set覆盖目标] = useState(false);
  const [更新态, set更新态] = useState(null);
  const [检查结果, set检查结果] = useState(null);
  const [接受风险, set接受风险] = useState(false);
  const [令牌输入, set令牌输入] = useState('');
  const [令牌信息, set令牌信息] = useState({ 已设置: false, 掩码: '' });
  const [显示令牌, set显示令牌] = useState(false);
  const [额度, set额度] = useState(null);
  const [进度, set进度] = useState(null);

  const 提示 = useCallback((文, 错误 = false) => {
    setToast({ 文: String(文 || ''), 错误 });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const api = useCallback(async (路径, 方法 = 'GET', body = undefined) => {
    const headers = { 'Content-Type': 'application/json' };
    if (令牌) headers['X-Wenda-Token'] = 令牌;
    const res = await 请求(base + 路径, {
      method: 方法, headers, credentials: 'include',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const 文 = await res.text().catch(() => '');
    let j = null;
    try { j = 文 ? JSON.parse(文) : null; } catch { /* ignore */ }
    if (res.status === 401 && 路径 !== '/auth/login') {
      try { localStorage.removeItem(令牌键); } catch { /* ignore */ }
      set令牌(''); set已登录(false);
    }
    if (!res.ok || (j && j.code !== 0)) {
      throw new Error(String((j && j.message) || `HTTP ${res.status} ${文.slice(0, 120)}`));
    }
    return j && j.data;
  }, [base, 令牌, 请求]);

  const 刷新 = useCallback(async () => {
    if (!已登录) return;
    try {
      const [o, u] = await Promise.all([api('/overview'), api('/update/status')]);
      set总览(o); set更新态(u);
      if (页签 === 'qa') set问答(await api(`/qa/list${范围 ? `?scope=${encodeURIComponent(范围)}` : ''}`));
    } catch (e) { 提示(e.message, true); }
  }, [api, 已登录, 页签, 范围, 提示]);

  useEffect(() => {
    let 活 = true;
    (async () => {
      try {
        const d = await api('/auth/status');
        if (!活) return;
        set默认密码(!!d.默认密码); set已登录(!!d.已登录);
        if (d.已登录) 刷新();
      } catch (e) { if (活) 提示(e.message, true); }
    })();
    return () => { 活 = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (已登录) 刷新(); }, [页签, 范围, 刷新]);

  // 在线更新实时进度：安装期间每 400ms 轮询，停止后补一次刷新
  useEffect(() => {
    if (!已登录) return undefined;
    let 活 = true;
    let 上一轮进行中 = false;
    const 拉 = async () => {
      try {
        const p = await api('/update/progress');
        if (!活) return;
        set进度(p);
        if (p.进行中) 上一轮进行中 = true;
        else if (上一轮进行中) { 上一轮进行中 = false; 刷新(); }
      } catch { /* 轮询失败不打断界面 */ }
    };
    拉();
    const 定时器 = setInterval(拉, 400);
    return () => { 活 = false; clearInterval(定时器); };
  }, [已登录, api, 刷新]);
  useEffect(() => {
    if (已登录 && 页签 === 'security') {
      (async () => {
        try {
          const [t, q] = await Promise.all([api('/settings/token'), api('/settings/rate-limit').catch(() => null)]);
          set令牌信息(t); set额度(q); set令牌输入(''); set显示令牌(false);
        } catch (e) { 提示(e.message, true); }
      })();
    }
  }, [已登录, 页签, api, 提示]);

  async function 执行(fn, 成功文) {
    set忙(true);
    try { await fn(); if (成功文) 提示(成功文); }
    catch (e) { 提示(e.message || String(e), true); }
    finally { set忙(false); }
  }

  async function 登录() {
    await 执行(async () => {
      const d = await api('/auth/login', 'POST', { password: 密码 });
      try { localStorage.setItem(令牌键, d.token); } catch { /* ignore */ }
      set令牌(d.token); set已登录(true); set密码('');
    }, '登录成功');
  }

  async function 改密码() {
    await 执行(async () => {
      await api('/auth/password', 'POST', { oldPassword: 旧密码, password: 新密码 });
      set旧密码(''); set新密码(''); set默认密码(false);
    }, '密码已修改');
  }

  async function 保存令牌() {
    await 执行(async () => {
      const d = await api('/settings/token', 'POST', { token: 令牌输入 });
      set令牌信息(d); set令牌输入(''); set显示令牌(false);
      set额度(await api('/settings/rate-limit').catch(() => null));
    }, 令牌输入 ? 'Token 已保存，更新走认证额度' : '已清除 Token');
  }

  async function 切换令牌显示() {
    if (显示令牌) { set显示令牌(false); set令牌输入(''); return; }
    await 执行(async () => {
      const d = await api('/settings/token?reveal=1');
      set令牌输入(d.token || ''); set显示令牌(true);
    });
  }

  async function 检查更新() {
    await 执行(async () => {
      const d = await api('/update/check', 'POST', {});
      set检查结果(d); set接受风险(false);
    }, '检查完成');
  }

  async function 安装更新() {
    await 执行(async () => {
      const d = await api('/update/install', 'POST', {
        version: 检查结果 && 检查结果.最新版本, acceptRisk: 接受风险,
      });
      set更新态(await api('/update/status'));
      setTimeout(() => api('/update/status').then(set更新态).catch(() => {}), 3000);
    }, `已更新到 v${检查结果 && 检查结果.最新版本}，正在重载`);
  }

  async function 保存问答() {
    if (!编辑) return;
    await 执行(async () => {
      // 编辑时若改了 范围 / 类型 / 问题（即条目的「位置」），先移动（删旧再写新），避免变成复制
      const 改了位置 = 编辑._old && (
        编辑.scope !== 编辑._oldScope || 编辑.type !== 编辑._oldType || 编辑.question !== 编辑._old
      );
      if (改了位置) {
        await api('/qa/move', 'POST', {
          fromScope: 编辑._oldScope, fromType: 编辑._oldType, fromQuestion: 编辑._old,
          toScope: 编辑.scope, toType: 编辑.type, toQuestion: 编辑.question,
          overwrite: 覆盖,
        });
        // 移动用的是原始 raw，正文/延迟的改动需再保存一次到新位置
        await api('/qa/save', 'POST', { ...编辑, question: 编辑.question, replace: true });
      } else {
        await api('/qa/save', 'POST', { ...编辑, replace: 覆盖 });
      }
      set编辑(null); set覆盖(false);
      set问答(await api(`/qa/list${范围 ? `?scope=${encodeURIComponent(范围)}` : ''}`));
    }, 改了位置 ? '已移动并保存问答' : '已保存问答');
  }

  async function 删除问答(q) {
    if (!window.confirm(`确定删除「${q.question}」吗？`)) return;
    await 执行(async () => {
      await api('/qa/delete', 'POST', { scope: q._scope || 范围 || '全局', type: q._type, question: q.question });
      set问答(await api(`/qa/list${范围 ? `?scope=${encodeURIComponent(范围)}` : ''}`));
    }, '已删除');
  }

  // 打开移动弹窗：默认目标=源，用户改范围/类型即可真正「移动」（源删除）
  function 打开移动(q) {
    set移动({
      fromScope: q._scope, fromType: q._type, fromQuestion: q.question,
      toScope: q._scope, toType: q._type, toQuestion: q.question,
      问题: q.question, 类型: q._type,
    });
    set覆盖目标(false);
  }

  async function 执行移动() {
    if (!移动) return;
    await 执行(async () => {
      await api('/qa/move', 'POST', {
        fromScope: 移动.fromScope, fromType: 移动.fromType, fromQuestion: 移动.fromQuestion,
        toScope: 移动.toScope, toType: 移动.类型, toQuestion: 移动.toQuestion,
        overwrite: 覆盖目标,
      });
      set移动(null);
      set问答(await api(`/qa/list${范围 ? `?scope=${encodeURIComponent(范围)}` : ''}`));
    }, '已移动问答');
  }

  const 条目 = useMemo(() => {
    if (!问答 || !问答.数据) return [];
    const out = [];
    for (const sc of Object.keys(问答.数据)) {
      if (范围 && sc !== 范围) continue;
      for (const x of (问答.数据[sc][类型] || [])) out.push({ ...x, _scope: sc, _type: 类型 });
    }
    const kw = 搜索.trim().toLowerCase();
    return kw ? out.filter(x => x.question.toLowerCase().includes(kw) || x.answer.toLowerCase().includes(kw)) : out;
  }, [问答, 范围, 类型, 搜索]);

  const Toast = h('div', { className: `toast${toast ? ' show' : ''}${toast && toast.错误 ? ' err' : ''}` }, toast ? toast.文 : '');
  const 当前页 = 页签项.find(x => x.k === 页签) || 页签项[0];

  if (!已登录) {
    // 登录页独立布局：不要复用 .qa-admin（它是 display:flex + height:100% + overflow:hidden，
    // 会把卡片挤到角落）。用 flex 居中容器，卡片自身定宽。
    return h('div', { className: 'qa-login-root' },
      h('div', { className: 'login-center' },
        h('div', { className: 'login-card' },
          h('h2', null, '💬 问答系统 · 控制台'),
          h('p', null, `初始密码 ${默认密码 ? '12345678' : '已修改'}，登录后请尽快更新。`),
          h('label', { className: 'login-field' }, '控制台密码'),
          h('input', { type: 'password', value: 密码, placeholder: '请输入控制台密码', onChange: e => set密码(e.target.value), onKeyDown: e => { if (e.key === 'Enter') 登录(); } }),
          h('button', { className: 'btn btn-solid', disabled: 忙 || !密码, onClick: 登录 }, 忙 ? '登录中…' : '登录'),
        )
      ),
      Toast
    );
  }

  const 签 = 检查结果 && 检查结果.签名;

  function 侧栏() {
    return h('aside', { className: 'sidebar' },
      h('div', { className: 'brand' }, h('span', { className: 'mark' }, '问答系统'), h('small', null, 'QA CONSOLE')),
      h('div', { className: 'nav-label' }, '工作台'),
      ...页签项.map(x => h('button', {
        key: x.k, className: `nav-item${页签 === x.k ? ' active' : ''}`, onClick: () => set页签(x.k),
      }, h('span', { className: 'ico' }, x.icon), x.n)),
      h('div', { className: 'nav-foot' }, `v${(总览 && 总览.当前版本) || '—'} · GF-plugin-wenda`)
    );
  }

  function 概览页() {
    return h('div', null,
      h('div', { className: 'stats' }, [
        ['当前版本', `v${(总览 && 总览.当前版本) || '—'}`, '在线更新可检查新版'],
        ['问答条数', (总览 && 总览.问答数) || 0, '全部范围合计'],
        ['范围数量', (总览 && 总览.范围数) || 0, '含全局 / 私聊 / 各群'],
        ['主人数量', (总览 && 总览.主人数量) || 0, '固定操作者 + 其他主人'],
      ].map(([k, v, hint]) => h('div', { className: 'stat-card', key: k },
        h('div', { className: 'label' }, k), h('div', { className: 'value' }, v), h('div', { className: 'hint' }, hint)))),
      h('div', { className: 'panel' },
        h('h3', null, '插件信息'),
        h('div', { className: 'row' }, h('span', { className: 'chip' }, '固定操作者'), h('code', null, (总览 && 总览.固定操作者) || '—')),
        h('div', { className: 'row' }, h('span', { className: 'chip' }, '下载源'), h('code', null, (总览 && 总览.下载源) || 'direct')),
        h('div', { className: 'quote', style: { marginTop: 12 } }, `仓库：${(总览 && 总览.仓库) || '3671656786/GF-plugin-wenda'}　发布页：${(总览 && 总览.发布页) || ''}`)
      )
    );
  }

  function 问答页() {
    return h('div', null,
      h('div', { className: 'toolbar' },
        h('label', null, '范围', h('select', { value: 范围, onChange: e => set范围(e.target.value) },
          h('option', { value: '' }, '全部'),
          ((问答 && 问答.范围) || ['全局', '私聊']).map(x => h('option', { key: x, value: x }, x)))),
        h('label', null, '类型', h('select', { value: 类型, onChange: e => set类型(e.target.value) }, 类型选项.map(x => h('option', { key: x, value: x }, x)))),
        h('input', { className: 'search', value: 搜索, placeholder: '搜索问题 / 答案…', onChange: e => set搜索(e.target.value) }),
        h('button', { className: 'btn btn-solid', onClick: () => set编辑({ scope: 范围 || '全局', type: 类型, question: '', answer: '', delay: '', at: '' }) }, '＋ 新增问答')
      ),
      h('div', { className: 'tablewrap' },
        h('table', null,
          h('thead', null, h('tr', null, ['范围', '类型', '问题', '答案', '延迟', '艾特', '操作'].map(x => h('th', { key: x }, x)))),
          h('tbody', null, 条目.length === 0
            ? h('tr', null, h('td', { colSpan: 7, className: 'empty' }, '暂无数据，点右上角「新增问答」开始'))
            : 条目.map(x => h('tr', { key: `${x._scope}|${x._type}|${x.question}` },
              h('td', { 'data-label': '范围' }, h('span', { className: `chip ${x._scope === '全局' ? 'group' : 'priv'}` }, x._scope)),
              h('td', { 'data-label': '类型' }, x._type),
              h('td', { 'data-label': '问题' }, x.question),
              h('td', { 'data-label': '答案' }, x.answer.length > 100 ? x.answer.slice(0, 100) + '…' : x.answer),
              h('td', { 'data-label': '延迟' }, x.delay || '—'),
              h('td', { 'data-label': '艾特' }, x.at === undefined ? '默认' : (x.at ? '艾特' : '纯文本')),
              h('td', { 'data-label': '操作' }, h('div', { className: 'ops' },
                h('button', { className: 'btn btn-ghost', onClick: () => set编辑({ scope: x._scope, type: x._type, question: x.question, answer: x.answer, delay: x.delay, at: x.at === undefined ? '' : (x.at ? '1' : '0'), mention: x.mention, raw: x.raw, 多答案: x.多答案, _old: x.question, _oldScope: x._scope, _oldType: x._type }) }, '编辑'),
                h('button', { className: 'btn btn-move', onClick: () => 打开移动(x) }, '移动'),
                h('button', { className: 'btn btn-danger', onClick: () => 删除问答(x) }, '删除')
              ))
            ))
          )
        )
      ),
      h('div', { className: 'quote', style: { marginTop: 12 } }, '答案格式与聊天指令一致：[img:文件名] 表示图片；网页改动立即生效，无需重载。')
    );
  }

  function 更新页() {
    return h('div', null,
      h('div', { className: 'split' },
        h('div', { className: 'panel' },
          h('h3', null, '版本检查'),
          h('div', { className: 'row', style: { marginTop: 0 } },
            h('span', { className: 'chip' }, `当前 v${(更新态 && 更新态.当前版本) || '—'}`),
            h('span', { className: 'chip group' }, `最新 ${检查结果 ? 'v' + 检查结果.最新版本 : ((更新态 && 更新态.最新版本) || '—')}`)),
          h('div', { className: 'row' },
            h('button', { className: 'btn btn-solid', disabled: 忙, onClick: 检查更新 }, 忙 ? '检查中…' : '🔍 检查更新'),
            h('button', { className: 'btn btn-secondary', disabled: 忙 || !检查结果 || 检查结果.有更新 !== true, onClick: 安装更新 }, '⬆️ 安装更新')
          ),
          h('div', { className: 'quote', style: { marginTop: 12 } }, `阶段：${(更新态 && 更新态.阶段) || '未开始'}　${(更新态 && 更新态.错误) || ''}`),
          进度 && (进度.进行中 || (进度.阶段 === '完成' || 进度.阶段 === '失败') && 进度.更新时间 && Date.now() - 进度.更新时间 < 8000)
            ? h('div', { style: { marginTop: 12 } },
                h('div', { className: 'row', style: { marginTop: 0, justifyContent: 'space-between' } },
                  h('span', { className: `chip ${进度.阶段 === '失败' ? 'fail' : 进度.阶段 === '完成' ? 'ok' : 'group'}` }, 进度.阶段 || '准备中'),
                  h('span', { style: { color: '#64748b', fontSize: 12 } }, `${进度.百分比 || 0}%`)),
                h('div', { className: `progress${进度.阶段 === '失败' ? ' fail' : 进度.阶段 === '完成' ? ' done' : ''}`, style: { marginTop: 8 } },
                  h('i', { style: { width: `${进度.百分比 || 0}%` } })),
                h('div', { className: 'quote', style: { marginTop: 8 } }, 进度.说明 || (进度.进行中 ? '正在更新…' : '')))
            : null,
          检查结果 ? h('div', { style: { marginTop: 10 } },
            h('a', { href: 检查结果.页面, target: '_blank', rel: 'noreferrer' }, 检查结果.页面),
            h('div', { className: 'quote', style: { marginTop: 8, maxHeight: 130, overflow: 'auto' } }, 检查结果.说明 || '（无说明）')
          ) : null
        ),
        h('div', { className: 'panel' },
          h('h3', null, '🔒 官方签名'),
          签 ? h('div', null,
            h('span', { className: `chip ${签.官方已验证 ? 'ok' : 'warn'}` }, 签.官方已验证 ? 'GitHub 已验证官方签名' : '官方签名未通过'),
            h('div', { className: 'quote', style: { marginTop: 10 } }, 签.原因),
            h('div', { className: 'row' }, h('span', { className: 'chip' }, `提交 ${String(签.提交 || '').slice(0, 7)}`), h('span', { className: 'chip' }, `作者 ${签.作者登录 || '未知'}`))
          ) : h('div', { className: 'quote' }, '点「检查更新」后显示签名信息。'),
          签 && !签.官方已验证 ? h('label', { className: 'row', style: { color: '#92400e' } },
            h('input', { type: 'checkbox', checked: 接受风险, onChange: e => set接受风险(e.target.checked) }),
            '我已了解风险，仍要继续安装')
            : null
        )
      ),
      h('div', { className: 'split' },
        h('div', { className: 'panel' },
          h('h3', null, '🌐 下载源'),
          h('select', { value: (更新态 && 更新态.源) || 'direct', onChange: e => 执行(() => api('/update/source', 'POST', { source: e.target.value }).then(刷新), '下载源已保存') },
            源选项.map(x => h('option', { key: x.k, value: x.k }, `${x.n}（${x.k}）`))),
          h('div', { className: 'quote', style: { marginTop: 10 } }, '首选源不通时自动依次降级到其余下载源。')
        ),
        h('div', { className: 'panel' },
          h('h3', null, '📦 更新记录'),
          更新态 && 更新态.最后结果
            ? h('div', { className: 'quote', style: { maxHeight: 150, overflow: 'auto' } }, JSON.stringify(更新态.最后结果, null, 2).slice(0, 3000))
            : h('div', { className: 'quote' }, '暂无更新记录。')
        )
      )
    );
  }

  function 安全页() {
    return h('div', null,
      h('div', { className: 'panel' },
        h('h3', null, '🔑 GitHub API Token'),
        h('div', { className: 'row', style: { marginTop: 0 } },
          h('span', { className: 'chip group' }, `核心 ${额度 ? 额度.核心剩余 : '—'}/${额度 ? 额度.核心上限 : '—'}`),
          h('span', { className: 'chip priv' }, `搜索 ${额度 ? 额度.搜索剩余 : '—'}/${额度 ? 额度.搜索上限 : '—'}`),
          h('span', { className: `chip ${令牌信息.已设置 ? 'ok' : 'warn'}` }, 令牌信息.已设置 ? '已设置' : '未设置')),
        h('div', { className: 'row' },
          h('input', { type: 显示令牌 ? 'text' : 'password', value: 令牌输入, placeholder: 令牌信息.掩码 || '粘贴 GitHub Token（留空保存可清除）', onChange: e => set令牌输入(e.target.value), style: { flex: '1 1 100%', minWidth: 0 } }),
          h('button', { className: 'btn btn-ghost', title: 显示令牌 ? '隐藏' : '显示', onClick: 切换令牌显示 }, 显示令牌 ? '🙈' : '👁'),
          h('button', { className: 'btn btn-solid', disabled: 忙, onClick: 保存令牌 }, '保存')
        ),
        h('div', { className: 'quote', style: { marginTop: 12 } },
          '填 Token 后更新检查走认证额度（核心 5000 次/小时），不再受未认证 60 次/小时限制。'),
        h('a', { href: 'https://github.com/settings/tokens', target: '_blank', rel: 'noreferrer', style: { fontSize: 12 } }, '去 github.com/settings/tokens 新建 Token（需 public_repo / Read-only）')
      ),
      h('div', { className: 'split' },
        h('div', { className: 'panel' },
          h('h3', null, '修改控制台密码'),
          h('label', { style: { fontSize: 12, color: '#64748b' } }, '原密码'),
          h('input', { type: 'password', value: 旧密码, style: { width: '100%' }, onChange: e => set旧密码(e.target.value) }),
          h('label', { style: { fontSize: 12, color: '#64748b' } }, '新密码'),
          h('input', { type: 'password', value: 新密码, style: { width: '100%' }, onChange: e => set新密码(e.target.value) }),
          h('div', { className: 'quote', style: { marginTop: 10 } }, '需 8–64 位，含大小写字母、数字与特殊符号。'),
          h('div', { className: 'row' }, h('button', { className: 'btn btn-solid', disabled: 忙 || !旧密码 || !新密码, onClick: 改密码 }, '保存新密码'))
        ),
        h('div', { className: 'panel' },
          h('h3', null, '安全说明'),
          h('div', { className: 'quote' }, '密码只以 scrypt 哈希保存在插件数据目录；会话 7 天有效；连续输错 5 次锁定 24 小时。'),
          h('div', { className: 'row' }, h('button', { className: 'btn btn-secondary', onClick: () => 执行(() => api('/auth/logout', 'POST', {}).then(() => {
            try { localStorage.removeItem(令牌键); } catch { /* ignore */ }
            set令牌(''); set已登录(false);
          })) }, '退出登录'))
        )
      )
    );
  }

  return h('div', { className: 'qa-admin' },
    侧栏(),
    h('main', { className: 'main' },
      h('div', { className: 'page-head' },
        h('h1', { className: 'page-title' }, 当前页.n),
        h('p', { className: 'page-sub' }, 当前页.sub + ' · GF-plugin-wenda')),
      页签 === 'overview' ? 概览页() : null,
      页签 === 'qa' ? 问答页() : null,
      页签 === 'update' ? 更新页() : null,
      页签 === 'security' ? 安全页() : null
    ),
    h('nav', { className: 'mobile-tabbar' }, 页签项.map(x =>
      h('button', { key: x.k, className: `mobile-tab${页签 === x.k ? ' active' : ''}`, onClick: () => set页签(x.k) },
        h('span', { className: 'ico' }, x.icon), h('span', null, x.n)))),
    编辑 ? h('div', { className: 'mask', onClick: () => set编辑(null) },
      h('div', { className: 'modal', onClick: e => e.stopPropagation() },
        h('h3', null, 编辑._old ? '编辑问答' : '新增问答'),
        h('label', null, '范围'), h('input', { value: 编辑.scope || '', placeholder: '全局 / 私聊 / 群号', style: { width: '100%' }, onChange: e => set编辑({ ...编辑, scope: e.target.value }) }),
        h('label', null, '类型'), h('select', { value: 编辑.type, onChange: e => set编辑({ ...编辑, type: e.target.value }) }, 类型选项.map(x => h('option', { key: x, value: x }, x))),
        h('label', null, '问题'), h('input', { value: 编辑.question, style: { width: '100%' }, onChange: e => set编辑({ ...编辑, question: e.target.value }) }),
        h('label', null, '答案（支持 [img:文件名]）'), h('textarea', { value: 编辑.answer, onChange: e => set编辑({ ...编辑, answer: e.target.value }) }),
        h('div', { className: 'row' },
          h('label', { style: { flex: 1 } }, '延迟（秒 / 毫秒）'), h('input', { value: 编辑.delay || '', placeholder: '留空=无延迟', onChange: e => set编辑({ ...编辑, delay: e.target.value }) }),
          h('label', { style: { flex: 1 } }, '艾特模式'), h('select', { value: String(编辑.at ?? ''), onChange: e => set编辑({ ...编辑, at: e.target.value }) },
            h('option', { value: '' }, '默认'), h('option', { value: '1' }, '艾特'), h('option', { value: '0' }, '纯文本'))
        ),
        h('label', { className: 'row' }, h('input', { type: 'checkbox', checked: 覆盖, onChange: e => set覆盖(e.target.checked) }), '覆盖已有问题'),
        h('div', { className: 'modal-actions' },
          h('button', { className: 'btn btn-secondary', onClick: () => set编辑(null) }, '取消'),
          h('button', { className: 'btn btn-solid', disabled: 忙, onClick: 保存问答 }, '保存'))
      )
    ) : null,
    移动 ? h('div', { className: 'mask', onClick: () => set移动(null) },
      h('div', { className: 'modal', onClick: e => e.stopPropagation() },
        h('h3', null, '移动问答'),
        h('div', { className: 'move-note' },
          '将「', h('b', null, 移动.fromQuestion), '」从 ', h('b', null, `${移动.fromScope} · ${移动.fromType}`),
          ' 移到下方位置；原位置会被删除（不是复制），答案 / 延迟 / 艾特 / 多答案全部保留。'
        ),
        h('div', { className: 'move-grid', style: { marginTop: 12 } },
          h('label', null, '目标范围', h('input', {
            value: 移动.toScope, placeholder: '全局 / 私聊 / 群号',
            onChange: e => set移动({ ...移动, toScope: e.target.value }),
          })),
          h('label', null, '目标类型', h('select', {
            value: 移动.类型, onChange: e => set移动({ ...移动, 类型: e.target.value }),
          }, 类型选项.map(x => h('option', { key: x, value: x }, x)))),
          h('label', { style: { gridColumn: '1 / -1' } }, '目标问题（留空沿用原问题）', h('input', {
            value: 移动.toQuestion === 移动.fromQuestion ? '' : 移动.toQuestion,
            placeholder: 移动.fromQuestion,
            onChange: e => set移动({ ...移动, toQuestion: e.target.value || 移动.fromQuestion }),
          }))
        ),
        h('label', { className: 'row', style: { marginTop: 10 } },
          h('input', { type: 'checkbox', checked: 覆盖目标, onChange: e => set覆盖目标(e.target.checked) }),
          '覆盖目标位置的同名问答（不勾则拒绝，防误覆盖）'),
        h('div', { className: 'modal-actions' },
          h('button', { className: 'btn btn-secondary', onClick: () => set移动(null) }, '取消'),
          h('button', { className: 'btn btn-solid', disabled: 忙 || !移动.toScope.trim(), onClick: 执行移动 }, '确认移动'))
      )
    ) : null,
    Toast
  );
}
