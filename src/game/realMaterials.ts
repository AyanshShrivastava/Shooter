import * as THREE from 'three';
import brickWallUrl from '../assets/images/seamless_brick_wall_1795926535819.jpg';
import asphaltRoadUrl from '../assets/images/seamless_asphalt_road_1795926535206.jpg';
import grassTurfUrl from '../assets/images/seamless_grass_turf_1795926535680.jpg';
import concretePavementUrl from '../assets/images/seamless_concrete_pavement_1795929149190.jpg';
import woodSidingUrl from '../assets/images/seamless_wood_siding_1795929165331.jpg';

export interface RealSurfaceTextures {
  brickDiff: THREE.Texture | null;
  asphaltDiff: THREE.Texture | null;
  grassDiff: THREE.Texture | null;
  concreteDiff: THREE.Texture | null;
  sidingDiff: THREE.Texture | null;
  brickBump: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  clapboardDiff: THREE.CanvasTexture;
  clapboardBump: THREE.CanvasTexture;
  stuccoDiff: THREE.CanvasTexture;
  stuccoBump: THREE.CanvasTexture;
  shingleDiff: THREE.CanvasTexture;
  shingleBump: THREE.CanvasTexture;
  concretePlazaDiff: THREE.CanvasTexture;
  concretePlazaBump: THREE.CanvasTexture;
  sidewalkDiff: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  woodPlankDiff: THREE.CanvasTexture;
  woodPlankBump: THREE.CanvasTexture;
  zenStoneDiff: THREE.CanvasTexture;
  zenStoneBump: THREE.CanvasTexture;
  foliageLeafDiff: THREE.CanvasTexture;
  barkDiff: THREE.CanvasTexture;
  skyscraperDiff: THREE.CanvasTexture;
  skyscraperRough: THREE.CanvasTexture;
  windowPaneDiff: THREE.CanvasTexture;
  windowPaneLitDiff: THREE.CanvasTexture;
}

const imageLoader = new THREE.TextureLoader();
let cachedSurfaces: RealSurfaceTextures | null = null;
let realPreloadPromise: Promise<void> | null = null;
let loadedBrick: THREE.Texture | null = null;
let loadedAsphalt: THREE.Texture | null = null;
let loadedGrass: THREE.Texture | null = null;
let loadedConcrete: THREE.Texture | null = null;
let loadedSiding: THREE.Texture | null = null;

function makeRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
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

function finalizeCanvasTex(
  canvas: HTMLCanvasElement,
  colorSpace: THREE.ColorSpace,
  maxAniso: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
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
  for (let i = 0; i < 6500; i++) {
    const v = 60 + Math.floor(rand() * 145);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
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

    // Subtle horizontal wood grain streaks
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

  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 195 + Math.floor(rand() * 44);
    ctxD.fillStyle = `rgb(${v},${v},${v})`;
    ctxD.fillRect(x, y, 3, 3);
    const bv = 120 + Math.floor(rand() * 90);
    ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxB.fillRect(x, y, 2, 2);
  }

  // Architectural precast concrete expansion seams & subtle panel variation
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

      // Shadow line at shingle overlap bottom edge
      ctxD.fillStyle = 'rgba(10,14,20,0.55)';
      ctxD.fillRect(col * cw + off, r * rh + rh - 4, cw, 4);

      const bv = 140 + Math.floor(rand() * 65);
      ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
      ctxB.fillRect(col * cw + off + 1, r * rh + 1, cw - 2, rh - 3);
    }
  }
  // Fine slate granule speckle
  for (let i = 0; i < 3200; i++) {
    const v = 35 + Math.floor(rand() * 60);
    ctxD.fillStyle = `rgba(${v},${v + 4},${v + 10},0.45)`;
    ctxD.fillRect(rand() * size, rand() * size, 2, 2);
  }
  return {
    diff: finalizeCanvasTex(cDiff, THREE.SRGBColorSpace, maxAniso),
    bump: finalizeCanvasTex(cBump, THREE.NoColorSpace, maxAniso),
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
      const v = 104 + Math.floor((rand() - 0.5) * 14);
      ctxD.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
      ctxD.fillRect(col * ts + 2, r * ts + 2, ts - 4, ts - 4);
      ctxB.fillStyle = '#b4b4b4';
      ctxB.fillRect(col * ts + 2, r * ts + 2, ts - 4, ts - 4);
    }
  }
  for (let i = 0; i < 4500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 80 + Math.floor(rand() * 60);
    ctxD.fillStyle = `rgba(${v},${v + 2},${v + 6},0.35)`;
    ctxD.fillRect(x, y, 2, 2);
    const bv = 110 + Math.floor(rand() * 80);
    ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxB.fillRect(x, y, 2, 2);
  }
  ctxD.strokeStyle = 'rgba(30,36,44,0.65)';
  ctxD.lineWidth = 3;
  ctxB.strokeStyle = '#363636';
  ctxB.lineWidth = 4;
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

  for (let i = 0; i < 4000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 132 + Math.floor(rand() * 44);
    ctxD.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctxD.fillRect(x, y, 2, 2);
    const bv = 130 + Math.floor(rand() * 75);
    ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxB.fillRect(x, y, 2, 2);
  }
  ctxD.strokeStyle = 'rgba(55, 65, 81, 0.6)';
  ctxD.lineWidth = 4;
  ctxB.strokeStyle = '#323232';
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
    for (let k = 0; k < 24; k++) {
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

function createBarkTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4e392a';
  ctx.fillRect(0, 0, size, size);
  const rand = makeRand(1212);
  for (let i = 0; i < 240; i++) {
    const v = 42 + Math.floor(rand() * 48);
    ctx.fillStyle = `rgba(${v + 16},${v + 4},${v - 8},0.55)`;
    ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 4, 18 + rand() * 44);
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

  // Structural aluminum/concrete spandrel frame
  ctxD.fillStyle = '#323c4a';
  ctxD.fillRect(0, 0, w, h);
  ctxR.fillStyle = '#a8a8a8';
  ctxR.fillRect(0, 0, w, h);

  const floors = 24;
  const bays = 8;
  const fh = h / floors;
  const bw = w / bays;

  for (let row = 0; row < floors; row++) {
    // Structural floor slab band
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

      // Sky-reflective office glazing with subtle interior lighting variation
      if (roll < 0.14) {
        // Warm lit interior office
        const grad = ctxD.createLinearGradient(px, py, px, py + ph);
        grad.addColorStop(0, '#9a8458');
        grad.addColorStop(0.55, '#d6b978');
        grad.addColorStop(1, '#5d4d32');
        ctxD.fillStyle = grad;
      } else if (roll < 0.34) {
        // Cool daylight interior bounce
        const grad = ctxD.createLinearGradient(px, py, px, py + ph);
        grad.addColorStop(0, '#4c718f');
        grad.addColorStop(1, '#263a4d');
        ctxD.fillStyle = grad;
      } else {
        // Dark reflective architectural glass
        const grad = ctxD.createLinearGradient(px, py, px, py + ph);
        grad.addColorStop(0, '#2a4159');
        grad.addColorStop(0.65, '#1b2b3d');
        grad.addColorStop(1, '#121c28');
        ctxD.fillStyle = grad;
      }
      ctxD.fillRect(px, py, pw, ph);

      // Glossy glass specular roughness (dark = shiny)
      ctxR.fillStyle = '#282828';
      ctxR.fillRect(px, py, pw, ph);

      // Subtle horizontal venetian blind / mullion line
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

    // Subtle interior horizontal Venetian blind slats in upper 38%
    ctx.fillStyle = isLit ? 'rgba(110, 82, 45, 0.25)' : 'rgba(180, 205, 230, 0.14)';
    for (let y = 12; y < size * 0.38; y += 10) {
      ctx.fillRect(10, y, size - 20, 4);
    }

    // Crisp diagonal sky reflection sheen
    ctx.fillStyle = 'rgba(215, 234, 252, 0.14)';
    ctx.beginPath();
    ctx.moveTo(16, 12);
    ctx.lineTo(size * 0.56, 12);
    ctx.lineTo(16, size * 0.72);
    ctx.closePath();
    ctx.fill();

    // Window outer sash & center cross mullions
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

export function preloadRealSurfaceTextures(renderer: THREE.WebGLRenderer): Promise<void> {
  if (realPreloadPromise) return realPreloadPromise;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  realPreloadPromise = Promise.all([
    loadSeamlessImage(brickWallUrl, maxAniso),
    loadSeamlessImage(asphaltRoadUrl, maxAniso),
    loadSeamlessImage(grassTurfUrl, maxAniso),
    loadSeamlessImage(concretePavementUrl, maxAniso),
    loadSeamlessImage(woodSidingUrl, maxAniso),
  ]).then(([brick, asphalt, grass, concrete, siding]) => {
    loadedBrick = brick;
    loadedAsphalt = asphalt;
    loadedGrass = grass;
    loadedConcrete = concrete;
    loadedSiding = siding;
    if (cachedSurfaces) {
      cachedSurfaces.brickDiff = brick;
      cachedSurfaces.asphaltDiff = asphalt;
      cachedSurfaces.grassDiff = grass;
      cachedSurfaces.concreteDiff = concrete;
      cachedSurfaces.sidingDiff = siding;
    }
  });
  return realPreloadPromise;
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

    cachedSurfaces = {
      brickDiff: loadedBrick,
      asphaltDiff: loadedAsphalt,
      grassDiff: loadedGrass,
      concreteDiff: loadedConcrete,
      sidingDiff: loadedSiding,
      brickBump: createBrickBump(maxAniso),
      asphaltBump: createAsphaltBump(maxAniso),
      clapboardDiff: clap.diff,
      clapboardBump: clap.bump,
      stuccoDiff: stucco.diff,
      stuccoBump: stucco.bump,
      shingleDiff: shingle.diff,
      shingleBump: shingle.bump,
      concretePlazaDiff: plaza.diff,
      concretePlazaBump: plaza.bump,
      sidewalkDiff: sidewalk.diff,
      sidewalkBump: sidewalk.bump,
      woodPlankDiff: wood.diff,
      woodPlankBump: wood.bump,
      zenStoneDiff: zen.diff,
      zenStoneBump: zen.bump,
      foliageLeafDiff: createFoliageTexture(maxAniso),
      barkDiff: createBarkTexture(maxAniso),
      skyscraperDiff: sky.diff,
      skyscraperRough: sky.rough,
      windowPaneDiff: panes.dark,
      windowPaneLitDiff: panes.lit,
    };
  }
  return cachedSurfaces;
}
