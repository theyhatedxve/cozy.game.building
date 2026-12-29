export const DIVISION_GRID = 4;

export type DivisionStyle = 'wall' | 'doorway';
export type DivisionDoorStyle = 'open' | 'wood' | 'glass' | 'arched' | 'garage';

export const DIVISION_DOOR_STYLES: readonly { id: DivisionDoorStyle; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'wood', label: 'Wood' },
  { id: 'glass', label: 'Glass' },
  { id: 'arched', label: 'Arched' },
  { id: 'garage', label: 'Garage' },
];

export interface RoomDivision {
  axis: 'v' | 'h';
  col: number;
  row: number;
  style: DivisionStyle;
  doorStyle?: DivisionDoorStyle;
}

export function divisionKey(d: Pick<RoomDivision, 'axis' | 'col' | 'row'>): string {
  return `${d.axis}:${d.col},${d.row}`;
}

export function validDivisions(raw: unknown): raw is RoomDivision[] {
  if (!Array.isArray(raw) || raw.length > 48) return false;
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') return false;
    const d = item as RoomDivision;
    if (d.axis !== 'v' && d.axis !== 'h') return false;
    if (d.style !== 'wall' && d.style !== 'doorway') return false;
    if (d.doorStyle !== undefined && !['open', 'wood', 'glass', 'arched', 'garage'].includes(d.doorStyle)) return false;
    if (!Number.isInteger(d.col) || !Number.isInteger(d.row)) return false;
    if (d.axis === 'v' && (d.col < 1 || d.col >= DIVISION_GRID || d.row < 0 || d.row >= DIVISION_GRID)) return false;
    if (d.axis === 'h' && (d.col < 0 || d.col >= DIVISION_GRID || d.row < 1 || d.row >= DIVISION_GRID)) return false;
    const k = divisionKey(d);
    if (seen.has(k)) return false;
    seen.add(k);
  }
  return true;
}

export function sameDivisions(a: readonly RoomDivision[] | undefined, b: readonly RoomDivision[] | undefined): boolean {
  const aa = a ?? [];
  const bb = b ?? [];
  if (aa.length !== bb.length) return false;
  const mapA = new Map(aa.map(d => [divisionKey(d), `${d.style}:${d.doorStyle ?? 'open'}`]));
  return bb.every(d => mapA.get(divisionKey(d)) === `${d.style}:${d.doorStyle ?? 'open'}`);
}

export function cycleDivision(
  existing: readonly RoomDivision[] | undefined,
  axis: 'v' | 'h',
  col: number,
  row: number,
  doorStyle: DivisionDoorStyle = 'wood',
): RoomDivision[] {
  const list = (existing ?? []).map(d => ({ ...d }));
  const key = divisionKey({ axis, col, row });
  const idx = list.findIndex(d => divisionKey(d) === key);
  if (idx === -1) {
    list.push({ axis, col, row, style: 'wall' });
  } else if (list[idx].style === 'wall') {
    list[idx].style = 'doorway';
    list[idx].doorStyle = doorStyle;
  } else {
    list.splice(idx, 1);
  }
  return list;
}

export function applyDoorStyleToDivisions(
  existing: readonly RoomDivision[] | undefined,
  doorStyle: DivisionDoorStyle,
): RoomDivision[] {
  return (existing ?? []).map(d => (d.style === 'doorway' ? { ...d, doorStyle } : { ...d }));
}

export interface DivisionPreset {
  id: string;
  label: string;
  divisions: readonly RoomDivision[];
}

export const DIVISION_PRESETS: readonly DivisionPreset[] = [
  {
    id: 'open',
    label: 'Open',
    divisions: [],
  },
  {
    id: 'split',
    label: 'Split',
    divisions: [
      { axis: 'v', col: 2, row: 0, style: 'wall' },
      { axis: 'v', col: 2, row: 1, style: 'doorway' },
      { axis: 'v', col: 2, row: 2, style: 'wall' },
      { axis: 'v', col: 2, row: 3, style: 'wall' },
    ],
  },
  {
    id: 'garage',
    label: 'Garage',
    divisions: [
      { axis: 'v', col: 3, row: 0, style: 'wall' },
      { axis: 'v', col: 3, row: 1, style: 'doorway' },
      { axis: 'v', col: 3, row: 2, style: 'wall' },
      { axis: 'v', col: 3, row: 3, style: 'wall' },
    ],
  },
  {
    id: 'corner',
    label: 'Inner Room',
    divisions: [
      { axis: 'v', col: 2, row: 0, style: 'wall' },
      { axis: 'v', col: 2, row: 1, style: 'wall' },
      { axis: 'h', col: 0, row: 2, style: 'wall' },
      { axis: 'h', col: 1, row: 2, style: 'doorway' },
    ],
  },
  {
    id: 'three',
    label: '3 Rooms',
    divisions: [
      { axis: 'v', col: 2, row: 0, style: 'wall' },
      { axis: 'v', col: 2, row: 1, style: 'doorway' },
      { axis: 'v', col: 2, row: 2, style: 'wall' },
      { axis: 'v', col: 2, row: 3, style: 'wall' },
      { axis: 'h', col: 2, row: 2, style: 'doorway' },
      { axis: 'h', col: 3, row: 2, style: 'wall' },
    ],
  },
];
