/* ============================================================
 * 问答系统 · 控制台内嵌页面（webui/remote.js）
 * 设计系统：与 GF-plugin-xjyl / GF-kzt 控制台同源的玻璃拟态风格
 *   · 青绿渐变底 + 半透明毛玻璃卡片 + 220px 侧边栏 + 顶部 Toast
 *   · token：--accent #0f766e / --muted #64748b / --ok / --warn / --fail
 *   · 移动端（<=820px）侧栏收起为底部 TabBar
 * 契约：React 由宿主 importmap 注入；默认导出组件收到
 *   { apiBase, moduleBase, fetch, navigate, pluginId, accountKey, pagePath }
 * 无第三方 UI 库：仅 React + 自注入 CSS。
 * ============================================================ */
import React, { useCallback, useEffect, useMemo, useState } from 'react';

const h = React.createElement;
const 令牌键 = 'wenda-token';

/* v1.6.2：把 Release 说明（Markdown）渲染成 React 元素——不用 innerHTML，避免 XSS。
   支持：## 标题、- / * 列表、缩进子项、**加粗**、`代码`、普通段落。 */
function 行内渲染(文, key前缀) {
  const 片段 = [];
  const 正则 = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let 上次 = 0, m, n = 0;
  while ((m = 正则.exec(文)) !== null) {
    if (m.index > 上次) 片段.push(文.slice(上次, m.index));
    const t = m[0];
    if (t.startsWith('**')) 片段.push(h('strong', { key: `${key前缀}-b${n}` }, t.slice(2, -2)));
    else 片段.push(h('code', { key: `${key前缀}-c${n}` }, t.slice(1, -1)));
    上次 = m.index + t.length;
    n += 1;
  }
  if (上次 < 文.length) 片段.push(文.slice(上次));
  return 片段.length ? 片段 : [文];
}

function 渲染公告(md) {
  const 行 = String(md || '').split(/\r?\n/);
  const 元素 = [];
  let 序号 = 0;
  for (const 原始 of 行) {
    const k = `n${序号++}`;
    const 文 = 原始.replace(/\s+$/, '');
    if (!文.trim()) continue;
    const 标题 = 文.match(/^#{1,4}\s+(.+)$/);
    if (标题) { 元素.push(h('h4', { key: k }, 行内渲染(标题[1], k))); continue; }
    const 项 = 文.match(/^(\s*)[-*+]\s+(.+)$/);
    if (项) {
      const 子 = 项[1].length > 0;
      元素.push(h('div', { key: k, className: `note-li${子 ? ' note-sub' : ''}` },
        h('span', { className: 'dot' }, '•'), h('span', null, 行内渲染(项[2], k))));
      continue;
    }
    const 有序 = 文.match(/^(\s*)\d+[.、]\s*(.+)$/);
    if (有序) {
      元素.push(h('div', { key: k, className: 'note-li' },
        h('span', { className: 'dot' }, '·'), h('span', null, 行内渲染(有序[2], k))));
      continue;
    }
    元素.push(h('div', { key: k, className: 'note-line' }, 行内渲染(文, k)));
  }
  return 元素.length ? h('div', { className: 'notes' }, 元素) : h('div', { className: 'quote' }, '（无说明）');
}

/** 更新记录：从结果对象里提取关键字段展示，不再铺 JSON 原文 */
function 渲染更新记录(结果) {
  if (!结果 || typeof 结果 !== 'object') return h('div', { className: 'quote' }, '暂无更新记录。');
  const 成功 = 结果.ok === true;
  const 行 = [
    h('div', { className: 'note-meta', key: 'meta' },
      h('span', { className: `chip ${成功 ? 'ok' : 'fail'}` }, 成功 ? '✅ 更新成功' : '❌ 更新失败'),
      结果.阶段 ? h('span', { className: 'chip' }, `阶段：${结果.阶段}`) : null,
      结果.新版本 ? h('span', { className: 'chip group' }, `v${结果.新版本}`) : null,
    ),
  ];
  if (结果.旧版本 && 结果.新版本) 行.push(h('div', { className: 'note-line', key: 'ver' }, `v${结果.旧版本} → v${结果.新版本}`));
  const 原因 = 结果.原因 || 结果.错误 || 结果.源提示;
  if (原因) 行.push(h('div', { className: 'quote', key: 'why', style: { marginTop: 8 } }, 原因));
  if (结果.下载源) 行.push(h('div', { className: 'note-line', key: 'src', style: { marginTop: 6 } }, `下载源：${结果.下载源}${结果.换过源 ? '（已换源）' : ''}`));
  if (结果.备份位置) 行.push(h('div', { className: 'note-line', key: 'bak' }, `备份：${结果.备份位置}`));
  return h('div', null, 行);
}

const CSS = `.qa-admin{--ink:#0b1220;--text:#0f172a;--heading:#1e293b;--muted:#64748b;--accent:#0f766e;--accent-2:#0d9488;--accent-soft:rgba(15,118,110,.12);--ok:#059669;--warn:#b45309;--fail:#dc2626;--card:rgba(255,255,255,.52);--line:rgba(255,255,255,.42);--radius:16px;--radius-sm:10px;--font:"Manrope","PingFang SC","Microsoft YaHei",sans-serif;--mono:ui-monospace,Consolas,monospace;--sidebar-w:220px;--mobile-nav-h:4.25rem;--safe-bottom:env(safe-area-inset-bottom,0px);box-sizing:border-box;display:flex;min-height:100%;height:100%;max-height:none;overflow:hidden;color:var(--text);font-family:var(--font);font-size:13px;line-height:1.55;background:radial-gradient(900px 520px at 8% -6%,rgba(45,212,191,.28),transparent 55%),radial-gradient(780px 480px at 96% 4%,rgba(56,189,248,.2),transparent 52%),radial-gradient(640px 420px at 70% 110%,rgba(165,243,252,.18),transparent 50%),linear-gradient(155deg,#e0f2fe,#ecfeff 42%,#e0f7f4)}
.qa-admin *,.qa-admin *:before,.qa-admin *:after{box-sizing:border-box}
.qa-admin *{scrollbar-width:none}.qa-admin *::-webkit-scrollbar{display:none}
.qa-admin .sidebar{width:var(--sidebar-w);flex-shrink:0;display:flex;flex-direction:column;gap:4px;padding:18px 12px;color:var(--heading);background:#ffffff4d;backdrop-filter:blur(16px);border-right:1px solid rgba(255,255,255,.4);overflow:auto}
.qa-admin .brand{font-family:var(--font);font-weight:800;font-size:1.35rem;padding:8px 10px 18px;line-height:1.1}
.qa-admin .brand .mark{background:linear-gradient(120deg,#0f766e 10%,#0d9488,#38bdf8);-webkit-background-clip:text;background-clip:text;color:transparent}
.qa-admin .brand small{display:block;margin-top:6px;font-size:10px;font-weight:500;letter-spacing:.08em;text-transform:uppercase;color:#475569a6}
.qa-admin .nav-label{font-size:10px;color:#64748bd9;letter-spacing:.14em;text-transform:uppercase;padding:14px 10px 6px;font-weight:600}
.qa-admin .nav-item{display:flex;align-items:center;gap:8px;width:100%;padding:10px 12px;border-radius:12px;border:1px solid transparent;background:transparent;color:#334155d1;font:inherit;font-size:13px;font-weight:600;text-align:left;cursor:pointer;transition:.2s}
.qa-admin .nav-item:hover{background:#ffffff73;color:var(--heading)}
.qa-admin .nav-item.active{background:#14b8a633;border-color:rgba(45,212,191,.4);color:#0f766e;box-shadow:0 4px 14px #14b8a61f}
.qa-admin .main{flex:1 1 auto;min-width:0;min-height:0;overflow:auto;padding:20px 22px 28px}
.qa-admin .page-title{margin:0 0 4px;font-weight:800;font-size:1.45rem;color:var(--heading)}
.qa-admin .page-sub{margin:0 0 16px;font-size:12px;color:var(--muted)}
.qa-admin .toolbar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px;padding:12px;border-radius:12px;background:#ffffffdb;border:1px solid #ffffff;box-shadow:0 6px 18px #94a3b81f}
.qa-admin .toolbar label{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:#1e293b;background:#ffffff38;border:1px solid rgba(255,255,255,.35);border-radius:10px;padding:6px 10px}
.qa-admin .btn{font:inherit;font-size:13px;font-weight:600;border-radius:var(--radius-sm);padding:9px 13px;cursor:pointer;transition:background .2s,border-color .2s,color .2s,transform .15s}
.qa-admin .btn:hover:not(:disabled){transform:translateY(-1px)}
.qa-admin .btn:disabled{opacity:.5;cursor:not-allowed}
.qa-admin .btn-ghost{background:transparent;border:1px solid rgba(255,255,255,.55);color:#0f766e}
.qa-admin .btn-ghost:hover{background:#ffffff59}
.qa-admin .btn-solid{background:linear-gradient(135deg,var(--accent),var(--accent-2));color:#fff;border:0;box-shadow:0 8px 20px #0f766e47}
.qa-admin .btn-secondary{background:#fff3;border:1px solid rgba(255,255,255,.4);color:var(--text)}
.qa-admin .btn-danger{background:#dc26261f;border:1px solid #dc262655;color:var(--fail)}
.qa-admin .stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:14px}
.qa-admin .stat-card,.qa-admin .panel{background:#ffffffdb;border:1px solid #ffffff;border-radius:1rem;padding:16px;box-shadow:0 10px 28px #94a3b82e;transition:background .25s,transform .25s,box-shadow .25s}
.qa-admin .stat-card{background:#ffffff47;display:flex;flex-direction:column;gap:4px}
.qa-admin .stat-card:hover{background:#ffffff5c;transform:translateY(-2px);box-shadow:0 14px 32px #94a3b83d}
.qa-admin .stat-card .label{color:#475569;font-size:13px;font-weight:600}
.qa-admin .stat-card .value{font-size:1.5rem;font-weight:800;color:#0d9488;font-variant-numeric:tabular-nums;line-height:1.2}
.qa-admin .stat-card .hint{color:#94a3b8;font-size:12px}
.qa-admin .panel h3{margin:0 0 12px;font-size:1.02rem;font-weight:700;color:#1e293b}
.qa-admin .quote{color:var(--muted);background:#0f172a0d;border-left:3px solid var(--accent-2);padding:8px 10px;border-radius:0 8px 8px 0;font-size:12px;line-height:1.6}
/* v1.6.2：更新公告 Markdown 渲染样式（结构化、不铺原文） */
.qa-admin .notes{font-size:12px;line-height:1.65;color:#334155}
.qa-admin .notes h4{margin:10px 0 4px;font-size:13px;font-weight:800;color:var(--heading)}
.qa-admin .notes h4:first-child{margin-top:0}
.qa-admin .notes .note-line{margin:2px 0}
.qa-admin .notes .note-li{display:flex;gap:6px;margin:3px 0}
.qa-admin .notes .note-li .dot{color:var(--accent-2);font-weight:800;flex:0 0 auto}
.qa-admin .notes .note-sub{padding-left:18px;color:#64748b}
.qa-admin .notes code{background:#0f172a12;border-radius:4px;padding:1px 5px;font-family:var(--mono);font-size:11px;color:#0f766e}
.qa-admin .notes strong{font-weight:800;color:#1e293b}
.qa-admin .note-meta{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px}
.qa-admin .row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:12px}
.qa-admin .split{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px;align-items:stretch}
.qa-admin .split>.panel{display:flex;flex-direction:column;min-height:160px}
.qa-admin .chip{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:var(--accent-soft);color:var(--accent-2)}
.qa-admin .chip.group{background:rgba(224,242,254,.75);color:#0369a1}
.qa-admin .chip.priv{background:rgba(255,228,230,.75);color:#be123c}
.qa-admin .chip.ok{background:#0596691f;color:var(--ok)}
.qa-admin .chip.warn{background:#b453091f;color:var(--warn)}
.qa-admin .chip.fail{background:#dc26261f;color:var(--fail)}
.qa-admin .progress{height:10px;border-radius:999px;background:#0f172a12;overflow:hidden;border:1px solid rgba(255,255,255,.35)}
.qa-admin .progress>i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--accent),#2dd4bf);transition:width .3s}
.qa-admin .progress.fail>i{background:linear-gradient(90deg,#b91c1c,#dc2626)}
.qa-admin .progress.done>i{background:linear-gradient(90deg,#047857,#10b981)}
.qa-admin input,.qa-admin select,.qa-admin textarea{border:1px solid rgba(255,255,255,.45);background:#fff3;border-radius:10px;padding:8px 10px;font:inherit;font-size:13px;color:var(--text);outline:none}
.qa-admin input:focus,.qa-admin select:focus,.qa-admin textarea:focus{box-shadow:0 0 0 2px #14b8a647}
.qa-admin .search{min-width:180px}
.qa-admin textarea{width:100%;min-height:84px;resize:vertical}
.qa-admin .tablewrap{overflow:auto;border:1px solid rgba(255,255,255,.4);border-radius:12px;background:#ffffff26;max-height:calc(100vh - 300px)}
.qa-admin table{width:100%;min-width:760px;border-collapse:collapse;font-size:12px}
.qa-admin th,.qa-admin td{text-align:left;padding:10px 12px;border-bottom:1px solid rgba(15,23,42,.06);vertical-align:top;word-break:break-word;overflow-wrap:anywhere}
.qa-admin th{color:var(--muted);font-size:12px;font-weight:700;background:#ffffff1f;position:sticky;top:0;backdrop-filter:blur(8px)}
.qa-admin tr:last-child td{border-bottom:0}
.qa-admin .empty{padding:28px 16px;text-align:center;color:var(--muted);font-size:13px}
/* v1.7.1：弹窗改实底白卡——旧的 blur(4px) 遮罩 + 82% 透明弹窗让文字发虚、对比度低 */
/* v1.7.2：遮罩加深（#0f172a66→#0f172a9e，约 40%→62%），弹窗白卡与背景明度拉开，层次清晰 */
.qa-admin .mask{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;padding:16px;background:#0f172a9e}
.qa-admin .modal{width:min(620px,96vw);max-height:88vh;overflow:auto;border-radius:16px;border:1px solid #e2e8f0;background:#fff;box-shadow:0 18px 40px #0f172a33;padding:20px;color:var(--text)}
.qa-admin .modal h3{margin:0 0 14px;font-size:1.05rem;color:var(--heading)}
.qa-admin .modal label{display:block;font-size:12px;color:var(--muted);margin:10px 0 4px;font-weight:600}
.qa-admin .toast{position:fixed;left:50%;top:max(16px,env(safe-area-inset-top,0px));transform:translate(-50%) translateY(-8px);z-index:90;background:#0b1220c7;color:#fff;padding:10px 16px;border-radius:12px;font-size:13px;font-weight:600;opacity:0;pointer-events:none;transition:opacity .22s,transform .22s;max-width:min(90vw,360px);text-align:center;backdrop-filter:blur(12px)}
.qa-admin .toast.show{opacity:1;transform:translate(-50%) translateY(0)}
.qa-admin .toast.err{background:#7f1d1dc7}
.qa-admin .mobile-tabbar{display:none}
/* 问答操作按钮组：桌面并排、手机不挤压 */
.qa-admin .ops{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:0}
.qa-admin .ops .btn{padding:6px 10px;font-size:12px;min-height:34px}
.qa-admin .btn-move{background:#0ea5e91f;border:1px solid #0ea5e955;color:#0369a1}
.qa-admin .btn-move:hover{background:#0ea5e933}
/* 移动弹窗：范围/类型选择两列，目标问题名全宽 */
.qa-admin .move-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.qa-admin .move-grid label{display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:600;color:#334155}
.qa-admin .move-grid select,.qa-admin .move-grid input{width:100%}
.qa-admin .move-note{font-size:12px;color:var(--muted);line-height:1.6}
.qa-admin .move-note b{color:#0f766e}
/* ============ 响应式：大屏 / 平板横竖屏 / 手机 ============
   >1280 桌面：4 列统计 + 双列面板 + 220px 侧栏
   821–1280 平板横屏 / 小笔记本：2 列统计 + 双列面板（窄时单列）
   601–820 平板竖屏 / 大屏手机：侧栏收起为底部 TabBar + 2 列统计 + 表格卡片
   <=600 手机：单列统计 + 卡片表单 + 16px 输入防 iOS 缩放
*/
@media(max-width:1280px){.qa-admin .stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:1080px){.qa-admin .split{grid-template-columns:minmax(0,1fr)}.qa-admin .main{padding:16px 16px 24px}}
@media(max-width:820px){
  /* v1.5.8：宿主 PluginHostPage 容器 h-full+overflow:hidden 自己不滚，
     插件必须内部滚动——root 锁 100%+overflow:hidden，main 自己 overflow-y:auto。
     旧写法 height:auto+overflow:visible 依赖宿主滚动 → 手机端滚不动。 */
  .qa-admin{flex-direction:column;width:100%;max-width:100%;height:100%;min-height:0;max-height:none;overflow:hidden}
  .qa-admin .sidebar{display:none}
  .qa-admin .main{flex:1 1 auto;min-width:0;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:14px 12px calc(var(--mobile-nav-h) + var(--safe-bottom) + 1.75rem)}
  .qa-admin .page-title{font-size:1.2rem}
  .qa-admin .mobile-tabbar{position:fixed;left:1rem;right:1rem;bottom:calc(.75rem + var(--safe-bottom));z-index:40;display:flex;border-radius:1.25rem;padding:.45rem;gap:.25rem;justify-content:space-around;background:#ffffff47;backdrop-filter:blur(20px);border:1px solid rgba(255,255,255,.42);box-shadow:0 16px 40px #0f172a29}
  .qa-admin .mobile-tab{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:1px solid transparent;background:transparent;border-radius:.9rem;padding:.6rem .25rem;min-height:44px;font:inherit;font-size:10px;font-weight:600;color:#64748b;cursor:pointer}
  .qa-admin .mobile-tab.active{color:#0f766e;background:#14b8a633;border-color:#2dd4bf66}
  .qa-admin input,.qa-admin select,.qa-admin textarea{font-size:16px;min-height:44px;padding:9px 10px}
  .qa-admin .btn{min-height:44px;padding:10px 14px}
  .qa-admin .toolbar{gap:8px;padding:10px}
  .qa-admin .toolbar label{flex:1 1 45%;min-width:0;justify-content:space-between}
  .qa-admin .toolbar label select,.qa-admin .toolbar label input{min-width:0;max-width:100%;flex:1}
  .qa-admin .search{flex:1 1 100%;min-width:0;width:100%}
  .qa-admin .row{flex-wrap:wrap}
  .qa-admin .tablewrap{max-height:none;overflow:visible;border:0;background:transparent}
  /* 表格转卡片：隐藏表头，每个 tr 成一张玻璃卡，td 用 data-label 显示字段名 */
  .qa-admin table,.qa-admin tbody,.qa-admin tr,.qa-admin td{display:block;width:100%;min-width:0}
  .qa-admin thead{display:none}
  .qa-admin tr{background:#ffffff47;border:1px solid rgba(255,255,255,.42);border-radius:12px;margin-bottom:10px;padding:10px 12px;box-shadow:0 4px 14px #94a3b81a}
  .qa-admin td{border:0;padding:5px 0;display:flex;gap:8px;align-items:flex-start;text-align:left}
  .qa-admin td::before{content:attr(data-label);flex:0 0 44px;color:#64748b;font-size:12px;font-weight:600}
  .qa-admin td.empty{display:block;text-align:center;padding:20px 0}
  .qa-admin td.empty::before{content:none}
  .qa-admin .modal{padding:16px;max-height:90vh;width:96vw}
  .qa-admin .modal .row>label,.qa-admin .modal .row>input,.qa-admin .modal .row>select{flex:1 1 100%}
  .qa-admin .ops{gap:8px}
  .qa-admin .ops .btn{flex:1 1 auto;min-height:44px;padding:10px 12px;font-size:13px}
  .qa-admin .move-grid{grid-template-columns:minmax(0,1fr)}
  .qa-admin .toast{font-size:14px;max-width:92vw}
}
@media(max-width:600px){
  .qa-admin .stats{grid-template-columns:minmax(0,1fr)}
  .qa-admin .stat-card .value{font-size:1.35rem}
  .qa-admin .panel{padding:14px}
  .qa-admin .toolbar label{flex:1 1 100%}
  .qa-admin .page-title{font-size:1.1rem}
  .qa-admin .page-sub{font-size:11px}
  .qa-admin .quote{font-size:11px;padding:7px 9px}
  .qa-admin table,.qa-admin tbody,.qa-admin tr,.qa-admin td{display:block;width:100%;min-width:0}
  .qa-admin td::before{flex:0 0 52px}
  .qa-admin .mobile-tabbar{left:.5rem;right:.5rem}
  .qa-admin .mobile-tab{font-size:9px}
}
/* 横屏矮屏：TabBar 不遮挡内容 */
@media(max-height:520px) and (max-width:820px){
  .qa-admin .mobile-tabbar{padding:.25rem;bottom:.35rem}
  .qa-admin .mobile-tab{padding:.35rem .2rem;min-height:38px}
  .qa-admin .main{padding-left:16px;padding-right:16px}
}
.qa-login-root{display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px;box-sizing:border-box;color:#0f172a;font:14px/1.55 "Manrope","PingFang SC","Microsoft YaHei",sans-serif;background:radial-gradient(900px 520px at 8% -6%,rgba(45,212,191,.28),transparent 55%),radial-gradient(760px 460px at 98% 2%,rgba(56,189,248,.18),transparent 52%),linear-gradient(155deg,#e0f2fe,#ecfeff 42%,#e0f7f4)}
.qa-login-root .login-center{width:min(400px,100%);margin:auto}
.qa-login-root .login-card{box-sizing:border-box;width:100%;background:#ffffff5c;border:1px solid rgba(255,255,255,.45);border-radius:1.25rem;padding:24px;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);box-shadow:0 18px 40px #0f172a2e}
.qa-login-root .login-card h2{margin:0 0 6px;font-size:1.25rem;font-weight:800;color:#1e293b}
.qa-login-root .login-card p{margin:0 0 18px;font-size:12px;color:#64748b}
.qa-login-root .login-card input{display:block;width:100%;box-sizing:border-box;margin-bottom:12px;min-height:44px;padding:9px 10px;border:1px solid rgba(255,255,255,.45);border-radius:10px;background:#fff3;font-size:16px;color:#0f172a;outline:none}
.qa-login-root .login-card input:focus{box-shadow:0 0 0 2px #14b8a647}
.qa-login-root .login-card .btn{display:block;width:100%;min-height:44px;border:0;border-radius:10px;background:linear-gradient(135deg,#0f766e,#0d9488);color:#fff;font-size:14px;font-weight:600;cursor:pointer;box-shadow:0 8px 20px #0f766e47}
.qa-login-root .login-card .btn:disabled{opacity:.5;cursor:not-allowed}
.qa-login-root .toast{position:fixed;left:50%;top:max(16px,env(safe-area-inset-top,0px));transform:translate(-50%) translateY(-8px);z-index:90;background:#0b1220c7;color:#fff;padding:10px 16px;border-radius:12px;font-size:13px;font-weight:600;opacity:0;pointer-events:none;transition:opacity .22s,transform .22s;max-width:min(90vw,360px);text-align:center}
.qa-login-root .toast.show{opacity:1;transform:translate(-50%) translateY(0)}
.qa-login-root .toast.err{background:#7f1d1dc7}

/* ============ v1.6.10 桌面端 UI 重写（仅 ≥821px，手机端零影响） ============
 * 设计原则（对齐星甲 3.4.x 控制台）：
 *  1) 全部规则包在 @media(min-width:821px) 内——手机/平板竖屏的现有样式一字不动。
 *  2) 滚动铁律不碰：桌面外壳 height:100%+overflow:hidden 保持，main 仍 flex:1+min-height:0+overflow:auto 内部滚动。
 *  3) 作用域只在 .qa-admin 内，绝不影响宿主 html/body/#app。 */
@media(min-width:821px){
  /* 细滚动条（此前 scrollbar-width:none 全隐藏，用户看不出可滚） */
  .qa-admin *{scrollbar-width:thin;scrollbar-color:rgba(100,116,139,.32) transparent}
  .qa-admin ::-webkit-scrollbar{display:block;width:8px;height:8px}
  .qa-admin ::-webkit-scrollbar-thumb{background:rgba(100,116,139,.28);border-radius:99px}
  .qa-admin ::-webkit-scrollbar-track{background:transparent}
  /* 字号与整体留白：13px → 14px，主区更宽松 */
  .qa-admin{font-size:14px}
  .qa-admin .main{padding:24px 28px 32px}
  .qa-admin .page-title{font-size:1.5rem;letter-spacing:-.01em}
  .qa-admin .page-sub{font-size:12.5px;margin-bottom:18px}
  /* 侧栏：220 → 236px，更透亮的玻璃质感，滚动条独立 */
  .qa-admin{--sidebar-w:236px}
  .qa-admin .sidebar{padding:20px 14px;background:rgba(255,255,255,.42);border-right-color:rgba(255,255,255,.58);scrollbar-width:thin}
  .qa-admin .brand{padding:6px 10px 20px;font-size:1.45rem}
  .qa-admin .brand small{margin-top:7px;letter-spacing:.12em;color:rgba(71,85,105,.68)}
  .qa-admin .nav-label{margin:12px 10px 4px;padding:0 4px 6px;color:rgba(71,85,105,.66);font-weight:800;letter-spacing:.12em;border-bottom:1px solid rgba(148,163,184,.26)}
  /* 导航项：图标独立成块（DOM 里 icon 是第一个 span），更接近星甲 */
  .qa-admin .nav-item{padding:10px 12px;margin-bottom:2px;border-radius:11px;font-size:13.5px;color:rgba(51,65,85,.92)}
  .qa-admin .nav-item>span:first-child{flex:0 0 20px;width:20px;text-align:center;font-size:15px;line-height:1;opacity:.86}
  .qa-admin .nav-item:hover{background:rgba(255,255,255,.62)}
  .qa-admin .nav-item.active{background:rgba(20,184,166,.2);border-color:rgba(45,212,191,.5);color:#0f766e;box-shadow:0 4px 14px rgba(20,184,166,.16)}
  /* 统计卡：固定 4 列 → 自适应 auto-fit，圆角/阴影精致化 */
  .qa-admin .stats{grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px}
  .qa-admin .stat-card,.qa-admin .panel{border-radius:15px;border-color:rgba(255,255,255,.62);box-shadow:0 10px 26px rgba(148,163,184,.18)}
  .qa-admin .stat-card{padding:16px 18px;background:rgba(255,255,255,.56)}
  .qa-admin .stat-card:hover{background:rgba(255,255,255,.68);transform:translateY(-2px);box-shadow:0 14px 30px rgba(148,163,184,.24)}
  .qa-admin .stat-card .label{font-size:12.5px}
  .qa-admin .stat-card .value{font-size:1.6rem}
  .qa-admin .stat-card .hint{font-size:11.5px}
  /* 面板标题、按钮、输入：字号与间距对齐新语言 */
  .qa-admin .panel h3{font-size:14px;font-weight:800}
  .qa-admin .btn{font-size:13.5px;padding:10px 15px}
  .qa-admin input,.qa-admin select,.qa-admin textarea{font-size:13.5px}
  .qa-admin .toolbar{padding:14px 16px;margin-bottom:16px}
  .qa-admin .tablewrap{max-height:calc(100vh - 320px)}

/* ============================================================
   v1.7.3 主题系统：4 套一键切换（温暖纸张 / 深海夜航 / 晨雾青竹 / 极简石墨）
   ------------------------------------------------------------
   作用域严格限定 .qa-admin[data-theme]，不碰宿主 html/body/:root。
   OKLCH 感知均匀色彩 + hex 双声明兜底（老 webview 不认 oklch 时退 hex）。
   只覆盖 token 与定点规则，不动 JS 与 HTML 结构，不动响应式断点。
   ============================================================ */

/* ---------- A 温暖纸张（默认）：暖白纸 · 墨色 · 森林青绿 ---------- */
.qa-admin[data-theme="warm-paper"]{
  --forest-50:oklch(97% 0.018 155);--forest-100:oklch(93% 0.035 155);--forest-200:oklch(86% 0.065 155);
  --forest-300:oklch(76% 0.090 155);--forest-400:oklch(66% 0.105 155);--forest-500:oklch(56% 0.105 155);
  --forest-600:oklch(48% 0.095 155);--forest-700:oklch(40% 0.080 155);--forest-800:oklch(33% 0.065 155);
  --paper-0:oklch(99% 0.004 75);--paper-50:oklch(97.5% 0.008 75);--paper-100:oklch(95.5% 0.012 75);
  --paper-200:oklch(91% 0.014 75);--paper-300:oklch(84% 0.016 75);--paper-600:oklch(45% 0.013 75);
  --paper-800:oklch(27% 0.010 75);--paper-900:oklch(20% 0.008 75);
  --qa-bg:#faf8f3;--qa-bg:var(--paper-50);
  --qa-surface:#fff;--qa-surface:var(--paper-0);
  --qa-surface-muted:#f5f1e8;--qa-surface-muted:var(--paper-100);
  --qa-text:#292524;--qa-text:var(--paper-900);
  --qa-text-muted:#78716c;--qa-text-muted:var(--paper-600);
  --qa-border:#e7e5e4;--qa-border:var(--paper-200);
  --qa-accent:#0f766e;--qa-accent:var(--forest-600);
  --qa-accent-soft:#f0fdfa;--qa-accent-soft:var(--forest-50);
  --qa-danger:#b91c1c;--qa-warn:#b45309;--qa-success:#047857;
  --qa-font-display:'Songti SC','Noto Serif CJK SC',Georgia,serif;
}
/* ---------- B 深海夜航：深蓝灰 · 冷白 · 薄荷青 ---------- */
.qa-admin[data-theme="deep-sea"]{
  --qa-bg:#0f172a;--qa-surface:#1e293b;--qa-surface-muted:#172033;
  --qa-text:#f8fafc;--qa-text-muted:#94a3b8;--qa-border:#334155;
  --qa-accent:#2dd4bf;--qa-accent-soft:#134e4a;
  --qa-danger:#f87171;--qa-warn:#fbbf24;--qa-success:#34d399;
  --qa-font-display:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
}
/* ---------- C 晨雾青竹：雾白 · 深墨绿 · 竹青 ---------- */
.qa-admin[data-theme="bamboo"]{
  --qa-bg:#f5f9f6;--qa-surface:#fff;--qa-surface-muted:#edf5ef;
  --qa-text:#1c2b24;--qa-text-muted:#5a6f63;--qa-border:#dce9e0;
  --qa-accent:#047857;--qa-accent-soft:#ecfdf5;
  --qa-danger:#dc2626;--qa-warn:#b45309;--qa-success:#047857;
  --qa-font-display:'Songti SC','Noto Serif CJK SC',Georgia,serif;
}
/* ---------- D 极简石墨：冷白 · 石墨 · 靛蓝 ---------- */
.qa-admin[data-theme="graphite"]{
  --qa-bg:#fafafa;--qa-surface:#fff;--qa-surface-muted:#f4f4f5;
  --qa-text:#18181b;--qa-text-muted:#71717a;--qa-border:#e4e4e7;
  --qa-accent:#4f46e5;--qa-accent-soft:#eef2ff;
  --qa-danger:#dc2626;--qa-warn:#b45309;--qa-success:#047857;
  --qa-font-display:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
}

/* ---------- 主题应用：把 token 映射到真实组件（不碰响应式断点） ---------- */
.qa-admin[data-theme]{background:var(--qa-bg);color:var(--qa-text)}
.qa-admin[data-theme] .stat-card,.qa-admin[data-theme] .panel{
  background:var(--qa-surface);border-color:var(--qa-border);color:var(--qa-text)}
.qa-admin[data-theme] .stat-card .value,.qa-admin[data-theme] .page-title,
.qa-admin[data-theme] .panel h3{color:var(--qa-accent)}
.qa-admin[data-theme] .page-title,.qa-admin[data-theme] .panel h3{font-family:var(--qa-font-display)}
.qa-admin[data-theme] .stat-card .label,.qa-admin[data-theme] .page-sub,
.qa-admin[data-theme] .quote,.qa-admin[data-theme] .modal label{color:var(--qa-text-muted)}
.qa-admin[data-theme] .btn-solid{background:var(--qa-accent);color:#fff}
.qa-admin[data-theme] .btn-ghost{color:var(--qa-accent)}
.qa-admin[data-theme] .chip{background:var(--qa-accent-soft);color:var(--qa-accent)}
.qa-admin[data-theme] .modal{background:var(--qa-surface);color:var(--qa-text);border-color:var(--qa-border)}
.qa-admin[data-theme] input,.qa-admin[data-theme] select,.qa-admin[data-theme] textarea{
  background:var(--qa-surface);color:var(--qa-text);border-color:var(--qa-border)}
.qa-admin[data-theme] .toolbar label{background:var(--qa-surface-muted);color:var(--qa-text)}
.qa-admin[data-theme] tr:hover td{background:var(--qa-surface-muted)}
/* v1.7.7：补全之前遗漏的硬编码色映射（深色主题下这些原本是深色字，会看不清） */
.qa-admin[data-theme] .modal h3{color:var(--qa-text)}
.qa-admin[data-theme] .stat-card .hint{color:var(--qa-text-muted)}
.qa-admin[data-theme] .notes{color:var(--qa-text)}
.qa-admin[data-theme] .notes h4,.qa-admin[data-theme] .notes strong{color:var(--qa-text)}
.qa-admin[data-theme] .notes .note-sub{color:var(--qa-text-muted)}
.qa-admin[data-theme] .notes code{color:var(--qa-accent);background:var(--qa-surface-muted)}
.qa-admin[data-theme] .note-meta{color:var(--qa-text-muted)}
.qa-admin[data-theme] .brand small,.qa-admin[data-theme] .nav-label{color:var(--qa-text-muted)}
.qa-admin[data-theme] .btn-secondary{background:var(--qa-surface);border-color:var(--qa-border);color:var(--qa-text)}
.qa-admin[data-theme] .btn-danger{color:var(--qa-danger)}
.qa-admin[data-theme] .move-note b{color:var(--qa-accent)}
/* 主题切换器 */
.qa-admin .theme-picker{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-top:12px}
.qa-admin .theme-opt{display:flex;align-items:center;gap:9px;padding:11px 12px;border-radius:10px;border:1px solid var(--qa-border);background:var(--qa-surface);color:var(--qa-text);cursor:pointer;font:inherit;font-size:13px;font-weight:600;text-align:left;transition:border-color .2s,background .2s;min-width:0}
.qa-admin .theme-opt>span:last-child{min-width:0;flex:1;display:flex;flex-direction:column;gap:0}
.qa-admin .theme-opt:hover{border-color:var(--qa-accent)}
.qa-admin .theme-opt.on{border-color:var(--qa-accent);background:var(--qa-accent-soft);box-shadow:0 0 0 1px var(--qa-accent) inset}
.qa-admin .theme-dot{width:18px;height:18px;border-radius:6px;flex:0 0 18px;border:1px solid rgba(0,0,0,.1)}
.qa-admin .theme-dot.warm-paper{background:linear-gradient(135deg,#faf8f3 50%,#0f766e 50%)}
.qa-admin .theme-dot.deep-sea{background:linear-gradient(135deg,#0f172a 50%,#2dd4bf 50%)}
.qa-admin .theme-dot.bamboo{background:linear-gradient(135deg,#f5f9f6 50%,#047857 50%)}
.qa-admin .theme-dot.graphite{background:linear-gradient(135deg,#fafafa 50%,#4f46e5 50%)}
.qa-admin .theme-sub{font-size:11px;color:var(--qa-text-muted);font-weight:400;margin-top:2px}
@media(max-width:820px){.qa-admin .theme-picker{grid-template-columns:minmax(0,1fr)}}
@media(max-width:400px){.qa-admin .theme-picker{grid-template-columns:minmax(0,1fr)}}

/* ============ v1.7.7：手机端主题完整适配 ============
   手机段(177-229行)有硬编码白玻璃(#ffffff47)/固定灰字(#64748b)，
   深色主题下会变成"白玻璃 TabBar + 深色字",对比度崩坏。
   此块放在 CSS 末尾靠层叠覆盖，只改颜色 token 映射，不动任何布局/滚动规则。 */
@media(max-width:820px){
  .qa-admin[data-theme] .mobile-tabbar{background:var(--qa-surface);border-color:var(--qa-border);box-shadow:0 8px 24px #0f172a24;backdrop-filter:none}
  .qa-admin[data-theme] .mobile-tab{color:var(--qa-text-muted)}
  .qa-admin[data-theme] .mobile-tab.active{color:var(--qa-accent);background:var(--qa-accent-soft);border-color:var(--qa-border)}
  .qa-admin[data-theme] tr{background:var(--qa-surface);border-color:var(--qa-border);box-shadow:0 2px 10px #0f172a0d}
  .qa-admin[data-theme] td::before{color:var(--qa-text-muted)}
  .qa-admin[data-theme] .toolbar{background:var(--qa-surface);border-color:var(--qa-border)}
  .qa-admin[data-theme] .toolbar label{background:var(--qa-surface-muted);border-color:var(--qa-border)}
}
`;

function 注入样式() {
  // v1.7.5：手机 QQ webview 长期存活，关闭控制台再打开时 document.head 里可能还残留
  // 旧版本注入的 <style id="qa-admin-style">，旧逻辑直接 return 导致新版 CSS 永不生效
  // （现象：版本号显示 v1.7.4 但样式还是旧版）。改为：始终用最新版 CSS 同步覆盖。
  let s = document.getElementById('qa-admin-style');
  if (!s) {
    s = document.createElement('style');
    s.id = 'qa-admin-style';
    document.head.appendChild(s);
  }
  if (s.textContent !== CSS) s.textContent = CSS;
}

const 页签项 = [
  ['overview', '📊', '概览'], ['qa', '📚', '问答管理'],
  ['update', '🔄', '在线更新'], ['security', '🔐', '安全'],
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
  // v1.7.3：主题一键切换（4 套），持久化到 localStorage，默认「温暖纸张」
  const [主题, set主题] = useState(() => { try { return localStorage.getItem('qa-theme') || 'warm-paper'; } catch { return 'warm-paper'; } });
  useEffect(() => { try { localStorage.setItem('qa-theme', 主题); } catch {} }, [主题]);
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
    // v1.7.1：改了位置必须在 执行() 外层算——它在回调内用 const 声明时，
    // 执行(..., 改了位置 ? ...) 的第二个参数在回调外引用会抛 ReferenceError（新增问答保存失败）。
    const 改了位置 = !!编辑._old && (
      编辑.scope !== 编辑._oldScope || 编辑.type !== 编辑._oldType || 编辑.question !== 编辑._old
    );
    await 执行(async () => {
      // 编辑时若改了 范围 / 类型 / 问题（即条目的「位置」），先移动（删旧再写新），避免变成复制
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
  const 页面标题 = (页签项.find(x => x[0] === 页签) || [])[2] || '概览';

  if (!已登录) {
    // 登录页独立布局：不要复用 .qa-admin（它是 display:flex + height:100% + overflow:hidden，
    // 会把卡片挤到角落）。用 flex 居中容器，卡片自身定宽。
    return h('div', { className: 'qa-login-root' },
      h('div', { className: 'login-center' },
        h('div', { className: 'login-card' },
          h('h2', null, '💬 问答系统 · 控制台'),
          h('p', null, `初始密码 ${默认密码 ? '12345678' : '已修改'}，登录后请尽快更新。`),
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
      ...页签项.map(([k, icon, 名]) => h('button', {
        key: k, className: `nav-item${页签 === k ? ' active' : ''}`, onClick: () => set页签(k),
      }, h('span', null, icon), 名)),
      h('div', { style: { marginTop: 'auto', padding: '10px', fontSize: '11px', color: '#94a3b8' } }, `v${(总览 && 总览.当前版本) || '—'} · GF-plugin-wenda`)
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
      ),
      // v1.7.3：外观主题一键切换（4 套，点选即生效并记住）
      h('div', { className: 'panel', style: { marginTop: 14 } },
        h('h3', null, '外观主题'),
        h('div', { className: 'quote' }, '点选即切换，设置自动保存在本机。'),
        h('div', { className: 'theme-picker' }, [
          ['warm-paper', '温暖纸张', '暖白纸 · 森林青绿'],
          ['deep-sea', '深海夜航', '深蓝灰 · 薄荷青'],
          ['bamboo', '晨雾青竹', '雾白 · 竹青'],
          ['graphite', '极简石墨', '冷白 · 靛蓝'],
        ].map(([k, 名, 描述]) => h('button', {
          key: k,
          className: `theme-opt${主题 === k ? ' on' : ''}`,
          onClick: () => set主题(k),
          'aria-pressed': 主题 === k ? 'true' : 'false',
        },
          h('span', { className: `theme-dot ${k}` }),
          h('span', null, h('span', null, 名), h('span', { className: 'theme-sub' }, 描述))
        )))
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
            h('div', { className: 'note-meta' },
              h('a', { href: 检查结果.页面, target: '_blank', rel: 'noreferrer' }, '查看 Release 页面 ↗'),
              检查结果.资产大小 ? h('span', { className: 'chip' }, `包 ${检查结果.资产大小}`) : null),
            h('div', { style: { marginTop: 8, maxHeight: 190, overflow: 'auto' } }, 渲染公告(检查结果.说明))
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
            ? h('div', { style: { maxHeight: 170, overflow: 'auto' } }, 渲染更新记录(更新态.最后结果))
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
          h('input', { className: 'grow', type: 显示令牌 ? 'text' : 'password', value: 令牌输入, placeholder: 令牌信息.掩码 || '粘贴 GitHub Token（留空保存可清除）', onChange: e => set令牌输入(e.target.value), style: { flex: '1 1 100%', minWidth: 0 } }),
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

  return h('div', { className: 'qa-admin', 'data-theme': 主题 },
    侧栏(),
    h('main', { className: 'main' },
      h('h1', { className: 'page-title' }, 页面标题),
      h('p', { className: 'page-sub' }, 'GF-plugin-wenda · 问答管理 / 在线更新 / 官方签名验证'),
      页签 === 'overview' ? 概览页() : null,
      页签 === 'qa' ? 问答页() : null,
      页签 === 'update' ? 更新页() : null,
      页签 === 'security' ? 安全页() : null
    ),
    h('nav', { className: 'mobile-tabbar' }, 页签项.map(([k, icon, 名]) =>
      h('button', { key: k, className: `mobile-tab${页签 === k ? ' active' : ''}`, onClick: () => set页签(k) },
        h('span', null, icon), h('span', null, 名)))),
    编辑 ? h('div', { className: 'mask', onClick: () => set编辑(null) },
      h('div', { className: 'modal', onClick: e => e.stopPropagation() },
        h('h3', null, 编辑._old ? '编辑问答' : '新增问答'),
        // v1.7.1：范围改为下拉（用户要求，避免手填群号出错）；选项来自 问答.范围（后端恒返回完整列表）
        h('label', null, '范围'), h('select', { value: 编辑.scope || '', style: { width: '100%' }, onChange: e => set编辑({ ...编辑, scope: e.target.value }) },
          (Array.from(new Set([编辑.scope, ...((问答 && 问答.范围) || []), '全局', '私聊'])).filter(Boolean)).map(x => h('option', { key: x, value: x }, x))),
        h('label', null, '类型'), h('select', { value: 编辑.type, onChange: e => set编辑({ ...编辑, type: e.target.value }) }, 类型选项.map(x => h('option', { key: x, value: x }, x))),
        h('label', null, '问题'), h('input', { value: 编辑.question, style: { width: '100%' }, onChange: e => set编辑({ ...编辑, question: e.target.value }) }),
        h('label', null, '答案（支持 [img:文件名]）'), h('textarea', { value: 编辑.answer, onChange: e => set编辑({ ...编辑, answer: e.target.value }) }),
        h('div', { className: 'row' },
          h('label', { style: { flex: 1 } }, '延迟（秒 / 毫秒）'), h('input', { value: 编辑.delay || '', placeholder: '留空=无延迟', onChange: e => set编辑({ ...编辑, delay: e.target.value }) }),
          h('label', { style: { flex: 1 } }, '艾特模式'), h('select', { value: String(编辑.at ?? ''), onChange: e => set编辑({ ...编辑, at: e.target.value }) },
            h('option', { value: '' }, '默认'), h('option', { value: '1' }, '艾特'), h('option', { value: '0' }, '纯文本'))
        ),
        h('label', { className: 'row' }, h('input', { type: 'checkbox', checked: 覆盖, onChange: e => set覆盖(e.target.checked) }), '覆盖已有问题'),
        h('div', { className: 'row', style: { justifyContent: 'flex-end' } },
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
        h('div', { className: 'row', style: { justifyContent: 'flex-end' } },
          h('button', { className: 'btn btn-secondary', onClick: () => set移动(null) }, '取消'),
          h('button', { className: 'btn btn-solid', disabled: 忙 || !移动.toScope.trim(), onClick: 执行移动 }, '确认移动'))
      )
    ) : null,
    Toast
  );
}
