import { Group } from 'three';
import { defaultAppearance, validAppearance, type CharacterAppearance } from '../state/character';
import { addHead } from './head';
import { characterMaterials } from './materials';
import { bendable, movement, poseSide, type Pose } from './motion';

export interface CharacterRig {
  root: Group;
  setPose(pose: Pose, phase?: number, reach?: number, run?: boolean, jump?: number, weight?: number, climbing?: boolean): void;
  dispose(): void;
}

export function createCharacter(input: CharacterAppearance): CharacterRig {
  const appearance = validAppearance(input) ? input : defaultAppearance();
  const materials = characterMaterials(appearance);
  const { part } = materials;
  const male = appearance.gender === 'male';
  const root = new Group();
  const hips = new Group();
  const spine = new Group();
  const chest = new Group();
  root.add(hips);
  hips.add(spine);
  spine.add(chest);
  const torso = part(appearance.outfit);
  torso.scale.set(male ? 1.05 : 0.925, 1.045, 0.92);
  const waist = part('waist');
  waist.scale.set(male ? 0.97 : 0.93, 1.035, 0.9);
  chest.add(waist, torso);
  const head = addHead(chest, materials, appearance);

  const sleeve = appearance.outfit === 'terracotta' ? 'teeSleeve'
    : appearance.outfit === 'varsity' ? 'varsitySleeve' : 'sleeve';
  const sides = [1, -1].map(side => {
    const arm = bendable(part(sleeve), false);
    arm.mesh.position.set(side * (male ? 0.212 : 0.189), 0.432, 0);
    arm.mesh.scale.x = side;
    chest.add(arm.mesh);
    const leg = bendable(part('leg'), true);
    leg.mesh.position.set(side * (male ? 0.092 : 0.086), 0, 0);
    leg.mesh.scale.x = side;
    hips.add(leg.mesh);
    return { side, arm, leg };
  });

  function setPose(pose: Pose, phase = 0, reach = 0, run = false, jump = 0, weight = 1, climbing = false) {
    const motion = pose === 'stand' ? movement(phase, reach, run, jump, weight) : movement(0, 0, false, 0);
    const { height, passing, stride, lean, crouch, tuck } = motion;
    const y = pose === 'stand' ? height : pose === 'sit' ? 0.09 : 0.14;
    hips.position.set(-passing * 0.022, y, pose === 'sit' ? -0.04 : 0);
    hips.rotation.set(pose === 'lie' ? -Math.PI / 2 : 0, -stride * 0.045, 0);
    spine.rotation.set(lean, stride * 0.045, passing * 0.025);
    chest.rotation.y = stride * (run ? 0.16 : 0.105);
    head.rotation.set(-lean * 0.6 + crouch * 0.12 - tuck * 0.1, -chest.rotation.y * 0.78, -passing * 0.018);
    for (const { side, arm, leg } of sides) poseSide(side, pose, motion, arm, leg, climbing);
  }

  setPose('stand');
  return {
    root,
    setPose,
    dispose() {
      for (const { arm, leg } of sides) {
        arm.mesh.skeleton.dispose();
        leg.mesh.skeleton.dispose();
      }
      materials.dispose();
    },
  };
}
