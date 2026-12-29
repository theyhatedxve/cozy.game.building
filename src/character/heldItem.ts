import {
  CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type HeldItemId =
  | 'brewed_coffee'
  | 'toasted_bread'
  | 'berry_smoothie'
  | 'cake_batter'
  | 'hot_tea'
  | 'warm_soup'
  | 'creamy_pasta'
  | 'omelette_plate'
  | 'ramen_bowl'
  | 'baked_pie'
  | 'roast_chicken'
  | 'fresh_cake'
  | 'warm_cookies'
  | 'grilled_burger'
  | 'pork_bbq'
  | 'isaw_skewer'
  | 'bbq_hotdog'
  | 'chicken_inasal'
  | 'inihaw_liempo'
  | 'betamax_skewer'
  | 'dirty_plate'
  | 'dirty_mug'
  | 'wet_clothes'
  | 'dry_clothes';

export type GripStyle = 'cup' | 'bowl' | 'plate' | 'handheld';

export interface HeldItemDef {
  id: HeldItemId;
  label: string;
  verb: 'drink' | 'eat' | 'wash';
  grip: GripStyle;
  actionLabel: string;
  color: string;
  iconSvg: string;
  buildMesh(): Group;
}

// Per-grip placement relative to wristPivot so each item sits cleanly on/in front of the character's real hand with zero clipping
const GRIP_OFFSETS: Record<GripStyle, [number, number, number]> = {
  cup: [0.016, 0.046, 0.076],
  bowl: [0.018, 0.062, 0.082],
  plate: [0.022, 0.056, 0.095],
  handheld: [0.016, 0.048, 0.074],
};

const S = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';

function std(hex: string, roughness = 0.65, metalness = 0) {
  return new MeshStandardMaterial({ color: hex, roughness, metalness });
}

function addBox(g: Group, hex: string, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.008, roughness = 0.7) {
  const m = new Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 3, h / 3, d / 3)), std(hex, roughness));
  m.position.set(x, y, z);
  m.castShadow = true;
  g.add(m);
  return m;
}

function addCyl(g: Group, hex: string, rt: number, rb: number, h: number, x: number, y: number, z: number, seg = 14, roughness = 0.6) {
  const m = new Mesh(new CylinderGeometry(rt, rb, h, seg), std(hex, roughness));
  m.position.set(x, y, z);
  m.castShadow = true;
  g.add(m);
  return m;
}

function buildCupProp(cupColor: string, liquidColor: string, hasStraw = false): Group {
  const g = new Group();
  // Tapered ceramic mug body + distinct rim collar + clearly visible glossy liquid top
  addCyl(g, cupColor, 0.045, 0.036, 0.092, 0, 0.01, 0, 18, 0.32);
  addCyl(g, '#ffffff', 0.0465, 0.045, 0.008, 0, 0.056, 0, 18, 0.25);
  // Liquid sits cleanly ABOVE the inner top face so dark coffee / tea is unmistakably visible
  addCyl(g, liquidColor, 0.039, 0.039, 0.008, 0, 0.058, 0, 16, 0.14);
  // Subtle latte crema / highlight ring on top of coffee
  addCyl(g, '#6e4328', 0.022, 0.022, 0.003, 0.004, 0.062, -0.003, 12, 0.25);
  // Cup handle oriented toward the character's curled fingers (-Z / back-right)
  addBox(g, cupColor, 0.014, 0.05, 0.015, 0, 0.012, -0.05, 0.005, 0.32);
  addBox(g, cupColor, 0.013, 0.011, 0.022, 0, 0.033, -0.039, 0.004, 0.32);
  addBox(g, cupColor, 0.013, 0.011, 0.022, 0, -0.009, -0.039, 0.004, 0.32);
  if (hasStraw) {
    const straw = addCyl(g, '#f7eedc', 0.0045, 0.0045, 0.11, 0.012, 0.082, 0, 8, 0.4);
    straw.rotation.z = -0.22;
  }
  return g;
}

function buildToastProp(): Group {
  const g = new Group();
  addBox(g, '#9e5d28', 0.095, 0.095, 0.022, 0, 0.02, 0, 0.008, 0.9);
  addBox(g, '#c98642', 0.078, 0.078, 0.025, 0, 0.02, 0, 0.006, 0.88);
  // Melting butter pat
  addBox(g, '#f6d876', 0.032, 0.028, 0.008, 0.005, 0.024, 0.014, 0.003, 0.4);
  return g;
}

function buildSmoothieProp(): Group {
  const g = new Group();
  const glass = new Mesh(
    new CylinderGeometry(0.042, 0.032, 0.13, 16),
    new MeshStandardMaterial({ color: '#e8f5fa', roughness: 0.1, transparent: true, opacity: 0.38 }),
  );
  glass.position.set(0, 0.02, 0);
  g.add(glass);
  addCyl(g, '#d96c8e', 0.038, 0.029, 0.105, 0, 0.014, 0, 16, 0.32);
  addCyl(g, '#fff8ef', 0.04, 0.04, 0.018, 0, 0.074, 0, 14, 0.75);
  const straw = addCyl(g, '#76a78a', 0.0045, 0.0045, 0.12, 0.01, 0.095, 0, 8, 0.4);
  straw.rotation.z = -0.2;
  return g;
}

function buildBowlProp(bowlColor: string, fillColor: string): Group {
  const g = new Group();
  addCyl(g, bowlColor, 0.068, 0.044, 0.058, 0, 0.01, 0, 18, 0.32);
  addCyl(g, fillColor, 0.06, 0.06, 0.01, 0, 0.04, 0, 16, 0.22);
  return g;
}

function buildPlateDishProp(mainColor: string, accentColor: string, tall = false): Group {
  const g = new Group();
  addCyl(g, '#f7f4ee', 0.088, 0.072, 0.012, 0, 0, 0, 18, 0.3);
  addCyl(g, mainColor, tall ? 0.058 : 0.064, 0.064, tall ? 0.056 : 0.034, 0, tall ? 0.032 : 0.022, 0, 16, 0.72);
  addCyl(g, accentColor, tall ? 0.059 : 0.055, tall ? 0.059 : 0.055, 0.01, 0, tall ? 0.062 : 0.04, 0, 14, 0.5);
  return g;
}

function buildCookiesProp(): Group {
  const g = new Group();
  addCyl(g, '#f7f4ee', 0.084, 0.068, 0.012, 0, 0, 0, 18, 0.3);
  for (const [cx, cz] of [[-0.028, -0.015], [0.028, -0.012], [0, 0.028]] as const) {
    addCyl(g, '#c88c4b', 0.026, 0.026, 0.012, cx, 0.012, cz, 12, 0.85);
    const chip = new Mesh(new SphereGeometry(0.005, 6, 6), std('#3e271a', 0.5));
    chip.position.set(cx + 0.006, 0.019, cz);
    g.add(chip);
  }
  return g;
}

function buildBurgerProp(): Group {
  const g = new Group();
  addCyl(g, '#dfa154', 0.056, 0.052, 0.018, 0, 0.005, 0, 16, 0.8);
  addCyl(g, '#5e321e', 0.058, 0.058, 0.018, 0, 0.022, 0, 16, 0.85);
  addCyl(g, '#6ea858', 0.06, 0.06, 0.008, 0, 0.034, 0, 14, 0.85);
  addCyl(g, '#f2c14e', 0.058, 0.058, 0.006, 0, 0.04, 0, 14, 0.6);
  const topBun = new Mesh(new SphereGeometry(0.056, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), std('#dfa154', 0.78));
  topBun.scale.set(1, 0.65, 1);
  topBun.position.set(0, 0.042, 0);
  g.add(topBun);
  return g;
}

function buildSkewerProp(kind: 'pork' | 'isaw' | 'hotdog' | 'betamax'): Group {
  const g = new Group();
  // Bamboo skewer stick
  addCyl(g, '#e3c794', 0.0032, 0.0032, 0.21, 0, 0.06, 0, 8, 0.8);
  if (kind === 'pork') {
    for (let i = 0; i < 4; i++) {
      const m = addBox(g, i % 2 === 0 ? '#8c3d1e' : '#a84a22', 0.032, 0.026, 0.028, 0, 0.045 + i * 0.032, 0, 0.008, 0.45);
      m.rotation.y = i * 0.55;
    }
  } else if (kind === 'isaw') {
    // Iconic zigzag folded grilled isaw along the bamboo stick
    for (let i = 0; i < 6; i++) {
      const seg = addCyl(g, i % 2 === 0 ? '#a85a2e' : '#8a4320', 0.011, 0.011, 0.036, (i % 2 === 0 ? 1 : -1) * 0.007, 0.038 + i * 0.022, 0, 10, 0.5);
      seg.rotation.z = (i % 2 === 0 ? 1 : -1) * 1.15;
    }
  } else if (kind === 'hotdog') {
    // Classic red Filipino BBQ hotdog on a stick with char score lines
    addCyl(g, '#c9382b', 0.018, 0.018, 0.12, 0, 0.095, 0, 14, 0.42);
    for (const ey of [0.035, 0.155]) {
      const cap = new Mesh(new SphereGeometry(0.018, 10, 8), std('#c9382b', 0.42));
      cap.position.set(0, ey, 0);
      g.add(cap);
    }
    for (const sy of [0.065, 0.095, 0.125]) {
      addCyl(g, '#4a1b14', 0.019, 0.019, 0.005, 0, sy, 0, 12, 0.8);
    }
  } else {
    // Betamax: 3 smoky dark rectangular grilled cubes on a bamboo stick
    for (let i = 0; i < 3; i++) {
      addBox(g, '#3d2420', 0.03, 0.032, 0.022, 0, 0.052 + i * 0.042, 0, 0.004, 0.78);
    }
  }
  return g;
}

function buildInasalProp(): Group {
  const g = new Group();
  addCyl(g, '#f7f4ee', 0.09, 0.072, 0.012, 0, 0, 0, 18, 0.3);
  // Annatto-glazed grilled chicken quarter + garlic rice scoop + calamansi
  const leg = addBox(g, '#c96528', 0.075, 0.036, 0.048, -0.015, 0.024, 0, 0.014, 0.45);
  leg.rotation.y = 0.25;
  addCyl(g, '#fffcf6', 0.034, 0.038, 0.032, 0.04, 0.022, 0.01, 14, 0.85);
  const calamansi = new Mesh(new SphereGeometry(0.012, 8, 8), std('#6ea858', 0.55));
  calamansi.position.set(0.032, 0.016, -0.042);
  g.add(calamansi);
  return g;
}

function buildLiempoProp(): Group {
  const g = new Group();
  addCyl(g, '#f7f4ee', 0.09, 0.072, 0.012, 0, 0, 0, 18, 0.3);
  for (let i = -1; i <= 1; i++) {
    addBox(g, '#7a381d', 0.088, 0.018, 0.024, 0, 0.018, i * 0.028, 0.005, 0.5);
    addBox(g, '#d9a473', 0.084, 0.006, 0.012, 0, 0.028, i * 0.028, 0.002, 0.45);
  }
  return g;
}

export const HELD_ITEMS: Record<HeldItemId, HeldItemDef> = {
  brewed_coffee: {
    id: 'brewed_coffee',
    label: 'Brewed Coffee',
    verb: 'drink',
    grip: 'cup',
    actionLabel: 'Drink Coffee',
    color: '#e59a59',
    iconSvg: `<svg ${S}><path d="M5 9h10v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9z" fill="#f7eedc"/><path d="M15 11h2.5a2 2 0 0 1 0 4H15"/><path d="M8 5c0-1 1-1.5 1-2.5M12 5c0-1 1-1.5 1-2.5"/></svg>`,
    buildMesh: () => buildCupProp('#f7eedc', '#3d2215'),
  },
  toasted_bread: {
    id: 'toasted_bread',
    label: 'Toasted Bread',
    verb: 'eat',
    grip: 'handheld',
    actionLabel: 'Eat Toast',
    color: '#c98642',
    iconSvg: `<svg ${S}><path d="M6 10a4 4 0 0 1 2-7h8a4 4 0 0 1 2 7v9a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-9z" fill="#dfa154"/><rect x="9.5" y="10" width="5" height="4" rx="1" fill="#f6d876"/></svg>`,
    buildMesh: buildToastProp,
  },
  berry_smoothie: {
    id: 'berry_smoothie',
    label: 'Berry Smoothie',
    verb: 'drink',
    grip: 'cup',
    actionLabel: 'Drink Smoothie',
    color: '#d96c8e',
    iconSvg: `<svg ${S}><path d="M7 9h10l-1.5 11h-7L7 9z" fill="#e894b0"/><path d="M13 9l2-5h3"/></svg>`,
    buildMesh: buildSmoothieProp,
  },
  cake_batter: {
    id: 'cake_batter',
    label: 'Cake Batter',
    verb: 'eat',
    grip: 'bowl',
    actionLabel: 'Taste Batter',
    color: '#f7e8c6',
    iconSvg: `<svg ${S}><path d="M4 12h16a8 8 0 0 1-16 0z" fill="#cfd6de"/><path d="M6 12c2-3 10-3 12 0" fill="#f7e8c6"/></svg>`,
    buildMesh: () => buildBowlProp('#cfd6de', '#f7e8c6'),
  },
  hot_tea: {
    id: 'hot_tea',
    label: 'Hot Tea',
    verb: 'drink',
    grip: 'cup',
    actionLabel: 'Drink Tea',
    color: '#76a78a',
    iconSvg: `<svg ${S}><path d="M5 10h10v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-6z" fill="#d8e6e2"/><path d="M15 12h2.5a2 2 0 0 1 0 4H15"/><path d="M9 6c0-1 .8-1.5.8-2.5"/></svg>`,
    buildMesh: () => buildCupProp('#d8e6e2', '#b87234'),
  },
  warm_soup: {
    id: 'warm_soup',
    label: 'Warm Soup',
    verb: 'eat',
    grip: 'bowl',
    actionLabel: 'Eat Soup',
    color: '#e59a59',
    iconSvg: `<svg ${S}><path d="M4 12h16a8 8 0 0 1-16 0z" fill="#e59a59"/><path d="M9 7c0-1 1-1.5 1-2.5M14 7c0-1 1-1.5 1-2.5"/></svg>`,
    buildMesh: () => buildBowlProp('#e59a59', '#d96b38'),
  },
  creamy_pasta: {
    id: 'creamy_pasta',
    label: 'Creamy Pasta',
    verb: 'eat',
    grip: 'bowl',
    actionLabel: 'Eat Pasta',
    color: '#f2d388',
    iconSvg: `<svg ${S}><path d="M4 13h16a8 8 0 0 1-16 0z" fill="#f7f4ee"/><path d="M6 13c2-3 4-3 6 0s4-3 6 0" stroke="#e5b34b" stroke-width="2.2"/></svg>`,
    buildMesh: () => buildBowlProp('#f7f4ee', '#f2d388'),
  },
  omelette_plate: {
    id: 'omelette_plate',
    label: 'Herb Omelette',
    verb: 'eat',
    grip: 'plate',
    actionLabel: 'Eat Omelette',
    color: '#f2c14e',
    iconSvg: `<svg ${S}><ellipse cx="12" cy="14" rx="7.5" ry="4" fill="#f2c14e"/><path d="M4 18h16"/><circle cx="10" cy="13.5" r="0.9" fill="#568859"/><circle cx="14" cy="14" r="0.9" fill="#568859"/></svg>`,
    buildMesh: () => buildPlateDishProp('#f2c14e', '#76a78a'),
  },
  ramen_bowl: {
    id: 'ramen_bowl',
    label: 'Cozy Ramen',
    verb: 'eat',
    grip: 'bowl',
    actionLabel: 'Eat Ramen',
    color: '#ce6542',
    iconSvg: `<svg ${S}><path d="M4 12h16a8 8 0 0 1-16 0z" fill="#2e333c"/><path d="M6 12h12" stroke="#f2c14e" stroke-width="2"/><path d="M13 4l4 8M16 4l2 8"/></svg>`,
    buildMesh: () => buildBowlProp('#2e333c', '#dfa154'),
  },
  baked_pie: {
    id: 'baked_pie',
    label: 'Apple Pie',
    verb: 'eat',
    grip: 'plate',
    actionLabel: 'Eat Pie',
    color: '#d99652',
    iconSvg: `<svg ${S}><path d="M4 14h16l-2 5H6l-2-5z" fill="#d99652"/><path d="M5 14c2-4 12-4 14 0" fill="#c47838"/></svg>`,
    buildMesh: () => buildPlateDishProp('#d99652', '#c47838'),
  },
  roast_chicken: {
    id: 'roast_chicken',
    label: 'Roast Chicken',
    verb: 'eat',
    grip: 'plate',
    actionLabel: 'Eat Roast',
    color: '#b56330',
    iconSvg: `<svg ${S}><ellipse cx="12" cy="14" rx="7" ry="4.5" fill="#c4713a"/><path d="M4 18h16"/></svg>`,
    buildMesh: () => buildPlateDishProp('#b56330', '#76a78a'),
  },
  fresh_cake: {
    id: 'fresh_cake',
    label: 'Chocolate Cake',
    verb: 'eat',
    grip: 'plate',
    actionLabel: 'Eat Cake',
    color: '#6e4730',
    iconSvg: `<svg ${S}><rect x="5" y="10" width="14" height="8" rx="1.5" fill="#6e4730"/><path d="M5 12h14" stroke="#f7eedc"/><circle cx="12" cy="7.5" r="1.5" fill="#e05852"/></svg>`,
    buildMesh: () => buildPlateDishProp('#5e3724', '#f7eedc', true),
  },
  warm_cookies: {
    id: 'warm_cookies',
    label: 'Warm Cookies',
    verb: 'eat',
    grip: 'plate',
    actionLabel: 'Eat Cookies',
    color: '#c88c4b',
    iconSvg: `<svg ${S}><circle cx="12" cy="12" r="7" fill="#c88c4b"/><circle cx="10" cy="10" r="1" fill="#3e271a"/><circle cx="14.5" cy="11" r="1" fill="#3e271a"/><circle cx="11.5" cy="14.5" r="1" fill="#3e271a"/></svg>`,
    buildMesh: buildCookiesProp,
  },
  grilled_burger: {
    id: 'grilled_burger',
    label: 'Grilled Burger',
    verb: 'eat',
    grip: 'handheld',
    actionLabel: 'Eat Burger',
    color: '#dfa154',
    iconSvg: `<svg ${S}><path d="M5 11a7 5 0 0 1 14 0H5z" fill="#dfa154"/><path d="M4 14h16" stroke="#5e321e" stroke-width="2.5"/><path d="M5 17h14" stroke="#dfa154" stroke-width="2.5"/></svg>`,
    buildMesh: buildBurgerProp,
  },
  pork_bbq: {
    id: 'pork_bbq',
    label: 'Pork BBQ',
    verb: 'eat',
    grip: 'handheld',
    actionLabel: 'Eat Pork BBQ',
    color: '#a84a22',
    iconSvg: `<svg ${S}><path d="M5 19L19 5" stroke="#e3c794" stroke-width="2"/><rect x="8" y="11" width="4" height="4" rx="1" fill="#8c3d1e"/><rect x="11.5" y="7.5" width="4" height="4" rx="1" fill="#a84a22"/></svg>`,
    buildMesh: () => buildSkewerProp('pork'),
  },
  isaw_skewer: {
    id: 'isaw_skewer',
    label: 'Grilled Isaw',
    verb: 'eat',
    grip: 'handheld',
    actionLabel: 'Eat Isaw',
    color: '#a85a2e',
    iconSvg: `<svg ${S}><path d="M6 19L18 5" stroke="#e3c794" stroke-width="1.8"/><path d="M9 15c2-1 1-3 3-3s1-3 3-3 1-3 3-3" stroke="#a85a2e" stroke-width="2.6"/></svg>`,
    buildMesh: () => buildSkewerProp('isaw'),
  },
  bbq_hotdog: {
    id: 'bbq_hotdog',
    label: 'BBQ Hotdog',
    verb: 'eat',
    grip: 'handheld',
    actionLabel: 'Eat Hotdog',
    color: '#c9382b',
    iconSvg: `<svg ${S}><path d="M5 19L19 5" stroke="#e3c794" stroke-width="1.8"/><rect x="8" y="8" width="9" height="4.5" rx="2.2" transform="rotate(-45 12.5 10.2)" fill="#c9382b"/></svg>`,
    buildMesh: () => buildSkewerProp('hotdog'),
  },
  chicken_inasal: {
    id: 'chicken_inasal',
    label: 'Chicken Inasal',
    verb: 'eat',
    grip: 'plate',
    actionLabel: 'Eat Inasal',
    color: '#c96528',
    iconSvg: `<svg ${S}><ellipse cx="10.5" cy="13.5" rx="5.5" ry="3.5" fill="#c96528"/><circle cx="17" cy="14" r="2.5" fill="#fffcf6"/><path d="M4 18h16"/></svg>`,
    buildMesh: buildInasalProp,
  },
  inihaw_liempo: {
    id: 'inihaw_liempo',
    label: 'Inihaw na Liempo',
    verb: 'eat',
    grip: 'plate',
    actionLabel: 'Eat Liempo',
    color: '#7a381d',
    iconSvg: `<svg ${S}><rect x="5" y="10" width="14" height="3" rx="1" fill="#7a381d"/><rect x="5" y="14" width="14" height="3" rx="1" fill="#8c3d1e"/><path d="M4 19h16"/></svg>`,
    buildMesh: buildLiempoProp,
  },
  betamax_skewer: {
    id: 'betamax_skewer',
    label: 'Betamax',
    verb: 'eat',
    grip: 'handheld',
    actionLabel: 'Eat Betamax',
    color: '#3d2420',
    iconSvg: `<svg ${S}><path d="M6 19L18 5" stroke="#e3c794" stroke-width="1.8"/><rect x="8.5" y="11" width="3.8" height="3.8" rx="0.6" fill="#3d2420"/><rect x="12" y="7" width="3.8" height="3.8" rx="0.6" fill="#4f2d28"/></svg>`,
    buildMesh: () => buildSkewerProp('betamax'),
  },
  dirty_plate: {
    id: 'dirty_plate',
    label: 'Dirty Plate',
    verb: 'wash',
    grip: 'plate',
    actionLabel: 'Wash at Sink',
    color: '#d9cbb8',
    iconSvg: `<svg ${S}><ellipse cx="12" cy="14" rx="8" ry="4.5" fill="#eee8dc"/><circle cx="10" cy="13.5" r="1.4" fill="#b87d4b" stroke="none"/><circle cx="14.5" cy="14.5" r="1.1" fill="#8f5b34" stroke="none"/><path d="M7 9l1-2M12 8V6M17 9l-1-2"/></svg>`,
    buildMesh: () => {
      const g = new Group();
      addCyl(g, '#f2ede4', 0.088, 0.072, 0.012, 0, 0, 0, 18, 0.35);
      // Light sauce smudge + crumbs so it clearly reads as a used dish ready to wash
      addCyl(g, '#c9935b', 0.032, 0.032, 0.004, -0.018, 0.008, 0.012, 12, 0.6);
      addCyl(g, '#8f5b34', 0.018, 0.018, 0.004, 0.025, 0.008, -0.014, 10, 0.7);
      return g;
    },
  },
  dirty_mug: {
    id: 'dirty_mug',
    label: 'Dirty Mug',
    verb: 'wash',
    grip: 'cup',
    actionLabel: 'Wash at Sink',
    color: '#d9cbb8',
    iconSvg: `<svg ${S}><path d="M5 9h10v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9z" fill="#eee8dc"/><path d="M15 11h2.5a2 2 0 0 1 0 4H15"/><path d="M7 11h6" stroke="#8f5b34"/></svg>`,
    buildMesh: () => {
      const g = buildCupProp('#efeae0', '#d8cfc4');
      // Subtle coffee ring residue on the inside
      addCyl(g, '#6e4328', 0.032, 0.032, 0.003, 0, 0.06, 0, 14, 0.5);
      return g;
    },
  },
  wet_clothes: {
    id: 'wet_clothes',
    label: 'Wet Laundry',
    verb: 'wash',
    grip: 'bowl',
    actionLabel: 'Dry or Hang',
    color: '#6ca8c7',
    iconSvg: `<svg ${S}><path d="M6 7l3-2h6l3 2 2 4-3 1v7H7v-7l-3-1 2-4z" fill="#7fb7d4"/><circle cx="17.5" cy="17.5" r="2" fill="#c7ecff"/></svg>`,
    buildMesh: () => {
      const g = new Group();
      // Damp folded laundry bundle with glossy moisture sheen
      addBox(g, '#5c93b0', 0.13, 0.038, 0.11, 0, 0.018, 0, 0.012, 0.32);
      addBox(g, '#4f7a68', 0.118, 0.034, 0.1, 0.004, 0.052, -0.003, 0.012, 0.35);
      const drop = new Mesh(new SphereGeometry(0.01, 8, 8), std('#b9e8ff', 0.12));
      drop.position.set(0.045, 0.072, 0.03);
      g.add(drop);
      return g;
    },
  },
  dry_clothes: {
    id: 'dry_clothes',
    label: 'Fresh Dry Clothes',
    verb: 'wash',
    grip: 'bowl',
    actionLabel: 'Hang on Rack',
    color: '#e59a59',
    iconSvg: `<svg ${S}><path d="M6 7l3-2h6l3 2 2 4-3 1v7H7v-7l-3-1 2-4z" fill="#f2bb84"/><path d="M10 11h4" stroke="#6e4730"/></svg>`,
    buildMesh: () => {
      const g = new Group();
      // Warm, fluffy folded laundry stack ready for the clothing rack
      addBox(g, '#e59a59', 0.135, 0.036, 0.112, 0, 0.018, 0, 0.014, 0.92);
      addBox(g, '#f3e5cc', 0.125, 0.034, 0.104, -0.003, 0.052, 0.002, 0.014, 0.92);
      addBox(g, '#76a78a', 0.115, 0.03, 0.095, 0.002, 0.082, -0.002, 0.012, 0.92);
      return g;
    },
  },
};

export function getHeldItemDef(id: string): HeldItemDef | null {
  return (HELD_ITEMS as Record<string, HeldItemDef | undefined>)[id] ?? null;
}

export interface HeldItemController {
  hold(id: HeldItemId | null): void;
  current(): HeldItemId | null;
  dispose(): void;
}

function disposePropGroup(group: Group) {
  group.traverse(obj => {
    if (obj instanceof Mesh) {
      obj.geometry.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) mat.forEach(m => m.dispose());
      else mat.dispose();
    }
  });
}

export function buildStylizedHand(skinHex: string): Group {
  const hand = new Group();
  const baseSkin = new MeshStandardMaterial({ color: skinHex, roughness: 0.72 });
  // Subtle warm subsurface-inspired tint for fingertips & knuckles
  const warmSkin = baseSkin.clone();
  warmSkin.color.offsetHSL(-0.01, 0.06, -0.03);

  // Tapered wrist bridge blending cleanly from the sleeve cuff into the palm
  const wrist = new Mesh(new CylinderGeometry(0.026, 0.029, 0.042, 12), baseSkin);
  wrist.rotation.x = Math.PI / 2;
  wrist.position.set(0, 0, -0.01);
  hand.add(wrist);

  // Sculpted palm (slightly angled inward toward the held cup/item)
  const palm = new Mesh(new RoundedBoxGeometry(0.03, 0.064, 0.066, 3, 0.013), baseSkin);
  palm.position.set(0.008, -0.002, 0.032);
  palm.rotation.y = -0.14;
  palm.castShadow = true;
  hand.add(palm);

  // 4 softly graduated curled fingers wrapping forward and inward around the held item
  const fingerSpecs: [number, number, number][] = [
    [0.023, 0.046, 0.0095],  // index
    [0.008, 0.05, 0.0098],   // middle
    [-0.007, 0.046, 0.0092], // ring
    [-0.021, 0.038, 0.0082], // pinky
  ];
  for (const [fy, len, r] of fingerSpecs) {
    // Proximal phalanx extending forward from palm
    const p1 = new Mesh(new CylinderGeometry(r * 0.92, r, len * 0.58, 10), baseSkin);
    p1.rotation.x = Math.PI / 2;
    p1.rotation.z = 0.22;
    p1.position.set(0.004, fy, 0.072);
    hand.add(p1);
    // Distal curled fingertip wrapping inward (-X) around the mug/dish
    const p2 = new Mesh(new CylinderGeometry(r * 0.82, r * 0.92, len * 0.52, 10), warmSkin);
    p2.rotation.z = Math.PI / 2 - 0.18;
    p2.position.set(-0.016, fy, 0.086);
    hand.add(p2);
    const tip = new Mesh(new SphereGeometry(r * 0.82, 8, 8), warmSkin);
    tip.position.set(-0.028, fy, 0.084);
    hand.add(tip);
  }

  // Opposable thumb resting naturally along the upper-inner rim/side of the held item
  const thumbBase = new Mesh(new CylinderGeometry(0.0095, 0.0115, 0.036, 10), baseSkin);
  thumbBase.rotation.set(Math.PI / 2 - 0.35, 0, 0.55);
  thumbBase.position.set(-0.008, 0.034, 0.046);
  hand.add(thumbBase);
  const thumbTip = new Mesh(new SphereGeometry(0.0092, 8, 8), warmSkin);
  thumbTip.position.set(-0.022, 0.04, 0.062);
  hand.add(thumbTip);

  return hand;
}

// Reusable component: attaches any registered HeldItemId 3D prop to a character's hand socket
export function createHeldItemController(handSocket: Group): HeldItemController {
  let activeId: HeldItemId | null = null;
  let activeMesh: Group | null = null;

  function clear() {
    if (activeMesh) {
      activeMesh.removeFromParent();
      disposePropGroup(activeMesh);
      activeMesh = null;
    }
    activeId = null;
  }

  return {
    hold(id: HeldItemId | null) {
      if (id === activeId) return;
      clear();
      if (!id) return;
      const def = getHeldItemDef(id);
      if (!def) return;
      activeId = id;
      activeMesh = def.buildMesh();
      const [ox, oy, oz] = GRIP_OFFSETS[def.grip];
      activeMesh.position.set(ox, oy, oz);
      handSocket.add(activeMesh);
    },
    current: () => activeId,
    dispose: clear,
  };
}
