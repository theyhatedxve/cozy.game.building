import type { Scene, Texture, Vector3 } from 'three';
import { backyardPlan } from '../state/backyard';
import type { Room, WallIndex } from '../state/room';
import { activeUpperLayout, BALCONY_EDGE, planDimensions, roomOnFloor } from '../state/roomFloors';
import { createConnectedRoom } from './connectedRoom';
import { clearDivisionDoors } from './divisionDoors';
import { buildItemsLayer, disposeGroup, type PreviewState } from './items';

type ItemsLayer = ReturnType<typeof buildItemsLayer>;
type ItemDisplay = { selectedId?: string | null; preview?: PreviewState | null };

export function createRoomLayers(scene: Scene) {
  let shell: ReturnType<typeof createConnectedRoom> | undefined;
  let activeItems: ItemsLayer | undefined;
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
    selection = undefined;
    otherSource = otherTextures = undefined;
    if (!shell) return;
    clearDivisionDoors();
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
      removeItems(activeItems);
      activeItems = buildItemsLayer(room, shell.walls, textures, state.selectedId ?? null, state.preview ?? null);
      scene.add(activeItems.root);
      if (!shell.other?.model.visible) return;
      const companion = roomOnFloor(room, 2);
      if (companion.items === otherSource && textures === otherTextures) return;
      removeItems(otherItems);
      otherItems = buildItemsLayer(companion, shell.other.walls, textures, null, null);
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
