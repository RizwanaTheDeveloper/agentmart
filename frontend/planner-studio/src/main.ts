// iSmart Realty Planner Studio: the 2D house-plan editor that runs inside the buyer app's WebView (or an iframe on web).
// It talks to the app only through messages: it says `ready`, receives `load` with a document, and sends `change` after every edit.
import { emptyDoc, normalizeDoc, type PlanDoc } from '../../buyer/src/planner/model.ts';
import { attachInput, type App } from './input.ts';
import { History } from './ops.ts';
import { render } from './render.ts';
import { createStudio, fitView, type Tool } from './state.ts';
import { buildUI, type UI } from './ui.ts';
import type { ReportInfo } from './three/report.ts';
import type { CardInfo } from './three/share.ts';

type Msg = { channel?: string; type?: string; doc?: unknown; mode?: string; vastu?: boolean; code?: string; info?: CardInfo; report?: ReportInfo };
type Viewer = ReturnType<NonNullable<Window['Studio3D']>['createViewer']>;
declare global { interface Window { ReactNativeWebView?: { postMessage(s: string): void }; studioReceive?: (m: Msg) => void; STUDIO_CHANNEL?: string; /* The app's translation of a text (buyer/src/planner/studio/document.ts). */ STUDIO_TR?: (s: string) => string } }

const channel = window.STUDIO_CHANNEL || 'planner-studio';
const send = (type: string, data: Record<string, unknown> = {}) => {
  const msg = { channel, type, ...data };
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  else if (window.parent !== window) window.parent.postMessage(msg, '*');
};

// The page itself never zooms or scrolls: a pinch belongs to the plan (2D) or the model (3D). iOS ignores the viewport's
// user-scalable=no, so its page-zoom gestures, and two-finger touch moves outside the drawing, are stopped here.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', e => { const now = Date.now(); if (now - lastTouchEnd < 300 && (e.target as HTMLElement | null)?.closest?.('canvas')) e.preventDefault(); lastTouchEnd = now; }, { passive: false }); // no double-tap page zoom on the drawing

const st = createStudio();
const root = document.getElementById('studio') || document.body.appendChild(document.createElement('div'));
root.id = 'studio';
const canvas = document.createElement('canvas');
canvas.setAttribute('aria-label', 'House plan drawing');
const ctx = canvas.getContext('2d')!;
let dpr = 1, frame = 0, ui: UI;

const redraw = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; render(ctx, st, dpr); }); };
const notify = () => { st.doc.updatedAt = new Date().toISOString(); send('change', { doc: st.doc }); };
const app: App = {
  st, canvas, redraw,
  changed() { ui.refresh(); ui.afterEdit(); redraw(); notify(); },
  selectionChanged() { ui.refresh(); redraw(); },
  edit(fn) { const before = JSON.stringify(st.doc); fn(); if (JSON.stringify(st.doc) !== before) { st.history.record(before); app.changed(); } },
  setTool(t: Tool) { if (st.tool !== t) { st.draft = t === 'dim' ? { kind: 'dim', a: null, hover: null } : null; st.snapAt = null; if (t !== 'select') st.sel = new Set(); } st.tool = t; ui.refresh(); redraw(); },
  toast: m => ui.toast(m), askText: (t, v) => ui.askText(t, v),
  undo() { const s = st.history.undo(JSON.stringify(st.doc)); if (s) restore(s); },
  redo() { const s = st.history.redo(JSON.stringify(st.doc)); if (s) restore(s); },
  setMode(m) {
    if (st.mode === m) return;
    st.mode = m; st.draft = null; st.snapAt = null; st.sel = new Set();
    ui.refresh(); if (m === '3d') open3d(); else redraw();
  },
  update3d() { if (viewer && st.mode === '3d') viewer.update(st.doc, { ...st.view3d, vastu: st.vastu }); },
  camera3d(view) { viewer?.resetCamera(view); },
};
// ---- 3D: three.js and the models are a separate bundle the app hands over the first time 3D is opened ----
let viewer: Viewer | null = null, asked = false;
function open3d() {
  if (window.Studio3D) { mount3d(); return; }
  st.loading3d = true; ui.refreshTools();
  if (!asked) { asked = true; send('need3d'); }
}
function mount3d() {
  st.loading3d = false;
  try { if (!viewer) viewer = window.Studio3D!.createViewer(ui.view3d, (floor, room) => { st.vastu.pick = room ? { floor, room } : null; app.update3d(); ui.refresh(); }); viewer.update(st.doc, { ...st.view3d, vastu: st.vastu }); viewer.resize(); }
  catch { ui.toast('3D is not available on this device.'); st.mode = '2d'; }
  ui.refresh();
}
window.addEventListener('studio3d-ready', () => { if (st.mode === '3d') mount3d(); });
// On web the app sends the 3D code as a message; inline scripts are allowed by the page's policy.
function run3d(code: string) { if (window.Studio3D) return; const s = document.createElement('script'); s.textContent = code; document.head.appendChild(s); }
// The share picture (logo, 3D view, 2D plans) is drawn by the 3D bundle, fetched first if needed. The answer is `card`
// with a JPEG data URL, or `cardError`.
function studio3d(): Promise<NonNullable<Window['Studio3D']>> {
  if (window.Studio3D) return Promise.resolve(window.Studio3D);
  return new Promise(resolve => {
    window.addEventListener('studio3d-ready', () => resolve(window.Studio3D!), { once: true });
    if (!asked) { asked = true; send('need3d'); }
  });
}
async function makeCard(raw: unknown, info: CardInfo | undefined) {
  const doc = normalizeDoc(raw);
  if (!doc || !info) { send('cardError', { message: 'This plan could not be read.' }); return; }
  try { send('card', { image: await (await studio3d()).shareCard(doc, info) }); }
  catch (e) { send('cardError', { message: e instanceof Error ? e.message : 'The picture could not be made.' }); }
}
// The Vastu report, made the same way. The answer is `report` with a PDF data URL, or `reportError`.
async function makeReport(raw: unknown, info: ReportInfo | undefined) {
  const doc = normalizeDoc(raw);
  if (!doc || !info) { send('reportError', { message: 'This plan could not be read.' }); return; }
  try { send('report', { pdf: await (await studio3d()).vastuReport(doc, info) }); }
  catch (e) { send('reportError', { message: e instanceof Error ? e.message : 'The report could not be made.' }); }
}
function restore(json: string) { st.doc = JSON.parse(json) as PlanDoc; st.fi = Math.min(st.fi, st.doc.floors.length - 1); st.draft = null; app.changed(); app.update3d(); }
ui = buildUI(root, app, canvas);
attachInput(app);

function resize() {
  const r = canvas.parentElement!.getBoundingClientRect(), first = st.width === 300 && st.height === 300;
  dpr = Math.min(3, window.devicePixelRatio || 1);
  st.width = Math.max(50, r.width); st.height = Math.max(50, r.height);
  canvas.width = Math.round(st.width * dpr); canvas.height = Math.round(st.height * dpr);
  canvas.style.width = `${st.width}px`; canvas.style.height = `${st.height}px`;
  if (first) fitView(st);
  render(ctx, st, dpr);
}
new ResizeObserver(resize).observe(canvas.parentElement!);

function load(raw: unknown) {
  const doc = normalizeDoc(raw); if (!doc) { ui.toast('This plan could not be opened.'); return; }
  st.doc = doc; st.fi = 0; st.sel = new Set(); st.draft = null; st.history = new History();
  fitView(st); ui.refresh(); redraw();
  if (viewer) viewer.update(st.doc, { ...st.view3d, vastu: st.vastu });
}
function receive(m: Msg) {
  if (!m || m.channel !== channel) return;
  if (m.type === 'load') { if (m.vastu) st.vastu.on = true; load(m.doc); if (m.mode === '3d') app.setMode('3d'); }
  else if (m.type === 'code3d' && typeof m.code === 'string') run3d(m.code);
  else if (m.type === 'card') void makeCard(m.doc, m.info);
  else if (m.type === 'report') void makeReport(m.doc, m.report);
}
window.studioReceive = receive;
// Only the page that holds this frame may load a plan into it.
window.addEventListener('message', e => { if (e.source !== window.parent) return; const d = typeof e.data === 'string' ? (() => { try { return JSON.parse(e.data); } catch { return null; } })() : e.data; receive(d); });

st.doc = emptyDoc();
ui.refresh();
resize();
send('ready');
