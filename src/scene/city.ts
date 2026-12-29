import {
  BoxGeometry, CanvasTexture, Group, InstancedMesh, Mesh, MeshLambertMaterial, Object3D,
  PlaneGeometry, SRGBColorSpace, Vector2, type BufferGeometry,
} from 'three';
import type { Room } from '../state/room';

type Batch = InstancedMesh<BufferGeometry, MeshLambertMaterial>;

// The Blender kit uses blue glass and honey lantern panes. Only those surfaces
// emit light at dusk. No per-window lights or reflection passes are needed.
function cityLights(material: MeshLambertMaterial, brightness: { value: number }) {
  const fog = material.onBeforeCompile;
  material.defines = { CITY_BLOCK: 1 };
  material.customProgramCacheKey = () => 'city-windows';
  material.onBeforeCompile = function(shader, renderer) {
    fog.call(this, shader, renderer);
    shader.uniforms.lampPower = brightness;
    shader.vertexShader = 'varying float warmWindow;\n' + shader.vertexShader.replace(
      '#include <color_vertex>', `
        #include <color_vertex>
        bool glass = color.b > color.r * 1.8 && color.b > 0.48;
        bool lantern = color.r > 0.96 && color.b < 0.2;
        warmWindow = glass || lantern ? 1.0 : 0.0;
      `,
    );
    shader.fragmentShader = 'uniform float lampPower; varying float warmWindow;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        outgoingLight = mix(outgoingLight, vec3(1.05, 0.63, 0.23), warmWindow * lampPower);
        #include <opaque_fragment>
      `);
  };
}

// Draw the block once per resize. All four streets stay the same width as
// the room expands and the tile pattern keeps its real-world spacing.
function pavement(ctx: CanvasRenderingContext2D, x: number, z: number) {
  function rect(color: string, w: number, d: number) {
    ctx.fillStyle = color;
    ctx.fillRect(-w, -d, 2 * w, 2 * d);
  }
  rect('#857e76', 40, 40);
  rect('#b8aa96', x + 8.6, z + 8.6);
  rect('#e5d2b3', x + 6.35, z + 6.35);
  rect('#605f5c', x + 6.18, z + 6.18);
  rect('#767672', x + 6, z + 6);
  rect('#5c5b58', x + 3.04, z + 3.04);
  rect('#ead2af', x + 2.84, z + 2.84);
  rect('#c9b69b', x + 2.7, z + 2.7);
  rect('#af957a', x + 0.64, z + 0.64);
  ctx.fillStyle = '#f8e5bd';
  for (let i = 0; i < 4; i++) {
    const w = i % 2 ? z : x;
    const d = i % 2 ? x : z;
    for (let j = -w - 3; j < w + 3; j += 2) ctx.fillRect(j, d + 4.48, 1.05, 0.08);
    for (let j = 0; j < 7; j++) ctx.fillRect(w + 1.05, d + 3.24 + j * 0.4, 1.36, 0.23);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fillStyle = '#72573738';
  for (let u = -x - 2.7; u < x + 2.7; u += 0.84) ctx.fillRect(u, -z - 2.7, 0.033, 2 * z + 5.4);
  for (let v = -z - 2.7; v < z + 2.7; v += 0.84) ctx.fillRect(-x - 2.7, v, 2 * x + 5.4, 0.033);
}

// Bake the promenade and wavelets into the street map so they stay anchored
// to the coast as the camera moves, without another render pass.
function waterfront(ctx: CanvasRenderingContext2D, shore: number, span: number) {
  const edge = span / 2;
  ctx.fillStyle = '#d8b48d';
  ctx.fillRect(-edge, shore - 2.05, span, 2.05);
  for (let i = -Math.ceil(edge / 0.36); i * 0.36 < edge; i++) {
    const x = i * 0.36;
    ctx.fillStyle = i % 3 ? '#ffe2b633' : '#9555321c';
    ctx.fillRect(x, shore - 2, 0.36, 2);
    ctx.fillStyle = '#79492f52';
    ctx.fillRect(x, shore - 2, 0.05, 2);
  }
  ctx.fillStyle = '#82624877';
  ctx.fillRect(-edge, shore - 0.32, span, 0.32);
  const water = ctx.createLinearGradient(0, shore, 0, shore + 12);
  water.addColorStop(0, '#42898e');
  water.addColorStop(0.05, '#9ce1d4');
  water.addColorStop(0.32, '#55bcbc');
  water.addColorStop(1, '#367ca1');
  ctx.fillStyle = water;
  ctx.fillRect(-edge, shore, span, edge - shore);

  for (let row = 0; row < 36; row++) {
    const z = shore + 0.46 + row * 0.4;
    for (let x = -edge; x < edge; x += 2.3) {
      const phase = x * 4.13 + row * 7.7;
      const width = 0.88 + 0.64 * Math.sin(phase);
      ctx.fillStyle = row === 0 ? '#edfff6bf' : Math.cos(phase) > 0 ? '#eafffc66' : '#19688b33';
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(phase * 0.41), z + 0.15 * Math.sin(phase * 3),
        width, 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function createCity(
  model: Group, fog: (material: MeshLambertMaterial) => void, lighting: () => Room['lighting'],
) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const street = new Mesh(new PlaneGeometry(), new MeshLambertMaterial({ map }));
  street.rotation.x = -Math.PI / 2;
  street.receiveShadow = true;
  fog(street.material);
  street.name = 'Terrain';
  const batches = new Map<string, Batch>();
  const brightness = { value: 0 };
  for (const source of [...model.children]) {
    if (!(source instanceof Mesh)) continue;
    const material = new MeshLambertMaterial({ vertexColors: true, side: source.material.side });
    fog(material);
    cityLights(material, brightness);
    const batch = new InstancedMesh(source.geometry, material, 48);
    batch.name = source.name;
    batches.set(batch.name, batch);
    source.material.dispose();
    source.removeFromParent();
    model.add(batch);
  }
  const seawall = new Mesh(new BoxGeometry(1, 0.38, 0.32), new MeshLambertMaterial({ color: 0xf2d9ae }));
  fog(seawall.material);
  seawall.receiveShadow = true;
  model.add(street, seawall);

  const transform = new Object3D();
  const previous = new Vector2();
  function place(name: string, angle: number, along: number, distance: number, scale = 1) {
    const batch = batches.get(name)!;
    const x = Math.cos(angle) * along - Math.sin(angle) * distance;
    const z = -Math.sin(angle) * along - Math.cos(angle) * distance;
    transform.rotation.y = angle;
    transform.position.set(x, 0, z);
    transform.scale.setScalar(scale);
    transform.updateMatrix();
    batch.setMatrixAt(batch.count++, transform.matrix);
    if (['Linden', 'Bench', 'Lantern'].includes(name)) {
      const radius = name === 'Lantern' ? 0.42 : 1.23;
      const shade = ctx.createRadialGradient(x, z, 0, x, z, radius);
      shade.addColorStop(0, '#43311d99');
      shade.addColorStop(1, '#43311d00');
      ctx.fillStyle = shade;
      ctx.fillRect(x - radius, z - radius, radius * 2, radius * 2);
    }
  }

  return (half: Vector2) => {
    brightness.value = { day: 0, sunset: 0.48, night: 0.95 }[lighting()];
    if (previous.equals(half)) return;
    previous.copy(half);
    const span = Math.max(half.x, half.y) * 2 + 54;
    street.scale.set(span, span, 1);
    const pixels = canvas.width / span;
    ctx.setTransform(pixels, 0, 0, pixels, canvas.width / 2, canvas.height / 2);
    pavement(ctx, half.x, half.y);
    const shore = half.y + 8.4;
    waterfront(ctx, shore, span);
    seawall.position.set(0, 0.18, shore);
    seawall.scale.x = span;
    for (const batch of batches.values()) batch.count = 0;
    const shops = ['Bakery', 'Florist', 'Bookshop'];
    for (let side = 0; side < 4; side++) {
      const angle = side * Math.PI / 2;
      const along = side % 2 ? half.y : half.x;
      const depth = side % 2 ? half.x : half.y;
      for (let j = -along + 0.8; j <= along; j += 3.25) {
        place((Math.round(j + along) + side) % 2 ? 'Linden' : 'Bench', angle, j, depth + 1.64, 0.85);
        place('Lantern', angle, j + 1.39, depth + 2.38, 0.9);
      }
      // The front (+Z) is always open, even when seen from behind the room.
      if (side === 2) continue;
      const count = Math.floor((along + 6.8) * 2 / 5);
      for (let j = 0; j < count; j++) {
        const x = (j - (count - 1) / 2) * 5;
        place(shops[(j + side) % 3], angle, x, depth + 9.8);
      }
      for (let j = -along - 10; j <= along + 10; j += 10) {
        // Side clusters extend nearly five metres along their street.
        if (-Math.sin(angle) * j + 4.8 > shore - 0.2) continue;
        place('Skyline', angle, j, depth + 17, 0.91 + 0.09 * Math.sin(j));
      }
    }
    map.needsUpdate = true;
    for (const batch of batches.values()) {
      batch.instanceMatrix.needsUpdate = true;
      batch.computeBoundingSphere();
    }
  };
}
