export type Category =
  | 'doors_windows'
  | 'plants'
  | 'seating'
  | 'tables'
  | 'bedroom'
  | 'cabinets'
  | 'kitchen'
  | 'foods'
  | 'bathroom'
  | 'rugs'
  | 'lighting'
  | 'electronics'
  | 'wall'
  | 'pets'
  | 'accessories';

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
  isGardenPot?: boolean;
  isCeiling?: boolean;
  surfaces?: readonly SurfaceDef[];
  spots?: readonly SpotDef[];
}

export const CATEGORIES: readonly { id: Category; label: string }[] = [
  { id: 'doors_windows', label: 'Doors & Windows' },
  { id: 'plants', label: 'Plants & Garden' },
  { id: 'seating', label: 'Seating' },
  { id: 'tables', label: 'Tables & Desks' },
  { id: 'bedroom', label: 'Bedroom' },
  { id: 'cabinets', label: 'Storage & Shelves' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'foods', label: 'Food & Drinks' },
  { id: 'bathroom', label: 'Bathroom' },
  { id: 'rugs', label: 'Rugs' },
  { id: 'lighting', label: 'Lighting & Hearth' },
  { id: 'electronics', label: 'Electronics' },
  { id: 'wall', label: 'Wall Decor' },
  { id: 'pets', label: 'Pets' },
  { id: 'accessories', label: 'Props' },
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
    id: 'coffee_table', label: 'Coffee Table', category: 'tables',
    width: 1.2, height: 0.46, depth: 0.68, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.46, width: 1.12, depth: 0.6 }],
  },
  desk: {
    id: 'desk', label: 'Desk', category: 'tables',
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
    id: 'area_rug', label: 'Area Rug', category: 'rugs',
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
    id: 'books', label: 'Stacked Books', category: 'accessories',
    width: 0.32, height: 0.18, depth: 0.24, supports: ['surface', 'floor'], defaultColor: '#497766',
  },
  window: {
    id: 'window', label: 'Window', category: 'doors_windows',
    width: 1.3, height: 1.25, depth: 0.12, supports: ['wall'], defaultColor: '#f3e5cc',
    defaultWallY: 1.0,
  },
  door: {
    id: 'door', label: 'Door', category: 'doors_windows',
    width: 0.96, height: 2.08, depth: 0.1, supports: ['wall'], defaultColor: '#ad6943',
    defaultWallY: 0,
  },
  wall_shelf: {
    id: 'wall_shelf', label: 'Wall Shelf', category: 'cabinets',
    width: 1.04, height: 0.18, depth: 0.3, supports: ['wall'], defaultColor: '#ad6943',
    defaultWallY: 1.35,
    surfaces: [{ id: 'top', y: 0.18, width: 0.96, depth: 0.24, offsetZ: 0.15 }],
  },
  photo_frame: {
    id: 'photo_frame', label: 'Photo Frame', category: 'wall',
    width: 0.64, height: 0.78, depth: 0.07, supports: ['wall'], defaultColor: '#6e4730',
    defaultWallY: 1.35, isFrame: true,
  },
  wall_divider: {
    id: 'wall_divider', label: 'Wall Divider', category: 'wall',
    width: 1.6, height: 2.1, depth: 0.14, supports: ['floor'], defaultColor: '#f3e5cc',
  },
  slat_divider: {
    id: 'slat_divider', label: 'Slatted Screen', category: 'wall',
    width: 1.4, height: 1.95, depth: 0.12, supports: ['floor'], defaultColor: '#ad6943',
  },
  plant: {
    id: 'plant', label: 'Potted Plant', category: 'plants',
    width: 0.44, height: 0.78, depth: 0.44, supports: ['floor', 'surface'], defaultColor: '#ce6542',
  },
  floor_lamp: {
    id: 'floor_lamp', label: 'Floor Lamp', category: 'lighting',
    width: 0.44, height: 1.62, depth: 0.44, supports: ['floor'], defaultColor: '#d9a441',
    isLamp: true,
  },
  table_lamp: {
    id: 'table_lamp', label: 'Table Lamp', category: 'lighting',
    width: 0.26, height: 0.42, depth: 0.26, supports: ['surface', 'floor'], defaultColor: '#e59a59',
    isLamp: true,
  },
  bookshelf: {
    id: 'bookshelf', label: 'Bookshelf', category: 'cabinets',
    width: 0.96, height: 1.54, depth: 0.38, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 1.54, width: 0.88, depth: 0.32 }],
  },
  runner_rug: {
    id: 'runner_rug', label: 'Runner Rug', category: 'rugs',
    width: 1.8, height: 0.03, depth: 0.8, supports: ['floor'], defaultColor: '#76a78a',
    isRug: true,
  },
  balloon: {
    id: 'balloon', label: 'Balloon', category: 'accessories',
    width: 0.34, height: 1.28, depth: 0.34, supports: ['floor', 'surface'], defaultColor: '#e59a59',
  },
  open_book: {
    id: 'open_book', label: 'Open Book', category: 'accessories',
    width: 0.34, height: 0.07, depth: 0.24, supports: ['surface', 'floor'], defaultColor: '#7f6bb3',
  },
  book_row: {
    id: 'book_row', label: 'Book Row', category: 'accessories',
    width: 0.34, height: 0.28, depth: 0.22, supports: ['surface', 'floor'], defaultColor: '#7f6bb3',
  },
  cardboard_box: {
    id: 'cardboard_box', label: 'Cardboard Box', category: 'accessories',
    width: 0.52, height: 0.44, depth: 0.46, supports: ['floor', 'surface'], defaultColor: '#b98255',
    surfaces: [{ id: 'top', y: 0.44, width: 0.46, depth: 0.4 }],
  },
  chalkboard_sign: {
    id: 'chalkboard_sign', label: 'Café Sign', category: 'accessories',
    width: 0.48, height: 0.78, depth: 0.38, supports: ['floor'], defaultColor: '#8d5b3a',
  },
  crystal_cluster: {
    id: 'crystal_cluster', label: 'Crystals', category: 'accessories',
    width: 0.32, height: 0.36, depth: 0.3, supports: ['surface', 'floor'], defaultColor: '#a87bd6',
  },
  art_easel: {
    id: 'art_easel', label: 'Art Easel', category: 'accessories',
    width: 0.62, height: 1.38, depth: 0.56, supports: ['floor'], defaultColor: '#a86b42',
  },
  bunting_flags: {
    id: 'bunting_flags', label: 'Bunting Flags', category: 'accessories',
    width: 1.2, height: 0.28, depth: 0.06, supports: ['wall'], defaultColor: '#e59a59',
    defaultWallY: 1.95,
  },
  acoustic_guitar: {
    id: 'acoustic_guitar', label: 'Guitar', category: 'accessories',
    width: 0.38, height: 1.04, depth: 0.22, supports: ['floor'], defaultColor: '#ad6943',
  },
  standing_mirror: {
    id: 'standing_mirror', label: 'Floor Mirror', category: 'accessories',
    width: 0.54, height: 1.56, depth: 0.38, supports: ['floor'], defaultColor: '#9c623e',
  },
  pencil_cup: {
    id: 'pencil_cup', label: 'Pencil Cup', category: 'accessories',
    width: 0.16, height: 0.24, depth: 0.16, supports: ['surface', 'floor'], defaultColor: '#8c6cc4',
  },
  desk_tray: {
    id: 'desk_tray', label: 'Desk Tray', category: 'accessories',
    width: 0.34, height: 0.24, depth: 0.26, supports: ['surface', 'floor'], defaultColor: '#5b6374',
  },
  folded_blanket: {
    id: 'folded_blanket', label: 'Folded Blanket', category: 'accessories',
    width: 0.46, height: 0.14, depth: 0.36, supports: ['surface', 'floor'], defaultColor: '#d99652',
  },
  bear_plush: {
    id: 'bear_plush', label: 'Bear Plush', category: 'accessories',
    width: 0.32, height: 0.34, depth: 0.3, supports: ['surface', 'floor'], defaultColor: '#a97049',
  },
  cat_plush: {
    id: 'cat_plush', label: 'Cat Plush', category: 'accessories',
    width: 0.32, height: 0.32, depth: 0.3, supports: ['surface', 'floor'], defaultColor: '#48455c',
  },
  mushroom_plush: {
    id: 'mushroom_plush', label: 'Mushroom Buddy', category: 'accessories',
    width: 0.32, height: 0.34, depth: 0.32, supports: ['surface', 'floor'], defaultColor: '#d15a4a',
  },
  slippers: {
    id: 'slippers', label: 'Slippers', category: 'accessories',
    width: 0.34, height: 0.11, depth: 0.28, supports: ['floor'], defaultColor: '#ce6542',
  },
  storage_bin: {
    id: 'storage_bin', label: 'Storage Bin', category: 'accessories',
    width: 0.48, height: 0.34, depth: 0.36, supports: ['floor', 'surface'], defaultColor: '#8d82a8',
    surfaces: [{ id: 'top', y: 0.34, width: 0.42, depth: 0.3 }],
  },
  skateboard: {
    id: 'skateboard', label: 'Skateboard', category: 'accessories',
    width: 0.78, height: 0.14, depth: 0.24, supports: ['floor', 'surface'], defaultColor: '#e5a844',
  },
  toy_train: {
    id: 'toy_train', label: 'Toy Train', category: 'accessories',
    width: 0.44, height: 0.26, depth: 0.2, supports: ['surface', 'floor'], defaultColor: '#c99770',
  },
  // ── Bathroom ──────────────────────────────────────────────────────────
  bathtub: {
    id: 'bathtub', label: 'Bathtub', category: 'bathroom',
    width: 1.66, height: 0.58, depth: 0.78, supports: ['floor'], defaultColor: '#f3f5f8',
    spots: [
      { id: 'tub', kind: 'sit', x: 0.16, y: 0.24, z: 0, facing: -Math.PI / 2, exitX: 0, exitZ: 0.78 },
    ],
  },
  clawfoot_tub: {
    id: 'clawfoot_tub', label: 'Clawfoot Tub', category: 'bathroom',
    width: 1.62, height: 0.64, depth: 0.78, supports: ['floor'], defaultColor: '#f3f5f8',
    spots: [
      { id: 'tub', kind: 'sit', x: 0.16, y: 0.3, z: 0, facing: -Math.PI / 2, exitX: 0, exitZ: 0.78 },
    ],
  },
  shower_stall: {
    id: 'shower_stall', label: 'Shower Stall', category: 'bathroom',
    width: 1.02, height: 2.08, depth: 1.02, supports: ['floor'], defaultColor: '#b9d6e2',
    spots: [
      { id: 'shower', kind: 'sit', x: 0, y: 0.1, z: 0.04, facing: 0, exitX: 0, exitZ: 0.86 },
    ],
  },
  wall_shower: {
    id: 'wall_shower', label: 'Open Shower', category: 'bathroom',
    width: 0.72, height: 2.06, depth: 0.68, supports: ['floor'], defaultColor: '#b9d6e2',
    spots: [
      { id: 'shower', kind: 'sit', x: 0, y: 0.03, z: 0.06, facing: 0, exitX: 0, exitZ: 0.76 },
    ],
  },
  bath_caddy: {
    id: 'bath_caddy', label: 'Bath Caddy', category: 'bathroom',
    width: 0.78, height: 0.08, depth: 0.22, supports: ['surface', 'floor'], defaultColor: '#ad6943',
  },
  bath_rack: {
    id: 'bath_rack', label: 'Bath Rack', category: 'bathroom',
    width: 0.56, height: 1.24, depth: 0.36, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 1.24, width: 0.5, depth: 0.3 }],
  },
  towel_bar: {
    id: 'towel_bar', label: 'Towel Bar', category: 'bathroom',
    width: 0.66, height: 0.46, depth: 0.14, supports: ['wall'], defaultColor: '#7f6bb3', defaultWallY: 1.28,
  },
  toilet: {
    id: 'toilet', label: 'Toilet', category: 'bathroom',
    width: 0.48, height: 0.82, depth: 0.68, supports: ['floor'], defaultColor: '#ad6943',
    spots: [
      { id: 'seat', kind: 'sit', x: 0, y: 0.44, z: 0.06, facing: 0, exitX: 0, exitZ: 0.72 },
    ],
  },
  toilet_brush: {
    id: 'toilet_brush', label: 'Toilet Brush', category: 'bathroom',
    width: 0.16, height: 0.44, depth: 0.16, supports: ['floor'], defaultColor: '#e8ecf2',
  },
  toilet_paper: {
    id: 'toilet_paper', label: 'Toilet Paper', category: 'bathroom',
    width: 0.24, height: 0.18, depth: 0.14, supports: ['wall', 'surface'], defaultColor: '#ad6943', defaultWallY: 0.78,
  },
  bathroom_vanity: {
    id: 'bathroom_vanity', label: 'Vanity Sink', category: 'bathroom',
    width: 0.96, height: 0.86, depth: 0.54, supports: ['floor'], defaultColor: '#6bb8b2',
    surfaces: [{ id: 'top', y: 0.86, width: 0.88, depth: 0.46 }],
  },
  pedestal_sink: {
    id: 'pedestal_sink', label: 'Pedestal Sink', category: 'bathroom',
    width: 0.56, height: 0.86, depth: 0.46, supports: ['floor'], defaultColor: '#f3f5f8',
  },
  hairdryer: {
    id: 'hairdryer', label: 'Hairdryer', category: 'bathroom',
    width: 0.24, height: 0.22, depth: 0.12, supports: ['surface', 'floor'], defaultColor: '#7f6bb3',
  },
  vanity_mirror: {
    id: 'vanity_mirror', label: 'Vanity Mirror', category: 'bathroom',
    width: 0.24, height: 0.34, depth: 0.14, supports: ['surface', 'floor'], defaultColor: '#8d96a8',
  },
  makeup_palette: {
    id: 'makeup_palette', label: 'Makeup Palette', category: 'bathroom',
    width: 0.22, height: 0.14, depth: 0.16, supports: ['surface', 'floor'], defaultColor: '#56516b',
  },
  lipstick: {
    id: 'lipstick', label: 'Lipstick', category: 'bathroom',
    width: 0.08, height: 0.18, depth: 0.08, supports: ['surface', 'floor'], defaultColor: '#d96c8e',
  },
  soap_dispenser: {
    id: 'soap_dispenser', label: 'Soap Dispenser', category: 'bathroom',
    width: 0.12, height: 0.24, depth: 0.12, supports: ['surface', 'floor'], defaultColor: '#8565b8',
  },
  rubber_duck: {
    id: 'rubber_duck', label: 'Rubber Duck', category: 'bathroom',
    width: 0.18, height: 0.18, depth: 0.2, supports: ['surface', 'floor'], defaultColor: '#ebc13b',
  },
  toothbrush_cup: {
    id: 'toothbrush_cup', label: 'Toothbrush Cup', category: 'bathroom',
    width: 0.14, height: 0.24, depth: 0.14, supports: ['surface', 'floor'], defaultColor: '#e8ecf2',
  },
  // ── Beds & Bedding ────────────────────────────────────────────────────
  bunk_bed: {
    id: 'bunk_bed', label: 'Bunk Bed', category: 'bedroom',
    width: 1.12, height: 1.78, depth: 2.02, supports: ['floor'], defaultColor: '#ad6943',
    spots: [
      { id: 'lower', kind: 'lie', x: 0, y: 0.44, z: 0.08, facing: 0, exitX: 0.92, exitZ: 0.1 },
    ],
  },
  loft_bed: {
    id: 'loft_bed', label: 'Loft Bed', category: 'bedroom',
    width: 1.14, height: 1.84, depth: 2.04, supports: ['floor'], defaultColor: '#ad6943',
  },
  floor_mattress: {
    id: 'floor_mattress', label: 'Floor Mattress', category: 'bedroom',
    width: 1.48, height: 0.24, depth: 1.94, supports: ['floor'], defaultColor: '#e8e2d5',
    spots: [
      { id: 'bed', kind: 'lie', x: 0, y: 0.26, z: 0.06, facing: 0, exitX: 1.05, exitZ: 0.1 },
    ],
  },
  bed_headboard: {
    id: 'bed_headboard', label: 'Headboard', category: 'bedroom',
    width: 1.66, height: 0.96, depth: 0.14, supports: ['floor', 'wall'], defaultColor: '#7f6bb3', defaultWallY: 0.72,
  },
  bed_throw: {
    id: 'bed_throw', label: 'Bed Throw', category: 'bedroom',
    width: 1.42, height: 0.24, depth: 0.68, supports: ['surface', 'floor'], defaultColor: '#e59a59',
  },
  hammock: {
    id: 'hammock', label: 'Hammock', category: 'bedroom',
    width: 2.1, height: 0.92, depth: 0.88, supports: ['floor'], defaultColor: '#d9a46c',
    spots: [
      { id: 'lie', kind: 'lie', x: 0, y: 0.42, z: 0, facing: 0, exitX: 0, exitZ: 0.78 },
    ],
  },
  throw_pillow: {
    id: 'throw_pillow', label: 'Throw Pillow', category: 'bedroom',
    width: 0.42, height: 0.22, depth: 0.42, supports: ['surface', 'floor'], defaultColor: '#e59a59',
  },
  bolster_pillow: {
    id: 'bolster_pillow', label: 'Bolster Pillow', category: 'bedroom',
    width: 0.56, height: 0.2, depth: 0.2, supports: ['surface', 'floor'], defaultColor: '#c98854',
  },
  // ── Cabinets ──────────────────────────────────────────────────────────
  arched_bookcase: {
    id: 'arched_bookcase', label: 'Arched Bookcase', category: 'cabinets',
    width: 0.82, height: 1.94, depth: 0.4, supports: ['floor'], defaultColor: '#ad6943',
  },
  sideboard: {
    id: 'sideboard', label: 'Sideboard', category: 'cabinets',
    width: 1.46, height: 0.84, depth: 0.48, supports: ['floor'], defaultColor: '#6bb8b2',
    surfaces: [{ id: 'top', y: 0.84, width: 1.38, depth: 0.42 }],
  },
  tall_cabinet: {
    id: 'tall_cabinet', label: 'Tall Cabinet', category: 'cabinets',
    width: 0.72, height: 1.88, depth: 0.46, supports: ['floor'], defaultColor: '#6bb8b2',
  },
  mirror_wardrobe: {
    id: 'mirror_wardrobe', label: 'Mirror Wardrobe', category: 'cabinets',
    width: 1.18, height: 1.96, depth: 0.56, supports: ['floor'], defaultColor: '#ad6943',
  },
  chest_drawers: {
    id: 'chest_drawers', label: 'Chest of Drawers', category: 'cabinets',
    width: 0.92, height: 1.04, depth: 0.48, supports: ['floor'], defaultColor: '#dde2ea',
    surfaces: [{ id: 'top', y: 1.04, width: 0.84, depth: 0.42 }],
  },
  rolling_drawers: {
    id: 'rolling_drawers', label: 'Rolling Drawers', category: 'cabinets',
    width: 0.48, height: 0.64, depth: 0.52, supports: ['floor'], defaultColor: '#e4e8ee',
    surfaces: [{ id: 'top', y: 0.64, width: 0.42, depth: 0.46 }],
  },
  cube_shelf: {
    id: 'cube_shelf', label: 'Cube Shelf', category: 'cabinets',
    width: 1.16, height: 1.24, depth: 0.38, supports: ['floor'], defaultColor: '#eef1f5',
    surfaces: [{ id: 'top', y: 1.24, width: 1.08, depth: 0.32 }],
  },
  display_case: {
    id: 'display_case', label: 'Display Case', category: 'cabinets',
    width: 1.08, height: 1.14, depth: 0.62, supports: ['floor'], defaultColor: '#7d859c',
  },
  console_table: {
    id: 'console_table', label: 'Console Table', category: 'cabinets',
    width: 1.28, height: 0.78, depth: 0.42, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.78, width: 1.2, depth: 0.36 }],
  },
  tv_stand: {
    id: 'tv_stand', label: 'TV Stand', category: 'cabinets',
    width: 1.56, height: 0.52, depth: 0.46, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.52, width: 1.48, depth: 0.4 }],
  },
  metal_nightstand: {
    id: 'metal_nightstand', label: 'Modern Stand', category: 'cabinets',
    width: 0.52, height: 0.58, depth: 0.44, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.58, width: 0.46, depth: 0.38 }],
  },
  clothing_rack: {
    id: 'clothing_rack', label: 'Clothing Rack', category: 'cabinets',
    width: 1.14, height: 1.66, depth: 0.48, supports: ['floor'], defaultColor: '#48505e',
  },
  // ── Rugs ──────────────────────────────────────────────────────────────
  heart_rug: {
    id: 'heart_rug', label: 'Heart Rug', category: 'rugs',
    width: 1.46, height: 0.03, depth: 1.36, supports: ['floor'], defaultColor: '#d95b5b', isRug: true,
  },
  cloud_rug: {
    id: 'cloud_rug', label: 'Cloud Rug', category: 'rugs',
    width: 1.68, height: 0.03, depth: 1.16, supports: ['floor'], defaultColor: '#f3ede2', isRug: true,
  },
  paw_rug: {
    id: 'paw_rug', label: 'Paw Rug', category: 'rugs',
    width: 1.38, height: 0.03, depth: 1.32, supports: ['floor'], defaultColor: '#c48d6a', isRug: true,
  },
  plaid_rug: {
    id: 'plaid_rug', label: 'Plaid Rug', category: 'rugs',
    width: 2.1, height: 0.03, depth: 1.48, supports: ['floor'], defaultColor: '#ce6542', isRug: true,
  },
  puzzle_mat: {
    id: 'puzzle_mat', label: 'Puzzle Mat', category: 'rugs',
    width: 1.6, height: 0.03, depth: 1.6, supports: ['floor'], defaultColor: '#5b8cc4', isRug: true,
  },
  striped_rug: {
    id: 'striped_rug', label: 'Striped Rug', category: 'rugs',
    width: 2.0, height: 0.03, depth: 1.38, supports: ['floor'], defaultColor: '#5f7ec4', isRug: true,
  },
  daisy_rug: {
    id: 'daisy_rug', label: 'Daisy Rug', category: 'rugs',
    width: 1.46, height: 0.03, depth: 1.46, supports: ['floor'], defaultColor: '#f5f2eb', isRug: true,
  },
  round_rug: {
    id: 'round_rug', label: 'Round Rug', category: 'rugs',
    width: 1.68, height: 0.03, depth: 1.68, supports: ['floor'], defaultColor: '#6d75c2', isRug: true,
  },
  moon_rug: {
    id: 'moon_rug', label: 'Crescent Rug', category: 'rugs',
    width: 1.48, height: 0.03, depth: 1.12, supports: ['floor'], defaultColor: '#6e6bc4', isRug: true,
  },
  checker_rug: {
    id: 'checker_rug', label: 'Checker Rug', category: 'rugs',
    width: 1.68, height: 0.03, depth: 1.68, supports: ['floor'], defaultColor: '#535869', isRug: true,
  },
  stepping_stones: {
    id: 'stepping_stones', label: 'Stepping Stones', category: 'plants',
    width: 1.46, height: 0.05, depth: 1.12, supports: ['floor'], defaultColor: '#9599a8', isRug: true,
  },
  // ── Chairs ────────────────────────────────────────────────────────────
  bar_stool: {
    id: 'bar_stool', label: 'Bar Stool', category: 'seating',
    width: 0.44, height: 0.72, depth: 0.44, supports: ['floor'], defaultColor: '#ad6943',
    spots: [{ id: 'seat', kind: 'sit', x: 0, y: 0.66, z: 0, facing: 0, exitX: 0, exitZ: 0.62 }],
  },
  pedestal_stool: {
    id: 'pedestal_stool', label: 'Swivel Stool', category: 'seating',
    width: 0.46, height: 0.74, depth: 0.46, supports: ['floor'], defaultColor: '#76a78a',
    spots: [{ id: 'seat', kind: 'sit', x: 0, y: 0.68, z: 0, facing: 0, exitX: 0, exitZ: 0.62 }],
  },
  park_bench: {
    id: 'park_bench', label: 'Wood Bench', category: 'seating',
    width: 1.48, height: 0.84, depth: 0.62, supports: ['floor'], defaultColor: '#ad6943',
    spots: [
      { id: 'left', kind: 'sit', x: -0.36, y: 0.44, z: 0.06, facing: 0, exitX: -0.36, exitZ: 0.74 },
      { id: 'right', kind: 'sit', x: 0.36, y: 0.44, z: 0.06, facing: 0, exitX: 0.36, exitZ: 0.74 },
    ],
  },
  rocking_chair: {
    id: 'rocking_chair', label: 'Rocking Chair', category: 'seating',
    width: 0.72, height: 0.94, depth: 0.88, supports: ['floor'], defaultColor: '#7f6bb3',
    spots: [{ id: 'seat', kind: 'sit', x: 0, y: 0.44, z: 0.04, facing: 0, exitX: 0, exitZ: 0.84 }],
  },
  floor_chair: {
    id: 'floor_chair', label: 'Floor Chair', category: 'seating',
    width: 0.58, height: 0.48, depth: 0.62, supports: ['floor'], defaultColor: '#e59a59',
    spots: [{ id: 'seat', kind: 'sit', x: 0, y: 0.18, z: 0.06, facing: 0, exitX: 0, exitZ: 0.72 }],
  },
  office_chair: {
    id: 'office_chair', label: 'Office Chair', category: 'seating',
    width: 0.64, height: 0.98, depth: 0.64, supports: ['floor'], defaultColor: '#7f6bb3',
    spots: [{ id: 'seat', kind: 'sit', x: 0, y: 0.48, z: 0.04, facing: 0, exitX: 0, exitZ: 0.74 }],
  },
  gaming_chair: {
    id: 'gaming_chair', label: 'Gaming Chair', category: 'seating',
    width: 0.68, height: 1.18, depth: 0.68, supports: ['floor'], defaultColor: '#d15a4a',
    spots: [{ id: 'seat', kind: 'sit', x: 0, y: 0.48, z: 0.04, facing: 0, exitX: 0, exitZ: 0.76 }],
  },
  folding_chair: {
    id: 'folding_chair', label: 'Folding Chair', category: 'seating',
    width: 0.48, height: 0.82, depth: 0.5, supports: ['floor'], defaultColor: '#7f6bb3',
    spots: [{ id: 'seat', kind: 'sit', x: 0, y: 0.44, z: 0.04, facing: 0, exitX: 0, exitZ: 0.68 }],
  },
  cat_chair: {
    id: 'cat_chair', label: 'Cat Chair', category: 'seating',
    width: 0.52, height: 0.88, depth: 0.52, supports: ['floor'], defaultColor: '#48455c',
    spots: [{ id: 'seat', kind: 'sit', x: 0, y: 0.44, z: 0.04, facing: 0, exitX: 0, exitZ: 0.68 }],
  },
  ottoman_stool: {
    id: 'ottoman_stool', label: 'Ottoman', category: 'seating',
    width: 0.56, height: 0.42, depth: 0.56, supports: ['floor'], defaultColor: '#ce6542',
    spots: [{ id: 'seat', kind: 'sit', x: 0, y: 0.42, z: 0, facing: 0, exitX: 0, exitZ: 0.68 }],
  },
  // ── Tables & Desks ────────────────────────────────────────────────────
  dining_table: {
    id: 'dining_table', label: 'Dining Table', category: 'tables',
    width: 1.68, height: 0.76, depth: 0.94, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.76, width: 1.6, depth: 0.86 }],
  },
  executive_desk: {
    id: 'executive_desk', label: 'Executive Desk', category: 'tables',
    width: 1.58, height: 0.76, depth: 0.76, supports: ['floor'], defaultColor: '#8d5634',
    surfaces: [{ id: 'top', y: 0.76, width: 1.5, depth: 0.68 }],
  },
  standing_desk: {
    id: 'standing_desk', label: 'Standing Desk', category: 'tables',
    width: 1.48, height: 0.78, depth: 0.72, supports: ['floor'], defaultColor: '#3f4554',
    surfaces: [{ id: 'top', y: 0.78, width: 1.4, depth: 0.64 }],
  },
  l_desk: {
    id: 'l_desk', label: 'L-Shaped Desk', category: 'tables',
    width: 1.68, height: 0.76, depth: 1.38, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.76, width: 1.58, depth: 0.68, offsetZ: -0.32 }],
  },
  vanity_table: {
    id: 'vanity_table', label: 'Vanity Table', category: 'tables',
    width: 0.96, height: 1.36, depth: 0.48, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.76, width: 0.88, depth: 0.4 }],
  },
  // ── Doors ─────────────────────────────────────────────────────────────
  double_door: {
    id: 'double_door', label: 'Double Door', category: 'doors_windows',
    width: 1.68, height: 2.12, depth: 0.1, supports: ['wall'], defaultColor: '#ad6943', defaultWallY: 0,
  },
  glass_door: {
    id: 'glass_door', label: 'Glass Door', category: 'doors_windows',
    width: 0.94, height: 2.12, depth: 0.1, supports: ['wall'], defaultColor: '#ad6943', defaultWallY: 0,
  },
  french_door: {
    id: 'french_door', label: 'French Doors', category: 'doors_windows',
    width: 1.68, height: 2.12, depth: 0.1, supports: ['wall'], defaultColor: '#ad6943', defaultWallY: 0,
  },
  arched_door: {
    id: 'arched_door', label: 'Arched Door', category: 'doors_windows',
    width: 0.96, height: 2.16, depth: 0.1, supports: ['wall'], defaultColor: '#ad6943', defaultWallY: 0,
  },
  arched_glass_door: {
    id: 'arched_glass_door', label: 'Arched Glass Door', category: 'doors_windows',
    width: 0.96, height: 2.16, depth: 0.1, supports: ['wall'], defaultColor: '#ad6943', defaultWallY: 0,
  },
  door_archway: {
    id: 'door_archway', label: 'Archway Frame', category: 'doors_windows',
    width: 1.12, height: 2.18, depth: 0.1, supports: ['wall'], defaultColor: '#e4e8ee', defaultWallY: 0,
  },
  garage_door: {
    id: 'garage_door', label: 'Roll-Up Door', category: 'doors_windows',
    width: 1.96, height: 2.12, depth: 0.12, supports: ['wall'], defaultColor: '#8d92a6', defaultWallY: 0,
  },
  // ── Electronics ───────────────────────────────────────────────────────
  arcade_cabinet: {
    id: 'arcade_cabinet', label: 'Arcade Cabinet', category: 'electronics',
    width: 0.68, height: 1.68, depth: 0.68, supports: ['floor'], defaultColor: '#3f8a6e',
  },
  retro_pc: {
    id: 'retro_pc', label: 'Retro Monitor', category: 'electronics',
    width: 0.42, height: 0.44, depth: 0.4, supports: ['surface', 'floor'], defaultColor: '#d9c3a5',
  },
  game_console: {
    id: 'game_console', label: 'Game Console', category: 'electronics',
    width: 0.34, height: 0.1, depth: 0.28, supports: ['surface', 'floor'], defaultColor: '#484d5e',
  },
  game_controller: {
    id: 'game_controller', label: 'Controller', category: 'electronics',
    width: 0.2, height: 0.08, depth: 0.14, supports: ['surface', 'floor'], defaultColor: '#6d7287',
  },
  handheld_console: {
    id: 'handheld_console', label: 'Handheld Console', category: 'electronics',
    width: 0.28, height: 0.14, depth: 0.08, supports: ['surface', 'floor'], defaultColor: '#e0584c',
  },
  cat_headphones: {
    id: 'cat_headphones', label: 'Cat Headphones', category: 'electronics',
    width: 0.22, height: 0.28, depth: 0.18, supports: ['surface', 'floor'], defaultColor: '#e8a2b8',
  },
  laptop: {
    id: 'laptop', label: 'Laptop', category: 'electronics',
    width: 0.38, height: 0.26, depth: 0.28, supports: ['surface', 'floor'], defaultColor: '#7a8094',
  },
  studio_mic: {
    id: 'studio_mic', label: 'Studio Mic', category: 'electronics',
    width: 0.16, height: 0.32, depth: 0.16, supports: ['surface', 'floor'], defaultColor: '#4e5263',
  },
  pc_tower: {
    id: 'pc_tower', label: 'PC Tower', category: 'electronics',
    width: 0.26, height: 0.52, depth: 0.48, supports: ['surface', 'floor'], defaultColor: '#424757',
  },
  keyboard_mouse: {
    id: 'keyboard_mouse', label: 'Keyboard & Mouse', category: 'electronics',
    width: 0.56, height: 0.05, depth: 0.2, supports: ['surface', 'floor'], defaultColor: '#484d5e',
  },
  printer: {
    id: 'printer', label: 'Printer', category: 'electronics',
    width: 0.44, height: 0.24, depth: 0.36, supports: ['surface', 'floor'], defaultColor: '#7d8299',
  },
  retro_radio: {
    id: 'retro_radio', label: 'Retro Radio', category: 'electronics',
    width: 0.32, height: 0.26, depth: 0.16, supports: ['surface', 'floor'], defaultColor: '#8465c2',
  },
  record_player: {
    id: 'record_player', label: 'Record Player', category: 'electronics',
    width: 0.46, height: 0.16, depth: 0.38, supports: ['surface', 'floor'], defaultColor: '#ad6943',
  },
  tower_speaker: {
    id: 'tower_speaker', label: 'Tower Speaker', category: 'electronics',
    width: 0.3, height: 0.96, depth: 0.3, supports: ['floor'], defaultColor: '#9c5a38',
  },
  flatscreen_tv: {
    id: 'flatscreen_tv', label: 'Flatscreen TV', category: 'electronics',
    width: 1.24, height: 0.78, depth: 0.22, supports: ['surface', 'wall', 'floor'], defaultColor: '#3a3f4d', defaultWallY: 1.38,
  },
  pc_monitor: {
    id: 'pc_monitor', label: 'PC Monitor', category: 'electronics',
    width: 0.64, height: 0.48, depth: 0.2, supports: ['surface', 'floor'], defaultColor: '#484d5e',
  },
  // ── Fireplace ─────────────────────────────────────────────────────────
  hearth_fireplace: {
    id: 'hearth_fireplace', label: 'Fireplace', category: 'lighting',
    width: 1.22, height: 2.38, depth: 0.56, supports: ['floor'], defaultColor: '#8d91a3',
    surfaces: [{ id: 'mantel', y: 1.12, width: 1.14, depth: 0.44 }],
  },
  modern_fireplace: {
    id: 'modern_fireplace', label: 'Modern Fireplace', category: 'lighting',
    width: 0.96, height: 2.38, depth: 0.5, supports: ['floor'], defaultColor: '#565c6e',
  },
  firewood_stack: {
    id: 'firewood_stack', label: 'Firewood Stack', category: 'lighting',
    width: 0.48, height: 0.28, depth: 0.42, supports: ['floor'], defaultColor: '#9c623e',
  },
  log_basket: {
    id: 'log_basket', label: 'Log Basket', category: 'lighting',
    width: 0.4, height: 0.48, depth: 0.4, supports: ['floor'], defaultColor: '#444657',
  },
  fireplace_screen: {
    id: 'fireplace_screen', label: 'Fireplace Grate', category: 'lighting',
    width: 0.92, height: 0.56, depth: 0.12, supports: ['floor'], defaultColor: '#4c5061',
  },
  // ── Foods & Dishes ────────────────────────────────────────────────────
  iced_coffee: {
    id: 'iced_coffee', label: 'Iced Coffee', category: 'foods',
    width: 0.12, height: 0.24, depth: 0.12, supports: ['surface', 'floor'], defaultColor: '#c47c4b',
  },
  takeaway_cup: {
    id: 'takeaway_cup', label: 'Coffee Cup', category: 'foods',
    width: 0.12, height: 0.2, depth: 0.12, supports: ['surface', 'floor'], defaultColor: '#b57b52',
  },
  soda_can: {
    id: 'soda_can', label: 'Soda Can', category: 'foods',
    width: 0.1, height: 0.16, depth: 0.1, supports: ['surface', 'floor'], defaultColor: '#e05858',
  },
  frying_pan: {
    id: 'frying_pan', label: 'Frying Pan', category: 'foods',
    width: 0.44, height: 0.08, depth: 0.28, supports: ['surface', 'floor'], defaultColor: '#6f758a',
  },
  cooking_pot: {
    id: 'cooking_pot', label: 'Cooking Pot', category: 'foods',
    width: 0.3, height: 0.22, depth: 0.26, supports: ['surface', 'floor'], defaultColor: '#7f8499',
  },
  cutting_board: {
    id: 'cutting_board', label: 'Cutting Board', category: 'foods',
    width: 0.42, height: 0.04, depth: 0.28, supports: ['surface', 'floor'], defaultColor: '#d9a473',
  },
  bread_loaf: {
    id: 'bread_loaf', label: 'Bread Loaf', category: 'foods',
    width: 0.28, height: 0.16, depth: 0.18, supports: ['surface', 'floor'], defaultColor: '#c48350',
  },
  croissant: {
    id: 'croissant', label: 'Croissant', category: 'foods',
    width: 0.22, height: 0.1, depth: 0.14, supports: ['surface', 'floor'], defaultColor: '#c47d44',
  },
  donut: {
    id: 'donut', label: 'Donut', category: 'foods',
    width: 0.16, height: 0.07, depth: 0.16, supports: ['surface', 'floor'], defaultColor: '#c47d4b',
  },
  milk_carton: {
    id: 'milk_carton', label: 'Milk Carton', category: 'foods',
    width: 0.14, height: 0.26, depth: 0.14, supports: ['surface', 'floor'], defaultColor: '#eb80a8',
  },
  fruit_bowl: {
    id: 'fruit_bowl', label: 'Fruit Bowl', category: 'foods',
    width: 0.32, height: 0.18, depth: 0.32, supports: ['surface', 'floor'], defaultColor: '#ad6943',
  },
  wine_glass: {
    id: 'wine_glass', label: 'Wine Glass', category: 'foods',
    width: 0.1, height: 0.24, depth: 0.1, supports: ['surface', 'floor'], defaultColor: '#d94c5a',
  },
  knife_block: {
    id: 'knife_block', label: 'Knife Block', category: 'foods',
    width: 0.16, height: 0.28, depth: 0.2, supports: ['surface', 'floor'], defaultColor: '#c99770',
  },
  mortar_pestle: {
    id: 'mortar_pestle', label: 'Mortar & Pestle', category: 'foods',
    width: 0.18, height: 0.18, depth: 0.18, supports: ['surface', 'floor'], defaultColor: '#bd754a',
  },
  picnic_basket: {
    id: 'picnic_basket', label: 'Picnic Basket', category: 'foods',
    width: 0.44, height: 0.32, depth: 0.32, supports: ['floor', 'surface'], defaultColor: '#a86b44',
  },
  pizza: {
    id: 'pizza', label: 'Pizza', category: 'foods',
    width: 0.36, height: 0.05, depth: 0.36, supports: ['surface', 'floor'], defaultColor: '#d96443',
  },
  spice_rack: {
    id: 'spice_rack', label: 'Spice Rack', category: 'foods',
    width: 0.36, height: 0.42, depth: 0.14, supports: ['surface', 'wall'], defaultColor: '#c99770', defaultWallY: 1.38,
  },
  sushi_tray: {
    id: 'sushi_tray', label: 'Sushi Tray', category: 'foods',
    width: 0.36, height: 0.09, depth: 0.22, supports: ['surface', 'floor'], defaultColor: '#d9b08c',
  },
  teapot: {
    id: 'teapot', label: 'Teapot', category: 'foods',
    width: 0.26, height: 0.2, depth: 0.2, supports: ['surface', 'floor'], defaultColor: '#eef1f5',
  },
  // ── Kitchen Appliances ────────────────────────────────────────────────
  stand_mixer: {
    id: 'stand_mixer', label: 'Stand Mixer', category: 'kitchen',
    width: 0.32, height: 0.36, depth: 0.24, supports: ['surface', 'floor'], defaultColor: '#e05852',
  },
  bbq_grill: {
    id: 'bbq_grill', label: 'BBQ Grill', category: 'kitchen',
    width: 0.88, height: 1.06, depth: 0.56, supports: ['floor'], defaultColor: '#484d5e',
  },
  blender: {
    id: 'blender', label: 'Blender', category: 'kitchen',
    width: 0.2, height: 0.38, depth: 0.2, supports: ['surface', 'floor'], defaultColor: '#8cd17d',
  },
  coffee_maker: {
    id: 'coffee_maker', label: 'Coffee Maker', category: 'kitchen',
    width: 0.28, height: 0.38, depth: 0.28, supports: ['surface', 'floor'], defaultColor: '#e05852',
  },
  retro_fridge: {
    id: 'retro_fridge', label: 'Retro Fridge', category: 'kitchen',
    width: 0.72, height: 1.76, depth: 0.68, supports: ['floor'], defaultColor: '#9de09d',
  },
  range_hood: {
    id: 'range_hood', label: 'Range Hood', category: 'kitchen',
    width: 0.76, height: 0.92, depth: 0.48, supports: ['wall'], defaultColor: '#e4e8ee', defaultWallY: 1.92,
  },
  microwave: {
    id: 'microwave', label: 'Microwave', category: 'kitchen',
    width: 0.54, height: 0.32, depth: 0.38, supports: ['surface', 'floor'], defaultColor: '#6f7387',
  },
  oven_stove: {
    id: 'oven_stove', label: 'Oven & Stove', category: 'kitchen',
    width: 0.74, height: 0.9, depth: 0.66, supports: ['floor'], defaultColor: '#8cd17d',
    surfaces: [{ id: 'top', y: 0.9, width: 0.68, depth: 0.58 }],
  },
  toaster: {
    id: 'toaster', label: 'Toaster', category: 'kitchen',
    width: 0.28, height: 0.22, depth: 0.18, supports: ['surface', 'floor'], defaultColor: '#8cd17d',
  },
  trash_can: {
    id: 'trash_can', label: 'Trash Can', category: 'kitchen',
    width: 0.34, height: 0.64, depth: 0.34, supports: ['floor'], defaultColor: '#828699',
  },
  washing_machine: {
    id: 'washing_machine', label: 'Washing Machine', category: 'kitchen',
    width: 0.66, height: 0.86, depth: 0.62, supports: ['floor'], defaultColor: '#eef1f5',
    surfaces: [{ id: 'top', y: 0.86, width: 0.6, depth: 0.54 }],
  },
  dryer: {
    id: 'dryer', label: 'Clothes Dryer', category: 'kitchen',
    width: 0.66, height: 0.86, depth: 0.62, supports: ['floor'], defaultColor: '#ebe6dc',
    surfaces: [{ id: 'top', y: 0.86, width: 0.6, depth: 0.54 }],
  },
  // ── Kitchen Cabinets ──────────────────────────────────────────────────
  kitchen_base: {
    id: 'kitchen_base', label: 'Base Cabinet', category: 'kitchen',
    width: 0.78, height: 0.88, depth: 0.62, supports: ['floor'], defaultColor: '#6bb8b2',
    surfaces: [{ id: 'top', y: 0.88, width: 0.72, depth: 0.54 }],
  },
  kitchen_drawers: {
    id: 'kitchen_drawers', label: 'Drawer Cabinet', category: 'kitchen',
    width: 0.78, height: 0.88, depth: 0.62, supports: ['floor'], defaultColor: '#6bb8b2',
    surfaces: [{ id: 'top', y: 0.88, width: 0.72, depth: 0.54 }],
  },
  kitchen_sink: {
    id: 'kitchen_sink', label: 'Kitchen Sink', category: 'kitchen',
    width: 0.86, height: 0.88, depth: 0.62, supports: ['floor'], defaultColor: '#6bb8b2',
    surfaces: [{ id: 'top', y: 0.88, width: 0.78, depth: 0.52 }],
  },
  kitchen_corner: {
    id: 'kitchen_corner', label: 'Corner Counter', category: 'kitchen',
    width: 0.88, height: 0.88, depth: 0.88, supports: ['floor'], defaultColor: '#6bb8b2',
    surfaces: [{ id: 'top', y: 0.88, width: 0.8, depth: 0.8 }],
  },
  kitchen_pantry: {
    id: 'kitchen_pantry', label: 'Tall Pantry', category: 'kitchen',
    width: 0.62, height: 2.04, depth: 0.54, supports: ['floor'], defaultColor: '#6bb8b2',
  },
  kitchen_upper: {
    id: 'kitchen_upper', label: 'Upper Cabinet', category: 'kitchen',
    width: 0.78, height: 0.72, depth: 0.36, supports: ['wall'], defaultColor: '#6bb8b2', defaultWallY: 1.72,
  },
  kitchen_upper_open: {
    id: 'kitchen_upper_open', label: 'Upper Shelf', category: 'kitchen',
    width: 0.78, height: 0.72, depth: 0.36, supports: ['wall'], defaultColor: '#6bb8b2', defaultWallY: 1.72,
  },
  // ── Lamps & Lighting ──────────────────────────────────────────────────
  candelabra: {
    id: 'candelabra', label: 'Candelabra', category: 'lighting',
    width: 0.28, height: 0.38, depth: 0.14, supports: ['surface', 'floor'], defaultColor: '#d9a441', isLamp: true,
  },
  pillar_candle: {
    id: 'pillar_candle', label: 'Candle Cluster', category: 'lighting',
    width: 0.24, height: 0.24, depth: 0.24, supports: ['surface', 'floor'], defaultColor: '#f3e5cc', isLamp: true,
  },
  salt_lamp: {
    id: 'salt_lamp', label: 'Salt Lamp', category: 'lighting',
    width: 0.22, height: 0.3, depth: 0.22, supports: ['surface', 'floor'], defaultColor: '#e0895e', isLamp: true,
  },
  ceiling_fan: {
    id: 'ceiling_fan', label: 'Ceiling Fan', category: 'lighting',
    width: 1.18, height: 0.42, depth: 1.18, supports: ['floor'], defaultColor: '#ad6943', isCeiling: true,
  },
  standing_fan: {
    id: 'standing_fan', label: 'Standing Fan', category: 'lighting',
    width: 0.42, height: 1.24, depth: 0.42, supports: ['floor'], defaultColor: '#565c6e',
  },
  pendant_lamp: {
    id: 'pendant_lamp', label: 'Pendant Lamp', category: 'lighting',
    width: 0.44, height: 0.64, depth: 0.44, supports: ['floor'], defaultColor: '#e59a59', isLamp: true, isCeiling: true,
  },
  flush_ceiling_light: {
    id: 'flush_ceiling_light', label: 'Ceiling Dome', category: 'lighting',
    width: 0.46, height: 0.16, depth: 0.46, supports: ['floor'], defaultColor: '#f3e5cc', isLamp: true, isCeiling: true,
  },
  chandelier: {
    id: 'chandelier', label: 'Chandelier', category: 'lighting',
    width: 0.78, height: 0.62, depth: 0.78, supports: ['floor'], defaultColor: '#d9a441', isLamp: true, isCeiling: true,
  },
  track_light: {
    id: 'track_light', label: 'Track Light', category: 'lighting',
    width: 1.05, height: 0.24, depth: 0.22, supports: ['floor'], defaultColor: '#484d5e', isLamp: true, isCeiling: true,
  },
  ceiling_lantern: {
    id: 'ceiling_lantern', label: 'Hanging Lantern', category: 'lighting',
    width: 0.42, height: 0.66, depth: 0.42, supports: ['floor'], defaultColor: '#f5e1bd', isLamp: true, isCeiling: true,
  },
  star_pendant: {
    id: 'star_pendant', label: 'Star Pendant', category: 'lighting',
    width: 0.46, height: 0.68, depth: 0.46, supports: ['floor'], defaultColor: '#f4cf6b', isLamp: true, isCeiling: true,
  },
  tripod_lamp: {
    id: 'tripod_lamp', label: 'Tripod Lamp', category: 'lighting',
    width: 0.52, height: 1.54, depth: 0.52, supports: ['floor'], defaultColor: '#e59a59', isLamp: true,
  },
  paper_lantern: {
    id: 'paper_lantern', label: 'Paper Lantern', category: 'lighting',
    width: 0.32, height: 0.48, depth: 0.32, supports: ['floor', 'surface'], defaultColor: '#ad6943', isLamp: true,
  },
  lava_lamp: {
    id: 'lava_lamp', label: 'Lava Lamp', category: 'lighting',
    width: 0.16, height: 0.42, depth: 0.16, supports: ['surface', 'floor'], defaultColor: '#e57eb5', isLamp: true,
  },
  desk_lamp: {
    id: 'desk_lamp', label: 'Desk Lamp', category: 'lighting',
    width: 0.24, height: 0.48, depth: 0.28, supports: ['surface', 'floor'], defaultColor: '#4e5263', isLamp: true,
  },
  wall_sconce: {
    id: 'wall_sconce', label: 'Wall Sconce', category: 'lighting',
    width: 0.24, height: 0.28, depth: 0.24, supports: ['wall'], defaultColor: '#e59a59', defaultWallY: 1.66, isLamp: true,
  },
  string_lights: {
    id: 'string_lights', label: 'String Lights', category: 'lighting',
    width: 1.48, height: 0.32, depth: 0.08, supports: ['wall'], defaultColor: '#ffd97d', defaultWallY: 2.02, isLamp: true,
  },
  light_switch: {
    id: 'light_switch', label: 'Light Switch', category: 'lighting',
    width: 0.14, height: 0.22, depth: 0.045, supports: ['wall'], defaultColor: '#f3f5f8', defaultWallY: 1.18,
  },
  // ── Pets ──────────────────────────────────────────────────────────────
  aquarium: {
    id: 'aquarium', label: 'Aquarium', category: 'pets',
    width: 0.68, height: 0.44, depth: 0.38, supports: ['surface', 'floor'], defaultColor: '#8ad4e6',
  },
  pet_bird: {
    id: 'pet_bird', label: 'Robin Bird', category: 'pets',
    width: 0.18, height: 0.2, depth: 0.22, supports: ['surface', 'floor'], defaultColor: '#d96452',
  },
  pet_cat: {
    id: 'pet_cat', label: 'Cozy Cat', category: 'pets',
    width: 0.36, height: 0.36, depth: 0.42, supports: ['floor', 'surface'], defaultColor: '#c47b47',
  },
  pet_dog: {
    id: 'pet_dog', label: 'Corgi Pup', category: 'pets',
    width: 0.36, height: 0.38, depth: 0.5, supports: ['floor', 'surface'], defaultColor: '#c98249',
  },
  pet_frog: {
    id: 'pet_frog', label: 'Green Frog', category: 'pets',
    width: 0.24, height: 0.18, depth: 0.24, supports: ['floor', 'surface'], defaultColor: '#4fa87a',
  },
  cat_tree: {
    id: 'cat_tree', label: 'Cat Tree', category: 'pets',
    width: 0.56, height: 1.38, depth: 0.56, supports: ['floor'], defaultColor: '#c99770',
  },
  cactus_scratcher: {
    id: 'cactus_scratcher', label: 'Cactus Scratcher', category: 'pets',
    width: 0.38, height: 0.82, depth: 0.38, supports: ['floor'], defaultColor: '#6bb06b',
  },
  pet_bed: {
    id: 'pet_bed', label: 'Pet Bed', category: 'pets',
    width: 0.68, height: 0.18, depth: 0.58, supports: ['floor'], defaultColor: '#d96b6b',
  },
  cat_house: {
    id: 'cat_house', label: 'Cat Cube', category: 'pets',
    width: 0.48, height: 0.48, depth: 0.48, supports: ['floor'], defaultColor: '#c48a62',
    surfaces: [{ id: 'top', y: 0.48, width: 0.44, depth: 0.44 }],
  },
  cat_steps: {
    id: 'cat_steps', label: 'Cat Steps', category: 'pets',
    width: 0.72, height: 0.56, depth: 0.28, supports: ['wall'], defaultColor: '#c48a62', defaultWallY: 1.24,
  },
  pet_bowl: {
    id: 'pet_bowl', label: 'Pet Bowl', category: 'pets',
    width: 0.38, height: 0.08, depth: 0.2, supports: ['floor'], defaultColor: '#e05858',
  },
  litter_box: {
    id: 'litter_box', label: 'Litter Box', category: 'pets',
    width: 0.52, height: 0.16, depth: 0.4, supports: ['floor'], defaultColor: '#8474b8',
  },
  hamster_cage: {
    id: 'hamster_cage', label: 'Hamster Habitat', category: 'pets',
    width: 0.48, height: 0.32, depth: 0.32, supports: ['surface', 'floor'], defaultColor: '#8474b8',
  },
  terrarium: {
    id: 'terrarium', label: 'Terrarium', category: 'pets',
    width: 0.42, height: 0.54, depth: 0.42, supports: ['surface', 'floor'], defaultColor: '#76a78a',
  },
  yarn_ball: {
    id: 'yarn_ball', label: 'Yarn Ball', category: 'pets',
    width: 0.18, height: 0.18, depth: 0.18, supports: ['floor', 'surface'], defaultColor: '#d95454',
  },
  // ── Plants & Garden ───────────────────────────────────────────────────
  garden_plot: {
    id: 'garden_plot', label: 'Garden Plot', category: 'plants',
    width: 1.0, height: 0.22, depth: 0.85, supports: ['floor'], defaultColor: '#8f5b38',
    isGardenPot: true,
  },
  garden_pot: {
    id: 'garden_pot', label: 'Garden Pot', category: 'plants',
    width: 0.72, height: 0.34, depth: 0.72, supports: ['floor'], defaultColor: '#b86848',
    isGardenPot: true,
  },
  bamboo_stalks: {
    id: 'bamboo_stalks', label: 'Bamboo Stalks', category: 'plants',
    width: 0.36, height: 1.48, depth: 0.36, supports: ['floor'], defaultColor: '#76a766',
  },
  beehive: {
    id: 'beehive', label: 'Beehive', category: 'plants',
    width: 0.44, height: 0.48, depth: 0.44, supports: ['floor', 'surface'], defaultColor: '#d9a473',
  },
  garden_bush: {
    id: 'garden_bush', label: 'Garden Bush', category: 'plants',
    width: 0.78, height: 0.68, depth: 0.78, supports: ['floor'], defaultColor: '#6ea858',
  },
  garden_fence: {
    id: 'garden_fence', label: 'Garden Fence', category: 'plants',
    width: 1.08, height: 0.56, depth: 0.14, supports: ['floor'], defaultColor: '#ad6943',
  },
  flower_patch: {
    id: 'flower_patch', label: 'Flower Patch', category: 'plants',
    width: 0.58, height: 0.38, depth: 0.44, supports: ['floor', 'surface'], defaultColor: '#d95b5b',
  },
  hay_bale: {
    id: 'hay_bale', label: 'Hay Bale', category: 'plants',
    width: 0.86, height: 0.52, depth: 0.54, supports: ['floor'], defaultColor: '#d9a46c',
    surfaces: [{ id: 'top', y: 0.52, width: 0.78, depth: 0.46 }],
  },
  mushroom_cluster: {
    id: 'mushroom_cluster', label: 'Mushrooms', category: 'plants',
    width: 0.44, height: 0.32, depth: 0.4, supports: ['floor', 'surface'], defaultColor: '#d95448',
  },
  patio_umbrella: {
    id: 'patio_umbrella', label: 'Patio Umbrella', category: 'plants',
    width: 1.72, height: 2.18, depth: 1.72, supports: ['floor'], defaultColor: '#e08558',
  },
  wooden_pergola: {
    id: 'wooden_pergola', label: 'Pergola', category: 'plants',
    width: 2.1, height: 2.24, depth: 1.88, supports: ['floor'], defaultColor: '#ad6943',
  },
  potted_cactus: {
    id: 'potted_cactus', label: 'Potted Cactus', category: 'plants',
    width: 0.34, height: 0.72, depth: 0.34, supports: ['floor', 'surface'], defaultColor: '#6ea858',
  },
  hanging_plant: {
    id: 'hanging_plant', label: 'Hanging Plant', category: 'plants',
    width: 0.4, height: 0.76, depth: 0.4, supports: ['wall'], defaultColor: '#6ea858', defaultWallY: 1.98,
  },
  snake_plant: {
    id: 'snake_plant', label: 'Snake Plant', category: 'plants',
    width: 0.36, height: 0.86, depth: 0.36, supports: ['floor', 'surface'], defaultColor: '#5c9654',
  },
  monstera_plant: {
    id: 'monstera_plant', label: 'Monstera', category: 'plants',
    width: 0.56, height: 1.12, depth: 0.56, supports: ['floor'], defaultColor: '#4e8c58',
  },
  planter_box: {
    id: 'planter_box', label: 'Planter Box', category: 'plants',
    width: 0.96, height: 0.38, depth: 0.38, supports: ['floor'], defaultColor: '#8474b8',
    surfaces: [{ id: 'top', y: 0.38, width: 0.86, depth: 0.28 }],
  },
  garden_rock: {
    id: 'garden_rock', label: 'Garden Boulders', category: 'plants',
    width: 0.68, height: 0.38, depth: 0.58, supports: ['floor'], defaultColor: '#8d91a3',
  },
  seedling_tray: {
    id: 'seedling_tray', label: 'Seedling Tray', category: 'plants',
    width: 0.42, height: 0.2, depth: 0.28, supports: ['surface', 'floor'], defaultColor: '#4c5061',
  },
  pine_tree: {
    id: 'pine_tree', label: 'Pine Tree', category: 'plants',
    width: 0.92, height: 1.92, depth: 0.92, supports: ['floor'], defaultColor: '#498a6b',
  },
  oak_tree: {
    id: 'oak_tree', label: 'Oak Tree', category: 'plants',
    width: 1.04, height: 2.02, depth: 1.04, supports: ['floor'], defaultColor: '#76a758',
  },
  wooden_trellis: {
    id: 'wooden_trellis', label: 'Trellis', category: 'plants',
    width: 1.08, height: 1.48, depth: 0.08, supports: ['wall'], defaultColor: '#ad6943', defaultWallY: 1.24,
  },
  ceramic_vase: {
    id: 'ceramic_vase', label: 'Ceramic Vase', category: 'plants',
    width: 0.26, height: 0.44, depth: 0.26, supports: ['surface', 'floor'], defaultColor: '#c98862',
  },
  wall_ivy: {
    id: 'wall_ivy', label: 'Wall Ivy', category: 'plants',
    width: 0.68, height: 0.72, depth: 0.08, supports: ['wall'], defaultColor: '#6ea858', defaultWallY: 1.66,
  },
  // ── Sofas & Armchairs ─────────────────────────────────────────────────
  sectional_sofa: {
    id: 'sectional_sofa', label: 'Sectional Sofa', category: 'seating',
    width: 2.18, height: 0.86, depth: 1.88, supports: ['floor'], defaultColor: '#d95b5b',
    spots: [
      { id: 'left', kind: 'sit', x: -0.52, y: 0.42, z: -0.34, facing: 0, exitX: -0.52, exitZ: 0.52 },
      { id: 'right', kind: 'sit', x: 0.48, y: 0.42, z: -0.34, facing: 0, exitX: 0.48, exitZ: 0.52 },
      { id: 'side', kind: 'sit', x: 0.56, y: 0.42, z: 0.44, facing: -Math.PI / 2, exitX: -0.24, exitZ: 0.44 },
    ],
  },
  chaise_sofa: {
    id: 'chaise_sofa', label: 'Chaise Sofa', category: 'seating',
    width: 2.08, height: 0.86, depth: 1.54, supports: ['floor'], defaultColor: '#6bb8b2',
    spots: [
      { id: 'left', kind: 'sit', x: -0.46, y: 0.42, z: -0.22, facing: 0, exitX: -0.46, exitZ: 0.68 },
      { id: 'chaise', kind: 'lie', x: 0.54, y: 0.42, z: 0.08, facing: 0, exitX: 1.24, exitZ: 0.24 },
    ],
  },
  recliner_chair: {
    id: 'recliner_chair', label: 'Recliner', category: 'seating',
    width: 0.92, height: 1.06, depth: 1.18, supports: ['floor'], defaultColor: '#6bb8b2',
    spots: [{ id: 'seat', kind: 'sit', x: 0, y: 0.44, z: 0.04, facing: 0, exitX: 0.78, exitZ: 0.16 }],
  },
  loveseat_sofa: {
    id: 'loveseat_sofa', label: 'Loveseat', category: 'seating',
    width: 1.56, height: 0.84, depth: 0.86, supports: ['floor'], defaultColor: '#8474b8',
    spots: [
      { id: 'left', kind: 'sit', x: -0.36, y: 0.42, z: 0.08, facing: 0, exitX: -0.36, exitZ: 0.82 },
      { id: 'right', kind: 'sit', x: 0.36, y: 0.42, z: 0.08, facing: 0, exitX: 0.36, exitZ: 0.82 },
    ],
  },
  wingback_chair: {
    id: 'wingback_chair', label: 'Wingback Chair', category: 'seating',
    width: 0.86, height: 1.04, depth: 0.86, supports: ['floor'], defaultColor: '#d9884c',
    spots: [{ id: 'seat', kind: 'sit', x: 0, y: 0.44, z: 0.08, facing: 0, exitX: 0, exitZ: 0.82 }],
  },
  modular_ottoman: {
    id: 'modular_ottoman', label: 'Bench Ottoman', category: 'seating',
    width: 1.08, height: 0.44, depth: 0.62, supports: ['floor'], defaultColor: '#8474b8',
    spots: [{ id: 'seat', kind: 'sit', x: 0, y: 0.44, z: 0, facing: 0, exitX: 0, exitZ: 0.72 }],
  },
  // ── Tables ────────────────────────────────────────────────────────────
  cloth_table: {
    id: 'cloth_table', label: 'Cloth Table', category: 'tables',
    width: 1.48, height: 0.76, depth: 0.96, supports: ['floor'], defaultColor: '#8474b8',
    surfaces: [{ id: 'top', y: 0.76, width: 1.4, depth: 0.88 }],
  },
  oval_coffee_table: {
    id: 'oval_coffee_table', label: 'Oval Table', category: 'tables',
    width: 1.24, height: 0.46, depth: 0.68, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.46, width: 1.12, depth: 0.58 }],
  },
  round_table: {
    id: 'round_table', label: 'Round Table', category: 'tables',
    width: 1.08, height: 0.76, depth: 1.08, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.76, width: 0.94, depth: 0.94 }],
  },
  kotatsu_table: {
    id: 'kotatsu_table', label: 'Kotatsu Table', category: 'tables',
    width: 1.26, height: 0.42, depth: 1.26, supports: ['floor'], defaultColor: '#8474b8',
    surfaces: [{ id: 'top', y: 0.42, width: 0.92, depth: 0.92 }],
  },
  picnic_table: {
    id: 'picnic_table', label: 'Picnic Table', category: 'tables',
    width: 1.66, height: 0.76, depth: 1.42, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.76, width: 1.58, depth: 0.72 }],
    spots: [
      { id: 'front', kind: 'sit', x: 0, y: 0.44, z: 0.56, facing: Math.PI, exitX: 0, exitZ: 1.04 },
      { id: 'back', kind: 'sit', x: 0, y: 0.44, z: -0.56, facing: 0, exitX: 0, exitZ: -1.04 },
    ],
  },
  side_table: {
    id: 'side_table', label: 'Side Table', category: 'tables',
    width: 0.52, height: 0.56, depth: 0.52, supports: ['floor'], defaultColor: '#ad6943',
    surfaces: [{ id: 'top', y: 0.56, width: 0.44, depth: 0.44 }],
  },
  // ── Wall Decorations ──────────────────────────────────────────────────
  acoustic_panel: {
    id: 'acoustic_panel', label: 'Acoustic Panel', category: 'wall',
    width: 0.62, height: 0.62, depth: 0.08, supports: ['wall'], defaultColor: '#484d5e', defaultWallY: 1.52,
  },
  oval_art: {
    id: 'oval_art', label: 'Oval Painting', category: 'wall',
    width: 0.52, height: 0.68, depth: 0.06, supports: ['wall'], defaultColor: '#9c623e', defaultWallY: 1.56,
  },
  vinyl_frame: {
    id: 'vinyl_frame', label: 'Vinyl Frame', category: 'wall',
    width: 0.58, height: 0.42, depth: 0.06, supports: ['wall'], defaultColor: '#ad6943', defaultWallY: 1.56,
  },
  striped_awning: {
    id: 'striped_awning', label: 'Awning', category: 'plants',
    width: 1.48, height: 0.52, depth: 0.56, supports: ['wall'], defaultColor: '#e05852', defaultWallY: 2.04,
  },
  wall_banner: {
    id: 'wall_banner', label: 'Wall Banner', category: 'wall',
    width: 0.48, height: 0.78, depth: 0.06, supports: ['wall'], defaultColor: '#498a6b', defaultWallY: 1.62,
  },
  birdhouse: {
    id: 'birdhouse', label: 'Birdhouse', category: 'plants',
    width: 0.34, height: 0.38, depth: 0.28, supports: ['wall', 'surface'], defaultColor: '#6ea858', defaultWallY: 1.66,
  },
  cuckoo_clock: {
    id: 'cuckoo_clock', label: 'Cuckoo Clock', category: 'wall',
    width: 0.34, height: 0.56, depth: 0.14, supports: ['wall'], defaultColor: '#9c623e', defaultWallY: 1.72,
  },
  wall_clock: {
    id: 'wall_clock', label: 'Wall Clock', category: 'wall',
    width: 0.42, height: 0.42, depth: 0.06, supports: ['wall'], defaultColor: '#eef1f5', defaultWallY: 1.72,
  },
  curtains_open: {
    id: 'curtains_open', label: 'Open Curtains', category: 'doors_windows',
    width: 1.56, height: 1.48, depth: 0.14, supports: ['wall'], defaultColor: '#8474b8', defaultWallY: 0.9,
  },
  curtains_closed: {
    id: 'curtains_closed', label: 'Closed Curtains', category: 'doors_windows',
    width: 1.52, height: 1.48, depth: 0.14, supports: ['wall'], defaultColor: '#76a766', defaultWallY: 0.9,
  },
  wall_heart: {
    id: 'wall_heart', label: 'Wall Heart', category: 'wall',
    width: 0.44, height: 0.42, depth: 0.06, supports: ['wall'], defaultColor: '#e05858', defaultWallY: 1.6,
  },
  round_mirror: {
    id: 'round_mirror', label: 'Round Mirror', category: 'wall',
    width: 0.68, height: 0.68, depth: 0.06, supports: ['wall'], defaultColor: '#ad6943', defaultWallY: 1.56,
  },
  pegboard: {
    id: 'pegboard', label: 'Pegboard', category: 'cabinets',
    width: 0.72, height: 0.72, depth: 0.14, supports: ['wall'], defaultColor: '#ad6943', defaultWallY: 1.48,
  },
  wall_radiator: {
    id: 'wall_radiator', label: 'Radiator', category: 'wall',
    width: 0.92, height: 0.58, depth: 0.14, supports: ['wall', 'floor'], defaultColor: '#e8ecf2', defaultWallY: 0.44,
  },
  towel_warmer: {
    id: 'towel_warmer', label: 'Towel Warmer', category: 'bathroom',
    width: 0.56, height: 1.08, depth: 0.14, supports: ['wall'], defaultColor: '#8474b8', defaultWallY: 1.28,
  },
  hex_shelf: {
    id: 'hex_shelf', label: 'Hexagon Shelf', category: 'cabinets',
    width: 0.52, height: 0.48, depth: 0.18, supports: ['wall'], defaultColor: '#c48a62', defaultWallY: 1.56,
  },
  strap_shelf: {
    id: 'strap_shelf', label: 'Strap Shelf', category: 'cabinets',
    width: 0.88, height: 0.28, depth: 0.22, supports: ['wall'], defaultColor: '#ad6943', defaultWallY: 1.56,
  },
  double_shelf: {
    id: 'double_shelf', label: 'Double Shelf', category: 'cabinets',
    width: 0.88, height: 0.62, depth: 0.22, supports: ['wall'], defaultColor: '#ad6943', defaultWallY: 1.56,
  },
  wall_tiles: {
    id: 'wall_tiles', label: 'Wall Tiles', category: 'wall',
    width: 0.78, height: 0.78, depth: 0.05, supports: ['wall'], defaultColor: '#eef1f5', defaultWallY: 1.42,
  },
  memo_board: {
    id: 'memo_board', label: 'Memo Board', category: 'wall',
    width: 0.84, height: 0.58, depth: 0.05, supports: ['wall'], defaultColor: '#dce0ea', defaultWallY: 1.54,
  },
  wood_slat_panel: {
    id: 'wood_slat_panel', label: 'Wood Slat Panel', category: 'wall',
    width: 0.86, height: 1.68, depth: 0.06, supports: ['wall'], defaultColor: '#ad6943', defaultWallY: 1.18,
  },
  // ── Windows ───────────────────────────────────────────────────────────
  window_shutter: {
    id: 'window_shutter', label: 'Shutter', category: 'doors_windows',
    width: 0.54, height: 1.24, depth: 0.07, supports: ['wall'], defaultColor: '#ad6943', defaultWallY: 1.46,
  },
  oval_window: {
    id: 'oval_window', label: 'Oval Window', category: 'doors_windows',
    width: 0.68, height: 1.26, depth: 0.14, supports: ['wall'], defaultColor: '#eef1f5', defaultWallY: 1.48,
  },
  casement_window: {
    id: 'casement_window', label: 'Casement Window', category: 'doors_windows',
    width: 1.42, height: 1.24, depth: 0.14, supports: ['wall'], defaultColor: '#eef1f5', defaultWallY: 1.48,
  },
  gothic_window: {
    id: 'gothic_window', label: 'Pointed Window', category: 'doors_windows',
    width: 0.86, height: 1.38, depth: 0.14, supports: ['wall'], defaultColor: '#eef1f5', defaultWallY: 1.48,
  },
  round_window: {
    id: 'round_window', label: 'Round Window', category: 'doors_windows',
    width: 0.96, height: 0.96, depth: 0.14, supports: ['wall'], defaultColor: '#eef1f5', defaultWallY: 1.56,
  },
  arched_window: {
    id: 'arched_window', label: 'Arched Window', category: 'doors_windows',
    width: 0.92, height: 1.42, depth: 0.14, supports: ['wall'], defaultColor: '#eef1f5', defaultWallY: 1.48,
  },
  blinds_window: {
    id: 'blinds_window', label: 'Blinds Window', category: 'doors_windows',
    width: 0.94, height: 1.32, depth: 0.14, supports: ['wall'], defaultColor: '#8474b8', defaultWallY: 1.48,
  },
  panoramic_window: {
    id: 'panoramic_window', label: 'Wide Window', category: 'doors_windows',
    width: 1.78, height: 0.96, depth: 0.14, supports: ['wall'], defaultColor: '#eef1f5', defaultWallY: 1.54,
  },
} as const satisfies Record<string, Omit<CatalogItem, 'id'> & { id: string }>;

export type CatalogId = keyof typeof catalog;

export function getCatalogItem(type: string): CatalogItem | undefined {
  return Object.hasOwn(catalog, type) ? catalog[type as CatalogId] : undefined;
}
