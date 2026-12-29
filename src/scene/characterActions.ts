import { CylinderGeometry, Group, MathUtils, Mesh, MeshStandardMaterial } from 'three';
import { placementReach, type PreviewAction } from '../character/motion';
import type { CharacterRig } from '../character/rig';
import { buildFurnitureMesh } from '../furniture/models';
import { JUMP_MS } from '../state/walk';
import { createDraftItem } from '../state/placement';
import { loadPreferences } from '../state/preferences';
import { prefersReducedMotion } from './viewPreferences';
import { disposeGroup } from './items';

function plantDisplay() {
  const group = new Group();
  const standHeight = 0.74;
  const stand = new Mesh(new CylinderGeometry(0.18, 0.15, standHeight + 0.101, 28),
    new MeshStandardMaterial({ color: 0xb37950 }));
  stand.position.y = (standHeight - 0.101) / 2;
  const plant = buildFurnitureMesh(createDraftItem('plant'));
  plant.scale.setScalar(0.68);
  group.add(stand, plant);
  const distance = 0.63;
  stand.position.z = distance;
  return {
    group,
    update(t: number) {
      const progress = MathUtils.smoothstep(t, 0, 0.51);
      plant.position.set(0, standHeight + (1 - progress) * 0.15 + 0.07 * Math.sin(progress * Math.PI),
        distance * (0.43 + 0.57 * progress));
    },
  };
}

export function characterActions(redraw: () => void) {
  let frame = 0;
  let reach = 0;
  let turn = 0;
  let cleanup = () => {};

  function stop() {
    cancelAnimationFrame(frame);
    cleanup();
    cleanup = () => {};
  }

  function play(duration: number, update: (t: number) => void, finish: () => void) {
    const start = performance.now();
    cleanup = finish;
    function tick(now: number) {
      const t = MathUtils.clamp((now - start) / duration, 0, 1);
      if (t < 1) {
        update(t);
        frame = requestAnimationFrame(tick);
      } else stop();
      redraw();
    }
    tick(start);
  }

  function preview(rig: CharacterRig, action: PreviewAction) {
    stop();
    const demo = action === 'place' ? plantDisplay() : null;
    if (demo) rig.root.add(demo.group);
    const run = action === 'run';
    const duration = { walk: 2850, run: 2700, jump: JUMP_MS, place: 1600 };
    play(duration[action], t => {
      if (demo) {
        demo.update(t);
        rig.setPose('stand', 0, placementReach(t));
      } else if (action === 'jump') {
        rig.setPose('stand', 0, 0, false, t);
      } else {
        const blend = MathUtils.smoothstep(t, 0, 0.075) * (1 - MathUtils.smoothstep(t, 0.89, 1));
        rig.setPose('stand', t * Math.PI * (run ? 10 : 6), 0, run, 0, blend);
      }
    }, () => {
      rig.setPose('stand');
      if (demo) {
        demo.group.removeFromParent();
        disposeGroup(demo.group);
      }
    });
  }

  function place(item: Group, rig: CharacterRig | null) {
    stop();
    if (prefersReducedMotion(loadPreferences().motion)) return;
    const scale = item.scale.clone();
    play(rig ? 850 : 320, t => {
      if (rig) {
        reach = placementReach(t);
        const dx = item.position.x - rig.root.position.x;
        const dz = item.position.z - rig.root.position.z;
        turn = Math.atan2(dx, dz);
      }
      const drop = MathUtils.smoothstep(t, rig ? 0.3 : 0, rig ? 0.85 : 1);
      item.scale.copy(scale).multiplyScalar(1 - 0.12 * (1 - drop) + 0.055 * Math.sin(drop * Math.PI));
    }, () => {
      item.scale.copy(scale);
      reach = 0;
    });
  }

  function reachAt(wx: number, wz: number, rig: CharacterRig | null) {
    if (!rig || prefersReducedMotion(loadPreferences().motion)) return;
    stop();
    play(560, t => {
      reach = placementReach(t);
      const dx = wx - rig.root.position.x;
      const dz = wz - rig.root.position.z;
      turn = Math.atan2(dx, dz);
    }, () => {
      reach = 0;
    });
  }

  function facing(yaw: number) {
    const delta = turn - yaw;
    return yaw + Math.atan2(Math.sin(delta), Math.cos(delta)) * reach;
  }

  return { stop, preview, place, reachAt, facing, get reach() { return reach; } };
}
