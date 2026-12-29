import {
  BackSide, Box3, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Vector2, Vector3,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Scene, SphereGeometry,
  type BufferGeometry, type Camera, type WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import beach from '../assets/surroundings/beach.glb?url';
import garden from '../assets/surroundings/garden.glb?url';
import lake from '../assets/surroundings/lake.glb?url';
import desert from '../assets/surroundings/desert.glb?url';
import city from '../assets/surroundings/city.glb?url';
import { createCity } from './city';
import { createTraffic } from './cityTraffic';
import { breeze, createDrift, createWeatherClock, water } from './weather';
import { defaultBackgroundColor, type Room, type RoomBackground } from '../state/room';
import { activeUpperLayout, planDimensions, roomOnFloor, upperPlanOffset } from '../state/roomFloors';
import { ROOM_HEIGHT } from '../state/placement';
import { FLOOR_RISE } from '../state/stairs';
import { createGroundShadow } from './groundShadow';
import { createLandscapeFit } from './landscapeFit';
import { createOuterLandscape } from './outerLandscape';

const landscapes = { beach, garden, lake, desert, city };
type Landscape = keyof typeof landscapes;
const horizons: Record<Landscape, number> = {
  beach: 0xc7eee9, garden: 0xe3efd8, lake: 0xcbdde2, desert: 0xffdfbb, city: 0xf5dcc1,
};

function createSky() {
  const geometry = new SphereGeometry(92, 32, 18);
  const positions = geometry.getAttribute('position');
  const colors = new Float32BufferAttribute(new Float32Array(positions.count * 3), 3);
  geometry.setAttribute('color', colors);
  const mesh = new Mesh(geometry, new MeshBasicMaterial({
    side: BackSide, vertexColors: true, fog: false, depthWrite: false,
  }));
  mesh.renderOrder = -1;
  return {
    mesh,
    tint(horizon: Color, lighting: Room['lighting']) {
      const zenith = new Color({ day: 0x579ed8, sunset: 0x71658d, night: 0x0b152f }[lighting]);
      const value = new Color();
      for (let i = 0; i < positions.count; i++) {
        const elevation = Math.max(0, positions.getY(i) / 92);
        value.copy(horizon).lerp(zenith, Math.min(1, elevation * 1.62));
        colors.setXYZ(i, value.r, value.g, value.b);
      }
      colors.needsUpdate = true;
    },
  };
}

function disposeLandscape(group: Group) {
  group.removeFromParent();
  group.traverse(mesh => {
    if (!(mesh instanceof Mesh)) return;
    if (mesh instanceof InstancedMesh) mesh.dispose();
    mesh.geometry.dispose();
    const map = mesh.material.map;
    map?.image?.close?.();
    map?.dispose();
    mesh.material.dispose();
  });
}

export function createBackdrop(scene: Scene, redraw: () => void) {
  const outdoors = new Group();
  const loader = new GLTFLoader();
  const sky = createSky();
  const shadow = createGroundShadow();
  const ground = new Group();
  const outer = createOuterLandscape(ground, loader, applyLandscapeFog, redraw);
  const halfSize = new Vector2();
  const cutaway = { value: false };
  const weather = createWeatherClock(redraw);
  let animate: ((time: number) => void) | undefined;
  let fitLandscape: ReturnType<typeof createLandscapeFit> | undefined;
  const horizon = new Color();
  outdoors.add(sky.mesh, ground, shadow.mesh);
  outdoors.visible = false;
  scene.add(outdoors);
  const roomBounds = new Box3();
  const projectedRoom = new Box3();
  const projectedObject = new Box3();
  const view = new Matrix4();
  const center = new Vector3();
  const obstacles: Mesh<BufferGeometry, MeshLambertMaterial>[] = [];
  let name: RoomBackground = 'studio';
  let lighting: Room['lighting'] = 'day';
  let landscape: Group | undefined;
  let version = 0;
  let pending = Promise.resolve();

  // Measure from the clearing, since the orbit camera sits far outside the landscape.
  // Interpolate coordinates first so even the large terrain triangles fade smoothly.
  function applyLandscapeFog(material: MeshLambertMaterial) {
    material.onBeforeCompile = shader => {
      shader.uniforms.horizonTint = { value: horizon };
      shader.uniforms.groundOrigin = { value: ground.position };
      shader.uniforms.roomHalfSize = { value: halfSize };
      shader.uniforms.mistRange = { value: outer.fogRange };
      shader.uniforms.buildCutaway = cutaway;
      shader.vertexShader = `
        uniform bool buildCutaway;
        uniform vec3 groundOrigin;
        varying vec2 clearingOffset;
        varying float terrainHeight;
      ` + shader.vertexShader.replace('#include <project_vertex>', `
        #if defined(USE_INSTANCING) && !defined(PEDESTRIAN)
          // Lower foreground clusters at shallow orbit angles to preserve the build view.
          if (buildCutaway) {
            vec2 towardCamera = vec2(viewMatrix[0].z, viewMatrix[2].z);
            float front = smoothstep(0.0, 4.0, dot(instanceMatrix[3].xz, towardCamera));
            #ifdef CITY_BLOCK
              // Keep masonry rigid while cutting away the camera-facing street.
              transformed.y -= 14.0 * front * (1.0 - smoothstep(0.60, 0.86, viewMatrix[1].z));
            #else
              transformed.y *= mix(1.0, smoothstep(0.1, 0.48, viewMatrix[1].z), front);
            #endif
          }
        #endif
        #include <project_vertex>
        vec4 localPoint = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          localPoint = instanceMatrix * localPoint;
        #endif
        vec3 landscapePoint = (modelMatrix * localPoint).xyz;
        clearingOffset = landscapePoint.xz - groundOrigin.xz;
        terrainHeight = landscapePoint.y - groundOrigin.y;
      `);
      shader.fragmentShader = `
        uniform vec3 horizonTint;
        uniform vec2 roomHalfSize;
        uniform vec2 mistRange;
        varying vec2 clearingOffset;
        varying float terrainHeight;
      ` + shader.fragmentShader.replace('#include <colorspace_fragment>', `
        vec2 outsideRoom = max(abs(clearingOffset) - roomHalfSize, vec2(0.0));
        float mist = smoothstep(mistRange.x, mistRange.y, length(outsideRoom));
        // Lift the upper silhouettes out of the dense ground mist.
        mist = mix(mist, mist * mist, 0.34 * smoothstep(1.2, 6.0, terrainHeight));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, horizonTint, mist);
        #include <colorspace_fragment>
      `);
    };
  }

  async function load(theme: Landscape, request: number) {
    try {
      const { scene: model } = await loader.loadAsync(landscapes[theme]);
      if (request !== version) {
        disposeLandscape(model);
        return;
      }
      if (theme === 'city') {
        fitLandscape = createCity(model, applyLandscapeFog, () => lighting);
        animate = createTraffic(model, halfSize, applyLandscapeFog);
      } else {
        fitLandscape = prepareNature(model, theme === 'lake');
      }
      if (theme === 'garden' || theme === 'desert') {
        animate = createDrift(model, halfSize, theme === 'garden', applyLandscapeFog);
      } else {
        const terrain = model.getObjectByName('Terrain');
        if (terrain instanceof Mesh) water(terrain.material, theme, weather.time);
      }
      fitLandscape(halfSize);
      landscape = model;
      ground.add(model);
    } catch (error) {
      if (request !== version) return;
      console.error('Could not load surroundings', theme, error);
    }
    redraw();
  }

  function prepareNature(model: Group, isLake: boolean) {
    // Blender baked the shadows. Keep the runtime shading inexpensive on phones.
    model.traverse(mesh => {
      if (!(mesh instanceof Mesh)) return;
      const material = mesh.material;
      mesh.material = new MeshLambertMaterial({
        map: material.map, vertexColors: material.vertexColors, side: material.side,
      });
      applyLandscapeFog(mesh.material);
      if (mesh.name.startsWith('Tree')) breeze(mesh.material, weather.time);
      if (material.map) material.map.anisotropy = 4;
      mesh.receiveShadow = mesh.name === 'Terrain';
      if (mesh.name.startsWith('Tree') || mesh.name.startsWith('Hill')) {
        mesh.material.forceSinglePass = true;
        obstacles.push(mesh);
      }
      material.dispose();
    });
    return createLandscapeFit(model, isLake);
  }

  function show(room?: Room) {
    const next = room?.background ?? 'studio';
    const changed = next !== name;
    if (changed) {
      weather.stop();
      animate = undefined;
      version++;
      outer.clear();
      if (next === 'city') outer.fogRange.set(6, 23);
      if (landscape) disposeLandscape(landscape);
      obstacles.length = 0;
      fitLandscape = undefined;
      landscape = undefined;
      name = next;
      pending = Promise.resolve();
    }
    if (!room || next === 'studio' || next === 'solid') {
      outdoors.visible = false;
      scene.background = next === 'solid' ? new Color(room?.backgroundColor ?? defaultBackgroundColor) : null;
      return;
    }

    outdoors.visible = true;
    scene.background = horizon;
    if (changed || lighting !== room.lighting) {
      lighting = room.lighting;
      horizon.setHex(horizons[next]);
      if (lighting === 'sunset') horizon.lerp(new Color(0xff976d), 0.72);
      if (lighting === 'night') horizon.setHex(0x314562);
      sky.tint(horizon, lighting);
    }
    const upper = activeUpperLayout(room);
    const base = upper ? roomOnFloor(room, 2) : room;
    const [width, depth] = planDimensions(base);
    halfSize.set(width / 2, depth / 2);
    fitLandscape?.(halfSize);
    ground.position.set(0, -0.26 - (upper ? FLOOR_RISE : 0), upper ? -upperPlanOffset(room) : 0);
    roomBounds.min.set(-width / 2, ground.position.y, ground.position.z - depth / 2);
    roomBounds.max.set(width / 2, ROOM_HEIGHT, ground.position.z + depth / 2);
    shadow.update(base, width, depth);
    shadow.mesh.position.copy(ground.position);
    shadow.mesh.position.y += 0.012;
    if (changed) pending = load(next, version);
  }

  function updateObstacles(camera: Camera, walking: boolean) {
    let roomDepth = 0;
    if (!walking) {
      camera.updateMatrixWorld();
      projectedRoom.copy(roomBounds).applyMatrix4(camera.matrixWorldInverse);
      roomDepth = (projectedRoom.min.z + projectedRoom.max.z) / 2;
      projectBounds(projectedRoom, camera);
      ground.updateWorldMatrix(true, true);
    }
    for (const mesh of obstacles) {
      let overlaps = false;
      if (!walking) {
        view.multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld);
        projectedObject.copy(mesh.geometry.boundingBox!).applyMatrix4(view);
        projectedObject.getCenter(center);
        projectBounds(projectedObject, camera);
        overlaps = center.z > roomDepth &&
          projectedObject.max.x > projectedRoom.min.x && projectedObject.min.x < projectedRoom.max.x &&
          projectedObject.max.y > projectedRoom.min.y && projectedObject.min.y < projectedRoom.max.y;
      }
      if (mesh.name.startsWith('Hill')) {
        // A distant ridge on the camera side can conceal the entire build at low angles.
        mesh.visible = !overlaps;
      } else if (mesh.material.transparent !== overlaps) {
        mesh.material.transparent = overlaps;
        mesh.material.opacity = overlaps ? 0.9 : 1;
        mesh.material.needsUpdate = true;
      }
    }
  }

  function projectBounds(box: Box3, camera: Camera) {
    if (!(camera instanceof PerspectiveCamera)) return;
    // Discard points behind the near plane before the perspective divide.
    if (box.min.z > -camera.near) { box.makeEmpty(); return; }
    box.max.z = Math.min(box.max.z, -camera.near);
    box.applyMatrix4(camera.projectionMatrix);
  }

  function render(
    renderer: WebGLRenderer,
    camera: Camera,
    walking: boolean,
    zoom: number,
    cutawayForeground = !walking,
  ) {
    if (name !== 'studio' && name !== 'solid') {
      if (landscape) {
        weather.advance();
        animate?.(weather.time.value);
      }
      if (name !== 'city') outer.update(name, halfSize, walking ? 1 : zoom, !!landscape);
      cutaway.value = cutawayForeground;
      sky.mesh.visible = camera instanceof PerspectiveCamera;
      if (sky.mesh.visible) sky.mesh.position.copy(camera.position);
      updateObstacles(camera, !cutawayForeground);
    }
    renderer.render(scene, camera);
  }

  return { show, render, configure: weather.configure, ready: () => pending.then(outer.ready) };
}
