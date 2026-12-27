import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  HAIR_COLORS,
  OUTFITS,
  SKIN_TONES,
  type CharacterAppearance,
} from '../state/character';

export interface CharacterRig {
  root: Group;
  setPose(pose: 'stand' | 'sit' | 'lie', walkPhase?: number): void;
  dispose(): void;
}

export function createCharacter(appearance: CharacterAppearance): CharacterRig {
  const skinHex = SKIN_TONES.find(s => s.id === appearance.skinTone)?.hex ?? '#d9a47f';
  const hairHex = HAIR_COLORS.find(h => h.id === appearance.hairColor)?.hex ?? '#2e2018';
  const outfit = OUTFITS.find(o => o.id === appearance.outfit) ?? OUTFITS[0];

  const materials: MeshStandardMaterial[] = [];
  const geometries: { dispose(): void }[] = [];

  function mat(color: string, roughness = 0.85) {
    const m = new MeshStandardMaterial({ color, roughness });
    materials.push(m);
    return m;
  }

  const skinMat = mat(skinHex, 0.78);
  const hairMat = mat(hairHex, 0.88);
  const topMat = mat(outfit.top, 0.88);
  const bottomMat = mat(outfit.bottom, 0.9);
  const shoeMat = mat('#3a2b22', 0.9);
  const accentMat = mat('#f3e5cc', 0.8);
  const darkMat = mat('#23272a', 0.4);

  function rbox(w: number, h: number, d: number, material: MeshStandardMaterial, radius = 0.04) {
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 3, h / 3, d / 3));
    geometries.push(g);
    const mesh = new Mesh(g, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  function sphere(r: number, material: MeshStandardMaterial) {
    const g = new SphereGeometry(r, 14, 10);
    geometries.push(g);
    const mesh = new Mesh(g, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  const root = new Group();
  const body = new Group();
  root.add(body);

  // Torso and head (origin of body is hip center).
  const torso = rbox(0.36, 0.46, 0.22, topMat, 0.07);
  torso.position.y = 0.26;
  body.add(torso);

  if (appearance.outfit === 'overalls') {
    const bib = rbox(0.28, 0.26, 0.23, bottomMat, 0.04);
    bib.position.y = 0.18;
    body.add(bib);
  }

  const headGroup = new Group();
  headGroup.position.y = 0.66;
  body.add(headGroup);

  const head = rbox(0.3, 0.3, 0.28, skinMat, 0.1);
  headGroup.add(head);

  for (const side of [-1, 1]) {
    const eye = sphere(0.022, darkMat);
    eye.position.set(side * 0.065, 0.015, 0.14);
    headGroup.add(eye);
  }

  // Hair styles.
  const cap = rbox(0.32, 0.13, 0.3, hairMat, 0.06);
  cap.position.set(0, 0.12, -0.01);
  headGroup.add(cap);
  const backHair = rbox(0.31, 0.22, 0.1, hairMat, 0.05);
  backHair.position.set(0, 0.03, -0.11);
  headGroup.add(backHair);

  if (appearance.hairStyle === 'bob') {
    for (const s of [-1, 1]) {
      const lock = rbox(0.07, 0.24, 0.22, hairMat, 0.03);
      lock.position.set(s * 0.15, -0.01, -0.01);
      headGroup.add(lock);
    }
  } else if (appearance.hairStyle === 'bun') {
    const bun = sphere(0.095, hairMat);
    bun.position.set(0, 0.23, -0.04);
    headGroup.add(bun);
  } else if (appearance.hairStyle === 'curls') {
    for (const [cx, cy, cz] of [[-0.14, 0.08, 0], [0.14, 0.08, 0], [-0.11, 0.16, 0.06], [0.11, 0.16, 0.06], [0, 0.17, -0.08]]) {
      const curl = sphere(0.075, hairMat);
      curl.position.set(cx, cy, cz);
      headGroup.add(curl);
    }
  } else if (appearance.hairStyle === 'crop') {
    backHair.scale.set(0.95, 0.6, 0.8);
  }

  // Accessories.
  if (appearance.accessory === 'glasses') {
    for (const s of [-1, 1]) {
      const rim = rbox(0.09, 0.065, 0.02, darkMat, 0.015);
      rim.position.set(s * 0.068, 0.018, 0.148);
      headGroup.add(rim);
    }
    const bridge = rbox(0.05, 0.015, 0.02, darkMat, 0.005);
    bridge.position.set(0, 0.022, 0.15);
    headGroup.add(bridge);
  } else if (appearance.accessory === 'scarf') {
    const scarf = rbox(0.34, 0.1, 0.26, mat('#ce6542'), 0.04);
    scarf.position.set(0, 0.49, 0.01);
    body.add(scarf);
  } else if (appearance.accessory === 'beanie') {
    const beanie = rbox(0.33, 0.15, 0.31, mat('#d9a441'), 0.07);
    beanie.position.set(0, 0.16, -0.01);
    headGroup.add(beanie);
  } else if (appearance.accessory === 'headphones') {
    const band = rbox(0.35, 0.04, 0.06, darkMat, 0.015);
    band.position.set(0, 0.19, 0);
    headGroup.add(band);
    for (const s of [-1, 1]) {
      const cup = new CylinderGeometry(0.055, 0.055, 0.04, 12);
      geometries.push(cup);
      const ear = new Mesh(cup, accentMat);
      ear.rotation.z = Math.PI / 2;
      ear.position.set(s * 0.17, 0.02, 0);
      headGroup.add(ear);
    }
  }

  // Arms and legs pivoted at shoulders and hips.
  const leftArm = new Group();
  const rightArm = new Group();
  leftArm.position.set(0.24, 0.44, 0);
  rightArm.position.set(-0.24, 0.44, 0);
  for (const arm of [leftArm, rightArm]) {
    const sleeve = rbox(0.11, 0.34, 0.11, topMat, 0.04);
    sleeve.position.y = -0.15;
    const hand = sphere(0.052, skinMat);
    hand.position.y = -0.34;
    arm.add(sleeve, hand);
    body.add(arm);
  }

  const leftLeg = new Group();
  const rightLeg = new Group();
  leftLeg.position.set(0.095, 0.04, 0);
  rightLeg.position.set(-0.095, 0.04, 0);
  for (const leg of [leftLeg, rightLeg]) {
    const pant = rbox(0.14, 0.48, 0.15, bottomMat, 0.04);
    pant.position.y = -0.24;
    const shoe = rbox(0.145, 0.1, 0.2, shoeMat, 0.03);
    shoe.position.set(0, -0.5, 0.025);
    leg.add(pant, shoe);
    body.add(leg);
  }

  function setPose(pose: 'stand' | 'sit' | 'lie', walkPhase = 0) {
    if (pose === 'stand') {
      body.position.set(0, 0.55, 0);
      body.rotation.set(0, 0, 0);
      const swing = Math.sin(walkPhase) * 0.55;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.8;
      rightArm.rotation.x = swing * 0.8;
    } else if (pose === 'sit') {
      body.position.set(0, 0.08, -0.04);
      body.rotation.set(0, 0, 0);
      leftLeg.rotation.x = -Math.PI / 2;
      rightLeg.rotation.x = -Math.PI / 2;
      leftArm.rotation.x = -0.35;
      rightArm.rotation.x = -0.35;
    } else {
      body.position.set(0, 0.14, 0);
      body.rotation.set(-Math.PI / 2, 0, 0);
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
      leftArm.rotation.x = 0.12;
      rightArm.rotation.x = 0.12;
    }
  }

  setPose('stand', 0);

  return {
    root,
    setPose,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
