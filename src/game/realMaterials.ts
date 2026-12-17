import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import brickWallUrl from '../assets/images/seamless_brick_wall_1795926535819.jpg';
import asphaltRoadUrl from '../assets/images/seamless_asphalt_road_1795926535206.jpg';
import grassTurfUrl from '../assets/images/seamless_grass_turf_1795926535680.jpg';
import concretePavementUrl from '../assets/images/seamless_concrete_pavement_1795929149190.jpg';
import woodSidingUrl from '../assets/images/seamless_wood_siding_1795929165331.jpg';

export interface PolyHavenPbrMaps {
  diff: THREE.Texture;
  nor: THREE.Texture;
  rough: THREE.Texture;
}

export interface PolyHavenLibrary {
  concreteWorn: PolyHavenPbrMaps | null;
  asphalt: PolyHavenPbrMaps | null;
  redBrick: PolyHavenPbrMaps | null;
  corrugatedIron: PolyHavenPbrMaps | null;
  metalPlate: PolyHavenPbrMaps | null;
  rustMetal: PolyHavenPbrMaps | null;
  woodPlanks: PolyHavenPbrMaps | null;
  rockFace: PolyHavenPbrMaps | null;
  grassGround: PolyHavenPbrMaps | null;
  sandGround: PolyHavenPbrMaps | null;
  snowIce: PolyHavenPbrMaps | null;
  gunGrip: PolyHavenPbrMaps | null;
}

export interface RealSurfaceTextures {
  brickDiff: THREE.Texture | null;
  asphaltDiff: THREE.Texture | null;
  grassDiff: THREE.Texture | null;
  concreteDiff: THREE.Texture | null;
  sidingDiff: THREE.Texture | null;
  brickNor: THREE.Texture;
  brickRough: THREE.Texture;
  asphaltNor: THREE.Texture;
  asphaltRough: THREE.Texture;
  grassNor: THREE.Texture;
  grassRough: THREE.Texture;
  concreteNor: THREE.Texture;
  concreteRough: THREE.Texture;
  sidingNor: THREE.Texture;
  sidingRough: THREE.Texture;
  brickBump: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  wetAsphaltRough: THREE.CanvasTexture;
  wetConcreteDiff: THREE.Texture;
  wetConcreteNor: THREE.Texture;
  wetConcreteRough: THREE.Texture;
  weatheredConcreteDiff: THREE.Texture;
  weatheredConcreteNor: THREE.Texture;
  weatheredConcreteRough: THREE.Texture;
  naturalRockDiff: THREE.Texture;
  naturalRockNor: THREE.Texture;
  naturalRockRough: THREE.Texture;
  metalPlateDiff: THREE.Texture;
  metalPlateNor: THREE.Texture;
  metalPlateRough: THREE.Texture;
  rustMetalDiff: THREE.Texture;
  rustMetalNor: THREE.Texture;
  rustMetalRough: THREE.Texture;
  sandDiff: THREE.Texture | null;
  sandNor: THREE.Texture | null;
  sandRough: THREE.Texture | null;
  snowDiff: THREE.Texture | null;
  snowNor: THREE.Texture | null;
  snowRough: THREE.Texture | null;
  gunGripDiff: THREE.Texture | null;
  gunGripNor: THREE.Texture | null;
  gunGripRough: THREE.Texture | null;
  waterNor: THREE.CanvasTexture;
  stormSkyTex: THREE.CanvasTexture;
  skyDomeDaylightTex: THREE.CanvasTexture;
  skyDomeSunsetTex: THREE.CanvasTexture;
  skyDomeTwilightTex: THREE.CanvasTexture;
  corrugatedRedDiff: THREE.Texture;
  corrugatedSteelDiff: THREE.Texture;
  corrugatedNor: THREE.Texture;
  corrugatedRough: THREE.Texture;
  cargoRedDiff: THREE.Texture;
  cargoSlateDiff: THREE.Texture;
  cargoOliveDiff: THREE.Texture;
  cargoNor: THREE.Texture;
  cargoRough: THREE.Texture;
  hazardBarrierDiff: THREE.CanvasTexture;
  hazardBarrierNor: THREE.Texture;
  hazardBarrierRough: THREE.Texture;
  shutterDoorDiff: THREE.CanvasTexture;
  shutterDoorNor: THREE.CanvasTexture;
  clapboardDiff: THREE.CanvasTexture;
  clapboardBump: THREE.CanvasTexture;
  stuccoDiff: THREE.CanvasTexture;
  stuccoBump: THREE.CanvasTexture;
  shingleDiff: THREE.CanvasTexture;
  shingleBump: THREE.CanvasTexture;
  shingleNor: THREE.CanvasTexture;
  shingleRough: THREE.CanvasTexture;
  concretePlazaDiff: THREE.CanvasTexture;
  concretePlazaBump: THREE.CanvasTexture;
  sidewalkDiff: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  woodPlankDiff: THREE.Texture;
  woodPlankNor: THREE.Texture | null;
  woodPlankRough: THREE.Texture | null;
  woodPlankBump: THREE.CanvasTexture;
  zenStoneDiff: THREE.Texture;
  zenStoneBump: THREE.CanvasTexture;
  foliageLeafDiff: THREE.CanvasTexture;
  foliageCardDiff: THREE.CanvasTexture;
  foliageCardNor: THREE.CanvasTexture;
  foliageCardRough: THREE.CanvasTexture;
  barkDiff: THREE.CanvasTexture;
  barkNor: THREE.CanvasTexture;
  soilDiff: THREE.CanvasTexture;
  soilNor: THREE.CanvasTexture;
  wireMeshDiff: THREE.CanvasTexture;
  skyscraperDiff: THREE.CanvasTexture;
  skyscraperRough: THREE.CanvasTexture;
  windowPaneDiff: THREE.CanvasTexture;
  windowPaneLitDiff: THREE.CanvasTexture;
  ph: PolyHavenLibrary;
}

const imageLoader = new THREE.TextureLoader();
const hdrLoader = new HDRLoader();
let cachedSurfaces: RealSurfaceTextures | null = null;
let realPreloadPromise: Promise<void> | null = null;
let loadedBrick: THREE.Texture | null = null;
let loadedAsphalt: THREE.Texture | null = null;
let loadedGrass: THREE.Texture | null = null;
let loadedConcrete: THREE.Texture | null = null;
let loadedSiding: THREE.Texture | null = null;

const phHdriCache = new Map<SkyDomePreset, THREE.DataTexture>();
const phLibrary: PolyHavenLibrary = {
  concreteWorn: null,
  asphalt: null,
  redBrick: null,
  corrugatedIron: null,
  metalPlate: null,
  rustMetal: null,
  woodPlanks: null,
  rockFace: null,
  grassGround: null,
  sandGround: null,
  snowIce: null,
  gunGrip: null,
};

/**
 * Lifts a biome/prop hex tint toward white so photoreal Poly Haven albedo maps keep rich color
 * without becoming crushed/muddy when multiplied by material.color.
 */
export function liftPolyHavenTint(
  hexOrColor: string | number | THREE.Color,
  liftToWhite = 0.36,
): THREE.Color {
  const c =
    hexOrColor instanceof THREE.Color
      ? hexOrColor.clone()
      : new THREE.Color(hexOrColor);
  return c.lerp(new THREE.Color(0xffffff), Math.max(0, Math.min(0.88, liftToWhite)));
}

export function getLoadedPolyHavenLibrary(): PolyHavenLibrary {
  return phLibrary;
}

export function getBiomeHdriTexture(mapId: string): THREE.DataTexture | null {
  const preset = getSkyDomePresetForMap(mapId);
  return phHdriCache.get(preset) ?? null;
}

function loadHdrSky(url: string): Promise<THREE.DataTexture | null> {
  return new Promise((resolve) => {
    hdrLoader.load(
      url,
      (tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      () => resolve(null),
    );
  });
}

function loadRawTexture(
  url: string,
  colorSpace: THREE.ColorSpace,
  maxAniso: number,
): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    imageLoader.load(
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
      () => resolve(null),
    );
  });
}

async function loadPolyHavenPbrSet(
  slot: string,
  maxAniso: number,
): Promise<PolyHavenPbrMaps | null> {
  const [diff, nor, rough] = await Promise.all([
    loadRawTexture(`/textures/ph/${slot}/diff.jpg`, THREE.SRGBColorSpace, maxAniso),
    loadRawTexture(`/textures/ph/${slot}/nor.jpg`, THREE.NoColorSpace, maxAniso),
    loadRawTexture(`/textures/ph/${slot}/rough.jpg`, THREE.NoColorSpace, maxAniso),
  ]);
  if (!diff || !nor || !rough) return null;
  return { diff, nor, rough };
}

function makeRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function finalizeCanvasTex(
  canvas: HTMLCanvasElement,
  colorSpace: THREE.ColorSpace,
  maxAniso: number,
  repeatWrap = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.wrapS = repeatWrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatWrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates pixel-accurate seamless tangent-space Normal and Roughness DataTextures
 * directly from any loaded photographic image or high-detail procedural canvas via 3x3 Sobel gradients.
 */
function deriveNormalAndRoughnessFromSource(
  source: CanvasImageSource,
  size: number,
  strength: number,
  roughBase: number,
  roughVariance: number,
  invertHeight: boolean,
  maxAniso: number,
  repeatWrap = true,
): { nor: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(source, 0, 0, size, size);
  const src = ctx.getImageData(0, 0, size, size).data;

  const height = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    const lum = (0.299 * src[o] + 0.587 * src[o + 1] + 0.114 * src[o + 2]) / 255;
    height[i] = invertHeight ? 1 - lum : lum;
  }

  const norData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  const sampleH = (x: number, y: number): number => {
    const wx = repeatWrap ? ((x % size) + size) % size : Math.max(0, Math.min(size - 1, x));
    const wy = repeatWrap ? ((y % size) + size) % size : Math.max(0, Math.min(size - 1, y));
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const o = idx * 4;

      const tl = sampleH(x - 1, y - 1);
      const tc = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const ml = sampleH(x - 1, y);
      const mr = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const bc = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;

      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      norData[o] = Math.round((nx * 0.5 + 0.5) * 255);
      norData[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      norData[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      norData[o + 3] = 255;

      // Crevices/pores (lower height) stay rougher; raised mineral/brick/leaf ridges catch specular highlights
      const rVal = Math.max(0.08, Math.min(0.98, roughBase + (1 - height[idx]) * roughVariance));
      const rb = Math.round(rVal * 255);
      roughData[o] = rb;
      roughData[o + 1] = rb;
      roughData[o + 2] = rb;
      roughData[o + 3] = 255;
    }
  }

  const norCanvas = document.createElement('canvas');
  norCanvas.width = size;
  norCanvas.height = size;
  norCanvas.getContext('2d')!.putImageData(
    new ImageData(new Uint8ClampedArray(norData.buffer), size, size),
    0,
    0,
  );

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  roughCanvas.getContext('2d')!.putImageData(
    new ImageData(new Uint8ClampedArray(roughData.buffer), size, size),
    0,
    0,
  );

  return {
    nor: finalizeCanvasTex(norCanvas, THREE.NoColorSpace, maxAniso, repeatWrap),
    rough: finalizeCanvasTex(roughCanvas, THREE.NoColorSpace, maxAniso, repeatWrap),
  };
}

function loadSeamlessImage(url: string, maxAniso: number): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    imageLoader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = Math.min(8, maxAniso);
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      () => resolve(null),
    );
  });
}

function createBrickBump(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4a4a4a';
  ctx.fillRect(0, 0, size, size);

  const rand = makeRand(101);
  const rows = 16;
  const cols = 8;
  const rh = size / rows;
  const cw = size / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const v = 165 + Math.floor(rand() * 55);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(col * cw + offset + 3, r * rh + 3, cw - 6, rh - 6);
    }
  }
  return finalizeCanvasTex(c, THREE.NoColorSpace, maxAniso);
}

function createAsphaltBump(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  const rand = makeRand(202);
  for (let i = 0; i < 18000; i++) {
    const v = 96 + Math.floor(rand() * 72);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * size, rand() * size, 1, 1);
  }
  return finalizeCanvasTex(c, THREE.NoColorSpace, maxAniso);
}

function createClapboardTextures(maxAniso: number): {
  diff: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const cDiff = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cDiff.width = cBump.width = size;
  cDiff.height = cBump.height = size;
  const ctxD = cDiff.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;
  const rand = makeRand(303);

  const plankCount = 14;
  const ph = size / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const y = i * ph;
    const g = ctxD.createLinearGradient(0, y, 0, y + ph);
    const shade = 228 + Math.floor((rand() - 0.5) * 14);
    g.addColorStop(0, `rgb(${shade - 28},${shade - 28},${shade - 26})`);
    g.addColorStop(0.18, `rgb(${shade},${shade},${shade})`);
    g.addColorStop(0.92, `rgb(${shade - 10},${shade - 10},${shade - 8})`);
    g.addColorStop(1, `rgb(${shade - 54},${shade - 54},${shade - 52})`);
    ctxD.fillStyle = g;
    ctxD.fillRect(0, y, size, ph);

    ctxD.fillStyle = 'rgba(0,0,0,0.035)';
    for (let k = 0; k < 6; k++) {
      ctxD.fillRect(rand() * size, y + rand() * ph, 40 + rand() * 120, 1.5);
    }

    const gb = ctxB.createLinearGradient(0, y, 0, y + ph);
    gb.addColorStop(0, '#555555');
    gb.addColorStop(0.15, '#c8c8c8');
    gb.addColorStop(0.95, '#e8e8e8');
    gb.addColorStop(1, '#303030');
    ctxB.fillStyle = gb;
    ctxB.fillRect(0, y, size, ph);
  }
  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso),
    bump: finalizeCanvasTex(cBump, THREE.NoColorSpace, maxAniso),
  };
}

function createStuccoTextures(maxAniso: number): {
  diff: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const cDiff = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cDiff.width = cBump.width = size;
  cDiff.height = cBump.height = size;
  const ctxD = cDiff.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;
  const rand = makeRand(404);

  ctxD.fillStyle = '#dcdcdc';
  ctxD.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#9e9e9e';
  ctxB.fillRect(0, 0, size, size);

  for (let i = 0; i < 5600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 190 + Math.floor(rand() * 48);
    ctxD.fillStyle = `rgb(${v},${v},${v})`;
    ctxD.fillRect(x, y, 3, 3);
    const bv = 115 + Math.floor(rand() * 95);
    ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxB.fillRect(x, y, 2, 2);
  }

  // Hairline plaster micro-cracks & weathering streaks
  ctxD.strokeStyle = 'rgba(60, 56, 48, 0.24)';
  ctxD.lineWidth = 1.2;
  for (let c = 0; c < 18; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    ctxD.beginPath();
    ctxD.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (rand() - 0.5) * 26;
      cy += (rand() - 0.5) * 26;
      ctxD.lineTo(cx, cy);
    }
    ctxD.stroke();
  }

  ctxD.strokeStyle = 'rgba(40, 45, 55, 0.34)';
  ctxD.lineWidth = 3;
  ctxB.strokeStyle = '#383838';
  ctxB.lineWidth = 4;
  for (let p = 0; p <= size; p += 128) {
    ctxD.beginPath();
    ctxD.moveTo(0, p);
    ctxD.lineTo(size, p);
    ctxD.moveTo(p, 0);
    ctxD.lineTo(p, size);
    ctxD.stroke();

    ctxB.beginPath();
    ctxB.moveTo(0, p);
    ctxB.lineTo(size, p);
    ctxB.moveTo(p, 0);
    ctxB.lineTo(p, size);
    ctxB.stroke();
  }

  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso),
    bump: finalizeCanvasTex(cBump, THREE.NoColorSpace, maxAniso),
  };
}

function createShingleTextures(maxAniso: number): {
  diff: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  nor: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const size = 512;
  const cDiff = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cDiff.width = cBump.width = size;
  cDiff.height = cBump.height = size;
  const ctxD = cDiff.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;
  const rand = makeRand(505);

  ctxD.fillStyle = '#2d333d';
  ctxD.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#404040';
  ctxB.fillRect(0, 0, size, size);

  const rows = 16;
  const cols = 8;
  const rh = size / rows;
  const cw = size / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const base = 52 + Math.floor(rand() * 24);
      ctxD.fillStyle = `rgb(${base},${base + 5},${base + 12})`;
      ctxD.fillRect(col * cw + off + 1, r * rh + 1, cw - 2, rh - 2);

      ctxD.fillStyle = 'rgba(10,14,20,0.58)';
      ctxD.fillRect(col * cw + off, r * rh + rh - 4, cw, 4);

      const bv = 140 + Math.floor(rand() * 65);
      ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
      ctxB.fillRect(col * cw + off + 1, r * rh + 1, cw - 2, rh - 3);
    }
  }
  for (let i = 0; i < 4200; i++) {
    const v = 35 + Math.floor(rand() * 65);
    ctxD.fillStyle = `rgba(${v},${v + 4},${v + 10},0.48)`;
    ctxD.fillRect(rand() * size, rand() * size, 2, 2);
  }
  const derived = deriveNormalAndRoughnessFromSource(cBump, 512, 2.2, 0.72, 0.24, false, maxAniso);
  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso),
    bump: finalizeCanvasTex(cBump, THREE.NoColorSpace, maxAniso),
    nor: derived.nor,
    rough: derived.rough,
  };
}

function createConcretePlazaTextures(maxAniso: number): {
  diff: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const cDiff = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cDiff.width = cBump.width = size;
  cDiff.height = cBump.height = size;
  const ctxD = cDiff.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;
  const rand = makeRand(606);

  ctxD.fillStyle = '#6c7480';
  ctxD.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#a0a0a0';
  ctxB.fillRect(0, 0, size, size);

  const tiles = 4;
  const ts = size / tiles;
  for (let r = 0; r < tiles; r++) {
    for (let col = 0; col < tiles; col++) {
      const v = 104 + Math.floor((rand() - 0.5) * 16);
      ctxD.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
      ctxD.fillRect(col * ts + 2, r * ts + 2, ts - 4, ts - 4);
      ctxB.fillStyle = '#b4b4b4';
      ctxB.fillRect(col * ts + 2, r * ts + 2, ts - 4, ts - 4);
    }
  }
  for (let i = 0; i < 5500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 76 + Math.floor(rand() * 64);
    ctxD.fillStyle = `rgba(${v},${v + 2},${v + 6},0.38)`;
    ctxD.fillRect(x, y, 2, 2);
    const bv = 105 + Math.floor(rand() * 85);
    ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxB.fillRect(x, y, 2, 2);
  }
  // Subtle organic mineral stains along seams
  ctxD.strokeStyle = 'rgba(24,28,34,0.78)';
  ctxD.lineWidth = 4;
  ctxB.strokeStyle = '#2d2d2d';
  ctxB.lineWidth = 5;
  for (let i = 0; i <= tiles; i++) {
    const p = i * ts;
    ctxD.beginPath();
    ctxD.moveTo(p, 0);
    ctxD.lineTo(p, size);
    ctxD.moveTo(0, p);
    ctxD.lineTo(size, p);
    ctxD.stroke();

    ctxB.beginPath();
    ctxB.moveTo(p, 0);
    ctxB.lineTo(p, size);
    ctxB.moveTo(0, p);
    ctxB.lineTo(size, p);
    ctxB.stroke();
  }
  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso),
    bump: finalizeCanvasTex(cBump, THREE.NoColorSpace, maxAniso),
  };
}

function createSidewalkTextures(maxAniso: number): {
  diff: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const cDiff = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cDiff.width = cBump.width = size;
  cDiff.height = cBump.height = size;
  const ctxD = cDiff.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;
  const rand = makeRand(707);

  ctxD.fillStyle = '#9aa3af';
  ctxD.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#b0b0b0';
  ctxB.fillRect(0, 0, size, size);

  for (let i = 0; i < 4800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 128 + Math.floor(rand() * 48);
    ctxD.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctxD.fillRect(x, y, 2, 2);
    const bv = 126 + Math.floor(rand() * 80);
    ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxB.fillRect(x, y, 2, 2);
  }
  ctxD.strokeStyle = 'rgba(42, 48, 56, 0.72)';
  ctxD.lineWidth = 4;
  ctxB.strokeStyle = '#2c2c2c';
  ctxB.lineWidth = 5;
  for (let i = 0; i <= size; i += 128) {
    ctxD.beginPath();
    ctxD.moveTo(i, 0);
    ctxD.lineTo(i, size);
    ctxD.moveTo(0, i);
    ctxD.lineTo(size, i);
    ctxD.stroke();

    ctxB.beginPath();
    ctxB.moveTo(i, 0);
    ctxB.lineTo(i, size);
    ctxB.moveTo(0, i);
    ctxB.lineTo(size, i);
    ctxB.stroke();
  }
  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso),
    bump: finalizeCanvasTex(cBump, THREE.NoColorSpace, maxAniso),
  };
}

function createWoodPlankTextures(maxAniso: number): {
  diff: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const cDiff = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cDiff.width = cBump.width = size;
  cDiff.height = cBump.height = size;
  const ctxD = cDiff.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;
  const rand = makeRand(808);

  const planks = 8;
  const ph = size / planks;
  for (let p = 0; p < planks; p++) {
    const r = 105 + Math.floor((rand() - 0.5) * 20);
    const g = Math.floor(r * 0.55);
    const b = Math.floor(r * 0.28);
    ctxD.fillStyle = `rgb(${r},${g},${b})`;
    ctxD.fillRect(0, p * ph, size, ph);
    ctxB.fillStyle = '#b4b4b4';
    ctxB.fillRect(0, p * ph + 2, size, ph - 4);
    for (let k = 0; k < 28; k++) {
      ctxD.fillStyle = 'rgba(35, 16, 6, 0.16)';
      ctxD.fillRect(0, p * ph + rand() * ph, size, 1.5);
    }
    ctxD.fillStyle = '#291306';
    ctxD.fillRect(0, p * ph, size, 3);
    ctxB.fillStyle = '#303030';
    ctxB.fillRect(0, p * ph, size, 3);
  }
  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso),
    bump: finalizeCanvasTex(cBump, THREE.NoColorSpace, maxAniso),
  };
}

function createZenStoneTextures(maxAniso: number): {
  diff: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const cDiff = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cDiff.width = cBump.width = size;
  cDiff.height = cBump.height = size;
  const ctxD = cDiff.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;
  const rand = makeRand(909);

  ctxD.fillStyle = '#737b86';
  ctxD.fillRect(0, 0, size, size);
  ctxB.fillStyle = '#909090';
  ctxB.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 14) {
    ctxD.fillStyle = 'rgba(220,226,234,0.16)';
    ctxD.fillRect(0, y, size, 5);
    ctxB.fillStyle = '#d4d4d4';
    ctxB.fillRect(0, y, size, 5);
  }
  for (let i = 0; i < 4500; i++) {
    const v = 85 + Math.floor(rand() * 75);
    ctxD.fillStyle = `rgba(${v},${v + 2},${v + 5},0.35)`;
    ctxD.fillRect(rand() * size, rand() * size, 2, 2);
  }
  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso),
    bump: finalizeCanvasTex(cBump, THREE.NoColorSpace, maxAniso),
  };
}

function createFoliageTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3d6e26';
  ctx.fillRect(0, 0, size, size);
  const rand = makeRand(1111);
  for (let i = 0; i < 900; i++) {
    const g = 88 + Math.floor(rand() * 68);
    const r = Math.floor(g * 0.56);
    const b = Math.floor(g * 0.34);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.ellipse(
      rand() * size,
      rand() * size,
      3 + rand() * 5,
      2 + rand() * 3,
      rand() * Math.PI,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  return finalizeCanvasTex(c, THREE.SRGBColorSpace, maxAniso);
}

/**
 * Draws a high-resolution 512x512 alpha-cutout botanical leaf cluster card (individual pointed leaves
 * with midrib veins, lateral veins, sunlit yellow-green vs deep shaded chlorophyll leaves, and woody stems)
 * plus matching tangent-space normal and waxy leaf-cuticle roughness maps.
 */
function createBotanicalLeafClusterMaps(maxAniso: number): {
  diff: THREE.CanvasTexture;
  nor: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const size = 512;
  const c = document.createElement('canvas');
  const hCanvas = document.createElement('canvas');
  c.width = hCanvas.width = size;
  c.height = hCanvas.height = size;
  const ctx = c.getContext('2d')!;
  const hCtx = hCanvas.getContext('2d')!;
  const rand = makeRand(1777);

  ctx.clearRect(0, 0, size, size);
  hCtx.fillStyle = '#202020';
  hCtx.fillRect(0, 0, size, size);

  // Subtle central woody branching twigs anchoring the leaf spray
  const drawTwig = (x0: number, y0: number, x1: number, y1: number, w: number) => {
    ctx.strokeStyle = '#4e3b28';
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) * 0.5 + (rand() - 0.5) * 18, (y0 + y1) * 0.5, x1, y1);
    ctx.stroke();

    hCtx.strokeStyle = '#909090';
    hCtx.lineWidth = w;
    hCtx.lineCap = 'round';
    hCtx.beginPath();
    hCtx.moveTo(x0, y0);
    hCtx.lineTo(x1, y1);
    hCtx.stroke();
  };

  drawTwig(256, 480, 256, 130, 8);
  drawTwig(256, 360, 125, 200, 5.5);
  drawTwig(256, 330, 390, 185, 5.5);
  drawTwig(256, 250, 165, 110, 4.5);
  drawTwig(256, 235, 345, 105, 4.5);

  const drawSingleLeaf = (
    cx: number,
    cy: number,
    angle: number,
    len: number,
    wid: number,
    tone: 'sun' | 'mid' | 'shade',
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    hCtx.save();
    hCtx.translate(cx, cy);
    hCtx.rotate(angle);

    // Petiole stem
    ctx.strokeStyle = '#627332';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, -4);
    ctx.stroke();

    const outline = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.beginPath();
      targetCtx.moveTo(0, 0);
      targetCtx.bezierCurveTo(-wid * 0.95, -len * 0.28, -wid * 0.85, -len * 0.72, 0, -len);
      targetCtx.bezierCurveTo(wid * 0.85, -len * 0.72, wid * 0.95, -len * 0.28, 0, 0);
      targetCtx.closePath();
    };

    const g = ctx.createLinearGradient(-wid * 0.6, 0, wid * 0.6, -len);
    if (tone === 'sun') {
      g.addColorStop(0, '#5a8724');
      g.addColorStop(0.55, '#8bb53b');
      g.addColorStop(1, '#a9cc52');
    } else if (tone === 'mid') {
      g.addColorStop(0, '#36611b');
      g.addColorStop(0.55, '#54872a');
      g.addColorStop(1, '#75a339');
    } else {
      g.addColorStop(0, '#1c3b10');
      g.addColorStop(0.6, '#2d5618');
      g.addColorStop(1, '#437323');
    }

    outline(ctx);
    ctx.fillStyle = g;
    ctx.fill();

    // Fold shading (left half slightly warmer/brighter than right half for crisp 3D leaf crease)
    ctx.save();
    outline(ctx);
    ctx.clip();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.fillRect(0, -len, wid, len);

    // Subtle sun-mottled chlorosis / natural leaf texture spots
    for (let s = 0; s < 10; s++) {
      ctx.fillStyle =
        rand() > 0.45 ? 'rgba(182, 214, 96, 0.16)' : 'rgba(20, 44, 12, 0.16)';
      ctx.beginPath();
      ctx.arc((rand() - 0.5) * wid * 1.1, -rand() * len, 3 + rand() * 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp central midrib vein + curved lateral veins
    ctx.strokeStyle = tone === 'shade' ? 'rgba(128, 168, 72, 0.65)' : 'rgba(196, 224, 118, 0.82)';
    ctx.lineWidth = Math.max(1.4, wid * 0.06);
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(0, -len * 0.92);
    ctx.stroke();

    ctx.lineWidth = Math.max(0.8, wid * 0.032);
    for (let v = 1; v <= 5; v++) {
      const vy = -(len * (0.14 + v * 0.14));
      const vw = wid * (0.68 - Math.abs(v - 2.6) * 0.11);
      ctx.beginPath();
      ctx.moveTo(0, vy);
      ctx.quadraticCurveTo(-vw * 0.55, vy - 5, -vw, vy - 13);
      ctx.moveTo(0, vy);
      ctx.quadraticCurveTo(vw * 0.55, vy - 5, vw, vy - 13);
      ctx.stroke();
    }
    ctx.restore();

    // Subtle dark leaf margin edge for clean alpha-cutout definition
    outline(ctx);
    ctx.strokeStyle = 'rgba(24, 46, 14, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Heightmap representation for leaf veins + leaf ridge normal map
    outline(hCtx);
    const hg = hCtx.createLinearGradient(-wid, 0, wid, 0);
    hg.addColorStop(0, '#888888');
    hg.addColorStop(0.5, '#e8e8e8');
    hg.addColorStop(1, '#787878');
    hCtx.fillStyle = hg;
    hCtx.fill();
    hCtx.strokeStyle = '#ffffff';
    hCtx.lineWidth = Math.max(1.5, wid * 0.07);
    hCtx.beginPath();
    hCtx.moveTo(0, -2);
    hCtx.lineTo(0, -len * 0.9);
    hCtx.stroke();

    hCtx.restore();
    ctx.restore();
  };

  // Back shaded layer -> mid layer -> sunlit outer crown leaves
  const leaves: Array<[number, number, number, number, number, 'sun' | 'mid' | 'shade']> = [
    [256, 405, -0.55, 118, 38, 'shade'],
    [256, 395, 0.55, 118, 38, 'shade'],
    [165, 315, -1.05, 116, 36, 'shade'],
    [350, 305, 1.05, 116, 36, 'shade'],
    [140, 235, -1.35, 112, 35, 'shade'],
    [372, 230, 1.35, 112, 35, 'shade'],
    [210, 175, -0.65, 110, 34, 'shade'],
    [305, 170, 0.65, 110, 34, 'shade'],
    // Mid layer
    [256, 355, -0.9, 108, 34, 'mid'],
    [256, 350, 0.88, 108, 34, 'mid'],
    [175, 270, -0.58, 104, 33, 'mid'],
    [335, 265, 0.56, 104, 33, 'mid'],
    [195, 200, -1.12, 102, 32, 'mid'],
    [320, 198, 1.12, 102, 32, 'mid'],
    [256, 225, -0.22, 106, 34, 'mid'],
    [256, 220, 0.28, 106, 34, 'mid'],
    [256, 150, -0.18, 104, 32, 'mid'],
    [256, 150, 0.24, 104, 32, 'mid'],
    // Outer sunlit leaves
    [256, 430, 0.08, 92, 30, 'sun'],
    [200, 340, -0.45, 96, 31, 'sun'],
    [312, 338, 0.42, 96, 31, 'sun'],
    [145, 260, -0.92, 94, 30, 'sun'],
    [365, 255, 0.92, 94, 30, 'sun'],
    [256, 275, -0.62, 90, 29, 'sun'],
    [256, 270, 0.62, 90, 29, 'sun'],
    [224, 185, -0.35, 92, 29, 'sun'],
    [290, 182, 0.35, 92, 29, 'sun'],
    [256, 128, 0.0, 96, 30, 'sun'],
  ];

  for (const [lx, ly, ang, len, wid, tone] of leaves) {
    drawSingleLeaf(
      lx + (rand() - 0.5) * 10,
      ly + (rand() - 0.5) * 10,
      ang + (rand() - 0.5) * 0.14,
      len * (0.94 + rand() * 0.14),
      wid * (0.94 + rand() * 0.14),
      tone,
    );
  }

  const derived = deriveNormalAndRoughnessFromSource(
    hCanvas,
    512,
    2.4,
    0.42,
    0.34,
    false,
    maxAniso,
    false,
  );
  return {
    diff: finalizeCanvasTex(c, THREE.SRGBColorSpace, maxAniso, false),
    nor: derived.nor,
    rough: derived.rough,
  };
}

function createBarkMaps(maxAniso: number): { diff: THREE.CanvasTexture; nor: THREE.CanvasTexture } {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4e392a';
  ctx.fillRect(0, 0, size, size);
  const rand = makeRand(1212);
  for (let i = 0; i < 650; i++) {
    const v = 34 + Math.floor(rand() * 58);
    ctx.fillStyle = `rgba(${v + 18},${v + 5},${v - 8},0.58)`;
    ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 5, 22 + rand() * 68);
  }
  // Moss / coir fiber highlights like moss poles & mature oak bark
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = 'rgba(72, 92, 46, 0.22)';
    ctx.fillRect(rand() * size, rand() * size, 4 + rand() * 8, 6 + rand() * 14);
  }
  const derived = deriveNormalAndRoughnessFromSource(c, 512, 2.5, 0.85, 0.12, false, maxAniso);
  return {
    diff: finalizeCanvasTex(c, THREE.SRGBColorSpace, maxAniso),
    nor: derived.nor,
  };
}

function createSoilMaps(maxAniso: number): { diff: THREE.CanvasTexture; nor: THREE.CanvasTexture } {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2d231a';
  ctx.fillRect(0, 0, size, size);
  const rand = makeRand(1414);
  for (let i = 0; i < 3200; i++) {
    const v = 22 + Math.floor(rand() * 44);
    ctx.fillStyle = `rgb(${v + 10},${v + 4},${v - 4})`;
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 1 + rand() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = 'rgba(182, 165, 138, 0.45)';
    ctx.fillRect(rand() * size, rand() * size, 2.5, 2.5);
  }
  const derived = deriveNormalAndRoughnessFromSource(c, 256, 2.4, 0.9, 0.08, false, maxAniso);
  return {
    diff: finalizeCanvasTex(c, THREE.SRGBColorSpace, maxAniso),
    nor: derived.nor,
  };
}

function createWireMeshTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = '#2f6e52';
  ctx.lineWidth = 6;
  const step = 32;
  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }
  return finalizeCanvasTex(c, THREE.SRGBColorSpace, maxAniso);
}

function createSkyscraperTextures(maxAniso: number): {
  diff: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 1024;
  const cDiff = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  cDiff.width = cRough.width = w;
  cDiff.height = cRough.height = h;
  const ctxD = cDiff.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const rand = makeRand(1313);

  ctxD.fillStyle = '#323c4a';
  ctxD.fillRect(0, 0, w, h);
  ctxR.fillStyle = '#a8a8a8';
  ctxR.fillRect(0, 0, w, h);

  const floors = 24;
  const bays = 8;
  const fh = h / floors;
  const bw = w / bays;

  for (let row = 0; row < floors; row++) {
    ctxD.fillStyle = '#3f4b5c';
    ctxD.fillRect(0, row * fh, w, 9);
    ctxR.fillStyle = '#909090';
    ctxR.fillRect(0, row * fh, w, 9);

    for (let col = 0; col < bays; col++) {
      const px = col * bw + 6;
      const py = row * fh + 11;
      const pw = bw - 12;
      const ph = fh - 15;
      const roll = rand();

      if (roll < 0.14) {
        const grad = ctxD.createLinearGradient(px, py, px, py + ph);
        grad.addColorStop(0, '#9a8458');
        grad.addColorStop(0.55, '#d6b978');
        grad.addColorStop(1, '#5d4d32');
        ctxD.fillStyle = grad;
      } else if (roll < 0.34) {
        const grad = ctxD.createLinearGradient(px, py, px, py + ph);
        grad.addColorStop(0, '#4c718f');
        grad.addColorStop(1, '#263a4d');
        ctxD.fillStyle = grad;
      } else {
        const grad = ctxD.createLinearGradient(px, py, px, py + ph);
        grad.addColorStop(0, '#2a4159');
        grad.addColorStop(0.65, '#1b2b3d');
        grad.addColorStop(1, '#121c28');
        ctxD.fillStyle = grad;
      }
      ctxD.fillRect(px, py, pw, ph);

      ctxR.fillStyle = '#282828';
      ctxR.fillRect(px, py, pw, ph);

      if (roll >= 0.34 && rand() < 0.5) {
        ctxD.fillStyle = 'rgba(180, 200, 220, 0.14)';
        ctxD.fillRect(px, py + 2, pw, ph * 0.35);
      }
    }
  }
  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso),
    rough: finalizeCanvasTex(cRough, THREE.NoColorSpace, maxAniso),
  };
}

function createWindowPaneTextures(maxAniso: number): {
  dark: THREE.CanvasTexture;
  lit: THREE.CanvasTexture;
} {
  const build = (isLit: boolean): THREE.CanvasTexture => {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 0, size);
    if (isLit) {
      grad.addColorStop(0, '#a6824b');
      grad.addColorStop(0.5, '#f2cf88');
      grad.addColorStop(1, '#6e522d');
    } else {
      grad.addColorStop(0, '#36516b');
      grad.addColorStop(0.55, '#192a3d');
      grad.addColorStop(1, '#0d1722');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = isLit ? 'rgba(110, 82, 45, 0.25)' : 'rgba(180, 205, 230, 0.14)';
    for (let y = 12; y < size * 0.38; y += 10) {
      ctx.fillRect(10, y, size - 20, 4);
    }

    ctx.fillStyle = 'rgba(215, 234, 252, 0.14)';
    ctx.beginPath();
    ctx.moveTo(16, 12);
    ctx.lineTo(size * 0.56, 12);
    ctx.lineTo(16, size * 0.72);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, size - 14, size - 14);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(size * 0.5 - 4, 8, 8, size - 16);
    ctx.fillRect(8, size * 0.46 - 4, size - 16, 8);

    return finalizeCanvasTex(c, THREE.SRGBColorSpace, maxAniso);
  };

  return { dark: build(false), lit: build(true) };
}

function sampleSeamlessPuddleMask(u: number, v: number, seed: number): number {
  const TAU = Math.PI * 2;
  const wx =
    u +
    0.16 * Math.sin(v * TAU + seed * 1.1) +
    0.08 * Math.cos((u + v) * TAU * 2 + seed * 0.7) +
    0.03 * Math.sin((u * 3 - v * 2) * TAU + seed * 1.9);
  const wy =
    v +
    0.16 * Math.cos(u * TAU - seed * 0.8) +
    0.08 * Math.sin((u - v) * TAU * 2 - seed * 1.3) +
    0.03 * Math.cos((u * 2 + v * 3) * TAU - seed * 0.5);

  const f =
    0.38 * Math.sin(wx * TAU * 2 + seed) * Math.cos(wy * TAU * 2 + seed * 0.5) +
    0.26 * Math.sin((wx * 3 - wy * 2) * TAU + seed * 1.7) +
    0.2 * Math.cos((wx * 2 + wy * 4) * TAU - seed * 0.9) +
    0.16 * Math.sin((wx * 6 + wy * 5) * TAU + seed * 2.3);

  const norm = (f + 1) * 0.5;
  if (norm <= 0.635) return 0;
  return Math.min(1, (norm - 0.635) / 0.16);
}

function deriveWetAsphaltRoughness(
  source: CanvasImageSource,
  size: number,
  maxAniso: number,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(source, 0, 0, size, size);
  const src = ctx.getImageData(0, 0, size, size).data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  const out = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const vCoord = y / size;
    for (let x = 0; x < size; x++) {
      const uCoord = x / size;
      const i = y * size + x;
      const o = i * 4;
      const lum = (0.299 * src[o] + 0.587 * src[o + 1] + 0.114 * src[o + 2]) / 255;
      const dryRough = 0.76 + (1 - lum) * 0.2;

      // Seamless irregular standing puddles + subtle damp wheel-track ruts
      const puddle = sampleSeamlessPuddleMask(uCoord, vCoord, 2.4);
      const wheelRut =
        Math.exp(-Math.pow((uCoord - 0.31) / 0.085, 2)) +
        Math.exp(-Math.pow((uCoord - 0.69) / 0.085, 2));
      const wetness = Math.min(1, puddle * 0.95 + wheelRut * 0.22);

      const finalRough = dryRough * (1 - wetness * 0.88) + 0.075 * wetness;
      const v = Math.max(16, Math.min(248, Math.round(finalRough * 255)));
      out.data[o] = v;
      out.data[o + 1] = v;
      out.data[o + 2] = v;
      out.data[o + 3] = 255;
    }
  }
  rCtx.putImageData(out, 0, 0);
  return finalizeCanvasTex(roughCanvas, THREE.NoColorSpace, maxAniso);
}

function createWetConcreteMaps(maxAniso: number): {
  diff: THREE.CanvasTexture;
  nor: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const size = 512;
  const cDiff = document.createElement('canvas');
  const cHeight = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  cDiff.width = cHeight.width = cRough.width = size;
  cDiff.height = cHeight.height = cRough.height = size;

  const ctxD = cDiff.getContext('2d')!;
  const ctxH = cHeight.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const rand = makeRand(4141);

  // Gritty dark-slate weathered industrial concrete base
  ctxD.fillStyle = '#484e56';
  ctxD.fillRect(0, 0, size, size);
  ctxH.fillStyle = '#808080';
  ctxH.fillRect(0, 0, size, size);
  ctxR.fillStyle = '#dedede';
  ctxR.fillRect(0, 0, size, size);

  // Concrete slab expansion seams (2x2 slabs)
  const step = size / 2;
  for (let r = 0; r < 2; r++) {
    for (let col = 0; col < 2; col++) {
      const v = 74 + Math.floor((rand() - 0.5) * 10);
      ctxD.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctxD.fillRect(col * step + 2, r * step + 2, step - 4, step - 4);
    }
  }

  // Fine troweled concrete aggregate grain & subtle pitting
  for (let i = 0; i < 8500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 56 + Math.floor(rand() * 42);
    ctxD.fillStyle = `rgba(${v},${v + 2},${v + 4},0.25)`;
    ctxD.fillRect(x, y, 2, 2);
    const hv = 120 + Math.floor(rand() * 16);
    ctxH.fillStyle = `rgb(${hv},${hv},${hv})`;
    ctxH.fillRect(x, y, 2, 2);
  }

  // Oil/dirt grime & mineral staining along slab edges
  for (let i = 0; i < 22; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const sr = 24 + rand() * 54;
    const sg = ctxD.createRadialGradient(sx, sy, 2, sx, sy, sr);
    sg.addColorStop(0, 'rgba(38, 34, 28, 0.22)');
    sg.addColorStop(1, 'rgba(38, 34, 28, 0)');
    ctxD.fillStyle = sg;
    ctxD.beginPath();
    ctxD.arc(sx, sy, sr, 0, Math.PI * 2);
    ctxD.fill();
  }

  // Slab joint crevices & jagged stress cracks
  ctxD.strokeStyle = 'rgba(18, 20, 24, 0.7)';
  ctxD.lineWidth = 2.5;
  ctxH.strokeStyle = '#383838';
  ctxH.lineWidth = 3.5;
  for (let p = 0; p <= size; p += step) {
    ctxD.beginPath();
    ctxD.moveTo(p, 0);
    ctxD.lineTo(p, size);
    ctxD.moveTo(0, p);
    ctxD.lineTo(size, p);
    ctxD.stroke();

    ctxH.beginPath();
    ctxH.moveTo(p, 0);
    ctxH.lineTo(p, size);
    ctxH.moveTo(0, p);
    ctxH.lineTo(size, p);
    ctxH.stroke();
  }

  ctxD.lineWidth = 1.4;
  ctxH.lineWidth = 1.8;
  for (let c = 0; c < 14; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    ctxD.beginPath();
    ctxH.beginPath();
    ctxD.moveTo(cx, cy);
    ctxH.moveTo(cx, cy);
    for (let seg = 0; seg < 7; seg++) {
      cx += (rand() - 0.5) * 38;
      cy += (rand() - 0.5) * 38;
      ctxD.lineTo(cx, cy);
      ctxH.lineTo(cx, cy);
    }
    ctxD.stroke();
    ctxH.stroke();
  }

  // Seamless multi-octave rainwater puddles (dark wet albedo + crisp specular sky reflection)
  const diffImg = ctxD.getImageData(0, 0, size, size);
  const heightImg = ctxH.getImageData(0, 0, size, size);
  const roughImg = ctxR.getImageData(0, 0, size, size);
  const dData = diffImg.data;
  const hData = heightImg.data;
  const rData = roughImg.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const o = (y * size + x) * 4;
      const wet = sampleSeamlessPuddleMask(u, v, 5.1);
      const damp = Math.min(1, wet * 2.4);

      const albedoScale = 1 - damp * 0.28 - wet * 0.26;
      dData[o] = Math.round(dData[o] * albedoScale);
      dData[o + 1] = Math.round(dData[o + 1] * albedoScale);
      dData[o + 2] = Math.round(dData[o + 2] * albedoScale);

      const roughVal = Math.round(224 * (1 - wet * 0.9) + 22 * wet);
      rData[o] = roughVal;
      rData[o + 1] = roughVal;
      rData[o + 2] = roughVal;
      rData[o + 3] = 255;

      const flatBlend = wet * 0.9;
      const hVal = Math.round(hData[o] * (1 - flatBlend) + 128 * flatBlend);
      hData[o] = hVal;
      hData[o + 1] = hVal;
      hData[o + 2] = hVal;
    }
  }
  ctxD.putImageData(diffImg, 0, 0);
  ctxH.putImageData(heightImg, 0, 0);
  ctxR.putImageData(roughImg, 0, 0);

  const derived = deriveNormalAndRoughnessFromSource(cHeight, size, 1.9, 0.72, 0.22, false, maxAniso);
  derived.rough.dispose();
  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso),
    nor: derived.nor,
    rough: finalizeCanvasTex(cRough, THREE.NoColorSpace, maxAniso),
  };
}

function createWeatheredConcreteMaps(maxAniso: number): {
  diff: THREE.CanvasTexture;
  nor: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const size = 512;
  const cDiff = document.createElement('canvas');
  const cHeight = document.createElement('canvas');
  cDiff.width = cHeight.width = size;
  cDiff.height = cHeight.height = size;
  const ctxD = cDiff.getContext('2d')!;
  const ctxH = cHeight.getContext('2d')!;
  const rand = makeRand(9191);

  // Neutral-slate architectural poured concrete so map tints apply naturally without plastic sheen
  ctxD.fillStyle = '#9aa1aa';
  ctxD.fillRect(0, 0, size, size);
  ctxH.fillStyle = '#989898';
  ctxH.fillRect(0, 0, size, size);

  // Cast-in-place horizontal formwork panel bands + tie holes
  const panelH = size / 4;
  const panelW = size / 2;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      const shade = 148 + Math.floor((rand() - 0.5) * 16);
      ctxD.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
      ctxD.fillRect(col * panelW + 2, row * panelH + 2, panelW - 4, panelH - 4);
      for (const tx of [col * panelW + 32, (col + 1) * panelW - 32]) {
        const ty = row * panelH + panelH * 0.5;
        ctxD.fillStyle = 'rgba(42, 46, 52, 0.72)';
        ctxD.beginPath();
        ctxD.arc(tx, ty, 5, 0, Math.PI * 2);
        ctxD.fill();
        ctxH.fillStyle = '#383838';
        ctxH.beginPath();
        ctxH.arc(tx, ty, 6, 0, Math.PI * 2);
        ctxH.fill();
      }
    }
  }

  // Formwork seams
  ctxD.strokeStyle = 'rgba(45, 50, 56, 0.52)';
  ctxD.lineWidth = 2;
  ctxH.strokeStyle = '#505050';
  ctxH.lineWidth = 2.5;
  for (let y = 0; y <= size; y += panelH) {
    ctxD.beginPath();
    ctxD.moveTo(0, y);
    ctxD.lineTo(size, y);
    ctxD.stroke();
    ctxH.beginPath();
    ctxH.moveTo(0, y);
    ctxH.lineTo(size, y);
    ctxH.stroke();
  }
  for (let x = 0; x <= size; x += panelW) {
    ctxD.beginPath();
    ctxD.moveTo(x, 0);
    ctxD.lineTo(x, size);
    ctxD.stroke();
  }

  // Fine mineral pitting + aggregate grain
  for (let i = 0; i < 9000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 112 + Math.floor(rand() * 58);
    ctxD.fillStyle = `rgba(${v},${v + 2},${v + 4},0.28)`;
    ctxD.fillRect(x, y, 2, 2);
    const hv = 118 + Math.floor(rand() * 68);
    ctxH.fillStyle = `rgb(${hv},${hv},${hv})`;
    ctxH.fillRect(x, y, 2, 2);
  }

  // Vertical rain-streak grime & subtle rust leaks from seams
  for (let i = 0; i < 120; i++) {
    const sx = rand() * size;
    const sy = rand() * size;
    const sw = 2 + rand() * 8;
    const sh = 24 + rand() * 110;
    ctxD.fillStyle = rand() > 0.35 ? 'rgba(54, 58, 62, 0.16)' : 'rgba(84, 54, 34, 0.13)';
    ctxD.fillRect(sx, sy, sw, sh);
  }

  const derived = deriveNormalAndRoughnessFromSource(cHeight, size, 1.55, 0.82, 0.16, false, maxAniso);
  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso),
    nor: derived.nor,
    rough: derived.rough,
  };
}

function createNaturalRockMaps(maxAniso: number): {
  diff: THREE.CanvasTexture;
  nor: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const size = 512;
  const cDiff = document.createElement('canvas');
  const cHeight = document.createElement('canvas');
  cDiff.width = cHeight.width = size;
  cDiff.height = cHeight.height = size;
  const ctxD = cDiff.getContext('2d')!;
  const ctxH = cHeight.getContext('2d')!;
  const dImg = ctxD.createImageData(size, size);
  const hImg = ctxH.createImageData(size, size);
  const dData = dImg.data;
  const hData = hImg.data;
  const TAU = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const o = (y * size + x) * 4;
      const warp = 0.08 * Math.sin(u * TAU * 3 + v * TAU * 2) + 0.04 * Math.cos(u * TAU * 7 - v * TAU * 4);
      const strata =
        0.45 * Math.sin((v + warp) * TAU * 6) +
        0.28 * Math.sin((v * 2.0 + warp * 1.4) * TAU * 9 + 1.2) +
        0.18 * Math.cos((u * 3 - v * 5) * TAU + 0.7) +
        0.09 * Math.sin((u * 13 + v * 11) * TAU);
      const grain = 0.5 + 0.5 * Math.sin((u * 29 + v * 23) * TAU) * Math.cos((u * 19 - v * 31) * TAU);
      const rockH = Math.max(0, Math.min(1, 0.52 + strata * 0.38 + (grain - 0.5) * 0.14));

      // Neutral warm limestone value so biome tints (red sandstone, alpine basalt, moss stone) multiply cleanly
      const base = 152 + rockH * 58;
      dData[o] = Math.min(255, Math.round(base + 6));
      dData[o + 1] = Math.min(255, Math.round(base));
      dData[o + 2] = Math.min(255, Math.round(base - 8));
      dData[o + 3] = 255;

      const hv = Math.round(64 + rockH * 165);
      hData[o] = hv;
      hData[o + 1] = hv;
      hData[o + 2] = hv;
      hData[o + 3] = 255;
    }
  }
  ctxD.putImageData(dImg, 0, 0);
  ctxH.putImageData(hImg, 0, 0);

  const derived = deriveNormalAndRoughnessFromSource(cHeight, size, 2.4, 0.86, 0.14, false, maxAniso);
  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso),
    nor: derived.nor,
    rough: derived.rough,
  };
}

function createWaterNormalMap(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const cHeight = document.createElement('canvas');
  cHeight.width = size;
  cHeight.height = size;
  const ctxH = cHeight.getContext('2d')!;
  const img = ctxH.createImageData(size, size);
  const data = img.data;
  const TAU = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const o = (y * size + x) * 4;
      const h =
        0.34 * Math.sin((u * 3 + v * 2) * TAU) +
        0.26 * Math.cos((u * 5 - v * 4) * TAU + 1.1) +
        0.2 * Math.sin((u * 9 + v * 7) * TAU + 2.3) +
        0.12 * Math.cos((u * 14 - v * 13) * TAU + 0.5) +
        0.08 * Math.sin((u * 23 + v * 19) * TAU);
      const val = Math.max(0, Math.min(255, Math.round(128 + h * 96)));
      data[o] = val;
      data[o + 1] = val;
      data[o + 2] = val;
      data[o + 3] = 255;
    }
  }
  ctxH.putImageData(img, 0, 0);
  const derived = deriveNormalAndRoughnessFromSource(cHeight, size, 1.45, 0.1, 0.05, false, maxAniso);
  derived.rough.dispose();
  return derived.nor;
}

function createCorrugatedMetalMaps(maxAniso: number): {
  redDiff: THREE.CanvasTexture;
  steelDiff: THREE.CanvasTexture;
  nor: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const size = 512;
  const cRed = document.createElement('canvas');
  const cSteel = document.createElement('canvas');
  const cHeight = document.createElement('canvas');
  cRed.width = cSteel.width = cHeight.width = size;
  cRed.height = cSteel.height = cHeight.height = size;

  const ctxR = cRed.getContext('2d')!;
  const ctxS = cSteel.getContext('2d')!;
  const ctxH = cHeight.getContext('2d')!;
  const rand = makeRand(5252);

  const ribs = 24;
  for (let x = 0; x < size; x++) {
    const wave = Math.sin((x / size) * Math.PI * 2 * ribs) * 0.5 + 0.5;
    const hVal = Math.round(72 + wave * 155);
    ctxH.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
    ctxH.fillRect(x, 0, 1, size);

    // Subtle specular crest + valley shading on oxide-red and galvanized steel
    const shade = 0.74 + wave * 0.34;
    const rRed = Math.min(255, Math.round(118 * shade));
    const gRed = Math.min(255, Math.round(46 * shade));
    const bRed = Math.min(255, Math.round(42 * shade));
    ctxR.fillStyle = `rgb(${rRed},${gRed},${bRed})`;
    ctxR.fillRect(x, 0, 1, size);

    const sBase = Math.min(255, Math.round(134 * shade));
    ctxS.fillStyle = `rgb(${sBase},${sBase + 4},${sBase + 8})`;
    ctxS.fillRect(x, 0, 1, size);
  }

  // Horizontal panel overlap seams + rivet dots
  for (const seamY of [128, 256, 384]) {
    ctxR.fillStyle = 'rgba(18, 12, 12, 0.55)';
    ctxR.fillRect(0, seamY, size, 4);
    ctxS.fillStyle = 'rgba(26, 30, 36, 0.5)';
    ctxS.fillRect(0, seamY, size, 4);
    ctxH.fillStyle = '#303030';
    ctxH.fillRect(0, seamY, size, 4);

    for (let rx = 10; rx < size; rx += 22) {
      ctxR.fillStyle = 'rgba(32, 24, 22, 0.65)';
      ctxR.fillRect(rx, seamY - 5, 3, 3);
      ctxS.fillStyle = 'rgba(42, 48, 56, 0.65)';
      ctxS.fillRect(rx, seamY - 5, 3, 3);
    }
  }

  // Vertical rust drips, soot streaks & weathered galvanized oxidation
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 2 + rand() * 7;
    const h = 28 + rand() * 140;
    const rustAlpha = 0.14 + rand() * 0.28;
    ctxR.fillStyle = rand() > 0.35 ? `rgba(68, 30, 20, ${rustAlpha})` : `rgba(145, 138, 132, 0.14)`;
    ctxR.fillRect(x, y, w, h);

    ctxS.fillStyle = rand() > 0.32 ? `rgba(92, 52, 32, ${rustAlpha * 0.9})` : `rgba(54, 60, 68, 0.22)`;
    ctxS.fillRect(x, y, w, h);
  }

  // Fine surface grime
  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctxR.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctxR.fillRect(x, y, 2, 3);
    ctxS.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
    ctxS.fillRect(x, y, 2, 3);
  }

  const derived = deriveNormalAndRoughnessFromSource(cHeight, size, 2.3, 0.54, 0.34, false, maxAniso);
  return {
    redDiff: finalizeCanvasTex(cRed, THREE.SRGBColorSpace, maxAniso),
    steelDiff: finalizeCanvasTex(cSteel, THREE.SRGBColorSpace, maxAniso),
    nor: derived.nor,
    rough: derived.rough,
  };
}

function createCargoContainerMaps(maxAniso: number): {
  redDiff: THREE.CanvasTexture;
  slateDiff: THREE.CanvasTexture;
  oliveDiff: THREE.CanvasTexture;
  nor: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const size = 512;
  const cHeight = document.createElement('canvas');
  cHeight.width = size;
  cHeight.height = size;
  const ctxH = cHeight.getContext('2d')!;
  const rand = makeRand(6363);

  ctxH.fillStyle = '#909090';
  ctxH.fillRect(0, 0, size, size);
  for (let x = 28; x < size - 28; x += 20) {
    ctxH.fillStyle = '#dcdcdc';
    ctxH.fillRect(x, 28, 10, size - 56);
    ctxH.fillStyle = '#585858';
    ctxH.fillRect(x + 10, 28, 10, size - 56);
  }
  ctxH.strokeStyle = '#ffffff';
  ctxH.lineWidth = 22;
  ctxH.strokeRect(11, 11, size - 22, size - 22);

  const paintContainerVariant = (baseRgb: [number, number, number], accentRust: string): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const [br, bg, bb] = baseRgb;

    ctx.fillStyle = `rgb(${br},${bg},${bb})`;
    ctx.fillRect(0, 0, size, size);

    // Ribbed shadow/highlight columns
    for (let x = 28; x < size - 28; x += 20) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, 26, 8, size - 52);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + 10, 26, 9, size - 52);
    }

    // Heavy structural perimeter rails & corner posts
    ctx.strokeStyle = `rgb(${Math.max(18, br - 28)},${Math.max(18, bg - 26)},${Math.max(18, bb - 24)})`;
    ctx.lineWidth = 24;
    ctx.strokeRect(12, 12, size - 24, size - 24);

    // Rust & edge abrasion
    for (let i = 0; i < 95; i++) {
      const rx = rand() * size;
      const ry = rand() * size;
      ctx.fillStyle = accentRust;
      ctx.fillRect(rx, ry, 4 + rand() * 14, 12 + rand() * 48);
    }

    // Stenciled CARGO lettering & unit codes
    ctx.save();
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.font = 'bold 42px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('CARGO', size * 0.5, size * 0.44);
    ctx.font = 'bold 18px monospace';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.56)';
    ctx.fillText('SEC-04 // 40HC', size * 0.5, size * 0.53);
    ctx.restore();

    return finalizeCanvasTex(c, THREE.SRGBColorSpace, maxAniso, false);
  };

  const derived = deriveNormalAndRoughnessFromSource(cHeight, size, 2.2, 0.58, 0.28, false, maxAniso, false);
  return {
    redDiff: paintContainerVariant([114, 46, 38], 'rgba(72, 32, 18, 0.34)'),
    slateDiff: paintContainerVariant([58, 68, 76], 'rgba(78, 46, 28, 0.3)'),
    oliveDiff: paintContainerVariant([68, 76, 56], 'rgba(74, 44, 24, 0.3)'),
    nor: derived.nor,
    rough: derived.rough,
  };
}

function createHazardBarrierMaps(maxAniso: number): {
  diff: THREE.CanvasTexture;
  nor: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const size = 512;
  const cDiff = document.createElement('canvas');
  const cHeight = document.createElement('canvas');
  cDiff.width = cHeight.width = size;
  cDiff.height = cHeight.height = size;
  const ctxD = cDiff.getContext('2d')!;
  const ctxH = cHeight.getContext('2d')!;
  const rand = makeRand(7474);

  // Weathered chipped poured concrete Jersey barrier
  ctxD.fillStyle = '#73767a';
  ctxD.fillRect(0, 0, size, size);
  ctxH.fillStyle = '#b4b4b4';
  ctxH.fillRect(0, 0, size, size);

  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 88 + Math.floor(rand() * 48);
    ctxD.fillStyle = `rgba(${v},${v + 1},${v + 2},0.42)`;
    ctxD.fillRect(x, y, 2.5, 2.5);
    const hv = 132 + Math.floor(rand() * 88);
    ctxH.fillStyle = `rgb(${hv},${hv},${hv})`;
    ctxH.fillRect(x, y, 2, 2);
  }

  // Diagonal black/amber hazard chevron stripe along lower third
  const bandTop = Math.floor(size * 0.64);
  const bandH = Math.floor(size * 0.24);
  ctxD.save();
  ctxD.beginPath();
  ctxD.rect(0, bandTop, size, bandH);
  ctxD.clip();
  ctxD.fillStyle = '#a87c1e';
  ctxD.fillRect(0, bandTop, size, bandH);
  ctxD.fillStyle = '#1d1e20';
  for (let x = -bandH; x < size + bandH; x += 64) {
    ctxD.beginPath();
    ctxD.moveTo(x, bandTop + bandH);
    ctxD.lineTo(x + 32, bandTop + bandH);
    ctxD.lineTo(x + 32 + bandH, bandTop);
    ctxD.lineTo(x + bandH, bandTop);
    ctxD.closePath();
    ctxD.fill();
  }
  ctxD.restore();

  // Chipped edge damage, water stains & bottom mud splatter
  for (let i = 0; i < 55; i++) {
    const cx = rand() * size;
    const cy = rand() * (size * 0.22);
    const r = 3 + rand() * 11;
    ctxD.fillStyle = 'rgba(42, 44, 46, 0.55)';
    ctxD.beginPath();
    ctxD.arc(cx, cy, r, 0, Math.PI * 2);
    ctxD.fill();
    ctxH.fillStyle = '#404040';
    ctxH.beginPath();
    ctxH.arc(cx, cy, r, 0, Math.PI * 2);
    ctxH.fill();
  }

  const mudGrad = ctxD.createLinearGradient(0, size * 0.72, 0, size);
  mudGrad.addColorStop(0, 'rgba(34, 30, 26, 0)');
  mudGrad.addColorStop(1, 'rgba(28, 25, 22, 0.68)');
  ctxD.fillStyle = mudGrad;
  ctxD.fillRect(0, size * 0.72, size, size * 0.28);

  const derived = deriveNormalAndRoughnessFromSource(cHeight, size, 2.1, 0.82, 0.14, false, maxAniso);
  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso),
    nor: derived.nor,
    rough: derived.rough,
  };
}

function createShutterDoorMaps(maxAniso: number): {
  diff: THREE.CanvasTexture;
  nor: THREE.CanvasTexture;
} {
  const size = 256;
  const cDiff = document.createElement('canvas');
  const cHeight = document.createElement('canvas');
  cDiff.width = cHeight.width = size;
  cDiff.height = cHeight.height = size;
  const ctxD = cDiff.getContext('2d')!;
  const ctxH = cHeight.getContext('2d')!;
  const rand = makeRand(8585);

  const slats = 18;
  const sh = size / slats;
  for (let s = 0; s < slats; s++) {
    const y = s * sh;
    const grad = ctxD.createLinearGradient(0, y, 0, y + sh);
    grad.addColorStop(0, '#5a626c');
    grad.addColorStop(0.35, '#8c949e');
    grad.addColorStop(0.85, '#68707a');
    grad.addColorStop(1, '#262b31');
    ctxD.fillStyle = grad;
    ctxD.fillRect(0, y, size, sh);

    const hGrad = ctxH.createLinearGradient(0, y, 0, y + sh);
    hGrad.addColorStop(0, '#707070');
    hGrad.addColorStop(0.4, '#dcdcdc');
    hGrad.addColorStop(0.9, '#909090');
    hGrad.addColorStop(1, '#262626');
    ctxH.fillStyle = hGrad;
    ctxH.fillRect(0, y, size, sh);
  }
  for (let i = 0; i < 65; i++) {
    ctxD.fillStyle = 'rgba(48, 36, 26, 0.18)';
    ctxD.fillRect(rand() * size, rand() * size, 3 + rand() * 8, 14 + rand() * 48);
  }
  const derived = deriveNormalAndRoughnessFromSource(cHeight, size, 2.2, 0.56, 0.28, false, maxAniso);
  derived.rough.dispose();
  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso, false),
    nor: derived.nor,
  };
}

export function preloadRealSurfaceTextures(renderer: THREE.WebGLRenderer): Promise<void> {
  if (realPreloadPromise) return realPreloadPromise;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  realPreloadPromise = Promise.all([
    loadSeamlessImage(brickWallUrl, maxAniso),
    loadSeamlessImage(asphaltRoadUrl, maxAniso),
    loadSeamlessImage(grassTurfUrl, maxAniso),
    loadSeamlessImage(concretePavementUrl, maxAniso),
    loadSeamlessImage(woodSidingUrl, maxAniso),
    loadHdrSky('/hdri/storm.hdr'),
    loadHdrSky('/hdri/daylight.hdr'),
    loadHdrSky('/hdri/sunset.hdr'),
    loadHdrSky('/hdri/twilight.hdr'),
    loadPolyHavenPbrSet('concrete_worn', maxAniso),
    loadPolyHavenPbrSet('asphalt', maxAniso),
    loadPolyHavenPbrSet('red_brick', maxAniso),
    loadPolyHavenPbrSet('corrugated_iron', maxAniso),
    loadPolyHavenPbrSet('metal_plate', maxAniso),
    loadPolyHavenPbrSet('rust_metal', maxAniso),
    loadPolyHavenPbrSet('wood_planks', maxAniso),
    loadPolyHavenPbrSet('rock_face', maxAniso),
    loadPolyHavenPbrSet('grass_ground', maxAniso),
    loadPolyHavenPbrSet('sand_ground', maxAniso),
    loadPolyHavenPbrSet('snow_ice', maxAniso),
    loadPolyHavenPbrSet('gun_grip', maxAniso),
  ]).then(
    ([
      brick,
      asphalt,
      grass,
      concrete,
      siding,
      stormHdr,
      daylightHdr,
      sunsetHdr,
      twilightHdr,
      concreteWorn,
      phAsphalt,
      redBrick,
      corrugatedIron,
      metalPlate,
      rustMetal,
      woodPlanks,
      rockFace,
      grassGround,
      sandGround,
      snowIce,
      gunGrip,
    ]) => {
      if (stormHdr) phHdriCache.set('storm', stormHdr);
      if (daylightHdr) phHdriCache.set('daylight', daylightHdr);
      if (sunsetHdr) phHdriCache.set('sunset', sunsetHdr);
      if (twilightHdr) phHdriCache.set('twilight', twilightHdr);

      phLibrary.concreteWorn = concreteWorn;
      phLibrary.asphalt = phAsphalt;
      phLibrary.redBrick = redBrick;
      phLibrary.corrugatedIron = corrugatedIron;
      phLibrary.metalPlate = metalPlate;
      phLibrary.rustMetal = rustMetal;
      phLibrary.woodPlanks = woodPlanks;
      phLibrary.rockFace = rockFace;
      phLibrary.grassGround = grassGround;
      phLibrary.sandGround = sandGround;
      phLibrary.snowIce = snowIce;
      phLibrary.gunGrip = gunGrip;

      loadedBrick = redBrick?.diff ?? brick;
      loadedAsphalt = phAsphalt?.diff ?? asphalt;
      loadedGrass = grassGround?.diff ?? grass;
      loadedConcrete = concreteWorn?.diff ?? concrete;
      loadedSiding = siding;

      const surfaces = getRealSurfaceTextures(renderer);
      surfaces.ph = phLibrary;
      surfaces.brickDiff = loadedBrick;
      surfaces.asphaltDiff = loadedAsphalt;
      surfaces.grassDiff = loadedGrass;
      surfaces.concreteDiff = loadedConcrete;
      surfaces.sidingDiff = siding;

      if (redBrick) {
        surfaces.brickNor = redBrick.nor;
        surfaces.brickRough = redBrick.rough;
      } else if (brick?.image) {
        const m = deriveNormalAndRoughnessFromSource(brick.image as CanvasImageSource, 512, 1.85, 0.78, 0.18, false, maxAniso);
        surfaces.brickNor = m.nor;
        surfaces.brickRough = m.rough;
      }

      if (phAsphalt) {
        surfaces.asphaltNor = phAsphalt.nor;
        surfaces.asphaltRough = phAsphalt.rough;
        if (phAsphalt.diff?.image) {
          surfaces.wetAsphaltRough = deriveWetAsphaltRoughness(phAsphalt.diff.image as CanvasImageSource, 512, maxAniso);
        }
      } else if (asphalt?.image) {
        const m = deriveNormalAndRoughnessFromSource(asphalt.image as CanvasImageSource, 512, 0.85, 0.72, 0.2, false, maxAniso);
        surfaces.asphaltNor = m.nor;
        surfaces.asphaltRough = m.rough;
        surfaces.wetAsphaltRough = deriveWetAsphaltRoughness(asphalt.image as CanvasImageSource, 512, maxAniso);
      }

      if (grassGround) {
        surfaces.grassNor = grassGround.nor;
        surfaces.grassRough = grassGround.rough;
      } else if (grass?.image) {
        const m = deriveNormalAndRoughnessFromSource(grass.image as CanvasImageSource, 512, 1.15, 0.8, 0.16, false, maxAniso);
        surfaces.grassNor = m.nor;
        surfaces.grassRough = m.rough;
      }

      if (concreteWorn) {
        surfaces.concreteNor = concreteWorn.nor;
        surfaces.concreteRough = concreteWorn.rough;
        surfaces.wetConcreteDiff = concreteWorn.diff;
        surfaces.wetConcreteNor = concreteWorn.nor;
        if (concreteWorn.rough?.image) {
          surfaces.wetConcreteRough = deriveWetAsphaltRoughness(
            concreteWorn.rough.image as CanvasImageSource,
            512,
            maxAniso,
          );
        }
        surfaces.weatheredConcreteDiff = concreteWorn.diff;
        surfaces.weatheredConcreteNor = concreteWorn.nor;
        surfaces.weatheredConcreteRough = concreteWorn.rough;
        surfaces.hazardBarrierNor = concreteWorn.nor;
        surfaces.hazardBarrierRough = concreteWorn.rough;
      } else if (concrete?.image) {
        const m = deriveNormalAndRoughnessFromSource(concrete.image as CanvasImageSource, 512, 1.05, 0.74, 0.2, false, maxAniso);
        surfaces.concreteNor = m.nor;
        surfaces.concreteRough = m.rough;
      }

      if (siding?.image) {
        const m = deriveNormalAndRoughnessFromSource(siding.image as CanvasImageSource, 512, 1.2, 0.64, 0.22, false, maxAniso);
        surfaces.sidingNor = m.nor;
        surfaces.sidingRough = m.rough;
      }

      if (corrugatedIron) {
        surfaces.corrugatedNor = corrugatedIron.nor;
        surfaces.corrugatedRough = corrugatedIron.rough;
        surfaces.cargoNor = corrugatedIron.nor;
        surfaces.cargoRough = corrugatedIron.rough;
      }

      if (metalPlate) {
        surfaces.metalPlateDiff = metalPlate.diff;
        surfaces.metalPlateNor = metalPlate.nor;
        surfaces.metalPlateRough = metalPlate.rough;
        surfaces.corrugatedSteelDiff = metalPlate.diff;
      }

      if (rustMetal) {
        surfaces.rustMetalDiff = rustMetal.diff;
        surfaces.rustMetalNor = rustMetal.nor;
        surfaces.rustMetalRough = rustMetal.rough;
        surfaces.corrugatedRedDiff = rustMetal.diff;
      }

      if (woodPlanks) {
        surfaces.woodPlankDiff = woodPlanks.diff;
        surfaces.woodPlankNor = woodPlanks.nor;
        surfaces.woodPlankRough = woodPlanks.rough;
      }

      if (rockFace) {
        surfaces.naturalRockDiff = rockFace.diff;
        surfaces.naturalRockNor = rockFace.nor;
        surfaces.naturalRockRough = rockFace.rough;
        surfaces.zenStoneDiff = rockFace.diff;
      }

      if (sandGround) {
        surfaces.sandDiff = sandGround.diff;
        surfaces.sandNor = sandGround.nor;
        surfaces.sandRough = sandGround.rough;
      }

      if (snowIce) {
        surfaces.snowDiff = snowIce.diff;
        surfaces.snowNor = snowIce.nor;
        surfaces.snowRough = snowIce.rough;
      }

      if (gunGrip) {
        surfaces.gunGripDiff = gunGrip.diff;
        surfaces.gunGripNor = gunGrip.nor;
        surfaces.gunGripRough = gunGrip.rough;
      }
    },
  );
  return realPreloadPromise;
}

export type SkyDomePreset = 'storm' | 'daylight' | 'sunset' | 'twilight';

function periodicSkyHash(ix: number, iy: number, periodX: number, seed: number): number {
  const px = ((ix % periodX) + periodX) % periodX;
  let n = (px * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function periodicSkyValueNoise(u: number, v: number, freqX: number, freqY: number, seed: number): number {
  const gx = u * freqX;
  const gy = v * freqY;
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = gx - x0;
  const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const v00 = periodicSkyHash(x0, y0, freqX, seed);
  const v10 = periodicSkyHash(x0 + 1, y0, freqX, seed);
  const v01 = periodicSkyHash(x0, y0 + 1, freqX, seed);
  const v11 = periodicSkyHash(x0 + 1, y0 + 1, freqX, seed);

  const a = v00 + (v10 - v00) * sx;
  const b = v01 + (v11 - v01) * sx;
  return a + (b - a) * sy;
}

function periodicSkyFbm(u: number, v: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let fx = 6;
  let fy = 4;
  let norm = 0;
  for (let oct = 0; oct < 5; oct++) {
    sum += amp * periodicSkyValueNoise(u, v, fx, fy, seed + oct * 97);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

function createPhotorealSkyDomeTexture(preset: SkyDomePreset, maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (preset === 'storm') {
    grad.addColorStop(0.0, '#2c3542');
    grad.addColorStop(0.24, '#4e5660');
    grad.addColorStop(0.41, '#988c7b');
    grad.addColorStop(0.51, '#dfc39c');
    grad.addColorStop(0.62, '#736c62');
    grad.addColorStop(1.0, '#282d33');
  } else if (preset === 'daylight') {
    grad.addColorStop(0.0, '#2a5a96');
    grad.addColorStop(0.24, '#4e83be');
    grad.addColorStop(0.43, '#8fb8df');
    grad.addColorStop(0.51, '#c9ddf0');
    grad.addColorStop(0.64, '#798e9e');
    grad.addColorStop(1.0, '#36454f');
  } else if (preset === 'sunset') {
    grad.addColorStop(0.0, '#2c3e5e');
    grad.addColorStop(0.22, '#5a6178');
    grad.addColorStop(0.41, '#b67d58');
    grad.addColorStop(0.51, '#f0b678');
    grad.addColorStop(0.64, '#7b6252');
    grad.addColorStop(1.0, '#2c2522');
  } else {
    grad.addColorStop(0.0, '#10192b');
    grad.addColorStop(0.26, '#1e304d');
    grad.addColorStop(0.44, '#365678');
    grad.addColorStop(0.52, '#547a99');
    grad.addColorStop(0.64, '#243447');
    grad.addColorStop(1.0, '#0c1320');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const seedBase = preset === 'storm' ? 11 : preset === 'daylight' ? 37 : preset === 'sunset' ? 73 : 109;

  for (let y = 0; y < h; y++) {
    const v = y / h;
    const horizonBand = Math.exp(-Math.pow((v - 0.44) / 0.14, 2));
    const upperSkyWeight = v < 0.53 ? Math.min(1, (0.53 - v) / 0.12) : 0.15;

    for (let x = 0; x < w; x++) {
      const u = x / w;
      const o = (y * w + x) * 4;

      // Subtle domain warp for organic billowing cumulus forms
      const wx = u + 0.045 * (periodicSkyFbm(u + 0.3, v * 0.9, seedBase + 13) - 0.5);
      const wy = v + 0.035 * (periodicSkyFbm(u + 0.7, v * 1.1, seedBase + 29) - 0.5);

      const fbm = periodicSkyFbm(wx, wy, seedBase);
      const fbmSun = periodicSkyFbm(wx - 0.014, wy + 0.012, seedBase);
      const sunAngleDist = Math.abs(((u - 0.5 + 1.5) % 1) - 0.5);
      const sunGlow = Math.exp(-Math.pow(sunAngleDist / 0.16, 2)) * horizonBand;
      const sunCore = Math.exp(-Math.pow(sunAngleDist / 0.05, 2)) * Math.exp(-Math.pow((v - 0.44) / 0.055, 2));

      let r = d[o];
      let g = d[o + 1];
      let b = d[o + 2];

      const density = Math.max(0, Math.min(1, (fbm - 0.42) / 0.36)) * upperSkyWeight;
      const edgeHighlight = Math.max(0, Math.min(1, (fbm - fbmSun) * 6.0 + 0.35)) * density;

      if (preset === 'storm') {
        const belly = Math.max(0, Math.min(1, (0.64 - fbm) / 0.34)) * upperSkyWeight;
        r = r * (1 - belly * 0.48) + 46 * belly * 0.48;
        g = g * (1 - belly * 0.46) + 52 * belly * 0.46;
        b = b * (1 - belly * 0.42) + 60 * belly * 0.42;

        const lit = edgeHighlight * (0.45 + sunGlow * 1.1);
        r = Math.min(255, r + lit * 112 + sunCore * 80);
        g = Math.min(255, g + lit * 92 + sunCore * 64);
        b = Math.min(255, b + lit * 64 + sunCore * 38);
      } else if (preset === 'daylight') {
        const cloudUnder = density * (1 - edgeHighlight * 0.65);
        r = r * (1 - cloudUnder * 0.45) + 124 * cloudUnder * 0.45;
        g = g * (1 - cloudUnder * 0.45) + 144 * cloudUnder * 0.45;
        b = b * (1 - cloudUnder * 0.45) + 168 * cloudUnder * 0.45;

        const sunlit = edgeHighlight * (0.75 + sunGlow * 0.55);
        r = Math.min(255, r + sunlit * 120 + sunCore * 45);
        g = Math.min(255, g + sunlit * 122 + sunCore * 42);
        b = Math.min(255, b + sunlit * 118 + sunCore * 30);
      } else if (preset === 'sunset') {
        const belly = density * (1 - edgeHighlight * 0.58);
        r = r * (1 - belly * 0.42) + 84 * belly * 0.42;
        g = g * (1 - belly * 0.42) + 68 * belly * 0.42;
        b = b * (1 - belly * 0.42) + 86 * belly * 0.42;

        const warmRim = edgeHighlight * (0.55 + sunGlow * 1.15);
        r = Math.min(255, r + warmRim * 130 + sunCore * 75);
        g = Math.min(255, g + warmRim * 88 + sunCore * 52);
        b = Math.min(255, b + warmRim * 52 + sunCore * 25);
      } else {
        const wisp = density * (0.6 + sunGlow * 0.5);
        r = Math.min(255, r + wisp * 38 + sunCore * 35);
        g = Math.min(255, g + wisp * 58 + sunCore * 48);
        b = Math.min(255, b + wisp * 82 + sunCore * 60);
      }

      d[o] = Math.max(0, Math.min(255, Math.round(r)));
      d[o + 1] = Math.max(0, Math.min(255, Math.round(g)));
      d[o + 2] = Math.max(0, Math.min(255, Math.round(b)));
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function getSkyDomePresetForMap(mapId: string): SkyDomePreset {
  if (mapId === 'obsidian-foundry' || mapId === 'tilted-boulevard') return 'storm';
  if (mapId === 'pleasant-suburbs' || mapId === 'estate-garden' || mapId === 'cyber-harbor') return 'daylight';
  if (mapId === 'borealis-citadel' || mapId === 'neon-rooftop') return 'twilight';
  return 'sunset';
}

export function getBiomeSkyDomeTexture(renderer: THREE.WebGLRenderer, mapId: string): THREE.CanvasTexture {
  const surfaces = getRealSurfaceTextures(renderer);
  const preset = getSkyDomePresetForMap(mapId);
  if (preset === 'storm') return surfaces.stormSkyTex;
  if (preset === 'daylight') return surfaces.skyDomeDaylightTex;
  if (preset === 'twilight') return surfaces.skyDomeTwilightTex;
  return surfaces.skyDomeSunsetTex;
}

export function getRealSurfaceTextures(renderer: THREE.WebGLRenderer): RealSurfaceTextures {
  if (!cachedSurfaces) {
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const clap = createClapboardTextures(maxAniso);
    const stucco = createStuccoTextures(maxAniso);
    const shingle = createShingleTextures(maxAniso);
    const plaza = createConcretePlazaTextures(maxAniso);
    const sidewalk = createSidewalkTextures(maxAniso);
    const wood = createWoodPlankTextures(maxAniso);
    const zen = createZenStoneTextures(maxAniso);
    const sky = createSkyscraperTextures(maxAniso);
    const panes = createWindowPaneTextures(maxAniso);
    const brickBump = createBrickBump(maxAniso);
    const asphaltBump = createAsphaltBump(maxAniso);
    const bark = createBarkMaps(maxAniso);
    const leafCard = createBotanicalLeafClusterMaps(maxAniso);
    const soil = createSoilMaps(maxAniso);
    const wetConcrete = createWetConcreteMaps(maxAniso);
    const weatheredConcrete = createWeatheredConcreteMaps(maxAniso);
    const naturalRock = createNaturalRockMaps(maxAniso);
    const waterNor = createWaterNormalMap(maxAniso);
    const corrugated = createCorrugatedMetalMaps(maxAniso);
    const cargo = createCargoContainerMaps(maxAniso);
    const hazardBarrier = createHazardBarrierMaps(maxAniso);
    const shutterDoor = createShutterDoorMaps(maxAniso);
    const stormSkyTex = createPhotorealSkyDomeTexture('storm', maxAniso);
    const skyDomeDaylightTex = createPhotorealSkyDomeTexture('daylight', maxAniso);
    const skyDomeSunsetTex = createPhotorealSkyDomeTexture('sunset', maxAniso);
    const skyDomeTwilightTex = createPhotorealSkyDomeTexture('twilight', maxAniso);

    const brickDerived = deriveNormalAndRoughnessFromSource(brickBump.image, 512, 1.85, 0.78, 0.18, false, maxAniso);
    const asphaltDerived = deriveNormalAndRoughnessFromSource(asphaltBump.image, 512, 0.85, 0.72, 0.2, false, maxAniso);
    const wetAsphaltRough = deriveWetAsphaltRoughness(
      (loadedAsphalt?.image as CanvasImageSource | undefined) ?? asphaltBump.image,
      512,
      maxAniso,
    );
    const concreteDerived = deriveNormalAndRoughnessFromSource(plaza.bump.image, 512, 1.05, 0.74, 0.2, false, maxAniso);
    const sidingDerived = deriveNormalAndRoughnessFromSource(clap.bump.image, 512, 1.2, 0.64, 0.22, false, maxAniso);
    const grassTex = createFoliageTexture(maxAniso);
    const grassDerived = deriveNormalAndRoughnessFromSource(grassTex.image, 256, 1.15, 0.8, 0.16, false, maxAniso);

    cachedSurfaces = {
      brickDiff: loadedBrick,
      asphaltDiff: loadedAsphalt,
      grassDiff: loadedGrass,
      concreteDiff: loadedConcrete,
      sidingDiff: loadedSiding,
      brickNor: brickDerived.nor,
      brickRough: brickDerived.rough,
      asphaltNor: asphaltDerived.nor,
      asphaltRough: asphaltDerived.rough,
      grassNor: grassDerived.nor,
      grassRough: grassDerived.rough,
      concreteNor: concreteDerived.nor,
      concreteRough: concreteDerived.rough,
      sidingNor: sidingDerived.nor,
      sidingRough: sidingDerived.rough,
      brickBump,
      asphaltBump,
      wetAsphaltRough,
      wetConcreteDiff: phLibrary.concreteWorn?.diff ?? wetConcrete.diff,
      wetConcreteNor: phLibrary.concreteWorn?.nor ?? wetConcrete.nor,
      wetConcreteRough: wetConcrete.rough,
      weatheredConcreteDiff: phLibrary.concreteWorn?.diff ?? weatheredConcrete.diff,
      weatheredConcreteNor: phLibrary.concreteWorn?.nor ?? weatheredConcrete.nor,
      weatheredConcreteRough: phLibrary.concreteWorn?.rough ?? weatheredConcrete.rough,
      naturalRockDiff: phLibrary.rockFace?.diff ?? naturalRock.diff,
      naturalRockNor: phLibrary.rockFace?.nor ?? naturalRock.nor,
      naturalRockRough: phLibrary.rockFace?.rough ?? naturalRock.rough,
      metalPlateDiff: phLibrary.metalPlate?.diff ?? corrugated.steelDiff,
      metalPlateNor: phLibrary.metalPlate?.nor ?? corrugated.nor,
      metalPlateRough: phLibrary.metalPlate?.rough ?? corrugated.rough,
      rustMetalDiff: phLibrary.rustMetal?.diff ?? corrugated.redDiff,
      rustMetalNor: phLibrary.rustMetal?.nor ?? corrugated.nor,
      rustMetalRough: phLibrary.rustMetal?.rough ?? corrugated.rough,
      sandDiff: phLibrary.sandGround?.diff ?? null,
      sandNor: phLibrary.sandGround?.nor ?? null,
      sandRough: phLibrary.sandGround?.rough ?? null,
      snowDiff: phLibrary.snowIce?.diff ?? null,
      snowNor: phLibrary.snowIce?.nor ?? null,
      snowRough: phLibrary.snowIce?.rough ?? null,
      gunGripDiff: phLibrary.gunGrip?.diff ?? null,
      gunGripNor: phLibrary.gunGrip?.nor ?? null,
      gunGripRough: phLibrary.gunGrip?.rough ?? null,
      waterNor,
      stormSkyTex,
      skyDomeDaylightTex,
      skyDomeSunsetTex,
      skyDomeTwilightTex,
      corrugatedRedDiff: corrugated.redDiff,
      corrugatedSteelDiff: corrugated.steelDiff,
      corrugatedNor: phLibrary.corrugatedIron?.nor ?? corrugated.nor,
      corrugatedRough: phLibrary.corrugatedIron?.rough ?? corrugated.rough,
      cargoRedDiff: cargo.redDiff,
      cargoSlateDiff: cargo.slateDiff,
      cargoOliveDiff: cargo.oliveDiff,
      cargoNor: phLibrary.corrugatedIron?.nor ?? cargo.nor,
      cargoRough: phLibrary.corrugatedIron?.rough ?? cargo.rough,
      hazardBarrierDiff: hazardBarrier.diff,
      hazardBarrierNor: phLibrary.concreteWorn?.nor ?? hazardBarrier.nor,
      hazardBarrierRough: phLibrary.concreteWorn?.rough ?? hazardBarrier.rough,
      shutterDoorDiff: shutterDoor.diff,
      shutterDoorNor: shutterDoor.nor,
      clapboardDiff: clap.diff,
      clapboardBump: clap.bump,
      stuccoDiff: stucco.diff,
      stuccoBump: stucco.bump,
      shingleDiff: shingle.diff,
      shingleBump: shingle.bump,
      shingleNor: shingle.nor,
      shingleRough: shingle.rough,
      concretePlazaDiff: plaza.diff,
      concretePlazaBump: plaza.bump,
      sidewalkDiff: sidewalk.diff,
      sidewalkBump: sidewalk.bump,
      woodPlankDiff: phLibrary.woodPlanks?.diff ?? wood.diff,
      woodPlankNor: phLibrary.woodPlanks?.nor ?? null,
      woodPlankRough: phLibrary.woodPlanks?.rough ?? null,
      woodPlankBump: wood.bump,
      zenStoneDiff: phLibrary.rockFace?.diff ?? zen.diff,
      zenStoneBump: zen.bump,
      foliageLeafDiff: grassTex,
      foliageCardDiff: leafCard.diff,
      foliageCardNor: leafCard.nor,
      foliageCardRough: leafCard.rough,
      barkDiff: bark.diff,
      barkNor: bark.nor,
      soilDiff: soil.diff,
      soilNor: soil.nor,
      wireMeshDiff: createWireMeshTexture(maxAniso),
      skyscraperDiff: sky.diff,
      skyscraperRough: sky.rough,
      windowPaneDiff: panes.dark,
      windowPaneLitDiff: panes.lit,
      ph: phLibrary,
    };
  }
  return cachedSurfaces;
}
