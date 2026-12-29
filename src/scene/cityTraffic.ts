import {
  BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Mesh,
  MeshLambertMaterial, Path, Vector2, type Group,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPedestrians } from './cityPedestrians';

// A single draw per car, including the tyres, inset glazing and contact shadow.
function compact(paint: string, wagon: boolean) {
  const parts: BufferGeometry[] = [];
  function add(shape: BufferGeometry, color: string, x: number, y: number, z: number) {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    geometry.translate(x, y, z);
    const tint = new Color(color);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    parts.push(geometry);
  }
  function box(w: number, h: number, d: number, r: number) {
    return new RoundedBoxGeometry(w, h, d, 1, r);
  }
  add(box(0.77, 0.008, 1.56, 0), '#49494a', 0, 0.008, 0);
  add(box(0.84, 0.31, 1.78, 0.11), paint, 0, 0.32, 0);
  const length = wagon ? 1.19 : 1;
  add(box(0.74, 0.38, length, 0.15), '#334d5c', 0, 0.55, -0.09);
  add(box(0.68, 0.088, length - 0.15, 0.04), wagon ? '#ffe7bc' : paint, 0, 0.728, -0.09);
  add(box(0.75, 0.28, 0.058, 0.02), paint, 0, 0.57, -0.12);
  for (const side of [-1, 1]) {
    add(box(0.15, 0.09, 0.05, 0.02), '#fff5c0', side * 0.26, 0.35, 0.88);
    add(box(0.11, 0.11, 0.05, 0.02), '#e34231', side * 0.28, 0.34, -0.88);
    for (const axle of [-0.55, 0.55]) {
      add(new CylinderGeometry(0.16, 0.16, 0.12, 12).rotateZ(Math.PI / 2),
        '#262633', side * 0.385, 0.16, axle);
      add(new CylinderGeometry(0.087, 0.087, 0.014, 10).rotateZ(Math.PI / 2),
        '#ded8c9', side * 0.446, 0.16, axle);
    }
  }
  return new Mesh(mergeGeometries(parts), new MeshLambertMaterial({ vertexColors: true }));
}

// Concentric lanes around the same kerb. Distance along each loop is in metres.
function lane(half: Vector2, offset: number, radius: number) {
  const x = half.x + offset - radius;
  const z = half.y + offset - radius;
  const quarter = Math.PI / 2;
  const path = new Path();
  path.absarc(x, z, radius, 0, quarter);
  path.absarc(-x, z, radius, quarter, Math.PI);
  path.absarc(-x, -z, radius, Math.PI, 3 * quarter);
  path.absarc(x, -z, radius, 3 * quarter, Math.PI * 2);
  path.closePath();
  return path;
}

export function createTraffic(model: Group, half: Vector2, fog: (material: MeshLambertMaterial) => void) {
  const cars = ['#dd624a', '#f3ba52', '#75b6af', '#5674a3', '#f6e4ca', '#96ad67'].map((color, i) => {
    const car = compact(color, i % 3 === 1);
    fog(car.material);
    model.add(car);
    return car;
  });
  const walk = createPedestrians(model, fog);
  const size = new Vector2();
  const point = new Vector2();
  const ahead = new Vector2();
  let lanes: Path[] = [];
  let sidewalks: Path[] = [];
  return (seconds: number) => {
    if (!size.equals(half)) {
      size.copy(half);
      lanes = [lane(size, 3.82, 1.02), lane(size, 5.18, 2.38)];
      sidewalks = [lane(size, 0.94, 0.55), lane(size, 6.78, 0.68)];
    }
    walk(seconds, sidewalks);
    cars.forEach((car, i) => {
      const path = lanes[i % 2];
      const speed = i % 2 ? 3.6 : -2.95;
      const t = (i / cars.length + speed * seconds / path.getLength()) % 1;
      path.getPoint((t + 1) % 1, point);
      path.getPoint((t + 2 + Math.sign(speed) * 0.001) % 1, ahead);
      car.position.set(point.x, 0, point.y);
      car.rotation.y = Math.atan2(ahead.x - point.x, ahead.y - point.y);
    });
  };
}
