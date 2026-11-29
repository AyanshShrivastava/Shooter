import * as THREE from 'three';
import { ArenaMapSpec } from '../shared/maps';

export interface UrbanWeatherState {
  /** Normalized 0..1 position inside the dynamic urban weather cycle */
  cyclePhase: number;
  /** Horizontal wind X velocity in m/s */
  windX: number;
  /** Horizontal wind Z velocity in m/s */
  windZ: number;
  /** Soft city mist opacity (0.08..0.22) */
  mistOpacity: number;
  /** Passing sun-shower / light drizzle intensity (0..1) */
  drizzleIntensity: number;
  /** Sunlit dust mote brightness multiplier (0.55..1.0) */
  dustGlow: number;
  /** Multiplier applied to base FogExp2 density for gentle atmospheric breathing */
  fogDensityMultiplier: number;
}

export interface UrbanDustSimulation {
  halfExtent: number;
  dustCount: number;
  dustPos: Float32Array;
  dustBaseSpeed: Float32Array;
  dustPhase: Float32Array;
  wispCount: number;
  wispPos: Float32Array;
  wispPhase: Float32Array;
  wispSpin: Float32Array;
  drizzleCount: number;
  drizzlePos: Float32Array;
  drizzleFallSpeed: Float32Array;
  mistCount: number;
  mistPos: Float32Array;
  mistDrift: Float32Array;
}

export interface UrbanAtmosphereHandle {
  update: (dt: number, elapsedTime: number, scene: THREE.Scene) => void;
  getWeatherState: () => UrbanWeatherState;
  dispose: () => void;
}

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function wrapBoulevardCoord(value: number, min: number, max: number): number {
  const span = max - min;
  if (span <= 0) return min;
  let v = value;
  while (v < min) v += span;
  while (v >= max) v -= span;
  return v;
}

/**
 * Evaluates a smooth, eye-friendly dynamic urban weather cycle for Metro Boulevard:
 * alternates organically between golden-hour breeze with sunlit dust motes and
 * passing light city mist + delicate sun-shower streaks.
 */
export function evaluateUrbanWeatherCycle(elapsedTime: number): UrbanWeatherState {
  const cycleSeconds = 42;
  const cyclePhase = (((elapsedTime % cycleSeconds) + cycleSeconds) % cycleSeconds) / cycleSeconds;
  const theta = cyclePhase * Math.PI * 2;

  // Gusty urban canyon wind along the boulevard
  const windX = 1.65 + Math.sin(elapsedTime * 0.37) * 0.85 + Math.cos(elapsedTime * 0.83) * 0.35;
  const windZ = 0.75 + Math.cos(elapsedTime * 0.29) * 0.65;

  // Smooth bell wave for passing mist & light drizzle (~45% of cycle)
  const showerWave = Math.max(0, Math.sin(theta + 0.15));
  const drizzleIntensity = Math.pow(showerWave, 1.65) * 0.78;
  const mistOpacity = 0.09 + drizzleIntensity * 0.14 + Math.sin(elapsedTime * 0.22) * 0.015;
  const dustGlow = 0.96 - drizzleIntensity * 0.34;
  const fogDensityMultiplier = 0.94 + drizzleIntensity * 0.36;

  return {
    cyclePhase,
    windX,
    windZ,
    mistOpacity: Math.max(0.05, Math.min(0.24, mistOpacity)),
    drizzleIntensity: Math.max(0, Math.min(1, drizzleIntensity)),
    dustGlow: Math.max(0.5, Math.min(1, dustGlow)),
    fogDensityMultiplier,
  };
}

export function createUrbanDustSimulation(halfExtent: number, seed = 2026): UrbanDustSimulation {
  const rand = makeSeededRand(seed);
  const bound = halfExtent * 1.06;

  const dustCount = 220;
  const dustPos = new Float32Array(dustCount * 3);
  const dustBaseSpeed = new Float32Array(dustCount);
  const dustPhase = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (rand() * 2 - 1) * bound;
    dustPos[i * 3 + 1] = 0.6 + rand() * 14.5;
    dustPos[i * 3 + 2] = (rand() * 2 - 1) * bound;
    dustBaseSpeed[i] = 0.45 + rand() * 0.85;
    dustPhase[i] = rand() * Math.PI * 2;
  }

  const wispCount = 42;
  const wispPos = new Float32Array(wispCount * 3);
  const wispPhase = new Float32Array(wispCount);
  const wispSpin = new Float32Array(wispCount * 3);
  for (let i = 0; i < wispCount; i++) {
    wispPos[i * 3] = (rand() * 2 - 1) * bound * 0.92;
    wispPos[i * 3 + 1] = 0.35 + rand() * 5.8;
    wispPos[i * 3 + 2] = (rand() * 2 - 1) * bound * 0.92;
    wispPhase[i] = rand() * Math.PI * 2;
    wispSpin[i * 3] = (rand() - 0.5) * 3.2;
    wispSpin[i * 3 + 1] = (rand() - 0.5) * 3.6;
    wispSpin[i * 3 + 2] = (rand() - 0.5) * 2.8;
  }

  const drizzleCount = 160;
  const drizzlePos = new Float32Array(drizzleCount * 3);
  const drizzleFallSpeed = new Float32Array(drizzleCount);
  for (let i = 0; i < drizzleCount; i++) {
    drizzlePos[i * 3] = (rand() * 2 - 1) * bound;
    drizzlePos[i * 3 + 1] = 0.4 + rand() * 21.0;
    drizzlePos[i * 3 + 2] = (rand() * 2 - 1) * bound;
    drizzleFallSpeed[i] = 13.5 + rand() * 5.5;
  }

  const mistCount = 18;
  const mistPos = new Float32Array(mistCount * 3);
  const mistDrift = new Float32Array(mistCount);
  for (let i = 0; i < mistCount; i++) {
    mistPos[i * 3] = (rand() * 2 - 1) * bound * 0.95;
    mistPos[i * 3 + 1] = 3.2 + rand() * 9.5;
    mistPos[i * 3 + 2] = (rand() * 2 - 1) * bound * 0.95;
    mistDrift[i] = 0.32 + rand() * 0.45;
  }

  return {
    halfExtent,
    dustCount,
    dustPos,
    dustBaseSpeed,
    dustPhase,
    wispCount,
    wispPos,
    wispPhase,
    wispSpin,
    drizzleCount,
    drizzlePos,
    drizzleFallSpeed,
    mistCount,
    mistPos,
    mistDrift,
  };
}

/**
 * Advances all urban atmospheric particle layers in place with zero heap allocations.
 */
export function stepUrbanDustSimulation(
  sim: UrbanDustSimulation,
  dt: number,
  elapsedTime: number,
): UrbanWeatherState {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  const weather = evaluateUrbanWeatherCycle(elapsedTime);
  const bound = sim.halfExtent * 1.06;

  // 1. Floating sunlit dust & urban pollen motes
  for (let i = 0; i < sim.dustCount; i++) {
    const idx = i * 3;
    const speed = sim.dustBaseSpeed[i];
    const phase = sim.dustPhase[i];
    const swirlX = Math.sin(elapsedTime * 0.9 + phase) * 0.42;
    const swirlY = Math.cos(elapsedTime * 1.15 + phase * 1.3) * 0.34 + 0.08;
    const swirlZ = Math.cos(elapsedTime * 0.8 + phase * 0.7) * 0.42;

    sim.dustPos[idx] = wrapBoulevardCoord(
      sim.dustPos[idx] + (weather.windX * 0.52 * speed + swirlX) * safeDt,
      -bound,
      bound,
    );
    sim.dustPos[idx + 1] = wrapBoulevardCoord(
      sim.dustPos[idx + 1] + swirlY * safeDt,
      0.5,
      15.8,
    );
    sim.dustPos[idx + 2] = wrapBoulevardCoord(
      sim.dustPos[idx + 2] + (weather.windZ * 0.52 * speed + swirlZ) * safeDt,
      -bound,
      bound,
    );
  }

  // 2. Wind-swept street wisps (leaves / urban confetti eddies)
  for (let i = 0; i < sim.wispCount; i++) {
    const idx = i * 3;
    const phase = sim.wispPhase[i];
    const gust = 1.0 + 0.45 * Math.sin(elapsedTime * 1.4 + phase);
    const lift = Math.sin(elapsedTime * 2.2 + phase * 1.7) * 0.85;

    sim.wispPos[idx] = wrapBoulevardCoord(
      sim.wispPos[idx] + (weather.windX * 1.35 * gust + Math.cos(elapsedTime + phase) * 0.6) * safeDt,
      -bound * 0.95,
      bound * 0.95,
    );
    sim.wispPos[idx + 1] = wrapBoulevardCoord(
      sim.wispPos[idx + 1] + lift * safeDt,
      0.28,
      6.4,
    );
    sim.wispPos[idx + 2] = wrapBoulevardCoord(
      sim.wispPos[idx + 2] + (weather.windZ * 1.35 * gust + Math.sin(elapsedTime + phase) * 0.6) * safeDt,
      -bound * 0.95,
      bound * 0.95,
    );
  }

  // 3. Passing light urban drizzle / mist streaks
  if (weather.drizzleIntensity > 0.02) {
    for (let i = 0; i < sim.drizzleCount; i++) {
      const idx = i * 3;
      const fall = sim.drizzleFallSpeed[i];
      sim.drizzlePos[idx] = wrapBoulevardCoord(
        sim.drizzlePos[idx] + weather.windX * 0.65 * safeDt,
        -bound,
        bound,
      );
      sim.drizzlePos[idx + 1] = wrapBoulevardCoord(
        sim.drizzlePos[idx + 1] - fall * safeDt,
        0.2,
        22.0,
      );
      sim.drizzlePos[idx + 2] = wrapBoulevardCoord(
        sim.drizzlePos[idx + 2] + weather.windZ * 0.65 * safeDt,
        -bound,
        bound,
      );
    }
  }

  // 4. Slow drifting atmospheric avenue mist puffs
  for (let i = 0; i < sim.mistCount; i++) {
    const idx = i * 3;
    const drift = sim.mistDrift[i];
    sim.mistPos[idx] = wrapBoulevardCoord(
      sim.mistPos[idx] + weather.windX * 0.42 * drift * safeDt,
      -bound * 0.95,
      bound * 0.95,
    );
    sim.mistPos[idx + 2] = wrapBoulevardCoord(
      sim.mistPos[idx + 2] + weather.windZ * 0.42 * drift * safeDt,
      -bound * 0.95,
      bound * 0.95,
    );
  }

  return weather;
}

function createRadialDustTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 250, 235, 1)');
  grad.addColorStop(0.35, 'rgba(255, 240, 200, 0.72)');
  grad.addColorStop(0.7, 'rgba(255, 232, 175, 0.22)');
  grad.addColorStop(1, 'rgba(255, 232, 175, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDrizzleStreakTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(14, 4, 18, 60);
  grad.addColorStop(0, 'rgba(203, 224, 245, 0)');
  grad.addColorStop(0.25, 'rgba(219, 234, 254, 0.58)');
  grad.addColorStop(0.75, 'rgba(191, 219, 254, 0.65)');
  grad.addColorStop(1, 'rgba(191, 219, 254, 0)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(14, 4);
  ctx.lineTo(18, 60);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMistWispTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(226, 232, 240, 0.55)');
  grad.addColorStop(0.45, 'rgba(203, 213, 225, 0.28)');
  grad.addColorStop(0.8, 'rgba(148, 163, 184, 0.08)');
  grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Pre-allocated scratch math objects for zero-GC updates
const _wispPos = new THREE.Vector3();
const _wispEuler = new THREE.Euler();
const _wispQuat = new THREE.Quaternion();
const _wispScale = new THREE.Vector3(1, 1, 1);
const _wispMat4 = new THREE.Matrix4();

/**
 * Builds the multi-layer atmospheric particle system and dynamic weather overlay
 * tailored to 'tilted-boulevard' (Metro Boulevard).
 */
export function buildTiltedBoulevardAtmosphere(
  map: ArenaMapSpec,
  root: THREE.Group,
): UrbanAtmosphereHandle {
  const sim = createUrbanDustSimulation(map.halfExtent);
  const baseFogDensity = map.fogDensity;
  let lastWeather = evaluateUrbanWeatherCycle(0);

  const dustTex = createRadialDustTexture();
  const drizzleTex = createDrizzleStreakTexture();
  const mistTex = createMistWispTexture();

  // 1. Floating sunlit dust & urban pollen motes
  const dustGeo = new THREE.BufferGeometry();
  const dustPosAttr = new THREE.BufferAttribute(sim.dustPos, 3);
  dustPosAttr.setUsage(THREE.DynamicDrawUsage);
  dustGeo.setAttribute('position', dustPosAttr);

  const dustColors = new Float32Array(sim.dustCount * 3);
  const dustColorChoices = [
    new THREE.Color(0xfde68a),
    new THREE.Color(0xfed7aa),
    new THREE.Color(0xe2e8f0),
    new THREE.Color(0xfef3c7),
  ];
  const colorRand = makeSeededRand(771);
  for (let i = 0; i < sim.dustCount; i++) {
    const col = dustColorChoices[Math.floor(colorRand() * dustColorChoices.length)];
    const shade = 0.72 + colorRand() * 0.25;
    dustColors[i * 3] = col.r * shade;
    dustColors[i * 3 + 1] = col.g * shade;
    dustColors[i * 3 + 2] = col.b * shade;
  }
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustColors, 3));

  const dustMat = new THREE.PointsMaterial({
    map: dustTex,
    size: 0.38,
    vertexColors: true,
    transparent: true,
    opacity: 0.66,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  root.add(dustPoints);

  // 2. Wind-swept low-poly urban wisps / street leaves (InstancedMesh)
  const wispGeo = new THREE.PlaneGeometry(0.26, 0.14);
  const wispMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const wispInst = new THREE.InstancedMesh(wispGeo, wispMat, sim.wispCount);
  wispInst.frustumCulled = false;
  const wispPalette = [
    new THREE.Color(0xd97706),
    new THREE.Color(0xb45309),
    new THREE.Color(0x94a3b8),
    new THREE.Color(0xe2e8f0),
    new THREE.Color(0x65a30d),
  ];
  for (let i = 0; i < sim.wispCount; i++) {
    wispInst.setColorAt(i, wispPalette[i % wispPalette.length]);
    _wispPos.set(sim.wispPos[i * 3], sim.wispPos[i * 3 + 1], sim.wispPos[i * 3 + 2]);
    _wispEuler.set(0.3, i * 0.7, 0.2);
    _wispQuat.setFromEuler(_wispEuler);
    _wispMat4.compose(_wispPos, _wispQuat, _wispScale);
    wispInst.setMatrixAt(i, _wispMat4);
  }
  if (wispInst.instanceColor) wispInst.instanceColor.needsUpdate = true;
  wispInst.instanceMatrix.needsUpdate = true;
  root.add(wispInst);

  // 3. Dynamic weather overlay: passing light city drizzle streaks
  const drizzleGeo = new THREE.BufferGeometry();
  const drizzlePosAttr = new THREE.BufferAttribute(sim.drizzlePos, 3);
  drizzlePosAttr.setUsage(THREE.DynamicDrawUsage);
  drizzleGeo.setAttribute('position', drizzlePosAttr);

  const drizzleMat = new THREE.PointsMaterial({
    map: drizzleTex,
    color: 0xcbd5e1,
    size: 1.05,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const drizzlePoints = new THREE.Points(drizzleGeo, drizzleMat);
  drizzlePoints.visible = false;
  drizzlePoints.frustumCulled = false;
  root.add(drizzlePoints);

  // 4. Drifting urban atmospheric mist puffs
  const mistGeo = new THREE.BufferGeometry();
  const mistPosAttr = new THREE.BufferAttribute(sim.mistPos, 3);
  mistPosAttr.setUsage(THREE.DynamicDrawUsage);
  mistGeo.setAttribute('position', mistPosAttr);

  const mistMat = new THREE.PointsMaterial({
    map: mistTex,
    color: 0xcbd5e1,
    size: 15.5,
    transparent: true,
    opacity: lastWeather.mistOpacity,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const mistPoints = new THREE.Points(mistGeo, mistMat);
  mistPoints.frustumCulled = false;
  root.add(mistPoints);

  return {
    update: (dt: number, elapsedTime: number, scene: THREE.Scene) => {
      const weather = stepUrbanDustSimulation(sim, dt, elapsedTime);
      lastWeather = weather;

      dustPosAttr.needsUpdate = true;
      dustMat.opacity = 0.64 * weather.dustGlow;

      for (let i = 0; i < sim.wispCount; i++) {
        const idx = i * 3;
        _wispPos.set(sim.wispPos[idx], sim.wispPos[idx + 1], sim.wispPos[idx + 2]);
        _wispEuler.set(
          elapsedTime * sim.wispSpin[idx] + sim.wispPhase[i],
          elapsedTime * sim.wispSpin[idx + 1],
          elapsedTime * sim.wispSpin[idx + 2],
        );
        _wispQuat.setFromEuler(_wispEuler);
        const s = 0.85 + 0.3 * Math.sin(sim.wispPhase[i]);
        _wispScale.set(s, s, s);
        _wispMat4.compose(_wispPos, _wispQuat, _wispScale);
        wispInst.setMatrixAt(i, _wispMat4);
      }
      wispInst.instanceMatrix.needsUpdate = true;

      if (weather.drizzleIntensity > 0.02) {
        drizzlePoints.visible = true;
        drizzlePosAttr.needsUpdate = true;
        drizzleMat.opacity = 0.42 * weather.drizzleIntensity;
      } else {
        drizzlePoints.visible = false;
        drizzleMat.opacity = 0;
      }

      mistPosAttr.needsUpdate = true;
      mistMat.opacity = weather.mistOpacity;

      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.density = baseFogDensity * weather.fogDensityMultiplier;
      }
    },
    getWeatherState: () => lastWeather,
    dispose: () => {
      root.remove(dustPoints, wispInst, drizzlePoints, mistPoints);
      dustGeo.dispose();
      dustMat.dispose();
      wispGeo.dispose();
      wispMat.dispose();
      drizzleGeo.dispose();
      drizzleMat.dispose();
      mistGeo.dispose();
      mistMat.dispose();
      dustTex.dispose();
      drizzleTex.dispose();
      mistTex.dispose();
    },
  };
}
