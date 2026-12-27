export type Category = 'seating' | 'bedroom' | 'kitchen' | 'wall' | 'decor';

export interface SurfaceDef {
  id: string;
  y: number;
  width: number;
  depth: number;
  offsetZ?: number;
}

export interface SpotDef {
  id: string;
  kind: 'sit' | 'lie';
  x: number;
  y: number;
  z: number;
  facing: number;
  exitX: number;
  exitZ: number;
}

export interface CatalogItem {
  id: CatalogId;
  label: string;
  category: Category;
  width: number;
  height: number;
  depth: number;
  supports: readonly ('floor' | 'wall' | 'surface')[];
  defaultColor: string;
  defaultWallY?: number;
  isRug?: boolean;
  isLamp?: boolean;
  isFrame?: boolean;
  surfaces?: readonly SurfaceDef[];
  spots?: readonly SpotDef[];
}

export const CATEGORIES: readonly { id: Category; label: string }[] = [
  { id: 'seating', label: 'Seating & Tables' },
  { id: 'bedroom', label: 'Bedroom' },
  { id: 'kitchen', label: 'Kitchen & Props' },
  { id: 'wall', label: 'Wall Pieces' },
  { id: 'decor', label: 'Decor & Lamps' },
];

export const PALETTE: readonly { label: string; hex: string }[] = [
  { label: 'Pine', hex: '#497766' },
  { label: 'Sage', hex: '#76a78a' },
  { label: 'Oak', hex: '#ad6943' },
  { label: 'Walnut', hex: '#6e4730' },
  { label: 'Apricot', hex: '#e59a59' },
  { label: 'Terracotta', hex: '#ce6542' },
  { label: 'Cream', hex: '#f3e5cc' },
  { label: 'Slate', hex: '#5b6e82' },
  { label: 'Berry', hex: '#9e5463' },
  { label: 'Mustard', hex: '#d9a441' },
];

export const catalog = {
  sofa: {
    id: 'sofa', label: 'Sofa', category: 'seating',
    width: 1.9, height: 0.86, depth: 0.88, supports: ['floor'], defaultColor: '#497766',
    spots: [
      { id: 'left', kind: 'sit', x: -0.45, y: 0.42, z: 0.08, facing: 0, exitX: -0.45, exitZ: 0.86 },
      { id: 'right', kind: 'sit', x: 0.45, y: 0.42, z: 0.08, facing: 0, exitX: 0.45, exitZ: 0.86 },
    ],
  },
  armchair: {
    id: 'armchair', label: 'Armchair', category: 'seating',
    width: 0.92, height: 0.86, depth: 0.86, supports: ['floor'], defaultColor: '#76a78a',
    spots: [
      { id: 'seat', kind: 'sit', x: 0, y: 0.42, z: 0.08, facing: 0, exitX: 0, exitZ: 0.84 },
    ],
  },
  dining_chair: {
    id: 'dining_chair', label: 'Dining Chair', category: 'seating',
    width: 0.52, height: 0.84, depth: 0.52, supports: ['floor'], defaultColor: '#ad6943',
    spots: [
      { id: 'seat', kind: 'sit', x: 0, y: 0.44, z: 0.04, facing: 0, exitX: 0, exitZ: 0.68 },
    ],
  },
  coffee_table: {
    id: 'coffee_table', label: 'Coffee Table', category: 'seating',
    width: 1.2, height: 0.46, depth: 0.68, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.46, width: 1.12, depth: 0.6 }],
  },
  desk: {
    id: 'desk', label: 'Desk', category: 'seating',
    width: 1.36, height: 0.75, depth: 0.7, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.75, width: 1.28, depth: 0.62 }],
  },
  single_bed: {
    id: 'single_bed', label: 'Single Bed', category: 'bedroom',
    width: 1.06, height: 0.72, depth: 1.96, supports: ['floor'], defaultColor: '#5b6e82',
    spots: [
      { id: 'bed', kind: 'lie', x: 0, y: 0.48, z: 0.08, facing: 0, exitX: 0.9, exitZ: 0.1 },
    ],
  },
  double_bed: {
    id: 'double_bed', label: 'Double Bed', category: 'bedroom',
    width: 1.66, height: 0.76, depth: 2.02, supports: ['floor'], defaultColor: '#9e5463',
    spots: [
      { id: 'left', kind: 'lie', x: -0.42, y: 0.48, z: 0.08, facing: 0, exitX: -1.18, exitZ: 0.1 },
      { id: 'right', kind: 'lie', x: 0.42, y: 0.48, z: 0.08, facing: 0, exitX: 1.18, exitZ: 0.1 },
    ],
  },
  nightstand: {
    id: 'nightstand', label: 'Nightstand', category: 'bedroom',
    width: 0.54, height: 0.56, depth: 0.46, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.56, width: 0.48, depth: 0.4 }],
  },
  wardrobe: {
    id: 'wardrobe', label: 'Wardrobe', category: 'bedroom',
    width: 1.12, height: 1.92, depth: 0.58, supports: ['floor'], defaultColor: '#6e4730',
  },
  area_rug: {
    id: 'area_rug', label: 'Area Rug', category: 'bedroom',
    width: 2.4, height: 0.03, depth: 1.7, supports: ['floor'], defaultColor: '#ce6542',
    isRug: true,
  },
  counter: {
    id: 'counter', label: 'Kitchen Counter', category: 'kitchen',
    width: 1.4, height: 0.88, depth: 0.64, supports: ['floor'], defaultColor: '#f3e5cc',
    surfaces: [{ id: 'top', y: 0.88, width: 1.32, depth: 0.56 }],
  },
  fridge: {
    id: 'fridge', label: 'Fridge', category: 'kitchen',
    width: 0.76, height: 1.76, depth: 0.72, supports: ['floor'], defaultColor: '#f3e5cc',
  },
  kettle: {
    id: 'kettle', label: 'Kettle', category: 'kitchen',
    width: 0.24, height: 0.26, depth: 0.24, supports: ['surface', 'floor'], defaultColor: '#ce6542',
  },
  mug: {
    id: 'mug', label: 'Mug', category: 'kitchen',
    width: 0.16, height: 0.14, depth: 0.16, supports: ['surface', 'floor'], defaultColor: '#e59a59',
  },
  books: {
    id: 'books', label: 'Stacked Books', category: 'kitchen',
    width: 0.32, height: 0.18, depth: 0.24, supports: ['surface', 'floor'], defaultColor: '#497766',
  },
  window: {
    id: 'window', label: 'Window', category: 'wall',
    width: 1.3, height: 1.25, depth: 0.12, supports: ['wall'], defaultColor: '#f3e5cc',
    defaultWallY: 1.0,
  },
  wall_shelf: {
    id: 'wall_shelf', label: 'Wall Shelf', category: 'wall',
    width: 1.04, height: 0.18, depth: 0.3, supports: ['wall'], defaultColor: '#ad6943',
    defaultWallY: 1.35,
    surfaces: [{ id: 'top', y: 0.18, width: 0.96, depth: 0.24, offsetZ: 0.15 }],
  },
  photo_frame: {
    id: 'photo_frame', label: 'Photo Frame', category: 'wall',
    width: 0.64, height: 0.78, depth: 0.07, supports: ['wall'], defaultColor: '#6e4730',
    defaultWallY: 1.35, isFrame: true,
  },
  plant: {
    id: 'plant', label: 'Potted Plant', category: 'decor',
    width: 0.44, height: 0.78, depth: 0.44, supports: ['floor', 'surface'], defaultColor: '#ce6542',
  },
  floor_lamp: {
    id: 'floor_lamp', label: 'Floor Lamp', category: 'decor',
    width: 0.44, height: 1.62, depth: 0.44, supports: ['floor'], defaultColor: '#d9a441',
    isLamp: true,
  },
  table_lamp: {
    id: 'table_lamp', label: 'Table Lamp', category: 'decor',
    width: 0.26, height: 0.42, depth: 0.26, supports: ['surface', 'floor'], defaultColor: '#e59a59',
    isLamp: true,
  },
  bookshelf: {
    id: 'bookshelf', label: 'Bookshelf', category: 'decor',
    width: 0.96, height: 1.54, depth: 0.38, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 1.54, width: 0.88, depth: 0.32 }],
  },
  runner_rug: {
    id: 'runner_rug', label: 'Runner Rug', category: 'decor',
    width: 1.8, height: 0.03, depth: 0.8, supports: ['floor'], defaultColor: '#76a78a',
    isRug: true,
  },
} as const satisfies Record<string, Omit<CatalogItem, 'id'> & { id: string }>;

export type CatalogId = keyof typeof catalog;

export function getCatalogItem(type: string): CatalogItem | undefined {
  return Object.hasOwn(catalog, type) ? catalog[type as CatalogId] : undefined;
}
