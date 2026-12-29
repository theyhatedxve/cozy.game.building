import { Group, MathUtils, Mesh, MeshStandardMaterial } from 'three';
import { getHeldItemDef, type HeldItemId } from '../character/heldItem';

export type ApplianceKind =
  | 'microwave'
  | 'toaster'
  | 'coffee_maker'
  | 'blender'
  | 'stand_mixer'
  | 'kettle'
  | 'oven_stove'
  | 'washing_machine'
  | 'dryer'
  | 'bbq_grill';

export const OVEN_DISHES: readonly { id: HeldItemId; label: string; desc: string }[] = [
  { id: 'baked_pie', label: 'Apple Pie', desc: 'Warm flaky crust with cinnamon apples' },
  { id: 'roast_chicken', label: 'Roast Chicken', desc: 'Savory herb-roasted dinner plate' },
  { id: 'fresh_cake', label: 'Chocolate Cake', desc: 'Rich frosted bakery layer cake' },
  { id: 'warm_cookies', label: 'Warm Cookies', desc: 'Fresh-baked chocolate chip cookies' },
];

export const STOVE_RECIPES: readonly { id: HeldItemId; label: string; desc: string }[] = [
  { id: 'warm_soup', label: 'Warm Soup', desc: 'Simmered tomato & herb soup pot' },
  { id: 'ramen_bowl', label: 'Cozy Ramen', desc: 'Rich steaming noodle broth bowl' },
  { id: 'creamy_pasta', label: 'Creamy Pasta', desc: 'Silky garlic-herb stovetop pasta' },
  { id: 'omelette_plate', label: 'Herb Omelette', desc: 'Fluffy golden pan-cooked omelette' },
];

export const GRILL_RECIPES: readonly { id: HeldItemId; label: string; desc: string }[] = [
  { id: 'pork_bbq', label: 'Pork BBQ', desc: 'Sweet-savory glazed Filipino pork skewers' },
  { id: 'isaw_skewer', label: 'Grilled Isaw', desc: 'Smoky zigzag street-style isaw on a stick' },
  { id: 'bbq_hotdog', label: 'BBQ Hotdog', desc: 'Classic red Pinoy hotdog glazed on a skewer' },
  { id: 'chicken_inasal', label: 'Chicken Inasal', desc: 'Annatto-glazed grilled chicken with rice' },
  { id: 'inihaw_liempo', label: 'Inihaw na Liempo', desc: 'Char-grilled pork belly slices' },
  { id: 'betamax_skewer', label: 'Betamax', desc: 'Smoky grilled blood-cake cubes on a stick' },
  { id: 'grilled_burger', label: 'Grilled Burger', desc: 'Classic flame-grilled cheeseburger' },
];

export type RangeMode = 'oven' | 'stove';

export interface ApplianceParts {
  turntable?: Group;
  interiorGlow?: MeshStandardMaterial;
  ledMat?: MeshStandardMaterial;
  toastSlices?: Group;
  toastLever?: Mesh;
  toastMat?: MeshStandardMaterial;
  coilMats?: MeshStandardMaterial[];
  coffeeStream?: Mesh;
  coffeeLiquid?: Mesh;
  pourCupGroup?: Group;
  pourStream?: Mesh;
  pourCupLiquid?: Mesh;
  carafeGroup?: Group;
  steamPuffs?: { mesh: Mesh; mat: MeshStandardMaterial; baseX: number; baseY: number; baseZ: number; phase: number }[];
  blades?: Group;
  vortex?: Mesh;
  jiggleTarget?: Group;
  whiskPivot?: Group;
  drum?: Group;
  stovePotGroup?: Group;
}

type AppliancePhase = 'idle' | 'running' | 'ready' | 'pouring';

interface ActiveState {
  phase: AppliancePhase;
  startTime: number;
  durationMs: number;
  output?: HeldItemId;
  rangeMode?: RangeMode;
}

interface ApplianceEntry {
  itemId: string;
  kind: ApplianceKind;
  parts: ApplianceParts;
  phase: AppliancePhase;
  startTime: number;
  durationMs: number;
  output?: HeldItemId;
  rangeMode?: RangeMode;
  onComplete?: () => void;
}

const APPLIANCE_META: Record<ApplianceKind, {
  actionLabel: string;
  stopLabel: string;
  collectLabel: string;
  runningNotice: string;
  readyNotice: string;
  collectNotice: string;
  durationMs: number;
  pourDurationMs?: number;
  defaultOutput?: HeldItemId;
}> = {
  microwave: {
    actionLabel: 'Heat Soup',
    stopLabel: 'Stop Microwave',
    collectLabel: 'Take Warm Soup',
    runningNotice: 'Heating soup in microwave…',
    readyNotice: 'Ding! Warm soup is ready — click to take it.',
    collectNotice: 'Holding Warm Soup!',
    durationMs: 4000,
    defaultOutput: 'warm_soup',
  },
  toaster: {
    actionLabel: 'Toast Bread',
    stopLabel: 'Pop Toast',
    collectLabel: 'Take Toast',
    runningNotice: 'Toasting bread…',
    readyNotice: 'Pop! Golden toast is ready — click to take it.',
    collectNotice: 'Holding Toasted Bread!',
    durationMs: 3200,
    defaultOutput: 'toasted_bread',
  },
  coffee_maker: {
    actionLabel: 'Brew Coffee',
    stopLabel: 'Stop Brewing',
    collectLabel: 'Pour Coffee',
    runningNotice: 'Brewing fresh coffee…',
    readyNotice: 'Coffee is brewed! Click again to pour into a cup.',
    collectNotice: 'Poured a fresh cup of coffee!',
    durationMs: 4200,
    pourDurationMs: 1150,
    defaultOutput: 'brewed_coffee',
  },
  blender: {
    actionLabel: 'Blend Smoothie',
    stopLabel: 'Stop Blender',
    collectLabel: 'Pour Smoothie',
    runningNotice: 'Blending berry smoothie…',
    readyNotice: 'Smoothie is ready! Click to pour a glass.',
    collectNotice: 'Holding Berry Smoothie!',
    durationMs: 3400,
    pourDurationMs: 800,
    defaultOutput: 'berry_smoothie',
  },
  stand_mixer: {
    actionLabel: 'Mix Batter',
    stopLabel: 'Stop Mixer',
    collectLabel: 'Scoop Batter',
    runningNotice: 'Mixing cake batter…',
    readyNotice: 'Batter is fluffy! Click to scoop a bowl.',
    collectNotice: 'Holding Cake Batter!',
    durationMs: 3800,
    defaultOutput: 'cake_batter',
  },
  kettle: {
    actionLabel: 'Boil Kettle',
    stopLabel: 'Stop Kettle',
    collectLabel: 'Pour Hot Tea',
    runningNotice: 'Boiling water…',
    readyNotice: 'Water is boiled! Click to pour hot tea.',
    collectNotice: 'Poured a cup of Hot Tea!',
    durationMs: 3600,
    pourDurationMs: 800,
    defaultOutput: 'hot_tea',
  },
  oven_stove: {
    actionLabel: 'Use Stove & Oven',
    stopLabel: 'Stop Range',
    collectLabel: 'Take Dish',
    runningNotice: 'Cooking…',
    readyNotice: 'Ding! Dish is ready — click to take it.',
    collectNotice: 'Holding fresh dish!',
    durationMs: 4400,
  },
  washing_machine: {
    actionLabel: 'Wash Clothes',
    stopLabel: 'Stop Washer',
    collectLabel: 'Take Wet Laundry',
    runningNotice: 'Washing laundry…',
    readyNotice: 'Wash cycle finished — click to take Wet Laundry!',
    collectNotice: 'Holding Wet Laundry!',
    durationMs: 10000,
    defaultOutput: 'wet_clothes',
  },
  dryer: {
    actionLabel: 'Dry Wet Laundry',
    stopLabel: 'Stop Dryer',
    collectLabel: 'Take Dry Clothes',
    runningNotice: 'Tumble drying clothes…',
    readyNotice: 'Ding! Clothes are warm & dry — click to take them!',
    collectNotice: 'Holding Fresh Dry Clothes!',
    durationMs: 10000,
    defaultOutput: 'dry_clothes',
  },
  bbq_grill: {
    actionLabel: 'Grill Ihaw-Ihaw',
    stopLabel: 'Stop Grill',
    collectLabel: 'Take BBQ',
    runningNotice: 'Grilling over hot charcoal…',
    readyNotice: 'Ding! Fresh off the grill — click to take it.',
    collectNotice: 'Fresh off the grill!',
    durationMs: 4000,
  },
};

export const APPLIANCE_TYPES = new Set<string>(Object.keys(APPLIANCE_META));

export function isApplianceType(type: string): type is ApplianceKind {
  return APPLIANCE_TYPES.has(type);
}

const appliances = new Map<string, ApplianceEntry>();
const activeStates = new Map<string, ActiveState>();
let animFrame: number | null = null;
let redrawCallback: (() => void) | null = null;

export function getAppliancePhase(itemId: string): AppliancePhase {
  return activeStates.get(itemId)?.phase ?? 'idle';
}

export function applianceActionLabel(itemId: string, kind: ApplianceKind): string {
  const meta = APPLIANCE_META[kind];
  const st = activeStates.get(itemId);
  if (!st || st.phase === 'idle') return meta.actionLabel;
  if (st.phase === 'running') return meta.stopLabel;
  if (st.phase === 'pouring') return 'Pouring…';
  if ((kind === 'oven_stove' || kind === 'bbq_grill') && st.output) {
    const def = getHeldItemDef(st.output);
    const verb = kind === 'bbq_grill' ? 'Take' : st.rangeMode === 'stove' ? 'Serve' : 'Take Out';
    return def ? `${verb} ${def.label}` : meta.collectLabel;
  }
  return meta.collectLabel;
}

function resetApplianceVisuals(entry: ApplianceEntry, keepReadyLook = false) {
  const { parts, kind } = entry;
  if (parts.interiorGlow) parts.interiorGlow.emissiveIntensity = 0.04;
  if (parts.ledMat) {
    parts.ledMat.color.set(keepReadyLook ? '#ffd26a' : (kind === 'microwave' ? '#2c4236' : '#555d68'));
    parts.ledMat.emissiveIntensity = keepReadyLook ? 0.9 : 0.08;
  }
  if (parts.coilMats) {
    for (const cm of parts.coilMats) cm.emissiveIntensity = 0.02;
  }
  if (parts.toastSlices) parts.toastSlices.position.y = 0;
  if (parts.toastLever) parts.toastLever.position.y = 0.125;
  if (parts.toastMat) {
    parts.toastMat.color.set(keepReadyLook ? '#b87336' : '#dfb075');
  }
  if (parts.coffeeStream) parts.coffeeStream.visible = false;
  if (parts.coffeeLiquid) {
    const fill = keepReadyLook ? 1 : 0.25;
    parts.coffeeLiquid.scale.y = fill;
    parts.coffeeLiquid.position.y = 0.052 + fill * 0.04;
  }
  if (parts.pourCupGroup) parts.pourCupGroup.visible = false;
  if (parts.pourStream) parts.pourStream.visible = false;
  if (parts.carafeGroup) {
    parts.carafeGroup.position.set(0, 0, 0);
    parts.carafeGroup.rotation.set(0, 0, 0);
  }
  if (parts.steamPuffs) {
    const showReadySteam = keepReadyLook && (kind !== 'oven_stove' || entry.rangeMode === 'stove');
    for (const p of parts.steamPuffs) p.mesh.visible = showReadySteam;
  }
  if (parts.stovePotGroup) {
    parts.stovePotGroup.visible = keepReadyLook && entry.rangeMode === 'stove';
  }
  if (parts.jiggleTarget) {
    parts.jiggleTarget.position.x = 0;
    parts.jiggleTarget.rotation.z = 0;
  }
}

function ensureLoop() {
  if (animFrame !== null) return;
  const tick = (now: number) => {
    let anyAnimating = false;
    const tSec = now * 0.001;

    for (const entry of appliances.values()) {
      if (entry.phase !== 'running' && entry.phase !== 'pouring') continue;
      const elapsed = now - entry.startTime;
      const progress = entry.durationMs > 0 ? MathUtils.clamp(elapsed / entry.durationMs, 0, 1) : 0;

      if (entry.phase === 'pouring') {
        if (progress >= 1) {
          entry.phase = 'idle';
          entry.output = undefined;
          activeStates.delete(entry.itemId);
          resetApplianceVisuals(entry, false);
          const cb = entry.onComplete;
          entry.onComplete = undefined;
          cb?.();
          continue;
        }
        anyAnimating = true;
        const { parts } = entry;
        if (parts.pourCupGroup) parts.pourCupGroup.visible = true;
        if (parts.carafeGroup) {
          // Lift and tilt carafe smoothly toward the waiting mug
          const lift = MathUtils.smoothstep(progress, 0, 0.2) * (1 - MathUtils.smoothstep(progress, 0.82, 1));
          parts.carafeGroup.position.set(0, lift * 0.09, lift * 0.075);
          parts.carafeGroup.rotation.x = lift * 0.58;
        }
        if (parts.pourStream) {
          const pouring = progress > 0.18 && progress < 0.84;
          parts.pourStream.visible = pouring;
          const wob = 0.88 + Math.sin(tSec * 24) * 0.14;
          parts.pourStream.scale.set(wob, 1, wob);
        }
        if (parts.pourCupLiquid) {
          const fill = MathUtils.clamp((progress - 0.18) / 0.66, 0.05, 1);
          parts.pourCupLiquid.scale.y = fill;
          parts.pourCupLiquid.position.y = 0.015 + fill * 0.032;
        }
        if (parts.coffeeLiquid) {
          const rem = MathUtils.lerp(1, 0.45, progress);
          parts.coffeeLiquid.scale.y = rem;
          parts.coffeeLiquid.position.y = 0.052 + rem * 0.04;
        }
        continue;
      }

      // Running cycle
      if (entry.durationMs > 0 && progress >= 1) {
        const meta = APPLIANCE_META[entry.kind];
        const out = entry.output ?? meta.defaultOutput;
        if (out) {
          entry.phase = 'ready';
          entry.output = out;
          activeStates.set(entry.itemId, { phase: 'ready', startTime: now, durationMs: 0, output: out, rangeMode: entry.rangeMode });
          resetApplianceVisuals(entry, true);
        } else {
          entry.phase = 'idle';
          activeStates.delete(entry.itemId);
          resetApplianceVisuals(entry, false);
        }
        const cb = entry.onComplete;
        entry.onComplete = undefined;
        cb?.();
        continue;
      }

      anyAnimating = true;
      const { parts, kind } = entry;
      const isRangeOven = kind === 'oven_stove' && entry.rangeMode !== 'stove';
      const isRangeStove = kind === 'oven_stove' && entry.rangeMode === 'stove';

      if (parts.interiorGlow && !isRangeStove) {
        parts.interiorGlow.emissiveIntensity = 0.72 + Math.sin(tSec * 6) * 0.06;
      }
      if (parts.ledMat) {
        parts.ledMat.color.set('#68f09c');
        parts.ledMat.emissiveIntensity = 1.1;
      }
      // On oven_stove, burners ONLY heat when cooking on the stovetop — never when baking in the oven!
      if (parts.coilMats && !isRangeOven) {
        const pulse = 0.85 + Math.sin(tSec * 5) * 0.18;
        if (isRangeStove) {
          // Light up only the active front-right cooking burner under the pot
          parts.coilMats.forEach((cm, idx) => {
            cm.emissiveIntensity = idx === 3 ? pulse : 0.02;
          });
        } else {
          for (const cm of parts.coilMats) cm.emissiveIntensity = pulse;
        }
      }
      if (parts.stovePotGroup) {
        parts.stovePotGroup.visible = isRangeStove;
      }

      if (kind === 'microwave' && parts.turntable) {
        parts.turntable.rotation.y = tSec * 1.4;
      }

      if (kind === 'toaster') {
        const down = progress < 0.12 ? MathUtils.smoothstep(progress, 0, 0.12) : 1;
        if (parts.toastSlices) parts.toastSlices.position.y = -0.052 * down;
        if (parts.toastLever) parts.toastLever.position.y = 0.125 - 0.055 * down;
        if (parts.toastMat) {
          parts.toastMat.color.setRGB(
            MathUtils.lerp(0.87, 0.72, progress),
            MathUtils.lerp(0.69, 0.45, progress),
            MathUtils.lerp(0.46, 0.21, progress),
          );
        }
      }

      if (kind === 'coffee_maker') {
        if (parts.coffeeStream) {
          parts.coffeeStream.visible = true;
          const wobble = 0.88 + Math.sin(tSec * 20) * 0.14;
          parts.coffeeStream.scale.set(wobble, 1, wobble);
        }
        if (parts.coffeeLiquid) {
          const fill = Math.max(0.18, progress);
          parts.coffeeLiquid.scale.y = fill;
          parts.coffeeLiquid.position.y = 0.052 + fill * 0.04;
        }
      }

      if (kind === 'blender') {
        if (parts.blades) parts.blades.rotation.y = tSec * 24;
        if (parts.vortex) {
          parts.vortex.rotation.y = tSec * 14;
          parts.vortex.scale.y = 0.94 + Math.sin(tSec * 28) * 0.08;
        }
        if (parts.jiggleTarget) {
          parts.jiggleTarget.position.x = Math.sin(tSec * 45) * 0.003;
          parts.jiggleTarget.rotation.z = Math.cos(tSec * 42) * 0.012;
        }
      }

      if (kind === 'stand_mixer' && parts.whiskPivot) {
        parts.whiskPivot.rotation.y = tSec * 12;
        if (parts.jiggleTarget) {
          parts.jiggleTarget.rotation.z = Math.sin(tSec * 22) * 0.008;
        }
      }

      if (kind === 'kettle' && parts.jiggleTarget) {
        const simmer = progress > 0.35 ? (progress - 0.35) / 0.65 : 0;
        parts.jiggleTarget.rotation.z = Math.sin(tSec * 36) * 0.015 * simmer;
      }

      if ((kind === 'washing_machine' || kind === 'dryer') && parts.drum) {
        parts.drum.rotation.z = kind === 'dryer' ? tSec * 6.2 : -tSec * 7.5;
        if (parts.jiggleTarget) {
          parts.jiggleTarget.position.x = Math.sin(tSec * (kind === 'dryer' ? 20 : 26)) * (kind === 'dryer' ? 0.0018 : 0.0025);
        }
      }

      if (parts.steamPuffs && !isRangeOven) {
        for (const p of parts.steamPuffs) {
          p.mesh.visible = true;
          const ph = (tSec * 0.55 + p.phase) % 1;
          p.mesh.position.y = p.baseY + ph * 0.24;
          p.mesh.position.x = p.baseX + Math.sin(tSec * 2 + p.phase * 6) * 0.022;
          p.mesh.scale.setScalar(0.55 + ph * 1.15);
          p.mat.opacity = Math.sin(ph * Math.PI) * 0.32;
        }
      }
    }

    redrawCallback?.();
    if (anyAnimating) {
      animFrame = requestAnimationFrame(tick);
    } else {
      animFrame = null;
    }
  };
  animFrame = requestAnimationFrame(tick);
}

export function registerAppliance(itemId: string, kind: ApplianceKind, parts: ApplianceParts) {
  const existing = activeStates.get(itemId);
  const entry: ApplianceEntry = {
    itemId,
    kind,
    parts,
    phase: existing?.phase ?? 'idle',
    startTime: existing?.startTime ?? 0,
    durationMs: existing?.durationMs ?? APPLIANCE_META[kind].durationMs,
    output: existing?.output,
    rangeMode: existing?.rangeMode,
  };
  if (entry.phase === 'idle') resetApplianceVisuals(entry, false);
  else if (entry.phase === 'ready') resetApplianceVisuals(entry, true);
  appliances.set(itemId, entry);
  if (entry.phase === 'running' || entry.phase === 'pouring') ensureLoop();
}

export function startApplianceCycle(
  itemId: string,
  kind: ApplianceKind,
  onFrame: () => void,
  onReady?: (notice: string) => void,
  customOutput?: HeldItemId,
  rangeMode?: RangeMode,
  customDurationMs?: number,
): { notice: string } {
  redrawCallback = onFrame;
  const meta = APPLIANCE_META[kind];
  const entry = appliances.get(itemId);
  const startTime = performance.now();
  const durationMs = customDurationMs ?? meta.durationMs;
  const out = customOutput ?? meta.defaultOutput;
  const dishDef = out ? getHeldItemDef(out) : null;
  const isStove = kind === 'oven_stove' && rangeMode === 'stove';
  const runningNotice = kind === 'oven_stove' && dishDef
    ? (isStove ? `Cooking ${dishDef.label} on the stove…` : `Baking ${dishDef.label} in the oven…`)
    : kind === 'bbq_grill' && dishDef
      ? `Grilling ${dishDef.label} over hot charcoal…`
      : kind === 'washing_machine'
        ? `Washing clothes (${Math.round(durationMs / 1000)}s cycle)…`
        : meta.runningNotice;
  const readyNotice = kind === 'oven_stove' && dishDef
    ? (isStove ? `Ding! ${dishDef.label} is cooked — click to serve.` : `Ding! ${dishDef.label} is baked — click to take it out.`)
    : kind === 'bbq_grill' && dishDef
      ? `Ding! ${dishDef.label} is grilled — click to take it.`
      : meta.readyNotice;

  activeStates.set(itemId, { phase: 'running', startTime, durationMs, output: out, rangeMode });
  if (entry) {
    entry.phase = 'running';
    entry.startTime = startTime;
    entry.durationMs = durationMs;
    entry.output = out;
    entry.rangeMode = rangeMode;
    entry.onComplete = () => onReady?.(readyNotice);
  }
  ensureLoop();
  return { notice: runningNotice };
}

export function interactAppliance(
  itemId: string,
  kind: ApplianceKind,
  onFrame: () => void,
  callbacks: {
    onReady?: (notice: string) => void;
    onCollected?: (itemId: HeldItemId, notice: string) => void;
  },
): { action: 'started' | 'stopped' | 'pouring' | 'collected' | 'needs_oven_dish' | 'needs_grill_dish' | 'needs_washer_timer' | 'needs_dryer_clothes'; notice: string } {
  redrawCallback = onFrame;
  const meta = APPLIANCE_META[kind];
  const entry = appliances.get(itemId);
  const st = activeStates.get(itemId);

  if (st?.phase === 'pouring') {
    return { action: 'pouring', notice: 'Pouring…' };
  }

  if (st?.phase === 'running') {
    activeStates.delete(itemId);
    if (entry) {
      entry.phase = 'idle';
      entry.output = undefined;
      entry.onComplete = undefined;
      resetApplianceVisuals(entry, false);
    }
    onFrame();
    return { action: 'stopped', notice: `${meta.stopLabel}.` };
  }

  if (st?.phase === 'ready' && st.output) {
    const out = st.output;
    const dishDef = getHeldItemDef(out);
    const collectNotice = dishDef ? `Holding ${dishDef.label}!` : meta.collectNotice;
    if (meta.pourDurationMs && entry) {
      const startTime = performance.now();
      entry.phase = 'pouring';
      entry.startTime = startTime;
      entry.durationMs = meta.pourDurationMs;
      activeStates.set(itemId, { phase: 'pouring', startTime, durationMs: meta.pourDurationMs, output: out });
      entry.onComplete = () => callbacks.onCollected?.(out, collectNotice);
      ensureLoop();
      return { action: 'pouring', notice: `Pouring ${dishDef?.label ?? 'drink'}…` };
    }
    activeStates.delete(itemId);
    if (entry) {
      entry.phase = 'idle';
      entry.output = undefined;
      resetApplianceVisuals(entry, false);
    }
    onFrame();
    callbacks.onCollected?.(out, collectNotice);
    return { action: 'collected', notice: collectNotice };
  }

  if (kind === 'oven_stove') {
    return { action: 'needs_oven_dish', notice: 'Choose what to cook or bake.' };
  }
  if (kind === 'bbq_grill') {
    return { action: 'needs_grill_dish', notice: 'Choose what to grill.' };
  }
  if (kind === 'washing_machine') {
    return { action: 'needs_washer_timer', notice: 'Choose wash duration.' };
  }
  if (kind === 'dryer') {
    return { action: 'needs_dryer_clothes', notice: 'Put wet laundry in the dryer.' };
  }

  const res = startApplianceCycle(itemId, kind, onFrame, callbacks.onReady);
  return { action: 'started', notice: res.notice };
}

export function clearAppliances() {
  if (animFrame !== null) {
    cancelAnimationFrame(animFrame);
    animFrame = null;
  }
  appliances.clear();
}

export function stopAllAppliances() {
  activeStates.clear();
  for (const entry of appliances.values()) {
    entry.phase = 'idle';
    entry.output = undefined;
    entry.onComplete = undefined;
    resetApplianceVisuals(entry, false);
  }
  if (animFrame !== null) {
    cancelAnimationFrame(animFrame);
    animFrame = null;
  }
}
