import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ArenaMapSpec, MapBox } from '../shared/maps';
import { assetRegistry } from './assets';
import { getRealSurfaceTextures, liftPolyHavenTint, RealSurfaceTextures } from './realMaterials';

export interface FacadeBatchAccumulator {
  darkGlass: Array<{ px: number; py: number; pz: number; sx: number; sy: number; sz: number; ry?: number }>;
  litGlass: Array<{ px: number; py: number; pz: number; sx: number; sy: number; sz: number; ry?: number }>;
  frames: Array<{ px: number; py: number; pz: number; sx: number; sy: number; sz: number; ry?: number }>;
}

export function createFacadeAccumulator(): FacadeBatchAccumulator {
  return { darkGlass: [], litGlass: [], frames: [] };
}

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

function createPottedPlantMesh(
  surfaces: RealSurfaceTextures,
  withMossPole: boolean,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();

  const potMat = new THREE.MeshStandardMaterial({
    map: surfaces.concreteDiff ?? surfaces.stuccoDiff,
    normalMap: surfaces.concreteNor,
    normalScale: new THREE.Vector2(0.55, 0.55),
    color: 0xebe6dc,
    roughness: 0.56,
    metalness: 0.04,
  });
  const soilMat = new THREE.MeshStandardMaterial({
    map: surfaces.soilDiff,
    normalMap: surfaces.soilNor,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.95,
    metalness: 0.02,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    map: surfaces.foliageCardDiff,
    normalMap: surfaces.foliageCardNor,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: surfaces.foliageCardRough,
    color: 0xf4fae4,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.64,
    metalness: 0.03,
  });

  const potGeo = new THREE.CylinderGeometry(0.32, 0.22, 0.48, 12);
  const rimGeo = new THREE.TorusGeometry(0.315, 0.026, 6, 14);
  rimGeo.rotateX(Math.PI / 2);
  const soilGeo = new THREE.CylinderGeometry(0.295, 0.28, 0.05, 12);
  const clusterGeo = createBotanicalClusterGeo(0.76, 0.84);

  const pot = new THREE.Mesh(potGeo, potMat);
  pot.position.y = 0.24;
  pot.castShadow = true;
  pot.receiveShadow = true;

  const rim = new THREE.Mesh(rimGeo, potMat);
  rim.position.y = 0.475;

  const soil = new THREE.Mesh(soilGeo, soilMat);
  soil.position.y = 0.455;
  soil.receiveShadow = true;

  const crownMain = new THREE.Mesh(clusterGeo, leafMat);
  crownMain.position.set(0, withMossPole ? 0.9 : 0.78, 0);
  crownMain.castShadow = true;
  crownMain.receiveShadow = true;

  const crownTop = new THREE.Mesh(clusterGeo, leafMat);
  crownTop.position.set(0.05, withMossPole ? 1.24 : 0.96, -0.04);
  crownTop.rotation.y = 0.95;
  crownTop.scale.setScalar(withMossPole ? 0.78 : 0.72);
  crownTop.castShadow = true;

  g.add(pot, rim, soil, crownMain, crownTop);
  disposables.push(potMat, soilMat, leafMat, potGeo, rimGeo, soilGeo, clusterGeo);

  if (withMossPole) {
    const poleMat = new THREE.MeshStandardMaterial({
      map: surfaces.barkDiff,
      normalMap: surfaces.barkNor,
      normalScale: new THREE.Vector2(1.45, 1.45),
      color: 0x927252,
      roughness: 0.94,
    });
    const poleGeo = new THREE.CylinderGeometry(0.052, 0.058, 0.96, 8);
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(-0.04, 0.88, 0.02);
    pole.rotation.z = 0.06;
    pole.castShadow = true;
    g.add(pole);
    disposables.push(poleMat, poleGeo);
  }

  return g;
}

function createAsphaltRoadTexture(
  renderer: THREE.WebGLRenderer,
  dashedCenter: boolean,
): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const surfaces = getRealSurfaceTextures(renderer);

  // Tile photographic asphalt 3x3 inside the 1024px road canvas so aggregate grain is razor-fine
  const asphaltImg = surfaces.asphaltDiff?.image as CanvasImageSource | undefined;
  if (asphaltImg) {
    const tiles = 3;
    const step = size / tiles;
    for (let ty = 0; ty < tiles; ty++) {
      for (let tx = 0; tx < tiles; tx++) {
        ctx.drawImage(asphaltImg, tx * step, ty * step, step + 1, step + 1);
      }
    }
    ctx.fillStyle = 'rgba(14, 17, 22, 0.28)';
    ctx.fillRect(0, 0, size, size);
  } else {
    ctx.fillStyle = '#2b3038';
    ctx.fillRect(0, 0, size, size);
    let s = 4219;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = 0; i < 16000; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const v = 36 + Math.floor(rand() * 28);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      ctx.fillRect(x, y, 1.5, 1.5);
    }
  }

  // Realistic rubber tire wear tracks along both lanes
  ctx.fillStyle = 'rgba(12, 14, 18, 0.24)';
  ctx.fillRect(size * 0.19, 0, size * 0.15, size);
  ctx.fillRect(size * 0.66, 0, size * 0.15, size);

  // Weathered white shoulder edge lines
  ctx.fillStyle = 'rgba(232, 238, 245, 0.9)';
  ctx.fillRect(28, 0, 18, size);
  ctx.fillRect(size - 46, 0, 18, size);

  // Center yellow traffic stripes
  ctx.fillStyle = 'rgba(234, 179, 8, 0.92)';
  if (dashedCenter) {
    for (let y = 36; y < size; y += 192) {
      ctx.fillRect(size * 0.5 - 12, y, 24, 108);
    }
  } else {
    ctx.fillRect(size * 0.5 - 24, 0, 16, size);
    ctx.fillRect(size * 0.5 + 8, 0, 16, size);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function createIntersectionTexture(
  renderer: THREE.WebGLRenderer,
  crosswalks: Array<'n' | 's' | 'e' | 'w'>,
): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const surfaces = getRealSurfaceTextures(renderer);

  const asphaltImg = surfaces.asphaltDiff?.image as CanvasImageSource | undefined;
  if (asphaltImg) {
    const tiles = 3;
    const step = size / tiles;
    for (let ty = 0; ty < tiles; ty++) {
      for (let tx = 0; tx < tiles; tx++) {
        ctx.drawImage(asphaltImg, tx * step, ty * step, step + 1, step + 1);
      }
    }
    ctx.fillStyle = 'rgba(14, 17, 22, 0.28)';
    ctx.fillRect(0, 0, size, size);
  } else {
    ctx.fillStyle = '#2a2f37';
    ctx.fillRect(0, 0, size, size);
    let s = 7391;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    for (let i = 0; i < 12000; i++) {
      const v = 34 + Math.floor(rand() * 26);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
      ctx.fillRect(rand() * size, rand() * size, 1.5, 1.5);
    }
  }

  // Subtle worn intersection tire scuff box
  ctx.fillStyle = 'rgba(14, 16, 20, 0.18)';
  ctx.fillRect(192, 192, size - 384, size - 384);

  // Realistic zebra crosswalk bars & stop lines
  ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
  const stripeCount = 7;
  const barLen = 128;
  const barThick = 48;
  const margin = 32;

  if (crosswalks.includes('n')) {
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillRect(132 + i * 112, margin, barThick, barLen);
    }
    ctx.fillRect(96, margin + barLen + 28, size - 192, 16);
  }
  if (crosswalks.includes('s')) {
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillRect(132 + i * 112, size - margin - barLen, barThick, barLen);
    }
    ctx.fillRect(96, size - margin - barLen - 44, size - 192, 16);
  }
  if (crosswalks.includes('w')) {
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillRect(margin, 132 + i * 112, barLen, barThick);
    }
    ctx.fillRect(margin + barLen + 28, 96, 16, size - 192);
  }
  if (crosswalks.includes('e')) {
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillRect(size - margin - barLen, 132 + i * 112, barLen, barThick);
    }
    ctx.fillRect(size - margin - barLen - 44, 96, 16, size - 192);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

export function buildRoadNetworkAndSidewalks(
  map: ArenaMapSpec,
  root: THREE.Group,
  renderer: THREE.WebGLRenderer,
  disposables: Array<{ dispose: () => void }>,
  collidableMeshes: THREE.Object3D[],
  raycastColliders: THREE.Object3D[],
): void {
  const roads = map.roads ?? [];
  if (roads.length === 0) return;

  const surfaces = getRealSurfaceTextures(renderer);
  const dashedCenter = map.id !== 'tilted-boulevard';
  const roadTexZ = createAsphaltRoadTexture(renderer, dashedCenter);
  const sidewalkTex = surfaces.concreteDiff ?? surfaces.sidewalkDiff;
  const padTex = surfaces.concreteDiff ?? surfaces.concretePlazaDiff;
  disposables.push(roadTexZ);

  const useWetAsphalt = map.id === 'tilted-boulevard' || map.id === 'dusty-highway';
  const roadRoughSource = useWetAsphalt ? surfaces.wetAsphaltRough : surfaces.asphaltRough;

  for (const r of roads) {
    if (r.dir === 'intersection') {
      const intTex = createIntersectionTexture(renderer, r.crosswalks ?? ['n', 's', 'e', 'w']);
      const intNor = surfaces.asphaltNor.clone();
      intNor.needsUpdate = true;
      intNor.repeat.set(3, 3);
      const intRough = roadRoughSource.clone();
      intRough.needsUpdate = true;
      intRough.repeat.set(useWetAsphalt ? 1 : 3, useWetAsphalt ? 1 : 3);
      const intMat = new THREE.MeshStandardMaterial({
        map: intTex,
        normalMap: intNor,
        normalScale: new THREE.Vector2(0.46, 0.46),
        roughnessMap: intRough,
        roughness: useWetAsphalt ? 0.94 : 0.88,
        metalness: useWetAsphalt ? 0.12 : 0.06,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      });
      const intGeo = new THREE.PlaneGeometry(r.w, r.d);
      intGeo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(intGeo, intMat);
      mesh.position.set(r.x, 0.028, r.z);
      mesh.receiveShadow = true;
      root.add(mesh);
      disposables.push(intTex, intNor, intRough, intMat, intGeo);
    } else if (r.dir === 'pad') {
      const pTex = padTex.clone();
      pTex.needsUpdate = true;
      pTex.repeat.set(Math.max(1, r.w / 4), Math.max(1, r.d / 4));
      const pNor = surfaces.concreteNor.clone();
      pNor.needsUpdate = true;
      pNor.repeat.copy(pTex.repeat);
      const pRough = surfaces.concreteRough.clone();
      pRough.needsUpdate = true;
      pRough.repeat.copy(pTex.repeat);
      const mat = new THREE.MeshStandardMaterial({
        map: pTex,
        normalMap: pNor,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: pRough,
        roughness: 0.88,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const geo = new THREE.PlaneGeometry(r.w, r.d);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(r.x, 0.018, r.z);
      mesh.receiveShadow = true;
      root.add(mesh);
      disposables.push(pTex, pNor, pRough, mat, geo);
    } else {
      const length = r.dir === 'z' ? r.d : r.w;
      const width = r.dir === 'z' ? r.w : r.d;
      const rTex = roadTexZ.clone();
      rTex.needsUpdate = true;
      rTex.repeat.set(1, Math.max(1, length / 12));
      const rNor = surfaces.asphaltNor.clone();
      rNor.needsUpdate = true;
      rNor.repeat.set(3, Math.max(3, length / 4));
      const rRough = roadRoughSource.clone();
      rRough.needsUpdate = true;
      rRough.repeat.set(useWetAsphalt ? 1 : 3, useWetAsphalt ? Math.max(1, length / 18) : Math.max(3, length / 4));
      const roadMat = new THREE.MeshStandardMaterial({
        map: rTex,
        normalMap: rNor,
        normalScale: new THREE.Vector2(0.46, 0.46),
        roughnessMap: rRough,
        roughness: useWetAsphalt ? 0.94 : 0.88,
        metalness: useWetAsphalt ? 0.12 : 0.06,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const geo = new THREE.PlaneGeometry(width, length);
      geo.rotateX(-Math.PI / 2);
      if (r.dir === 'x') {
        geo.rotateY(Math.PI / 2);
      }
      const mesh = new THREE.Mesh(geo, roadMat);
      mesh.position.set(r.x, 0.024, r.z);
      mesh.receiveShadow = true;
      root.add(mesh);
      disposables.push(rTex, rNor, rRough, roadMat, geo);

      // Raised concrete sidewalks flanking urban/suburban streets
      if (r.sidewalks) {
        const swWidth = 2.4;
        const swHeight = 0.14;
        const offset = width * 0.5 + swWidth * 0.5;
        const swGeo =
          r.dir === 'z'
            ? new RoundedBoxGeometry(swWidth, swHeight, length, 2, 0.05)
            : new RoundedBoxGeometry(length, swHeight, swWidth, 2, 0.05);
        const sTex = sidewalkTex.clone();
        sTex.needsUpdate = true;
        sTex.repeat.set(
          r.dir === 'z' ? 1 : Math.max(2, length / 4),
          r.dir === 'z' ? Math.max(2, length / 4) : 1,
        );
        const sNor = surfaces.concreteNor.clone();
        sNor.needsUpdate = true;
        sNor.repeat.copy(sTex.repeat);
        const sRough = surfaces.concreteRough.clone();
        sRough.needsUpdate = true;
        sRough.repeat.copy(sTex.repeat);
        const swMat = new THREE.MeshStandardMaterial({
          map: sTex,
          normalMap: sNor,
          normalScale: new THREE.Vector2(0.55, 0.55),
          roughnessMap: sRough,
          roughness: 0.88,
          metalness: 0.05,
        });
        disposables.push(swGeo, sTex, sNor, sRough, swMat);

        for (const side of [-1, 1]) {
          const sw = new THREE.Mesh(swGeo, swMat);
          sw.position.set(
            r.dir === 'z' ? r.x + side * offset : r.x,
            swHeight * 0.5,
            r.dir === 'z' ? r.z : r.z + side * offset,
          );
          sw.receiveShadow = true;
          root.add(sw);
          collidableMeshes.push(sw);
          raycastColliders.push(sw);
        }
      }
    }
  }
}

function createStorefrontSignTexture(
  label: string,
  bgHex: string,
  fgHex: string,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = fgHex;
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildBuildingFacadeAndRoof(
  b: MapBox,
  root: THREE.Group,
  renderer: THREE.WebGLRenderer,
  disposables: Array<{ dispose: () => void }>,
  facadeAcc: FacadeBatchAccumulator,
  steelMat: THREE.Material,
  darkMat: THREE.Material,
): void {
  const surfaces = getRealSurfaceTextures(renderer);
  // 1) Window grids & ground-floor storefronts / porches / industrial corrugated bays
  if (b.facade && b.facade !== 'industrial') {
    const startY = b.facade === 'suburban' ? b.y + 1.8 : b.y + 3.6;
    const maxWindowY = b.y + b.h - 0.9;
    const floorStep = 2.55;
    const spacing = 2.75;
    const doorSide = b.z >= 0 ? -1 : 1;
    const doorX = b.facade === 'suburban' && b.w >= 11 ? b.x + 1.45 : b.x;
    const garageX = b.x - b.w * 0.24;

    // Upper-story windows on all 4 walls
    let idx = 0;
    for (let wy = startY; wy <= maxWindowY; wy += floorStep) {
      // North/South walls (+/-Z)
      const countX = Math.max(1, Math.floor((b.w - 2.2) / spacing));
      const spanX = (countX - 1) * spacing;
      for (let i = 0; i < countX; i++) {
        const wx = b.x - spanX * 0.5 + i * spacing;
        for (const side of [-1, 1]) {
          // Keep suburban ground-floor front windows clear of front porch door & garage door
          if (b.facade === 'suburban' && side === doorSide && wy < b.y + 2.6) {
            if (Math.abs(wx - doorX) < 1.35) continue;
            if (b.w >= 11 && Math.abs(wx - garageX) < 2.25) continue;
          }
          const wz = b.z + side * (b.d * 0.5 + 0.04);
          const isLit = (idx + i + (side > 0 ? 1 : 0)) % 3 === 0;
          const target = isLit ? facadeAcc.litGlass : facadeAcc.darkGlass;
          target.push({ px: wx, py: wy, pz: wz, sx: 1.25, sy: 1.45, sz: 0.09 });
          facadeAcc.frames.push({ px: wx, py: wy - 0.78, pz: wz + side * 0.04, sx: 1.45, sy: 0.14, sz: 0.18 });

          // Architectural shutters flanking street-facing suburban windows
          if (b.facade === 'suburban' && side === doorSide) {
            for (const sx of [-0.78, 0.78]) {
              facadeAcc.frames.push({
                px: wx + sx,
                py: wy,
                pz: wz + side * 0.02,
                sx: 0.24,
                sy: 1.44,
                sz: 0.07,
              });
            }
          }
        }
      }
      // East/West walls (+/-X)
      const countZ = Math.max(1, Math.floor((b.d - 2.2) / spacing));
      const spanZ = (countZ - 1) * spacing;
      for (let i = 0; i < countZ; i++) {
        const wz = b.z - spanZ * 0.5 + i * spacing;
        for (const side of [-1, 1]) {
          const wx = b.x + side * (b.w * 0.5 + 0.04);
          const isLit = (idx + i + (side > 0 ? 2 : 0)) % 3 === 1;
          const target = isLit ? facadeAcc.litGlass : facadeAcc.darkGlass;
          target.push({ px: wx, py: wy, pz: wz, sx: 0.09, sy: 1.45, sz: 1.25 });
          facadeAcc.frames.push({ px: wx + side * 0.04, py: wy - 0.78, pz: wz, sx: 0.18, sy: 0.14, sz: 1.45 });
        }
      }
      idx++;
    }

    // Brick parapet coping ledge + dark tar roof deck on urban brick buildings
    if (b.facade === 'brick' && (!b.roofStyle || b.roofStyle === 'flat' || b.roofStyle === 'hvac')) {
      const copingGeo = new RoundedBoxGeometry(b.w + 0.26, 0.26, b.d + 0.26, 1, 0.04);
      const copingMat = new THREE.MeshStandardMaterial({
        map: surfaces.concreteDiff ?? surfaces.sidewalkDiff,
        normalMap: surfaces.concreteNor,
        normalScale: new THREE.Vector2(1.05, 1.05),
        roughnessMap: surfaces.concreteRough,
        color: 0xcbd5e1,
        roughness: 0.84,
      });
      const coping = new THREE.Mesh(copingGeo, copingMat);
      coping.position.set(b.x, b.y + b.h + 0.06, b.z);
      coping.castShadow = true;
      coping.receiveShadow = true;
      root.add(coping);
      disposables.push(copingGeo, copingMat);
    }

    // Ground-floor storefronts, awnings, signs, chrome diner trim, or suburban front porch + garage
    if (b.facade === 'storefront' || b.facade === 'diner') {
      const awningColor =
        b.facade === 'diner'
          ? 0xdc2626
          : b.color === '#0284c7'
            ? 0x0ea5e9
            : b.color === '#b45309'
              ? 0xea580c
              : 0x0f766e;
      const awningMat = new THREE.MeshStandardMaterial({
        map: surfaces.gunGripDiff,
        normalMap: surfaces.gunGripNor,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: surfaces.gunGripRough,
        color: liftPolyHavenTint(awningColor, 0.36),
        roughness: 0.78,
        metalness: 0.08,
      });
      const awningW = Math.min(b.w * 0.78, 7.6);
      const awningGeo = new RoundedBoxGeometry(awningW, 0.24, 1.35, 1, 0.05);
      const signLabel =
        b.facade === 'diner'
          ? 'ROUTE 66 DINER'
          : b.color === '#b45309'
            ? 'METRO CAFE'
            : b.color === '#0284c7'
              ? 'CITY PHARMACY'
              : 'URBAN MARKET';
      const signBg = b.facade === 'diner' ? '#991b1b' : b.color === '#b45309' ? '#1e293b' : '#0f172a';
      const signFg = b.facade === 'diner' ? '#fef08a' : '#f8fafc';
      const signTex = createStorefrontSignTexture(signLabel, signBg, signFg);
      const signMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: 0xffffff,
        emissiveMap: signTex,
        emissiveIntensity: 0.24,
        roughness: 0.35,
      });
      const signGeo = new RoundedBoxGeometry(Math.min(awningW * 0.85, 5.2), 0.72, 0.16, 1, 0.03);
      disposables.push(awningMat, awningGeo, signTex, signMat, signGeo);

      for (const side of [-1, 1]) {
        // Place awning + backlit sign on street-facing side (closest to z=0)
        if ((b.z > 0 && side === -1) || (b.z < 0 && side === 1)) {
          const awning = new THREE.Mesh(awningGeo, awningMat);
          awning.position.set(b.x, b.y + 2.75, b.z + side * (b.d * 0.5 + 0.58));
          awning.rotation.x = side * 0.26;
          awning.castShadow = true;

          const sign = new THREE.Mesh(signGeo, signMat);
          sign.position.set(b.x, b.y + 3.28, b.z + side * (b.d * 0.5 + 0.12));
          root.add(awning, sign);

          // Twin storefront entrance glass bays separated by a central door mullion
          const bayW = awningW * 0.36;
          for (const bx of [-awningW * 0.21, awningW * 0.21]) {
            facadeAcc.litGlass.push({
              px: b.x + bx,
              py: b.y + 1.35,
              pz: b.z + side * (b.d * 0.5 + 0.05),
              sx: bayW,
              sy: 2.1,
              sz: 0.1,
            });
          }
          facadeAcc.frames.push({
            px: b.x,
            py: b.y + 1.35,
            pz: b.z + side * (b.d * 0.5 + 0.07),
            sx: 0.22,
            sy: 2.25,
            sz: 0.14,
          });
          facadeAcc.frames.push({
            px: b.x,
            py: b.y + 2.9,
            pz: b.z + side * (b.d * 0.5 + 0.08),
            sx: awningW + 0.4,
            sy: 0.24,
            sz: 0.18,
          });

          // Potted sidewalk plants flanking cafe/storefront entrances
          const planterSpan = awningW * 0.46;
          for (const pxOffset of [-planterSpan, planterSpan]) {
            const potPlant = createPottedPlantMesh(surfaces, pxOffset > 0, disposables);
            potPlant.position.set(b.x + pxOffset, b.y, b.z + side * (b.d * 0.5 + 0.55));
            potPlant.rotation.y = side * 0.35;
            root.add(potPlant);
          }
        }
      }

      if (b.facade === 'diner') {
        const chromeGeo = new THREE.BoxGeometry(b.w + 0.22, 0.32, b.d + 0.22);
        const chrome = new THREE.Mesh(chromeGeo, steelMat);
        chrome.position.set(b.x, b.y + b.h - 0.55, b.z);
        root.add(chrome);
        disposables.push(chromeGeo);
      }
    } else if (b.facade === 'suburban') {
      const frontZ = b.z + doorSide * (b.d * 0.5 + 0.04);
      const doorGeo = new RoundedBoxGeometry(1.26, 2.22, 0.16, 1, 0.04);
      const doorMat = new THREE.MeshStandardMaterial({
        map: surfaces.woodPlankDiff,
        normalMap: surfaces.woodPlankNor,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: surfaces.woodPlankRough,
        color: liftPolyHavenTint(0x7c2d12, 0.42),
        roughness: 0.68,
        metalness: 0.08,
      });
      const door = new THREE.Mesh(doorGeo, doorMat);
      door.position.set(doorX, b.y + 1.24, frontZ);

      // Front porch canopy, twin white porch columns, & concrete stoop steps
      const porchMat = new THREE.MeshStandardMaterial({
        map: surfaces.sidingDiff ?? surfaces.clapboardDiff,
        normalMap: surfaces.sidingNor,
        color: 0xf1f5f9,
        roughness: 0.62,
      });
      const porchRoofGeo = new RoundedBoxGeometry(2.85, 0.2, 1.55, 1, 0.04);
      const porchRoof = new THREE.Mesh(porchRoofGeo, porchMat);
      porchRoof.position.set(doorX, b.y + 2.62, b.z + doorSide * (b.d * 0.5 + 0.72));
      porchRoof.castShadow = true;

      const postGeo = new THREE.CylinderGeometry(0.085, 0.095, 2.35, 8);
      for (const px of [-1.22, 1.22]) {
        const post = new THREE.Mesh(postGeo, porchMat);
        post.position.set(doorX + px, b.y + 1.38, b.z + doorSide * (b.d * 0.5 + 1.32));
        post.castShadow = true;
        root.add(post);
      }

      const stepGeo = new RoundedBoxGeometry(2.75, 0.34, 1.4, 1, 0.03);
      const stepMat = new THREE.MeshStandardMaterial({
        map: surfaces.concreteDiff ?? surfaces.sidewalkDiff,
        normalMap: surfaces.concreteNor,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: surfaces.concreteRough,
        color: 0xcbd5e1,
        roughness: 0.88,
      });
      const step = new THREE.Mesh(stepGeo, stepMat);
      step.position.set(doorX, b.y + 0.17, b.z + doorSide * (b.d * 0.5 + 0.68));
      step.receiveShadow = true;

      root.add(door, porchRoof, step);
      disposables.push(doorGeo, doorMat, porchMat, porchRoofGeo, postGeo, stepGeo, stepMat);

      // Potted porch plants (one with coir moss stake) flanking the front steps
      for (const pxOffset of [-1.52, 1.52]) {
        const porchPlant = createPottedPlantMesh(surfaces, pxOffset < 0, disposables);
        porchPlant.position.set(doorX + pxOffset, b.y, b.z + doorSide * (b.d * 0.5 + 0.66));
        porchPlant.rotation.y = pxOffset * 0.4;
        root.add(porchPlant);
      }

      // Sectional Garage Door with horizontal ribs & upper glazing on larger suburban homes
      if (b.w >= 11) {
        const garW = Math.min(3.6, b.w * 0.3);
        const garGeo = new RoundedBoxGeometry(garW, 2.35, 0.16, 1, 0.03);
        const garMat = new THREE.MeshStandardMaterial({
          map: surfaces.shutterDoorDiff,
          normalMap: surfaces.shutterDoorNor,
          normalScale: new THREE.Vector2(0.85, 0.85),
          color: 0xe6ecf2,
          roughness: 0.54,
          metalness: 0.22,
        });
        const gar = new THREE.Mesh(garGeo, garMat);
        gar.position.set(garageX, b.y + 1.26, frontZ);
        root.add(gar);
        disposables.push(garGeo, garMat);

        for (let row = 0; row < 3; row++) {
          facadeAcc.frames.push({
            px: garageX,
            py: b.y + 0.68 + row * 0.54,
            pz: frontZ + doorSide * 0.07,
            sx: garW * 0.92,
            sy: 0.06,
            sz: 0.05,
          });
        }
        for (const wx of [-garW * 0.25, garW * 0.25]) {
          facadeAcc.darkGlass.push({
            px: garageX + wx,
            py: b.y + 2.12,
            pz: frontZ + doorSide * 0.07,
            sx: garW * 0.34,
            sy: 0.28,
            sz: 0.06,
          });
        }
      }

      // Concrete foundation base on suburban homes
      const plinthGeo = new RoundedBoxGeometry(b.w + 0.14, 0.38, b.d + 0.14, 1, 0.03);
      const plinthMat = new THREE.MeshStandardMaterial({
        map: surfaces.concreteDiff ?? surfaces.sidewalkDiff,
        normalMap: surfaces.concreteNor,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: surfaces.concreteRough,
        color: 0xb6bec8,
        roughness: 0.9,
      });
      const plinth = new THREE.Mesh(plinthGeo, plinthMat);
      plinth.position.set(b.x, b.y + 0.19, b.z);
      plinth.receiveShadow = true;
      root.add(plinth);
      disposables.push(plinthGeo, plinthMat);

      // Brick Chimney Stack on suburban homes
      if (b.w >= 10) {
        const chimGeo = new RoundedBoxGeometry(1.15, 2.8, 1.15, 1, 0.05);
        const chimMat = new THREE.MeshStandardMaterial({
          map: surfaces.brickDiff ?? null,
          normalMap: surfaces.brickNor,
          normalScale: new THREE.Vector2(1.3, 1.3),
          roughnessMap: surfaces.brickRough,
          color: surfaces.brickDiff ? 0xffffff : 0x8b3a2b,
          roughness: 0.88,
          metalness: 0.04,
        });
        const chim = new THREE.Mesh(chimGeo, chimMat);
        chim.position.set(b.x + b.w * 0.28, b.y + b.h + 1.65, b.z - doorSide * b.d * 0.22);
        chim.castShadow = true;
        const capGeo = new THREE.BoxGeometry(1.32, 0.16, 1.32);
        const cap = new THREE.Mesh(capGeo, darkMat);
        cap.position.set(b.x + b.w * 0.28, b.y + b.h + 3.08, b.z - doorSide * b.d * 0.22);
        root.add(chim, cap);
        disposables.push(chimGeo, chimMat, capGeo);
      }
    }
  } else if (b.facade === 'industrial') {
    // Two-story corrugated industrial cladding (lower galvanized steel + upper faded oxide-red),
    // recessed roll-up freight bay shutter, 2nd-story gallery railings, AC unit & exhaust duct
    const faceZSide = b.z >= 0 ? -1 : 1;
    const faceXSide = b.x >= 0 ? -1 : 1;
    const faceAlongZ = b.roofStyle !== 'gable-x';

    if (b.h >= 5.2) {
      const upperH = b.h * 0.52;
      const upperGeo = new RoundedBoxGeometry(b.w + 0.08, upperH, b.d + 0.08, 1, 0.04);
      const upperMat = new THREE.MeshStandardMaterial({
        map: surfaces.corrugatedRedDiff,
        normalMap: surfaces.corrugatedNor,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: surfaces.corrugatedRough,
        color: 0xffffff,
        roughness: 0.78,
        metalness: 0.36,
      });
      const upper = new THREE.Mesh(upperGeo, upperMat);
      upper.position.set(b.x, b.y + b.h - upperH * 0.5 - 0.02, b.z);
      upper.castShadow = true;
      upper.receiveShadow = true;
      root.add(upper);
      disposables.push(upperGeo, upperMat);
    }

    // Horizontal steel structural belly band & lower concrete splash plinth
    const bandGeo = new THREE.BoxGeometry(b.w + 0.16, 0.18, b.d + 0.16);
    const band = new THREE.Mesh(bandGeo, darkMat);
    band.position.set(b.x, b.y + b.h * 0.48, b.z);
    root.add(band);
    disposables.push(bandGeo);

    const spanWidth = faceAlongZ ? b.w : b.d;
    const bayW = Math.min(3.4, spanWidth * 0.42);
    const bayH = Math.min(3.05, b.h * 0.42);
    const wallPos = faceAlongZ
      ? b.z + faceZSide * (b.d * 0.5 + 0.07)
      : b.x + faceXSide * (b.w * 0.5 + 0.07);

    if (spanWidth >= 3.8 && b.h >= 5.0) {
      // Recessed loading bay dark interior + upper rolled shutter door
      const recessGeo = faceAlongZ
        ? new THREE.BoxGeometry(bayW, bayH, 0.12)
        : new THREE.BoxGeometry(0.12, bayH, bayW);
      const recessMat = new THREE.MeshStandardMaterial({
        color: 0x0f1318,
        roughness: 0.92,
        metalness: 0.12,
      });
      const recess = new THREE.Mesh(recessGeo, recessMat);
      recess.position.set(
        faceAlongZ ? b.x : wallPos,
        b.y + bayH * 0.5 + 0.04,
        faceAlongZ ? wallPos : b.z,
      );

      const shutterH = bayH * 0.36;
      const shutterGeo = faceAlongZ
        ? new THREE.BoxGeometry(bayW * 0.94, shutterH, 0.15)
        : new THREE.BoxGeometry(0.15, shutterH, bayW * 0.94);
      const shutterMat = new THREE.MeshStandardMaterial({
        map: surfaces.shutterDoorDiff,
        normalMap: surfaces.shutterDoorNor,
        normalScale: new THREE.Vector2(1.1, 1.1),
        color: 0xd0d6de,
        roughness: 0.66,
        metalness: 0.48,
      });
      const shutter = new THREE.Mesh(shutterGeo, shutterMat);
      shutter.position.set(
        faceAlongZ ? b.x : wallPos + faceXSide * 0.02,
        b.y + bayH - shutterH * 0.5,
        faceAlongZ ? wallPos + faceZSide * 0.02 : b.z,
      );

      const lintelGeo = faceAlongZ
        ? new THREE.BoxGeometry(bayW + 0.44, 0.22, 0.24)
        : new THREE.BoxGeometry(0.24, 0.22, bayW + 0.44);
      const lintel = new THREE.Mesh(lintelGeo, darkMat);
      lintel.position.set(
        faceAlongZ ? b.x : wallPos,
        b.y + bayH + 0.12,
        faceAlongZ ? wallPos : b.z,
      );
      root.add(recess, shutter, lintel);
      disposables.push(recessGeo, recessMat, shutterGeo, shutterMat, lintelGeo);
    }

    // 2nd-story gallery observation windows + vertical safety railings + wall AC condenser & exhaust duct
    if (b.h >= 6.4 && spanWidth >= 4.0) {
      const galY = b.y + b.h * 0.64;
      const winW = Math.min(2.6, spanWidth * 0.28);
      const winH = 1.25;
      for (const offset of spanWidth >= 9 ? [-spanWidth * 0.24, spanWidth * 0.22] : [0]) {
        const wx = faceAlongZ ? b.x + offset : wallPos;
        const wz = faceAlongZ ? wallPos : b.z + offset;
        facadeAcc.litGlass.push({
          px: wx,
          py: galY,
          pz: wz,
          sx: faceAlongZ ? winW : 0.1,
          sy: winH,
          sz: faceAlongZ ? 0.1 : winW,
        });
        facadeAcc.frames.push({
          px: wx,
          py: galY - winH * 0.5 - 0.06,
          pz: wz,
          sx: faceAlongZ ? winW + 0.24 : 0.2,
          sy: 0.12,
          sz: faceAlongZ ? 0.2 : winW + 0.24,
        });
        // Thin vertical gallery safety balusters
        for (let r = -2; r <= 2; r++) {
          const rOff = (r / 2.5) * (winW * 0.45);
          facadeAcc.frames.push({
            px: faceAlongZ ? wx + rOff : wx + faceXSide * 0.08,
            py: galY - 0.22,
            pz: faceAlongZ ? wz + faceZSide * 0.08 : wz + rOff,
            sx: 0.05,
            sy: 0.72,
            sz: 0.05,
          });
        }
      }

      // Exterior wall-mounted AC condenser box & galvanized vertical exhaust pipe
      const acSide = spanWidth * 0.36;
      const acX = faceAlongZ ? b.x - acSide : wallPos + faceXSide * 0.24;
      const acZ = faceAlongZ ? wallPos + faceZSide * 0.24 : b.z - acSide;
      const acGeo = new RoundedBoxGeometry(0.76, 0.58, 0.42, 1, 0.04);
      const acMesh = new THREE.Mesh(acGeo, steelMat);
      acMesh.position.set(acX, b.y + b.h * 0.58, acZ);
      if (!faceAlongZ) acMesh.rotation.y = Math.PI / 2;
      acMesh.castShadow = true;

      const fanGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12);
      fanGeo.rotateX(Math.PI / 2);
      const fanMesh = new THREE.Mesh(fanGeo, darkMat);
      fanMesh.position.set(
        faceAlongZ ? acX : acX + faceXSide * 0.2,
        b.y + b.h * 0.58,
        faceAlongZ ? acZ + faceZSide * 0.2 : acZ,
      );
      if (!faceAlongZ) fanMesh.rotation.y = Math.PI / 2;

      const ductGeo = new THREE.BoxGeometry(0.32, b.h * 0.42, 0.28);
      const ductMesh = new THREE.Mesh(ductGeo, steelMat);
      ductMesh.position.set(
        faceAlongZ ? acX : wallPos + faceXSide * 0.12,
        b.y + b.h * 0.78,
        faceAlongZ ? wallPos + faceZSide * 0.12 : acZ,
      );
      root.add(acMesh, fanMesh, ductMesh);
      disposables.push(acGeo, fanGeo, ductGeo);
    }
  }

  // 2) Roof Styles (Real asphalt shingles or corrugated steel for industrial buildings)
  const roofStyle = b.roofStyle;
  if (!roofStyle || roofStyle === 'flat') return;

  if (roofStyle === 'gable-x' || roofStyle === 'gable-z') {
    const overhang = 0.85;
    const span = roofStyle === 'gable-x' ? b.d + overhang : b.w + overhang;
    const run = roofStyle === 'gable-x' ? b.w + overhang : b.d + overhang;
    const roofH = Math.min(3.1, span * 0.27);

    const shape = new THREE.Shape();
    shape.moveTo(-span * 0.5, 0);
    shape.lineTo(span * 0.5, 0);
    shape.lineTo(0, roofH);
    shape.closePath();

    const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: run, bevelEnabled: false });
    roofGeo.translate(0, 0, -run * 0.5);
    const uvAttr = roofGeo.attributes.uv;
    if (uvAttr) {
      for (let i = 0; i < uvAttr.count; i++) {
        uvAttr.setXY(i, uvAttr.getX(i) * 0.32, uvAttr.getY(i) * 0.32);
      }
      uvAttr.needsUpdate = true;
    }
    const isIndustrialRoof = b.facade === 'industrial';
    const roofMat = new THREE.MeshStandardMaterial({
      map: isIndustrialRoof ? surfaces.corrugatedSteelDiff : surfaces.shingleDiff,
      normalMap: isIndustrialRoof ? surfaces.corrugatedNor : surfaces.shingleNor,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: isIndustrialRoof ? surfaces.corrugatedRough : surfaces.shingleRough,
      color: isIndustrialRoof ? 0xb5bec7 : b.color === '#b91c1c' ? 0x94a3b8 : 0xcbd5e1,
      roughness: isIndustrialRoof ? 0.72 : 0.84,
      metalness: isIndustrialRoof ? 0.45 : 0.08,
    });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(b.x, b.y + b.h, b.z);
    if (roofStyle === 'gable-x') {
      roof.rotation.y = Math.PI / 2;
    }
    roof.castShadow = true;
    roof.receiveShadow = true;

    const ridgeGeo = new THREE.BoxGeometry(roofStyle === 'gable-x' ? run + 0.1 : 0.24, 0.16, roofStyle === 'gable-x' ? 0.24 : run + 0.1);
    const ridge = new THREE.Mesh(ridgeGeo, isIndustrialRoof ? steelMat : darkMat);
    ridge.position.set(b.x, b.y + b.h + roofH + 0.02, b.z);
    root.add(roof, ridge);
    disposables.push(roofGeo, roofMat, ridgeGeo);
  } else if (roofStyle === 'hip') {
    const hipGeo = new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.76, 2.75, 4);
    const hipMat = new THREE.MeshStandardMaterial({
      map: surfaces.shingleDiff,
      normalMap: surfaces.shingleNor,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: surfaces.shingleRough,
      color: 0xaab4c2,
      roughness: 0.8,
      metalness: 0.12,
    });
    const hip = new THREE.Mesh(hipGeo, hipMat);
    hip.rotation.y = Math.PI / 4;
    hip.scale.set(b.w / Math.max(b.w, b.d), 1, b.d / Math.max(b.w, b.d));
    hip.position.set(b.x, b.y + b.h + 1.35, b.z);
    hip.castShadow = true;
    root.add(hip);
    disposables.push(hipGeo, hipMat);

    // Clocktower faces with painted dial, hour ticks, brass center & hands
    if (b.id === 'metro-clocktower') {
      const bezelGeo = new THREE.CylinderGeometry(1.44, 1.44, 0.14, 24);
      bezelGeo.rotateX(Math.PI / 2);
      const bezelMat = new THREE.MeshStandardMaterial({
        color: 0x262930,
        roughness: 0.45,
        metalness: 0.65,
      });

      const dialCanvas = document.createElement('canvas');
      dialCanvas.width = 256;
      dialCanvas.height = 256;
      const dCtx = dialCanvas.getContext('2d')!;
      dCtx.fillStyle = '#f8f2e2';
      dCtx.beginPath();
      dCtx.arc(128, 128, 124, 0, Math.PI * 2);
      dCtx.fill();
      dCtx.strokeStyle = '#334155';
      dCtx.lineWidth = 8;
      dCtx.stroke();
      for (let h = 0; h < 12; h++) {
        const ang = (h / 12) * Math.PI * 2;
        const rIn = h % 3 === 0 ? 84 : 94;
        const rOut = 112;
        dCtx.strokeStyle = '#1e293b';
        dCtx.lineWidth = h % 3 === 0 ? 7 : 4;
        dCtx.beginPath();
        dCtx.moveTo(128 + Math.cos(ang) * rIn, 128 + Math.sin(ang) * rIn);
        dCtx.lineTo(128 + Math.cos(ang) * rOut, 128 + Math.sin(ang) * rOut);
        dCtx.stroke();
      }
      // Hour hand (10) & minute hand (2)
      dCtx.strokeStyle = '#0f172a';
      dCtx.lineCap = 'round';
      dCtx.lineWidth = 9;
      dCtx.beginPath();
      dCtx.moveTo(128, 128);
      dCtx.lineTo(128 - 44, 128 - 28);
      dCtx.stroke();
      dCtx.lineWidth = 6;
      dCtx.beginPath();
      dCtx.moveTo(128, 128);
      dCtx.lineTo(128 + 64, 128 - 42);
      dCtx.stroke();
      dCtx.fillStyle = '#b45309';
      dCtx.beginPath();
      dCtx.arc(128, 128, 10, 0, Math.PI * 2);
      dCtx.fill();

      const dialTex = new THREE.CanvasTexture(dialCanvas);
      dialTex.colorSpace = THREE.SRGBColorSpace;
      const dialGeo = new THREE.CircleGeometry(1.32, 24);
      const dialMat = new THREE.MeshStandardMaterial({
        map: dialTex,
        emissive: 0xfef3c7,
        emissiveMap: dialTex,
        emissiveIntensity: 0.25,
        roughness: 0.35,
      });
      disposables.push(bezelGeo, bezelMat, dialTex, dialGeo, dialMat);

      for (const side of [-1, 1]) {
        const bezelZ = new THREE.Mesh(bezelGeo, bezelMat);
        bezelZ.position.set(b.x, b.y + b.h - 1.9, b.z + side * (b.d * 0.5 + 0.04));
        const dialZ = new THREE.Mesh(dialGeo, dialMat);
        dialZ.position.set(b.x, b.y + b.h - 1.9, b.z + side * (b.d * 0.5 + 0.12));
        if (side < 0) dialZ.rotation.y = Math.PI;
        root.add(bezelZ, dialZ);

        const bezelX = new THREE.Mesh(bezelGeo, bezelMat);
        bezelX.rotation.y = Math.PI / 2;
        bezelX.position.set(b.x + side * (b.w * 0.5 + 0.04), b.y + b.h - 1.9, b.z);
        const dialX = new THREE.Mesh(dialGeo, dialMat);
        dialX.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        dialX.position.set(b.x + side * (b.w * 0.5 + 0.12), b.y + b.h - 1.9, b.z);
        root.add(bezelX, dialX);
      }
    }
  } else if (roofStyle === 'hvac') {
    const parapetMat = darkMat;
    const hvacGeo = new RoundedBoxGeometry(2.2, 1.05, 2.2, 1, 0.06);
    const hvacA = new THREE.Mesh(hvacGeo, steelMat);
    hvacA.position.set(b.x - b.w * 0.22, b.y + b.h + 0.52, b.z - b.d * 0.16);
    hvacA.castShadow = true;
    const hvacB = new THREE.Mesh(hvacGeo, steelMat);
    hvacB.position.set(b.x + b.w * 0.22, b.y + b.h + 0.52, b.z + b.d * 0.18);
    hvacB.castShadow = true;

    const fanGeo = new THREE.CylinderGeometry(0.68, 0.72, 0.35, 8);
    const fanA = new THREE.Mesh(fanGeo, parapetMat);
    fanA.position.set(b.x - b.w * 0.22, b.y + b.h + 1.15, b.z - b.d * 0.16);
    root.add(hvacA, hvacB, fanA);
    disposables.push(hvacGeo, fanGeo);
  } else if (roofStyle === 'canopy') {
    // 4 steel canopy support pillars descending cleanly to ground y=0
    const colGeo = new THREE.CylinderGeometry(0.24, 0.28, b.y, 8);
    const offsets: Array<[number, number]> = [
      [-b.w * 0.42, -b.d * 0.36],
      [b.w * 0.42, -b.d * 0.36],
      [-b.w * 0.42, b.d * 0.36],
      [b.w * 0.42, b.d * 0.36],
    ];
    for (const [ox, oz] of offsets) {
      const col = new THREE.Mesh(colGeo, steelMat);
      col.position.set(b.x + ox, b.y * 0.5, b.z + oz);
      col.castShadow = true;
      root.add(col);
    }
    const trimStripeGeo = new THREE.BoxGeometry(b.w + 0.18, 0.22, b.d + 0.18);
    const trimStripeMat = new THREE.MeshStandardMaterial({
      color: 0xfef2f2,
      emissive: 0xf8fafc,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const stripe = new THREE.Mesh(trimStripeGeo, trimStripeMat);
    stripe.position.set(b.x, b.y + b.h * 0.5, b.z);
    root.add(stripe);
    disposables.push(colGeo, trimStripeGeo, trimStripeMat);
  }
}

export function flushFacadeAccumulator(
  acc: FacadeBatchAccumulator,
  root: THREE.Group,
  renderer: THREE.WebGLRenderer,
  disposables: Array<{ dispose: () => void }>,
): void {
  const surfaces = getRealSurfaceTextures(renderer);
  const dummy = new THREE.Object3D();
  const unitGeo = new THREE.BoxGeometry(1, 1, 1);
  let used = false;

  const emitBatch = (
    items: FacadeBatchAccumulator['darkGlass'],
    mat: THREE.Material,
    castShadow: boolean,
  ) => {
    if (items.length === 0) return;
    used = true;
    const inst = new THREE.InstancedMesh(unitGeo, mat, items.length);
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    for (let i = 0; i < items.length; i++) {
      const t = items[i];
      dummy.position.set(t.px, t.py, t.pz);
      dummy.rotation.set(0, t.ry ?? 0, 0);
      dummy.scale.set(t.sx, t.sy, t.sz);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.computeBoundingSphere();
    root.add(inst);
  };

  if (acc.darkGlass.length > 0) {
    const darkGlassMat = new THREE.MeshStandardMaterial({
      map: surfaces.windowPaneDiff,
      color: 0xe2effa,
      roughness: 0.14,
      metalness: 0.56,
    });
    emitBatch(acc.darkGlass, darkGlassMat, false);
    disposables.push(darkGlassMat);
  }
  if (acc.litGlass.length > 0) {
    const litGlassMat = new THREE.MeshStandardMaterial({
      map: surfaces.windowPaneLitDiff,
      color: 0xffffff,
      emissive: 0xf59e0b,
      emissiveMap: surfaces.windowPaneLitDiff,
      emissiveIntensity: 0.36,
      roughness: 0.16,
      metalness: 0.28,
    });
    emitBatch(acc.litGlass, litGlassMat, false);
    disposables.push(litGlassMat);
  }
  if (acc.frames.length > 0) {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.65,
      metalness: 0.25,
    });
    emitBatch(acc.frames, frameMat, true);
    disposables.push(frameMat);
  }

  if (used) {
    disposables.push(unitGeo);
  } else {
    unitGeo.dispose();
  }
}

function createExtrudedCarSilhouette(
  profile: Array<[number, number]>,
  width: number,
  bevelSize = 0.06,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(profile[0][0], profile[0][1]);
  for (let i = 1; i < profile.length; i++) {
    shape.lineTo(profile[i][0], profile[i][1]);
  }
  shape.closePath();

  const innerW = Math.max(0.4, width - bevelSize * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerW,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -innerW * 0.5);
  // Rotate +90deg around Y so +shapeX -> -Z (vehicle front) and -shapeX -> +Z (vehicle rear)
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createVehicleMesh(
  kind: 'sedan' | 'pickup' | 'van' | 'cruiser',
  bodyHex: string,
  surfaces: RealSurfaceTextures,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();

  // Photorealistic automotive clearcoat paint reflecting Poly Haven HDRI + smoked glazing + alloy rims
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyHex,
    roughness: 0.36,
    metalness: 0.18,
    clearcoat: 0.42,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.92,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0b121c,
    roughness: 0.14,
    metalness: 0.35,
    envMapIntensity: 0.95,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    normalMap: surfaces.gunGripNor,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: surfaces.gunGripRough,
    color: 0x181a1f,
    roughness: 0.88,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    map: surfaces.metalPlateDiff,
    normalMap: surfaces.metalPlateNor,
    roughnessMap: surfaces.metalPlateRough,
    color: 0xb6c0ca,
    roughness: 0.28,
    metalness: 0.86,
    envMapIntensity: 0.9,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    map: surfaces.metalPlateDiff,
    normalMap: surfaces.metalPlateNor,
    color: 0x6b7785,
    roughness: 0.38,
    metalness: 0.76,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1b212a,
    roughness: 0.58,
    metalness: 0.28,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 0.24,
    roughness: 0.18,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xb45309,
    emissiveIntensity: 0.2,
    roughness: 0.24,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0x991b1b,
    emissiveIntensity: 0.28,
    roughness: 0.22,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee6,
    roughness: 0.56,
  });
  disposables.push(
    bodyMat,
    glassMat,
    tireMat,
    rimMat,
    rotorMat,
    trimMat,
    headlightMat,
    amberMat,
    taillightMat,
    plateMat,
  );

  const length = kind === 'van' ? 4.95 : kind === 'pickup' ? 4.75 : 4.35;
  const width = kind === 'van' ? 2.08 : 1.9;
  const wheelZ = length * 0.31;
  const wheelX = width * 0.46;

  // 5-Spoke Alloy Wheels + Recessed Tire Sidewall + Brake Rotors
  const tireGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.25, 22);
  tireGeo.rotateZ(Math.PI / 2);
  const barrelGeo = new THREE.CylinderGeometry(0.225, 0.225, 0.22, 16);
  barrelGeo.rotateZ(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.18, 14);
  rotorGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.265, 0.042, 0.2);
  const hubGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.275, 10);
  hubGeo.rotateZ(Math.PI / 2);
  disposables.push(tireGeo, barrelGeo, rotorGeo, spokeGeo, hubGeo);

  for (const [wx, wz] of [
    [-wheelX, -wheelZ],
    [wheelX, -wheelZ],
    [-wheelX, wheelZ],
    [wheelX, wheelZ],
  ]) {
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(wx, 0.35, wz);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const barrel = new THREE.Mesh(barrelGeo, trimMat);
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    const hub = new THREE.Mesh(hubGeo, rimMat);
    wheelGroup.add(tire, barrel, rotor, hub);
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.rotation.x = (s / 5) * Math.PI;
      wheelGroup.add(spoke);
    }
    g.add(wheelGroup);
  }

  // Sculpted continuous automotive side-profile silhouette via beveled ExtrudeGeometry
  const halfBodyL = length * 0.5 - 0.08;
  let profile: Array<[number, number]>;
  if (kind === 'van') {
    profile = [
      [-halfBodyL, 0.32],
      [halfBodyL, 0.32],
      [halfBodyL, 0.92],
      [halfBodyL - 0.24, 1.12],
      [halfBodyL - 0.84, 1.84],
      [-halfBodyL + 0.14, 1.86],
      [-halfBodyL, 1.7],
    ];
  } else if (kind === 'pickup') {
    profile = [
      [-halfBodyL, 0.33],
      [halfBodyL, 0.33],
      [halfBodyL, 0.88],
      [halfBodyL - 0.22, 1.0],
      [1.06, 1.06],
      [0.44, 1.6],
      [-0.76, 1.6],
      [-0.84, 1.04],
      [-halfBodyL, 1.04],
    ];
  } else {
    // Sleek sedan / police cruiser silhouette
    profile = [
      [-halfBodyL, 0.3],
      [halfBodyL, 0.3],
      [halfBodyL, 0.72],
      [halfBodyL - 0.18, 0.86],
      [0.98, 0.96],
      [0.34, 1.44],
      [-0.78, 1.44],
      [-1.44, 0.98],
      [-halfBodyL, 0.9],
    ];
  }

  const bodyGeo = createExtrudedCarSilhouette(profile, width, 0.07);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  g.add(bodyMesh);
  disposables.push(bodyGeo);

  // Dark lower rocker skirt & sculpted fender wheel arches
  const skirtGeo = new THREE.BoxGeometry(width + 0.04, 0.13, length * 0.94);
  const skirt = new THREE.Mesh(skirtGeo, trimMat);
  skirt.position.set(0, 0.28, 0);
  const archGeo = new THREE.CylinderGeometry(0.41, 0.41, width + 0.05, 14, 1, false, 0, Math.PI);
  archGeo.rotateZ(Math.PI / 2);
  const archF = new THREE.Mesh(archGeo, trimMat);
  archF.position.set(0, 0.36, -wheelZ);
  const archR = new THREE.Mesh(archGeo, trimMat);
  archR.position.set(0, 0.36, wheelZ);
  g.add(skirt, archF, archR);
  disposables.push(skirtGeo, archGeo);

  // Side mirrors
  const mirrorGeo = new RoundedBoxGeometry(0.18, 0.1, 0.13, 1, 0.03);
  for (const sx of [-width * 0.54, width * 0.54]) {
    const m = new THREE.Mesh(mirrorGeo, trimMat);
    m.position.set(sx, kind === 'van' ? 1.18 : 1.02, -length * 0.16);
    g.add(m);
  }
  disposables.push(mirrorGeo);

  // Flush sloped windshields & smoked side window glazing
  if (kind === 'van') {
    const wsGeo = new THREE.BoxGeometry(width * 0.78, 0.68, 0.05);
    const ws = new THREE.Mesh(wsGeo, glassMat);
    ws.position.set(0, 1.48, -(halfBodyL - 0.54));
    ws.rotation.x = 0.72;
    const sideGlassGeo = new THREE.BoxGeometry(width + 0.02, 0.4, 1.25);
    const sideGlass = new THREE.Mesh(sideGlassGeo, glassMat);
    sideGlass.position.set(0, 1.46, -0.98);
    const stripeGeo = new THREE.BoxGeometry(width + 0.03, 0.13, length * 0.84);
    const stripe = new THREE.Mesh(stripeGeo, trimMat);
    stripe.position.set(0, 0.52, 0);
    g.add(ws, sideGlass, stripe);
    disposables.push(wsGeo, sideGlassGeo, stripeGeo);
  } else if (kind === 'pickup') {
    const wsGeo = new THREE.BoxGeometry(width * 0.76, 0.58, 0.05);
    const ws = new THREE.Mesh(wsGeo, glassMat);
    ws.position.set(0, 1.33, -0.75);
    ws.rotation.x = 0.86;
    const rearCabGeo = new THREE.BoxGeometry(width * 0.72, 0.34, 0.05);
    const rearCab = new THREE.Mesh(rearCabGeo, glassMat);
    rearCab.position.set(0, 1.34, 0.8);
    const sideGlassGeo = new THREE.BoxGeometry(width + 0.02, 0.34, 1.06);
    const sideGlass = new THREE.Mesh(sideGlassGeo, glassMat);
    sideGlass.position.set(0, 1.32, 0.14);
    const bedGeo = new THREE.BoxGeometry(width * 0.78, 0.08, 1.34);
    const bed = new THREE.Mesh(bedGeo, trimMat);
    bed.position.set(0, 1.09, 1.56);
    g.add(ws, rearCab, sideGlass, bed);
    disposables.push(wsGeo, rearCabGeo, sideGlassGeo, bedGeo);
  } else {
    const wsGeo = new THREE.BoxGeometry(width * 0.76, 0.56, 0.05);
    const wsF = new THREE.Mesh(wsGeo, glassMat);
    wsF.position.set(0, 1.21, -0.66);
    wsF.rotation.x = 0.92;
    const wsR = new THREE.Mesh(wsGeo, glassMat);
    wsR.position.set(0, 1.21, 1.11);
    wsR.rotation.x = -0.96;
    const sideGlassGeo = new THREE.BoxGeometry(width + 0.02, 0.32, 1.32);
    const sideGlass = new THREE.Mesh(sideGlassGeo, glassMat);
    sideGlass.position.set(0, 1.18, 0.22);
    const bPillarGeo = new THREE.BoxGeometry(width + 0.03, 0.36, 0.12);
    const bPillar = new THREE.Mesh(bPillarGeo, trimMat);
    bPillar.position.set(0, 1.18, 0.22);
    g.add(wsF, wsR, sideGlass, bPillar);
    disposables.push(wsGeo, sideGlassGeo, bPillarGeo);

    if (kind === 'cruiser') {
      const doorGeo = new THREE.BoxGeometry(width + 0.03, 0.42, 1.34);
      const doorWhite = new THREE.Mesh(doorGeo, rimMat);
      doorWhite.position.set(0, 0.62, 0.1);
      const barBaseGeo = new THREE.BoxGeometry(1.16, 0.1, 0.26);
      const barRedGeo = new THREE.BoxGeometry(0.46, 0.12, 0.28);
      const barBlueMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.85,
      });
      const barBase = new THREE.Mesh(barBaseGeo, trimMat);
      barBase.position.set(0, 1.52, 0.22);
      const barRed = new THREE.Mesh(barRedGeo, taillightMat);
      barRed.position.set(-0.34, 1.53, 0.22);
      const barBlue = new THREE.Mesh(barRedGeo, barBlueMat);
      barBlue.position.set(0.34, 1.53, 0.22);
      g.add(doorWhite, barBase, barRed, barBlue);
      disposables.push(doorGeo, barBaseGeo, barRedGeo, barBlueMat);
    }
  }

  // Front grille + chrome bezel, bumpers, rear license plate, LED headlights & taillights
  const bumperGeo = new RoundedBoxGeometry(width + 0.06, 0.18, 0.18, 1, 0.04);
  const frontBumper = new THREE.Mesh(bumperGeo, trimMat);
  frontBumper.position.set(0, 0.33, -length * 0.5);
  const rearBumper = new THREE.Mesh(bumperGeo, trimMat);
  rearBumper.position.set(0, 0.33, length * 0.5);

  const grilleGeo = new THREE.BoxGeometry(0.84, 0.24, 0.07);
  const grilleBezelGeo = new THREE.BoxGeometry(0.92, 0.3, 0.05);
  const grille = new THREE.Mesh(grilleGeo, trimMat);
  grille.position.set(0, 0.58, -length * 0.5 - 0.01);
  const grilleBezel = new THREE.Mesh(grilleBezelGeo, rimMat);
  grilleBezel.position.set(0, 0.58, -length * 0.5);

  const plateGeo = new THREE.BoxGeometry(0.38, 0.16, 0.04);
  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, 0.58, length * 0.5 + 0.01);

  const lightGeo = new THREE.BoxGeometry(0.34, 0.13, 0.08);
  const turnGeo = new THREE.BoxGeometry(0.1, 0.13, 0.09);
  for (const sx of [-0.64, 0.64]) {
    const hl = new THREE.Mesh(lightGeo, headlightMat);
    hl.position.set(sx, 0.64, -length * 0.5 - 0.01);
    const hlTurn = new THREE.Mesh(turnGeo, amberMat);
    hlTurn.position.set(sx + Math.sign(sx) * 0.19, 0.64, -length * 0.5);
    const tl = new THREE.Mesh(lightGeo, taillightMat);
    tl.position.set(sx, 0.68, length * 0.5 + 0.01);
    g.add(hl, hlTurn, tl);
  }
  g.add(frontBumper, rearBumper, grille, grilleBezel, rearPlate);
  disposables.push(bumperGeo, grilleGeo, grilleBezelGeo, plateGeo, lightGeo, turnGeo);

  return g;
}

function createStreetLampMesh(
  surfaces: RealSurfaceTextures,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({
    map: surfaces.metalPlateDiff,
    normalMap: surfaces.metalPlateNor,
    roughnessMap: surfaces.metalPlateRough,
    color: liftPolyHavenTint(0x3b4858, 0.35),
    roughness: 0.42,
    metalness: 0.72,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde047,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });

  const baseGeo = new THREE.CylinderGeometry(0.18, 0.26, 0.45, 8);
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 4.9, 8);
  const armGeo = new THREE.BoxGeometry(1.35, 0.09, 0.12);
  const hoodGeo = new THREE.BoxGeometry(0.55, 0.14, 0.32);
  const bulbGeo = new THREE.BoxGeometry(0.38, 0.08, 0.22);

  const base = new THREE.Mesh(baseGeo, poleMat);
  base.position.y = 0.22;
  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.position.y = 2.65;
  pole.castShadow = true;
  const arm = new THREE.Mesh(armGeo, poleMat);
  arm.position.set(0.62, 5.05, 0);
  const hood = new THREE.Mesh(hoodGeo, poleMat);
  hood.position.set(1.25, 5.02, 0);
  const bulb = new THREE.Mesh(bulbGeo, bulbMat);
  bulb.position.set(1.25, 4.94, 0);

  g.add(base, pole, arm, hood, bulb);
  disposables.push(poleMat, bulbMat, baseGeo, poleGeo, armGeo, hoodGeo, bulbGeo);
  return g;
}

function createTrafficSignalMesh(
  surfaces: RealSurfaceTextures,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    map: surfaces.metalPlateDiff,
    normalMap: surfaces.metalPlateNor,
    roughnessMap: surfaces.metalPlateRough,
    color: liftPolyHavenTint(0x283342, 0.34),
    roughness: 0.46,
    metalness: 0.66,
  });
  const yellowMat = new THREE.MeshStandardMaterial({
    map: surfaces.metalPlateDiff,
    normalMap: surfaces.metalPlateNor,
    color: liftPolyHavenTint(0xf59e0b, 0.35),
    roughness: 0.38,
    metalness: 0.38,
  });
  const redGlow = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.9 });
  const amberGlow = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.2 });
  const greenGlow = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.9 });

  const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 4.9, 8);
  const armGeo = new THREE.BoxGeometry(3.2, 0.14, 0.14);
  const boxGeo = new THREE.BoxGeometry(0.42, 1.05, 0.36);
  const lensGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10);
  lensGeo.rotateX(Math.PI / 2);

  const pole = new THREE.Mesh(poleGeo, metalMat);
  pole.position.y = 2.45;
  pole.castShadow = true;
  const arm = new THREE.Mesh(armGeo, metalMat);
  arm.position.set(1.5, 4.7, 0);
  const box = new THREE.Mesh(boxGeo, yellowMat);
  box.position.set(2.5, 4.2, 0);

  const lRed = new THREE.Mesh(lensGeo, redGlow);
  lRed.position.set(2.5, 4.5, 0.18);
  const lAmb = new THREE.Mesh(lensGeo, amberGlow);
  lAmb.position.set(2.5, 4.2, 0.18);
  const lGrn = new THREE.Mesh(lensGeo, greenGlow);
  lGrn.position.set(2.5, 3.9, 0.18);

  g.add(pole, arm, box, lRed, lAmb, lGrn);
  disposables.push(metalMat, yellowMat, redGlow, amberGlow, greenGlow, poleGeo, armGeo, boxGeo, lensGeo);
  return g;
}

function createGasPumpMesh(
  surfaces: RealSurfaceTextures,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const curbMat = new THREE.MeshStandardMaterial({
    map: surfaces.concreteDiff ?? surfaces.sidewalkDiff,
    normalMap: surfaces.concreteNor,
    roughnessMap: surfaces.concreteRough,
    color: 0xaab4c0,
    roughness: 0.86,
  });
  const redMat = new THREE.MeshStandardMaterial({
    map: surfaces.metalPlateDiff,
    normalMap: surfaces.metalPlateNor,
    color: liftPolyHavenTint(0xdc2626, 0.38),
    roughness: 0.38,
    metalness: 0.38,
  });
  const bodyMat = new THREE.MeshStandardMaterial({
    map: surfaces.metalPlateDiff,
    normalMap: surfaces.metalPlateNor,
    color: 0xf4f7fa,
    roughness: 0.36,
    metalness: 0.28,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.7,
  });

  const islandGeo = new RoundedBoxGeometry(1.5, 0.22, 1.1, 1, 0.04);
  const bodyGeo = new RoundedBoxGeometry(0.95, 1.95, 0.65, 1, 0.05);
  const headerGeo = new THREE.BoxGeometry(1.04, 0.35, 0.72);
  const screenGeo = new THREE.BoxGeometry(0.62, 0.38, 0.68);
  const bollardGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.85, 8);

  const island = new THREE.Mesh(islandGeo, curbMat);
  island.position.y = 0.11;
  island.receiveShadow = true;
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 1.18;
  body.castShadow = true;
  const header = new THREE.Mesh(headerGeo, redMat);
  header.position.y = 2.28;
  const screen = new THREE.Mesh(screenGeo, screenMat);
  screen.position.y = 1.48;
  const bollardL = new THREE.Mesh(bollardGeo, redMat);
  bollardL.position.set(-0.62, 0.55, 0);
  const bollardR = new THREE.Mesh(bollardGeo, redMat);
  bollardR.position.set(0.62, 0.55, 0);

  g.add(island, body, header, screen, bollardL, bollardR);
  disposables.push(curbMat, redMat, bodyMat, screenMat, islandGeo, bodyGeo, headerGeo, screenGeo, bollardGeo);
  return g;
}

function createBusShelterMesh(
  surfaces: RealSurfaceTextures,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    map: surfaces.metalPlateDiff,
    normalMap: surfaces.metalPlateNor,
    roughnessMap: surfaces.metalPlateRough,
    color: liftPolyHavenTint(0x283444, 0.34),
    roughness: 0.42,
    metalness: 0.68,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.45,
    roughness: 0.1,
    metalness: 0.35,
    envMapIntensity: 0.9,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: surfaces.woodPlankDiff,
    normalMap: surfaces.woodPlankNor,
    roughnessMap: surfaces.woodPlankRough,
    color: liftPolyHavenTint(0x9a5b2c, 0.42),
    roughness: 0.72,
  });
  const signMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.6,
  });

  const postGeo = new THREE.BoxGeometry(0.14, 2.5, 0.14);
  const roofGeo = new RoundedBoxGeometry(3.6, 0.18, 1.5, 1, 0.04);
  const backGlassGeo = new THREE.BoxGeometry(3.2, 2.1, 0.06);
  const benchGeo = new THREE.BoxGeometry(2.4, 0.12, 0.48);
  const signGeo = new THREE.BoxGeometry(1.1, 0.28, 0.18);

  for (const sx of [-1.6, 1.6]) {
    const p = new THREE.Mesh(postGeo, frameMat);
    p.position.set(sx, 1.25, -0.55);
    p.castShadow = true;
    g.add(p);
  }
  const roof = new THREE.Mesh(roofGeo, frameMat);
  roof.position.set(0, 2.55, 0);
  roof.castShadow = true;
  const backGlass = new THREE.Mesh(backGlassGeo, glassMat);
  backGlass.position.set(0, 1.25, -0.55);
  const bench = new THREE.Mesh(benchGeo, woodMat);
  bench.position.set(0, 0.52, -0.2);
  const sign = new THREE.Mesh(signGeo, signMat);
  sign.position.set(0, 2.56, 0.72);

  g.add(roof, backGlass, bench, sign);
  disposables.push(frameMat, glassMat, woodMat, signMat, postGeo, roofGeo, backGlassGeo, benchGeo, signGeo);
  return g;
}

function createHydrantMesh(disposables: Array<{ dispose: () => void }>): THREE.Group {
  const gltfHydrant = assetRegistry.instantiatePropVariant('hydrant', 0.9, 'fire_hydrant', 0xdf382b, true);
  if (gltfHydrant) return gltfHydrant;

  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xb92b24, roughness: 0.52, metalness: 0.28 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.55 });
  const bodyGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.75, 8);
  const domeGeo = new THREE.SphereGeometry(0.18, 8, 6);
  const nozzleGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.46, 6);
  nozzleGeo.rotateZ(Math.PI / 2);

  const body = new THREE.Mesh(bodyGeo, redMat);
  body.position.y = 0.38;
  body.castShadow = true;
  const dome = new THREE.Mesh(domeGeo, capMat);
  dome.position.y = 0.76;
  const nozzles = new THREE.Mesh(nozzleGeo, capMat);
  nozzles.position.y = 0.52;
  g.add(body, dome, nozzles);
  disposables.push(redMat, capMat, bodyGeo, domeGeo, nozzleGeo);
  return g;
}

function createMailboxMesh(
  surfaces: RealSurfaceTextures,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({
    map: surfaces.woodPlankDiff,
    normalMap: surfaces.woodPlankNor,
    color: 0x64748b,
    roughness: 0.78,
  });
  const boxMat = new THREE.MeshStandardMaterial({
    map: surfaces.metalPlateDiff,
    normalMap: surfaces.metalPlateNor,
    color: liftPolyHavenTint(0x283546, 0.36),
    roughness: 0.44,
    metalness: 0.48,
  });
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.48 });

  const postGeo = new THREE.BoxGeometry(0.12, 1.05, 0.12);
  const boxGeo = new RoundedBoxGeometry(0.28, 0.3, 0.52, 1, 0.05);
  const flagGeo = new THREE.BoxGeometry(0.04, 0.18, 0.08);
  const post = new THREE.Mesh(postGeo, postMat);
  post.position.y = 0.52;
  const box = new THREE.Mesh(boxGeo, boxMat);
  box.position.y = 1.15;
  const flag = new THREE.Mesh(flagGeo, flagMat);
  flag.position.set(0.16, 1.24, 0);
  g.add(post, box, flag);
  disposables.push(postMat, boxMat, flagMat, postGeo, boxGeo, flagGeo);
  return g;
}

function createTrashBinMesh(disposables: Array<{ dispose: () => void }>): THREE.Group {
  const gltfTrash = assetRegistry.instantiatePropVariant('trash_can', 0.96, 'clean_trash', 0x6d7f72, true);
  if (gltfTrash) return gltfTrash;

  const g = new THREE.Group();
  const binMat = new THREE.MeshStandardMaterial({ color: 0x334139, roughness: 0.68, metalness: 0.22 });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0x293038, roughness: 0.55, metalness: 0.4 });
  const binGeo = new THREE.CylinderGeometry(0.32, 0.28, 0.92, 8);
  const lidGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.14, 8);
  const bin = new THREE.Mesh(binGeo, binMat);
  bin.position.y = 0.46;
  bin.castShadow = true;
  const lid = new THREE.Mesh(lidGeo, lidMat);
  lid.position.y = 0.98;
  g.add(bin, lid);
  disposables.push(binMat, lidMat, binGeo, lidGeo);
  return g;
}

function createFenceMesh(
  surfaces: RealSurfaceTextures,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: surfaces.woodPlankDiff,
    normalMap: surfaces.woodPlankNor,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: surfaces.woodPlankRough,
    color: 0xeaf0f6,
    roughness: 0.74,
  });
  const meshMat = new THREE.MeshStandardMaterial({
    map: surfaces.wireMeshDiff,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.55,
    metalness: 0.3,
  });
  const railGeo = new THREE.BoxGeometry(4.3, 0.11, 0.08);
  const picketGeo = new THREE.BoxGeometry(0.16, 1.15, 0.08);
  const netGeo = new THREE.PlaneGeometry(4.15, 1.02);
  for (const ry of [0.35, 0.9]) {
    const rail = new THREE.Mesh(railGeo, woodMat);
    rail.position.y = ry;
    g.add(rail);
  }
  for (let x = -2.0; x <= 2.01; x += 0.4) {
    const picket = new THREE.Mesh(picketGeo, woodMat);
    picket.position.set(x, 0.58, 0);
    picket.castShadow = true;
    g.add(picket);
  }
  const net = new THREE.Mesh(netGeo, meshMat);
  net.position.set(0, 0.62, -0.055);
  g.add(net);
  disposables.push(woodMat, meshMat, railGeo, picketGeo, netGeo);
  return g;
}

function createBillboardTexture(accentColor: string, isTotem: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = isTotem ? 256 : 512;
  c.height = isTotem ? 512 : 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, c.width - 20, c.height - 20);

  if (isTotem) {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(20, 20, c.width - 40, 110);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FUEL', c.width / 2, 92);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(28, 156, c.width - 56, 92);
    ctx.fillRect(28, 268, c.width - 56, 92);
    ctx.fillRect(28, 380, c.width - 56, 92);

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 46px monospace';
    ctx.fillText('2.89', c.width / 2, 218);
    ctx.fillStyle = '#4ade80';
    ctx.fillText('3.19', c.width / 2, 330);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('3.49', c.width / 2, 442);
  } else {
    ctx.fillStyle = accentColor;
    ctx.fillRect(20, 20, c.width - 40, 56);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(accentColor === '#06b6d4' ? 'METRO PLAZA' : 'MIRAGE ROUTE 66', c.width / 2, 60);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(accentColor === '#06b6d4' ? 'DOWNTOWN' : 'DINER & FUEL', c.width / 2, 148);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(accentColor === '#06b6d4' ? 'NEXT RIGHT · 200M' : 'OPEN 24 HOURS', c.width / 2, 200);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBillboardMesh(accentColor: string, isTotem: boolean, disposables: Array<{ dispose: () => void }>): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.65 });
  const signTex = createBillboardTexture(accentColor, isTotem);
  const boardMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0xffffff,
    emissiveMap: signTex,
    emissiveIntensity: 0.25,
    roughness: 0.4,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });

  if (isTotem) {
    const legGeo = new THREE.BoxGeometry(0.28, 6.2, 0.28);
    const panelGeo = new RoundedBoxGeometry(1.65, 3.2, 0.35, 1, 0.06);
    const legL = new THREE.Mesh(legGeo, steelMat);
    legL.position.set(-0.55, 3.1, 0);
    const legR = new THREE.Mesh(legGeo, steelMat);
    legR.position.set(0.55, 3.1, 0);
    const panel = new THREE.Mesh(panelGeo, boardMat);
    panel.position.set(0, 4.5, 0);
    panel.castShadow = true;
    g.add(legL, legR, panel);
    disposables.push(legGeo, panelGeo);
  } else {
    const postGeo = new THREE.CylinderGeometry(0.16, 0.2, 3.6, 8);
    const frameGeo = new RoundedBoxGeometry(4.4, 2.2, 0.28, 1, 0.06);
    const panelGeo = new THREE.BoxGeometry(4.0, 1.85, 0.32);
    for (const sx of [-1.4, 1.4]) {
      const p = new THREE.Mesh(postGeo, steelMat);
      p.position.set(sx, 1.8, 0);
      p.castShadow = true;
      g.add(p);
    }
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.y = 3.2;
    const panel = new THREE.Mesh(panelGeo, boardMat);
    panel.position.y = 3.2;
    g.add(frame, panel);
    disposables.push(postGeo, frameGeo, panelGeo);
  }
  disposables.push(steelMat, signTex, boardMat, frameMat);
  return g;
}

export function buildStreetProps(
  map: ArenaMapSpec,
  root: THREE.Group,
  renderer: THREE.WebGLRenderer,
  disposables: Array<{ dispose: () => void }>,
  collidableMeshes: THREE.Object3D[],
  raycastColliders: THREE.Object3D[],
  aoPlanes: Array<{ px: number; py: number; pz: number; sx: number; sy: number; sz: number; ry?: number }>,
): void {
  const props = map.streetProps ?? [];
  if (props.length === 0) return;

  const surfaces = getRealSurfaceTextures(renderer);
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(proxyMat);

  for (const sp of props) {
    let meshGroup: THREE.Group;
    let aoW = 1.4;
    let aoD = 1.4;

    if (sp.kind === 'sedan' || sp.kind === 'pickup' || sp.kind === 'van' || sp.kind === 'cruiser') {
      meshGroup = createVehicleMesh(sp.kind, sp.color ?? '#ef4444', surfaces, disposables);
      aoW = 2.6;
      aoD = 5.1;
    } else if (sp.kind === 'streetlamp') {
      meshGroup = createStreetLampMesh(surfaces, disposables);
      aoW = 0.9;
      aoD = 0.9;
    } else if (sp.kind === 'traffic-light') {
      meshGroup = createTrafficSignalMesh(surfaces, disposables);
      aoW = 0.9;
      aoD = 0.9;
    } else if (sp.kind === 'gas-pump') {
      meshGroup = createGasPumpMesh(surfaces, disposables);
      aoW = 2.0;
      aoD = 1.6;
    } else if (sp.kind === 'bus-shelter') {
      meshGroup = createBusShelterMesh(surfaces, disposables);
      aoW = 4.0;
      aoD = 2.0;
    } else if (sp.kind === 'hydrant') {
      meshGroup = createHydrantMesh(disposables);
    } else if (sp.kind === 'mailbox') {
      meshGroup = createMailboxMesh(surfaces, disposables);
    } else if (sp.kind === 'trash-bin') {
      meshGroup = createTrashBinMesh(disposables);
    } else if (sp.kind === 'fence') {
      meshGroup = createFenceMesh(surfaces, disposables);
      aoW = 4.5;
      aoD = 0.7;
    } else {
      meshGroup = createBillboardMesh(sp.color ?? map.accentColor, sp.kind === 'fuel-totem', disposables);
      aoW = 2.4;
      aoD = 1.4;
    }

    meshGroup.position.set(sp.x, sp.y, sp.z);
    meshGroup.rotation.y = sp.rotY;
    if (sp.scale) meshGroup.scale.setScalar(sp.scale);
    root.add(meshGroup);

    meshGroup.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh) {
        collidableMeshes.push(m);
      }
    });

    if (sp.colliderHalf) {
      const [hx, hy, hz] = sp.colliderHalf;
      const pGeo = new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2);
      const pMesh = new THREE.Mesh(pGeo, proxyMat);
      pMesh.position.set(sp.x, sp.y + hy, sp.z);
      root.add(pMesh);
      raycastColliders.push(pMesh);
      disposables.push(pGeo);
    }

    aoPlanes.push({
      px: sp.x,
      py: sp.y + 0.02,
      pz: sp.z,
      sx: aoW,
      sy: 1,
      sz: aoD,
      ry: sp.rotY,
    });
  }
}

export function addCitySkylineBackdrop(
  map: ArenaMapSpec,
  root: THREE.Group,
  renderer: THREE.WebGLRenderer,
  disposables: Array<{ dispose: () => void }>,
): void {
  const surfaces = getRealSurfaceTextures(renderer);
  const towerCount = 28;
  const towerGeo = new RoundedBoxGeometry(11.4, 38, 11.4, 2, 0.24);
  const towerMat = new THREE.MeshStandardMaterial({
    map: surfaces.skyscraperDiff,
    roughnessMap: surfaces.skyscraperRough,
    color: 0xffffff,
    emissive: 0x3b485b,
    emissiveIntensity: 0.28,
    roughness: 0.5,
    metalness: 0.28,
    envMapIntensity: 0.95,
  });
  const crownGeo = new THREE.BoxGeometry(8.2, 1.8, 8.2);
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.58,
    metalness: 0.45,
  });
  const spireGeo = new THREE.CylinderGeometry(0.05, 0.14, 5.2, 6);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const palette = [0xb6c0cc, 0xa4b0be, 0xc6cfd9, 0xafb9c6, 0x9ca7b5];

  let s = 313;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  interface TowerEntry {
    px: number;
    pz: number;
    h: number;
    sx: number;
    sy: number;
    sz: number;
    rotY: number;
    hex: number;
    hasSpire: boolean;
  }
  const towerEntries: TowerEntry[] = [];
  for (let i = 0; i < towerCount; i++) {
    const angle = (i / towerCount) * Math.PI * 2 + 0.14;
    const dist = map.halfExtent + 15 + (i % 3) * 14;
    const sy = 0.66 + rand() * 0.96;
    const sx = 0.85 + rand() * 0.62;
    const sz = 0.85 + rand() * 0.62;
    const rotY = Math.round(rand() * 2) * (Math.PI / 4);
    if (Math.abs(Math.sin(angle)) < 0.16 || Math.abs(Math.cos(angle)) < 0.16) {
      continue;
    }
    towerEntries.push({
      px: Math.cos(angle) * dist,
      pz: Math.sin(angle) * dist,
      h: 38 * sy,
      sx,
      sy,
      sz,
      rotY,
      hex: palette[i % palette.length],
      hasSpire: i % 3 === 0,
    });
  }

  const spireEntries = towerEntries.filter((t) => t.hasSpire);
  const towers = new THREE.InstancedMesh(towerGeo, towerMat, Math.max(1, towerEntries.length));
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, Math.max(1, towerEntries.length));
  const spires = new THREE.InstancedMesh(spireGeo, crownMat, Math.max(1, spireEntries.length));

  towerEntries.forEach((t, idx) => {
    // Sink skyscraper foundations by 8m below ground so towers never appear floating
    dummy.position.set(t.px, t.h * 0.5 - 8, t.pz);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.set(t.sx, t.sy, t.sz);
    dummy.updateMatrix();
    towers.setMatrixAt(idx, dummy.matrix);
    towers.setColorAt(idx, tint.setHex(t.hex));

    dummy.position.set(t.px, t.h - 8 + 0.85, t.pz);
    dummy.scale.set(t.sx * 0.85, 1, t.sz * 0.85);
    dummy.updateMatrix();
    crowns.setMatrixAt(idx, dummy.matrix);
  });
  spireEntries.forEach((t, idx) => {
    dummy.position.set(t.px, t.h - 8 + 4.2, t.pz);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    spires.setMatrixAt(idx, dummy.matrix);
  });
  towers.computeBoundingSphere();
  crowns.computeBoundingSphere();
  spires.computeBoundingSphere();
  root.add(towers, crowns);
  if (spireEntries.length > 0) root.add(spires);
  disposables.push(towerGeo, towerMat, crownGeo, crownMat, spireGeo);

  // Realistic urban boulevard street trees with iron tree grates & multi-lobe canopies
  const streetSpots: Array<[number, number]> = [
    [-10.2, -19.5],
    [-10.2, -31.0],
    [10.2, -19.5],
    [10.2, -31.0],
    [-10.2, 19.5],
    [-10.2, 31.0],
    [10.2, 19.5],
    [10.2, 31.0],
    [-32.5, -10.2],
    [32.5, -10.2],
    [-32.5, 10.2],
    [32.5, 10.2],
  ];
  const stTrunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 2.5, 8);
  const stTrunkMat = new THREE.MeshStandardMaterial({
    map: surfaces.barkDiff,
    normalMap: surfaces.barkNor,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughness: 0.92,
  });
  const stGrateGeo = new THREE.BoxGeometry(1.45, 0.08, 1.45);
  const stGrateMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.45,
  });
  const stCrownGeo = createBotanicalClusterGeo(2.35, 2.35);
  const stCrownMat = new THREE.MeshStandardMaterial({
    map: surfaces.foliageCardDiff,
    normalMap: surfaces.foliageCardNor,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: surfaces.foliageCardRough,
    color: 0xffffff,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.68,
    metalness: 0.03,
  });
  const stTrunks = new THREE.InstancedMesh(stTrunkGeo, stTrunkMat, streetSpots.length);
  const stGrates = new THREE.InstancedMesh(stGrateGeo, stGrateMat, streetSpots.length);
  const stCrowns = new THREE.InstancedMesh(stCrownGeo, stCrownMat, streetSpots.length * 4);
  stTrunks.castShadow = true;
  stCrowns.castShadow = true;
  stCrowns.receiveShadow = true;
  const stLeafPalette = [0xf4fae4, 0xdcedb4, 0xc7e291, 0xe8f5ca];
  const stOffsets: Array<[number, number, number, number]> = [
    [0, 3.25, 0, 1.08],
    [-0.56, 2.82, 0.36, 0.84],
    [0.54, 2.88, -0.38, 0.82],
    [0.08, 2.75, 0.56, 0.78],
  ];
  for (let i = 0; i < streetSpots.length; i++) {
    const [tx, tz] = streetSpots[i];
    dummy.position.set(tx, 1.25, tz);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    stTrunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 0.05, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    stGrates.setMatrixAt(i, dummy.matrix);

    const baseHex = stLeafPalette[i % stLeafPalette.length];
    for (let l = 0; l < 4; l++) {
      const [ox, oy, oz, sc] = stOffsets[l];
      dummy.position.set(tx + ox, oy, tz + oz);
      dummy.rotation.set((l - 1.5) * 0.08, i * 1.1 + l * 1.3, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      stCrowns.setMatrixAt(i * 4 + l, dummy.matrix);
      stCrowns.setColorAt(i * 4 + l, tint.setHex(baseHex).offsetHSL(0, 0, (l - 1.5) * 0.03));
    }
  }
  stTrunks.computeBoundingSphere();
  stGrates.computeBoundingSphere();
  stCrowns.computeBoundingSphere();
  root.add(stTrunks, stGrates, stCrowns);
  disposables.push(stTrunkGeo, stTrunkMat, stGrateGeo, stGrateMat, stCrownGeo, stCrownMat);
}

export function addSuburbanTreesBackdrop(
  map: ArenaMapSpec,
  root: THREE.Group,
  renderer: THREE.WebGLRenderer,
  disposables: Array<{ dispose: () => void }>,
): void {
  const surfaces = getRealSurfaceTextures(renderer);
  const treeCount = 38;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.35, 3.2, 10);
  const branchGeo = new THREE.CylinderGeometry(0.08, 0.14, 1.85, 8);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: surfaces.barkDiff,
    normalMap: surfaces.barkNor,
    normalScale: new THREE.Vector2(1.35, 1.35),
    color: 0xffffff,
    roughness: 0.92,
  });
  const crownGeo = createBotanicalClusterGeo(2.85, 2.85);
  const crownMat = new THREE.MeshStandardMaterial({
    map: surfaces.foliageCardDiff,
    normalMap: surfaces.foliageCardNor,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: surfaces.foliageCardRough,
    color: 0xffffff,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.68,
    metalness: 0.03,
  });

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const leafPalette = [0xf4fae4, 0xdcedb4, 0xc7e291, 0xe8f5ca, 0xf2ca78];

  let s = 881;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  interface TreeEntry {
    px: number;
    pz: number;
    sc: number;
    yaw: number;
    baseHex: number;
  }
  const treeEntries: TreeEntry[] = [];
  for (let i = 0; i < treeCount; i++) {
    const a = (i / treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    if (Math.abs(Math.sin(a)) < 0.14 || Math.abs(Math.cos(a)) < 0.14) {
      continue;
    }
    const dist = map.halfExtent + 5.5 + rand() * 22;
    const sc = 0.88 + rand() * 0.68;
    treeEntries.push({
      px: Math.cos(a) * dist,
      pz: Math.sin(a) * dist,
      sc,
      yaw: rand() * Math.PI * 2,
      baseHex: leafPalette[i % leafPalette.length],
    });
  }

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, treeEntries.length));
  const branches = new THREE.InstancedMesh(branchGeo, trunkMat, Math.max(1, treeEntries.length * 2));
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, Math.max(1, treeEntries.length * 6));
  trunks.castShadow = true;
  crowns.castShadow = true;
  crowns.receiveShadow = true;

  treeEntries.forEach(({ px, pz, sc, yaw, baseHex }, idx) => {
    dummy.position.set(px, 1.55 * sc, pz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);

    // Primary split limbs
    for (let b = 0; b < 2; b++) {
      const side = b === 0 ? 1 : -1;
      dummy.position.set(
        px + Math.cos(yaw) * side * 0.52 * sc,
        2.9 * sc,
        pz - Math.sin(yaw) * side * 0.52 * sc,
      );
      dummy.rotation.set(0, yaw, -side * 0.52);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      branches.setMatrixAt(idx * 2 + b, dummy.matrix);
    }

    const lobeOffsets: Array<[number, number, number, number]> = [
      [0, 4.15 * sc, 0, 1.15],
      [-0.88 * sc, 3.55 * sc, 0.5 * sc, 0.94],
      [0.86 * sc, 3.65 * sc, -0.45 * sc, 0.9],
      [0.24 * sc, 3.45 * sc, 0.8 * sc, 0.86],
      [-0.32 * sc, 3.7 * sc, -0.8 * sc, 0.88],
      [0.08 * sc, 4.7 * sc, -0.08 * sc, 0.84],
    ];
    for (let l = 0; l < 6; l++) {
      const [ox, oy, oz, lScale] = lobeOffsets[l];
      dummy.position.set(px + ox, oy, pz + oz);
      dummy.rotation.set((rand() - 0.5) * 0.25, rand() * Math.PI, (rand() - 0.5) * 0.2);
      dummy.scale.setScalar(sc * lScale);
      dummy.updateMatrix();
      crowns.setMatrixAt(idx * 6 + l, dummy.matrix);
      crowns.setColorAt(idx * 6 + l, tint.setHex(baseHex).offsetHSL(0, 0, (l - 2.5) * 0.025));
    }
  });
  trunks.computeBoundingSphere();
  branches.computeBoundingSphere();
  crowns.computeBoundingSphere();
  if (treeEntries.length > 0) {
    root.add(trunks, branches, crowns);
  }
  disposables.push(trunkGeo, branchGeo, trunkMat, crownGeo, crownMat);
}

export function addDesertHighwayBackdrop(
  map: ArenaMapSpec,
  root: THREE.Group,
  renderer: THREE.WebGLRenderer,
  disposables: Array<{ dispose: () => void }>,
): void {
  const surfaces = getRealSurfaceTextures(renderer);
  const count = 26;
  const mesaBaseGeo = new THREE.CylinderGeometry(2.8, 4.8, 6.2, 16);
  const mesaCapGeo = new THREE.CylinderGeometry(1.9, 2.7, 3.2, 16);
  for (const geo of [mesaBaseGeo, mesaCapGeo]) {
    const uv = geo.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * 3.0, uv.getY(i) * 2.0);
      }
      uv.needsUpdate = true;
    }
  }
  const mesaMat = new THREE.MeshStandardMaterial({
    map: surfaces.naturalRockDiff,
    normalMap: surfaces.naturalRockNor,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: surfaces.naturalRockRough,
    color: 0xc27044,
    roughness: 0.92,
    metalness: 0.02,
  });
  const cactusTrunkGeo = new THREE.CapsuleGeometry(0.24, 2.8, 6, 10);
  const cactusArmGeo = new THREE.CapsuleGeometry(0.16, 0.85, 4, 8);
  const cactusMat = new THREE.MeshStandardMaterial({
    color: 0x2d6834,
    normalMap: surfaces.barkNor,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.84,
  });

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  let s = 977;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  interface DesertEntry {
    a: number;
    dist: number;
    sx: number;
    sy: number;
    mesaYaw: number;
    baseLightness: number;
    capLightness: number;
    cd: number;
    cs: number;
    cactusYaw: number;
  }
  const desertEntries: DesertEntry[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.16;
    if (Math.abs(Math.sin(a)) < 0.16) {
      continue;
    }
    desertEntries.push({
      a,
      dist: map.halfExtent + 10 + rand() * 24,
      sx: 0.9 + rand() * 1.3,
      sy: 0.8 + rand() * 1.5,
      mesaYaw: rand() * Math.PI,
      baseLightness: (rand() - 0.5) * 0.08,
      capLightness: (rand() - 0.5) * 0.08,
      cd: map.halfExtent + 5 + rand() * 12,
      cs: 0.8 + rand() * 0.55,
      cactusYaw: rand() * Math.PI,
    });
  }

  const mesas = new THREE.InstancedMesh(mesaBaseGeo, mesaMat, Math.max(1, desertEntries.length));
  const mesaCaps = new THREE.InstancedMesh(mesaCapGeo, mesaMat, Math.max(1, desertEntries.length));
  const cacti = new THREE.InstancedMesh(cactusTrunkGeo, cactusMat, Math.max(1, desertEntries.length));
  const cactusArms = new THREE.InstancedMesh(cactusArmGeo, cactusMat, Math.max(1, desertEntries.length * 2));

  desertEntries.forEach((d, idx) => {
    const mx = Math.cos(d.a) * d.dist;
    const mz = Math.sin(d.a) * d.dist;

    dummy.position.set(mx, 2.9 * d.sy, mz);
    dummy.rotation.set(0, d.mesaYaw, 0);
    dummy.scale.set(d.sx, d.sy, d.sx * 0.88);
    dummy.updateMatrix();
    mesas.setMatrixAt(idx, dummy.matrix);
    mesas.setColorAt(idx, tint.setHex(0xc47348).offsetHSL(0, 0, d.baseLightness));

    dummy.position.set(mx, 6.9 * d.sy, mz);
    dummy.scale.set(d.sx * 0.92, d.sy * 0.95, d.sx * 0.84);
    dummy.updateMatrix();
    mesaCaps.setMatrixAt(idx, dummy.matrix);
    mesaCaps.setColorAt(idx, tint.setHex(0xd48558).offsetHSL(0, 0, d.capLightness));

    const cx = Math.cos(d.a + 0.1) * d.cd;
    const cz = Math.sin(d.a + 0.1) * d.cd;
    const rotY = d.cactusYaw;
    dummy.position.set(cx, 1.55 * d.cs, cz);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.setScalar(d.cs);
    dummy.updateMatrix();
    cacti.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(cx + Math.cos(rotY) * 0.45 * d.cs, 1.85 * d.cs, cz - Math.sin(rotY) * 0.45 * d.cs);
    dummy.rotation.set(0, rotY, -0.35);
    dummy.scale.setScalar(d.cs);
    dummy.updateMatrix();
    cactusArms.setMatrixAt(idx * 2, dummy.matrix);

    dummy.position.set(cx - Math.cos(rotY) * 0.42 * d.cs, 1.45 * d.cs, cz + Math.sin(rotY) * 0.42 * d.cs);
    dummy.rotation.set(0, rotY, 0.35);
    dummy.scale.setScalar(d.cs * 0.9);
    dummy.updateMatrix();
    cactusArms.setMatrixAt(idx * 2 + 1, dummy.matrix);
  });
  mesas.computeBoundingSphere();
  mesaCaps.computeBoundingSphere();
  cacti.computeBoundingSphere();
  cactusArms.computeBoundingSphere();
  if (desertEntries.length > 0) {
    root.add(mesas, mesaCaps, cacti, cactusArms);
  }
  disposables.push(mesaBaseGeo, mesaCapGeo, mesaMat, cactusTrunkGeo, cactusArmGeo, cactusMat);
}

/**
 * Builds monumental photorealistic industrial combat-yard scenery outside the playable arena perimeter
 * (two-story corrugated warehouses with shutter bays/AC/exhaust ducts/gallery railings, overhead steel
 * truss catwalk pipe bridge, stacked CARGO shipping containers, and distant refinery towers/cranes).
 */
export function addIndustrialFoundryBackdrop(
  map: ArenaMapSpec,
  root: THREE.Group,
  renderer: THREE.WebGLRenderer,
  disposables: Array<{ dispose: () => void }>,
): void {
  const surfaces = getRealSurfaceTextures(renderer);
  const ext = map.halfExtent;

  const lowerSteelMat = new THREE.MeshStandardMaterial({
    map: surfaces.corrugatedSteelDiff,
    normalMap: surfaces.corrugatedNor,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: surfaces.corrugatedRough,
    color: 0xbec7d0,
    roughness: 0.78,
    metalness: 0.44,
  });
  const upperRedMat = new THREE.MeshStandardMaterial({
    map: surfaces.corrugatedRedDiff,
    normalMap: surfaces.corrugatedNor,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: surfaces.corrugatedRough,
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.34,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    map: surfaces.corrugatedSteelDiff,
    normalMap: surfaces.corrugatedNor,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: surfaces.corrugatedRough,
    color: 0x3b444f,
    roughness: 0.68,
    metalness: 0.5,
  });
  const galvMat = new THREE.MeshStandardMaterial({
    map: surfaces.corrugatedSteelDiff,
    normalMap: surfaces.corrugatedNor,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: surfaces.corrugatedRough,
    color: 0x5c6672,
    roughness: 0.62,
    metalness: 0.54,
  });
  const warmWindowMat = new THREE.MeshStandardMaterial({
    color: 0x3b352c,
    emissive: 0xd99b52,
    emissiveIntensity: 0.42,
    roughness: 0.35,
  });
  const darkRecessMat = new THREE.MeshStandardMaterial({
    color: 0x0e1116,
    roughness: 0.94,
    metalness: 0.08,
  });
  const shutterMat = new THREE.MeshStandardMaterial({
    map: surfaces.shutterDoorDiff,
    normalMap: surfaces.shutterDoorNor,
    normalScale: new THREE.Vector2(1.15, 1.15),
    color: 0xcbd2da,
    roughness: 0.68,
    metalness: 0.48,
  });
  disposables.push(
    lowerSteelMat,
    upperRedMat,
    darkSteelMat,
    galvMat,
    warmWindowMat,
    darkRecessMat,
    shutterMat,
  );

  // Helper to construct a 2-story corrugated steel warehouse with gable roof, bay shutter, gallery, AC & duct
  const buildWarehouse = (
    cx: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    rotY: number,
  ) => {
    const wh = new THREE.Group();
    wh.position.set(cx, 0, cz);
    wh.rotation.y = rotY;

    const lowerH = h * 0.48;
    const upperH = h * 0.52;
    const lowerGeo = new RoundedBoxGeometry(w, lowerH, d, 1, 0.06);
    const lowerMesh = new THREE.Mesh(lowerGeo, lowerSteelMat);
    lowerMesh.position.y = lowerH * 0.5;
    lowerMesh.castShadow = true;
    lowerMesh.receiveShadow = true;

    const upperGeo = new RoundedBoxGeometry(w + 0.08, upperH, d + 0.08, 1, 0.06);
    const upperMesh = new THREE.Mesh(upperGeo, upperRedMat);
    upperMesh.position.y = lowerH + upperH * 0.5;
    upperMesh.castShadow = true;
    upperMesh.receiveShadow = true;

    // Gable corrugated steel roof
    const roofH = Math.min(4.2, w * 0.22);
    const shape = new THREE.Shape();
    shape.moveTo(-(w + 1.2) * 0.5, 0);
    shape.lineTo((w + 1.2) * 0.5, 0);
    shape.lineTo(0, roofH);
    shape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: d + 1.2, bevelEnabled: false });
    roofGeo.translate(0, 0, -(d + 1.2) * 0.5);
    const roofUv = roofGeo.attributes.uv;
    if (roofUv) {
      for (let i = 0; i < roofUv.count; i++) {
        roofUv.setXY(i, roofUv.getX(i) * 0.25, roofUv.getY(i) * 0.25);
      }
      roofUv.needsUpdate = true;
    }
    const roofMesh = new THREE.Mesh(roofGeo, lowerSteelMat);
    roofMesh.position.y = h;
    roofMesh.castShadow = true;
    roofMesh.receiveShadow = true;

    // Ground-floor open loading bay + partially rolled steel shutter + interior steel framing
    const bayW = Math.min(6.4, w * 0.28);
    const bayH = lowerH * 0.84;
    const bayGeo = new THREE.BoxGeometry(bayW, bayH, 0.35);
    const bayMesh = new THREE.Mesh(bayGeo, darkRecessMat);
    bayMesh.position.set(0, bayH * 0.5, d * 0.5 + 0.02);

    const shutterH = bayH * 0.34;
    const shutGeo = new THREE.BoxGeometry(bayW * 0.94, shutterH, 0.38);
    const shutMesh = new THREE.Mesh(shutGeo, shutterMat);
    shutMesh.position.set(0, bayH - shutterH * 0.5, d * 0.5 + 0.06);

    const lintelGeo = new THREE.BoxGeometry(bayW + 0.8, 0.36, 0.5);
    const lintelMesh = new THREE.Mesh(lintelGeo, darkSteelMat);
    lintelMesh.position.set(0, bayH + 0.16, d * 0.5 + 0.08);

    // 2nd-story observation gallery windows + vertical safety railings
    const galY = lowerH + upperH * 0.42;
    const winW = Math.min(5.2, w * 0.24);
    const winH = 2.05;
    const winGeo = new THREE.BoxGeometry(winW, winH, 0.28);
    const railBarGeo = new THREE.BoxGeometry(0.06, 0.95, 0.06);
    const sillGeo = new THREE.BoxGeometry(winW + 0.3, 0.14, 0.36);

    for (const wx of [-w * 0.26, 0, w * 0.26]) {
      const win = new THREE.Mesh(winGeo, wx === 0 ? warmWindowMat : darkRecessMat);
      win.position.set(wx, galY, d * 0.5 + 0.08);
      const sill = new THREE.Mesh(sillGeo, darkSteelMat);
      sill.position.set(wx, galY - winH * 0.5, d * 0.5 + 0.12);
      wh.add(win, sill);

      for (let b = -4; b <= 4; b++) {
        const bar = new THREE.Mesh(railBarGeo, darkSteelMat);
        bar.position.set(wx + (b / 4.5) * (winW * 0.46), galY - 0.5, d * 0.5 + 0.2);
        wh.add(bar);
      }
    }

    // Wall-mounted AC condenser + galvanized exhaust duct + electrical junction box
    const acGeo = new RoundedBoxGeometry(1.1, 0.85, 0.55, 1, 0.05);
    const ac = new THREE.Mesh(acGeo, galvMat);
    ac.position.set(-w * 0.39, lowerH + 1.25, d * 0.5 + 0.26);
    const fanGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.08, 12);
    fanGeo.rotateX(Math.PI / 2);
    const fan = new THREE.Mesh(fanGeo, darkSteelMat);
    fan.position.set(-w * 0.39, lowerH + 1.25, d * 0.5 + 0.54);
    const ductGeo = new THREE.BoxGeometry(0.45, upperH * 0.85, 0.38);
    const duct = new THREE.Mesh(ductGeo, galvMat);
    duct.position.set(-w * 0.35, lowerH + upperH * 0.52, d * 0.5 + 0.2);

    wh.add(
      lowerMesh,
      upperMesh,
      roofMesh,
      bayMesh,
      shutMesh,
      lintelMesh,
      ac,
      fan,
      duct,
    );
    root.add(wh);
    disposables.push(
      lowerGeo,
      upperGeo,
      roofGeo,
      bayGeo,
      shutGeo,
      lintelGeo,
      winGeo,
      railBarGeo,
      sillGeo,
      acGeo,
      fanGeo,
      ductGeo,
    );
  };

  // Hero North two-story combat-yard warehouse + flanking West & East industrial structures
  buildWarehouse(0, -(ext + 10.5), 30, 11.4, 14, 0);
  buildWarehouse(-(ext + 11.5), -10, 24, 9.6, 13, Math.PI / 2);
  buildWarehouse(ext + 11.5, 10, 22, 9.2, 13, -Math.PI / 2);

  // Overhead steel truss catwalk & industrial pipe bridge spanning background above arena walls
  const addPipeCatwalkBridge = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    y: number,
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const spanLen = Math.hypot(dx, dz);
    const yaw = Math.atan2(dx, dz);
    const bridge = new THREE.Group();
    bridge.position.set((x1 + x2) * 0.5, y, (z1 + z2) * 0.5);
    bridge.rotation.y = yaw;

    const deckGeo = new THREE.BoxGeometry(1.75, 0.22, spanLen);
    const deck = new THREE.Mesh(deckGeo, darkSteelMat);
    deck.castShadow = true;

    const railGeo = new THREE.BoxGeometry(0.08, 0.08, spanLen);
    const railL = new THREE.Mesh(railGeo, galvMat);
    railL.position.set(-0.84, 1.05, 0);
    const railR = new THREE.Mesh(railGeo, galvMat);
    railR.position.set(0.84, 1.05, 0);

    const pipeGeo = new THREE.CylinderGeometry(0.24, 0.24, spanLen, 10);
    pipeGeo.rotateX(Math.PI / 2);
    const pipeA = new THREE.Mesh(pipeGeo, galvMat);
    pipeA.position.set(-0.42, -0.45, 0);
    const pipeB = new THREE.Mesh(pipeGeo, darkSteelMat);
    pipeB.position.set(0.42, -0.45, 0);

    const postGeo = new THREE.BoxGeometry(0.08, 1.15, 0.08);
    const stepCount = Math.max(4, Math.floor(spanLen / 3.5));
    for (let i = 0; i <= stepCount; i++) {
      const pz = -spanLen * 0.5 + (i / stepCount) * spanLen;
      const pL = new THREE.Mesh(postGeo, darkSteelMat);
      pL.position.set(-0.84, 0.54, pz);
      const pR = new THREE.Mesh(postGeo, darkSteelMat);
      pR.position.set(0.84, 0.54, pz);
      bridge.add(pL, pR);
    }

    bridge.add(deck, railL, railR, pipeA, pipeB);
    root.add(bridge);
    disposables.push(deckGeo, railGeo, pipeGeo, postGeo);
  };

  addPipeCatwalkBridge(-40, -(ext + 3.8), 40, -(ext + 3.8), 9.6);
  addPipeCatwalkBridge(-(ext + 4.4), -36, -(ext + 4.4), 32, 9.2);

  // Perimeter stacked CARGO shipping containers outside playable bounds
  const cargoMats = [
    new THREE.MeshStandardMaterial({
      map: surfaces.cargoRedDiff,
      normalMap: surfaces.cargoNor,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: surfaces.cargoRough,
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.36,
    }),
    new THREE.MeshStandardMaterial({
      map: surfaces.cargoSlateDiff,
      normalMap: surfaces.cargoNor,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: surfaces.cargoRough,
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.36,
    }),
    new THREE.MeshStandardMaterial({
      map: surfaces.cargoOliveDiff,
      normalMap: surfaces.cargoNor,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: surfaces.cargoRough,
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.36,
    }),
  ];
  const cargoGeo = new RoundedBoxGeometry(6.0, 2.6, 2.45, 1, 0.05);
  disposables.push(...cargoMats, cargoGeo);

  const containerPlacements: Array<[number, number, number, number, number]> = [
    [22, 1.3, -(ext + 4.8), 0, 0],
    [22, 3.9, -(ext + 4.8), 0.04, 1],
    [-22, 1.3, -(ext + 5.2), 0.02, 2],
    [ext + 4.6, 1.3, -18, Math.PI / 2, 1],
    [ext + 4.6, 3.9, -18, Math.PI / 2 - 0.03, 0],
    [-(ext + 5.0), 1.3, 18, Math.PI / 2, 2],
    [-16, 1.3, ext + 5.2, 0.02, 0],
    [16, 1.3, ext + 5.2, -0.02, 1],
  ];
  for (const [x, y, z, ry, mIdx] of containerPlacements) {
    const cMesh = new THREE.Mesh(cargoGeo, cargoMats[mIdx % cargoMats.length]);
    cMesh.position.set(x, y, z);
    cMesh.rotation.y = ry;
    cMesh.castShadow = true;
    cMesh.receiveShadow = true;
    root.add(cMesh);
  }

  // Distant refinery towers, smokestacks, and cylindrical storage silos fading into horizon fog
  const stackGeo = new THREE.CylinderGeometry(0.85, 1.35, 30, 12);
  const siloGeo = new THREE.CylinderGeometry(3.2, 3.35, 22, 16);
  const siloUv = siloGeo.attributes.uv;
  if (siloUv) {
    for (let i = 0; i < siloUv.count; i++) {
      siloUv.setXY(i, siloUv.getX(i) * 4.0, siloUv.getY(i) * 3.0);
    }
    siloUv.needsUpdate = true;
  }
  const stackCount = 14;
  const stacks = new THREE.InstancedMesh(stackGeo, darkSteelMat, stackCount);
  const silos = new THREE.InstancedMesh(siloGeo, galvMat, stackCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < stackCount; i++) {
    const ang = (i / stackCount) * Math.PI * 2 + 0.25;
    const dist = ext + 26 + (i % 3) * 10;
    const px = Math.cos(ang) * dist;
    const pz = Math.sin(ang) * dist;
    const sy = 0.75 + (i % 4) * 0.24;
    dummy.position.set(px, 14 * sy - 2, pz);
    dummy.rotation.set(0, ang, 0);
    dummy.scale.set(1, sy, 1);
    dummy.updateMatrix();
    stacks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px + Math.sin(ang) * 5.6, 10 * sy - 2, pz - Math.cos(ang) * 5.6);
    dummy.scale.set(0.95, sy * 0.9, 0.95);
    dummy.updateMatrix();
    silos.setMatrixAt(i, dummy.matrix);
  }
  stacks.computeBoundingSphere();
  silos.computeBoundingSphere();
  root.add(stacks, silos);
  disposables.push(stackGeo, siloGeo);
}
