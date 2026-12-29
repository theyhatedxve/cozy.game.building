import { stairStyles, type StairSettings } from './stairSettings';

export type StairPoint = readonly [x: number, z: number];

export interface StairFlight {
  start: StairPoint;
  end: StairPoint;
}

export const SPIRAL_RADIUS = 1.28;
export const SPIRAL_STEPS = 20;
export const SPIRAL_ARC = 3 * Math.PI / SPIRAL_STEPS;
export const FLIGHT_STEPS = 16;
const TURN_Z = 1.9;
const SWITCHBACK_OFFSET = 1.45;
const CORNER_ENTRY_X = 2.55;
const STRAIGHT_RUN = 3.1;

// Each plan starts at the upper exit (0, 0) and extends toward positive Z.
export function stairPlan(style: StairSettings['style']) {
  const { width } = stairStyles[style];
  const half = width / 2;
  let bounds = { left: -half, right: half, back: 0, front: STRAIGHT_RUN };
  let entry: StairPoint = [0, STRAIGHT_RUN];
  let approach: StairPoint = [0, 1];
  let flights: StairFlight[] = [{ start: entry, end: [0, 0] }];
  let platform: typeof bounds | undefined;

  if (style === 'spiral') {
    bounds = { left: -SPIRAL_RADIUS, right: SPIRAL_RADIUS, back: 0, front: 2 * SPIRAL_RADIUS };
    entry = [0, bounds.front];
    flights = [];
  } else if (style === 'lShape' || style === 'uShape') {
    const corner = style === 'lShape';
    const right = corner ? CORNER_ENTRY_X : SWITCHBACK_OFFSET + half;
    bounds = { left: -half, right, back: 0, front: TURN_Z + width };
    platform = { ...bounds, back: TURN_Z, right: corner ? half : right };
    entry = corner ? [right, TURN_Z + half] : [SWITCHBACK_OFFSET, 0];
    approach = corner ? [1, 0] : [0, -1];
    flights = [
      { start: entry, end: corner ? [half, TURN_Z + half] : [SWITCHBACK_OFFSET, TURN_Z] },
      { start: [0, TURN_Z], end: [0, 0] },
    ];
  }
  return { width, bounds, entry, approach, flights, platform };
}
