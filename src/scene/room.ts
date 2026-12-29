import { backyardPlan } from '../state/backyard';
import { balconyPlan } from '../state/balcony';
import { addBackyard } from './backyard';
import { addBalcony } from './balcony';
import {
  BoxGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Path, PlaneGeometry, Shape, ShapeGeometry, type BufferGeometry,
} from 'three';
import { getCatalogItem } from '../furniture/catalog';
import { cellKey, cellWorldCenter, parseCell, SHAPE_CELL_SIZE, shapeBounds } from '../state/floorShape';
import { ROOM_HEIGHT } from '../state/placement';
import type { Room, WallIndex } from '../state/room';
import { CASING, DIVIDER_THICKNESS, DOOR_HEIGHT, divisionLayout } from '../state/divisionLayout';
import { activeUpperLayout, planDimensions, planWall, WALL_THICKNESS } from '../state/roomFloors';
import { staircase, stairOpening } from '../state/stairs';
import { isWindowType, wallWindows } from '../state/windowCutouts';
import { registerDivisionDoor } from './divisionDoors';
import { pattern } from './finishes';
import { buildRoomRoofAndCeiling } from './roof';
import { floorWithOpening } from './stairGeometry';

export function createRoom(room: Room, dimensions = planDimensions(room)) {
  const [width, depth] = dimensions;
  const layout = activeUpperLayout(room);
  const balcony = balconyPlan(room);
  const backyard = backyardPlan(room, dimensions);
  const height = ROOM_HEIGHT;
  const model = new Group();
  const cube = new BoxGeometry();
  const oak = new MeshStandardMaterial({ color: 0xb47a50 });
  const trim = new MeshStandardMaterial({ color: 0xffedce });

  function block(parent: Group, material: MeshStandardMaterial, w: number, h: number, d: number) {
    const mesh = new Mesh(cube, material);
    mesh.scale.set(w, h, d);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function surface(parent: Group, w: number, h: number, color: string,
    finish: Room['floorTexture'] | Room['wallTexture'], geometry: BufferGeometry = new PlaneGeometry(w, h)) {
    const material = new MeshStandardMaterial({ color, map: pattern(finish, w, h) });
    const mesh = new Mesh(geometry, material);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function slab(left: number, right: number, back: number, front: number) {
    block(model, oak, right - left, 0.26, front - back)
      .position.set((left + right) / 2, -0.135, (back + front) / 2);
  }

  function addInteriorDivisions(spanW: number, spanD: number) {
    if (!room.divisions?.length) return;
    const thick = DIVIDER_THICKNESS;
    const doorH = DOOR_HEIGHT;

    for (const div of room.divisions) {
      const { x, z, vertical, length: segLen, opening: openW, key: doorId, style: dStyle } =
        divisionLayout(room, div, [spanW, spanD]);
      const seg = new Group();
      seg.position.set(x, 0, z);
      if (vertical) seg.rotation.y = Math.PI / 2;
      model.add(seg);

      if (openW) {
        const pierW = (segLen - openW) / 2;
        const lintelH = Math.max(0.28, height - doorH);
        // Left and right piers
        for (const s of [-1, 1]) {
          const px = s * (openW / 2 + pierW / 2);
          block(seg, trim, pierW, height, thick).position.set(px, height / 2, 0);
          for (const side of [-1, 1]) {
            const f = surface(seg, pierW, height, room.wallColor, room.wallTexture);
            f.position.set(px, height / 2, side * (thick / 2 + 0.002));
            if (side < 0) f.rotation.y = Math.PI;
            block(seg, trim, pierW, 0.14, 0.04).position.set(px, 0.07, side * (thick / 2 + 0.02));
          }
        }
        // Top header lintel over doorway
        block(seg, trim, openW + 0.04, lintelH, thick).position.set(0, doorH + lintelH / 2, 0);
        for (const side of [-1, 1]) {
          const lf = surface(seg, openW, lintelH, room.wallColor, room.wallTexture);
          lf.position.set(0, doorH + lintelH / 2, side * (thick / 2 + 0.002));
          if (side < 0) lf.rotation.y = Math.PI;
        }
        // Wood doorway casing frame
        block(seg, oak, 0.06, doorH, thick + 0.03).position.set(-openW / 2, doorH / 2, 0);
        block(seg, oak, 0.06, doorH, thick + 0.03).position.set(openW / 2, doorH / 2, 0);
        block(seg, oak, openW + 0.06, 0.06, thick + 0.03).position.set(0, doorH, 0);

        if (dStyle === 'wood' || dStyle === 'glass') {
          const leafW = openW - 2 * CASING;
          const leafH = doorH - 0.04;
          const doorPivot = new Group();
          doorPivot.position.set(-leafW / 2, 0, 0);
          seg.add(doorPivot);
          const woodDoorMat = new MeshStandardMaterial({ color: 0x9c5e3a, roughness: 0.78 });
          const brassMat = new MeshStandardMaterial({ color: 0xe5b864, roughness: 0.3, metalness: 0.65 });
          if (dStyle === 'wood') {
            block(doorPivot, woodDoorMat, leafW, leafH, 0.05).position.set(leafW / 2, leafH / 2, 0);
            block(doorPivot, oak, leafW * 0.66, leafH * 0.34, 0.065).position.set(leafW / 2, leafH * 0.72, 0);
            block(doorPivot, oak, leafW * 0.66, leafH * 0.34, 0.065).position.set(leafW / 2, leafH * 0.28, 0);
          } else {
            const rail = 0.085;
            block(doorPivot, woodDoorMat, leafW, rail, 0.05).position.set(leafW / 2, leafH - rail / 2, 0);
            block(doorPivot, woodDoorMat, leafW, rail * 1.4, 0.05).position.set(leafW / 2, rail * 0.7, 0);
            block(doorPivot, woodDoorMat, rail, leafH, 0.05).position.set(rail / 2, leafH / 2, 0);
            block(doorPivot, woodDoorMat, rail, leafH, 0.05).position.set(leafW - rail / 2, leafH / 2, 0);
            const glassMat = new MeshStandardMaterial({
              color: 0xaad8ea, side: DoubleSide, roughness: 0.12, metalness: 0.12, transparent: true, opacity: 0.32, depthWrite: false,
            });
            const pane = new Mesh(new PlaneGeometry(leafW - rail * 1.8, leafH - rail * 2.2), glassMat);
            pane.position.set(leafW / 2, leafH * 0.52, 0);
            doorPivot.add(pane);
          }
          block(doorPivot, brassMat, 0.04, 0.04, 0.1).position.set(leafW - 0.1, leafH * 0.48, 0);
          registerDivisionDoor(doorId, 'swing', doorPivot, doorH);
        } else if (dStyle === 'arched') {
          const archR = openW / 2;
          const archBaseY = doorH - archR * 0.65;
          for (let i = 0; i <= 8; i++) {
            const a = (i / 8) * Math.PI;
            const b = block(seg, oak, 0.14, 0.07, thick + 0.04);
            b.position.set(Math.cos(a) * (archR - 0.04), archBaseY + Math.sin(a) * (archR * 0.62), 0);
            b.rotation.z = a + Math.PI / 2;
          }
        } else if (dStyle === 'garage') {
          const steelMat = new MeshStandardMaterial({ color: 0x8a91a4, roughness: 0.5, metalness: 0.35 });
          const grooveMat = new MeshStandardMaterial({ color: 0x555c6e, roughness: 0.6, metalness: 0.4 });
          const shutterGroup = new Group();
          shutterGroup.position.set(0, doorH / 2, 0);
          seg.add(shutterGroup);
          block(shutterGroup, steelMat, openW - 0.02, doorH, 0.07).position.set(0, 0, 0);
          for (let k = -2; k <= 2; k++) {
            block(shutterGroup, grooveMat, openW - 0.01, 0.025, 0.085).position.set(0, (k / 5) * doorH, 0);
          }
          block(shutterGroup, grooveMat, 0.24, 0.045, 0.1).position.set(0, -doorH * 0.42, 0);
          registerDivisionDoor(doorId, 'garage', shutterGroup, doorH);
        }
      } else {
        // Solid structural interior wall
        block(seg, trim, segLen + 0.04, height, thick).position.set(0, height / 2, 0);
        for (const side of [-1, 1]) {
          const f = surface(seg, segLen, height, room.wallColor, room.wallTexture);
          f.position.set(0, height / 2, side * (thick / 2 + 0.002));
          if (side < 0) f.rotation.y = Math.PI;
          block(seg, trim, segLen, 0.14, 0.04).position.set(0, 0.07, side * (thick / 2 + 0.02));
        }
      }
      // Continuous oak top cap matching outer walls
      block(seg, oak, segLen + 0.08, 0.07, thick + 0.05).position.set(0, height, 0);
    }
  }

  const opening = stairOpening(room);
  if (room.floorShape?.length && !opening && !layout) {
    const activeCells = new Set(room.floorShape);
    const bounds = shapeBounds(room.floorShape);
    const floorMat = new MeshStandardMaterial({
      color: room.floorColor,
      map: pattern(room.floorTexture, SHAPE_CELL_SIZE, SHAPE_CELL_SIZE),
    });
    const wallMat = new MeshStandardMaterial({
      color: room.wallColor,
      map: pattern(room.wallTexture, SHAPE_CELL_SIZE, height),
    });
    const half = SHAPE_CELL_SIZE / 2;

    // Directional wall buckets so camera orbit cutaway keeps hiding the nearest faces.
    const wallBuckets: Group[] = Array.from({ length: 4 }, () => {
      const g = new Group();
      model.add(g);
      return g;
    });
    const wallMeshes: Mesh[] = [];

    // Invisible bounding plane for raycasting floor taps & furniture drag projections.
    const hitPlane = new Mesh(
      new PlaneGeometry(bounds.width, bounds.depth),
      new MeshBasicMaterial({ visible: false }),
    );
    hitPlane.rotation.x = -Math.PI / 2;
    hitPlane.position.y = 0.001;
    hitPlane.userData.supportKind = 'floor';
    model.add(hitPlane);

    function addEdgeWall(bucketIdx: WallIndex, wx: number, wz: number, yaw: number) {
      const seg = new Group();
      seg.position.set(wx, 0, wz);
      seg.rotation.y = yaw;
      wallBuckets[bucketIdx].add(seg);
      block(seg, trim, SHAPE_CELL_SIZE + 0.16, height, 0.16).position.set(0, height / 2, -0.081);
      const face = new Mesh(new PlaneGeometry(SHAPE_CELL_SIZE, height), wallMat);
      face.position.y = height / 2;
      face.receiveShadow = true;
      face.userData.supportKind = 'wall';
      face.userData.wallIndex = bucketIdx;
      face.userData.sharedMap = true;
      seg.add(face);
      wallMeshes.push(face);
      block(seg, trim, SHAPE_CELL_SIZE, 0.14, 0.06).position.set(0, 0.07, 0.03);
      block(seg, oak, SHAPE_CELL_SIZE + 0.18, 0.07, 0.19).position.set(0, height, -0.08);
    }

    for (const key of room.floorShape) {
      const parsed = parseCell(key);
      if (!parsed) continue;
      const [c, r] = parsed;
      const [cx, cz] = cellWorldCenter(c, r, bounds);
      // Plinth slab under this cell
      block(model, oak, SHAPE_CELL_SIZE + 0.04, 0.26, SHAPE_CELL_SIZE + 0.04).position.set(cx, -0.135, cz);
      // Top textured floor tile
      const tile = new Mesh(new PlaneGeometry(SHAPE_CELL_SIZE, SHAPE_CELL_SIZE), floorMat);
      tile.rotation.x = -Math.PI / 2;
      tile.position.set(cx, 0, cz);
      tile.receiveShadow = true;
      tile.userData.supportKind = 'floor';
      tile.userData.sharedMap = true;
      model.add(tile);

      // Perimeter walls on exposed edges (0: back -Z, 1: left -X, 2: front +Z, 3: right +X)
      if (!activeCells.has(cellKey(c, r - 1))) addEdgeWall(0, cx, cz - half, 0);
      if (!activeCells.has(cellKey(c - 1, r))) addEdgeWall(1, cx - half, cz, Math.PI / 2);
      if (!activeCells.has(cellKey(c, r + 1))) addEdgeWall(2, cx, cz + half, Math.PI);
      if (!activeCells.has(cellKey(c + 1, r))) addEdgeWall(3, cx + half, cz, -Math.PI / 2);
    }

    addInteriorDivisions(bounds.width, bounds.depth);
    const customRoof = buildRoomRoofAndCeiling(room, [bounds.width, bounds.depth]);
    model.add(customRoof);

    function cutawayCustom(angle: number) {
      const back = Math.cos(angle) >= 0;
      const left = Math.sin(angle) >= 0;
      const changed = wallBuckets[0].visible !== back || wallBuckets[1].visible !== left || customRoof.visible;
      wallBuckets[0].visible = back;
      wallBuckets[1].visible = left;
      wallBuckets[2].visible = !back;
      wallBuckets[3].visible = !left;
      customRoof.visible = false;
      return changed;
    }

    function showAllCustomWalls() {
      for (const w of wallBuckets) w.visible = true;
      customRoof.visible = true;
    }

    return { model, floorMesh: hitPlane, wallMeshes, walls: wallBuckets, cutaway: cutawayCustom, showAllWalls: showAllCustomWalls };
  }

  const outerX = width / 2 + WALL_THICKNESS;
  const outerZ = depth / 2 + WALL_THICKNESS;
  if (opening) {
    slab(-outerX, opening.left, -outerZ, outerZ);
    slab(opening.right, outerX, -outerZ, outerZ);
    slab(opening.left, opening.right, -outerZ, opening.back);
    slab(opening.left, opening.right, opening.front, outerZ);
  } else slab(-outerX, outerX, -outerZ, outerZ);
  const floorMesh = surface(model, width, depth, room.floorColor, room.floorTexture, floorWithOpening(room, width, depth));
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.userData.supportKind = 'floor';

  if (layout === 'loft' || opening) {
    const railGroup = new Group();
    model.add(railGroup);
    function rail(length: number, x: number, z: number, yaw: number) {
      const run = new Group();
      railGroup.add(run);
      run.position.set(x, 0, z);
      run.rotation.y = yaw;
      block(run, oak, length, 0.1, 0.12).position.y = 1;
      block(run, trim, length, 0.09, 0.07).position.y = 0.52;
      const posts = Math.ceil(length / 2);
      for (let i = 0; i <= posts; i++) {
        block(run, trim, 0.11, 1, 0.12).position.set(length * (i / posts - 0.5), 0.5, 0);
      }
    }
    const stairs = staircase(room);
    if (stairs) {
      const left = stairs.x - stairs.width / 2;
      const right = stairs.x + stairs.width / 2;
      const back = opening?.left ?? -width / 2;
      const end = opening?.right ?? width / 2;
      if (left - back > 0.001) rail(left - back, (left + back) / 2, stairs.topZ, 0);
      if (end - right > 0.001) rail(end - right, (right + end) / 2, stairs.topZ, 0);
    }
    if (opening) {
      rail(opening.right - opening.left, (opening.left + opening.right) / 2, opening.front, 0);
      for (const side of [opening.left, opening.right]) {
        rail(opening.front - opening.back, side, (opening.back + opening.front) / 2, Math.PI / 2);
      }
    }
  }

  function buildWallWithCutouts(wallIndex: WallIndex, length: number, wallHeight: number): {
    faceGeom: BufferGeometry;
    bodyGeom: BufferGeometry | null;
  } {
    const wins = wallWindows(room.items, wallIndex);
    if (balcony?.wall === wallIndex) wins.unshift(balcony.door);
    if (backyard?.wall === wallIndex) wins.unshift(backyard.door);
    if (!wins.length) {
      return { faceGeom: new PlaneGeometry(length, wallHeight), bodyGeom: null };
    }
    const shape = new Shape();
    shape.moveTo(-length / 2, 0);
    shape.lineTo(length / 2, 0);
    shape.lineTo(length / 2, wallHeight);
    shape.lineTo(-length / 2, wallHeight);
    shape.closePath();

    const placedRects: { x0: number; x1: number; y0: number; y1: number }[] = [];
    for (const win of wins) {
      const def = getCatalogItem(win.type);
      if (!def) continue;
      const sc = win.scale ?? 1;
      const ww = Math.max(0.24, def.width * sc - 0.12);
      const wh = Math.max(0.24, def.height * sc - 0.12);
      const cx = win.position[0];
      const cy = win.position[1] + (def.height * sc) / 2;
      const isWin = isWindowType(win.type);
      const x0 = Math.max(-length / 2 + 0.08, cx - ww / 2);
      const x1 = Math.min(length / 2 - 0.08, cx + ww / 2);
      const y0 = Math.max(isWin ? 0.16 : 0.02, cy - wh / 2);
      const y1 = Math.min(wallHeight - 0.08, cy + wh / 2);
      if (x1 - x0 < 0.18 || y1 - y0 < 0.18) continue;
      // Skip overlapping holes so earcut triangulation stays clean
      if (placedRects.some(r => x0 < r.x1 + 0.04 && x1 > r.x0 - 0.04 && y0 < r.y1 + 0.04 && y1 > r.y0 - 0.04)) continue;
      placedRects.push({ x0, x1, y0, y1 });

      const hole = new Path();
      if (win.type === 'round_window' || win.type === 'oval_window') {
        hole.absellipse((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 0, Math.PI * 2, true, 0);
      } else if (
        win.type === 'arched_window' || win.type === 'gothic_window' ||
        win.type === 'arched_door' || win.type === 'arched_glass_door' || win.type === 'door_archway'
      ) {
        const rx = (x1 - x0) / 2;
        const archY = Math.max(y0 + 0.1, y1 - rx);
        hole.moveTo(x0, y0);
        hole.lineTo(x0, archY);
        hole.absellipse((x0 + x1) / 2, archY, rx, Math.max(0.08, y1 - archY), Math.PI, 0, true, 0);
        hole.lineTo(x1, y0);
        hole.closePath();
      } else {
        hole.moveTo(x0, y0);
        hole.lineTo(x0, y1);
        hole.lineTo(x1, y1);
        hole.lineTo(x1, y0);
        hole.closePath();
      }
      shape.holes.push(hole);
    }

    if (!placedRects.length) {
      return { faceGeom: new PlaneGeometry(length, wallHeight), bodyGeom: null };
    }

    const faceGeom = new ShapeGeometry(shape, 20);
    // Normalize UVs from meters to [0..1] so wall textures match PlaneGeometry seamlessly
    const pos = faceGeom.attributes.position;
    const uv = faceGeom.attributes.uv;
    for (let k = 0; k < pos.count; k++) {
      uv.setXY(k, pos.getX(k) / length + 0.5, pos.getY(k) / wallHeight);
    }
    uv.needsUpdate = true;

    // Also build solid extruded wall backing with matching cutouts
    const backShape = new Shape();
    backShape.moveTo(-length / 2 - 0.08, 0);
    backShape.lineTo(length / 2 + 0.08, 0);
    backShape.lineTo(length / 2 + 0.08, wallHeight);
    backShape.lineTo(-length / 2 - 0.08, wallHeight);
    backShape.closePath();
    backShape.holes.push(...shape.holes);

    const bodyGeom = new ExtrudeGeometry(backShape, { depth: WALL_THICKNESS, bevelEnabled: false, curveSegments: 20 });
    return { faceGeom, bodyGeom };
  }

  const wallMeshes: Mesh[] = [];
  // Wall coordinates face inward. Hide the two walls nearest the camera in Build mode.
  const walls = Array.from({ length: 4 }, (_, i) => {
    const wall = new Group();
    model.add(wall);
    const plan = planWall(room, i as WallIndex, dimensions);
    if (!plan) return wall;
    wall.rotation.y = plan.yaw;
    wall.position.set(plan.x, 0, plan.z);
    const { length } = plan;
    const { faceGeom, bodyGeom } = buildWallWithCutouts(i as WallIndex, length, height);
    if (bodyGeom) {
      const bodyMesh = new Mesh(bodyGeom, trim);
      bodyMesh.position.set(0, 0, -WALL_THICKNESS - 0.001);
      bodyMesh.castShadow = bodyMesh.receiveShadow = true;
      wall.add(bodyMesh);
    } else {
      block(wall, trim, length + WALL_THICKNESS, height, WALL_THICKNESS).position.set(0, height / 2, -WALL_THICKNESS / 2 - 0.001);
    }
    const face = surface(wall, length, height, room.wallColor, room.wallTexture, faceGeom);
    if (!bodyGeom) face.position.y = height / 2;
    face.userData.supportKind = 'wall';
    face.userData.wallIndex = i as WallIndex;
    wallMeshes.push(face);
    if (balcony?.wall === i) {
      addBalcony(model, floorMesh, balcony, faceGeom, room.wallColor);
      for (const side of [-1, 1]) {
        const run = length / 2 - side * balcony.center - 0.47;
        block(wall, trim, run, 0.14, 0.06).position.set(side * (length - run) / 2, 0.07, 0.03);
      }
    } else if (backyard?.wall === i) {
      addBackyard(model, floorMesh, backyard, faceGeom, room.wallColor);
      for (const side of [-1, 1]) {
        const run = Math.max(0.05, length / 2 - side * backyard.doorCenter - 0.47);
        block(wall, trim, run, 0.14, 0.06).position.set(side * (length - run) / 2, 0.07, 0.03);
      }
    } else block(wall, trim, length, 0.14, 0.06).position.set(0, 0.07, 0.03);
    block(wall, oak, length + 0.18, 0.07, 0.19).position.set(0, height, -0.08);
    return wall;
  });

  addInteriorDivisions(width, depth);
  const roofGroup = buildRoomRoofAndCeiling(room, dimensions);
  model.add(roofGroup);

  function cutaway(angle: number) {
    const back = Math.cos(angle) >= 0;
    const left = Math.sin(angle) >= 0;
    const changed = walls[0].visible !== back || walls[1].visible !== left || roofGroup.visible;
    walls[0].visible = back;
    walls[1].visible = left;
    walls[2].visible = !back;
    walls[3].visible = !left;
    roofGroup.visible = false;
    return changed;
  }

  function showAllWalls() {
    for (const wall of walls) wall.visible = true;
    roofGroup.visible = true;
  }

  return { model, floorMesh, wallMeshes, walls, roofGroup, cutaway, showAllWalls };
}
