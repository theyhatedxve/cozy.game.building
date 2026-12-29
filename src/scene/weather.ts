import {
  Color, IcosahedronGeometry, InstancedMesh, MeshLambertMaterial, Object3D,
  type Group, type Vector2,
} from 'three';
import type { AppPreferences } from '../state/preferences';
import { prefersReducedMotion } from './viewPreferences';

// Camera and walk updates already render the scene. Only fill idle gaps.
export function createWeatherClock(redraw: () => void) {
  const time = { value: 0 };
  let interval = 0;
  let last = 0;
  let frame = 0;
  function stop() {
    cancelAnimationFrame(frame);
    frame = last = 0;
  }
  function idle(now: number) {
    frame = 0;
    if (now - last >= interval - 1) redraw();
    else frame = requestAnimationFrame(idle);
  }
  function advance() {
    if (!interval) return;
    const now = performance.now();
    if (last) time.value += Math.min(0.15, (now - last) / 1000);
    last = now;
    if (!frame) frame = requestAnimationFrame(idle);
  }
  function configure(prefs: AppPreferences) {
    stop();
    interval = prefersReducedMotion(prefs.motion) ? 0 :
      1000 / ({ high: 30, balanced: 20, performance: 12 }[prefs.quality]);
  }
  return { time, advance, configure, stop };
}

type Clock = { value: number };

export function breeze(material: MeshLambertMaterial, time: Clock) {
  const fog = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'canopy-wind';
  material.onBeforeCompile = function(shader, renderer) {
    fog.call(this, shader, renderer);
    shader.uniforms.weatherTime = time;
    shader.vertexShader = 'uniform float weatherTime;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `
        #include <begin_vertex>
        float gust = sin(weatherTime * 1.6 + position.x * 0.72 + position.z * 0.43);
        transformed.x += smoothstep(0.25, 4.5, position.y) *
          (0.106 * gust + 0.034 * sin(weatherTime * 3.2 + position.z));
      `);
  };
}

// Follow the original terrain UVs through room resizing. The GLB textures
// cover 32 metres. City's canvas instead scales to the full street footprint.
export function water(material: MeshLambertMaterial, theme: 'lake' | 'beach' | 'city', time: Clock) {
  const fog = material.onBeforeCompile;
  const shore = {
    beach: `float along = p.y;
      float offshore = p.x - 5.78 - 0.5*sin(along*0.77) - 0.26*sin(along*1.53) - 0.08*sin(along*3.42);
      vec2 direction = vec2(1.0, 0.0) / 32.0;`,
    lake: `float along = p.x;
      float offshore = -p.y - 5.48 - 0.54*sin(along*0.62) - 0.19*cos(along*2.0);
      vec2 direction = vec2(0.0, -1.0) / 32.0;`,
    city: `float along = clearingOffset.x;
      float offshore = clearingOffset.y - roomHalfSize.y - 8.4;
      vec2 direction = vec2(0.0, -1.0) / (2.0 * max(roomHalfSize.x,roomHalfSize.y) + 54.0);`,
  };
  material.customProgramCacheKey = () => 'tide-' + theme;
  material.onBeforeCompile = function(shader, renderer) {
    fog.call(this, shader, renderer);
    shader.uniforms.weatherTime = time;
    shader.fragmentShader = 'uniform float weatherTime;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>', `
        vec2 p = (vMapUv - 0.5) * 32.0;
        ${shore[theme]}
        vec2 waterUV = vMapUv;
        float glint = 0.0;
        if (offshore > ${theme === 'beach' ? '-0.65' : '0.0'}) {
          float t = weatherTime * ${theme === 'lake' ? '0.65' : '1.0'};
          float swell = sin(1.65*t + 0.75*along + 0.9*offshore);
          float chop = sin(4.0*t + 2.4*along + 8.0*offshore);
          float wet = smoothstep(${theme === 'beach' ? '-0.65, -0.1' : '0.0, 0.5'}, offshore);
          waterUV += direction * wet * (swell * ${theme === 'beach' ? '0.29' : '0.065'} + chop * 0.025);
          float ripple = sin(15.0*offshore + 2.7*t + 2.5*swell + chop);
          glint = wet * smoothstep(0.84, 1.0, ripple) * smoothstep(0.2, 1.0, chop) * 0.32;
          ${theme === 'lake' ? '' : `
            float crest = cos(3.5*offshore + 2.1*t + swell + 0.22*chop);
            glint += smoothstep(0.92, 1.0, crest) * (0.26 + 0.13*chop)
              * smoothstep(0.0, 0.45, offshore) * (1.0 - smoothstep(1.0, 5.0, offshore));`}
        }
        vec4 surfaceTexel = texture2D(map, waterUV);
        surfaceTexel.rgb = mix(surfaceTexel.rgb, vec3(0.88, 1.0, 0.98), glint);
        diffuseColor *= surfaceTexel;
      `);
  };
}

export function createDrift(model: Group, half: Vector2, garden: boolean,
  fog: (material: MeshLambertMaterial) => void) {
  const material = new MeshLambertMaterial({ transparent: true, depthWrite: false, opacity: garden ? 0.93 : 0.43 });
  fog(material);
  const flecks = new InstancedMesh(new IcosahedronGeometry(1), material, garden ? 52 : 88);
  flecks.frustumCulled = false;
  const colors = garden ? ['#ffafad', '#fff2da', '#ffd5cb'] : ['#f6cf92', '#fff2c8', '#dfa05e'];
  for (let i = 0; i < flecks.count; i++) flecks.setColorAt(i, new Color(colors[i % 3]));
  model.add(flecks);
  const pose = new Object3D();
  return (seconds: number) => {
    for (let i = 0; i < flecks.count; i++) {
      const seed = i * 2.39996;
      const cycle = (i * 0.618 + seconds * (garden ? 0.14 : 0.24) * (1 + 0.2*Math.sin(seed))) % 1;
      const across = i % 4 < 2;
      const sign = i % 2 ? 1 : -1;
      const width = across ? half.x : half.y;
      const edge = across ? half.y : half.x;
      const along = garden ? width * Math.sin(seed) + 0.78*Math.sin(seconds + seed)
        : (cycle * 2 - 1) * (width + 4);
      const out = sign * (edge + 2.65 + 1.65*Math.cos(seed) + 0.38*Math.sin(seconds * 1.7 + seed));
      const height = garden ? 3.6*(1-cycle) : 0.18 + 0.56*Math.sin(cycle*Math.PI) + 0.13*Math.sin(seed);
      pose.position.set(across ? along : out, height, across ? out : along);
      pose.rotation.set(garden ? seconds*3 + seed : 0, across ? 0 : Math.PI/2, garden ? seconds + seed : 0.08);
      pose.scale.set(garden ? 0.092 : 0.28, 0.022, garden ? 0.055 : 0.034);
      pose.scale.multiplyScalar(Math.min(1, cycle*9, (1-cycle)*9));
      pose.updateMatrix();
      flecks.setMatrixAt(i, pose.matrix);
    }
    flecks.instanceMatrix.needsUpdate = true;
  };
}
