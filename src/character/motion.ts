import { Bone, Float32BufferAttribute, MathUtils, Skeleton, SkinnedMesh, Uint16BufferAttribute, type Mesh } from 'three';
import { RUN_STRIDE } from '../state/walk';

export type Pose = 'stand' | 'sit' | 'lie';
export type PreviewAction = 'walk' | 'run' | 'jump' | 'place';

const { clamp, smoothstep } = MathUtils;
const knee = 0.289;
const ankle = 0.534;
const legScale = 1.11;
const thighLength = knee * legScale;
const shinLength = (ankle - knee) * legScale;
const extension = thighLength + shinLength;
const hipHeight = 0.66 * legScale;

// Each mirrored pair shares the same vertex weights. Boots and hands get their own
// end joints so the knee can flex while a sole stays flat against the floor.
export function bendable(source: Mesh, leg: boolean) {
  const { geometry, material } = source;
  const scale = leg ? legScale : 1.36;
  const middle = (leg ? knee : 0.177) * scale;
  const end = (leg ? ankle : 0.314) * scale;
  if (!geometry.hasAttribute('skinIndex')) {
    // Stretch in bind space so bending cannot shear the shoe or wrist.
    geometry.scale(1, scale, 1);
    const points = geometry.getAttribute('position');
    const indices = new Uint16BufferAttribute(new Uint16Array(points.count * 4), 4);
    const weights = new Float32BufferAttribute(new Float32Array(points.count * 4), 4);
    for (let i = 0; i < points.count; i++) {
      const distance = -points.getY(i);
      const lower = smoothstep(distance, middle - 0.05, middle + 0.05);
      const tip = smoothstep(distance, end - 0.018, end + 0.018);
      indices.setXYZ(i, 0, 1, 2);
      weights.setXYZ(i, 1 - lower, lower - tip, tip);
    }
    geometry.setAttribute('skinIndex', indices);
    geometry.setAttribute('skinWeight', weights);
  }
  const base = new Bone();
  const hinge = new Bone();
  const tip = new Bone();
  hinge.position.y = -middle;
  tip.position.y = middle - end;
  base.add(hinge);
  hinge.add(tip);
  const mesh = new SkinnedMesh(geometry, material);
  mesh.add(base);
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton([base, hinge, tip]));
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  return { mesh, hinge, tip };
}

type Limb = ReturnType<typeof bendable>;

export function jumpHeight(t: number) {
  const flight = clamp((t - 0.18) / 0.64, 0, 1);
  return 4 * 0.34 * flight * (1 - flight);
}

export function placementReach(t: number) {
  return smoothstep(t, 0, 0.49) * (1 - smoothstep(t, 0.58, 1));
}

export function movement(phase: number, reach: number, run: boolean, jump: number, weight = 1, bend = 0) {
  const flight = jumpHeight(jump);
  const tuck = flight / 0.34;
  const anticipation = Math.sin(Math.PI * clamp(jump / 0.18, 0, 1)) ** 2;
  const landing = Math.sin(Math.PI * clamp((jump - 0.82) / 0.18, 0, 1)) ** 2;
  const crouch = anticipation * 0.78 + landing;
  const jumping = smoothstep(jump, 0, 0.17) * (1 - smoothstep(jump, 0.82, 1));
  const travel = smoothstep(Math.abs(phase), 0, 0.85) * (1 - Math.max(reach, bend)) * (1 - jumping) * clamp(weight, 0, 1);
  const stride = Math.sin(phase) * travel;
  const passing = Math.cos(phase) * travel;
  // Compress over the planted foot. Deep knee bend when crouching/kneeling for garden or low floor actions!
  const support = Math.cos(phase - 0.11) ** 2;
  const drop = reach * 0.08 + bend * 0.25 + crouch * 0.115 +
    (run ? travel * (0.058 + 0.031 * support) : 0.065 * stride ** 2);
  const airborne = run ? 0.097 * smoothstep(Math.abs(stride), 0.735, 1) : 0;
  const lean = reach * 0.4 + bend * 0.54 + travel * (run ? 0.19 + 0.044 * support : 0.045) + crouch * 0.31 + tuck * 0.1;
  return { phase, reach, bend, run, tuck, crouch, stride, passing, travel, drop, lean, height: hipHeight + flight + airborne - drop };
}

// Plant at ground speed for 26% of a stride, then fold the heel behind the hip
// and drive the knee forward before extending the foot for the next contact.
function runningStep(side: number, phase: number) {
  const cycle = (phase / (2 * Math.PI) + (side > 0 ? 0.63 : 0.13)) % 1;
  const strideLength = 2 * Math.PI / RUN_STRIDE;
  const contact = (0.13 - cycle) * strideLength;
  const heel = MathUtils.lerp(contact, -0.395, smoothstep(cycle, 0.26, 0.43));
  const drive = MathUtils.lerp(heel, 0.32, smoothstep(cycle, 0.41, 0.82));
  const forward = MathUtils.lerp(drive, contact + strideLength, smoothstep(cycle, 0.81, 1));
  const lift = 0.32 * smoothstep(cycle, 0.22, 0.46) *
    (1 - 0.48 * smoothstep(cycle, 0.46, 0.78)) * (1 - smoothstep(cycle, 0.78, 1));
  const toe = 1.06 * smoothstep(cycle, 0.23, 0.42) * (1 - smoothstep(cycle, 0.45, 0.82))
    - 0.12 * Math.sin(Math.PI * smoothstep(cycle, 0.83, 1));
  return { forward, lift, toe };
}

// Two-link inverse kinematics. A planted foot travels back as its hip advances.
// Solve for the ankle before counter-rotating the shoe to keep it level.
function step(leg: Limb, forward: number, lift: number, drop: number, toe: number) {
  const down = extension - drop - lift;
  const cosine = (forward ** 2 + down ** 2 - thighLength ** 2 - shinLength ** 2) / (2 * thighLength * shinLength);
  const bend = Math.acos(clamp(cosine, -1, 1));
  const hip = -Math.atan2(forward, down) - Math.atan2(shinLength * Math.sin(bend), thighLength + shinLength * Math.cos(bend));
  leg.mesh.rotation.x = hip;
  leg.hinge.rotation.x = bend;
  leg.tip.rotation.x = toe - hip - bend;
}

export interface ConsumeState {
  amount: number; // 0..1 envelope
  cycle: number;  // 0..1 rhythmic bite/scoop/sip phase
  mode: 'drink' | 'bite' | 'spoon';
}

export function poseSide(
  side: number,
  pose: Pose,
  motion: ReturnType<typeof movement>,
  arm: Limb,
  leg: Limb,
  climbing = false,
  holding = false,
  consumeState: ConsumeState | null = null,
  firstPerson = false,
  washState: { amount: number; cycle: number } | null = null,
) {
  const { run, reach, bend, stride, travel, passing, tuck, crouch, drop } = motion;
  const swing = side * stride;
  const lift = Math.max(0, side * passing) ** 2;
  const sprint = run ? travel : 0;

  if (pose === 'stand') {
    const foot = run ? runningStep(side, motion.phase) : null;
    // Slight staggered stance when kneeling/crouching so the pose looks grounded and natural
    const kneelFoot = side * bend * 0.09;
    const forward = (foot ? foot.forward * travel : swing * (climbing ? 0.145 : 0.26)) + side * tuck * 0.115 + kneelFoot;
    const raise = (foot ? foot.lift * travel : lift * (climbing ? 0.235 : 0.124)) + tuck * (0.15 + side * 0.035);
    step(leg, forward, raise, drop, (foot ? foot.toe * travel : lift * 0.3) + tuck * 0.32);
    const pump = side * Math.sin(motion.phase - 0.21) * sprint;
    arm.mesh.rotation.x = (run ? pump * 0.93 : swing * 0.42) + sprint * 0.31 + crouch * 0.54
      - reach * 1.01 - bend * 0.92 - tuck * (1.65 + side * 0.49);
    arm.mesh.rotation.y = 0;
    arm.mesh.rotation.z = side * (0.115 - reach * 0.29 - bend * 0.18 + tuck * 0.53);
    arm.hinge.rotation.x = -0.14 - sprint * 1.13 + pump * 0.22 - reach * 0.31 - bend * 0.42 - tuck * 0.31 - Math.max(0, -swing) * 0.2;
    arm.tip.rotation.x = 0.08 * swing + 0.12 * side * passing * sprint - reach * 0.16;
  } else {
    const seated = pose === 'sit';
    leg.mesh.rotation.x = seated ? -1.52 : 0;
    leg.hinge.rotation.x = seated ? 1.48 : 0;
    leg.tip.rotation.x = 0;
    arm.mesh.rotation.set(seated ? -0.39 : 0.12, 0, side * (seated ? 0.08 : 0.16));
    arm.hinge.rotation.x = seated ? -0.57 : 0;
    arm.tip.rotation.x = 0;
  }

  // Both arms scrubbing hands / dishes together over a sink basin
  const washAmt = washState?.amount ?? 0;
  if (pose === 'stand' && washAmt > 0.001) {
    const scrub = Math.sin((washState?.cycle ?? 0) * Math.PI * 2) * side;
    const alt = Math.cos((washState?.cycle ?? 0) * Math.PI * 2);
    // Inward yaw brings both hands together right under the faucet stream
    arm.mesh.rotation.x = MathUtils.lerp(arm.mesh.rotation.x, -0.82 + scrub * 0.14, washAmt);
    arm.mesh.rotation.y = MathUtils.lerp(arm.mesh.rotation.y, -side * (0.44 + alt * 0.08), washAmt);
    arm.mesh.rotation.z = MathUtils.lerp(arm.mesh.rotation.z, -side * 0.14, washAmt);
    arm.hinge.rotation.x = MathUtils.lerp(arm.hinge.rotation.x, -1.08 + scrub * 0.18, washAmt);
    arm.tip.rotation.x = 0;
    return;
  }

  const amt = consumeState?.amount ?? 0;
  const cyc = consumeState?.cycle ?? 0;
  const mode = consumeState?.mode ?? 'bite';

  // Right arm (side === -1, shoulder at x = -0.20): M = T * R * S so POSITIVE ry and POSITIVE rz swing the forearm INWARD (+X) toward chest/mouth
  if (side === -1 && pose !== 'lie' && (holding || amt > 0)) {
    const baseShoulderX = firstPerson ? -0.52 : -0.36;
    const baseShoulderZ = firstPerson ? 0.12 : 0.08;
    const baseElbowX = firstPerson ? -0.96 : -0.88;

    if (amt > 0 && mode === 'spoon') {
      // Hold bowl/plate squarely at center-chest directly underneath the dipping spoon
      arm.mesh.rotation.x = MathUtils.lerp(baseShoulderX, -0.78, amt);
      arm.mesh.rotation.y = MathUtils.lerp(0.14, 0.52, amt);
      arm.mesh.rotation.z = MathUtils.lerp(baseShoulderZ, 0.18, amt);
      arm.hinge.rotation.x = MathUtils.lerp(baseElbowX, -1.25, amt);
    } else {
      // Bring cup / toast / BBQ skewer squarely to the center of the mouth
      const bob = Math.sin(cyc * Math.PI) * 0.14 * amt;
      arm.mesh.rotation.x = MathUtils.lerp(baseShoulderX, -1.36, amt) - bob;
      arm.mesh.rotation.y = MathUtils.lerp(0.14, 0.58, amt);
      arm.mesh.rotation.z = MathUtils.lerp(baseShoulderZ, 0.22, amt);
      arm.hinge.rotation.x = MathUtils.lerp(baseElbowX, -1.52, amt) - bob * 0.6;
    }
    arm.tip.rotation.x = 0;
  }

  // Left arm (side === 1, shoulder at x = +0.20): NEGATIVE ry and NEGATIVE rz swing the forearm INWARD (-X) toward bowl & mouth
  if (side === 1 && pose !== 'lie' && amt > 0 && mode === 'spoon') {
    // cyc: 0 = dipping spoon down into the bowl at center-chest, 1 = lifting spoonful cleanly up to the mouth
    const dipToMouth = Math.sin(cyc * Math.PI);
    arm.mesh.rotation.x = MathUtils.lerp(-0.82, -1.35, dipToMouth) * amt;
    arm.mesh.rotation.y = MathUtils.lerp(-0.4, -0.32, dipToMouth) * amt;
    arm.mesh.rotation.z = MathUtils.lerp(-0.12, -0.16, dipToMouth) * amt;
    arm.hinge.rotation.x = MathUtils.lerp(-1.18, -1.65, dipToMouth) * amt;
    arm.tip.rotation.x = 0;
  }
}
