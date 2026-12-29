import {
  CylinderGeometry, Group, MathUtils, Mesh, MeshStandardMaterial, RingGeometry, SphereGeometry,
} from 'three';

interface Droplet {
  mesh: Mesh;
  phase: number;
  speed: number;
  baseX: number;
  baseZ: number;
}

interface Ripple {
  mesh: Mesh;
  mat: MeshStandardMaterial;
  phase: number;
}

interface SteamPuff {
  mesh: Mesh;
  mat: MeshStandardMaterial;
  phase: number;
  baseX: number;
  baseZ: number;
  driftX: number;
}

interface Bubble {
  mesh: Mesh;
  baseY: number;
  phase: number;
  amp: number;
}

export type SinkWashProp = 'none' | 'plate' | 'mug';

interface WaterFixture {
  kind: 'shower' | 'tub' | 'sink';
  root: Group;
  running: boolean;
  topY: number;
  bottomY: number;
  droplets: Droplet[];
  ripples: Ripple[];
  steam: SteamPuff[];
  bubbles: Bubble[];
  faucetStream?: Mesh;
  washPlate?: Group;
  washMug?: Group;
  washProp?: SinkWashProp;
  doorPivot?: Group;
  doorAngle: number;
  doorFrame: number | null;
}

const fixtures = new Map<string, WaterFixture>();
const runningIds = new Set<string>();
const sinkProps = new Map<string, SinkWashProp>();
let animFrame: number | null = null;
let redrawCallback: (() => void) | null = null;

function ensureLoop() {
  if (animFrame !== null) return;
  let last = performance.now();
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now * 0.001;
    let anyRunning = false;

    for (const fx of fixtures.values()) {
      if (!fx.running) continue;
      anyRunning = true;
      const span = Math.max(0.2, fx.topY - fx.bottomY);

      // Animate falling shower rainfall droplets
      for (const drop of fx.droplets) {
        drop.phase = (drop.phase + dt * drop.speed) % 1;
        drop.mesh.position.y = fx.topY - drop.phase * span;
        drop.mesh.position.x = drop.baseX * (0.45 + drop.phase * 0.65);
        drop.mesh.position.z = drop.baseZ * (0.45 + drop.phase * 0.65);
      }

      // Animate pulsing splash ripple rings
      for (const rip of fx.ripples) {
        rip.phase = (rip.phase + dt * 1.35) % 1;
        const s = 0.4 + rip.phase * 1.9;
        rip.mesh.scale.setScalar(s);
        rip.mat.opacity = (1 - rip.phase) * 0.48;
      }

      // Animate gentle rising warm steam puffs
      for (const puff of fx.steam) {
        puff.phase = (puff.phase + dt * 0.32) % 1;
        puff.mesh.position.y = fx.bottomY + 0.35 + puff.phase * (span * 0.85);
        puff.mesh.position.x = puff.baseX + Math.sin(t * 1.2 + puff.phase * 6) * 0.05 + puff.driftX * puff.phase;
        const s = 0.65 + puff.phase * 1.15;
        puff.mesh.scale.setScalar(s);
        puff.mat.opacity = Math.sin(puff.phase * Math.PI) * 0.22;
      }

      // Animate floating cozy bath soap bubbles
      for (const b of fx.bubbles) {
        b.mesh.position.y = b.baseY + Math.sin(t * 2.1 + b.phase) * b.amp;
      }

      // Subtle shimmer on running tub/sink faucet stream
      if (fx.faucetStream) {
        const pulse = 0.92 + Math.sin(t * 18) * 0.12;
        fx.faucetStream.scale.set(pulse, 1, pulse);
      }

      // Gentle scrubbing wobble for plate/mug being washed in the sink
      if (fx.washPlate && fx.washPlate.visible) {
        fx.washPlate.rotation.z = Math.sin(t * 9) * 0.22;
        fx.washPlate.rotation.y = Math.cos(t * 5) * 0.35;
      }
      if (fx.washMug && fx.washMug.visible) {
        fx.washMug.rotation.z = Math.sin(t * 9.5) * 0.26;
        fx.washMug.rotation.y = t * 2.4;
      }
    }

    if (anyRunning) {
      redrawCallback?.();
      animFrame = requestAnimationFrame(tick);
    } else {
      animFrame = null;
    }
  };
  animFrame = requestAnimationFrame(tick);
}

export function clearWaterFixtures() {
  if (animFrame !== null) {
    cancelAnimationFrame(animFrame);
    animFrame = null;
  }
  for (const fx of fixtures.values()) {
    if (fx.doorFrame !== null) cancelAnimationFrame(fx.doorFrame);
  }
  fixtures.clear();
}

export function stopAllWaterFixtures() {
  runningIds.clear();
  sinkProps.clear();
  for (const fx of fixtures.values()) {
    fx.running = false;
    fx.root.visible = false;
    if (fx.washPlate) fx.washPlate.visible = false;
    if (fx.washMug) fx.washMug.visible = false;
  }
  if (animFrame !== null) {
    cancelAnimationFrame(animFrame);
    animFrame = null;
  }
}

export function setSinkWashState(itemId: string, running: boolean, prop: SinkWashProp = 'none', onFrame?: () => void) {
  if (running && prop !== 'none') sinkProps.set(itemId, prop);
  else sinkProps.delete(itemId);
  const fx = fixtures.get(itemId);
  if (fx) {
    fx.washProp = running ? prop : 'none';
    if (fx.washPlate) fx.washPlate.visible = running && prop === 'plate';
    if (fx.washMug) fx.washMug.visible = running && prop === 'mug';
  }
  setWaterFixtureRunning(itemId, running, onFrame);
}

export function isWaterFixtureRunning(itemId: string): boolean {
  return runningIds.has(itemId);
}

export function setWaterFixtureRunning(itemId: string, running: boolean, onFrame?: () => void) {
  if (onFrame) redrawCallback = onFrame;
  if (running) runningIds.add(itemId);
  else runningIds.delete(itemId);
  const fx = fixtures.get(itemId);
  if (!fx) return;
  fx.running = running;
  fx.root.visible = running;
  if (running) ensureLoop();
  else redrawCallback?.();
}

export function animateShowerDoor(
  itemId: string,
  open: boolean,
  onFrame: () => void,
  durationMs = 420,
): Promise<void> {
  const fx = fixtures.get(itemId);
  if (!fx || !fx.doorPivot) return Promise.resolve();
  if (fx.doorFrame !== null) {
    cancelAnimationFrame(fx.doorFrame);
    fx.doorFrame = null;
  }
  const from = fx.doorAngle;
  const to = open ? 1.55 : 0;
  if (durationMs <= 0 || Math.abs(to - from) < 0.001) {
    fx.doorAngle = to;
    fx.doorPivot.rotation.y = to;
    onFrame();
    return Promise.resolve();
  }
  return new Promise(resolve => {
    const start = performance.now();
    const tick = (now: number) => {
      const p = MathUtils.smoothstep(now - start, 0, durationMs);
      fx.doorAngle = from + (to - from) * p;
      fx.doorPivot!.rotation.y = fx.doorAngle;
      onFrame();
      if (p < 1) fx.doorFrame = requestAnimationFrame(tick);
      else {
        fx.doorFrame = null;
        resolve();
      }
    };
    fx.doorFrame = requestAnimationFrame(tick);
  });
}

export function createShowerWaterRig(
  itemId: string,
  opts: { topY: number; bottomY: number; centerX: number; centerZ: number; spread?: number; doorPivot?: Group },
): Group {
  const root = new Group();
  const running = runningIds.has(itemId);
  root.visible = running;

  const spread = opts.spread ?? 0.16;
  const dropGeo = new CylinderGeometry(0.0045, 0.0035, 0.15, 6);
  const dropMat = new MeshStandardMaterial({
    color: '#cdefff',
    emissive: '#78ccf5',
    emissiveIntensity: 0.25,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  const droplets: Droplet[] = [];
  for (let i = 0; i < 20; i++) {
    const ring = i < 6 ? 0.35 : i < 14 ? 0.72 : 1.0;
    const angle = (i * 2.39996) % (Math.PI * 2);
    const bx = opts.centerX + Math.cos(angle) * spread * ring;
    const bz = opts.centerZ + Math.sin(angle) * spread * ring;
    const mesh = new Mesh(dropGeo, dropMat);
    mesh.position.set(bx, opts.topY - (i / 20) * (opts.topY - opts.bottomY), bz);
    root.add(mesh);
    droplets.push({ mesh, phase: (i * 0.17) % 1, speed: 1.55 + (i % 4) * 0.18, baseX: bx, baseZ: bz });
  }

  const ripples: Ripple[] = [];
  for (let i = 0; i < 2; i++) {
    const mat = new MeshStandardMaterial({
      color: '#e2f6ff',
      roughness: 0.15,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    const mesh = new Mesh(new RingGeometry(0.06, 0.095, 20), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(opts.centerX, opts.bottomY + 0.008, opts.centerZ);
    root.add(mesh);
    ripples.push({ mesh, mat, phase: i * 0.5 });
  }

  const steam: SteamPuff[] = [];
  const steamGeo = new SphereGeometry(0.075, 10, 8);
  for (let i = 0; i < 6; i++) {
    const mat = new MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.95,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    const mesh = new Mesh(steamGeo, mat);
    const bx = opts.centerX + ((i % 3) - 1) * 0.14;
    const bz = opts.centerZ + (i < 3 ? -0.08 : 0.08);
    mesh.position.set(bx, opts.bottomY + 0.6, bz);
    root.add(mesh);
    steam.push({ mesh, mat, phase: i / 6, baseX: bx, baseZ: bz, driftX: (i % 2 ? 1 : -1) * 0.06 });
  }

  fixtures.set(itemId, {
    kind: 'shower',
    root,
    running,
    topY: opts.topY,
    bottomY: opts.bottomY,
    droplets,
    ripples,
    steam,
    bubbles: [],
    doorPivot: opts.doorPivot,
    doorAngle: 0,
    doorFrame: null,
  });
  if (running) ensureLoop();
  return root;
}

export function createTubWaterRig(
  itemId: string,
  opts: { faucetX: number; faucetY: number; faucetZ: number; waterY: number; tubW: number; tubD: number },
): Group {
  const root = new Group();
  const running = runningIds.has(itemId);
  root.visible = running;

  // Running faucet water stream
  const streamH = Math.max(0.08, opts.faucetY - opts.waterY);
  const streamMat = new MeshStandardMaterial({
    color: '#c7ecff',
    emissive: '#78ccf5',
    emissiveIntensity: 0.22,
    roughness: 0.1,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const faucetStream = new Mesh(new CylinderGeometry(0.011, 0.016, streamH, 10), streamMat);
  faucetStream.position.set(opts.faucetX, opts.waterY + streamH / 2, opts.faucetZ);
  root.add(faucetStream);

  // Expanding splash ripple where faucet hits bathwater
  const ripples: Ripple[] = [];
  for (let i = 0; i < 2; i++) {
    const mat = new MeshStandardMaterial({
      color: '#eef9ff',
      roughness: 0.15,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const mesh = new Mesh(new RingGeometry(0.035, 0.06, 18), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(opts.faucetX, opts.waterY + 0.014, opts.faucetZ);
    root.add(mesh);
    ripples.push({ mesh, mat, phase: i * 0.5 });
  }

  // Cozy floating soap bubbles across the tub surface
  const bubbles: Bubble[] = [];
  const bubbleMat = new MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#dff4ff',
    emissiveIntensity: 0.18,
    roughness: 0.2,
    metalness: 0.12,
    transparent: true,
    opacity: 0.82,
  });
  for (let i = 0; i < 16; i++) {
    const r = 0.028 + (i % 4) * 0.011;
    const mesh = new Mesh(new SphereGeometry(r, 10, 8), bubbleMat);
    const bx = -opts.tubW * 0.38 + ((i * 0.29) % 1) * (opts.tubW * 0.76);
    const bz = -opts.tubD * 0.34 + (((i * 0.61) % 1) * opts.tubD * 0.68);
    const baseY = opts.waterY + r * 0.45;
    mesh.position.set(bx, baseY, bz);
    root.add(mesh);
    bubbles.push({ mesh, baseY, phase: i * 0.7, amp: 0.008 + (i % 3) * 0.004 });
  }

  // Rising warm bath steam puffs
  const steam: SteamPuff[] = [];
  const steamGeo = new SphereGeometry(0.085, 10, 8);
  for (let i = 0; i < 6; i++) {
    const mat = new MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.95,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    });
    const mesh = new Mesh(steamGeo, mat);
    const bx = -opts.tubW * 0.28 + (i / 5) * (opts.tubW * 0.56);
    const bz = (i % 2 ? 1 : -1) * 0.08;
    mesh.position.set(bx, opts.waterY + 0.25, bz);
    root.add(mesh);
    steam.push({ mesh, mat, phase: i / 6, baseX: bx, baseZ: bz, driftX: (i % 2 ? 1 : -1) * 0.05 });
  }

  fixtures.set(itemId, {
    kind: 'tub',
    root,
    running,
    topY: opts.waterY + 1.05,
    bottomY: opts.waterY,
    droplets: [],
    ripples,
    steam,
    bubbles,
    faucetStream,
    doorAngle: 0,
    doorFrame: null,
  });
  if (running) ensureLoop();
  return root;
}

export function createSinkWaterRig(
  itemId: string,
  opts: { faucetX: number; faucetY: number; faucetZ: number; basinY: number; basinW: number; basinD: number },
): Group {
  const root = new Group();
  const running = runningIds.has(itemId);
  const activeProp = sinkProps.get(itemId) ?? 'none';
  root.visible = running;

  // Running faucet water stream
  const streamH = Math.max(0.05, opts.faucetY - opts.basinY);
  const streamMat = new MeshStandardMaterial({
    color: '#c7ecff',
    emissive: '#78ccf5',
    emissiveIntensity: 0.24,
    roughness: 0.1,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const faucetStream = new Mesh(new CylinderGeometry(0.007, 0.011, streamH, 10), streamMat);
  faucetStream.position.set(opts.faucetX, opts.basinY + streamH / 2, opts.faucetZ);
  root.add(faucetStream);

  // Translucent pooling water sheet inside the basin
  const waterMat = new MeshStandardMaterial({
    color: '#9ad8f5',
    emissive: '#64bde8',
    emissiveIntensity: 0.14,
    roughness: 0.12,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const waterSheet = new Mesh(new CylinderGeometry(Math.min(opts.basinW, opts.basinD) * 0.44, Math.min(opts.basinW, opts.basinD) * 0.4, 0.008, 18), waterMat);
  waterSheet.position.set(0, opts.basinY + 0.004, 0.02);
  root.add(waterSheet);

  // Splash ripples where stream hits the basin
  const ripples: Ripple[] = [];
  for (let i = 0; i < 2; i++) {
    const mat = new MeshStandardMaterial({
      color: '#eef9ff',
      roughness: 0.15,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const mesh = new Mesh(new RingGeometry(0.02, 0.036, 16), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(opts.faucetX, opts.basinY + 0.01, opts.faucetZ);
    root.add(mesh);
    ripples.push({ mesh, mat, phase: i * 0.5 });
  }

  // Cozy floating soap suds in the sink
  const bubbles: Bubble[] = [];
  const bubbleMat = new MeshStandardMaterial({
    color: '#ffffff',
    emissive: '#e5f6ff',
    emissiveIntensity: 0.2,
    roughness: 0.18,
    transparent: true,
    opacity: 0.85,
  });
  for (let i = 0; i < 10; i++) {
    const r = 0.014 + (i % 3) * 0.006;
    const mesh = new Mesh(new SphereGeometry(r, 8, 8), bubbleMat);
    const bx = -opts.basinW * 0.32 + ((i * 0.31) % 1) * (opts.basinW * 0.64);
    const bz = -opts.basinD * 0.24 + (((i * 0.57) % 1) * opts.basinD * 0.52) + 0.02;
    const baseY = opts.basinY + r * 0.65;
    mesh.position.set(bx, baseY, bz);
    root.add(mesh);
    bubbles.push({ mesh, baseY, phase: i * 0.8, amp: 0.005 + (i % 2) * 0.003 });
  }

  // Soapy plate prop shown when washing plates
  const washPlate = new Group();
  const ceramicMat = new MeshStandardMaterial({ color: '#f7f4ee', roughness: 0.25 });
  const plateMesh = new Mesh(new CylinderGeometry(0.095, 0.075, 0.014, 18), ceramicMat);
  plateMesh.rotation.x = 0.42;
  washPlate.add(plateMesh);
  for (const [sx, sy, sz] of [[-0.03, 0.02, 0.01], [0.035, 0.015, -0.01], [0, 0.03, 0.02]] as const) {
    const sud = new Mesh(new SphereGeometry(0.016, 8, 8), bubbleMat);
    sud.position.set(sx, sy, sz);
    washPlate.add(sud);
  }
  washPlate.position.set(opts.faucetX, opts.basinY + 0.045, opts.faucetZ + 0.03);
  washPlate.visible = running && activeProp === 'plate';
  root.add(washPlate);

  // Soapy mug prop shown when washing a mug
  const washMug = new Group();
  const mugBody = new Mesh(new CylinderGeometry(0.042, 0.035, 0.088, 16), ceramicMat);
  const mugSud = new Mesh(new SphereGeometry(0.024, 8, 8), bubbleMat);
  mugSud.position.set(0, 0.048, 0);
  washMug.add(mugBody, mugSud);
  washMug.position.set(opts.faucetX, opts.basinY + 0.05, opts.faucetZ + 0.02);
  washMug.visible = running && activeProp === 'mug';
  root.add(washMug);

  fixtures.set(itemId, {
    kind: 'sink',
    root,
    running,
    topY: opts.faucetY,
    bottomY: opts.basinY,
    droplets: [],
    ripples,
    steam: [],
    bubbles,
    faucetStream,
    washPlate,
    washMug,
    washProp: running ? activeProp : 'none',
    doorAngle: 0,
    doorFrame: null,
  });
  if (running) ensureLoop();
  return root;
}
