export const SHAPE_GRID = 6; // 6x6 cells in the draw/extend editor
export const SHAPE_CELL_SIZE = 2; // each cell is 2m x 2m

export interface ShapePreset {
  id: string;
  label: string;
  cells: string[] | undefined; // undefined = fixed rectangle (uses Width x Depth)
}

export function cellKey(c: number, r: number): string {
  return `${c},${r}`;
}

export function parseCell(key: string): [number, number] | null {
  const m = /^(-?\d+),(-?\d+)$/.exec(key);
  if (!m) return null;
  const c = Number(m[1]);
  const r = Number(m[2]);
  if (!Number.isInteger(c) || !Number.isInteger(r) || c < 0 || c >= SHAPE_GRID || r < 0 || r >= SHAPE_GRID) {
    return null;
  }
  return [c, r];
}

export function validFloorShape(raw: unknown): raw is string[] {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > SHAPE_GRID * SHAPE_GRID) return false;
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string' || seen.has(item) || !parseCell(item)) return false;
    seen.add(item);
  }
  return true;
}

export function sameFloorShape(a?: string[], b?: string[]): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  const setB = new Set(b);
  for (let i = 0; i < a.length; i++) if (!setB.has(a[i])) return false;
  return true;
}

export function shapeBounds(cells: readonly string[]): {
  minC: number; maxC: number; minR: number; maxR: number;
  width: number; depth: number; centerC: number; centerR: number;
} {
  let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
  for (const k of cells) {
    const p = parseCell(k);
    if (!p) continue;
    if (p[0] < minC) minC = p[0];
    if (p[0] > maxC) maxC = p[0];
    if (p[1] < minR) minR = p[1];
    if (p[1] > maxR) maxR = p[1];
  }
  if (!Number.isFinite(minC)) return { minC: 0, maxC: 0, minR: 0, maxR: 0, width: 4, depth: 4, centerC: 0, centerR: 0 };
  return {
    minC,
    maxC,
    minR,
    maxR,
    width: (maxC - minC + 1) * SHAPE_CELL_SIZE,
    depth: (maxR - minR + 1) * SHAPE_CELL_SIZE,
    centerC: (minC + maxC) / 2,
    centerR: (minR + maxR) / 2,
  };
}

export function cellWorldCenter(c: number, r: number, bounds: ReturnType<typeof shapeBounds>): [number, number] {
  return [
    (c - bounds.centerC) * SHAPE_CELL_SIZE,
    (r - bounds.centerR) * SHAPE_CELL_SIZE,
  ];
}

function rectCells(c0: number, r0: number, c1: number, r1: number): string[] {
  const out: string[] = [];
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) out.push(cellKey(c, r));
  }
  return out;
}

export function cellsFromRect(width: number, depth: number): string[] {
  const cols = Math.max(2, Math.min(SHAPE_GRID, Math.round(width / SHAPE_CELL_SIZE)));
  const rows = Math.max(2, Math.min(SHAPE_GRID, Math.round(depth / SHAPE_CELL_SIZE)));
  const c0 = Math.floor((SHAPE_GRID - cols) / 2);
  const r0 = Math.floor((SHAPE_GRID - rows) / 2);
  return rectCells(c0, r0, c0 + cols - 1, r0 + rows - 1);
}

export const SHAPE_PRESETS: readonly ShapePreset[] = [
  { id: 'rect', label: 'Box', cells: undefined },
  {
    id: 'l-right',
    label: 'L-Shape',
    cells: [...rectCells(1, 1, 2, 4), ...rectCells(3, 3, 4, 4)],
  },
  {
    id: 'l-left',
    label: 'Rev L',
    cells: [...rectCells(3, 1, 4, 4), ...rectCells(1, 3, 2, 4)],
  },
  {
    id: 'u-shape',
    label: 'U-Shape',
    cells: [...rectCells(1, 1, 4, 2), '1,3', '1,4', '4,3', '4,4'],
  },
  {
    id: 't-shape',
    label: 'T-Shape',
    cells: [...rectCells(1, 1, 4, 2), '2,3', '3,3', '2,4', '3,4'],
  },
  {
    id: 'plus',
    label: 'Cross',
    cells: [...rectCells(2, 1, 3, 4), '1,2', '1,3', '4,2', '4,3'],
  },
  {
    id: 'nook',
    label: 'Alcove',
    cells: [...rectCells(1, 2, 4, 4), '2,1', '3,1'],
  },
  {
    id: 'z-step',
    label: 'Z-Step',
    cells: [...rectCells(1, 1, 3, 2), ...rectCells(2, 3, 4, 4)],
  },
];
