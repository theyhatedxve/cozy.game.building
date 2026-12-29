import { backyardPlan, inBackyard } from './backyard';
import { balconyPlan, onDeck } from './balcony';
import { dividerBoxes } from './divisionLayout';
import { getCatalogItem, type CatalogId, type CatalogItem } from '../furniture/catalog';
import { normalizeYaw, type Room, type RoomItem, type Support, type WallIndex } from './room';
import { planDimensions, planWall, WALL_THICKNESS } from './roomFloors';
import { reservedStairSpace } from './stairs';
import { isDoorType, isWindowType } from './windowCutouts';

const WINDOW_DRESSING_TYPES = new Set([
  'curtains_open',
  'curtains_closed',
  'window_shutter',
  'striped_awning',
  'bunting_flags',
  'string_lights',
]);

function canWallPairOverlap(aType: string, bType: string): boolean {
  return (WINDOW_DRESSING_TYPES.has(aType) && isWindowType(bType))
    || (WINDOW_DRESSING_TYPES.has(bType) && isWindowType(aType));
}

export interface WorldPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface WorldBox {
  id: string;
  label: string;
  cx: number;
  cz: number;
  hw: number;
  hd: number;
  yaw: number;
  yMin: number;
  yMax: number;
  isRug: boolean;
}

const DEG = Math.PI / 180;
const EPS = 0.003;
export const ROOM_HEIGHT = 2.8;
export const GRID_STEP = 0.25;

export function snapValue(value: number, grid: boolean, step = GRID_STEP): number {
  return grid ? Math.round(value / step) * step : Math.round(value * 1000) / 1000;
}

export function ceilingMountY(def: CatalogItem, scale = 1): number {
  return Math.round((ROOM_HEIGHT - def.height * scale) * 1000) / 1000;
}

// Magnetically snap a floor item flush against room walls (and interior dividers)
// without ever clipping/overlapping into the wall.
export function snapFloorFlush(
  room: Room,
  item: RoomItem,
  rawX: number,
  rawZ: number,
  grid: boolean,
): [number, number] {
  const def = getCatalogItem(item.type);
  if (!def) return [snapValue(rawX, grid), snapValue(rawZ, grid)];
  const [roomW, roomD] = planDimensions(room);
  const s = item.scale ?? 1;
  const yaw = normalizeYaw(item.rotation[1]) * DEG;
  const hw = (def.width * s) / 2;
  const hd = (def.depth * s) / 2;
  const c = Math.abs(Math.cos(yaw));
  const sn = Math.abs(Math.sin(yaw));
  const extX = hw * c + hd * sn;
  const extZ = hw * sn + hd * c;

  const flushMinX = -roomW / 2 + extX;
  const flushMaxX = roomW / 2 - extX;
  const flushMinZ = -roomD / 2 + extZ;
  const flushMaxZ = roomD / 2 - extZ;

  const snapBand = grid ? 0.18 : 0.1;
  let x = snapValue(rawX, grid);
  let z = snapValue(rawZ, grid);

  if (flushMinX <= flushMaxX) {
    if (rawX <= flushMinX + snapBand) x = Math.round(flushMinX * 1000) / 1000;
    else if (rawX >= flushMaxX - snapBand) x = Math.round(flushMaxX * 1000) / 1000;
    else x = Math.max(flushMinX, Math.min(flushMaxX, x));
  }
  if (flushMinZ <= flushMaxZ) {
    if (rawZ <= flushMinZ + snapBand) z = Math.round(flushMinZ * 1000) / 1000;
    else if (rawZ >= flushMaxZ - snapBand) z = Math.round(flushMaxZ * 1000) / 1000;
    else z = Math.max(flushMinZ, Math.min(flushMaxZ, z));
  }

  // Also snap flush against interior room divider walls without overlapping them
  for (const div of dividerBoxes(room)) {
    const dc = Math.abs(Math.cos(div.yaw));
    const ds = Math.abs(Math.sin(div.yaw));
    const divExtX = div.hw * dc + div.hd * ds;
    const divExtZ = div.hw * ds + div.hd * dc;
    const overlapZ = z + extZ > div.cz - divExtZ && z - extZ < div.cz + divExtZ;
    const overlapX = x + extX > div.cx - divExtX && x - extX < div.cx + divExtX;
    if (overlapZ && divExtX < divExtZ) {
      const leftFace = div.cx - divExtX - extX - 0.004;
      const rightFace = div.cx + divExtX + extX + 0.004;
      if (Math.abs(rawX - leftFace) <= snapBand && rawX <= div.cx) x = Math.round(leftFace * 1000) / 1000;
      else if (Math.abs(rawX - rightFace) <= snapBand && rawX >= div.cx) x = Math.round(rightFace * 1000) / 1000;
    } else if (overlapX && divExtZ < divExtX) {
      const backFace = div.cz - divExtZ - extZ - 0.004;
      const frontFace = div.cz + divExtZ + extZ + 0.004;
      if (Math.abs(rawZ - backFace) <= snapBand && rawZ <= div.cz) z = Math.round(backFace * 1000) / 1000;
      else if (Math.abs(rawZ - frontFace) <= snapBand && rawZ >= div.cz) z = Math.round(frontFace * 1000) / 1000;
    }
  }

  return [x, z];
}

export function supportFrame(room: Room, support: Support, items = room.items): WorldPose | null {
  if (support.kind === 'floor') return { x: 0, y: 0, z: 0, yaw: 0 };
  if (support.kind === 'wall') return planWall(room, support.wall);
  const parent = items.find(entry => entry.id === support.itemId);
  if (!parent) return null;
  return itemWorldPose(room, parent, items);
}

export function localToWorld(frame: WorldPose, lx: number, ly: number, lz: number): [number, number, number] {
  const cos = Math.cos(frame.yaw);
  const sin = Math.sin(frame.yaw);
  return [
    frame.x + lx * cos + lz * sin,
    frame.y + ly,
    frame.z - lx * sin + lz * cos,
  ];
}

export function worldToLocal(frame: WorldPose, wx: number, wy: number, wz: number): [number, number, number] {
  const dx = wx - frame.x;
  const dz = wz - frame.z;
  const cos = Math.cos(frame.yaw);
  const sin = Math.sin(frame.yaw);
  return [
    dx * cos - dz * sin,
    wy - frame.y,
    dx * sin + dz * cos,
  ];
}

export function itemWorldPose(room: Room, item: RoomItem, items = room.items): WorldPose | null {
  const frame = supportFrame(room, item.support, items);
  if (!frame) return null;
  const [x, y, z] = localToWorld(frame, item.position[0], item.position[1], item.position[2]);
  return { x, y, z, yaw: frame.yaw + normalizeYaw(item.rotation[1]) * DEG };
}

export function itemWorldBox(room: Room, item: RoomItem, items = room.items): WorldBox | null {
  const def = getCatalogItem(item.type);
  const pose = itemWorldPose(room, item, items);
  if (!def || !pose) return null;
  const s = item.scale ?? 1;
  const zOffset = item.support.kind === 'wall' ? (def.depth * s) / 2 : 0;
  const [cx, , cz] = localToWorld(pose, 0, 0, zOffset);
  return {
    id: item.id,
    label: def.label,
    cx,
    cz,
    hw: (def.width * s) / 2,
    hd: (def.depth * s) / 2,
    yaw: pose.yaw,
    yMin: pose.y,
    yMax: pose.y + def.height * s,
    isRug: Boolean(def.isRug),
  };
}

// Returns true multi-part collision boxes for L-shaped furniture so players can walk
// (and place tables/chairs) inside the open inner pocket of L-couches and L-desks.
export function itemWorldBoxes(room: Room, item: RoomItem, items = room.items): WorldBox[] {
  const def = getCatalogItem(item.type);
  const pose = itemWorldPose(room, item, items);
  if (!def || !pose) return [];
  const s = item.scale ?? 1;
  const w = def.width * s;
  const d = def.depth * s;
  const yMin = pose.y;
  const yMax = pose.y + def.height * s;

  const makePart = (lx: number, lz: number, pw: number, pd: number): WorldBox => {
    const [cx, , cz] = localToWorld(pose, lx, 0, lz);
    return {
      id: item.id,
      label: def.label,
      cx,
      cz,
      hw: pw / 2,
      hd: pd / 2,
      yaw: pose.yaw,
      yMin,
      yMax,
      isRug: Boolean(def.isRug),
    };
  };

  if (item.type === 'sectional_sofa') {
    const wing = 0.88 * s;
    return [
      makePart(0, -d / 2 + wing / 2, w, wing),
      makePart(w / 2 - wing / 2, 0, wing, d),
    ];
  }
  if (item.type === 'chaise_sofa') {
    const backWing = 0.88 * s;
    const chaiseW = 0.84 * s;
    return [
      makePart(0, -d / 2 + backWing / 2, w, backWing),
      makePart(w / 2 - chaiseW / 2, 0, chaiseW, d),
    ];
  }
  if (item.type === 'l_desk') {
    const wing = 0.68 * s;
    return [
      makePart(0, -d / 2 + wing / 2, w, wing),
      makePart(-w / 2 + wing / 2, 0, wing, d),
    ];
  }

  const single = itemWorldBox(room, item, items);
  return single ? [single] : [];
}

function boxAxes(yaw: number): [[number, number], [number, number]] {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return [[cos, -sin], [sin, cos]];
}

export function boxCorners(box: WorldBox): [number, number][] {
  const [ux, uz] = boxAxes(box.yaw);
  return [
    [box.cx - box.hw * ux[0] - box.hd * uz[0], box.cz - box.hw * ux[1] - box.hd * uz[1]],
    [box.cx + box.hw * ux[0] - box.hd * uz[0], box.cz + box.hw * ux[1] - box.hd * uz[1]],
    [box.cx + box.hw * ux[0] + box.hd * uz[0], box.cz + box.hw * ux[1] + box.hd * uz[1]],
    [box.cx - box.hw * ux[0] + box.hd * uz[0], box.cz - box.hw * ux[1] + box.hd * uz[1]],
  ];
}

export function boxesOverlap(a: WorldBox, b: WorldBox): boolean {
  if (a.isRug || b.isRug) return false;
  if (a.yMax <= b.yMin + EPS || b.yMax <= a.yMin + EPS) return false;
  const axes = [...boxAxes(a.yaw), ...boxAxes(b.yaw)];
  const dx = b.cx - a.cx;
  const dz = b.cz - a.cz;
  for (const [ax, az] of axes) {
    const dist = Math.abs(dx * ax + dz * az);
    const [aux, auz] = boxAxes(a.yaw);
    const [bux, buz] = boxAxes(b.yaw);
    const ra = a.hw * Math.abs(aux[0] * ax + aux[1] * az) + a.hd * Math.abs(auz[0] * ax + auz[1] * az);
    const rb = b.hw * Math.abs(bux[0] * ax + bux[1] * az) + b.hd * Math.abs(buz[0] * ax + buz[1] * az);
    if (dist >= ra + rb - EPS) return false;
  }
  return true;
}

export function dependentChildren(items: readonly RoomItem[], parentId: string): RoomItem[] {
  const direct = items.filter(i => i.support.kind === 'surface' && i.support.itemId === parentId);
  const all = [...direct];
  for (const child of direct) all.push(...dependentChildren(items, child.id));
  return all;
}

function checkSingleSupport(room: Room, item: RoomItem, def: CatalogItem, items: readonly RoomItem[]): string | null {
  const sup = item.support;
  if (!def.supports.includes(sup.kind)) return `${def.label} cannot be placed on that surface.`;
  if (sup.kind === 'floor') {
    const expectedY = def.isCeiling ? ceilingMountY(def, item.scale ?? 1) : 0;
    if (Math.abs(item.position[1] - expectedY) > EPS) {
      return def.isCeiling ? `${def.label} must hang from the ceiling.` : `${def.label} must rest on the floor.`;
    }
  } else if (sup.kind === 'wall') {
    const wallLen = planWall(room, sup.wall)?.length;
    if (!wallLen) return 'This edge has a railing. Choose a wall for the item.';
    if (Math.abs(item.position[0]) + def.width / 2 > wallLen / 2 - 0.02) {
      return `${def.label} extends past the wall edge.`;
    }
    const isDoor = isDoorType(item.type) || item.type === 'door_archway';
    const isCurtain = item.type === 'curtains_open' || item.type === 'curtains_closed';
    if (isDoor) {
      if (Math.abs(item.position[1]) > EPS) return `${def.label} must sit flush on the floor.`;
      if (def.height > ROOM_HEIGHT - 0.02) return `${def.label} is outside the wall height.`;
    } else if (isCurtain) {
      if (item.position[1] < 0.01 - EPS || item.position[1] + def.height > ROOM_HEIGHT - 0.01) {
        return `${def.label} is outside the wall height.`;
      }
    } else if (item.position[1] < 0.14 - EPS || item.position[1] + def.height > ROOM_HEIGHT - 0.06) {
      return `${def.label} is outside the wall height.`;
    }
    if (Math.abs(item.position[2]) > EPS || normalizeYaw(item.rotation[1]) !== 0) {
      return `${def.label} must align flush to the wall.`;
    }
  } else {
    const parent = items.find(entry => entry.id === sup.itemId);
    if (!parent || parent.id === item.id) return 'Choose a valid support surface.';
    const parentDef = getCatalogItem(parent.type);
    const surf = parentDef?.surfaces?.find(s => s.id === sup.surface);
    if (!surf) return 'That furniture cannot support props.';
    if (Math.abs(item.position[1] - surf.y) > EPS) return `${def.label} must rest on ${parentDef!.label}.`;
    const yaw = normalizeYaw(item.rotation[1]) * DEG;
    const localBox: WorldBox = {
      id: item.id, label: def.label, cx: item.position[0], cz: item.position[2] - (surf.offsetZ ?? 0),
      hw: def.width / 2, hd: def.depth / 2, yaw, yMin: 0, yMax: 1, isRug: false,
    };
    for (const [cx, cz] of boxCorners(localBox)) {
      if (Math.abs(cx) > surf.width / 2 + EPS || Math.abs(cz) > surf.depth / 2 + EPS) {
        return `${def.label} hangs off the edge of ${parentDef!.label}.`;
      }
    }
  }
  return null;
}

export function validatePlacement(room: Room, candidate: RoomItem): { ok: boolean; reason?: string; nextItems: RoomItem[] } {
  const def = getCatalogItem(candidate.type);
  if (!def) return { ok: false, reason: 'Unknown furniture type.', nextItems: room.items };
  const exists = room.items.some(i => i.id === candidate.id);
  const nextItems = exists
    ? room.items.map(i => (i.id === candidate.id ? candidate : i))
    : [...room.items, candidate];

  const movedGroup = [candidate, ...dependentChildren(nextItems, candidate.id)];
  const [roomW, roomD] = planDimensions(room);
  const stairs = reservedStairSpace(room);
  const balcony = balconyPlan(room);
  const backyard = backyardPlan(room, [roomW, roomD]);
  const boxes = new Map<string, WorldBox>();
  const partBoxes = new Map<string, WorldBox[]>();
  for (const entry of nextItems) {
    const box = itemWorldBox(room, entry, nextItems);
    if (!box) return { ok: false, reason: 'Missing support item.', nextItems: room.items };
    boxes.set(entry.id, box);
    partBoxes.set(entry.id, itemWorldBoxes(room, entry, nextItems));
  }

  for (const moved of movedGroup) {
    const movedDef = getCatalogItem(moved.type)!;
    const supportErr = checkSingleSupport(room, moved, movedDef, nextItems);
    if (supportErr) return { ok: false, reason: supportErr, nextItems: room.items };
    const box = boxes.get(moved.id)!;
    if (stairs && boxesOverlap(box, {
      id: 'stairs', label: 'Stairs', cx: (stairs.left + stairs.right) / 2, cz: (stairs.back + stairs.front) / 2,
      hw: (stairs.right - stairs.left) / 2, hd: (stairs.front - stairs.back) / 2,
      yaw: 0, yMin: 0, yMax: ROOM_HEIGHT, isRug: false,
    })) return { ok: false, reason: 'Keep the stairs and landing clear.', nextItems: room.items };
    if (box.yMin < -EPS || box.yMax > ROOM_HEIGHT + EPS) {
      return { ok: false, reason: `${movedDef.label} reaches outside the room height.`, nextItems: room.items };
    }
    if (balcony) {
      const { x, z, sin, cos, frame } = balcony;
      if (boxesOverlap(box, {
        id: 'balcony', label: 'Balcony entrance', cx: x + 0.1 * sin, cz: z + 0.1 * cos,
        hw: 0.49, hd: 0.88, yaw: frame.yaw, yMin: 0, yMax: 2.14, isRug: false,
      })) return { ok: false, reason: 'Keep the balcony entrance clear.', nextItems: room.items };
    }
    if (backyard) {
      const { doorX, doorZ, sin, cos, frame } = backyard;
      if (boxesOverlap(box, {
        id: 'backyard', label: 'Backyard entrance', cx: doorX + 0.1 * sin, cz: doorZ + 0.1 * cos,
        hw: 0.49, hd: 0.88, yaw: frame.yaw, yMin: 0, yMax: 2.14, isRug: false,
      })) return { ok: false, reason: 'Keep the backyard door clear.', nextItems: room.items };
    }
    const corners = boxCorners(box);
    const inside = corners.every(([x, z]) => Math.abs(x) <= roomW / 2 + EPS && Math.abs(z) <= roomD / 2 + EPS);
    const fitsDeck = !movedDef.isCeiling && balcony && corners.every(([x, z]) => onDeck(balcony, x, z, 0.1) &&
      (balcony.x - x) * balcony.sin + (balcony.z - z) * balcony.cos >= WALL_THICKNESS + 0.02);
    const fitsBackyard = !movedDef.isCeiling && backyard && corners.every(([x, z]) => inBackyard(backyard, x, z, 0.14) &&
      (backyard.x - x) * backyard.sin + (backyard.z - z) * backyard.cos >= WALL_THICKNESS + 0.04);
    if (!inside && !fitsDeck && !fitsBackyard) {
      const reason = balcony
        ? 'Keep furniture inside the room or on the balcony.'
        : backyard
          ? 'Keep items inside the room or inside the backyard.'
          : movedDef.label + ' clips into the wall.';
      return { ok: false, reason, nextItems: room.items };
    }
    const movedParts = partBoxes.get(moved.id)!;
    for (const other of nextItems) {
      if (other.id === moved.id) continue;
      if (canWallPairOverlap(moved.type, other.type)) continue;
      const otherParts = partBoxes.get(other.id)!;
      for (const mp of movedParts) {
        for (const op of otherParts) {
          if (boxesOverlap(mp, op)) {
            return { ok: false, reason: `${movedDef.label} overlaps ${op.label}.`, nextItems: room.items };
          }
        }
      }
    }
  }
  return { ok: true, nextItems };
}

export function createDraftItem(type: CatalogId, wall: WallIndex = 0): RoomItem {
  const def = getCatalogItem(type)!;
  const onWall = def.supports[0] === 'wall';
  const isDoor = isDoorType(type) || type === 'door_archway';
  const y = onWall ? (isDoor ? 0 : (def.defaultWallY ?? 1.2)) : (def.isCeiling ? ceilingMountY(def) : 0);
  return {
    id: crypto.randomUUID(),
    type,
    support: onWall ? { kind: 'wall', wall } : { kind: 'floor' },
    position: [0, y, 0],
    rotation: [0, 0, 0],
    color: def.defaultColor,
    photoId: null,
    lampOn: Boolean(def.isLamp),
  };
}

export function canDeleteItem(room: Room, itemId: string): { ok: boolean; reason?: string } {
  const children = dependentChildren(room.items, itemId);
  if (!children.length) return { ok: true };
  const first = getCatalogItem(children[0].type)?.label ?? 'item';
  return { ok: false, reason: `Move the ${first} first.` };
}

export function availableSupports(room: Room, item: RoomItem): { support: Support; pos: [number, number, number] }[] {
  const def = getCatalogItem(item.type)!;
  const list: { support: Support; pos: [number, number, number] }[] = [];
  if (def.supports.includes('surface')) {
    for (const other of room.items) {
      if (other.id === item.id) continue;
      const surf = getCatalogItem(other.type)?.surfaces?.[0];
      if (surf) {
        list.push({
          support: { kind: 'surface', itemId: other.id, surface: surf.id },
          pos: [0, surf.y, surf.offsetZ ?? 0],
        });
      }
    }
  }
  if (def.supports.includes('floor')) list.push({ support: { kind: 'floor' }, pos: [0, 0, 0] });
  if (def.supports.includes('wall')) {
    for (const w of [0, 1, 2, 3] as WallIndex[]) {
      list.push({ support: { kind: 'wall', wall: w }, pos: [0, def.defaultWallY ?? 1.2, 0] });
    }
  }
  return list;
}

export function nudgeItem(item: RoomItem, dx: number, dzOrDy: number, gridOn: boolean, room?: Room): RoomItem {
  const step = item.support.kind === 'surface'
    ? (gridOn ? 0.1 : 0.04)
    : (gridOn ? GRID_STEP : 0.08);
  const pos: [number, number, number] = [...item.position];
  if (item.support.kind === 'wall') {
    pos[0] = snapValue(pos[0] + dx * step, false);
    const isDoor = isDoorType(item.type) || item.type === 'door_archway';
    pos[1] = isDoor ? 0 : snapValue(pos[1] - dzOrDy * step, false);
  } else if (item.support.kind === 'floor' && room) {
    const [roomW, roomD] = planDimensions(room);
    const nextX = pos[0] + dx * step;
    const nextZ = pos[2] + dzOrDy * step;
    const insideRoom = Math.abs(pos[0]) <= roomW / 2 + 0.05 && Math.abs(pos[2]) <= roomD / 2 + 0.05;
    if (insideRoom) {
      const [fx, fz] = snapFloorFlush(room, item, nextX, nextZ, false);
      pos[0] = fx;
      pos[2] = fz;
    } else {
      pos[0] = snapValue(nextX, false);
      pos[2] = snapValue(nextZ, false);
    }
  } else {
    pos[0] = snapValue(pos[0] + dx * step, false);
    pos[2] = snapValue(pos[2] + dzOrDy * step, false);
  }
  return { ...item, position: pos };
}
