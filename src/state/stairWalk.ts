import type { Room } from './room';
import { roomOnFloor, type RoomFloor } from './roomFloors';
import { FLIGHT_STEPS, SPIRAL_ARC, SPIRAL_RADIUS, SPIRAL_STEPS } from './stairPlans';
import { FLOOR_RISE, staircase, stairLanding } from './stairs';
import { isStandingClear, PLAYER_RADIUS, type ActivePose } from './walk';

type Stair = NonNullable<ReturnType<typeof staircase>>;
type Point = { x: number; y: number; z: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// Both plans use the same physical staircase, with different local origins.
// Follow the tread centers in the departure floor's coordinate system.
function route(stair: Stair, pose: ActivePose, up: boolean) {
  const points: Point[] = [];
  function add(x: number, y: number, z: number) {
    points.push({ x: stair.x + x, y: stair.baseY + y, z: stair.topZ + z * stair.runScale });
  }
  if (stair.style === 'spiral') {
    const radius = SPIRAL_RADIUS * 0.66;
    add(0, 0, 2 * SPIRAL_RADIUS);
    for (let i = 1; i <= SPIRAL_STEPS; i++) {
      const angle = Math.PI / 2 + (i - 0.5) * SPIRAL_ARC;
      add(radius * Math.cos(angle), FLOOR_RISE * i / SPIRAL_STEPS, SPIRAL_RADIUS + radius * Math.sin(angle));
    }
    add(0, FLOOR_RISE, 0);
  } else {
    const steps = FLIGHT_STEPS / stair.flights.length;
    stair.flights.forEach(({ start, end }, index) => {
      if (index && stair.platform) {
        // Walk across the level landing between flights before turning.
        const middleZ = (stair.platform.back + stair.platform.front) / 2;
        if (stair.style === 'uShape') add(stair.entry[0], FLOOR_RISE / 2, middleZ);
        add(0, FLOOR_RISE / 2, middleZ);
      }
      for (let i = 0; i <= steps; i++) {
        const t = Math.max(0, i - 0.5) / steps;
        add(start[0] + (end[0] - start[0]) * t, FLOOR_RISE * (index * steps + i) / FLIGHT_STEPS,
          start[1] + (end[1] - start[1]) * t);
      }
      add(end[0], FLOOR_RISE * (index + 1) / stair.flights.length, end[1]);
    });
  }
  if (!up) points.reverse();
  points.unshift({ x: pose.x, y: 0, z: pose.z });
  return points;
}

function createPath(points: Point[]) {
  const lengths = [0];
  const phases = [Math.PI * 2];
  for (let i = 1; i < points.length; i++) {
    const run = distance(points[i - 1], points[i]);
    lengths.push(lengths[i - 1] + run);
    const flat = points[i].y === points[i - 1].y;
    phases.push(phases[i - 1] + (flat ? run * 5 : Math.PI));
  }
  const length = lengths[lengths.length - 1];
  function sample(at: number) {
    if (at <= 0) return { ...points[0], stairPhase: 0 };
    if (at >= length) return { ...points[points.length - 1], stairPhase: 0 };
    const i = lengths.findIndex(d => d >= at);
    const a = points[i - 1];
    const b = points[i];
    const t = (at - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
    // Ease the vertical component of each step while keeping horizontal motion continuous.
    const rise = t * t * (3 - 2 * t);
    const stairPhase = phases[i - 1] + t * (phases[i] - phases[i - 1]);
    return { stairPhase, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * rise, z: a.z + (b.z - a.z) * t };
  }
  return { length, sample };
}

export function approachStairs(room: Room, floor: RoomFloor, pose: ActivePose, vx: number, vy: number, step: number) {
  const stair = staircase(room);
  if (!stair || pose.jump) return;
  const up = floor === 1;
  const [ax, az] = up ? stair.approach : [0, -1];
  const x = pose.x - stair.x - (up ? stair.entry[0] : 0);
  const z = pose.z - stair.topZ - (up ? stair.entry[1] * stair.runScale : 0);
  const outside = x * ax + z * az;
  if (outside < 0 || outside > PLAYER_RADIUS + 0.16 + step ||
      Math.abs(x * az - z * ax) > stair.width / 2 - PLAYER_RADIUS * 0.75) return;
  const stickAngle = Math.atan2(vx, vy);
  const heading = pose.facing - stickAngle;
  if (Math.sin(heading) * ax + Math.cos(heading) * az > -0.55) return;

  const nextFloor: RoomFloor = up ? 2 : 1;
  const target = roomOnFloor(room, 2);
  const landing = stairLanding(target);
  if (!landing || !isStandingClear(target, landing.x, landing.z)) return 'blocked';
  const dest = staircase(target)!;
  const points = route(stair, pose, up);
  points.push({ x: landing.x, y: up ? FLOOR_RISE : -FLOOR_RISE, z: landing.z + stair.topZ - dest.topZ });
  const path = createPath(points);
  let progress = 0;

  return {
    stillValid(updated: Room) {
      const current = staircase(updated);
      const other = roomOnFloor(updated, 2);
      const end = stairLanding(other);
      return current && current.style === stair.style && current.x === stair.x && current.topZ === stair.topZ &&
        current.runScale === stair.runScale && end && end.x === landing.x && end.z === landing.z &&
        isStandingClear(other, end.x, end.z);
    },
    advance(vx: number, vy: number, step: number) {
      const input = vx * Math.sin(stickAngle) + vy * Math.cos(stickAngle);
      const previous = progress;
      progress = Math.max(0, Math.min(path.length, previous + input * step * 0.46));
      const before = path.sample(progress - 0.32);
      const after = path.sample(progress + 0.32);
      const facing = Math.atan2(after.x - before.x, after.z - before.z) + stickAngle;
      const arrived = progress >= path.length;
      const position = arrived ? { ...landing, y: 0, stairPhase: 0 } : path.sample(progress);
      return { ...position, facing, moved: Math.abs(progress - previous),
        climbing: progress > 0 && !arrived, floor: arrived ? nextFloor : floor };
    },
  };
}
