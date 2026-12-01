import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ArenaMapSpec, MapBox, MapRamp } from '../shared/maps';
import { MapId } from '../shared/types';
import { assetRegistry } from './assets';
import {
  addCitySkylineBackdrop,
  addDesertHighwayBackdrop,
  addIndustrialFoundryBackdrop,
  addSuburbanTreesBackdrop,
  buildBuildingFacadeAndRoof,
  buildRoadNetworkAndSidewalks,
  buildStreetProps,
  createFacadeAccumulator,
  flushFacadeAccumulator,
} from './streetProps';
import {
  buildTiltedBoulevardAtmosphere,
  UrbanAtmosphereHandle,
} from './atmosphericParticles';
import { getRealSurfaceTextures, preloadRealSurfaceTextures } from './realMaterials';

function createBotanicalClusterGeo(width: number, height: number): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  const configs: Array<{ ry: number; rx: number; rz: number; ty: number; sx: number; sy: number }> = [
    { ry: 0, rx: 0.1, rz: 0.06, ty: 0, sx: 1, sy: 1 },
    { ry: Math.PI / 3, rx: -0.12, rz: -0.05, ty: 0.03 * height, sx: 0.96, sy: 0.98 },
    { ry: -Math.PI / 3, rx: 0.12, rz: 0.05, ty: -0.02 * height, sx: 0.96, sy: 0.98 },
    { ry: 0.52, rx: -Math.PI * 0.34, rz: 0, ty: 0.14 * height, sx: 0.88, sy: 0.86 },
  ];
  for (const cfg of configs) {
    const p = new THREE.PlaneGeometry(width * cfg.sx, height * cfg.sy);
    if (cfg.rx !== 0) p.rotateX(cfg.rx);
    if (cfg.rz !== 0) p.rotateZ(cfg.rz);
    if (cfg.ry !== 0) p.rotateY(cfg.ry);
    if (cfg.ty !== 0) p.translate(0, cfg.ty, 0);
    planes.push(p);
  }
  const merged = mergeGeometries(planes, false);
  planes.forEach((p) => p.dispose());
  return merged;
}

export type PbrSetKey = 'foundry_floor' | 'metal_panel' | 'canyon_sand' | 'arctic_ice';

export interface PbrTextureSet {
  diff: THREE.Texture;
  nor: THREE.Texture;
  rough: THREE.Texture;
}

export interface BuiltArenaScene {
  root: THREE.Group;
  crateMeshes: Map<string, THREE.Object3D>;
  jumpPadRings: THREE.Mesh[];
  radarDishes: THREE.Object3D[];
  ambientMotes: THREE.Points | null;
  tiltedAtmosphere: UrbanAtmosphereHandle | null;
  cloudLayer: THREE.Object3D | null;
  skyMesh: Sky | null;
  relicGroup: THREE.Object3D | null;
  collidableMeshes: THREE.Object3D[];
  /** Lightweight analytical colliders + GLB proxy boxes used for fast bullet/pellet raycasting */
  raycastColliders: THREE.Object3D[];
  dispose: () => void;
}

interface SkyBiomeConfig {
  elevationDeg: number;
  azimuthDeg: number;
  turbidity: number;
  rayleigh: number;
  mieCoefficient: number;
  mieDirectionalG: number;
  cloudCoverage: number;
  cloudDensity: number;
  cloudElevation: number;
}

const SKY_BIOME_PRESETS: Record<MapId, SkyBiomeConfig> = {
  'tilted-boulevard': {
    elevationDeg: 18,
    azimuthDeg: 145,
    turbidity: 6.4,
    rayleigh: 2.1,
    mieCoefficient: 0.0032,
    mieDirectionalG: 0.78,
    cloudCoverage: 0.64,
    cloudDensity: 0.66,
    cloudElevation: 0.42,
  },
  'pleasant-suburbs': {
    elevationDeg: 36,
    azimuthDeg: 142,
    turbidity: 2.8,
    rayleigh: 1.55,
    mieCoefficient: 0.0018,
    mieDirectionalG: 0.7,
    cloudCoverage: 0.38,
    cloudDensity: 0.32,
    cloudElevation: 0.64,
  },
  'dusty-highway': {
    elevationDeg: 24,
    azimuthDeg: 162,
    turbidity: 5.2,
    rayleigh: 2.1,
    mieCoefficient: 0.0024,
    mieDirectionalG: 0.72,
    cloudCoverage: 0.22,
    cloudDensity: 0.28,
    cloudElevation: 0.68,
  },
  'obsidian-foundry': {
    elevationDeg: 15,
    azimuthDeg: 148,
    turbidity: 7.4,
    rayleigh: 2.35,
    mieCoefficient: 0.0035,
    mieDirectionalG: 0.8,
    cloudCoverage: 0.68,
    cloudDensity: 0.7,
    cloudElevation: 0.38,
  },
  'helios-outpost': {
    elevationDeg: 30,
    azimuthDeg: 155,
    turbidity: 4.8,
    rayleigh: 1.8,
    mieCoefficient: 0.002,
    mieDirectionalG: 0.7,
    cloudCoverage: 0.25,
    cloudDensity: 0.3,
    cloudElevation: 0.65,
  },
  'borealis-citadel': {
    elevationDeg: 22,
    azimuthDeg: 130,
    turbidity: 2.4,
    rayleigh: 1.5,
    mieCoefficient: 0.0018,
    mieDirectionalG: 0.72,
    cloudCoverage: 0.35,
    cloudDensity: 0.35,
    cloudElevation: 0.58,
  },
  'estate-garden': {
    elevationDeg: 32,
    azimuthDeg: 140,
    turbidity: 3.0,
    rayleigh: 1.65,
    mieCoefficient: 0.0018,
    mieDirectionalG: 0.68,
    cloudCoverage: 0.38,
    cloudDensity: 0.32,
    cloudElevation: 0.62,
  },
  'safehouse-manor': {
    elevationDeg: 14,
    azimuthDeg: 165,
    turbidity: 5.8,
    rayleigh: 2.5,
    mieCoefficient: 0.0024,
    mieDirectionalG: 0.72,
    cloudCoverage: 0.44,
    cloudDensity: 0.42,
    cloudElevation: 0.5,
  },
  'neon-rooftop': {
    elevationDeg: 2.2,
    azimuthDeg: 175,
    turbidity: 8.5,
    rayleigh: 3.1,
    mieCoefficient: 0.0035,
    mieDirectionalG: 0.76,
    cloudCoverage: 0.32,
    cloudDensity: 0.55,
    cloudElevation: 0.45,
  },
  'oasis-temple': {
    elevationDeg: 28,
    azimuthDeg: 160,
    turbidity: 4.8,
    rayleigh: 1.85,
    mieCoefficient: 0.0022,
    mieDirectionalG: 0.7,
    cloudCoverage: 0.2,
    cloudDensity: 0.25,
    cloudElevation: 0.7,
  },
  'cyber-harbor': {
    elevationDeg: 24,
    azimuthDeg: 135,
    turbidity: 3.6,
    rayleigh: 1.75,
    mieCoefficient: 0.002,
    mieDirectionalG: 0.7,
    cloudCoverage: 0.45,
    cloudDensity: 0.38,
    cloudElevation: 0.6,
  },
  'zen-pagoda': {
    elevationDeg: 16,
    azimuthDeg: 150,
    turbidity: 5.2,
    rayleigh: 2.3,
    mieCoefficient: 0.0022,
    mieDirectionalG: 0.72,
    cloudCoverage: 0.36,
    cloudDensity: 0.34,
    cloudElevation: 0.56,
  },
};

const pbrTextureCache = new Map<PbrSetKey, PbrTextureSet>();
let pbrPreloadPromise: Promise<void> | null = null;
const textureLoader = new THREE.TextureLoader();

function loadSinglePbrTexture(
  url: string,
  colorSpace: THREE.ColorSpace,
  maxAniso: number,
): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    textureLoader.load(
      url,
      (tex) => {
        tex.colorSpace = colorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = Math.min(8, maxAniso);
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      (err) => reject(err),
    );
  });
}

/**
 * Preloads all 1K PBR texture sets (diff, nor, rough) from /public/textures/ into cache.
 */
export function preloadPbrTextures(renderer: THREE.WebGLRenderer): Promise<void> {
  if (pbrPreloadPromise) return pbrPreloadPromise;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const keys: PbrSetKey[] = ['foundry_floor', 'metal_panel', 'canyon_sand', 'arctic_ice'];

  pbrPreloadPromise = Promise.all([
    preloadRealSurfaceTextures(renderer),
    ...keys.map(async (key) => {
      try {
        const [diff, nor, rough] = await Promise.all([
          loadSinglePbrTexture(`/textures/${key}/diff.jpg`, THREE.SRGBColorSpace, maxAniso),
          loadSinglePbrTexture(`/textures/${key}/nor.jpg`, THREE.NoColorSpace, maxAniso),
          loadSinglePbrTexture(`/textures/${key}/rough.jpg`, THREE.NoColorSpace, maxAniso),
        ]);
        pbrTextureCache.set(key, { diff, nor, rough });
      } catch {
        // Fallback procedural materials remain active if offline/unavailable
      }
    }),
  ]).then(() => undefined);

  return pbrPreloadPromise;
}

export function getCachedPbrSet(key: PbrSetKey): PbrTextureSet | null {
  return pbrTextureCache.get(key) ?? null;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Scales UVs of a PlaneGeometry in world meters so shared PBR textures tile crisply without stretching.
 */
function scalePlaneUVs(geo: THREE.BufferGeometry, width: number, depth: number, tileSize: number): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  const su = width / tileSize;
  const sv = depth / tileSize;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  uv.needsUpdate = true;
}

/**
 * Scales non-indexed RoundedBoxGeometry face UVs by real world dimensions (w, h, d) / tileSize
 * so bricks, metal panels, ice, and sandstone tile consistently on every face.
 */
function scaleRoundedBoxUVs(
  geo: THREE.BufferGeometry,
  width: number,
  height: number,
  depth: number,
  tileSize: number,
): void {
  const uv = geo.attributes.uv;
  if (!uv) return;
  const vertsPerFace = Math.floor(uv.count / 6);
  if (vertsPerFace <= 0) return;

  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / vertsPerFace);
    let uScale = width / tileSize;
    let vScale = height / tileSize;
    if (face === 0 || face === 1) {
      // +X / -X faces
      uScale = depth / tileSize;
      vScale = height / tileSize;
    } else if (face === 2 || face === 3) {
      // +Y / -Y faces
      uScale = width / tileSize;
      vScale = depth / tileSize;
    }
    uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
  }
  uv.needsUpdate = true;
}

function createBeveledBoxGeometry(
  w: number,
  h: number,
  d: number,
  radius = 0.09,
  tileSize = 3.2,
): RoundedBoxGeometry {
  const safeRadius = Math.min(w * 0.22, h * 0.22, d * 0.22, radius);
  const geo = new RoundedBoxGeometry(w, h, d, 2, safeRadius);
  scaleRoundedBoxUVs(geo, w, h, d, tileSize);
  return geo;
}

function createStylizedBiomeFloorColor(
  map: ArenaMapSpec,
  renderer: THREE.WebGLRenderer,
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(map.id.length * 97 + 13);

  const baseHex =
    map.id === 'estate-garden' || map.id === 'pleasant-suburbs'
      ? '#44632c'
      : map.id === 'safehouse-manor'
        ? '#5b3922'
        : map.id === 'tilted-boulevard'
          ? '#6f7782'
          : map.id === 'zen-pagoda'
            ? '#7c8288'
            : '#3d4551';

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic mottling instead of artificial checkerboard blocks
  for (let i = 0; i < 600; i++) {
    const shade = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillStyle = shade;
    ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 8, 2 + rand() * 8);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function createContactAoTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.14, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
  grad.addColorStop(0.62, 'rgba(0, 0, 0, 0.2)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function computeSunDirection(cfg: SkyBiomeConfig): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - cfg.elevationDeg);
  const theta = THREE.MathUtils.degToRad(cfg.azimuthDeg);
  return new THREE.Vector3().setFromSphericalCoords(1, phi, theta).normalize();
}

function createConfiguredSky(mapId: MapId, showSunDisc: boolean): { sky: Sky; sunDir: THREE.Vector3 } {
  const cfg = SKY_BIOME_PRESETS[mapId] ?? SKY_BIOME_PRESETS['obsidian-foundry'];
  const sunDir = computeSunDirection(cfg);
  const sky = new Sky();
  sky.scale.setScalar(320);
  const u = sky.material.uniforms;
  u['turbidity'].value = cfg.turbidity;
  u['rayleigh'].value = cfg.rayleigh;
  u['mieCoefficient'].value = cfg.mieCoefficient;
  u['mieDirectionalG'].value = cfg.mieDirectionalG;
  u['sunPosition'].value.copy(sunDir).multiplyScalar(400000);
  u['cloudCoverage'].value = cfg.cloudCoverage;
  u['cloudDensity'].value = cfg.cloudDensity;
  u['cloudElevation'].value = cfg.cloudElevation;
  u['showSunDisc'].value = 0;
  return { sky, sunDir };
}

/**
 * Generates smooth rolling terrain surrounding the combat arena with natural elevation bands.
 */
function createLowPolyOuterTerrain(map: ArenaMapSpec): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(460, 460, 72, 72);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const randSeed =
    map.id === 'helios-outpost'
      ? 37
      : map.id === 'borealis-citadel'
        ? 73
        : map.id === 'estate-garden'
          ? 59
          : map.id === 'safehouse-manor'
            ? 89
            : map.id === 'cyber-harbor'
              ? 107
              : map.id === 'zen-pagoda'
                ? 131
                : 19;

  const palettes: Record<MapId, [string, string, string]> = {
    'tilted-boulevard': ['#3c4b39', '#4f5d6b', '#677483'],
    'pleasant-suburbs': ['#324d24', '#42662b', '#567a36'],
    'dusty-highway': ['#8e5534', '#a86942', '#c5895d'],
    'obsidian-foundry': ['#222731', '#343c4a', '#4c5566'],
    'helios-outpost': ['#9b5c34', '#b87042', '#d69767'],
    'borealis-citadel': ['#5b728f', '#89a3bf', '#dce8f5'],
    'estate-garden': ['#2f4d20', '#41682a', '#5f873c'],
    'safehouse-manor': ['#2f2b26', '#4a4339', '#6e523a'],
    'neon-rooftop': ['#020617', '#0f172a', '#1e293b'],
    'oasis-temple': ['#9f5f24', '#bd7a35', '#d9a45f'],
    'cyber-harbor': ['#0c2d48', '#144266', '#28648f'],
    'zen-pagoda': ['#3f2c24', '#693c28', '#995335'],
  };
  const [lowHex, midHex, peakHex] = palettes[map.id] ?? palettes['obsidian-foundry'];
  const lowCol = new THREE.Color(lowHex);
  const midCol = new THREE.Color(midHex);
  const peakCol = new THREE.Color(peakHex);
  const cTmp = new THREE.Color();

  const heightAt = (x: number, z: number) => {
    const edgeDist = Math.max(Math.abs(x), Math.abs(z)) - (map.halfExtent + 3.5);
    if (edgeDist <= 0) return -0.04;
    if (map.id === 'cyber-harbor') {
      if (edgeDist < 28) return -1.8;
      const farDist = edgeDist - 28;
      const wave = Math.sin(x * 0.04 + randSeed) * Math.cos(z * 0.04) * 3.5;
      return -1.2 + Math.min(1, farDist / 24) * Math.max(0, farDist * 0.1 + wave + 2.5);
    }
    const blend = Math.min(1, edgeDist / 28);
    const wave =
      Math.sin(x * 0.055 + randSeed) * Math.cos(z * 0.05 + randSeed * 0.5) * 6.0 +
      Math.sin((x + z) * 0.032) * 4.8 +
      Math.cos((x - z) * 0.085) * 1.9;
    const ridge = Math.max(0, edgeDist * 0.13 + wave + 3.0);
    return -0.04 + blend * ridge;
  };

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const vy = heightAt(vx, vz);
    pos.setY(i, vy);

    const hNorm = Math.max(0, Math.min(1, (vy + 1.5) / 24));
    if (hNorm < 0.45) {
      cTmp.copy(lowCol).lerp(midCol, hNorm / 0.45);
    } else {
      cTmp.copy(midCol).lerp(peakCol, (hNorm - 0.45) / 0.55);
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  scalePlaneUVs(geo, 460, 460, 14);
  geo.computeVertexNormals();
  return geo;
}

function createDisplacedCliffGeometry(seed: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 18, 12);
  const pos = geo.attributes.position;
  const rand = seededRand(seed);
  const phaseA = rand() * 6.28;
  const phaseB = rand() * 6.28;

  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);
    if (vy < -0.25) vy = -0.3;
    const n =
      Math.sin(vx * 3.1 + phaseA) * Math.cos(vz * 2.9 + phaseB) * 0.22 +
      Math.sin((vx + vy) * 5.2 + phaseB) * 0.1;
    const scaleXZ = 1.0 + n - Math.max(0, vy) * 0.26;
    vx *= scaleXZ;
    vz *= scaleXZ;
    vy = vy * 1.15 + Math.abs(n) * 0.32;
    pos.setXYZ(i, vx, vy, vz);
  }
  geo.computeVertexNormals();
  return geo;
}

function createRampMesh(ramp: MapRamp, mat: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  const rise = ramp.yHigh - ramp.yLow;
  const run = ramp.riseDir === '+x' || ramp.riseDir === '-x' ? ramp.w : ramp.d;
  const depth = ramp.riseDir === '+x' || ramp.riseDir === '-x' ? ramp.d : ramp.w;

  shape.moveTo(-run * 0.5, 0);
  shape.lineTo(run * 0.5, 0);
  shape.lineTo(run * 0.5, rise);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -depth * 0.5);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(ramp.x, ramp.yLow, ramp.z);
  if (ramp.riseDir === '-x') mesh.rotation.y = Math.PI;
  else if (ramp.riseDir === '+z') mesh.rotation.y = -Math.PI / 2;
  else if (ramp.riseDir === '-z') mesh.rotation.y = Math.PI / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Generates a physically-aligned PMREM environment cubemap from Sky.js + ground hemisphere
 * so beveled low-poly surfaces and metallic weapons reflect authentic horizon & sky gradients.
 */
export function setupSceneEnvironment(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  map?: ArenaMapSpec,
): () => void {
  const envScene = new THREE.Scene();
  const mapId: MapId = map?.id ?? 'obsidian-foundry';

  const { sky } = createConfiguredSky(mapId, false);
  envScene.add(sky);

  // Warm/cool ground bounce cap below horizon so undersides don't turn pitch-black in reflections
  const groundGeo = new THREE.SphereGeometry(200, 16, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  const groundMat = new THREE.MeshBasicMaterial({
    color: map?.hemiGroundColor ?? '#3b2e26',
    side: THREE.BackSide,
  });
  const groundBowl = new THREE.Mesh(groundGeo, groundMat);
  envScene.add(groundBowl);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(envScene, 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.56;

  pmrem.dispose();
  sky.geometry.dispose();
  sky.material.dispose();
  groundGeo.dispose();
  groundMat.dispose();

  return () => {
    envTex.dispose();
  };
}

interface BatchTransform {
  px: number;
  py: number;
  pz: number;
  sx: number;
  sy: number;
  sz: number;
  rx?: number;
  ry?: number;
  rz?: number;
}

interface ArchBatchAccumulator {
  trimBoxes: BatchTransform[];
  darkBoxes: BatchTransform[];
  steelBoxes: BatchTransform[];
  stanchions: BatchTransform[];
  aoPlanes: BatchTransform[];
  paverBoxes: BatchTransform[];
}

function flushBoxBatch(
  transforms: BatchTransform[],
  mat: THREE.Material,
  root: THREE.Group,
  disposables: Array<{ dispose: () => void }>,
  castShadow: boolean,
  receiveShadow: boolean,
): void {
  if (transforms.length === 0) return;
  const geo = createBeveledBoxGeometry(1, 1, 1, 0.06, 2.0);
  const inst = new THREE.InstancedMesh(geo, mat, transforms.length);
  inst.castShadow = castShadow;
  inst.receiveShadow = receiveShadow;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < transforms.length; i++) {
    const t = transforms[i];
    dummy.position.set(t.px, t.py, t.pz);
    dummy.rotation.set(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0);
    dummy.scale.set(t.sx, t.sy, t.sz);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.computeBoundingSphere();
  root.add(inst);
  disposables.push(geo);
}

function addArchitecturalDetail(
  b: MapBox,
  mapId: MapId,
  root: THREE.Group,
  radarDishes: THREE.Object3D[],
  disposables: Array<{ dispose: () => void }>,
  batches: ArchBatchAccumulator,
  steelMat: THREE.Material,
  trimMat: THREE.Material,
  containerMat: THREE.Material,
  darkMat: THREE.Material,
  accentColor: string,
): void {
  const isRealisticYard =
    mapId === 'obsidian-foundry' ||
    mapId === 'tilted-boulevard' ||
    mapId === 'pleasant-suburbs' ||
    mapId === 'dusty-highway' ||
    mapId === 'safehouse-manor';

  if (b.y <= 0.05) {
    batches.aoPlanes.push({ px: b.x, py: 0.014, pz: b.z, sx: b.w + 2.8, sy: 1, sz: b.d + 2.8 });
  }

  if ((b.kind === 'core' || b.kind === 'tower') && !b.facade) {
    const plinthRadius = Math.max(b.w, b.d) * 0.72;
    const plinthGeo = new THREE.CylinderGeometry(plinthRadius * 0.92, plinthRadius, 0.44, 8);
    const plinth = new THREE.Mesh(plinthGeo, darkMat);
    plinth.position.set(b.x, b.y + 0.22, b.z);
    plinth.rotation.y = Math.PI / 8;
    plinth.receiveShadow = true;
    root.add(plinth);
    disposables.push(plinthGeo);
  }

  if (b.kind === 'core') {
    if (!isRealisticYard) {
      batches.trimBoxes.push({ px: b.x, py: b.y + b.h - 0.16, pz: b.z, sx: b.w + 0.22, sy: 0.18, sz: b.d + 0.22 });
    }

    const corners: Array<[number, number]> = [
      [-b.w * 0.5, -b.d * 0.5],
      [b.w * 0.5, -b.d * 0.5],
      [-b.w * 0.5, b.d * 0.5],
      [b.w * 0.5, b.d * 0.5],
    ];
    for (const [ox, oz] of corners) {
      batches.stanchions.push({ px: b.x + ox, py: b.y + b.h * 0.5, pz: b.z + oz, sx: 0.34, sy: b.h, sz: 0.34 });
    }

    const beacon = new THREE.PointLight(accentColor, isRealisticYard ? 1.0 : 2.2, isRealisticYard ? 14 : 20, 1.6);
    beacon.position.set(b.x, b.y + b.h + 1.6, b.z);
    root.add(beacon);

    if (b.id === 'fountain-base' || b.id === 'sunken-pool-curb') {
      const waterGeo =
        b.id === 'fountain-base'
          ? new THREE.CylinderGeometry(b.w * 0.44, b.w * 0.44, 0.08, 16)
          : new THREE.PlaneGeometry(b.w * 0.9, b.d * 0.85);
      if (b.id !== 'fountain-base') waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.08,
        metalness: 0.68,
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.set(b.x, b.y + b.h + 0.02, b.z);
      root.add(waterMesh);
      disposables.push(waterGeo, waterMat);
    }
  } else if (b.kind === 'bridge') {
    if (b.roofStyle !== 'canopy') {
      batches.steelBoxes.push({ px: b.x, py: b.y + b.h - 0.08, pz: b.z, sx: b.w + 0.3, sy: 0.22, sz: b.d + 0.3 });
      if (!b.facade && !isRealisticYard) {
        batches.trimBoxes.push({ px: b.x, py: b.y + b.h - 0.23, pz: b.z, sx: b.w + 0.34, sy: 0.08, sz: b.d + 0.34 });
      }
    }

    if (b.id === 'gazebo-platform') {
      const colGeo = new THREE.CylinderGeometry(0.24, 0.32, 4.4, 12);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const col = new THREE.Mesh(colGeo, steelMat);
        col.position.set(b.x + Math.cos(a) * 5.8, b.y + b.h + 2.2, b.z + Math.sin(a) * 5.8);
        col.castShadow = true;
        root.add(col);
      }
      const roofGeo = new THREE.ConeGeometry(b.w * 0.58, 3.4, 12);
      const roofMat = new THREE.MeshStandardMaterial({
        color: 0x0f766e,
        roughness: 0.68,
        metalness: 0.22,
      });
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.set(b.x, b.y + b.h + 4.4 + 1.7, b.z);
      roof.castShadow = true;
      root.add(roof);
      disposables.push(colGeo, roofGeo, roofMat);
    } else {
      const corners: Array<[number, number]> = [
        [-b.w * 0.5 + 0.22, -b.d * 0.5 + 0.22],
        [b.w * 0.5 - 0.22, -b.d * 0.5 + 0.22],
        [-b.w * 0.5 + 0.22, b.d * 0.5 - 0.22],
        [b.w * 0.5 - 0.22, b.d * 0.5 - 0.22],
      ];
      for (const [ox, oz] of corners) {
        batches.stanchions.push({ px: b.x + ox, py: b.y + (b.h + 0.9) * 0.5, pz: b.z + oz, sx: 0.22, sy: b.h + 0.9, sz: 0.22 });
      }
      // Horizontal safety handrails along long bridge edges
      const railY = b.y + b.h + 0.78;
      if (b.w >= b.d) {
        batches.steelBoxes.push({ px: b.x, py: railY, pz: b.z - b.d * 0.5 + 0.22, sx: b.w - 0.35, sy: 0.1, sz: 0.1 });
        batches.steelBoxes.push({ px: b.x, py: railY, pz: b.z + b.d * 0.5 - 0.22, sx: b.w - 0.35, sy: 0.1, sz: 0.1 });
      } else {
        batches.steelBoxes.push({ px: b.x - b.w * 0.5 + 0.22, py: railY, pz: b.z, sx: 0.1, sy: 0.1, sz: b.d - 0.35 });
        batches.steelBoxes.push({ px: b.x + b.w * 0.5 - 0.22, py: railY, pz: b.z, sx: 0.1, sy: 0.1, sz: b.d - 0.35 });
      }
    }
  } else if (b.kind === 'tower') {
    if (b.id === 'chimney-stack') {
      const hearth = new THREE.PointLight(0xf97316, 2.4, 15, 1.5);
      hearth.position.set(b.x, b.y + 1.6, b.z + 2.4);
      root.add(hearth);
    }
    if (!b.facade) {
      batches.darkBoxes.push({ px: b.x, py: b.y + b.h * 0.52, pz: b.z, sx: b.w + 0.18, sy: 0.28, sz: b.d + 0.18 });
      batches.trimBoxes.push({ px: b.x, py: b.y + b.h - 0.3, pz: b.z, sx: (b.w + 0.18) * 1.03, sy: 0.14, sz: (b.d + 0.18) * 1.03 });

      const towerCorners: Array<[number, number]> = [
        [-b.w * 0.48, -b.d * 0.48],
        [b.w * 0.48, -b.d * 0.48],
        [-b.w * 0.48, b.d * 0.48],
        [b.w * 0.48, b.d * 0.48],
      ];
      for (const [ox, oz] of towerCorners) {
        batches.stanchions.push({ px: b.x + ox, py: b.y + b.h * 0.5, pz: b.z + oz, sx: 0.28, sy: b.h, sz: 0.28 });
      }
    }

    if (mapId === 'zen-pagoda') {
      // Multi-tier flared pagoda eaves + finial spire
      const eaveRadius = Math.max(b.w, b.d) * 0.88;
      const eaveMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.68,
        metalness: 0.24,
      });
      const tier1Geo = new THREE.ConeGeometry(eaveRadius, 1.15, 4);
      const tier1 = new THREE.Mesh(tier1Geo, eaveMat);
      tier1.rotation.y = Math.PI / 4;
      tier1.position.set(b.x, b.y + b.h + 0.48, b.z);
      tier1.castShadow = true;

      const tier2Geo = new THREE.ConeGeometry(eaveRadius * 0.68, 1.1, 4);
      const tier2 = new THREE.Mesh(tier2Geo, eaveMat);
      tier2.rotation.y = Math.PI / 4;
      tier2.position.set(b.x, b.y + b.h + 1.45, b.z);
      tier2.castShadow = true;

      const spireGeo = new THREE.CylinderGeometry(0.05, 0.12, 1.5, 10);
      const spire = new THREE.Mesh(spireGeo, trimMat);
      spire.position.set(b.x, b.y + b.h + 2.4, b.z);

      root.add(tier1, tier2, spire);
      disposables.push(eaveMat, tier1Geo, tier2Geo, spireGeo);
    } else if (mapId === 'safehouse-manor' || mapId === 'estate-garden') {
      // Pitched slate/terracotta architectural hip roof + warm window trim band
      const hipMat = new THREE.MeshStandardMaterial({
        color: mapId === 'estate-garden' ? 0x1e4d3b : 0x3f2e26,
        roughness: 0.78,
        metalness: 0.1,
      });
      const roofGeo = new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.82, 1.9, 4);
      const roof = new THREE.Mesh(roofGeo, hipMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(b.x, b.y + b.h + 0.92, b.z);
      roof.castShadow = true;
      root.add(roof);
      disposables.push(hipMat, roofGeo);
    } else if (mapId === 'helios-outpost' || mapId === 'oasis-temple') {
      // Stepped sandstone cap + obelisk spire
      batches.steelBoxes.push({ px: b.x, py: b.y + b.h + 0.25, pz: b.z, sx: b.w * 0.78, sy: 0.48, sz: b.d * 0.78 });
      const obeliskGeo = new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.34, 1.85, 4);
      const obelisk = new THREE.Mesh(obeliskGeo, trimMat);
      obelisk.rotation.y = Math.PI / 4;
      obelisk.position.set(b.x, b.y + b.h + 1.35, b.z);
      root.add(obelisk);
      disposables.push(obeliskGeo);
    } else if (!b.roofStyle) {
      const roofGeo = new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.72, 1.35, 4);
      const roof = new THREE.Mesh(roofGeo, steelMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(b.x, b.y + b.h + 0.67, b.z);
      roof.castShadow = true;

      const mastGeo = new THREE.CylinderGeometry(0.07, 0.13, 2.1, 6);
      const mast = new THREE.Mesh(mastGeo, steelMat);
      mast.position.set(b.x, b.y + b.h + 1.9, b.z);

      const dishPivot = new THREE.Group();
      dishPivot.position.set(b.x, b.y + b.h + 2.85, b.z);
      const dishBarGeo = new THREE.BoxGeometry(1.55, 0.24, 0.14);
      const dishBar = new THREE.Mesh(dishBarGeo, steelMat);
      const dishTipGeo = new THREE.OctahedronGeometry(0.18, 0);
      const dishTip = new THREE.Mesh(dishTipGeo, trimMat);
      dishTip.position.y = 0.26;
      dishPivot.add(dishBar, dishTip);
      radarDishes.push(dishPivot);

      root.add(roof, mast, dishPivot);
      disposables.push(roofGeo, mastGeo, dishBarGeo, dishTipGeo);
    }
  } else if (b.kind === 'cover' && !b.facade) {
    if (!isRealisticYard) {
      const shellGeo = createBeveledBoxGeometry(b.w + 0.06, b.h - 0.22, b.d + 0.06, 0.08, 2.6);
      const shell = new THREE.Mesh(shellGeo, containerMat);
      shell.position.set(b.x, b.y + b.h * 0.5, b.z);
      shell.castShadow = true;
      shell.receiveShadow = true;
      root.add(shell);
      disposables.push(shellGeo);

      batches.darkBoxes.push({ px: b.x, py: b.y + b.h - 0.06, pz: b.z, sx: b.w + 0.16, sy: 0.18, sz: b.d + 0.16 });
      batches.trimBoxes.push({ px: b.x, py: b.y + 0.34, pz: b.z, sx: b.w + 0.1, sy: 0.08, sz: b.d + 0.1 });
    }
  }
}

function addBiomeLowPolyScenery(
  map: ArenaMapSpec,
  root: THREE.Group,
  renderer: THREE.WebGLRenderer,
  disposables: Array<{ dispose: () => void }>,
  accentColor: string,
): void {
  const rand = seededRand(map.id.length * 409 + 17);
  const dummy = new THREE.Object3D();
  const surfaces = getRealSurfaceTextures(renderer);

  if (map.id === 'borealis-citadel') {
    const count = 34;
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.45, 2.6, 10);
    const trunkMat = new THREE.MeshStandardMaterial({ map: surfaces.barkDiff, color: 0x8a6d56, roughness: 0.92 });
    const foliageGeo = new THREE.ConeGeometry(2.1, 4.6, 12);
    const foliageMat = new THREE.MeshStandardMaterial({ map: surfaces.foliageLeafDiff, color: 0x3f7064, roughness: 0.86 });
    const snowCapGeo = new THREE.ConeGeometry(1.45, 2.2, 12);
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const leaves = new THREE.InstancedMesh(foliageGeo, foliageMat, count);
    const snows = new THREE.InstancedMesh(snowCapGeo, snowMat, count);
    const tint = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.14;
      const dist = map.halfExtent + 9 + rand() * 24;
      const px = Math.cos(angle) * dist;
      const pz = Math.sin(angle) * dist;
      const s = 0.85 + rand() * 0.7;

      dummy.position.set(px, 1.2 * s, pz);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 4.1 * s, pz);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
      tint.setHex(0x8bbab0).offsetHSL((rand() - 0.5) * 0.04, 0, (rand() - 0.5) * 0.08);
      leaves.setColorAt(i, tint);

      dummy.position.set(px, 5.7 * s, pz);
      dummy.updateMatrix();
      snows.setMatrixAt(i, dummy.matrix);
    }
    trunks.computeBoundingSphere();
    leaves.computeBoundingSphere();
    snows.computeBoundingSphere();
    root.add(trunks, leaves, snows);
    disposables.push(trunkGeo, trunkMat, foliageGeo, foliageMat, snowCapGeo, snowMat);
  } else if (map.id === 'helios-outpost') {
    const count = 28;
    const mesaGeo = new THREE.CylinderGeometry(1.8, 3.6, 7.5, 14);
    const mesaMat = new THREE.MeshStandardMaterial({ color: 0xb9683a, roughness: 0.92 });
    const mesas = new THREE.InstancedMesh(mesaGeo, mesaMat, count);
    const tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.18;
      const dist = map.halfExtent + 10 + rand() * 26;
      const sx = 0.9 + rand() * 1.4;
      const sy = 0.7 + rand() * 1.8;
      dummy.position.set(Math.cos(angle) * dist, 3.2 * sy, Math.sin(angle) * dist);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(sx, sy, sx * (0.8 + rand() * 0.4));
      dummy.updateMatrix();
      mesas.setMatrixAt(i, dummy.matrix);
      tint.setHex(0xb9683a).offsetHSL(0, 0, (rand() - 0.5) * 0.12);
      mesas.setColorAt(i, tint);
    }
    mesas.computeBoundingSphere();
    root.add(mesas);
    disposables.push(mesaGeo, mesaMat);
  } else if (map.id === 'estate-garden') {
    const treeCount = 30;
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 2.2, 10);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: surfaces.barkDiff,
      normalMap: surfaces.barkNor,
      normalScale: new THREE.Vector2(1.3, 1.3),
      color: 0x8a6d56,
      roughness: 0.92,
    });
    const cypressGeo = new THREE.ConeGeometry(1.35, 6.2, 12);
    const cypressMat = new THREE.MeshStandardMaterial({ map: surfaces.foliageLeafDiff, color: 0x3b6e4a, roughness: 0.86 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const foliage = new THREE.InstancedMesh(cypressGeo, cypressMat, treeCount);
    const tint = new THREE.Color();
    for (let i = 0; i < treeCount; i++) {
      const angle = (i / treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.16;
      const dist = map.halfExtent + 8 + rand() * 22;
      const s = 0.85 + rand() * 0.65;
      dummy.position.set(Math.cos(angle) * dist, 1.1 * s, Math.sin(angle) * dist);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(angle) * dist, 4.2 * s, Math.sin(angle) * dist);
      dummy.updateMatrix();
      foliage.setMatrixAt(i, dummy.matrix);
      tint.setHex(0x6b9e78).offsetHSL((rand() - 0.5) * 0.05, 0, (rand() - 0.5) * 0.08);
      foliage.setColorAt(i, tint);
    }
    trunks.computeBoundingSphere();
    foliage.computeBoundingSphere();
    root.add(trunks, foliage);
    disposables.push(trunkGeo, trunkMat, cypressGeo, cypressMat);

    const bushCount = 36;
    const bushGeo = createBotanicalClusterGeo(1.75, 1.65);
    const bushMat = new THREE.MeshStandardMaterial({
      map: surfaces.foliageCardDiff,
      normalMap: surfaces.foliageCardNor,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: surfaces.foliageCardRough,
      color: 0xffffff,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.68,
    });
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    const bushColors = [0xf4fae4, 0xdcedb4, 0xfb7185, 0xfbbf24, 0x9bd464, 0xe8f5ca];
    for (let i = 0; i < bushCount; i++) {
      const angle = (i / bushCount) * Math.PI * 2;
      const dist = map.halfExtent + 4 + rand() * 12;
      const bs = 0.78 + rand() * 0.62;
      dummy.position.set(Math.cos(angle) * dist, 0.72 * bs, Math.sin(angle) * dist);
      dummy.rotation.set((rand() - 0.5) * 0.18, rand() * Math.PI, (rand() - 0.5) * 0.18);
      dummy.scale.set(bs, bs, bs);
      dummy.updateMatrix();
      bushes.setMatrixAt(i, dummy.matrix);
      bushes.setColorAt(i, tint.setHex(bushColors[i % bushColors.length]));
    }
    bushes.computeBoundingSphere();
    root.add(bushes);
    disposables.push(bushGeo, bushMat);
  } else if (map.id === 'safehouse-manor') {
    const count = 32;
    const trunkGeo = new THREE.CylinderGeometry(0.3, 0.45, 2.5, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9, flatShading: true });
    const spruceGeo = new THREE.ConeGeometry(2.3, 4.4, 6);
    const spruceMat = new THREE.MeshStandardMaterial({ color: 0x1e3a2f, roughness: 0.85, flatShading: true });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const spruces = new THREE.InstancedMesh(spruceGeo, spruceMat, count);
    const tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.15;
      const dist = map.halfExtent + 8 + rand() * 24;
      const s = 0.9 + rand() * 0.7;
      dummy.position.set(Math.cos(angle) * dist, 1.2 * s, Math.sin(angle) * dist);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(angle) * dist, 3.8 * s, Math.sin(angle) * dist);
      dummy.updateMatrix();
      spruces.setMatrixAt(i, dummy.matrix);
      tint.setHex(0x1e3a2f).offsetHSL(0, 0, (rand() - 0.5) * 0.1);
      spruces.setColorAt(i, tint);
    }
    trunks.computeBoundingSphere();
    spruces.computeBoundingSphere();
    root.add(trunks, spruces);
    disposables.push(trunkGeo, trunkMat, spruceGeo, spruceMat);

    const cabinCount = 10;
    const cabinGeo = createBeveledBoxGeometry(4.2, 2.8, 5.2, 0.15, 2.5);
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8, flatShading: true });
    const cabinRoofGeo = new THREE.ConeGeometry(3.7, 2.1, 4);
    const cabinRoofMat = new THREE.MeshStandardMaterial({ color: 0x332721, roughness: 0.82, flatShading: true });
    const cabins = new THREE.InstancedMesh(cabinGeo, cabinMat, cabinCount);
    const cabinRoofs = new THREE.InstancedMesh(cabinRoofGeo, cabinRoofMat, cabinCount);
    for (let i = 0; i < cabinCount; i++) {
      const angle = (i / cabinCount) * Math.PI * 2 + 0.3;
      const dist = map.halfExtent + 28 + (i % 3) * 12;
      const sc = 1.2 + rand() * 0.5;
      const cy = 3.5 + (i % 4) * 2;
      dummy.position.set(Math.cos(angle) * dist, cy, Math.sin(angle) * dist);
      dummy.rotation.set(0, angle + Math.PI / 2, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      cabins.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(angle) * dist, cy + 2.35 * sc, Math.sin(angle) * dist);
      dummy.rotation.set(0, angle + Math.PI / 4, 0);
      dummy.updateMatrix();
      cabinRoofs.setMatrixAt(i, dummy.matrix);
    }
    cabins.computeBoundingSphere();
    cabinRoofs.computeBoundingSphere();
    root.add(cabins, cabinRoofs);
    disposables.push(cabinGeo, cabinMat, cabinRoofGeo, cabinRoofMat);
  } else if (map.id === 'neon-rooftop') {
    const towerCount = 32;
    const towerGeo = createBeveledBoxGeometry(12, 60, 12, 0.35, 6);
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.72,
      metalness: 0.45,
      flatShading: true,
    });
    const antennaGeo = new THREE.CylinderGeometry(0.15, 0.3, 14, 4);
    const antennaMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.2,
      roughness: 0.2,
      metalness: 0.5,
      flatShading: true,
    });
    const towers = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
    const antennas = new THREE.InstancedMesh(antennaGeo, antennaMat, towerCount);
    const tint = new THREE.Color();
    for (let i = 0; i < towerCount; i++) {
      const angle = (i / towerCount) * Math.PI * 2 + (rand() - 0.5) * 0.12;
      const dist = map.halfExtent + 18 + (i % 4) * 16;
      const sy = 0.55 + rand() * 1.1;
      const h = 60 * sy;
      dummy.position.set(Math.cos(angle) * dist, h * 0.5 - 28, Math.sin(angle) * dist);
      dummy.rotation.set(0, i * 0.45, 0);
      dummy.scale.set(1.1 + rand() * 0.7, sy, 1.1 + rand() * 0.7);
      dummy.updateMatrix();
      towers.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(angle) * dist, h - 28 + 7, Math.sin(angle) * dist);
      dummy.updateMatrix();
      antennas.setMatrixAt(i, dummy.matrix);

      tint.setHex(0x0f172a).offsetHSL(0, 0, (rand() - 0.5) * 0.08);
      towers.setColorAt(i, tint);
    }
    towers.computeBoundingSphere();
    antennas.computeBoundingSphere();
    root.add(towers, antennas);
    disposables.push(towerGeo, towerMat, antennaGeo, antennaMat);
  } else if (map.id === 'oasis-temple') {
    const count = 28;
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.44, 7.0, 5);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9, flatShading: true });
    const canopyGeo = new THREE.ConeGeometry(2.6, 2.2, 6);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75, flatShading: true });
    const palms = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, count);
    const tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.15;
      const dist = map.halfExtent + 8 + rand() * 24;
      const s = 0.85 + rand() * 0.6;
      dummy.position.set(Math.cos(angle) * dist, 3.5 * s, Math.sin(angle) * dist);
      dummy.rotation.set((rand() - 0.5) * 0.16, rand() * Math.PI, (rand() - 0.5) * 0.16);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      palms.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(angle) * dist, 7.0 * s, Math.sin(angle) * dist);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(s * 1.3, s * 0.95, s * 1.3);
      dummy.updateMatrix();
      canopies.setMatrixAt(i, dummy.matrix);

      tint.setHex(0x15803d).offsetHSL((rand() - 0.5) * 0.06, 0, (rand() - 0.5) * 0.1);
      canopies.setColorAt(i, tint);
    }
    palms.computeBoundingSphere();
    canopies.computeBoundingSphere();
    root.add(palms, canopies);
    disposables.push(trunkGeo, trunkMat, canopyGeo, canopyMat);
  } else if (map.id === 'cyber-harbor') {
    // Deep harbor water ring + off-pier stacked shipping containers & gantry crane booms
    const waterGeo = new THREE.RingGeometry(map.halfExtent + 2.5, map.halfExtent + 45, 24);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.14,
      metalness: 0.62,
      flatShading: true,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = -0.55;
    root.add(water);
    disposables.push(waterGeo, waterMat);

    const craneCount = 8;
    const legGeo = createBeveledBoxGeometry(1.4, 22, 1.4, 0.12, 3);
    const beamGeo = createBeveledBoxGeometry(14, 1.8, 2.2, 0.14, 3);
    const craneMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.45,
      metalness: 0.55,
      flatShading: true,
    });
    const craneLegs = new THREE.InstancedMesh(legGeo, craneMat, craneCount);
    const craneBeams = new THREE.InstancedMesh(beamGeo, craneMat, craneCount);
    for (let i = 0; i < craneCount; i++) {
      const a = (i / craneCount) * Math.PI * 2 + 0.4;
      const dist = map.halfExtent + 14 + (i % 2) * 8;
      dummy.position.set(Math.cos(a) * dist, 10, Math.sin(a) * dist);
      dummy.rotation.set(0, a, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      craneLegs.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * (dist - 3), 21, Math.sin(a) * (dist - 3));
      dummy.updateMatrix();
      craneBeams.setMatrixAt(i, dummy.matrix);
    }
    craneLegs.computeBoundingSphere();
    craneBeams.computeBoundingSphere();
    root.add(craneLegs, craneBeams);
    disposables.push(legGeo, beamGeo, craneMat);
  } else if (map.id === 'zen-pagoda') {
    // Autumn Maple & Sakura trees + Crimson Torii Perimeter Pillars
    const treeCount = 32;
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 3.0, 10);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: surfaces.barkDiff,
      normalMap: surfaces.barkNor,
      normalScale: new THREE.Vector2(1.3, 1.3),
      color: 0x7c5840,
      roughness: 0.92,
    });
    const crownGeo = createBotanicalClusterGeo(3.6, 3.2);
    const crownMat = new THREE.MeshStandardMaterial({
      map: surfaces.foliageCardDiff,
      normalMap: surfaces.foliageCardNor,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: surfaces.foliageCardRough,
      color: 0xffffff,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.72,
    });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount * 2);
    const tint = new THREE.Color();
    const autumnPalette = [0xfda4af, 0xfb7185, 0xf97316, 0xfbbf24];
    for (let i = 0; i < treeCount; i++) {
      const a = (i / treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.14;
      const dist = map.halfExtent + 8 + rand() * 22;
      const s = 0.9 + rand() * 0.65;
      dummy.position.set(Math.cos(a) * dist, 1.4 * s, Math.sin(a) * dist);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      const col = tint.setHex(autumnPalette[i % autumnPalette.length]);
      dummy.position.set(Math.cos(a) * dist, 3.7 * s, Math.sin(a) * dist);
      dummy.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI, 0);
      dummy.scale.set(s * 1.12, s * 0.92, s * 1.12);
      dummy.updateMatrix();
      crowns.setMatrixAt(i * 2, dummy.matrix);
      crowns.setColorAt(i * 2, col);

      dummy.position.set(Math.cos(a) * dist + 0.55 * s, 4.35 * s, Math.sin(a) * dist - 0.45 * s);
      dummy.rotation.set((rand() - 0.5) * 0.2, rand() * Math.PI, 0);
      dummy.scale.set(s * 0.85, s * 0.78, s * 0.85);
      dummy.updateMatrix();
      crowns.setMatrixAt(i * 2 + 1, dummy.matrix);
      crowns.setColorAt(i * 2 + 1, col);
    }
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    root.add(trunks, crowns);
    disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);

    // 4 Monumental Perimeter Torii Gates at cardinal directions
    const toriiPostGeo = createBeveledBoxGeometry(0.55, 6.2, 0.55, 0.08, 2);
    const toriiBeamGeo = createBeveledBoxGeometry(6.8, 0.65, 0.75, 0.1, 2);
    const toriiMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.45,
      metalness: 0.25,
    });
    const posts = new THREE.InstancedMesh(toriiPostGeo, toriiMat, 8);
    const beams = new THREE.InstancedMesh(toriiBeamGeo, toriiMat, 4);
    const dirs: Array<[number, number, number]> = [
      [0, -(map.halfExtent + 4.5), 0],
      [0, map.halfExtent + 4.5, 0],
      [-(map.halfExtent + 4.5), 0, Math.PI / 2],
      [map.halfExtent + 4.5, 0, Math.PI / 2],
    ];
    for (let i = 0; i < dirs.length; i++) {
      const [tx, tz, rot] = dirs[i];
      const dx = Math.cos(rot) * 2.1;
      const dz = -Math.sin(rot) * 2.1;
      dummy.position.set(tx - dx, 3.1, tz - dz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      posts.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(tx + dx, 3.1, tz + dz);
      dummy.updateMatrix();
      posts.setMatrixAt(i * 2 + 1, dummy.matrix);

      dummy.position.set(tx, 5.9, tz);
      dummy.updateMatrix();
      beams.setMatrixAt(i, dummy.matrix);
    }
    posts.computeBoundingSphere();
    beams.computeBoundingSphere();
    root.add(posts, beams);
    disposables.push(toriiPostGeo, toriiBeamGeo, toriiMat);

    // Glowing stone lanterns along perimeter edges
    const lanternCount = 8;
    const lanternStandGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.45, 10);
    const lanternStandMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    const lanternGlowGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const lanternGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    const stands = new THREE.InstancedMesh(lanternStandGeo, lanternStandMat, lanternCount);
    const glows = new THREE.InstancedMesh(lanternGlowGeo, lanternGlowMat, lanternCount);
    for (let i = 0; i < lanternCount; i++) {
      const a = ((i + 0.5) / lanternCount) * Math.PI * 2;
      const d = map.halfExtent + 2.6;
      dummy.position.set(Math.cos(a) * d, 0.72, Math.sin(a) * d);
      dummy.rotation.set(0, a, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      stands.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * d, 1.65, Math.sin(a) * d);
      dummy.updateMatrix();
      glows.setMatrixAt(i, dummy.matrix);
    }
    stands.computeBoundingSphere();
    glows.computeBoundingSphere();
    root.add(stands, glows);
    disposables.push(lanternStandGeo, lanternStandMat, lanternGlowGeo, lanternGlowMat);
  } else if (map.id === 'tilted-boulevard') {
    addCitySkylineBackdrop(map, root, renderer, disposables);
  } else if (map.id === 'obsidian-foundry') {
    addIndustrialFoundryBackdrop(map, root, renderer, disposables);
  } else if (map.id === 'pleasant-suburbs') {
    addSuburbanTreesBackdrop(map, root, renderer, disposables);
  } else if (map.id === 'dusty-highway') {
    addDesertHighwayBackdrop(map, root, disposables);
  } else {
    const count = 26;
    const shardGeo = new THREE.OctahedronGeometry(1.4, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.4,
      flatShading: true,
    });
    const shards = new THREE.InstancedMesh(shardGeo, shardMat, count);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const dist = map.halfExtent + 8 + rand() * 18;
      const sy = 1.1 + rand() * 1.9;
      dummy.position.set(Math.cos(angle) * dist, sy * 0.85, Math.sin(angle) * dist);
      dummy.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI, (rand() - 0.5) * 0.4);
      dummy.scale.set(0.8 + rand() * 0.5, sy, 0.8 + rand() * 0.5);
      dummy.updateMatrix();
      shards.setMatrixAt(i, dummy.matrix);
    }
    shards.computeBoundingSphere();
    root.add(shards);
    disposables.push(shardGeo, shardMat);
  }
}

export function buildArenaMapScene(
  scene: THREE.Scene,
  map: ArenaMapSpec,
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
): BuiltArenaScene {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const collidableMeshes: THREE.Object3D[] = [];
  const raycastColliders: THREE.Object3D[] = [];
  const crateMeshes = new Map<string, THREE.Object3D>();
  const jumpPadRings: THREE.Mesh[] = [];
  const radarDishes: THREE.Object3D[] = [];
  let relicGroup: THREE.Object3D | null = null;

  scene.background = new THREE.Color(map.fogColor);
  scene.fog = new THREE.FogExp2(map.fogColor, map.fogDensity);
  const surfaces = getRealSurfaceTextures(renderer);
  const isStormBiome = map.id === 'obsidian-foundry' || map.id === 'tilted-boulevard';

  // Pillar 4: Atmospheric Sky dome matched to horizon FogExp2 (glare-free)
  const { sky: skyMesh, sunDir } = createConfiguredSky(map.id, false);
  skyMesh.visible = !isStormBiome;
  root.add(skyMesh);
  disposables.push(skyMesh.geometry, skyMesh.material);

  if (isStormBiome) {
    const stormDomeGeo = new THREE.SphereGeometry(195, 32, 24);
    const stormDomeMat = new THREE.MeshBasicMaterial({
      map: surfaces.stormSkyTex,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const stormDome = new THREE.Mesh(stormDomeGeo, stormDomeMat);
    stormDome.rotation.y = -Math.PI * 0.42;
    root.add(stormDome);
    disposables.push(stormDomeGeo, stormDomeMat);
  }

  const sunPosition = sunDir.clone().multiplyScalar(84);

  // Moody Overcast & Golden-Hour Backlit Storm Clouds (InstancedMesh with per-puff shading)
  const clusterCount = 16;
  const puffsPerCluster = 5;
  const cloudCount = clusterCount * puffsPerCluster;
  const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x3b3834,
    emissiveIntensity: 0.14,
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
  const cloudDummy = new THREE.Object3D();
  const cloudColor = new THREE.Color();
  const cloudRand = seededRand(503);
  for (let c = 0; c < clusterCount; c++) {
    const clusterAngle = (c / clusterCount) * Math.PI * 2 + (cloudRand() - 0.5) * 0.22;
    const clusterDist = 88 + (c % 4) * 28;
    const cx = Math.cos(clusterAngle) * clusterDist;
    const cz = Math.sin(clusterAngle) * clusterDist;
    const cy = 54 + cloudRand() * 18;
    const baseRot = cloudRand() * Math.PI;
    for (let p = 0; p < puffsPerCluster; p++) {
      const idx = c * puffsPerCluster + p;
      const ox = (p - 2) * 4.6 + (cloudRand() - 0.5) * 2.4;
      const oz = (cloudRand() - 0.5) * 4.2;
      const isUpper = p === 1 || p === 2;
      const oy = isUpper ? 1.15 : -0.6;
      cloudDummy.position.set(
        cx + ox * Math.cos(baseRot) - oz * Math.sin(baseRot),
        cy + oy,
        cz + ox * Math.sin(baseRot) + oz * Math.cos(baseRot),
      );
      const sx = 6.2 + cloudRand() * 5.2;
      const sy = 2.1 + cloudRand() * 1.5;
      cloudDummy.scale.set(sx, sy, sx * (0.72 + cloudRand() * 0.3));
      cloudDummy.rotation.set(0, baseRot, 0);
      cloudDummy.updateMatrix();
      cloudInst.setMatrixAt(idx, cloudDummy.matrix);
      if (isStormBiome) {
        cloudColor.setHex(isUpper ? 0xcab79a : p % 2 === 0 ? 0x3e454e : 0x76726b);
      } else {
        cloudColor.setHex(isUpper ? 0xf8fafc : 0xcbd5e1);
      }
      cloudInst.setColorAt(idx, cloudColor);
    }
  }
  cloudInst.visible = !isStormBiome;
  cloudInst.computeBoundingSphere();
  root.add(cloudInst);
  disposables.push(cloudGeo, cloudMat);

  // Pillar 3: Balanced 3-Point Lighting with tightened Shadow Camera Bounds (2048x2048)
  const hemi = new THREE.HemisphereLight(map.hemiSkyColor, map.hemiGroundColor, 0.4);
  root.add(hemi);

  const keyLight = new THREE.DirectionalLight(map.sunColor, Math.min(1.88, map.sunIntensity * 0.65));
  keyLight.position.copy(sunPosition);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 2048;
  keyLight.shadow.mapSize.height = 2048;
  const shadowBounds = map.halfExtent + 4;
  keyLight.shadow.camera.left = -shadowBounds;
  keyLight.shadow.camera.right = shadowBounds;
  keyLight.shadow.camera.top = shadowBounds;
  keyLight.shadow.camera.bottom = -shadowBounds;
  keyLight.shadow.camera.near = 8;
  keyLight.shadow.camera.far = 185;
  keyLight.shadow.bias = -0.0003;
  keyLight.shadow.normalBias = 0.018;
  keyLight.shadow.radius = 2.1;
  root.add(keyLight);

  const rimLight = new THREE.DirectionalLight(map.hemiSkyColor, 0.42);
  rimLight.position.set(-sunPosition.x * 0.8, 28, -sunPosition.z * 0.8);
  root.add(rimLight);

  // Pillar 1: Real 1K PBR Texture Sets from /public/textures/
  const foundryPbr = getCachedPbrSet('foundry_floor');
  const metalPbr = getCachedPbrSet('metal_panel');
  const canyonPbr = getCachedPbrSet('canyon_sand');
  const icePbr = getCachedPbrSet('arctic_ice');

  const floorSize = (map.halfExtent + 3.5) * 2;
  const floorGeo = new THREE.PlaneGeometry(floorSize, floorSize);
  floorGeo.rotateX(-Math.PI / 2);
  const floorTileUnit =
    map.id === 'estate-garden' || map.id === 'pleasant-suburbs'
      ? 2.8
      : map.id === 'obsidian-foundry' || map.id === 'tilted-boulevard'
        ? 12.0
        : 4.0;
  scalePlaneUVs(floorGeo, floorSize, floorSize, floorTileUnit);

  let floorMat: THREE.MeshStandardMaterial;
  let customFloorColorTex: THREE.Texture | null = null;

  if (map.id === 'obsidian-foundry') {
    floorMat = new THREE.MeshStandardMaterial({
      map: surfaces.wetConcreteDiff,
      normalMap: surfaces.wetConcreteNor,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: surfaces.wetConcreteRough,
      color: 0xbec5ce,
      roughness: 0.96,
      metalness: 0.12,
    });
  } else if ((map.id === 'neon-rooftop' || map.id === 'cyber-harbor') && metalPbr) {
    floorMat = new THREE.MeshStandardMaterial({
      map: metalPbr.diff,
      normalMap: metalPbr.nor,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: metalPbr.rough,
      color: map.id === 'neon-rooftop' ? 0x3b4759 : 0x5c6b7e,
      roughness: 0.76,
      metalness: 0.24,
    });
  } else if ((map.id === 'helios-outpost' || map.id === 'oasis-temple' || map.id === 'dusty-highway') && canyonPbr) {
    floorMat = new THREE.MeshStandardMaterial({
      map: canyonPbr.diff,
      normalMap: canyonPbr.nor,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: canyonPbr.rough,
      color: map.id === 'oasis-temple' ? 0xc29361 : map.id === 'dusty-highway' ? 0xba7c4c : 0xb07c56,
      roughness: 0.92,
      metalness: 0.03,
    });
  } else if (map.id === 'borealis-citadel' && icePbr) {
    floorMat = new THREE.MeshStandardMaterial({
      map: icePbr.diff,
      normalMap: icePbr.nor,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: icePbr.rough,
      color: 0x7b98b8,
      roughness: 0.62,
      metalness: 0.12,
    });
  } else if (map.id === 'estate-garden' || map.id === 'pleasant-suburbs') {
    const grassTex = surfaces.grassDiff ?? createStylizedBiomeFloorColor(map, renderer);
    if (!surfaces.grassDiff) customFloorColorTex = grassTex as THREE.CanvasTexture;
    floorMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      normalMap: surfaces.grassNor,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: surfaces.grassRough,
      color: surfaces.grassDiff ? 0xdde6d4 : 0xe2e8f0,
      roughness: 0.92,
      metalness: 0.02,
    });
  } else if (map.id === 'tilted-boulevard') {
    floorMat = new THREE.MeshStandardMaterial({
      map: surfaces.wetConcreteDiff,
      normalMap: surfaces.wetConcreteNor,
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughnessMap: surfaces.wetConcreteRough,
      color: 0xc2c8d0,
      roughness: 0.95,
      metalness: 0.12,
    });
  } else if (map.id === 'safehouse-manor') {
    floorMat = new THREE.MeshStandardMaterial({
      map: surfaces.woodPlankDiff,
      bumpMap: surfaces.woodPlankBump,
      bumpScale: 0.04,
      color: 0xeadcd0,
      roughness: 0.78,
      metalness: 0.05,
    });
  } else if (map.id === 'zen-pagoda') {
    floorMat = new THREE.MeshStandardMaterial({
      map: surfaces.zenStoneDiff,
      bumpMap: surfaces.zenStoneBump,
      bumpScale: 0.04,
      color: 0xe2e8f0,
      roughness: 0.84,
      metalness: 0.06,
    });
  } else {
    customFloorColorTex = createStylizedBiomeFloorColor(map, renderer);
    const reliefPbr = canyonPbr ?? foundryPbr;
    floorMat = new THREE.MeshStandardMaterial({
      map: customFloorColorTex,
      normalMap: reliefPbr?.nor ?? null,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: reliefPbr?.rough ?? null,
      color: 0xe2e8f0,
      roughness: 0.84,
      metalness: 0.05,
    });
  }

  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = true;
  root.add(floorMesh);
  collidableMeshes.push(floorMesh);
  raycastColliders.push(floorMesh);
  disposables.push(floorGeo, floorMat);
  if (customFloorColorTex) disposables.push(customFloorColorTex);

  // Road network, zebra crosswalks & raised sidewalks for street/suburban/highway maps
  buildRoadNetworkAndSidewalks(map, root, renderer, disposables, collidableMeshes, raycastColliders);

  // Outer sculpted rolling basin terrain with tiled real-world biome textures
  const outerTerrainGeo = createLowPolyOuterTerrain(map);
  const isGreenOuter = map.id === 'pleasant-suburbs' || map.id === 'estate-garden';
  const isDesertOuter = map.id === 'dusty-highway' || map.id === 'helios-outpost' || map.id === 'oasis-temple';
  const outerTerrainMat = new THREE.MeshStandardMaterial({
    map: isGreenOuter
      ? surfaces.grassDiff ?? null
      : isDesertOuter
        ? canyonPbr?.diff ?? null
        : map.id === 'tilted-boulevard'
          ? surfaces.concreteDiff ?? null
          : null,
    normalMap: isGreenOuter
      ? surfaces.grassNor
      : isDesertOuter
        ? canyonPbr?.nor ?? null
        : map.id === 'tilted-boulevard'
          ? surfaces.concreteNor
          : null,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: isGreenOuter ? surfaces.grassRough : map.id === 'tilted-boulevard' ? surfaces.concreteRough : null,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.04,
  });
  const outerTerrainMesh = new THREE.Mesh(outerTerrainGeo, outerTerrainMat);
  outerTerrainMesh.receiveShadow = true;
  root.add(outerTerrainMesh);
  disposables.push(outerTerrainGeo, outerTerrainMat);

  // Center tactical arena court ring (skip on street maps so crosswalks & roads stay crisp)
  if (!map.roads || map.roads.length === 0) {
    const courtRingGeo = new THREE.RingGeometry(11.65, 12.1, 8);
    courtRingGeo.rotateX(-Math.PI / 2);
    const courtRingMat = new THREE.MeshBasicMaterial({
      color: map.accentColor,
      transparent: true,
      opacity: 0.48,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const courtRing = new THREE.Mesh(courtRingGeo, courtRingMat);
    courtRing.position.y = 0.02;
    courtRing.rotation.y = Math.PI / 8;
    root.add(courtRing);
    disposables.push(courtRingGeo, courtRingMat);
  }

  // Contact AO & ambient particle textures
  const aoTex = createContactAoTexture();
  const moteTex = createSoftParticleTexture();
  const aoMat = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
  });
  disposables.push(aoTex, moteTex, aoMat);

  // Shared PBR architectural materials (Pillar 1 + Pillar 2 crisp rim highlights)
  const structurePbr =
    map.id === 'helios-outpost' ||
    map.id === 'oasis-temple' ||
    map.id === 'estate-garden' ||
    map.id === 'safehouse-manor' ||
    map.id === 'zen-pagoda' ||
    map.id === 'tilted-boulevard' ||
    map.id === 'pleasant-suburbs' ||
    map.id === 'dusty-highway'
      ? canyonPbr
      : map.id === 'borealis-citadel'
        ? icePbr
        : map.id === 'obsidian-foundry'
          ? { diff: surfaces.concreteDiff ?? surfaces.wetConcreteDiff, nor: surfaces.concreteNor, rough: surfaces.concreteRough }
          : metalPbr ?? foundryPbr;

  const steelMat = new THREE.MeshStandardMaterial({
    color: map.id === 'obsidian-foundry' || map.id === 'tilted-boulevard' ? 0x3b424b : 0x475569,
    normalMap: map.id === 'obsidian-foundry' ? surfaces.corrugatedNor : metalPbr?.nor ?? null,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: map.id === 'obsidian-foundry' ? surfaces.corrugatedRough : metalPbr?.rough ?? null,
    roughness: map.id === 'obsidian-foundry' ? 0.68 : 0.44,
    metalness: map.id === 'obsidian-foundry' ? 0.44 : 0.62,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    normalMap: metalPbr?.nor ?? null,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.72,
    metalness: 0.24,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: map.accentColor,
    emissive: map.accentColor,
    emissiveIntensity: 0.85,
    roughness: 0.24,
    metalness: 0.45,
  });
  const containerColor =
    map.id === 'helios-outpost'
      ? '#a86135'
      : map.id === 'borealis-citadel'
        ? '#0284c7'
        : map.id === 'oasis-temple'
          ? '#ca8a04'
          : map.id === 'zen-pagoda'
            ? '#b91c1c'
            : map.id === 'estate-garden'
              ? '#166534'
              : '#475569';
  const containerMat = new THREE.MeshStandardMaterial({
    color: containerColor,
    normalMap: structurePbr?.nor ?? null,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: structurePbr?.rough ?? null,
    roughness: 0.76,
    metalness: 0.2,
  });
  disposables.push(steelMat, darkMat, trimMat, containerMat);

  // Perimeter Jersey Barrier Curbs (RoundedBoxGeometry + Instanced trim strips)
  const borderSize = map.halfExtent * 2;
  const curbHeight = 1.2;
  const curbThickness = 1.1;
  const ext = map.halfExtent + curbThickness * 0.5;
  const curbs: Array<[number, number, number, number]> = [
    [0, -ext, borderSize + 2.2, curbThickness],
    [0, ext, borderSize + 2.2, curbThickness],
    [-ext, 0, curbThickness, borderSize + 2.2],
    [ext, 0, curbThickness, borderSize + 2.2],
  ];

  const batches: ArchBatchAccumulator = {
    trimBoxes: [],
    darkBoxes: [],
    steelBoxes: [],
    stanchions: [],
    aoPlanes: [],
    paverBoxes: [],
  };

  // Cardinal walkway pavers radiating from center courtyard for spatial scale & lane clarity
  if (!map.roads || map.roads.length === 0) {
    const stepDist = 5.4;
    for (let s = 1; s * stepDist < map.halfExtent - 2.5; s++) {
      const d = s * stepDist;
      batches.paverBoxes.push({ px: d, py: 0.015, pz: 0, sx: 2.8, sy: 0.03, sz: 3.4 });
      batches.paverBoxes.push({ px: -d, py: 0.015, pz: 0, sx: 2.8, sy: 0.03, sz: 3.4 });
      batches.paverBoxes.push({ px: 0, py: 0.015, pz: d, sx: 3.4, sy: 0.03, sz: 2.8 });
      batches.paverBoxes.push({ px: 0, py: 0.015, pz: -d, sx: 3.4, sy: 0.03, sz: 2.8 });
    }
  }

  const isRealisticYard =
    map.id === 'obsidian-foundry' ||
    map.id === 'tilted-boulevard' ||
    map.id === 'pleasant-suburbs' ||
    map.id === 'dusty-highway' ||
    map.id === 'safehouse-manor';

  const hazardBarrierMat = new THREE.MeshStandardMaterial({
    map: surfaces.hazardBarrierDiff,
    normalMap: surfaces.hazardBarrierNor,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: surfaces.hazardBarrierRough,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.05,
  });
  disposables.push(hazardBarrierMat);

  for (const [cx, cz, cw, cd] of curbs) {
    const cg = createBeveledBoxGeometry(cw, curbHeight, cd, 0.14, isRealisticYard ? 4.5 : 3.6);
    const cm = new THREE.Mesh(cg, isRealisticYard ? hazardBarrierMat : darkMat);
    cm.position.set(cx, curbHeight * 0.5, cz);
    cm.castShadow = true;
    cm.receiveShadow = true;
    root.add(cm);
    collidableMeshes.push(cm);
    raycastColliders.push(cm);
    disposables.push(cg);

    if (!isRealisticYard) {
      batches.trimBoxes.push({
        px: cx,
        py: curbHeight + 0.04,
        pz: cz,
        sx: cw > cd ? cw * 0.96 : 0.18,
        sy: 0.12,
        sz: cd > cw ? cd * 0.96 : 0.18,
      });
    }
  }

  // Scattered angular concrete rubble & gravel chunks across combat yards for close-range ground realism
  if (map.id === 'obsidian-foundry' || map.id === 'tilted-boulevard') {
    const rubbleCount = 140;
    const rubbleGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const rubbleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.06,
    });
    const rubbleInst = new THREE.InstancedMesh(rubbleGeo, rubbleMat, rubbleCount);
    rubbleInst.receiveShadow = true;
    const rRand = seededRand(817);
    const rDummy = new THREE.Object3D();
    const rCol = new THREE.Color();
    const rPal = [0x3b4046, 0x525860, 0x625a50, 0x2b3036, 0x706c64];
    for (let i = 0; i < rubbleCount; i++) {
      const rx = (rRand() * 2 - 1) * (map.halfExtent - 2.5);
      const rz = (rRand() * 2 - 1) * (map.halfExtent - 2.5);
      const sXZ = 0.65 + rRand() * 1.4;
      const sY = 0.35 + rRand() * 0.45;
      rDummy.position.set(rx, 0.04 * sY, rz);
      rDummy.rotation.set(rRand() * Math.PI, rRand() * Math.PI, rRand() * Math.PI);
      rDummy.scale.set(sXZ, sY, sXZ * (0.7 + rRand() * 0.5));
      rDummy.updateMatrix();
      rubbleInst.setMatrixAt(i, rDummy.matrix);
      rCol.setHex(rPal[i % rPal.length]);
      rubbleInst.setColorAt(i, rCol);
    }
    rubbleInst.computeBoundingSphere();
    root.add(rubbleInst);
    disposables.push(rubbleGeo, rubbleMat);
  }

  // Faceted Low-Poly Perimeter Cliffs & Mountain Silhouettes
  const cliffColors: Record<MapId, number> = {
    'tilted-boulevard': 0x475569,
    'pleasant-suburbs': 0x2e5a36,
    'dusty-highway': 0xa35832,
    'obsidian-foundry': 0x2c3340,
    'helios-outpost': 0xa35832,
    'borealis-citadel': 0x52657d,
    'estate-garden': 0x2e5a36,
    'safehouse-manor': 0x3d352e,
    'neon-rooftop': 0x0f172a,
    'oasis-temple': 0xc27834,
    'cyber-harbor': 0x1e3a5f,
    'zen-pagoda': 0x573b30,
  };
  const cliffColor = cliffColors[map.id] ?? 0x2c3340;
  const cliffMat = new THREE.MeshStandardMaterial({
    color: cliffColor,
    roughness: 0.94,
    metalness: 0.04,
  });
  disposables.push(cliffMat);

  const cliffGeos = [
    createDisplacedCliffGeometry(11),
    createDisplacedCliffGeometry(29),
    createDisplacedCliffGeometry(47),
  ];
  cliffGeos.forEach((g) => disposables.push(g));

  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  if (map.id !== 'tilted-boulevard' && map.id !== 'pleasant-suburbs' && map.id !== 'obsidian-foundry') {
    for (let gIdx = 0; gIdx < cliffGeos.length; gIdx++) {
      const count = 16;
      const inst = new THREE.InstancedMesh(cliffGeos[gIdx], cliffMat, count);
      for (let i = 0; i < count; i++) {
        const idx = i * 3 + gIdx;
        const angle = (idx / 48) * Math.PI * 2;
        const dist = map.halfExtent + 28 + (idx % 4) * 14;
        const sx = 10 + ((idx * 7) % 8);
        const sy = 8 + ((idx * 11) % 13);
        const sz = 10 + ((idx * 5) % 8);
        dummy.position.set(Math.cos(angle) * dist, sy * 0.42, Math.sin(angle) * dist);
        dummy.rotation.set(0, angle * 1.3 + gIdx, 0);
        dummy.scale.set(sx, sy, sz);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        cColor.set(cliffColor).offsetHSL(0, 0, ((idx % 5) - 2) * 0.04);
        inst.setColorAt(i, cColor);
      }
      inst.computeBoundingSphere();
      root.add(inst);
    }
  }

  addBiomeLowPolyScenery(map, root, renderer, disposables, map.accentColor);

  // Pillar 2 + Pillar 1: Structural Map Boxes with RoundedBoxGeometry + World-Scaled PBR
  const defaultBoxMat = new THREE.MeshStandardMaterial({
    map: structurePbr?.diff ?? null,
    normalMap: structurePbr?.nor ?? null,
    normalScale: new THREE.Vector2(map.id === 'obsidian-foundry' ? 0.5 : 0.75, map.id === 'obsidian-foundry' ? 0.5 : 0.75),
    roughnessMap: structurePbr?.rough ?? null,
    color: map.id === 'obsidian-foundry' ? 0x767d85 : structurePbr?.diff ? 0x7c8799 : map.structureTint,
    roughness: map.id === 'obsidian-foundry' ? 0.88 : 0.78,
    metalness: map.id === 'obsidian-foundry' ? 0.08 : 0.22,
  });
  disposables.push(defaultBoxMat);

  const facadeAcc = createFacadeAccumulator();
  for (const b of map.boxes) {
    const useColorMap = !b.color && Boolean(structurePbr?.diff);
    let mat: THREE.MeshStandardMaterial = defaultBoxMat;
    if (b.facade === 'brick') {
      const tintCol = new THREE.Color(b.color ?? '#8b3a2b').lerp(new THREE.Color(0xf8fafc), 0.56);
      mat = new THREE.MeshStandardMaterial({
        map: surfaces.brickDiff ?? null,
        normalMap: surfaces.brickNor,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: surfaces.brickRough,
        color: surfaces.brickDiff ? tintCol : new THREE.Color(b.color ?? '#8b3a2b').multiplyScalar(0.84),
        roughness: 0.88,
        metalness: 0.06,
      });
      disposables.push(mat);
    } else if (b.facade === 'suburban') {
      const sidingTint = new THREE.Color(b.color ?? '#e2e8f0').lerp(new THREE.Color(0xf8fafc), 0.42);
      mat = new THREE.MeshStandardMaterial({
        map: surfaces.sidingDiff ?? surfaces.clapboardDiff,
        normalMap: surfaces.sidingNor,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: surfaces.sidingRough,
        color: surfaces.sidingDiff ? sidingTint : new THREE.Color(b.color ?? '#e2e8f0').multiplyScalar(0.84),
        roughness: 0.76,
        metalness: 0.05,
      });
      disposables.push(mat);
    } else if (b.facade === 'storefront' || b.facade === 'diner') {
      mat = new THREE.MeshStandardMaterial({
        map: surfaces.stuccoDiff,
        normalMap: surfaces.concreteNor,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: surfaces.concreteRough,
        color: new THREE.Color(b.color ?? '#cbd5e1').multiplyScalar(0.82),
        roughness: 0.78,
        metalness: 0.08,
      });
      disposables.push(mat);
    } else if (b.facade === 'industrial') {
      const isOxideWall = b.color === '#783b34' || b.color === '#783a34';
      mat = new THREE.MeshStandardMaterial({
        map: isOxideWall && b.h < 5.2 ? surfaces.corrugatedRedDiff : surfaces.corrugatedSteelDiff,
        normalMap: surfaces.corrugatedNor,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: surfaces.corrugatedRough,
        color: 0xc8cfd6,
        roughness: 0.78,
        metalness: 0.42,
      });
      disposables.push(mat);
    } else if (b.kind === 'cover' && (map.id === 'obsidian-foundry' || map.id === 'tilted-boulevard')) {
      if (b.id.startsWith('tb-planter')) {
        mat = hazardBarrierMat;
      } else {
        const cargoDiff =
          b.color === '#7a3830'
            ? surfaces.cargoRedDiff
            : b.color === '#48523d'
              ? surfaces.cargoOliveDiff
              : surfaces.cargoSlateDiff;
        mat = new THREE.MeshStandardMaterial({
          map: cargoDiff,
          normalMap: surfaces.cargoNor,
          normalScale: new THREE.Vector2(1.15, 1.15),
          roughnessMap: surfaces.cargoRough,
          color: 0xffffff,
          roughness: 0.82,
          metalness: 0.35,
        });
        disposables.push(mat);
      }
    } else if (b.color) {
      mat = new THREE.MeshStandardMaterial({
        normalMap: structurePbr?.nor ?? null,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: structurePbr?.rough ?? null,
        color: new THREE.Color(b.color).multiplyScalar(b.facade ? 0.78 : 0.66),
        roughness: b.kind === 'tower' ? 0.66 : 0.82,
        metalness: b.kind === 'tower' ? 0.18 : 0.12,
      });
      disposables.push(mat);
    }

    const tileScale =
      b.kind === 'cover' && (map.id === 'obsidian-foundry' || map.id === 'tilted-boulevard')
        ? Math.max(b.w, b.d)
        : useColorMap
          ? 3.2
          : 2.8;
    const geo = createBeveledBoxGeometry(b.w, b.h, b.d, 0.1, tileScale);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.x, b.y + b.h * 0.5, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    collidableMeshes.push(mesh);
    raycastColliders.push(mesh);
    disposables.push(geo);

    addArchitecturalDetail(
      b,
      map.id,
      root,
      radarDishes,
      disposables,
      batches,
      steelMat,
      trimMat,
      containerMat,
      darkMat,
      map.accentColor,
    );
    buildBuildingFacadeAndRoof(b, root, renderer, disposables, facadeAcc, steelMat, darkMat);
  }
  flushFacadeAccumulator(facadeAcc, root, renderer, disposables);

  // Ramps with Instanced Non-Slip Tread Cleats & Side Guardrails
  const rampMat = new THREE.MeshStandardMaterial({
    normalMap: structurePbr?.nor ?? null,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: structurePbr?.rough ?? null,
    color: new THREE.Color(map.structureTint).multiplyScalar(0.66),
    roughness: 0.78,
    metalness: 0.16,
  });
  disposables.push(rampMat);
  for (const r of map.ramps) {
    const rampMesh = createRampMesh(r, rampMat);
    root.add(rampMesh);
    collidableMeshes.push(rampMesh);
    raycastColliders.push(rampMesh);
    disposables.push(rampMesh.geometry);

    const rise = r.yHigh - r.yLow;
    const isX = r.riseDir === '+x' || r.riseDir === '-x';
    const run = isX ? r.w : r.d;
    const span = isX ? r.d : r.w;
    const slopeLen = Math.hypot(run, rise);
    const slopeAngle = Math.atan2(rise, run);
    const dirSign = r.riseDir === '+x' || r.riseDir === '+z' ? 1 : -1;
    const stepCount = Math.max(4, Math.min(10, Math.floor(run / 0.85)));

    for (let s = 1; s < stepCount; s++) {
      const t = s / stepCount - 0.5;
      const along = t * run * dirSign;
      const cy = r.yLow + (s / stepCount) * rise + 0.03;
      if (isX) {
        batches.darkBoxes.push({
          px: r.x + along,
          py: cy,
          pz: r.z,
          sx: 0.18,
          sy: 0.06,
          sz: span * 0.88,
          rz: dirSign * slopeAngle,
        });
      } else {
        batches.darkBoxes.push({
          px: r.x,
          py: cy,
          pz: r.z + along,
          sx: span * 0.88,
          sy: 0.06,
          sz: 0.18,
          rx: -dirSign * slopeAngle,
        });
      }
    }

    const railMidY = (r.yLow + r.yHigh) * 0.5 + 0.12;
    if (isX) {
      batches.steelBoxes.push({
        px: r.x,
        py: railMidY,
        pz: r.z - span * 0.48,
        sx: slopeLen,
        sy: 0.14,
        sz: 0.14,
        rz: dirSign * slopeAngle,
      });
      batches.steelBoxes.push({
        px: r.x,
        py: railMidY,
        pz: r.z + span * 0.48,
        sx: slopeLen,
        sy: 0.14,
        sz: 0.14,
        rz: dirSign * slopeAngle,
      });
    } else {
      batches.steelBoxes.push({
        px: r.x - span * 0.48,
        py: railMidY,
        pz: r.z,
        sx: 0.14,
        sy: 0.14,
        sz: slopeLen,
        rx: -dirSign * slopeAngle,
      });
      batches.steelBoxes.push({
        px: r.x + span * 0.48,
        py: railMidY,
        pz: r.z,
        sx: 0.14,
        sy: 0.14,
        sz: slopeLen,
        rx: -dirSign * slopeAngle,
      });
    }
  }

  // Pillar 5: Flush all repeated architectural boxes, pavers, stanchions, and AO decals into InstancedMeshes!
  const paverMat = new THREE.MeshStandardMaterial({
    normalMap: structurePbr?.nor ?? null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: structurePbr?.rough ?? null,
    color: new THREE.Color(map.structureTint).multiplyScalar(0.58),
    roughness: 0.84,
    metalness: map.id === 'obsidian-foundry' || map.id === 'neon-rooftop' || map.id === 'cyber-harbor' ? 0.34 : 0.08,
  });
  disposables.push(paverMat);

  flushBoxBatch(batches.trimBoxes, trimMat, root, disposables, false, false);
  flushBoxBatch(batches.darkBoxes, darkMat, root, disposables, true, true);
  flushBoxBatch(batches.steelBoxes, steelMat, root, disposables, true, true);
  flushBoxBatch(batches.paverBoxes, paverMat, root, disposables, false, true);

  if (batches.stanchions.length > 0) {
    const stanchionGeo = new THREE.CylinderGeometry(0.18, 0.24, 1, 6);
    const stanchionInst = new THREE.InstancedMesh(stanchionGeo, darkMat, batches.stanchions.length);
    stanchionInst.castShadow = true;
    for (let i = 0; i < batches.stanchions.length; i++) {
      const s = batches.stanchions[i];
      dummy.position.set(s.px, s.py, s.pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(s.sx / 0.22, s.sy, s.sz / 0.22);
      dummy.updateMatrix();
      stanchionInst.setMatrixAt(i, dummy.matrix);
    }
    stanchionInst.computeBoundingSphere();
    root.add(stanchionInst);
    disposables.push(stanchionGeo);
  }

  // Jump Pads
  const padBaseGeo = new THREE.CylinderGeometry(1.55, 1.88, 0.26, 8);
  const padRingGeo = new THREE.TorusGeometry(1.18, 0.11, 6, 16);
  const padCoreGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.08, 8);
  const padGlowMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x06b6d4,
    emissiveIntensity: isRealisticYard ? 0.85 : 1.9,
    roughness: 0.18,
    metalness: 0.5,
  });
  disposables.push(padBaseGeo, padRingGeo, padCoreGeo, padGlowMat);

  for (const pad of map.jumpPads) {
    const padGroup = new THREE.Group();
    padGroup.position.set(pad.x, pad.y, pad.z);

    const base = new THREE.Mesh(padBaseGeo, darkMat);
    base.position.y = 0.13;
    base.receiveShadow = true;

    const core = new THREE.Mesh(padCoreGeo, padGlowMat);
    core.position.y = 0.27;

    const ring = new THREE.Mesh(padRingGeo, padGlowMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.46;
    jumpPadRings.push(ring);

    padGroup.add(base, core, ring);
    root.add(padGroup);
  }

  // Dynamic Rigid-Body Crates & Explosive Barrels (lightweight proxy collider box for fast raycasts)
  const fallbackCrateMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.55,
    metalness: 0.35,
  });
  const fallbackBarrelMat = new THREE.MeshStandardMaterial({
    color: 0xc2410c,
    roughness: 0.45,
    metalness: 0.52,
  });
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(fallbackCrateMat, fallbackBarrelMat, proxyMat);

  for (const c of map.crates) {
    const kind = c.kind ?? 'crate';
    const gltfProp = assetRegistry.instantiateDynamicProp(kind, c.size);
    const proxyGeo = new THREE.BoxGeometry(c.size, kind === 'barrel' ? c.size * 1.15 : c.size, c.size);
    const proxy = new THREE.Mesh(proxyGeo, proxyMat);
    proxy.userData.crateId = c.id;
    disposables.push(proxyGeo);

    if (gltfProp) {
      gltfProp.position.set(c.x, c.y, c.z);
      gltfProp.userData.crateId = c.id;
      gltfProp.add(proxy);
      gltfProp.traverse((child) => {
        const m = child as THREE.Mesh;
        if (m.isMesh && m !== proxy) {
          collidableMeshes.push(m);
        }
      });
      root.add(gltfProp);
      crateMeshes.set(c.id, gltfProp);
      raycastColliders.push(proxy);
    } else {
      const geo =
        kind === 'barrel'
          ? new THREE.CylinderGeometry(c.size * 0.36, c.size * 0.36, c.size * 1.15, 8)
          : createBeveledBoxGeometry(c.size, c.size, c.size, 0.08, 1.5);
      const mesh = new THREE.Mesh(geo, kind === 'barrel' ? fallbackBarrelMat : fallbackCrateMat);
      mesh.position.set(c.x, c.y, c.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.crateId = c.id;
      root.add(mesh);
      crateMeshes.set(c.id, mesh);
      collidableMeshes.push(mesh);
      raycastColliders.push(mesh);
      disposables.push(geo);
    }
  }

  // Web-sourced GLTF Environment Props with Auto-Grounding, AO Batching, and Proxy Raycast Colliders
  for (const prop of map.glbProps) {
    const asset = assetRegistry.getCached(prop.model);
    if (asset) {
      const wrapper = new THREE.Group();
      const clone = asset.scene.clone(true);
      clone.scale.setScalar(prop.scale);

      clone.updateMatrixWorld(true);
      const bbox = new THREE.Box3().setFromObject(clone);
      if (prop.model !== 'helmet') {
        clone.position.y -= bbox.min.y;
      }

      wrapper.position.set(prop.x, prop.y, prop.z);
      wrapper.rotation.y = prop.rotY;
      wrapper.add(clone);

      wrapper.traverse((child) => {
        const m = child as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          if (isRealisticYard && (prop.model === 'container' || prop.model === 'ammo_box')) {
            const mat = m.material as THREE.MeshStandardMaterial;
            if (mat && mat.clone) {
              const muted = mat.clone();
              muted.color.setHex(0x5c4f41);
              muted.roughness = Math.max(muted.roughness ?? 0.5, 0.88);
              muted.metalness = Math.min(muted.metalness ?? 0.2, 0.16);
              muted.envMapIntensity = 0.28;
              m.material = muted;
              disposables.push(muted);
            }
          }
          collidableMeshes.push(m);
        }
      });
      root.add(wrapper);

      // Lightweight proxy box for fast bullet raycasts instead of high-poly GLB triangle tests
      if (prop.colliderHalf) {
        const [hx, hy, hz] = prop.colliderHalf;
        const pGeo = new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2);
        const pMesh = new THREE.Mesh(pGeo, proxyMat);
        pMesh.position.set(prop.x, prop.y + hy, prop.z);
        pMesh.rotation.y = prop.rotY;
        root.add(pMesh);
        raycastColliders.push(pMesh);
        disposables.push(pGeo);
      }

      if (prop.model === 'helmet') {
        relicGroup = wrapper;
      } else if (
        prop.model === 'barrier' ||
        prop.model === 'container' ||
        prop.model === 'rock' ||
        prop.model === 'bench' ||
        prop.model === 'picnic_table' ||
        prop.model === 'planter' ||
        prop.model === 'bookshelf' ||
        prop.model === 'table'
      ) {
        let aoW = 3.2;
        let aoD = 2.0;
        if (prop.model === 'rock') {
          aoW = 4.2;
          aoD = 2.8;
        } else if (prop.model === 'picnic_table') {
          aoW = 2.8;
          aoD = 3.4;
        } else if (prop.model === 'bench') {
          aoW = 2.4;
          aoD = 1.6;
        } else if (prop.model === 'planter') {
          aoW = 1.8;
          aoD = 1.4;
        } else if (prop.model === 'bookshelf') {
          aoW = 2.4;
          aoD = 1.6;
        } else if (prop.model === 'table') {
          aoW = 2.2;
          aoD = 1.8;
        }
        batches.aoPlanes.push({
          px: prop.x,
          py: prop.y + 0.015,
          pz: prop.z,
          sx: aoW,
          sy: 1,
          sz: aoD,
          ry: prop.rotY,
        });
      }
    } else if (prop.model === 'helmet') {
      const fallback = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), trimMat);
      fallback.position.set(prop.x, prop.y, prop.z);
      root.add(fallback);
      relicGroup = fallback;
      disposables.push(fallback.geometry);
    }
  }

  // Street vehicles, streetlamps, traffic signals, gas pumps, hydrants & mailboxes
  buildStreetProps(map, root, renderer, disposables, collidableMeshes, raycastColliders, batches.aoPlanes);

  // Batch all ground contact AO decals into 1 InstancedMesh draw call
  if (batches.aoPlanes.length > 0) {
    const aoBaseGeo = new THREE.PlaneGeometry(1, 1);
    aoBaseGeo.rotateX(-Math.PI / 2);
    const aoInst = new THREE.InstancedMesh(aoBaseGeo, aoMat, batches.aoPlanes.length);
    for (let i = 0; i < batches.aoPlanes.length; i++) {
      const t = batches.aoPlanes[i];
      dummy.position.set(t.px, t.py, t.pz);
      dummy.rotation.set(0, t.ry ?? 0, 0);
      dummy.scale.set(t.sx, 1, t.sz);
      dummy.updateMatrix();
      aoInst.setMatrixAt(i, dummy.matrix);
    }
    aoInst.computeBoundingSphere();
    root.add(aoInst);
    disposables.push(aoBaseGeo);
  }

  // Atmospheric Biome Motes
  const moteCount = 150;
  const motePos = new Float32Array(moteCount * 3);
  const randMote = seededRand(909);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (randMote() - 0.5) * map.halfExtent * 2.1;
    motePos[i * 3 + 1] = 0.5 + randMote() * 14;
    motePos[i * 3 + 2] = (randMote() - 0.5) * map.halfExtent * 2.1;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteColors: Record<MapId, number> = {
    'tilted-boulevard': 0xfde68a,
    'pleasant-suburbs': 0xd9f99d,
    'dusty-highway': 0xfdba74,
    'obsidian-foundry': 0xfdba74,
    'helios-outpost': 0xfde68a,
    'borealis-citadel': 0xe0f2fe,
    'estate-garden': 0xa7f3d0,
    'safehouse-manor': 0xfed7aa,
    'neon-rooftop': 0x38bdf8,
    'oasis-temple': 0xfef08a,
    'cyber-harbor': 0xbae6fd,
    'zen-pagoda': 0xfda4af,
  };
  const moteMat = new THREE.PointsMaterial({
    map: moteTex,
    color: moteColors[map.id] ?? 0xfdba74,
    size: map.id === 'borealis-citadel' ? 0.34 : 0.26,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const ambientMotes = new THREE.Points(moteGeo, moteMat);
  root.add(ambientMotes);
  disposables.push(moteGeo, moteMat);

  let tiltedAtmosphere: UrbanAtmosphereHandle | null = null;
  if (map.id === 'tilted-boulevard' || map.id === 'obsidian-foundry') {
    tiltedAtmosphere = buildTiltedBoulevardAtmosphere(map, root);
    disposables.push(tiltedAtmosphere);
  }

  scene.add(root);

  return {
    root,
    crateMeshes,
    jumpPadRings,
    radarDishes,
    ambientMotes,
    tiltedAtmosphere,
    cloudLayer: cloudInst,
    skyMesh,
    relicGroup,
    collidableMeshes,
    raycastColliders,
    dispose: () => {
      scene.remove(root);
      for (const dItem of disposables) {
        dItem.dispose();
      }
    },
  };
}
