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
import {
  getBiomeHdriTexture,
  getBiomeSkyDomeTexture,
  getRealSurfaceTextures,
  getSkyDomePresetForMap,
  liftPolyHavenTint,
  preloadRealSurfaceTextures,
  RealSurfaceTextures,
} from './realMaterials';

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
  const geo = new THREE.SphereGeometry(1, 20, 14);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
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
    if (uv) {
      uv.setXY(i, uv.getX(i) * 3.5, uv.getY(i) * 2.2);
    }
  }
  if (uv) uv.needsUpdate = true;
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
  const mapId: MapId = map?.id ?? 'obsidian-foundry';
  const hdriTex = getBiomeHdriTexture(mapId);
  const pmrem = new THREE.PMREMGenerator(renderer);

  let envTex: THREE.Texture;
  if (hdriTex) {
    pmrem.compileEquirectangularShader();
    envTex = pmrem.fromEquirectangular(hdriTex).texture;
  } else {
    const envScene = new THREE.Scene();
    const skyTex = getBiomeSkyDomeTexture(renderer, mapId);
    const skyGeo = new THREE.SphereGeometry(195, 24, 16);
    const skyDomeMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyDomeMat);
    skyDome.rotation.y = -Math.PI * 0.42;
    envScene.add(skyDome);

    const groundGeo = new THREE.SphereGeometry(188, 16, 8, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48);
    const groundMat = new THREE.MeshBasicMaterial({
      color: map?.hemiGroundColor ?? '#3b2e26',
      side: THREE.BackSide,
    });
    const groundBowl = new THREE.Mesh(groundGeo, groundMat);
    envScene.add(groundBowl);

    envTex = pmrem.fromScene(envScene, 0.035).texture;
    skyGeo.dispose();
    skyDomeMat.dispose();
    groundGeo.dispose();
    groundMat.dispose();
  }

  scene.environment = envTex;
  scene.environmentIntensity =
    mapId === 'neon-rooftop' || mapId === 'borealis-citadel'
      ? 0.55
      : mapId === 'cyber-harbor'
        ? 0.72
        : 0.65;

  pmrem.dispose();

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
  surfaces: RealSurfaceTextures,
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
          ? new THREE.CylinderGeometry(b.w * 0.44, b.w * 0.44, 0.08, 20)
          : new THREE.PlaneGeometry(b.w * 0.9, b.d * 0.85);
      if (b.id !== 'fountain-base') waterGeo.rotateX(-Math.PI / 2);
      const waterUv = waterGeo.attributes.uv;
      if (waterUv) {
        for (let i = 0; i < waterUv.count; i++) {
          waterUv.setXY(i, waterUv.getX(i) * 3.5, waterUv.getY(i) * 3.5);
        }
        waterUv.needsUpdate = true;
      }
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x0e4756,
        normalMap: surfaces.waterNor,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.08,
        metalness: 0.45,
        envMapIntensity: 1.35,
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
        map: surfaces.shingleDiff,
        normalMap: surfaces.shingleNor,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughnessMap: surfaces.shingleRough,
        color: 0x3b6e66,
        roughness: 0.84,
        metalness: 0.1,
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
        map: surfaces.shingleDiff,
        normalMap: surfaces.shingleNor,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: surfaces.shingleRough,
        color: 0x3b495e,
        roughness: 0.72,
        metalness: 0.2,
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
        map: surfaces.shingleDiff,
        normalMap: surfaces.shingleNor,
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughnessMap: surfaces.shingleRough,
        color: mapId === 'estate-garden' ? 0x3a6452 : 0x5c4438,
        roughness: 0.82,
        metalness: 0.08,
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
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 2.8, 10);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: surfaces.barkDiff,
      normalMap: surfaces.barkNor,
      normalScale: new THREE.Vector2(1.35, 1.35),
      color: 0x8a6d56,
      roughness: 0.92,
    });
    const foliageGeo = createBotanicalClusterGeo(3.4, 3.8);
    const foliageMat = new THREE.MeshStandardMaterial({
      map: surfaces.foliageCardDiff,
      normalMap: surfaces.foliageCardNor,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: surfaces.foliageCardRough,
      color: 0xffffff,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.72,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const leaves = new THREE.InstancedMesh(foliageGeo, foliageMat, count * 2);
    const tint = new THREE.Color();
    const pinePalette = [0x4c786a, 0x628c7d, 0x88a89f, 0xbfcfd6];

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.14;
      const dist = map.halfExtent + 9 + rand() * 24;
      const px = Math.cos(angle) * dist;
      const pz = Math.sin(angle) * dist;
      const s = 0.85 + rand() * 0.7;

      dummy.position.set(px, 1.3 * s, pz);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 3.6 * s, pz);
      dummy.scale.set(s * 1.1, s * 1.0, s * 1.1);
      dummy.updateMatrix();
      leaves.setMatrixAt(i * 2, dummy.matrix);
      leaves.setColorAt(i * 2, tint.setHex(pinePalette[i % pinePalette.length]));

      dummy.position.set(px, 5.1 * s, pz);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(s * 0.78, s * 0.82, s * 0.78);
      dummy.updateMatrix();
      leaves.setMatrixAt(i * 2 + 1, dummy.matrix);
      leaves.setColorAt(i * 2 + 1, tint.setHex(0xd4e2ea));
    }
    trunks.computeBoundingSphere();
    leaves.computeBoundingSphere();
    root.add(trunks, leaves);
    disposables.push(trunkGeo, trunkMat, foliageGeo, foliageMat);
  } else if (map.id === 'helios-outpost') {
    const count = 28;
    const mesaGeo = new THREE.CylinderGeometry(1.8, 3.6, 7.5, 16);
    const mesaUv = mesaGeo.attributes.uv;
    if (mesaUv) {
      for (let i = 0; i < mesaUv.count; i++) {
        mesaUv.setXY(i, mesaUv.getX(i) * 3.0, mesaUv.getY(i) * 2.0);
      }
      mesaUv.needsUpdate = true;
    }
    const mesaMat = new THREE.MeshStandardMaterial({
      map: surfaces.naturalRockDiff,
      normalMap: surfaces.naturalRockNor,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: surfaces.naturalRockRough,
      color: 0xc27044,
      roughness: 0.92,
    });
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
      tint.setHex(0xc87a4e).offsetHSL(0, 0, (rand() - 0.5) * 0.12);
      mesas.setColorAt(i, tint);
    }
    mesas.computeBoundingSphere();
    root.add(mesas);
    disposables.push(mesaGeo, mesaMat);
  } else if (map.id === 'estate-garden') {
    const treeCount = 30;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 2.4, 10);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: surfaces.barkDiff,
      normalMap: surfaces.barkNor,
      normalScale: new THREE.Vector2(1.3, 1.3),
      color: 0x8a6d56,
      roughness: 0.92,
    });
    const crownGeo = createBotanicalClusterGeo(2.5, 3.8);
    const crownMat = new THREE.MeshStandardMaterial({
      map: surfaces.foliageCardDiff,
      normalMap: surfaces.foliageCardNor,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: surfaces.foliageCardRough,
      color: 0xffffff,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.7,
    });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const foliage = new THREE.InstancedMesh(crownGeo, crownMat, treeCount * 2);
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

      tint.setHex(0x699a62).offsetHSL((rand() - 0.5) * 0.05, 0, (rand() - 0.5) * 0.08);
      dummy.position.set(Math.cos(angle) * dist, 3.4 * s, Math.sin(angle) * dist);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      foliage.setMatrixAt(i * 2, dummy.matrix);
      foliage.setColorAt(i * 2, tint);

      dummy.position.set(Math.cos(angle) * dist, 5.1 * s, Math.sin(angle) * dist);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(s * 0.74, s * 0.78, s * 0.74);
      dummy.updateMatrix();
      foliage.setMatrixAt(i * 2 + 1, dummy.matrix);
      foliage.setColorAt(i * 2 + 1, tint);
    }
    trunks.computeBoundingSphere();
    foliage.computeBoundingSphere();
    root.add(trunks, foliage);
    disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);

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
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 2.8, 10);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: surfaces.barkDiff,
      normalMap: surfaces.barkNor,
      normalScale: new THREE.Vector2(1.35, 1.35),
      color: 0x846850,
      roughness: 0.92,
    });
    const spruceGeo = createBotanicalClusterGeo(3.3, 3.6);
    const spruceMat = new THREE.MeshStandardMaterial({
      map: surfaces.foliageCardDiff,
      normalMap: surfaces.foliageCardNor,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: surfaces.foliageCardRough,
      color: 0xffffff,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.72,
    });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const spruces = new THREE.InstancedMesh(spruceGeo, spruceMat, count * 2);
    const tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.15;
      const dist = map.halfExtent + 8 + rand() * 24;
      const s = 0.9 + rand() * 0.7;
      dummy.position.set(Math.cos(angle) * dist, 1.3 * s, Math.sin(angle) * dist);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      tint.setHex(0x4f7858).offsetHSL(0, 0, (rand() - 0.5) * 0.1);
      dummy.position.set(Math.cos(angle) * dist, 3.4 * s, Math.sin(angle) * dist);
      dummy.scale.set(s * 1.1, s, s * 1.1);
      dummy.updateMatrix();
      spruces.setMatrixAt(i * 2, dummy.matrix);
      spruces.setColorAt(i * 2, tint);

      dummy.position.set(Math.cos(angle) * dist, 4.9 * s, Math.sin(angle) * dist);
      dummy.rotation.set(0, rand() * Math.PI, 0);
      dummy.scale.set(s * 0.75, s * 0.8, s * 0.75);
      dummy.updateMatrix();
      spruces.setMatrixAt(i * 2 + 1, dummy.matrix);
      spruces.setColorAt(i * 2 + 1, tint);
    }
    trunks.computeBoundingSphere();
    spruces.computeBoundingSphere();
    root.add(trunks, spruces);
    disposables.push(trunkGeo, trunkMat, spruceGeo, spruceMat);

    const cabinCount = 10;
    const cabinGeo = createBeveledBoxGeometry(4.2, 2.8, 5.2, 0.15, 2.5);
    const cabinMat = new THREE.MeshStandardMaterial({
      map: surfaces.sidingDiff ?? surfaces.clapboardDiff,
      normalMap: surfaces.sidingNor,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: surfaces.sidingRough,
      color: 0x8b6246,
      roughness: 0.82,
    });
    const cabinRoofGeo = new THREE.ConeGeometry(3.7, 2.1, 4);
    const cabinRoofMat = new THREE.MeshStandardMaterial({
      map: surfaces.shingleDiff,
      normalMap: surfaces.shingleNor,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: surfaces.shingleRough,
      color: 0x4a3b34,
      roughness: 0.84,
    });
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
    const towerGeo = createBeveledBoxGeometry(12, 60, 12, 0.35, 8);
    const towerMat = new THREE.MeshStandardMaterial({
      map: surfaces.skyscraperDiff,
      roughnessMap: surfaces.skyscraperRough,
      normalMap: surfaces.weatheredConcreteNor,
      normalScale: new THREE.Vector2(0.45, 0.45),
      color: 0x4b5c78,
      roughness: 0.52,
      metalness: 0.42,
    });
    const antennaGeo = new THREE.CylinderGeometry(0.15, 0.3, 14, 8);
    const antennaMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.0,
      roughness: 0.2,
      metalness: 0.5,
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

      tint.setHex(0x4b5c78).offsetHSL(0, 0, (rand() - 0.5) * 0.1);
      towers.setColorAt(i, tint);
    }
    towers.computeBoundingSphere();
    antennas.computeBoundingSphere();
    root.add(towers, antennas);
    disposables.push(towerGeo, towerMat, antennaGeo, antennaMat);
  } else if (map.id === 'oasis-temple') {
    const count = 28;
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 7.0, 10);
    const trunkMat = new THREE.MeshStandardMaterial({
      map: surfaces.barkDiff,
      normalMap: surfaces.barkNor,
      normalScale: new THREE.Vector2(1.4, 1.4),
      color: 0x927254,
      roughness: 0.92,
    });
    const canopyGeo = createBotanicalClusterGeo(4.4, 2.4);
    const canopyMat = new THREE.MeshStandardMaterial({
      map: surfaces.foliageCardDiff,
      normalMap: surfaces.foliageCardNor,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: surfaces.foliageCardRough,
      color: 0xffffff,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.72,
    });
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

      dummy.position.set(Math.cos(angle) * dist, 6.8 * s, Math.sin(angle) * dist);
      dummy.rotation.set((rand() - 0.5) * 0.15, rand() * Math.PI, (rand() - 0.5) * 0.15);
      dummy.scale.set(s * 1.18, s * 0.9, s * 1.18);
      dummy.updateMatrix();
      canopies.setMatrixAt(i, dummy.matrix);

      tint.setHex(0x6aa356).offsetHSL((rand() - 0.5) * 0.06, 0, (rand() - 0.5) * 0.1);
      canopies.setColorAt(i, tint);
    }
    palms.computeBoundingSphere();
    canopies.computeBoundingSphere();
    root.add(palms, canopies);
    disposables.push(trunkGeo, trunkMat, canopyGeo, canopyMat);
  } else if (map.id === 'cyber-harbor') {
    // Deep rippled harbor water + industrial corrugated gantry cranes
    const waterGeo = new THREE.RingGeometry(map.halfExtent + 2.5, map.halfExtent + 95, 48);
    waterGeo.rotateX(-Math.PI / 2);
    const wUv = waterGeo.attributes.uv;
    if (wUv) {
      for (let i = 0; i < wUv.count; i++) {
        wUv.setXY(i, wUv.getX(i) * 14.0, wUv.getY(i) * 14.0);
      }
      wUv.needsUpdate = true;
    }
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0b3142,
      normalMap: surfaces.waterNor,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.08,
      metalness: 0.48,
      envMapIntensity: 1.4,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = -0.55;
    root.add(water);
    disposables.push(waterGeo, waterMat);

    const craneCount = 8;
    const legGeo = createBeveledBoxGeometry(1.4, 22, 1.4, 0.12, 3);
    const beamGeo = createBeveledBoxGeometry(14, 1.8, 2.2, 0.14, 3);
    const craneMat = new THREE.MeshStandardMaterial({
      map: surfaces.corrugatedSteelDiff,
      normalMap: surfaces.corrugatedNor,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: surfaces.corrugatedRough,
      color: 0xd96628,
      roughness: 0.62,
      metalness: 0.48,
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
    // Autumn Maple & Sakura trees + Crimson Lacquered Torii Perimeter Pillars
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
      map: surfaces.woodPlankDiff,
      normalMap: surfaces.woodPlankNor ?? surfaces.naturalRockNor,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: surfaces.woodPlankRough ?? null,
      bumpMap: surfaces.woodPlankNor ? null : surfaces.woodPlankBump,
      bumpScale: 0.03,
      color: liftPolyHavenTint(0xdc2626, 0.28),
      roughness: 0.56,
      metalness: 0.14,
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
    const lanternStandMat = new THREE.MeshStandardMaterial({
      map: surfaces.naturalRockDiff,
      normalMap: surfaces.naturalRockNor,
      roughnessMap: surfaces.naturalRockRough,
      color: 0x76828e,
      roughness: 0.88,
    });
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
    addDesertHighwayBackdrop(map, root, renderer, disposables);
  } else {
    const count = 26;
    const shardGeo = new THREE.DodecahedronGeometry(1.4, 1);
    const shardMat = new THREE.MeshStandardMaterial({
      map: surfaces.naturalRockDiff,
      normalMap: surfaces.naturalRockNor,
      roughnessMap: surfaces.naturalRockRough,
      color: accentColor,
      roughness: 0.65,
      metalness: 0.2,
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

  const hdriTex = getBiomeHdriTexture(map.id);
  const skyPreset = getSkyDomePresetForMap(map.id);
  const skyDomeTex = getBiomeSkyDomeTexture(renderer, map.id);
  if (hdriTex) {
    scene.background = hdriTex;
    scene.backgroundIntensity = skyPreset === 'twilight' ? 0.92 : 1.04;
    scene.backgroundBlurriness = 0.0;
  } else {
    scene.background = new THREE.Color(map.fogColor);
  }
  scene.fog = new THREE.FogExp2(map.fogColor, map.fogDensity);
  const surfaces = getRealSurfaceTextures(renderer);

  // Retain Sky instance off-screen for BuiltArenaScene compatibility, use HDRI background when preloaded
  const { sky: skyMesh, sunDir } = createConfiguredSky(map.id, false);
  skyMesh.visible = false;
  root.add(skyMesh);
  disposables.push(skyMesh.geometry, skyMesh.material);

  const skyDomeGeo = new THREE.SphereGeometry(195, 36, 24);
  const skyDomeMat = new THREE.MeshBasicMaterial({
    map: skyDomeTex,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(skyDomeGeo, skyDomeMat);
  skyDome.visible = !hdriTex;
  skyDome.rotation.y = -Math.PI * 0.42;
  root.add(skyDome);
  disposables.push(skyDomeGeo, skyDomeMat);

  const sunPosition = sunDir.clone().multiplyScalar(84);

  // Empty hidden cloudLayer handle for BuiltArenaScene compatibility (clouds live seamlessly inside the volumetric sky dome)
  const cloudGeo = new THREE.SphereGeometry(0.1, 4, 4);
  const cloudMat = new THREE.MeshBasicMaterial({ visible: false });
  const cloudInst = new THREE.Mesh(cloudGeo, cloudMat);
  cloudInst.visible = false;
  disposables.push(cloudGeo, cloudMat);

  // Pillar 3: Balanced 3-Point Lighting with tightened Shadow Camera Bounds (2048x2048)
  const hemi = new THREE.HemisphereLight(map.hemiSkyColor, map.hemiGroundColor, skyPreset === 'twilight' ? 0.34 : 0.38);
  root.add(hemi);

  const keyLight = new THREE.DirectionalLight(map.sunColor, Math.min(2.15, map.sunIntensity * 0.74));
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

  const rimLight = new THREE.DirectionalLight(map.hemiSkyColor, 0.46);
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
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: surfaces.wetConcreteRough,
      color: liftPolyHavenTint(0x646e78, 0.44),
      roughness: 0.92,
      metalness: 0.14,
    });
  } else if ((map.id === 'neon-rooftop' || map.id === 'cyber-harbor') && (surfaces.ph.metalPlate || metalPbr)) {
    const mp = surfaces.ph.metalPlate;
    floorMat = new THREE.MeshStandardMaterial({
      map: mp?.diff ?? metalPbr!.diff,
      normalMap: mp?.nor ?? metalPbr!.nor,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: mp?.rough ?? metalPbr!.rough,
      color: liftPolyHavenTint(map.id === 'neon-rooftop' ? 0x3b4d63 : 0x5c7288, 0.36),
      roughness: 0.68,
      metalness: 0.34,
    });
  } else if ((map.id === 'helios-outpost' || map.id === 'oasis-temple' || map.id === 'dusty-highway') && (surfaces.sandDiff || canyonPbr)) {
    floorMat = new THREE.MeshStandardMaterial({
      map: surfaces.sandDiff ?? canyonPbr!.diff,
      normalMap: surfaces.sandNor ?? canyonPbr!.nor,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: surfaces.sandRough ?? canyonPbr!.rough,
      color: liftPolyHavenTint(
        map.id === 'oasis-temple' ? 0xe0b47a : map.id === 'dusty-highway' ? 0xd0925c : 0xc48b5c,
        0.34,
      ),
      roughness: 0.9,
      metalness: 0.03,
    });
  } else if (map.id === 'borealis-citadel' && (surfaces.snowDiff || icePbr)) {
    floorMat = new THREE.MeshStandardMaterial({
      map: surfaces.snowDiff ?? icePbr!.diff,
      normalMap: surfaces.snowNor ?? icePbr!.nor,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: surfaces.snowRough ?? icePbr!.rough,
      color: liftPolyHavenTint(0xcbe2f6, 0.45),
      roughness: 0.56,
      metalness: 0.1,
    });
  } else if (map.id === 'estate-garden' || map.id === 'pleasant-suburbs') {
    const grassTex = surfaces.grassDiff ?? createStylizedBiomeFloorColor(map, renderer);
    if (!surfaces.grassDiff) customFloorColorTex = grassTex as THREE.CanvasTexture;
    floorMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      normalMap: surfaces.grassNor,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: surfaces.grassRough,
      color: surfaces.grassDiff ? liftPolyHavenTint(0x78a852, 0.38) : 0xe2e8f0,
      roughness: 0.9,
      metalness: 0.02,
    });
  } else if (map.id === 'tilted-boulevard') {
    floorMat = new THREE.MeshStandardMaterial({
      map: surfaces.wetConcreteDiff,
      normalMap: surfaces.wetConcreteNor,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: surfaces.wetConcreteRough,
      color: liftPolyHavenTint(0x88929e, 0.45),
      roughness: 0.92,
      metalness: 0.12,
    });
  } else if (map.id === 'safehouse-manor') {
    floorMat = new THREE.MeshStandardMaterial({
      map: surfaces.woodPlankDiff,
      normalMap: surfaces.woodPlankNor ?? surfaces.naturalRockNor,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: surfaces.woodPlankRough ?? null,
      bumpMap: surfaces.woodPlankNor ? null : surfaces.woodPlankBump,
      bumpScale: 0.045,
      color: liftPolyHavenTint(0xc4956a, 0.4),
      roughness: 0.76,
      metalness: 0.05,
    });
  } else if (map.id === 'zen-pagoda') {
    floorMat = new THREE.MeshStandardMaterial({
      map: surfaces.zenStoneDiff,
      normalMap: surfaces.naturalRockNor,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: surfaces.naturalRockRough,
      bumpMap: surfaces.zenStoneBump,
      bumpScale: 0.045,
      color: liftPolyHavenTint(0xa8b2bc, 0.44),
      roughness: 0.84,
      metalness: 0.06,
    });
  } else {
    customFloorColorTex = createStylizedBiomeFloorColor(map, renderer);
    const reliefPbr = canyonPbr ?? foundryPbr;
    floorMat = new THREE.MeshStandardMaterial({
      map: customFloorColorTex,
      normalMap: reliefPbr?.nor ?? surfaces.weatheredConcreteNor,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: reliefPbr?.rough ?? surfaces.weatheredConcreteRough,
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

  // Outer sculpted rolling basin terrain with tiled real-world Poly Haven biome PBR textures on ALL 12 maps
  const outerTerrainGeo = createLowPolyOuterTerrain(map);
  const isGreenOuter = map.id === 'pleasant-suburbs' || map.id === 'estate-garden';
  const isDesertOuter = map.id === 'dusty-highway' || map.id === 'helios-outpost' || map.id === 'oasis-temple';
  const isIceOuter = map.id === 'borealis-citadel';
  const outerDiff = isGreenOuter
    ? surfaces.grassDiff ?? surfaces.foliageLeafDiff
    : isDesertOuter
      ? surfaces.sandDiff ?? canyonPbr?.diff ?? surfaces.naturalRockDiff
      : isIceOuter
        ? surfaces.snowDiff ?? icePbr?.diff ?? surfaces.naturalRockDiff
        : map.id === 'obsidian-foundry' || map.id === 'tilted-boulevard' || map.id === 'neon-rooftop'
          ? surfaces.weatheredConcreteDiff
          : surfaces.naturalRockDiff;
  const outerNor = isGreenOuter
    ? surfaces.grassNor
    : isDesertOuter
      ? surfaces.sandNor ?? canyonPbr?.nor ?? surfaces.naturalRockNor
      : isIceOuter
        ? surfaces.snowNor ?? icePbr?.nor ?? surfaces.naturalRockNor
        : map.id === 'obsidian-foundry' || map.id === 'tilted-boulevard' || map.id === 'neon-rooftop'
          ? surfaces.weatheredConcreteNor
          : surfaces.naturalRockNor;
  const outerRough = isGreenOuter
    ? surfaces.grassRough
    : isDesertOuter
      ? surfaces.sandRough ?? canyonPbr?.rough ?? surfaces.naturalRockRough
      : isIceOuter
        ? surfaces.snowRough ?? icePbr?.rough ?? surfaces.naturalRockRough
        : map.id === 'obsidian-foundry' || map.id === 'tilted-boulevard' || map.id === 'neon-rooftop'
          ? surfaces.weatheredConcreteRough
          : surfaces.naturalRockRough;

  const outerTerrainMat = new THREE.MeshStandardMaterial({
    map: outerDiff,
    normalMap: outerNor,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: outerRough,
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
      opacity: 0.42,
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
    map.id === 'helios-outpost' || map.id === 'oasis-temple' || map.id === 'dusty-highway'
      ? {
          diff: surfaces.sandDiff ?? canyonPbr?.diff ?? surfaces.naturalRockDiff,
          nor: surfaces.sandNor ?? canyonPbr?.nor ?? surfaces.naturalRockNor,
          rough: surfaces.sandRough ?? canyonPbr?.rough ?? surfaces.naturalRockRough,
        }
      : map.id === 'borealis-citadel'
        ? {
            diff: surfaces.snowDiff ?? icePbr?.diff ?? surfaces.naturalRockDiff,
            nor: surfaces.snowNor ?? icePbr?.nor ?? surfaces.naturalRockNor,
            rough: surfaces.snowRough ?? icePbr?.rough ?? surfaces.naturalRockRough,
          }
        : map.id === 'cyber-harbor' || map.id === 'neon-rooftop'
          ? {
              diff: surfaces.metalPlateDiff,
              nor: surfaces.metalPlateNor,
              rough: surfaces.metalPlateRough,
            }
          : {
              diff: surfaces.weatheredConcreteDiff,
              nor: surfaces.weatheredConcreteNor,
              rough: surfaces.weatheredConcreteRough,
            };

  const steelMat = new THREE.MeshStandardMaterial({
    map: surfaces.metalPlateDiff,
    color: liftPolyHavenTint(
      map.id === 'obsidian-foundry' || map.id === 'tilted-boulevard' ? 0x5c6674 : 0x6e8096,
      0.42,
    ),
    normalMap: surfaces.metalPlateNor,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: surfaces.metalPlateRough,
    roughness: 0.52,
    metalness: 0.54,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    map: surfaces.weatheredConcreteDiff,
    color: liftPolyHavenTint(0x363e4a, 0.36),
    normalMap: surfaces.weatheredConcreteNor,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: surfaces.weatheredConcreteRough,
    roughness: 0.76,
    metalness: 0.24,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: map.accentColor,
    emissive: map.accentColor,
    emissiveIntensity: 0.72,
    roughness: 0.28,
    metalness: 0.42,
  });
  const containerColor =
    map.id === 'helios-outpost'
      ? '#d48653'
      : map.id === 'borealis-citadel'
        ? '#558cbb'
        : map.id === 'oasis-temple'
          ? '#d6a44b'
          : map.id === 'zen-pagoda'
            ? '#b83737'
            : map.id === 'estate-garden'
              ? '#497d56'
              : '#6a7989';
  const containerMat = new THREE.MeshStandardMaterial({
    map: surfaces.metalPlateDiff,
    color: liftPolyHavenTint(containerColor, 0.42),
    normalMap: surfaces.corrugatedNor,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: surfaces.corrugatedRough,
    roughness: 0.74,
    metalness: 0.3,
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

  // Grounded embedded shattered concrete & rock debris across combat yards
  if (map.id === 'obsidian-foundry' || map.id === 'tilted-boulevard') {
    const rubbleCount = 120;
    const rubbleGeo = new THREE.DodecahedronGeometry(0.11, 0);
    const rubbleMat = new THREE.MeshStandardMaterial({
      map: surfaces.naturalRockDiff,
      normalMap: surfaces.naturalRockNor,
      normalScale: new THREE.Vector2(1.0, 1.0),
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.04,
    });
    const rubbleInst = new THREE.InstancedMesh(rubbleGeo, rubbleMat, rubbleCount);
    rubbleInst.receiveShadow = true;
    const rRand = seededRand(817);
    const rDummy = new THREE.Object3D();
    const rCol = new THREE.Color();
    const rPal = [0x3b4046, 0x4b5158, 0x585248, 0x2e3338, 0x625f58];
    for (let i = 0; i < rubbleCount; i++) {
      const rx = (rRand() * 2 - 1) * (map.halfExtent - 2.5);
      const rz = (rRand() * 2 - 1) * (map.halfExtent - 2.5);
      const sXZ = 0.7 + rRand() * 1.45;
      const sY = 0.16 + rRand() * 0.22;
      rDummy.position.set(rx, 0.012, rz);
      rDummy.rotation.set(rRand() * 0.35, rRand() * Math.PI, rRand() * 0.35);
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

  // Stratified Low-Poly Perimeter Cliffs & Mountain Silhouettes with Natural Rock PBR
  const cliffColors: Record<MapId, number> = {
    'tilted-boulevard': 0x566475,
    'pleasant-suburbs': 0x436e42,
    'dusty-highway': 0xb5693c,
    'obsidian-foundry': 0x38404d,
    'helios-outpost': 0xb5693c,
    'borealis-citadel': 0x647a94,
    'estate-garden': 0x436e42,
    'safehouse-manor': 0x544a40,
    'neon-rooftop': 0x263244,
    'oasis-temple': 0xc88442,
    'cyber-harbor': 0x3b5268,
    'zen-pagoda': 0x694e40,
  };
  const cliffColor = cliffColors[map.id] ?? 0x38404d;
  const cliffMat = new THREE.MeshStandardMaterial({
    map: surfaces.naturalRockDiff,
    normalMap: surfaces.naturalRockNor,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: surfaces.naturalRockRough,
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
    map: structurePbr.diff,
    normalMap: structurePbr.nor,
    normalScale: new THREE.Vector2(map.id === 'obsidian-foundry' ? 0.8 : 0.9, map.id === 'obsidian-foundry' ? 0.8 : 0.9),
    roughnessMap: structurePbr.rough,
    color: liftPolyHavenTint(map.id === 'obsidian-foundry' ? 0x6f767e : map.structureTint, 0.44),
    roughness: map.id === 'obsidian-foundry' ? 0.84 : 0.78,
    metalness: map.id === 'obsidian-foundry' ? 0.14 : 0.2,
  });
  disposables.push(defaultBoxMat);

  const facadeAcc = createFacadeAccumulator();
  for (const b of map.boxes) {
    const useColorMap = !b.color && Boolean(structurePbr?.diff);
    let mat: THREE.MeshStandardMaterial = defaultBoxMat;
    if (b.facade === 'brick') {
      mat = new THREE.MeshStandardMaterial({
        map: surfaces.brickDiff ?? null,
        normalMap: surfaces.brickNor,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughnessMap: surfaces.brickRough,
        color: surfaces.brickDiff ? liftPolyHavenTint(b.color ?? '#9d4332', 0.48) : new THREE.Color(b.color ?? '#8b3a2b').multiplyScalar(0.84),
        roughness: 0.86,
        metalness: 0.06,
      });
      disposables.push(mat);
    } else if (b.facade === 'suburban') {
      const sidingTint = liftPolyHavenTint(b.color ?? '#e2e8f0', 0.48);
      mat = new THREE.MeshStandardMaterial({
        map: surfaces.sidingDiff ?? surfaces.clapboardDiff,
        normalMap: surfaces.sidingNor,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughnessMap: surfaces.sidingRough,
        color: surfaces.sidingDiff ? sidingTint : new THREE.Color(b.color ?? '#e2e8f0').multiplyScalar(0.84),
        roughness: 0.74,
        metalness: 0.05,
      });
      disposables.push(mat);
    } else if (b.facade === 'storefront' || b.facade === 'diner') {
      mat = new THREE.MeshStandardMaterial({
        map: surfaces.concreteDiff ?? surfaces.stuccoDiff,
        normalMap: surfaces.concreteNor,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughnessMap: surfaces.concreteRough,
        color: liftPolyHavenTint(b.color ?? '#cbd5e1', 0.44),
        roughness: 0.78,
        metalness: 0.08,
      });
      disposables.push(mat);
    } else if (b.facade === 'industrial') {
      const isOxideWall = b.color === '#783b34' || b.color === '#783a34';
      mat = new THREE.MeshStandardMaterial({
        map: isOxideWall && b.h < 5.2 ? surfaces.rustMetalDiff : surfaces.metalPlateDiff,
        normalMap: isOxideWall && b.h < 5.2 ? surfaces.rustMetalNor : surfaces.corrugatedNor,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: isOxideWall && b.h < 5.2 ? surfaces.rustMetalRough : surfaces.corrugatedRough,
        color: liftPolyHavenTint(isOxideWall ? 0xa34c42 : 0x8e9aa8, 0.4),
        roughness: 0.74,
        metalness: 0.44,
      });
      disposables.push(mat);
    } else if (b.kind === 'cover' && (map.id === 'obsidian-foundry' || map.id === 'tilted-boulevard')) {
      if (b.id.startsWith('tb-planter')) {
        mat = hazardBarrierMat;
      } else {
        const cargoTint =
          b.color === '#7a3830'
            ? 0xa94a3d
            : b.color === '#48523d'
              ? 0x627352
              : 0x5c6d80;
        mat = new THREE.MeshStandardMaterial({
          map: surfaces.metalPlateDiff,
          normalMap: surfaces.corrugatedNor,
          normalScale: new THREE.Vector2(1.15, 1.15),
          roughnessMap: surfaces.corrugatedRough,
          color: liftPolyHavenTint(cargoTint, 0.36),
          roughness: 0.76,
          metalness: 0.38,
        });
        disposables.push(mat);
      }
    } else if (b.color) {
      if (b.id.startsWith('hedge-')) {
        mat = new THREE.MeshStandardMaterial({
          map: surfaces.grassDiff ?? surfaces.foliageLeafDiff,
          normalMap: surfaces.grassNor,
          normalScale: new THREE.Vector2(1.05, 1.05),
          roughnessMap: surfaces.grassRough,
          color: liftPolyHavenTint(b.color, 0.42),
          roughness: 0.9,
          metalness: 0.02,
        });
      } else if (map.id === 'helios-outpost' || map.id === 'oasis-temple' || map.id === 'dusty-highway') {
        mat = new THREE.MeshStandardMaterial({
          map: surfaces.sandDiff ?? canyonPbr?.diff ?? surfaces.naturalRockDiff,
          normalMap: surfaces.sandNor ?? canyonPbr?.nor ?? surfaces.naturalRockNor,
          normalScale: new THREE.Vector2(0.9, 0.9),
          roughnessMap: surfaces.sandRough ?? canyonPbr?.rough ?? surfaces.naturalRockRough,
          color: liftPolyHavenTint(b.color, 0.42),
          roughness: 0.84,
          metalness: 0.05,
        });
      } else if (map.id === 'borealis-citadel') {
        mat = new THREE.MeshStandardMaterial({
          map: surfaces.snowDiff ?? icePbr?.diff ?? surfaces.naturalRockDiff,
          normalMap: surfaces.snowNor ?? icePbr?.nor ?? surfaces.naturalRockNor,
          normalScale: new THREE.Vector2(0.9, 0.9),
          roughnessMap: surfaces.snowRough ?? icePbr?.rough ?? surfaces.naturalRockRough,
          color: liftPolyHavenTint(b.color, 0.42),
          roughness: 0.68,
          metalness: 0.14,
        });
      } else if (
        map.id === 'safehouse-manor' &&
        (b.color === '#5c3a21' || b.id.includes('wood') || b.id.includes('railing') || b.id.includes('balcony') || b.id.includes('cabin'))
      ) {
        mat = new THREE.MeshStandardMaterial({
          map: surfaces.woodPlankDiff,
          normalMap: surfaces.woodPlankNor ?? surfaces.naturalRockNor,
          normalScale: new THREE.Vector2(0.9, 0.9),
          roughnessMap: surfaces.woodPlankRough ?? null,
          color: liftPolyHavenTint(b.color, 0.42),
          roughness: 0.78,
          metalness: 0.06,
        });
      } else if (map.id === 'zen-pagoda' && b.color === '#b91c1c') {
        mat = new THREE.MeshStandardMaterial({
          map: surfaces.woodPlankDiff,
          normalMap: surfaces.woodPlankNor ?? surfaces.naturalRockNor,
          normalScale: new THREE.Vector2(0.9, 0.9),
          roughnessMap: surfaces.woodPlankRough ?? null,
          color: liftPolyHavenTint(0xdc2626, 0.28),
          roughness: 0.56,
          metalness: 0.14,
        });
      } else if ((map.id === 'cyber-harbor' || map.id === 'neon-rooftop') && b.kind === 'cover') {
        mat = new THREE.MeshStandardMaterial({
          map: surfaces.metalPlateDiff,
          normalMap: surfaces.metalPlateNor,
          normalScale: new THREE.Vector2(1.0, 1.0),
          roughnessMap: surfaces.metalPlateRough,
          color: liftPolyHavenTint(b.color, 0.42),
          roughness: 0.64,
          metalness: 0.42,
        });
      } else {
        mat = new THREE.MeshStandardMaterial({
          map: surfaces.weatheredConcreteDiff,
          normalMap: surfaces.weatheredConcreteNor,
          normalScale: new THREE.Vector2(0.8, 0.8),
          roughnessMap: surfaces.weatheredConcreteRough,
          color: liftPolyHavenTint(b.color, 0.42),
          roughness: b.kind === 'tower' ? 0.72 : 0.82,
          metalness: b.kind === 'tower' ? 0.16 : 0.1,
        });
      }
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
      surfaces,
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
    map: structurePbr.diff,
    normalMap: structurePbr.nor,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: structurePbr.rough,
    color: new THREE.Color(map.structureTint).lerp(new THREE.Color(0xe2e8f0), 0.08),
    roughness: 0.8,
    metalness: 0.14,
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
    map: structurePbr.diff,
    normalMap: structurePbr.nor,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: structurePbr.rough,
    color: new THREE.Color(map.structureTint).multiplyScalar(0.76),
    roughness: 0.84,
    metalness: map.id === 'obsidian-foundry' || map.id === 'neon-rooftop' || map.id === 'cyber-harbor' ? 0.3 : 0.08,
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
    const gltfProp = assetRegistry.instantiateDynamicProp(kind, c.size, map.id);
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

  // Poly Haven 3D environment dressing: ferns, weathered boulders, and old tyres grounded around the arena perimeter
  const scatterRand = seededRand(map.id.length * 131 + 42);
  const boulderCount = isGreenOuter || isDesertOuter || isIceOuter || map.id === 'zen-pagoda' || map.id === 'safehouse-manor' ? 12 : 6;
  const boulderTint = isDesertOuter
    ? 0xc47e52
    : isIceOuter
      ? 0x7d99b6
      : map.id === 'zen-pagoda'
        ? 0x8a929a
        : 0x6f7780;
  for (let i = 0; i < boulderCount; i++) {
    const angle = (i / boulderCount) * Math.PI * 2 + scatterRand() * 0.28;
    const dist = map.halfExtent + 4.2 + scatterRand() * 9.5;
    const targetH = 1.15 + scatterRand() * 1.65;
    const boulder = assetRegistry.instantiatePropVariant('boulder', targetH, 'all', boulderTint, true);
    if (boulder) {
      boulder.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
      boulder.rotation.y = scatterRand() * Math.PI * 2;
      root.add(boulder);
    }
  }

  if (isGreenOuter || map.id === 'zen-pagoda' || map.id === 'safehouse-manor' || map.id === 'oasis-temple') {
    const fernTint = map.id === 'oasis-temple' ? 0x82994a : map.id === 'zen-pagoda' ? 0x4f7f44 : 0x5c9449;
    const fernCount = 14;
    for (let i = 0; i < fernCount; i++) {
      const angle = (i / fernCount) * Math.PI * 2 + 0.19 + scatterRand() * 0.25;
      const dist = map.halfExtent + 2.4 + scatterRand() * 5.2;
      const fern = assetRegistry.instantiatePropVariant('fern', 0.85 + scatterRand() * 0.45, 'fern_b', fernTint, true);
      if (fern) {
        fern.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
        fern.rotation.y = scatterRand() * Math.PI * 2;
        root.add(fern);
      }
    }
  }

  if (map.id === 'obsidian-foundry' || map.id === 'tilted-boulevard' || map.id === 'dusty-highway' || map.id === 'cyber-harbor') {
    const tyrePositions: Array<[number, number, number]> = [
      [-map.halfExtent + 2.8, map.halfExtent - 3.2, 0.2],
      [map.halfExtent - 3.1, -map.halfExtent + 3.4, 1.1],
      [-map.halfExtent + 3.4, -map.halfExtent + 2.9, 2.2],
      [map.halfExtent - 2.9, map.halfExtent - 3.0, 0.7],
    ];
    for (const [tx, tz, ry] of tyrePositions) {
      const tyre = assetRegistry.instantiatePropVariant('tyre', 0.68, 'all', 0x2a2f36, true);
      if (tyre) {
        tyre.position.set(tx, 0, tz);
        tyre.rotation.y = ry;
        root.add(tyre);
      }
    }
  }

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
    size: map.id === 'borealis-citadel' ? 0.15 : 0.075,
    transparent: true,
    opacity: map.id === 'borealis-citadel' ? 0.44 : 0.24,
    depthWrite: false,
    blending: map.id === 'neon-rooftop' ? THREE.AdditiveBlending : THREE.NormalBlending,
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
