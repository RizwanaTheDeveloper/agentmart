// The Vastu panel of the editor: the score and how it is made up, what agrees and what does not, and the settings of the review.
// Suggestions are texts only. Nothing moves until the person moves it.
import { NORTH_MAX, ZONE_WORDS, cleanNorth, sideFaces } from '../../buyer/src/planner/compass.ts';
import type { DocRoom } from '../../buyer/src/planner/model.ts';
import { reviewVastu, type VastuFinding, type VastuReview } from '../../buyer/src/planner/vastu.ts';
import { IMPORTANCE, LEVEL_WORDS, READINGS, VASTU_PROFILES, cleanPrefs, type Importance, type ProfileId, type Reading, type VastuPrefs } from '../../buyer/src/planner/vastu-rules.ts';
import type { App } from './input.ts';
import { LEVEL_COLOR } from './vastu-view.ts';
import { h } from './dom.ts';

type Child = Node | string | null | undefined | false;
type Tools = { select(label: string, value: string, options: [string, string][], onSet: (v: string) => void): HTMLElement; check(label: string, value: boolean, onSet: (v: boolean) => void): HTMLElement; show(x: VastuFinding): void; refresh(): void };
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const open = new Set<string>(); // the parts of the panel the person opened, kept while it is drawn again

export function vastuPanel(app: App, ui: Tools): Child[] {
  const st = app.st, m = st.vastu, doc = st.doc, review = reviewVastu(doc), bad = review.findings.filter(x => x.level === 'conflict' || x.level === 'less'), fine = review.findings.filter(x => x.level === 'preferred' || x.level === 'acceptable');
  const conflicts = bad.filter(x => x.level === 'conflict').length;
  const look = (fn: () => void) => { fn(); app.redraw(); app.update3d(); ui.refresh(); };
  const prefs = (next: VastuPrefs) => { app.edit(() => { const p = cleanPrefs({ ...doc.vastu, ...next }); if (p) doc.vastu = p; else delete doc.vastu; }); app.update3d(); };
  const more = (key: string, title: string, ...body: Child[]) => h('details', { class: 'vmore', open: open.has(key), ontoggle: (e: Event) => { if ((e.target as HTMLDetailsElement).open) open.add(key); else open.delete(key); } }, h('summary', {}, title), ...body);
  const turn = (v: number) => { app.edit(() => { const n = cleanNorth(v); if (n) doc.north = n; else delete doc.north; }); app.update3d(); };
  const slider = h('input', { type: 'range', min: -NORTH_MAX, max: NORTH_MAX, step: 1, value: String(review.north), 'aria-label': 'Turn true north', onchange: (e: Event) => turn(Number((e.target as HTMLInputElement).value)) });
  const degrees = h('strong', {}, `${review.north}°`); slider.addEventListener('input', () => { degrees.textContent = `${slider.value}°`; });
  return [
    h('h3', {}, 'Vastu score'),
    review.parts.length ? h('div', { class: 'vscore' }, h('div', { class: 'vring', style: `--p:${review.score}` }, h('b', {}, String(review.score)), h('i', {}, '/ 100')),
      h('div', {}, h('strong', {}, VASTU_PROFILES[review.profile].label), h('span', {}, `${conflicts === 1 ? '1 conflict' : `${conflicts} conflicts`} · ${bad.filter(x => x.level === 'less').length} less preferred · ${fine.length} in agreement`), h('span', {}, `The plot faces ${ZONE_WORDS[sideFaces(doc.plot.road, review.north)]}`))) : h('p', { class: 'help' }, 'Draw some rooms to see their Vastu analysis.'),
    bad.length ? h('h3', {}, 'Suggested corrections') : null,
    ...bad.slice(0, open.has('bad') ? 99 : 4).map(x => row(x, ui)),
    bad.length > 4 && !open.has('bad') ? h('button', { class: 'btn', onclick: () => { open.add('bad'); ui.refresh(); } }, `Show all ${bad.length}`) : null,
    fine.length ? more('fine', `In agreement (${fine.length})`, ...fine.map(x => row(x, ui))) : null,
    review.parts.length ? more('parts', 'How the score is worked out', table(review), h('p', { class: 'help' }, `Each rule's marks are the average of what it judged. They count by its weight, and the weights add up to 100. Points: preferred ${READINGS[review.reading].points.preferred}, acceptable ${READINGS[review.reading].points.acceptable}, less preferred ${READINGS[review.reading].points.less}, conflict ${READINGS[review.reading].points.conflict}.`)) : null,
    h('h3', {}, 'Compass and view'),
    h('div', { class: 'prop' }, h('span', {}, 'True north, turned from the top of the drawing'), h('div', { class: 'with-suffix' }, slider, degrees), review.north ? h('button', { class: 'btn', onclick: () => turn(0) }, 'North straight up') : null),
    ui.select('Colours', m.colours, [['rooms', 'Rooms by rating'], ['zones', 'Direction zones'], ['none', 'None']], v => look(() => { m.colours = v as typeof m.colours; })),
    ui.select('Vastu grid', String(m.grid), [['3', '3 × 3 directions'], ['9', '9 × 9 mandala'], ['0', 'No grid']], v => look(() => { m.grid = Number(v) as 0 | 3 | 9; })),
    st.mode === '2d' ? ui.check('Warning signs on the plan', m.marks, v => look(() => { m.marks = v; })) : null,
    ui.check('Check each room as it is moved', m.auto, v => look(() => { m.auto = v; })),
    h('h3', {}, 'Rules'),
    ui.select('Rule set', doc.vastu?.profile ?? '', [['', 'By building type'], ...Object.entries(VASTU_PROFILES).map(([id, p]): [string, string] => [id, p.label])], v => prefs({ profile: (v || undefined) as ProfileId | undefined })),
    ui.select('How strictly', review.reading, Object.entries(READINGS).map(([id, r]) => [id, r.label]), v => prefs({ reading: v as Reading })),
    review.parts.length || doc.vastu?.importance ? more('weights', 'How much each rule counts', ...Object.entries(VASTU_PROFILES[review.profile].rules).map(([id, r]) => ui.select(r.label, String(doc.vastu?.importance?.[id as VastuFinding['rule']] ?? 2), IMPORTANCE.map((q, k) => [String(k), q.label]), v => prefs({ importance: { ...doc.vastu?.importance, [id]: Number(v) as Importance } })))) : null,
    ...review.notes.map(n => h('p', { class: 'help' }, n)),
    h('p', { class: 'help' }, 'Traditional preferences, which differ between schools and regions. Not a building approval, and not proof of any benefit. Structure, light, air and local rules come first.'),
  ];
}
function row(x: VastuFinding, ui: Tools) {
  return h('button', { class: 'finding vastu', style: `border-left-color:${LEVEL_COLOR[x.level]}`, onclick: () => ui.show(x) }, h('b', {}, h('span', {}, x.name), h('span', { style: `color:${LEVEL_COLOR[x.level]}` }, LEVEL_WORDS[x.level])), h('span', {}, x.text), x.advice ? h('em', {}, x.advice) : null, x.swap ? h('em', {}, x.swap) : null, h('em', {}, x.why));
}
function table(v: VastuReview) {
  return h('table', { class: 'vparts' }, h('thead', {}, h('tr', {}, h('th', {}, 'Rule'), h('th', {}, 'Marks'), h('th', {}, 'Counts'))), h('tbody', {}, ...v.parts.map(p => h('tr', {}, h('td', {}, p.label), h('td', {}, `${Math.round(p.score * 100)}%`), h('td', {}, `${p.counts.toFixed(1)} / ${p.of.toFixed(1)}`)))));
}
// One room's own analysis, in its details.
export function roomVastu(app: App, r: DocRoom, ui: Tools): Child[] {
  const list = reviewVastu(app.st.doc).findings.filter(x => x.room === r.id);
  return [h('h3', {}, 'Vastu'), ...(list.length ? list.map(x => row(x, ui)) : [h('p', { class: 'help' }, 'Tradition has no direction for this room.')])];
}
// What to say after an edit: the room that was moved, when its rating or direction changed.
export function movedNote(before: VastuReview | null, after: VastuReview): string | null {
  if (!before) return null;
  const key = (x: VastuFinding) => `${x.rule} ${x.room ?? x.item}`, old = new Map(before.findings.map(x => [key(x), x]));
  const moved = after.findings.filter(x => { const was = old.get(key(x)); return x.shares.length > 0 && (!was || was.level !== x.level || was.zone !== x.zone); });
  const x = moved[0]; if (!x) return null;
  return `${x.name}: ${LEVEL_WORDS[x.level]} (${capital(ZONE_WORDS[x.zone])}). Vastu score ${after.score}.`;
}
