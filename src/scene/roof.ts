import {
  BoxGeometry, CanvasTexture, DoubleSide, Group, Mesh, MeshStandardMaterial,
  PlaneGeometry, RepeatWrapping, Shape, ShapeGeometry, SRGBColorSpace,
} from 'three';
import { cellWorldCenter, parseCell, SHAPE_CELL_SIZE, shapeBounds } from '../state/floorShape';
import { ROOM_HEIGHT } from '../state/placement';
import type { Room } from '../state/room';
import { activeUpperLayout, hasUpperFloor, planDimensions, upperFloorLayout, WALL_THICKNESS } from '../state/roomFloors';
import { floorWithOpening } from './stairGeometry';

function roofShingleTexture(width: number, slopeLen: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8b4d3b';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 6;
  const rh = 256 / rows;
  const cw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw / 2);
    for (let c = -1; c <= cols; c++) {
      const shade = ((Math.abs(r * 7 + c * 11) % 5) - 2) * 7;
      const rr = Math.min(255, Math.max(0, 152 + shade));
      const gg = Math.min(255, Math.max(0, 84 + Math.round(shade * 0.6)));
      const bb = Math.min(255, Math.max(0, 65 + Math.round(shade * 0.5)));
      ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
      ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 3, rh - 4);
    }
    ctx.fillStyle = 'rgba(42, 18, 12, 0.28)';
    ctx.fillRect(0, (r + 1) * rh - 3, 256, 3);
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(Math.max(1, width / 1.8), Math.max(1, slopeLen / 1.6));
  return tex;
}

function buildPitchedRoof(width: number, depth: number, wallColor: string): Group {
  const roof = new Group();
  roof.name = 'Exterior Roof';

  const overhang = 0.34;
  const outerW = width + WALL_THICKNESS * 2;
  const outerD = depth + WALL_THICKNESS * 2;
  const spanW = outerW + overhang * 2;
  const spanD = outerD + overhang * 2;

  // Ridge runs along the X axis (width); slopes drop toward -Z and +Z
  const halfSpan = spanD / 2;
  const ridgeH = Math.min(2.15, Math.max(1.1, outerD * 0.22));
  const slopeLen = Math.hypot(halfSpan, ridgeH);
  const pitch = Math.atan2(ridgeH, halfSpan);
  const roofThick = 0.12;

  const shingleMat = new MeshStandardMaterial({
    map: roofShingleTexture(spanW, slopeLen),
    roughness: 0.86,
  });
  const trimMat = new MeshStandardMaterial({ color: 0x6b452c, roughness: 0.8 });
  const gableMat = new MeshStandardMaterial({ color: wallColor, roughness: 0.9, side: DoubleSide });

  // Two pitched roof slopes
  const slopeGeom = new BoxGeometry(spanW, roofThick, slopeLen);
  for (const side of [-1, 1]) {
    const slope = new Mesh(slopeGeom, shingleMat);
    slope.position.set(0, ridgeH / 2 + roofThick * 0.35, side * (halfSpan / 2));
    slope.rotation.x = side * pitch;
    slope.castShadow = true;
    slope.receiveShadow = true;
    roof.add(slope);

    // Eave fascia trim
    const eave = new Mesh(new BoxGeometry(spanW + 0.04, 0.14, 0.06), trimMat);
    eave.position.set(0, 0.01, side * halfSpan);
    eave.castShadow = true;
    roof.add(eave);
  }

  // Ridge cap beam along the apex
  const ridge = new Mesh(new BoxGeometry(spanW + 0.08, 0.14, 0.2), trimMat);
  ridge.position.set(0, ridgeH + 0.06, 0);
  ridge.castShadow = true;
  roof.add(ridge);

  // Gable triangular end walls on left (-X) and right (+X)
  const gableShape = new Shape();
  gableShape.moveTo(-outerD / 2, 0);
  gableShape.lineTo(outerD / 2, 0);
  gableShape.lineTo(0, ridgeH * (outerD / spanD));
  gableShape.closePath();
  const gableGeom = new ShapeGeometry(gableShape);

  for (const side of [-1, 1]) {
    const gable = new Mesh(gableGeom, gableMat);
    gable.rotation.y = side * (Math.PI / 2);
    gable.position.set(side * (outerW / 2), 0, 0);
    gable.castShadow = true;
    gable.receiveShadow = true;
    roof.add(gable);
  }

  return roof;
}

function buildInteriorCeiling(width: number, depth: number, y: number): Group {
  const group = new Group();
  const plasterMat = new MeshStandardMaterial({
    color: 0xf7f1e6,
    roughness: 0.92,
    side: DoubleSide,
  });
  const beamMat = new MeshStandardMaterial({ color: 0xa46c45, roughness: 0.82 });

  const panel = new Mesh(new PlaneGeometry(width, depth), plasterMat);
  panel.rotation.x = Math.PI / 2; // Faces downward into the room
  panel.position.y = y;
  panel.receiveShadow = true;
  group.add(panel);

  // Subtle cozy oak ceiling beams
  const beamCount = Math.max(1, Math.min(4, Math.floor(width / 3.2)));
  const beamGeom = new BoxGeometry(0.12, 0.09, depth - 0.04);
  for (let i = 1; i <= beamCount; i++) {
    const bx = -width / 2 + (width * i) / (beamCount + 1);
    const beam = new Mesh(beamGeom, beamMat);
    beam.position.set(bx, y - 0.045, 0);
    beam.receiveShadow = true;
    group.add(beam);
  }

  return group;
}

export function buildRoomRoofAndCeiling(room: Room, dimensions = planDimensions(room)): Group {
  const [width, depth] = dimensions;
  const group = new Group();
  group.name = 'Walk Ceiling & Roof';
  group.visible = false; // Hidden in Build Mode cutaway; revealed in Walk Mode

  const isUpper = Boolean(activeUpperLayout(room));
  const twoStory = hasUpperFloor(room);

  // Custom floor-shape rooms (1st floor only)
  if (room.floorShape?.length && !isUpper && !twoStory) {
    const bounds = shapeBounds(room.floorShape);
    const plasterMat = new MeshStandardMaterial({ color: 0xf7f1e6, roughness: 0.92, side: DoubleSide });
    const tileGeom = new PlaneGeometry(SHAPE_CELL_SIZE, SHAPE_CELL_SIZE);
    for (const key of room.floorShape) {
      const parsed = parseCell(key);
      if (!parsed) continue;
      const [cx, cz] = cellWorldCenter(parsed[0], parsed[1], bounds);
      const tile = new Mesh(tileGeom, plasterMat);
      tile.rotation.x = Math.PI / 2;
      tile.position.set(cx, ROOM_HEIGHT - 0.01, cz);
      tile.receiveShadow = true;
      group.add(tile);
    }
    const roof = buildPitchedRoof(bounds.width, bounds.depth, room.wallColor);
    roof.position.y = ROOM_HEIGHT + 0.035;
    group.add(roof);
    return group;
  }

  if (isUpper) {
    // 2nd Floor:
    // 1. Warm plaster ceiling underside beneath Floor 2's slab (serves as Floor 1's ceiling with stair opening!)
    const undersideMat = new MeshStandardMaterial({ color: 0xf7f1e6, roughness: 0.92, side: DoubleSide });
    const underside = new Mesh(floorWithOpening(room, width, depth), undersideMat);
    underside.rotation.x = -Math.PI / 2;
    underside.position.y = -0.27;
    underside.receiveShadow = true;
    group.add(underside);

    // 2. 2nd Floor interior ceiling
    group.add(buildInteriorCeiling(width, depth, ROOM_HEIGHT - 0.01));

    // 3. Exterior pitched roof crowning the 2nd floor
    const roof = buildPitchedRoof(width, depth, room.wallColor);
    roof.position.y = ROOM_HEIGHT + 0.035;
    group.add(roof);
    return group;
  }

  // 1st Floor:
  if (!twoStory) {
    // Single-story room: full 1st floor interior ceiling + pitched exterior roof
    group.add(buildInteriorCeiling(width, depth, ROOM_HEIGHT - 0.01));
    const roof = buildPitchedRoof(width, depth, room.wallColor);
    roof.position.y = ROOM_HEIGHT + 0.035;
    group.add(roof);
  } else if (upperFloorLayout(room) === 'loft') {
    // Loft covers the back half (z: -depth/2 .. 0); add ceiling + roof over the front half (z: 0 .. +depth/2)
    const frontHalfD = depth / 2;
    const frontCeiling = buildInteriorCeiling(width, frontHalfD, ROOM_HEIGHT - 0.01);
    frontCeiling.position.z = depth / 4;
    group.add(frontCeiling);

    const frontRoof = buildPitchedRoof(width, frontHalfD, room.wallColor);
    frontRoof.position.set(0, ROOM_HEIGHT + 0.035, depth / 4);
    group.add(frontRoof);
  }

  return group;
}
