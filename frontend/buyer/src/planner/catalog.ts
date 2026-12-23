// Furniture and fittings the house planner can place. Sizes are centimetres (width × depth × height).
// `shape` picks the top-view symbol drawn in 2D. `model`: the low-poly 3D model (Kenney Furniture/Nature Kit, CC0, in
// frontend/planner-studio/models), stretched to the item's size; without one the 3D view draws a simple block.
export type Shape = 'bed' | 'sofa' | 'chair' | 'table' | 'dining' | 'round' | 'wc' | 'basin' | 'shower' | 'tub' | 'counter' | 'stove' | 'fridge' | 'sink' | 'wardrobe' | 'desk' | 'shelf' | 'tv' | 'plant' | 'car' | 'pooja' | 'washer' | 'rug' | 'box';
export type CatalogItem = { id: string; name: string; group: 'Bedroom' | 'Living' | 'Dining' | 'Kitchen' | 'Bathroom' | 'Office' | 'Outdoor'; shape: Shape; w: number; d: number; h: number; model?: string; color?: string }; // color: of the plain block drawn when there is no model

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
  { id: 'pooja-unit', name: 'Pooja unit', group: 'Living', shape: 'pooja', w: 90, d: 45, h: 150, model: 'bookcaseClosed' },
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
  { id: 'car', name: 'Car', group: 'Outdoor', shape: 'car', w: 180, d: 450, h: 150 },
  { id: 'tree', name: 'Tree', group: 'Outdoor', shape: 'plant', w: 200, d: 200, h: 450, model: 'outdoor_tree_oak' },
  { id: 'palm', name: 'Palm tree', group: 'Outdoor', shape: 'plant', w: 220, d: 220, h: 600, model: 'outdoor_tree_palm' },
];
export const CATALOG_BY_ID = new Map(CATALOG.map(c => [c.id, c]));
export const CATALOG_GROUPS = [...new Set(CATALOG.map(c => c.group))];
