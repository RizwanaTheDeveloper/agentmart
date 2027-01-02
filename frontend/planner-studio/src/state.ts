// The Planner Studio's state: the document being edited, what is selected, the tool and the view.
import { emptyDoc, type DocFloor, type PlanDoc, type Pt } from '../../buyer/src/planner/model.ts';
import { History, type Clip } from './ops.ts';
import { vastuMode, type VastuMode } from './vastu-view.ts';

export type Tool = 'select' | 'room' | 'wall' | 'door' | 'window' | 'item' | 'label' | 'dim';
// screen = world × s + (ox, oy), in CSS pixels
export type View = { s: number; ox: number; oy: number };
export type Draft =
  | { kind: 'rect'; a: Pt; b: Pt }
  | { kind: 'wall'; pts: Pt[]; hover: Pt | null }
  | { kind: 'dim'; a: Pt | null; hover: Pt | null }
  | { kind: 'marquee'; a: Pt; b: Pt }
  | null;

export type Studio = {
  doc: PlanDoc; fi: number; sel: Set<string>; tool: Tool; itemCat: string;
  view: View; draft: Draft; snapAt: Pt | null; history: History; clip: Clip | null;
  snap: boolean; multi: boolean; ghost: boolean; // multi: taps add to the selection (touch); ghost: show the floor below
  dims: boolean; // dimension lines around the building
  width: number; height: number;
  mode: '2d' | '3d'; view3d: { floor: number | 'all'; furniture: boolean; roof: boolean }; loading3d: boolean;
  vastu: VastuMode;
};

export function createStudio(): Studio {
  return { doc: emptyDoc(), fi: 0, sel: new Set(), tool: 'select', itemCat: 'sofa-3', view: { s: 1, ox: 0, oy: 0 }, draft: null, snapAt: null, history: new History(), clip: null, snap: true, multi: false, ghost: true, dims: true, width: 300, height: 300, mode: '2d', view3d: { floor: 'all', furniture: true, roof: false }, loading3d: false, vastu: vastuMode() };
}
export const floor = (st: Studio): DocFloor => st.doc.floors[Math.min(st.fi, st.doc.floors.length - 1)];
export const toWorld = (st: Studio, x: number, y: number): Pt => ({ x: (x - st.view.ox) / st.view.s, y: (y - st.view.oy) / st.view.s });
export const toScreen = (st: Studio, p: Pt): Pt => ({ x: p.x * st.view.s + st.view.ox, y: p.y * st.view.s + st.view.oy });

// Fits the whole plot (and the road beside it) in the canvas.
export function fitView(st: Studio, pad = 36) {
  const { w, h, road, road2 } = st.doc.plot, r = 360, on = (s: string) => road === s || road2 === s ? r : 0; // the road strips drawn beside the plot
  const x0 = -on('W'), x1 = w + on('E'), y0 = -on('N'), y1 = h + on('S');
  const s = Math.max(0.03, Math.min((st.width - pad * 2) / (x1 - x0), (st.height - pad * 2 - 40) / (y1 - y0)));
  st.view = { s, ox: (st.width - (x1 - x0) * s) / 2 - x0 * s, oy: (st.height + 40 - (y1 - y0) * s) / 2 - y0 * s }; // 40: below the hint
}
export function zoomAt(st: Studio, x: number, y: number, factor: number) {
  const s = Math.max(0.03, Math.min(12, st.view.s * factor)), k = s / st.view.s;
  st.view = { s, ox: x - (x - st.view.ox) * k, oy: y - (y - st.view.oy) * k };
}
