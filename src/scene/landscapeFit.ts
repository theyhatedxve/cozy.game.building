import { Mesh, Vector3, type Group, type Vector2 } from 'three';

// The Blender clearing spans +/-4 on X and +/-3 on Z. Keep the path or
// dock intact in the middle and move the outer edges with the walls.
function shift(value: number, edge: number, halfSize: number, fixed = 0) {
  const inset = Math.min(fixed, halfSize - 0.5);
  const fraction = (Math.abs(value) - inset) / (edge - inset);
  return Math.sign(value) * Math.max(0, Math.min(1, fraction)) * (halfSize - edge);
}

export function createLandscapeFit(model: Group, lake: boolean) {
  const centerStrip = lake ? 2.6 : 1.9;
  const updates: Array<(x: number, z: number) => void> = [];
  model.traverse(mesh => {
    if (!(mesh instanceof Mesh)) return;
    const geometry = mesh.geometry;
    if (mesh.name !== 'Terrain' && mesh.name !== 'Scenery') {
      // Trees and hills are individual meshes with their origins at the clearing.
      geometry.computeBoundingBox();
      const center = geometry.boundingBox.getCenter(new Vector3());
      updates.push((x, z) => {
        mesh.position.x = shift(center.x, 4, x, centerStrip);
        mesh.position.z = shift(center.z, 3, z);
      });
      return;
    }

    const positions = geometry.getAttribute('position');
    const original = positions.clone();
    // Blender exports one anchor per prop in its original XY plane (Y = -Z).
    // Rails use their endpoints, and terrain uses its own UV-aligned grid.
    const anchors = geometry.getAttribute('_anchor');
    updates.push((x, z) => {
      for (let i = 0; i < positions.count; i++) {
        const px = original.getX(i);
        const pz = original.getZ(i);
        const ax = anchors ? anchors.getX(i) : px;
        const az = anchors ? -anchors.getZ(i) : pz;
        positions.setX(i, px + shift(ax, 4, x, centerStrip));
        positions.setZ(i, pz + shift(az, 3, z));
      }
      positions.needsUpdate = true;
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    });
  });

  let lastX = 0;
  let lastZ = 0;
  return ({ x, y: z }: Vector2) => {
    if (lastX === x && lastZ === z) return;
    for (const update of updates) update(x, z);
    lastX = x;
    lastZ = z;
  };
}
