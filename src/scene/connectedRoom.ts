import { Group, type Vector3 } from 'three';
import type { Room } from '../state/room';
import { activeUpperLayout, hasUpperFloor, planDimensions, roomOnFloor, upperPlanOffset } from '../state/roomFloors';
import { FLOOR_RISE } from '../state/stairs';
import { createRoom } from './room';
import { buildStairs } from './stairGeometry';

export function createConnectedRoom(room: Room) {
  const active = createRoom(room);
  const model = new Group();
  const isUpper = Boolean(activeUpperLayout(room));
  model.add(active.model);
  const companion = hasUpperFloor(room) ? roomOnFloor(room, 2) : undefined;
  const other = companion && createRoom(companion);
  const dimensions = planDimensions(room);
  const otherDimensions = companion && planDimensions(companion);
  if (other) {
    const direction = isUpper ? -1 : 1;
    other.model.position.set(0, FLOOR_RISE * direction, upperPlanOffset(room) * direction);
    model.add(other.model);
  }
  const stairs = buildStairs(room);
  if (stairs) model.add(stairs);

  return {
    ...active,
    model,
    other,
    stairs,
    cutaway(angle: number, eye?: Vector3) {
      if (other) other.model.visible = isUpper;
      // A perspective camera can move inside the perimeter. Keep every wall
      // whose interior face is visible, including both sides when looking down.
      function update(floor: typeof active, [width, depth]: ReturnType<typeof planDimensions>) {
        const { walls, model } = floor;
        if (!eye) {
          const paired = walls[0].visible === walls[2].visible || walls[1].visible === walls[3].visible;
          return floor.cutaway(angle) || paired;
        }
        const x = eye.x - model.position.x;
        const z = eye.z - model.position.z;
        const visible = [z > -depth / 2, x > -width / 2, z < depth / 2, x < width / 2];
        const roofHidden = floor.roofGroup ? floor.roofGroup.visible : false;
        if (floor.roofGroup) floor.roofGroup.visible = false;
        const changed = roofHidden || walls.some((wall, i) => wall.visible !== visible[i]);
        if (changed) walls.forEach((wall, i) => { wall.visible = visible[i]; });
        return changed;
      }
      const changed = update(active, dimensions);
      return (other && otherDimensions ? update(other, otherDimensions) : false) || changed;
    },
    showAllWalls() {
      active.showAllWalls();
      if (other) {
        other.model.visible = true;
        other.showAllWalls();
      }
    },
  };
}
