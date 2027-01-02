// Furniture and fittings the house planner can place. Sizes are centimetres (width × depth × height).
// `shape` picks the top-view symbol drawn in 2D. `model`: the low-poly 3D model (Kenney Furniture/Nature Kit, CC0, in
// frontend/planner-studio/models), stretched to the item's size; without one the 3D view draws a simple block.
export type Shape = 'bed' | 'sofa' | 'chair' | 'table' | 'dining' | 'round' | 'wc' | 'basin' | 'shower' | 'tub' | 'counter' | 'stove' | 'fridge' | 'sink' | 'wardrobe' | 'desk' | 'shelf' | 'tv' | 'plant' | 'car' | 'pooja' | 'washer' | 'rug' | 'seats' | 'screen' | 'reception' | 'bay' | 'cubicle' | 'gym' | 'bench' | 'sump' | 'tank' | 'fountain' | 'box';
export type CatalogItem = { id: string; name: string; group: 'Bedroom' | 'Living' | 'Dining' | 'Kitchen' | 'Bathroom' | 'Office' | 'Business' | 'Outdoor'; shape: Shape; w: number; d: number; h: number; model?: string; color?: string; retired?: boolean }; // color: of the plain block drawn when there is no model

export const CATALOG: CatalogItem[] = [
  { id: 'bed-king', name: 'King bed', group: 'Bedroom', shape: 'bed', w: 183, d: 203, h: 50, model: 'bedDouble' },
  { id: 'bed-double', name: 'Double bed', group: 'Bedroom', shape: 'bed', w: 152, d: 198, h: 50, model: 'bedDouble' },
  { id: 'bed-single', name: 'Single bed', group: 'Bedroom', shape: 'bed', w: 91, d: 190, h: 50, model: 'bedSingle' },
  { id: 'wardrobe', name: 'Wardrobe', group: 'Bedroom', shape: 'wardrobe', w: 150, d: 60, h: 210, model: 'bookcaseClosedDoors' },
  { id: 'side-table', name: 'Side table', group: 'Bedroom', shape: 'box', w: 45, d: 40, h: 55, model: 'sideTableDrawers' },
  { id: 'dresser', name: 'Dresser', group: 'Bedroom', shape: 'desk', w: 110, d: 45, h: 80, model: 'cabinetBedDrawer' },
  { id: 'sofa-3', name: 'Sofa (3 seat)', group: 'Living', shape: 'sofa', w: 210, d: 90, h: 85, model: 'loungeSofaLong' },
  { id: 'sofa-2', name: 'Sofa (2 seat)', group: 'Living', shape: 'sofa', w: 150, d: 85, h: 85, model: 'loungeDesignSofa' },
  { id: 'armchair', name: 'Armchair', group: 'Living', shape: 'chair', w: 80, d: 80, h: 85, model: 'loungeChair' },
  { id: 'coffee-table', name: 'Coffee table', group: 'Living', shape: 'table', w: 110, d: 60, h: 40, model: 'tableCoffee' },
  { id: 'tv-unit', name: 'TV unit', group: 'Living', shape: 'tv', w: 160, d: 40, h: 50, model: 'cabinetTelevision' },
  { id: 'bookshelf', name: 'Bookshelf', group: 'Living', shape: 'shelf', w: 90, d: 30, h: 180, model: 'bookcaseOpen' },
  { id: 'rug', name: 'Rug', group: 'Living', shape: 'rug', w: 200, d: 140, h: 1, color: '#D9C7F2' },
  { id: 'shoe-rack', name: 'Shoe rack', group: 'Living', shape: 'box', w: 90, d: 35, h: 50, model: 'sideTableDrawers' },
  { id: 'plant', name: 'Plant', group: 'Living', shape: 'plant', w: 45, d: 45, h: 100, model: 'pottedPlant' },
  { id: 'pooja-unit', name: 'Pooja unit', group: 'Living', shape: 'pooja', w: 90, d: 45, h: 150, model: 'bookcaseClosed', retired: true }, // no longer offered; still drawn in designs that have one
  { id: 'dining-4', name: 'Dining table (4)', group: 'Dining', shape: 'dining', w: 120, d: 80, h: 75, model: 'table' },
  { id: 'dining-6', name: 'Dining table (6)', group: 'Dining', shape: 'dining', w: 180, d: 90, h: 75, model: 'tableCloth' },
  { id: 'round-table', name: 'Round table', group: 'Dining', shape: 'round', w: 100, d: 100, h: 75, model: 'tableRound' },
  { id: 'chair', name: 'Chair', group: 'Dining', shape: 'chair', w: 45, d: 45, h: 90, model: 'chair' },
  { id: 'counter', name: 'Kitchen counter', group: 'Kitchen', shape: 'counter', w: 240, d: 60, h: 90, model: 'kitchenCabinet' },
  { id: 'stove', name: 'Hob / stove', group: 'Kitchen', shape: 'stove', w: 60, d: 60, h: 90, model: 'kitchenStove' },
  { id: 'kitchen-sink', name: 'Kitchen sink', group: 'Kitchen', shape: 'sink', w: 80, d: 60, h: 90, model: 'kitchenSink' },
  { id: 'fridge', name: 'Fridge', group: 'Kitchen', shape: 'fridge', w: 70, d: 70, h: 180, model: 'kitchenFridge' },
  { id: 'washer', name: 'Washing machine', group: 'Kitchen', shape: 'washer', w: 60, d: 60, h: 85, model: 'washer' },
  { id: 'wc', name: 'Toilet (WC)', group: 'Bathroom', shape: 'wc', w: 40, d: 65, h: 75, model: 'toilet' },
  { id: 'basin', name: 'Wash basin', group: 'Bathroom', shape: 'basin', w: 50, d: 40, h: 85, model: 'bathroomSink' },
  { id: 'shower', name: 'Shower', group: 'Bathroom', shape: 'shower', w: 90, d: 90, h: 200, model: 'shower' },
  { id: 'bathtub', name: 'Bathtub', group: 'Bathroom', shape: 'tub', w: 170, d: 75, h: 55, model: 'bathtub' },
  { id: 'desk', name: 'Desk', group: 'Office', shape: 'desk', w: 120, d: 60, h: 75, model: 'desk' },
  { id: 'office-chair', name: 'Office chair', group: 'Office', shape: 'chair', w: 55, d: 55, h: 100, model: 'chairDesk' },
  { id: 'rack', name: 'Storage rack', group: 'Business', shape: 'shelf', w: 90, d: 45, h: 180, model: 'bookcaseOpen' },
  { id: 'reception', name: 'Counter / reception', group: 'Business', shape: 'reception', w: 180, d: 60, h: 105, color: '#A9805A' },
  { id: 'meeting-table', name: 'Meeting table (8)', group: 'Business', shape: 'dining', w: 240, d: 110, h: 75, model: 'table' },
  { id: 'seat-row', name: 'Row of seats', group: 'Business', shape: 'seats', w: 330, d: 65, h: 100, color: '#7B2F3E' },
  { id: 'seat-bay', name: 'Wheelchair space', group: 'Business', shape: 'bay', w: 106, d: 130, h: 1, color: '#BFD4F2' },
  { id: 'screen', name: 'Screen', group: 'Business', shape: 'screen', w: 600, d: 15, h: 300, color: '#F4F5F8' },
  { id: 'projector', name: 'Projector', group: 'Business', shape: 'box', w: 60, d: 60, h: 130, color: '#4B5060' },
  { id: 'cubicle', name: 'Toilet cubicle', group: 'Business', shape: 'cubicle', w: 95, d: 150, h: 200, color: '#D5DEE6' },
  { id: 'treadmill', name: 'Treadmill', group: 'Business', shape: 'gym', w: 80, d: 180, h: 130, color: '#5A6072' },
  { id: 'gym-bench', name: 'Weight bench', group: 'Business', shape: 'bench', w: 60, d: 130, h: 50, color: '#5A6072' },
  { id: 'massage-table', name: 'Massage table', group: 'Business', shape: 'bench', w: 75, d: 190, h: 70, color: '#C9DCD2' },
  { id: 'tank-under', name: 'Underground water tank', group: 'Outdoor', shape: 'sump', w: 200, d: 150, h: 3, color: '#8FC4E8' },
  { id: 'tank-over', name: 'Overhead water tank', group: 'Outdoor', shape: 'tank', w: 130, d: 130, h: 150, color: '#2F3540' }, // in 3D it stands on the roof
  { id: 'electric-panel', name: 'Electrical panel', group: 'Outdoor', shape: 'box', w: 60, d: 25, h: 120, color: '#9AA3B2' },
  { id: 'fountain', name: 'Fountain', group: 'Outdoor', shape: 'fountain', w: 150, d: 150, h: 70, color: '#C9CCD6' },
  { id: 'car', name: 'Car', group: 'Outdoor', shape: 'car', w: 180, d: 450, h: 150 },
  { id: 'tree', name: 'Tree', group: 'Outdoor', shape: 'plant', w: 200, d: 200, h: 450, model: 'outdoor_tree_oak' },
  { id: 'palm', name: 'Palm tree', group: 'Outdoor', shape: 'plant', w: 220, d: 220, h: 600, model: 'outdoor_tree_palm' },
];
export const CATALOG_BY_ID = new Map(CATALOG.map(c => [c.id, c]));
export const CATALOG_GROUPS = [...new Set(CATALOG.map(c => c.group))];

// The chairs drawn round a dining or round table, in plan coordinates: the 2D symbol, the 3D view and the furniture checks all
// use these, so the floor a table needs is the same everywhere. Each chair is pushed 7 cm under the table edge.
export const CHAIR = 42;
export type Placed = { x: number; y: number; w: number; d: number; rot: number };
export function chairsOf(it: { cat: string } & Placed): Placed[] {
  const shape = CATALOG_BY_ID.get(it.cat)?.shape, a = it.rot * Math.PI / 180, out = CHAIR / 2 - 7;
  const at = (u: number, v: number, rot: number): Placed => ({ x: it.x + u * Math.cos(a) - v * Math.sin(a), y: it.y + u * Math.sin(a) + v * Math.cos(a), w: CHAIR, d: CHAIR, rot: (it.rot + rot) % 360 });
  if (shape === 'dining') { const n = Math.max(1, Math.round(it.w / 60)); return Array.from({ length: n }, (_, k) => -it.w / 2 + (k + 0.5) * it.w / n).flatMap(u => [at(u, -it.d / 2 - out, 0), at(u, it.d / 2 + out, 180)]); }
  if (shape === 'round' && it.w >= 90) return [at(0, -it.d / 2 - out, 0), at(it.w / 2 + out, 0, 90), at(0, it.d / 2 + out, 180), at(-it.w / 2 - out, 0, 270)];
  return [];
}
