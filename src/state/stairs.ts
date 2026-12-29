import { sizes, type Room } from './room';
import { activeUpperLayout, hasUpperFloor, planDimensions, upperFloorLayout, upperPlanOffset } from './roomFloors';
import { stairPlan } from './stairPlans';
import type { StairSettings } from './stairSettings';

export const FLOOR_RISE = 3.06;
const LANDING = 0.72;
const LANDING_CLEARANCE = LANDING + 0.35;

export function stairPositionLimits(size: Room['size'], style: StairSettings['style'], dimensions: readonly [number, number] = sizes[size]) {
  const [width, depth] = dimensions;
  const { bounds, approach } = stairPlan(style);
  const frontClearance = approach[1] > 0 ? LANDING_CLEARANCE : 0.4;
  return {
    x: {
      min: -width / 2 - bounds.left + 0.4,
      max: width / 2 - bounds.right - (approach[0] ? LANDING_CLEARANCE : 0.4),
    },
    topZ: { min: -depth / 2 + LANDING_CLEARANCE, max: depth / 2 - bounds.front - frontClearance },
  };
}

export function stairSettingsFor(room: Room): StairSettings {
  const dimensions = upperFloorLayout(room) === 'balcony' ? planDimensions(room) : room.customSize ?? sizes[room.size];
  const [width] = dimensions;
  const stairs = room.stairs ?? { style: 'timber', x: -width / 2 + 1.25, topZ: -0.7 };
  const limits = stairPositionLimits(room.size, stairs.style, dimensions);
  return {
    style: stairs.style,
    x: Math.max(limits.x.min, Math.min(limits.x.max, stairs.x)),
    topZ: Math.max(limits.topZ.min, Math.min(limits.topZ.max, stairs.topZ)),
  };
}

export function staircase(room: Room) {
  if (!hasUpperFloor(room)) return null;
  const { x, style, topZ: fullFloorTopZ } = stairSettingsFor(room);
  const upper = activeUpperLayout(room);
  const loft = upperFloorLayout(room) === 'loft';
  const offset = upper ? upperPlanOffset(room) : 0;
  const topZ = (loft ? 0 : fullFloorTopZ) - offset;
  const plan = stairPlan(style);
  // Keep the bottom tread and an approach inside short rooms, including lofts.
  const depth = upperFloorLayout(room) === 'balcony' ? planDimensions(room)[1] : (room.customSize ?? sizes[room.size])[1];
  const clearance = plan.approach[1] > 0 ? LANDING_CLEARANCE : 0.4;
  const available = depth / 2 - clearance - (loft ? 0 : fullFloorTopZ);
  const runScale = Math.max(0.1, Math.min(1, available / plan.bounds.front));
  const bounds = {
    left: plan.bounds.left + x, right: plan.bounds.right + x,
    back: topZ, front: plan.bounds.front * runScale + topZ,
  };
  return { ...plan, bounds, runScale, style, x, topZ, baseY: upper ? -FLOOR_RISE : 0, loft };
}

export function stairOpening(room: Room) {
  const stairs = staircase(room);
  if (!stairs || !activeUpperLayout(room) || stairs.loft) return null;
  return stairs.bounds;
}

export function stairLanding(room: Room) {
  const stairs = staircase(room);
  if (!stairs) return null;
  if (activeUpperLayout(room)) return { x: stairs.x, z: stairs.topZ - LANDING };
  return {
    x: stairs.x + stairs.entry[0] + stairs.approach[0] * LANDING,
    z: stairs.topZ + stairs.entry[1] * stairs.runScale + stairs.approach[1] * LANDING,
  };
}

export function stairObstacle(room: Room) {
  const stairs = staircase(room);
  if (!stairs) return null;
  if (activeUpperLayout(room)) return stairOpening(room);
  return stairs.bounds;
}

export function reservedStairSpace(room: Room) {
  const stairs = staircase(room);
  if (!stairs) return null;
  const upper = activeUpperLayout(room);
  const { left, right, back, front } = stairs.bounds;
  return {
    left: left - 0.08,
    right: right + (upper ? 0 : stairs.approach[0] * LANDING_CLEARANCE) + 0.08,
    back: back - (upper || stairs.approach[1] < 0 ? LANDING_CLEARANCE : 0),
    front: upper && stairs.loft ? back : front + (upper ? 0 : Math.max(0, stairs.approach[1]) * LANDING_CLEARANCE),
  };
}
