import { CylinderGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from 'three';
import { defaultAppearance, validAppearance, type CharacterAppearance } from '../state/character';
import { addHead } from './head';
import { createHeldItemController, getHeldItemDef, type HeldItemId } from './heldItem';
import { characterMaterials } from './materials';
import { bendable, movement, poseSide, type ConsumeState, type Pose } from './motion';

export interface CharacterRig {
  root: Group;
  setPose(pose: Pose, phase?: number, reach?: number, run?: boolean, jump?: number, weight?: number, climbing?: boolean, consume?: number, headYaw?: number, turnBank?: number, consumeCycle?: number, bend?: number, wash?: number, washCycle?: number): void;
  setFirstPerson(enabled: boolean): void;
  getEyeWorldPosition(out: Vector3): Vector3;
  holdItem(id: HeldItemId | null): void;
  heldItem(): HeldItemId | null;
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

  const rightSide = sides.find(s => s.side === -1)!;
  // Mount wristPivot right at the character's real hand palm so cups, bowls & plates rest cleanly on/in front of the hand with zero overlap
  const wristPivot = new Group();
  wristPivot.position.set(0, -0.055, 0);
  wristPivot.scale.x = -1; // cancel mirrored arm scale so held props keep normal normals
  rightSide.arm.tip.add(wristPivot);

  const handSocket = new Group();
  wristPivot.add(handSocket);
  const held = createHeldItemController(handSocket);

  // Left-hand stainless spoon oriented INWARD from the fingers toward the mouth & bowl (never backward over the shoulder!)
  const leftSide = sides.find(s => s.side === 1)!;
  const spoonGroup = new Group();
  spoonGroup.position.set(-0.02, -0.065, 0.02);
  spoonGroup.visible = false;
  const spoonMat = new MeshStandardMaterial({ color: '#cfd6de', roughness: 0.2, metalness: 0.85 });
  const spoonHandle = new Mesh(new CylinderGeometry(0.0045, 0.0038, 0.13, 8), spoonMat);
  spoonHandle.rotation.z = Math.PI / 2;
  spoonHandle.position.set(-0.045, 0, 0);
  const spoonBowl = new Mesh(new SphereGeometry(0.017, 10, 8), spoonMat);
  spoonBowl.scale.set(1.25, 0.35, 0.85);
  spoonBowl.position.set(-0.115, -0.002, 0);
  const spoonFoodMat = new MeshStandardMaterial({ color: '#dfa154', roughness: 0.45 });
  const spoonFood = new Mesh(new SphereGeometry(0.012, 8, 8), spoonFoodMat);
  spoonFood.scale.set(1.1, 0.55, 0.85);
  spoonFood.position.set(-0.115, 0.005, 0);
  spoonGroup.add(spoonHandle, spoonBowl, spoonFood);
  leftSide.arm.tip.add(spoonGroup);

  // First-person eye anchor mounted directly on chest so the camera leans, dips, and moves WITH the character's body
  const eyeSocket = new Group();
  eyeSocket.position.set(0, 0.76, 0.14);
  chest.add(eyeSocket);

  let firstPerson = false;

  function setPose(pose: Pose, phase = 0, reach = 0, run = false, jump = 0, weight = 1, climbing = false, consume = 0, headYaw = 0, turnBank = 0, consumeCycle = 0, bend = 0, wash = 0, washCycle = 0) {
    const heldId = held.current();
    const heldDef = heldId ? getHeldItemDef(heldId) : null;
    const consumeMode: ConsumeState['mode'] = heldDef
      ? (heldDef.verb === 'drink' ? 'drink' : (heldDef.grip === 'bowl' || heldDef.grip === 'plate') ? 'spoon' : 'bite')
      : 'bite';
    const consumeState: ConsumeState | null = consume > 0.001
      ? { amount: consume, cycle: consumeCycle, mode: consumeMode }
      : null;
    const washState = wash > 0.001 ? { amount: wash, cycle: washCycle } : null;

    // Add gentle natural knee/waist relax when eating over a bowl or leaning over a sink
    const eatBend = consume > 0 && consumeMode === 'spoon' ? consume * 0.18 : 0;
    const washBend = wash > 0 ? wash * 0.14 : 0;
    const motion = pose === 'stand' ? movement(phase, reach, run, jump, weight, Math.max(bend, eatBend, washBend)) : movement(0, 0, false, 0);
    const { height, passing, stride, lean, crouch, tuck } = motion;
    const y = pose === 'stand' ? height : pose === 'sit' ? 0.09 : 0.14;
    hips.position.set(-passing * 0.022, y, pose === 'sit' ? -0.04 : 0);
    hips.rotation.set(pose === 'lie' ? -Math.PI / 2 : 0, -stride * 0.045, turnBank * 0.6);

    // Subtle upper-body follow when turning head + expressive forward bend when eating or washing at a sink
    const clampedHead = MathUtils.clamp(headYaw, -1.08, 1.08);
    const eatLean = consume > 0
      ? (consumeMode === 'drink' ? -0.09 * consume * Math.sin(consumeCycle * Math.PI) : consumeMode === 'spoon' ? 0.18 * consume : 0.12 * consume)
      : 0;
    const washLean = wash * 0.22;
    spine.rotation.set(lean + eatLean + washLean, stride * 0.045 + clampedHead * 0.16, passing * 0.025 + turnBank * 0.45);
    chest.rotation.y = stride * (run ? 0.16 : 0.105) + clampedHead * 0.12;

    // Expressive head motion: tilt back for sips, lean down to meet spoon/bite, or look down into the sink while washing
    const sipTilt = consumeMode === 'drink' ? -0.24 * consume * Math.sin(consumeCycle * Math.PI) : 0;
    const chewNod = consumeMode !== 'drink' ? (0.24 * consume + Math.sin(consumeCycle * Math.PI * 4) * 0.08 * consume) : 0;
    const washLook = wash * 0.34;
    head.rotation.set(
      -(lean + eatLean + washLean) * 0.48 + crouch * 0.12 - tuck * 0.1 + sipTilt + chewNod + washLook,
      clampedHead * 0.72 - stride * (run ? 0.12 : 0.08),
      -passing * 0.018,
    );

    const holding = Boolean(heldId) && wash < 0.05;
    for (const { side, arm, leg } of sides) poseSide(side, pose, motion, arm, leg, climbing, holding, consumeState, firstPerson, washState);

    const showSpoon = consume > 0.05 && consumeMode === 'spoon';
    spoonGroup.visible = showSpoon;
    if (showSpoon && heldDef) {
      spoonFoodMat.color.set(heldDef.color);
      // Show a scoop of food on the spoon as it rises from the bowl to the mouth
      spoonFood.visible = Math.sin(consumeCycle * Math.PI) > 0.22;
      const leftPitch = leftSide.arm.mesh.rotation.x + leftSide.arm.hinge.rotation.x;
      // Keep spoon horizontal and angled slightly forward toward the bowl/mouth
      spoonGroup.rotation.set(-leftPitch, 0.22, 0.08);
    }

    // Keep wristPivot world-upright while holding, tilting cup cleanly toward lips when sipping
    if (holding || consume > 0) {
      const armPitch = rightSide.arm.mesh.rotation.x + rightSide.arm.hinge.rotation.x;
      const cupTilt = consumeMode === 'drink' ? consume * Math.sin(consumeCycle * Math.PI) * 0.52 : 0;
      wristPivot.rotation.set(-armPitch + cupTilt, 0, rightSide.arm.mesh.rotation.z * 0.65);
      const shrink = consume > 0 ? Math.max(0.76, 1 - consume * 0.14 - Math.sin(consumeCycle * Math.PI) * 0.06 * consume) : 1;
      handSocket.scale.setScalar(shrink);
    } else {
      wristPivot.rotation.set(0, 0, 0);
      handSocket.scale.setScalar(1);
    }
  }

  setPose('stand');
  return {
    root,
    setPose,
    setFirstPerson(enabled: boolean) {
      firstPerson = enabled;
      head.visible = !enabled;
    },
    getEyeWorldPosition(out: Vector3) {
      root.updateMatrixWorld(true);
      return eyeSocket.getWorldPosition(out);
    },
    holdItem(id: HeldItemId | null) {
      held.hold(id);
    },
    heldItem: () => held.current(),
    dispose() {
      held.dispose();
      for (const { arm, leg } of sides) {
        arm.mesh.skeleton.dispose();
        leg.mesh.skeleton.dispose();
      }
      materials.dispose();
    },
  };
}
