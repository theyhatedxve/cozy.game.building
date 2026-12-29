import type { Room, RoomItem, WallIndex } from './room';
import { activeUpperLayout, planDimensions, planWall, WALL_THICKNESS } from './roomFloors';

export const BACKYARD_GROUNDS = ['grass', 'stone', 'gravel', 'deck'] as const;
export type BackyardGround = typeof BACKYARD_GROUNDS[number];

export const BACKYARD_FENCES = ['picket', 'slat', 'hedge', 'stone', 'none'] as const;
export type BackyardFence = typeof BACKYARD_FENCES[number];

export const BACKYARD_SIZES = ['compact', 'medium', 'large'] as const;
export type BackyardSize = typeof BACKYARD_SIZES[number];

export const PLOT_STAGES = ['empty', 'sprout', 'growing', 'ready'] as const;
export type PlotStage = typeof PLOT_STAGES[number];

export interface BackyardSettings {
  enabled: boolean;
  wall: WallIndex;
  size: BackyardSize;
  ground: BackyardGround;
  fence: BackyardFence;
  doorPosition?: number;
}

export const BACKYARD_DEPTHS: Record<BackyardSize, number> = {
  compact: 3.8,
  medium: 5.2,
  large: 6.6,
};

export function defaultBackyard(): BackyardSettings {
  return {
    enabled: false,
    wall: 0,
    size: 'medium',
    ground: 'grass',
    fence: 'picket',
    doorPosition: 50,
  };
}

export function validBackyard(raw: unknown): raw is BackyardSettings {
  if (!raw || typeof raw !== 'object') return false;
  const b = raw as BackyardSettings;
  if (typeof b.enabled !== 'boolean') return false;
  if (![0, 1, 2, 3].includes(b.wall)) return false;
  if (!BACKYARD_SIZES.includes(b.size)) return false;
  if (!BACKYARD_GROUNDS.includes(b.ground)) return false;
  if (!BACKYARD_FENCES.includes(b.fence)) return false;
  if (
    b.doorPosition !== undefined &&
    (!Number.isFinite(b.doorPosition) || b.doorPosition < 0 || b.doorPosition > 100)
  ) return false;
  return true;
}

export function cloneBackyard(b?: BackyardSettings): BackyardSettings | undefined {
  if (!b) return undefined;
  return {
    enabled: b.enabled,
    wall: b.wall,
    size: b.size,
    ground: b.ground,
    fence: b.fence,
    ...(b.doorPosition !== undefined ? { doorPosition: b.doorPosition } : {}),
  };
}

export function sameBackyard(a?: BackyardSettings, b?: BackyardSettings): boolean {
  const ae = Boolean(a?.enabled);
  const be = Boolean(b?.enabled);
  if (!ae && !be) return true;
  if (ae !== be || !a || !b) return false;
  return (
    a.wall === b.wall &&
    a.size === b.size &&
    a.ground === b.ground &&
    a.fence === b.fence &&
    (a.doorPosition ?? 50) === (b.doorPosition ?? 50)
  );
}

export function backyardPlan(room: Room, dimensions = planDimensions(room)) {
  if (activeUpperLayout(room)) return undefined;
  const settings = room.backyard;
  if (!settings?.enabled) return undefined;

  const frame = planWall(room, settings.wall, dimensions);
  if (!frame) return undefined;

  const width = Math.max(4.4, frame.length);
  const depth = BACKYARD_DEPTHS[settings.size];
  const sin = Math.round(Math.sin(frame.yaw));
  const cos = Math.round(Math.cos(frame.yaw));
  const x = frame.x;
  const z = frame.z;
  const doorTravel = Math.max(0, frame.length - 1.3);
  const doorCenter = ((settings.doorPosition ?? 50) / 100 - 0.5) * doorTravel;
  const doorX = x + doorCenter * cos;
  const doorZ = z - doorCenter * sin;

  const door: RoomItem = {
    id: `${room.id}:backyard:${settings.wall}`,
    type: 'glass_door',
    support: { kind: 'wall', wall: settings.wall },
    position: [doorCenter, 0, 0],
    rotation: [0, 0, 0],
    color: '#7c5338',
    lampOn: false,
    photoId: null,
  };

  return {
    settings,
    wall: settings.wall,
    frame,
    width,
    depth,
    edge: WALL_THICKNESS + depth,
    sin,
    cos,
    x,
    z,
    doorCenter,
    doorX,
    doorZ,
    door,
  };
}

export type Backyard = NonNullable<ReturnType<typeof backyardPlan>>;

export function inBackyard(b: Backyard, wx: number, wz: number, margin = 0): boolean {
  const along = (wx - b.x) * b.cos - (wz - b.z) * b.sin;
  const outward = -(wx - b.x) * b.sin - (wz - b.z) * b.cos;
  return (
    Math.abs(along) <= b.width / 2 - margin &&
    outward >= -margin &&
    outward <= b.edge - margin
  );
}

export function backyardCenter(b: Backyard): [number, number] {
  const out = WALL_THICKNESS + b.depth * 0.52;
  return [b.x - out * b.sin, b.z - out * b.cos];
}

export function backyardPlotAction(stage: PlotStage): { action: 'plant' | 'water' | 'harvest'; label: string } {
  if (stage === 'empty') return { action: 'plant', label: 'Plant' };
  if (stage === 'ready') return { action: 'harvest', label: 'Harvest' };
  return { action: 'water', label: 'Water' };
}

export function nextPlotState(currentStage: PlotStage): {
  action: 'plant' | 'water' | 'harvest';
  stage: PlotStage;
  watered: boolean;
} {
  if (currentStage === 'empty') return { action: 'plant', stage: 'sprout', watered: false };
  if (currentStage === 'sprout') return { action: 'water', stage: 'growing', watered: true };
  if (currentStage === 'growing') return { action: 'water', stage: 'ready', watered: true };
  return { action: 'harvest', stage: 'empty', watered: false };
}
