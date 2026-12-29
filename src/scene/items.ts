import {
  BoxGeometry, CanvasTexture, CylinderGeometry, EdgesGeometry, Group,
  InstancedMesh, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, PlaneGeometry,
  RingGeometry, SRGBColorSpace, Texture,
} from 'three';
import { getCatalogItem } from '../furniture/catalog';
import { buildFurnitureMesh } from '../furniture/models';
import { itemWorldPose, ROOM_HEIGHT } from '../state/placement';
import type { Room, RoomItem, WallIndex } from '../state/room';

export interface PreviewState {
  item: RoomItem;
  valid: boolean;
}

export function disposeGroup(group: Group) {
  group.traverse(obj => {
    if (obj instanceof InstancedMesh) obj.dispose();
    if (obj instanceof Mesh || obj instanceof LineSegments) {
      obj.geometry.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) mat.forEach(m => m.dispose());
      else {
        if (!obj.userData.sharedMap && 'map' in mat && mat.map) mat.map.dispose();
        mat.dispose();
      }
    }
  });
}

function rootWallOf(items: readonly RoomItem[], item: RoomItem): WallIndex | null {
  let cur: RoomItem | undefined = item;
  let guard = 0;
  while (cur && guard++ < 8) {
    if (cur.support.kind === 'wall') return cur.support.wall;
    if (cur.support.kind === 'floor') return null;
    const parentId: string = cur.support.itemId;
    cur = items.find(entry => entry.id === parentId);
  }
  return null;
}

function buildOverlay(item: RoomItem, mode: 'selected' | 'valid' | 'invalid'): Group {
  const overlay = new Group();
  const def = getCatalogItem(item.type);
  if (!def) return overlay;
  const color = mode === 'invalid' ? 0x94382c : mode === 'valid' ? 0x285844 : 0xe59a59;
  const zCenter = item.support.kind === 'wall' ? def.depth / 2 : 0;

  const boxGeom = new BoxGeometry(def.width + 0.04, def.height + 0.04, def.depth + 0.04);
  const edges = new EdgesGeometry(boxGeom);
  boxGeom.dispose();
  const outline = new LineSegments(edges, new LineBasicMaterial({ color }));
  outline.position.set(0, def.height / 2, zCenter);
  overlay.add(outline);

  const pad = new Mesh(
    new PlaneGeometry(def.width + 0.06, def.depth + 0.06),
    new MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false }),
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.008, zCenter);
  overlay.add(pad);

  // Move Handle above the item so touch dragging preserves OrbitControls elsewhere.
  const handleGroup = new Group();
  const handleY = Math.min(ROOM_HEIGHT - 0.15, def.height + 0.18);
  handleGroup.position.set(0, handleY, zCenter);

  const disc = new Mesh(
    new CylinderGeometry(0.22, 0.22, 0.05, 20),
    new MeshBasicMaterial({ color: mode === 'invalid' ? 0x94382c : 0xf2bb84 }),
  );
  disc.userData.isMoveHandle = true;
  const ring = new Mesh(
    new RingGeometry(0.14, 0.21, 20),
    new MeshBasicMaterial({ color: 0x282f2b, side: 2 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.027;
  ring.userData.isMoveHandle = true;
  handleGroup.add(disc, ring);
  overlay.add(handleGroup);

  return overlay;
}

export async function decodePhotoTextures(blobs: Map<string, Blob>): Promise<Map<string, Texture>> {
  const textures = new Map<string, Texture>();
  for (const [photoId, blob] of blobs) {
    try {
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
      bitmap.close();
      const tex = new CanvasTexture(canvas);
      tex.colorSpace = SRGBColorSpace;
      textures.set(photoId, tex);
    } catch {
      // Keep fallback frame surface if an image blob cannot be decoded.
    }
  }
  return textures;
}

export function buildItemsLayer(
  room: Room,
  walls: readonly Group[],
  textures: Map<string, Texture>,
  selectedId: string | null,
  preview: PreviewState | null,
) {
  const root = new Group();
  const itemMeshes: Group[] = [];
  const surfaceTargets: Mesh[] = [];
  const wallBound: { group: Group; wall: WallIndex }[] = [];

  const activeItems = preview
    ? (room.items.some(i => i.id === preview.item.id)
      ? room.items.map(i => (i.id === preview.item.id ? preview.item : i))
      : [...room.items, preview.item])
    : room.items;

  const dummyRoom: Room = { ...room, items: activeItems };

  for (const item of activeItems) {
    const pose = itemWorldPose(dummyRoom, item, activeItems);
    const def = getCatalogItem(item.type);
    if (!pose || !def) continue;
    const isPreview = preview?.item.id === item.id;
    const tex = item.photoId ? textures.get(item.photoId) ?? null : null;
    const meshGroup = buildFurnitureMesh(item, tex, room.lighting);
    meshGroup.position.set(pose.x, pose.y, pose.z);
    meshGroup.rotation.y = pose.yaw;
    meshGroup.scale.setScalar(item.scale ?? 1);
    meshGroup.traverse(child => {
      child.userData.itemId = item.id;
      if (isPreview && child instanceof Mesh && child.material) {
        child.material = child.material.clone();
        child.material.transparent = true;
        child.material.opacity = 0.78;
      }
    });

    if (!isPreview && def.surfaces?.length) {
      for (const surf of def.surfaces) {
        const target = new Mesh(
          new PlaneGeometry(surf.width, surf.depth),
          new MeshBasicMaterial({ visible: false }),
        );
        target.rotation.x = -Math.PI / 2;
        target.position.set(0, surf.y + 0.003, surf.offsetZ ?? 0);
        target.userData.supportKind = 'surface';
        target.userData.parentItemId = item.id;
        target.userData.surfaceId = surf.id;
        target.userData.surfaceY = surf.y;
        meshGroup.add(target);
        surfaceTargets.push(target);
      }
    }

    if (isPreview) meshGroup.add(buildOverlay(item, preview.valid ? 'valid' : 'invalid'));
    else if (selectedId === item.id) meshGroup.add(buildOverlay(item, 'selected'));

    const wallIdx = rootWallOf(activeItems, item);
    if (wallIdx !== null) {
      meshGroup.visible = walls[wallIdx]?.visible ?? true;
      if (!item.hidden || isPreview || selectedId === item.id) wallBound.push({ group: meshGroup, wall: wallIdx });
    }
    if (item.hidden && !isPreview && selectedId !== item.id) {
      meshGroup.visible = false;
    } else if (item.hidden && selectedId === item.id) {
      meshGroup.traverse(child => {
        if (child instanceof Mesh && child.material && !child.userData.isMoveHandle) {
          child.material = child.material.clone();
          child.material.transparent = true;
          child.material.opacity = 0.32;
        }
      });
    }
    root.add(meshGroup);
    if (!isPreview) itemMeshes.push(meshGroup);
  }

  function syncCutaway() {
    for (const entry of wallBound) {
      entry.group.visible = walls[entry.wall]?.visible ?? true;
    }
  }

  return { root, itemMeshes, surfaceTargets, syncCutaway };
}
