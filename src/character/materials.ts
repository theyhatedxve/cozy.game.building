import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh, MeshStandardMaterial } from 'three';
import meshes from '../assets/characterMeshes.json';
import { HAIR_COLORS, OUTFITS, SKIN_TONES, type CharacterAppearance } from '../state/character';

type Part = keyof typeof meshes;

function characterPalette(appearance: CharacterAppearance): Record<string, Color> {
  const skin = new Color(SKIN_TONES.find(s => s.id === appearance.skinTone)!.hex);
  const hair = new Color(HAIR_COLORS.find(h => h.id === appearance.hairColor)!.hex);
  const outfit = OUTFITS.find(o => o.id === appearance.outfit)!;
  const top = new Color(outfit.top);
  const pants = new Color(outfit.bottom);
  return {
    skin, hair, top, pants,
    hairLight: hair.clone().multiplyScalar(1.37).lerp(new Color('#d79668'), 0.04),
    silk: hair.clone().multiplyScalar(1.75).lerp(new Color('#e3ac76'), 0.065),
    brow: hair.clone().multiplyScalar(0.57).lerp(new Color('#291c1a'), 0.5),
    trim: top.clone().multiplyScalar(0.69),
    trimLight: top.clone().multiplyScalar(1.2).lerp(new Color('#fff2d9'), 0.05),
    navy: new Color('#264969'), velvet: new Color('#a3334c'), brass: new Color('#b77c40'),
    denim: pants.clone().multiplyScalar(1.25),
    nose: skin.clone().lerp(new Color('#b8543f'), 0.17),
    rose: skin.clone().lerp(new Color('#ab5341'), 0.42),
    blush: skin.clone().lerp(new Color('#db6159'), 0.22),
    freckle: skin.clone().multiplyScalar(0.55),
    lip: skin.clone().multiplyScalar(0.23).lerp(new Color('#842e2b'), 0.43),
    ivory: new Color('#fff6eb'), white: new Color('#ffffff'),
    ink: new Color('#211a1c'), iris: new Color('#764428'),
    cream: new Color('#fff2d9'), leather: new Color('#784833'),
    gold: new Color('#e6ac53'), rust: new Color('#b45239'),
    red: new Color('#8c322c'), mustard: new Color('#de8e34'),
  };
}

// Shape the original wardrobe in local metres. Apply the same taper to pockets,
// buttons and stitching so they follow the fabric on every outfit.
function tailor(name: Part, slot: string, positions: Float32BufferAttribute, index: number, male: boolean) {
  const x = positions.getX(index);
  const y = positions.getY(index);
  const z = positions.getZ(index);
  const { smoothstep } = MathUtils;
  if (name === 'leg') {
    const calf = smoothstep(-y, 0.26, 0.48);
    positions.setXYZ(index, x * ((male ? 0.94 : 0.88) - calf * 0.05), y, z * (0.89 + calf * 0.055));
  } else if (name === 'sleeve' || name === 'teeSleeve' || name === 'varsitySleeve') {
    const cuff = smoothstep(-y, 0.12, 0.29);
    const width = (male ? 0.92 : 0.84) - cuff * 0.08 + (slot === 'skin' ? 0.1 : 0);
    positions.setXYZ(index, x * width, y, z * width);
  } else if (name === 'waist' && slot === 'skin') {
    positions.setXYZ(index, x * 0.88, y, z * 0.9);
  } else if (name === 'female' || name === 'male') {
    const jaw = 1 - smoothstep(y, -0.17, -0.052);
    positions.setX(index, x * (1 - jaw * (male ? 0.04 : 0.1)));
  } else if (name === 'curls' && y > 0.08) {
    const crown = smoothstep(y, 0.08, 0.27);
    positions.setX(index, x - 0.019 * crown);
    positions.setY(index, y + 0.012 * crown * Math.sin(29 * x + 12 * z));
  } else if (name === 'bob' && y < -0.075) {
    const tips = smoothstep(-y, 0.075, 0.2);
    positions.setY(index, y - tips * (0.025 + 0.009 * Math.sin(64 * z + x)));
    positions.setX(index, x * (1 - tips * 0.075));
  } else if (OUTFITS.some(outfit => outfit.id === name)) {
    const waist = 1 - smoothstep(Math.abs(y - 0.18), 0, 0.18);
    const taper = waist * (male ? 0.06 : 0.115);
    positions.setXYZ(index, x * (1 - taper), y, z * (1 - taper * 0.9));
  }
}

function shading(name: Part, slot: string, y: number, z: number) {
  const { smoothstep } = MathUtils;
  if (slot === 'hair' || slot === 'hairLight') {
    return 0.65 + smoothstep(y, -0.12, 0.23) * 0.46 + 0.11 * Math.cos(18 * y + 8 * z);
  }
  if ((name === 'female' || name === 'male') && slot === 'skin') {
    return 0.76 + 0.24 * smoothstep(y, -0.17, -0.038) - 0.16 * smoothstep(y, 0.085, 0.15);
  }
  if (slot === 'iris') return 1.34 - 0.78 * smoothstep(y, -0.026, 0.023);
  if (slot === 'pants') return 0.72 + 0.28 * smoothstep(-y, 0, 0.145);
  if (slot === 'top') return 0.86 + 0.14 * smoothstep(Math.abs(z), 0, 0.14);
  return 1;
}

// Blender positions are in tenths of a millimetre. Each color run covers a
// contiguous section of vertices so the whole part draws with one material.
export function characterMaterials(appearance: CharacterAppearance) {
  const palette = characterPalette(appearance);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const geometries = new Map<Part, BufferGeometry>();

  function part(name: Part) {
    let geometry = geometries.get(name);
    if (!geometry) {
      const { p, i, c } = meshes[name];
      geometry = new BufferGeometry();
      const positions = new Float32BufferAttribute(p, 3);
      geometry.setAttribute('position', positions);
      geometry.scale(0.0001, 0.0001, 0.0001);
      const colors = new Float32Array(p.length);
      let offset = 0;
      for (const [slot, count] of c) {
        const color = palette[slot];
        for (let j = 0; j < Number(count); j++) {
          const index = offset / 3;
          tailor(name, String(slot), positions, index, appearance.gender === 'male');
          const shade = shading(name, String(slot), positions.getY(index), positions.getZ(index));
          colors[offset] = color.r * shade;
          colors[offset + 1] = color.g * shade;
          colors[offset + 2] = color.b * shade;
          offset += 3;
        }
      }
      geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
      geometry.setIndex(i);
      geometry.computeVertexNormals();
      geometries.set(name, geometry);
    }
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    return mesh;
  }

  return {
    part,
    dispose() {
      for (const geometry of geometries.values()) geometry.dispose();
      material.dispose();
    },
  };
}

export type CharacterMaterials = ReturnType<typeof characterMaterials>;
