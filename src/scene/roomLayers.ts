import type { Scene, Texture, Vector3 } from 'three';
import { backyardPlan } from '../state/backyard';
import type { Room, WallIndex } from '../state/room';
import { activeUpperLayout, BALCONY_EDGE, planDimensions, roomOnFloor } from '../state/roomFloors';
import { createConnectedRoom } from './connectedRoom';
import { clearDivisionDoors } from './divisionDoors';
import { clearStorageDrawers } from './storageEffects';
import { buildItemsLayer, disposeGroup, type PreviewState } from './items';

type ItemsLayer = ReturnType<typeof buildItemsLayer>;
type ItemDisplay = { selectedId?: string | null; preview?: PreviewState | null };

export function createRoomLayers(scene: Scene) {
  let shell: ReturnType<typeof createConnectedRoom> | undefined;
  let activeItems: ItemsLayer | undefined;
  let activeKey: {
    items: Room['items'];
    lighting: Room['lighting'];
    textures: Map<string, Texture>;
    selectedId: string | null;
    previewId: string | null;
    previewType: string | null;
    previewColor: string | null;
    previewValid: boolean | null;
    previewWall: number | null;
  } | undefined;
  let otherItems: ItemsLayer | undefined;
  let otherSource: Room['items'] | undefined;
  let otherTextures: Map<string, Texture> | undefined;
  let photo = false;
  let selection: { room: Room; textures: Map<string, Texture>; state: ItemDisplay } | undefined;

  function removeItems(layer?: ItemsLayer) {
    if (!layer) return;
    layer.root.removeFromParent();
    disposeGroup(layer.root);
  }

  function clear() {
    removeItems(activeItems);
    removeItems(otherItems);
    activeItems = otherItems = undefined;
    activeKey = undefined;
    selection = undefined;
    otherSource = otherTextures = undefined;
    if (!shell) return;
    clearDivisionDoors();
    clearStorageDrawers();
    scene.remove(shell.model);
    disposeGroup(shell.model);
    shell = undefined;
  }

  return {
    clear,
    get shell() { return shell; },
    show(room: Room, walking: boolean, angle: number) {
      clear();
      shell = createConnectedRoom(room);
      scene.add(shell.model);
      if (walking) shell.showAllWalls();
      else shell.cutaway(angle);
      const span = Math.hypot(...planDimensions(room));
      const otherSpan = shell.other ? Math.hypot(...planDimensions(roomOnFloor(room, 2))) : 0;
      const yardExtra = backyardPlan(room)?.edge ?? 0;
      return Math.max(span, otherSpan) + 1.7 +
        (activeUpperLayout(room) === 'balcony' ? BALCONY_EDGE * 2 : 0) +
        (yardExtra ? yardExtra * 1.15 : 0);
    },
    setPhoto(enabled: boolean) {
      if (photo === enabled) return;
      photo = enabled;
      if (selection) this.showItems(selection.room, selection.textures, selection.state);
    },
    restoreWalk() {
      shell?.showAllWalls();
      activeItems?.syncCutaway();
      otherItems?.syncCutaway();
    },
    showItems(room: Room, textures: Map<string, Texture>, state: ItemDisplay) {
      if (!shell) return;
      selection = state.preview || state.selectedId ? { room, textures, state } : undefined;
      if (photo) state = {};
      const selId = state.selectedId ?? null;
      const prev = state.preview ?? null;
      const prevWall = prev?.item.support.kind === 'wall' ? prev.item.support.wall : null;

      // Fast path 1: selecting/deselecting an already-placed item only swaps its overlay.
      if (
        activeItems && activeKey && !prev && activeKey.previewId === null &&
        activeKey.items === room.items &&
        activeKey.lighting === room.lighting &&
        activeKey.textures === textures &&
        activeItems.setSelected(selId)
      ) {
        activeKey.selectedId = selId;
        return;
      }

      // Fast path 2: when dragging/rotating the same preview item (even when validity flips),
      // update its 3D transform and overlay tint in-place instead of rebuilding every mesh in the room!
      if (
        activeItems && activeKey && prev &&
        activeKey.items === room.items &&
        activeKey.lighting === room.lighting &&
        activeKey.textures === textures &&
        activeKey.selectedId === selId &&
        activeKey.previewId === prev.item.id &&
        activeKey.previewType === prev.item.type &&
        activeKey.previewColor === prev.item.color &&
        activeKey.previewWall === prevWall &&
        activeItems.movePreview(room, prev.item, prev.valid)
      ) {
        activeKey.previewValid = prev.valid;
        return;
      }

      removeItems(activeItems);
      activeItems = buildItemsLayer(room, shell.walls, textures, selId, prev);
      activeKey = {
        items: room.items,
        lighting: room.lighting,
        textures,
        selectedId: selId,
        previewId: prev?.item.id ?? null,
        previewType: prev?.item.type ?? null,
        previewColor: prev?.item.color ?? null,
        previewValid: prev?.valid ?? null,
        previewWall: prevWall,
      };
      scene.add(activeItems.root);
      if (!shell.other?.model.visible) return;
      const companion = roomOnFloor(room, 2);
      if (companion.items === otherSource && textures === otherTextures) return;
      removeItems(otherItems);
      // Omit PointLights on the inactive floor so 1st-floor lights don't bleed through the slab into the 2nd floor (and vice versa).
      otherItems = buildItemsLayer(companion, shell.other.walls, textures, null, null, true);
      shell.other.model.add(otherItems.root);
      otherSource = companion.items;
      otherTextures = textures;
    },
    cutaway(angle: number, eye?: Vector3) {
      const changed = shell?.cutaway(angle, eye) ?? false;
      if (changed) {
        activeItems?.syncCutaway();
        otherItems?.syncCutaway();
      }
      return changed;
    },
    pickingTargets(room?: Room) {
      if (!room || !shell || !activeItems) return null;
      return {
        room, floorMesh: shell.floorMesh, wallMeshes: shell.wallMeshes, walls: shell.walls,
        stairs: shell.stairs,
        itemsRoot: activeItems.root, itemMeshes: activeItems.itemMeshes, surfaceTargets: activeItems.surfaceTargets,
      };
    },
    visibleWall(): WallIndex {
      return shell?.wallMeshes.find(mesh => shell?.walls[mesh.userData.wallIndex]?.visible)?.userData.wallIndex ?? 0;
    },
  };
}
