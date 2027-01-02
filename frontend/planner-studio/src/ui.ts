// The Planner Studio's toolbar, floor tabs, properties panel, furniture palette, toast and text dialog.
import { CATALOG, CATALOG_BY_ID, CATALOG_GROUPS } from '../../buyer/src/planner/catalog.ts';
import { bounds, dist, floorAreas, formatArea, formatLength, isRect, polygonArea, roomClear, type DocDim, type DocItem, type DocLabel, type DocOpening, type DocRoom, type DocWall } from '../../buyer/src/planner/model.ts';
import { outsideStairs } from '../../buyer/src/planner/outside-stairs.ts';
import type { RoomKind } from '../../buyer/src/planner/engine.ts';
import { validateDoc, type Finding } from '../../buyer/src/planner/validate.ts';
import { copy, entity, floorAbove, paste, remove, rotateItems, setRoomSize } from './ops.ts';
import { itemPreview } from './render.ts';
import { fitView, floor, zoomAt, type Studio, type Tool } from './state.ts';
import { h, type Child } from './dom.ts';
import type { App } from './input.ts';
import { movedNote, roomVastu, vastuPanel } from './vastu-panel.ts';
import { reviewVastu, type VastuFinding, type VastuReview } from '../../buyer/src/planner/vastu.ts';

// Line icons, 24×24, drawn with the current text colour.
const ICON: Record<string, string> = {
  select: '<path d="M5 3l14 8-6 2-2 6z"/>',
  room: '<rect x="4" y="5" width="16" height="14" rx="1"/><path d="M4 12h7v7"/>',
  wall: '<path d="M3 18L10 6h11" stroke-width="3.2"/>',
  door: '<path d="M4 20h16M7 20V5h7v15"/><path d="M14 5a12 12 0 0 1 0 15" stroke-dasharray="2 2"/>',
  window: '<rect x="3" y="9" width="18" height="6"/><path d="M3 12h18"/>',
  item: '<rect x="3" y="10" width="18" height="8" rx="2"/><path d="M6 10V7h12v3M5 18v2M19 18v2"/>',
  label: '<path d="M5 6h14M12 6v13M9 19h6"/>',
  dim: '<path d="M3 12h18M3 8v8M21 8v8M7 10l-4 2 4 2M17 10l4 2-4 2"/>',
  undo: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12h-2" transform="translate(0 -6)"/>',
  redo: '<path d="M15 7l5 5-5 5"/><path d="M20 12H10a6 6 0 0 0 0 12h2" transform="translate(0 -6)"/>',
  minus: '<path d="M5 12h14"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v5h-5"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18"/>',
  vastu: '<circle cx="12" cy="12" r="9"/><path d="M12 6l2.5 6L12 18l-2.5-6z"/>',
  multi: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/><path d="M13 7h3v3M8 13v3h3"/>',
};
export const icon = (name: string) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[name] || ''}</svg>`;

const TOOLS: { t: Tool; name: string; key: string }[] = [
  { t: 'select', name: 'Select', key: 'V' }, { t: 'room', name: 'Room', key: 'B' }, { t: 'wall', name: 'Wall', key: 'W' }, { t: 'door', name: 'Door', key: 'D' },
  { t: 'window', name: 'Window', key: 'N' }, { t: 'item', name: 'Furniture', key: 'F' }, { t: 'label', name: 'Label', key: 'T' }, { t: 'dim', name: 'Measure', key: 'M' },
];
const HINT: Record<Tool, string> = {
  select: 'Tap to select · drag to move · drag the white handles to resize', room: 'Drag to draw a room', wall: 'Tap to start, tap again for each corner · double-tap or Done to finish',
  door: 'Tap on a wall to add a door', window: 'Tap on a wall to add a window', item: 'Pick a piece, then tap where it goes', label: 'Tap where the label goes', dim: 'Tap two points to measure',
};
const KINDS: [RoomKind, string][] = [['living', 'Living / hall'], ['bed', 'Bedroom'], ['kitchen', 'Kitchen'], ['bath', 'Bathroom / toilet'], ['pooja', 'Pooja'], ['stairs', 'Stairs'], ['lift', 'Lift'], ['parking', 'Parking'], ['open', 'Open area / passage'], ['hall', 'Large hall'], ['unit', 'Flat / shop unit'], ['garden', 'Garden / lawn'], ['pool', 'Pool'], ['room', 'Other room']];
const DOOR_STYLES: [string, string][] = [['single', 'Single'], ['double', 'Double'], ['main', 'Main door'], ['exit', 'Emergency exit'], ['sliding', 'Sliding'], ['opening', 'Opening (no door)']];
const WINDOW_STYLES: [string, string][] = [['standard', 'Standard'], ['sliding', 'Sliding'], ['fixed', 'Fixed glass'], ['french', 'French (full height)']];

export type UI = { refresh(): void; afterEdit(): void; refreshTools(): void; toast(m: string): void; askText(title: string, value?: string): Promise<string | null>; confirm(title: string, ok: string): Promise<boolean>; view3d: HTMLElement };

export function buildUI(root: HTMLElement, app: App, canvas: HTMLCanvasElement): UI {
  const st = app.st;
  const toolBtns = new Map<Tool, HTMLButtonElement>();
  const toolbar = h('div', { class: 'tools', role: 'toolbar', 'aria-label': 'Drawing tools' },
    ...TOOLS.map(({ t, name, key }) => { const b = h('button', { class: 'tool', title: `${name} (${key})`, 'aria-label': name, html: `${icon(t)}<span>${name}</span>`, onclick: () => app.setTool(t) }); toolBtns.set(t, b); return b; }));
  const undoBtn = h('button', { class: 'icon', title: 'Undo (Ctrl+Z)', 'aria-label': 'Undo', html: icon('undo'), onclick: () => app.undo() });
  const redoBtn = h('button', { class: 'icon', title: 'Redo (Ctrl+Y)', 'aria-label': 'Redo', html: icon('redo'), onclick: () => app.redo() });
  const multiBtn = h('button', { class: 'icon only-2d', title: 'Select several', 'aria-label': 'Select several', html: icon('multi'), onclick: () => { st.multi = !st.multi; refreshTools(); toast(st.multi ? 'Tap items to add them to the selection' : 'Single selection'); } });
  const panelBtn = h('button', { class: 'icon only-narrow', title: 'Show or hide details', 'aria-label': 'Details panel', html: icon('panel'), onclick: () => root.classList.toggle('panel-closed') });
  const zoom = (k: number) => { zoomAt(st, st.width / 2, st.height / 2, k); app.redraw(); };
  const vastuBtn = h('button', { class: 'icon vastu-btn', title: 'Vastu mode', 'aria-label': 'Vastu mode', html: `${icon('vastu')}<span>Vastu</span>`, onclick: () => { st.vastu.on = !st.vastu.on; st.vastu.pick = null; lastReview = st.vastu.on ? reviewVastu(st.doc, true) : null; if (st.vastu.on) { st.sel = new Set(); root.classList.remove('panel-closed'); } refresh(); app.redraw(); app.update3d(); panel.scrollTop = 0; } });
  const btn2d = h('button', { class: 'seg', onclick: () => app.setMode('2d') }, '2D'), btn3d = h('button', { class: 'seg', onclick: () => app.setMode('3d') }, '3D');
  const modeSeg = h('div', { class: 'modes', role: 'group', 'aria-label': 'View' }, btn2d, btn3d);
  const actions = h('div', { class: 'actions' }, modeSeg, h('span', { class: 'sep' }), undoBtn, redoBtn, h('span', { class: 'sep only-2d' }),
    h('button', { class: 'icon only-2d', title: 'Zoom out', 'aria-label': 'Zoom out', html: icon('minus'), onclick: () => zoom(1 / 1.25) }),
    h('button', { class: 'icon only-2d', title: 'Fit plot', 'aria-label': 'Fit plot to screen', html: icon('fit'), onclick: () => { fitView(st); app.redraw(); } }),
    h('button', { class: 'icon only-2d', title: 'Zoom in', 'aria-label': 'Zoom in', html: icon('plus'), onclick: () => zoom(1.25) }),
    h('span', { class: 'sep only-2d' }), multiBtn, panelBtn);
  let lastReview: VastuReview | null = null;
  const hint = h('div', { class: 'hint' });
  const done = h('button', { class: 'chip primary', onclick: () => { st.draft = null; st.snapAt = null; app.setTool('select'); } }, 'Done');
  const floors = h('div', { class: 'floors', role: 'tablist', 'aria-label': 'Floors' });
  const panel = h('aside', { class: 'panel', 'aria-label': 'Details' });
  const palette = h('div', { class: 'palette', 'aria-label': 'Furniture' });
  const toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
  const view3d = h('div', { class: 'view3d', 'aria-label': '3D view of the plan' }), loading = h('div', { class: 'loading3d', role: 'status' }, h('span', { class: 'spinner' }), 'Building the 3D view…');
  const stage = h('main', { class: 'stage' }, canvas, view3d, loading, h('div', { class: 'hintbar' }, hint, done), palette, toastEl);
  root.append(h('header', { class: 'top' }, toolbar, actions), floors, stage, panel);

  // ---- Furniture palette ----
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  palette.append(...CATALOG_GROUPS.map(group => h('section', {}, h('h4', {}, group), h('div', { class: 'grid' },
    ...CATALOG.filter(c => c.group === group && !c.retired).map(c => {
      const cv = h('canvas', { width: 44 * dpr, height: 44 * dpr }); cv.style.width = cv.style.height = '44px'; itemPreview(cv, c.id, dpr);
      return h('button', { class: 'piece', 'data-cat': c.id, title: c.name, onclick: () => { st.itemCat = c.id; refreshTools(); toast(`Tap on the plan to place: ${c.name}`); } }, cv, h('span', {}, c.name));
    })))));

  // ---- Toast and dialogs ----
  let toastTimer = 0;
  function toast(m: string) { toastEl.textContent = m; toastEl.classList.add('show'); clearTimeout(toastTimer); toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2600); }
  function dialog(title: string, body: HTMLElement | null, ok: string, cancelText = 'Cancel'): Promise<boolean> {
    return new Promise(resolve => {
      const close = (v: boolean) => { back.remove(); resolve(v); };
      const okBtn = h('button', { class: 'btn primary', onclick: () => close(true) }, ok);
      const back = h('div', { class: 'dialog-back', onclick: (e: Event) => { if (e.target === back) close(false); } },
        h('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('h3', {}, title), body, h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: () => close(false) }, cancelText), okBtn)));
      back.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); close(true); } if (e.key === 'Escape') close(false); });
      root.append(back);
      (body?.querySelector('input') as HTMLInputElement | null ?? okBtn).focus();
    });
  }
  async function askText(title: string, value = '') { const input = h('input', { class: 'field', value, maxlength: 80 }); return (await dialog(title, input, 'OK')) ? input.value.trim() || null : null; }
  const confirm = (title: string, ok: string) => dialog(title, null, ok);

  // ---- Fields ----
  const unit = () => st.doc.unit;
  const toUnit = (cm: number) => unit() === 'm' ? cm / 100 : cm / 30.48, fromUnit = (v: number) => unit() === 'm' ? v * 100 : v * 30.48;
  const thickUnit = () => unit() === 'm' ? 'cm' : 'in', toThick = (cm: number) => unit() === 'm' ? cm : cm / 2.54, fromThick = (v: number) => unit() === 'm' ? v : v * 2.54;
  const round = (v: number, d = 2) => String(Math.round(v * 10 ** d) / 10 ** d);
  function num(label: string, value: number, suffix: string, onSet: (v: number) => void, min = 0.1, step = 0.5) {
    const input = h('input', { class: 'field', type: 'number', inputmode: 'decimal', step, min, value: round(value) });
    input.addEventListener('change', () => { const v = Number(input.value); if (Number.isFinite(v) && v >= min) onSet(v); else input.value = round(value); });
    return h('label', { class: 'prop' }, h('span', {}, label), h('div', { class: 'with-suffix' }, input, h('em', {}, suffix)));
  }
  const length = (label: string, cm: number, onSet: (cm: number) => void, min = 1) => num(label, toUnit(cm), unit(), v => onSet(fromUnit(v)), toUnit(min), unit() === 'm' ? 0.05 : 0.5);
  function text(label: string, value: string, onSet: (v: string) => void) {
    const input = h('input', { class: 'field', value, maxlength: 80 });
    input.addEventListener('change', () => { if (input.value.trim()) onSet(input.value.trim()); else input.value = value; });
    return h('label', { class: 'prop' }, h('span', {}, label), input);
  }
  function select(label: string, value: string, options: [string, string][], onSet: (v: string) => void) {
    const sel = h('select', { class: 'field', onchange: (e: Event) => onSet((e.target as HTMLSelectElement).value) }, ...options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
    return h('label', { class: 'prop' }, h('span', {}, label), sel);
  }
  const check = (label: string, value: boolean, onSet: (v: boolean) => void) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: value, onchange: (e: Event) => onSet((e.target as HTMLInputElement).checked) }), h('span', {}, label));
  const readout = (label: string, value: string) => h('div', { class: 'prop readout' }, h('span', {}, label), h('strong', {}, value));
  const btn = (name: string, ic: string, onclick: () => void, cls = '') => h('button', { class: `btn ${cls}`, onclick, html: `${icon(ic)}<span>${name}</span>` });
  const change = (fn: () => void) => app.edit(fn);
  const delSel = () => { const ids = new Set(st.sel); change(() => remove(floor(st), ids)); st.sel = new Set(); app.selectionChanged(); };
  const dupSel = () => { const clip = copy(floor(st), st.sel); let ids: string[] = []; change(() => { ids = paste(floor(st), clip, 50, 50); }); st.sel = new Set(ids); app.selectionChanged(); };
  const actionsRow = (...b: HTMLElement[]) => h('div', { class: 'row wrap' }, ...b);

  // ---- The design check: what is wrong with the design, worst first (validate.ts) ----
  const LEVEL: Record<Finding['level'], string> = { error: 'Must fix', warning: 'Check', suggestion: 'Idea' };
  const findingRow = (x: Finding) => h('button', { class: `finding ${x.level}`, onclick: () => { if (st.mode === '3d') app.setMode('2d'); st.fi = x.floor; st.draft = null; st.sel = new Set([x.item ?? x.room].filter((id): id is string => !!id)); refresh(); app.redraw(); } },
    h('b', {}, LEVEL[x.level]), h('span', {}, x.message), x.advice ? h('em', {}, x.advice) : null);
  let showAll = false;
  function checkPanel(only?: string): Child[] {
    const all = validateDoc(st.doc).filter(x => !only || x.item === only || (!x.item && x.room === only)), n = (l: Finding['level']) => all.filter(x => x.level === l).length;
    if (only) return all.length ? [h('h3', {}, 'Design check'), ...all.slice(0, 4).map(findingRow)] : [];
    const rows = showAll ? all : all.slice(0, 5);
    return [h('h3', {}, 'Design check'),
      all.length ? h('p', { class: 'help' }, `${n('error')} to fix · ${n('warning')} to check · ${n('suggestion')} ideas`) : h('p', { class: 'help' }, 'No problems found in the rooms, doors, windows and furniture.'),
      ...rows.map(findingRow), all.length > rows.length ? actionsRow(btn(`Show all ${all.length}`, 'panel', () => { showAll = true; refreshPanel(); })) : null,
      h('p', { class: 'help' }, 'A design aid only: it does not check local building rules.')];
  }

  // ---- The details panel for the selection, or the floor when nothing is selected ----
  function roomPanel(r: DocRoom) {
    // Width and length are the clear room inside its walls; the outline (wall centre-lines) moves by the same amount.
    const b = bounds(r.pts), clear = roomClear(floor(st), r), c = clear.rect, rect = isRect(r.pts) && c;
    return [h('h3', {}, 'Room'),
      text('Name', r.name, v => change(() => { r.name = v; })),
      select('Type', r.kind, r.kind === 'pooja' ? KINDS : KINDS.filter(([k]) => k !== 'pooja'), v => change(() => { r.kind = v as RoomKind; if (v === 'garden' || v === 'pool') { r.outdoor = true; r.walls = false; } })),
      rect ? h('div', { class: 'row two' }, length('Width (E–W)', c.w, v => change(() => setRoomSize(floor(st), r.id, v + b.w - c.w, b.h)), 30), length('Length (N–S)', c.h, v => change(() => setRoomSize(floor(st), r.id, b.w, v + b.h - c.h)), 30)) : null,
      readout('Area', formatArea(clear.area, unit())),
      check('Walls around it', r.walls !== false && !r.outdoor, v => change(() => { r.walls = v; if (v) r.outdoor = false; })),
      check('Open to the sky (outdoor)', !!r.outdoor, v => change(() => { r.outdoor = v; if (v) r.walls = false; })),
      actionsRow(btn('Duplicate', 'copy', dupSel), btn('Delete', 'trash', delSel, 'danger'))];
  }
  function wallPanel(w: DocWall) {
    return [h('h3', {}, 'Wall'), readout('Length', formatLength(dist(w.a, w.b), unit())),
      num('Thickness', toThick(w.t), thickUnit(), v => change(() => { w.t = fromThick(v); }), unit() === 'm' ? 5 : 2, unit() === 'm' ? 1 : 0.5),
      actionsRow(btn('Duplicate', 'copy', dupSel), btn('Delete', 'trash', delSel, 'danger'))];
  }
  function openingPanel(o: DocOpening) {
    const door = o.kind === 'door';
    return [h('h3', {}, door ? 'Door' : 'Window'),
      select('Style', o.style, door ? DOOR_STYLES : WINDOW_STYLES, v => change(() => { o.style = v as DocOpening['style']; if (v === 'french') { o.sill = 0; o.height = 210; } if (v === 'double' || v === 'main') o.width = Math.max(o.width, 120); })),
      h('div', { class: 'row two' }, length('Width', o.width, v => change(() => { o.width = v; }), 40), length('Height', o.height, v => change(() => { o.height = v; }), 40)),
      !door ? length('Sill height', o.sill ?? 90, v => change(() => { o.sill = v; }), 0) : null,
      door && o.style !== 'sliding' && o.style !== 'opening' ? actionsRow(btn('Swing other side', 'rotate', () => change(() => { o.flip = !o.flip; })), o.style === 'single' ? btn('Hinge other end', 'rotate', () => change(() => { o.hingeEnd = !o.hingeEnd; })) : h('span')) : null,
      actionsRow(btn('Delete', 'trash', delSel, 'danger'))];
  }
  function itemPanel(it: DocItem) {
    const c = CATALOG_BY_ID.get(it.cat);
    return [h('h3', {}, c?.name || 'Furniture'),
      h('div', { class: 'row two' }, length('Width', it.w, v => change(() => { it.w = v; }), 10), length('Depth', it.d, v => change(() => { it.d = v; }), 10)),
      num('Turned', Math.round(it.rot * 10) / 10, '°', v => change(() => { it.rot = ((v % 360) + 360) % 360; }), -360, 15),
      actionsRow(btn('Turn left', 'rotate', () => change(() => rotateItems(floor(st), new Set([it.id]), -90)), 'mirror'), btn('Turn right', 'rotate', () => change(() => rotateItems(floor(st), new Set([it.id]), 90)))),
      actionsRow(btn('Duplicate', 'copy', dupSel), btn('Delete', 'trash', delSel, 'danger'))];
  }
  function labelPanel(l: DocLabel) {
    return [h('h3', {}, 'Label'), text('Text', l.text, v => change(() => { l.text = v; })),
      select('Size', String(l.size || 28), [['20', 'Small'], ['28', 'Medium'], ['44', 'Large'], ['70', 'Extra large']], v => change(() => { l.size = Number(v); })),
      actionsRow(btn('Delete', 'trash', delSel, 'danger'))];
  }
  function dimPanel(d: DocDim) {
    return [h('h3', {}, 'Measurement'), readout('Length', formatLength(dist(d.a, d.b), unit())),
      length('Offset from the line', Math.abs(d.off), v => change(() => { d.off = Math.sign(d.off || 1) * v; }), 0),
      actionsRow(btn('Flip side', 'rotate', () => change(() => { d.off = -d.off || -40; })), btn('Delete', 'trash', delSel, 'danger'))];
  }
  // Stairs outside the house, up to the roof: worked out from the plan (outside-stairs.ts), so they follow every change to it.
  const outsideCheck = () => check('Outside stairs to the roof', !!outsideStairs(st.doc), v => {
    if (v && !outsideStairs({ ...st.doc, outsideStairs: true })) { toast('No outer wall has enough open space beside it for the stairs. Keep 3 ft clear along a wall, or 6 ft for taller homes.'); refreshPanel(); return; }
    change(() => { st.doc.outsideStairs = v; }); app.update3d();
  });
  const vastuTools = { select, check, refresh: () => refreshPanel(), show: (x: VastuFinding) => { if (st.mode === '3d') { st.vastu.pick = x.room ? { floor: x.floor, room: x.room } : null; if (x.floor !== st.view3d.floor && st.doc.floors.length > 1) st.view3d.floor = x.floor; app.update3d(); } else { st.fi = x.floor; st.draft = null; st.sel = new Set([x.room ?? x.item].filter((id): id is string => !!id)); app.redraw(); } refresh(); } };
  // After an edit in Vastu mode: says how the room that was moved rates now.
  function afterEdit() { if (!st.vastu.on) return; const now = reviewVastu(st.doc, true), note = st.vastu.auto ? movedNote(lastReview, now) : null; lastReview = now; if (note) toast(note); }
  function floorPanel() {
    const f = floor(st), a = floorAreas(f), sq = (v: number) => unit() === 'm' ? `${(v * 0.092903).toFixed(1)} m²` : `${Math.round(v).toLocaleString('en-IN')} sq ft`;
    return [h('h3', {}, 'Plan'), text('Plan name', st.doc.name, v => change(() => { st.doc.name = v; })),
      readout('Plot', `${st.doc.plot.pts ? `${st.doc.plot.pts.length} sides, ${formatArea(polygonArea(st.doc.plot.pts), unit())}` : `${formatLength(st.doc.plot.w, unit())} × ${formatLength(st.doc.plot.h, unit())}`} · road ${({ N: 'north', E: 'east', S: 'south', W: 'west' })[st.doc.plot.road]}`),
      h('h3', {}, f.name), text('Floor name', f.name, v => change(() => { f.name = v; })),
      readout('Rooms', `${f.rooms.filter(r => !r.outdoor).length} · ${sq(a.indoor)} carpet`), readout('Built-up', sq(a.builtUp)), a.outdoor ? readout('Outdoor', sq(a.outdoor)) : null,
      length('Floor height', f.height, v => change(() => { f.height = v; }), 200),
      h('div', { class: 'row two' }, num('Outer walls', toThick(f.ext), thickUnit(), v => change(() => { f.ext = fromThick(v); }), 2, 0.5), num('Inner walls', toThick(f.int), thickUnit(), v => change(() => { f.int = fromThick(v); }), 2, 0.5)),
      ...(st.doc.floors.some(q => q.rooms.length) ? checkPanel() : []),
      outsideCheck(),
      h('h3', {}, 'Drawing'),
      select('Units', unit(), [['ft', 'Feet'], ['m', 'Metres']], v => { st.doc.unit = v as 'ft' | 'm'; st.doc.grid = v === 'm' ? 10 : 15.24; app.changed(); }),
      check('Snap to grid and corners', st.snap, v => { st.snap = v; }),
      check('Show the floor below', st.ghost, v => { st.ghost = v; app.redraw(); }),
      check('Show dimensions around the building', st.dims, v => { st.dims = v; app.redraw(); }),
      h('p', { class: 'help' }, 'Keys: Delete removes · Ctrl+Z undo · Ctrl+D duplicate · R turns furniture · arrows nudge · hold Shift to draw or turn at any angle · Alt turns snapping off. Drag the round knob behind a piece to turn it (15° steps), a corner to resize it; brought near a wall, it backs onto it.')];
  }
  function refreshPanel() {
    const f = floor(st), ids = [...st.sel].filter(id => entity(f, id));
    if (ids.length !== st.sel.size) st.sel = new Set(ids);
    let body: Child[];
    if (ids.length > 1) {
      const anyItem = ids.some(id => id.startsWith('f_'));
      body = [h('h3', {}, `${ids.length} selected`), h('p', { class: 'help' }, 'Drag any of them to move them together.'),
        anyItem ? actionsRow(btn('Turn furniture', 'rotate', () => { const s = new Set(st.sel); change(() => rotateItems(floor(st), s, 90)); })) : null,
        actionsRow(btn('Duplicate', 'copy', dupSel), btn('Delete', 'trash', delSel, 'danger'))];
    } else if (ids.length === 1) {
      const e = entity(f, ids[0])!;
      body = 'pts' in e ? [...roomPanel(e), ...(st.vastu.on ? roomVastu(app, e, vastuTools) : []), ...checkPanel(e.id)] : 'cat' in e ? [...itemPanel(e), ...checkPanel(e.id)] : 'kind' in e ? openingPanel(e) : 'text' in e ? labelPanel(e) : 'off' in e ? dimPanel(e) : wallPanel(e as DocWall);
    } else body = st.vastu.on ? [...vastuPanel(app, vastuTools), ...floorPanel()] : floorPanel();
    if (st.mode === '3d') body = panel3d();
    panel.replaceChildren(...body.filter((x): x is Node | string => !!x));
  }

  // ---- The 3D view's options ----
  function panel3d(): Child[] {
    const v = st.view3d, set = (fn: () => void) => { fn(); app.update3d(); refreshPanel(); };
    const pick = st.vastu.on && st.vastu.pick, room = pick && st.doc.floors[pick.floor]?.rooms.find(r => r.id === pick.room);
    return [...(room ? [h('h3', {}, room.name), ...roomVastu(app, room, vastuTools).slice(1)] : []), ...(st.vastu.on ? [...vastuPanel(app, vastuTools), h('p', { class: 'help' }, 'Tap a room in the picture to see its Vastu analysis.')] : []), h('h3', {}, '3D view'),
      h('p', { class: 'help' }, 'Drag to turn around the house · pinch or scroll to zoom · two fingers (or right-drag) to move.'),
      actionsRow(btn('Corner view', 'fit', () => app.camera3d('corner')), btn('From above', 'room', () => app.camera3d('top'))),
      check('Show furniture', v.furniture, x => set(() => { v.furniture = x; })),
      check('Show the roof', v.roof, x => set(() => { v.roof = x; })),
      outsideCheck(),
      h('p', { class: 'help' }, 'Pick a floor above to look inside it; the floors over it are hidden. Switch to 2D to change the plan.'),
      h('p', { class: 'help' }, 'Furniture models: Kenney Furniture and Nature Kits (CC0). A concept view, not a construction drawing.')];
  }

  // ---- Floor tabs ----
  function refreshFloors() {
    if (st.mode === '3d') {
      // In 3D the tabs choose how far up the building is shown.
      const pick = (f: number | 'all') => { st.view3d.floor = f; app.update3d(); refreshFloors(); };
      floors.replaceChildren(h('button', { class: `tab${st.view3d.floor === 'all' ? ' on' : ''}`, onclick: () => pick('all') }, 'Whole building'),
        ...st.doc.floors.map((f, k) => h('button', { class: `tab${st.view3d.floor === k ? ' on' : ''}`, onclick: () => pick(k) }, st.doc.floors.length > 1 ? `Up to ${f.name}` : f.name)), vastuBtn);
      return;
    }
    const tabs = st.doc.floors.map((f, k) => h('button', { class: `tab${k === st.fi ? ' on' : ''}`, role: 'tab', 'aria-selected': String(k === st.fi), onclick: () => { st.fi = k; st.sel = new Set(); st.draft = null; refresh(); app.redraw(); } }, f.name));
    const add = h('button', { class: 'tab add', title: 'Add a floor above', onclick: () => {
      const top = st.doc.floors[st.doc.floors.length - 1]; let made = false;
      change(() => { st.doc.floors.push(floorAbove(top, top.level + 1)); made = true; });
      if (made) { st.fi = st.doc.floors.length - 1; st.sel = new Set(); refresh(); app.redraw(); toast('Floor added with the same rooms and walls. Change it as you like.'); }
    } }, '+ Floor');
    const del = st.doc.floors.length > 1 ? h('button', { class: 'tab remove', title: 'Delete this floor', onclick: async () => {
      if (!(await confirm(`Delete ${floor(st).name}? Everything on it goes.`, 'Delete'))) return;
      const k = st.fi; change(() => { st.doc.floors.splice(k, 1); st.doc.floors.forEach((f, j) => { f.level = j; }); });
      st.fi = Math.max(0, k - 1); st.sel = new Set(); refresh(); app.redraw();
    } }, 'Delete floor') : null;
    floors.replaceChildren(...tabs, add, ...(del ? [del] : []), vastuBtn);
  }

  function refreshTools() {
    for (const [t, b] of toolBtns) { b.classList.toggle('on', t === st.tool); b.setAttribute('aria-pressed', String(t === st.tool)); }
    undoBtn.disabled = !st.history.canUndo; redoBtn.disabled = !st.history.canRedo;
    multiBtn.classList.toggle('on', st.multi); vastuBtn.classList.toggle('on', st.vastu.on); vastuBtn.setAttribute('aria-pressed', String(st.vastu.on));
    hint.textContent = st.tool === 'item' ? `${HINT.item} · ${CATALOG_BY_ID.get(st.itemCat)?.name ?? ''}` : HINT[st.tool];
    done.style.display = st.tool === 'select' ? 'none' : '';
    palette.classList.toggle('open', st.tool === 'item');
    palette.querySelectorAll('.piece').forEach(p => p.classList.toggle('on', (p as HTMLElement).dataset.cat === st.itemCat));
    canvas.style.cursor = st.tool === 'select' ? 'default' : 'crosshair';
    root.classList.toggle('mode-3d', st.mode === '3d'); root.classList.toggle('loading-3d', st.loading3d);
    btn2d.classList.toggle('on', st.mode === '2d'); btn3d.classList.toggle('on', st.mode === '3d');
    btn2d.setAttribute('aria-pressed', String(st.mode === '2d')); btn3d.setAttribute('aria-pressed', String(st.mode === '3d'));
    if (st.mode === '3d') { hint.textContent = 'Drag to turn · pinch to zoom · switch to 2D to edit'; done.style.display = 'none'; palette.classList.remove('open'); }
  }
  function refresh() { refreshTools(); refreshFloors(); refreshPanel(); }
  return { refresh, afterEdit, refreshTools, toast, askText, confirm, view3d };
}
