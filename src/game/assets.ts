import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { CharacterId, WeaponId } from '../shared/types';

export interface LoadedGlbAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const ASSET_URLS = {
  soldier: '/models/Soldier.glb',
  helmet: '/models/DamagedHelmet.glb',
  barrel: '/models/barrel/model.gltf',
  ammo_box: '/models/ammo_box/model.gltf',
  barrier: '/models/barrier/model.gltf',
  rock: '/models/rock/model.gltf',
  container: '/models/container/model.gltf',
  bench: '/models/bench/model.gltf',
  picnic_table: '/models/picnic_table/model.gltf',
  planter: '/models/planter/model.gltf',
  bookshelf: '/models/bookshelf/model.gltf',
  table: '/models/table/model.gltf',
} as const;

export type GlbAssetKey = keyof typeof ASSET_URLS;

export interface SoldierBoneRig {
  spine2?: THREE.Bone;
  rightArm?: THREE.Bone;
  rightForeArm?: THREE.Bone;
  rightHand?: THREE.Bone;
  leftArm?: THREE.Bone;
  leftForeArm?: THREE.Bone;
  leftHand?: THREE.Bone;
  rightCurlBones: THREE.Bone[];
  leftCurlBones: THREE.Bone[];
  rightThumb?: THREE.Bone;
  leftThumb?: THREE.Bone;
}

export interface CharacterInstance {
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  actions: { idle?: THREE.AnimationAction; walk?: THREE.AnimationAction; run?: THREE.AnimationAction };
  isGlb: boolean;
  bones: SoldierBoneRig | null;
  gunAnchor: THREE.Group;
  gripAnchor: THREE.Object3D;
  foregripAnchor: THREE.Object3D;
  tpMuzzleFlash: THREE.Mesh;
  tpWeaponRoot: THREE.Group | null;
  equippedWeaponId: WeaponId;
  tintHex: number;
}

export interface FirstPersonWeaponRig {
  group: THREE.Group;
  leftArmGroup: THREE.Group;
  rightArmGroup: THREE.Group;
  boltPart: THREE.Object3D | null;
  pumpPart: THREE.Object3D | null;
  drumPart: THREE.Object3D | null;
  magPart: THREE.Object3D | null;
  muzzleLocalPos: THREE.Vector3;
}

// Reusable scratch math objects for zero-GC per-frame 2-bone IK
const _ikS = new THREE.Vector3();
const _ikE = new THREE.Vector3();
const _ikH = new THREE.Vector3();
const _ikTarget = new THREE.Vector3();
const _ikPole = new THREE.Vector3();
const _ikToTarget = new THREE.Vector3();
const _ikBendDir = new THREE.Vector3();
const _ikElbow = new THREE.Vector3();
const _ikDir1 = new THREE.Vector3();
const _ikDir2 = new THREE.Vector3();
const _ikX = new THREE.Vector3();
const _ikY = new THREE.Vector3();
const _ikZ = new THREE.Vector3();
const _ikMat = new THREE.Matrix4();
const _ikQuatParent = new THREE.Quaternion();
const _ikQuatWorld = new THREE.Quaternion();
const _ikGripPos = new THREE.Vector3();
const _ikForePos = new THREE.Vector3();
const _ikGunQuat = new THREE.Quaternion();
const _ikGunRight = new THREE.Vector3();
const _ikGunUp = new THREE.Vector3();
const _ikGunFwd = new THREE.Vector3();
const _ikRootUp = new THREE.Vector3();
const _ikRootRight = new THREE.Vector3();
const _ikRootBack = new THREE.Vector3();

function solveTwoBoneArmIK(
  armBone: THREE.Bone,
  foreBone: THREE.Bone,
  handBone: THREE.Bone,
  targetWorld: THREE.Vector3,
  poleWorld: THREE.Vector3,
  handWorldQuat: THREE.Quaternion,
): void {
  if (!armBone.parent) return;

  armBone.getWorldPosition(_ikS);
  foreBone.getWorldPosition(_ikE);
  handBone.getWorldPosition(_ikH);

  const l1 = Math.max(0.05, _ikS.distanceTo(_ikE));
  const l2 = Math.max(0.05, _ikE.distanceTo(_ikH));

  _ikToTarget.subVectors(targetWorld, _ikS);
  const rawDist = _ikToTarget.length();
  if (rawDist < 1e-4) return;
  _ikToTarget.divideScalar(rawDist);

  const minReach = Math.abs(l1 - l2) + 0.015;
  const maxReach = (l1 + l2) * 0.985;
  const d = Math.max(minReach, Math.min(maxReach, rawDist));

  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

  _ikBendDir.subVectors(poleWorld, _ikS);
  const proj = _ikBendDir.dot(_ikToTarget);
  _ikBendDir.addScaledVector(_ikToTarget, -proj);
  if (_ikBendDir.lengthSq() < 1e-6) {
    _ikBendDir.set(0, -1, 0);
  } else {
    _ikBendDir.normalize();
  }

  _ikElbow
    .copy(_ikS)
    .addScaledVector(_ikToTarget, l1 * cosA)
    .addScaledVector(_ikBendDir, l1 * sinA);

  // Orient Upper Arm (+Y toward elbow)
  _ikDir1.subVectors(_ikElbow, _ikS).normalize();
  _ikY.copy(_ikDir1);
  _ikX.crossVectors(_ikY, _ikBendDir);
  if (_ikX.lengthSq() < 1e-6) _ikX.set(1, 0, 0);
  else _ikX.normalize();
  _ikZ.crossVectors(_ikX, _ikY).normalize();
  _ikMat.makeBasis(_ikX, _ikY, _ikZ);
  _ikQuatWorld.setFromRotationMatrix(_ikMat);
  armBone.parent.getWorldQuaternion(_ikQuatParent);
  armBone.quaternion.copy(_ikQuatParent.invert()).multiply(_ikQuatWorld);
  armBone.updateMatrixWorld(true);

  // Orient Forearm (+Y toward hand target)
  foreBone.getWorldPosition(_ikE);
  _ikDir2.subVectors(targetWorld, _ikE);
  if (_ikDir2.lengthSq() > 1e-6) {
    _ikDir2.normalize();
    _ikY.copy(_ikDir2);
    _ikX.crossVectors(_ikDir1, _ikDir2);
    if (_ikX.lengthSq() < 1e-6) {
      _ikX.crossVectors(_ikY, _ikBendDir);
    }
    if (_ikX.lengthSq() < 1e-6) _ikX.set(1, 0, 0);
    else _ikX.normalize();
    _ikZ.crossVectors(_ikX, _ikY).normalize();
    _ikMat.makeBasis(_ikX, _ikY, _ikZ);
    _ikQuatWorld.setFromRotationMatrix(_ikMat);
    armBone.getWorldQuaternion(_ikQuatParent);
    foreBone.quaternion.copy(_ikQuatParent.invert()).multiply(_ikQuatWorld);
    foreBone.updateMatrixWorld(true);
  }

  // Orient Hand to grip weapon cleanly
  foreBone.getWorldQuaternion(_ikQuatParent);
  handBone.quaternion.copy(_ikQuatParent.invert()).multiply(handWorldQuat);
  handBone.updateMatrixWorld(true);
}

/**
 * Applies two-handed rifle posture, pitch aiming, shooting recoil kick, and finger grip
 * directly onto a Soldier GLB rig after mixer locomotion update.
 */
export function updateSoldierTwoHandedPose(
  rig: CharacterInstance,
  aimPitch: number,
  fireRecoil: number,
  speed: number,
  elapsedSec: number,
): void {
  const { root, bones, gunAnchor, gripAnchor, foregripAnchor } = rig;
  const breath = Math.sin(elapsedSec * 2.2) * 0.008;
  const runBob = speed > 1.2 ? Math.sin(elapsedSec * 10.5) * 0.016 : 0;

  // Absolute upper-torso tactical stance & recoil lean (never += so unkeyed bones don't accumulate)
  if (bones?.spine2) {
    bones.spine2.rotation.set(
      -fireRecoil * 0.16 + Math.min(0.14, speed * 0.01),
      0.16,
      0,
    );
  }

  // Position rifle in front of right chest/shoulder within natural 2-bone arm reach (~0.41m max)
  const clampedPitch = Math.max(-0.85, Math.min(0.85, aimPitch));
  gunAnchor.position.set(0.085, 1.29 + breath + runBob, -0.15 + fireRecoil * 0.075);
  gunAnchor.rotation.set(clampedPitch + fireRecoil * 0.22, 0.28, 0);

  root.updateMatrixWorld(true);

  if (!bones?.rightArm || !bones.rightForeArm || !bones.rightHand || !bones.leftArm || !bones.leftForeArm || !bones.leftHand) {
    return;
  }

  // Derive root orientation vectors for natural downward-outward elbow poles
  _ikRootUp.set(0, 1, 0).applyQuaternion(root.quaternion).normalize();
  _ikRootRight.set(1, 0, 0).applyQuaternion(root.quaternion).normalize();
  _ikRootBack.set(0, 0, 1).applyQuaternion(root.quaternion).normalize();

  gripAnchor.getWorldPosition(_ikGripPos);
  foregripAnchor.getWorldPosition(_ikForePos);
  gunAnchor.getWorldQuaternion(_ikGunQuat);

  _ikGunRight.set(1, 0, 0).applyQuaternion(_ikGunQuat).normalize();
  _ikGunUp.set(0, 1, 0).applyQuaternion(_ikGunQuat).normalize();
  _ikGunFwd.set(0, 0, -1).applyQuaternion(_ikGunQuat).normalize();

  // Right Hand: fingers (+Y) wrap forward/down around grip, palm (+Z) faces inward (-gunRight)
  _ikY.copy(_ikGunFwd).multiplyScalar(0.65).addScaledVector(_ikGunUp, -0.55).normalize();
  _ikZ.copy(_ikGunRight).multiplyScalar(-1);
  _ikX.crossVectors(_ikY, _ikZ).normalize();
  _ikZ.crossVectors(_ikX, _ikY).normalize();
  _ikMat.makeBasis(_ikX, _ikY, _ikZ);
  _ikQuatWorld.setFromRotationMatrix(_ikMat);

  bones.rightArm.getWorldPosition(_ikS);
  _ikPole
    .copy(_ikS)
    .addScaledVector(_ikRootUp, -0.82)
    .addScaledVector(_ikRootRight, 0.48)
    .addScaledVector(_ikRootBack, 0.34);
  solveTwoBoneArmIK(
    bones.rightArm,
    bones.rightForeArm,
    bones.rightHand,
    _ikGripPos,
    _ikPole,
    _ikQuatWorld,
  );

  // Left Hand: fingers (+Y) wrap up around foregrip, palm (-Z) cradles upward (+gunUp)
  _ikY.copy(_ikGunRight).multiplyScalar(0.7).addScaledVector(_ikGunUp, 0.7).normalize();
  _ikZ.copy(_ikGunUp).multiplyScalar(-0.85).addScaledVector(_ikGunRight, 0.45).normalize();
  _ikX.crossVectors(_ikY, _ikZ).normalize();
  _ikZ.crossVectors(_ikX, _ikY).normalize();
  _ikMat.makeBasis(_ikX, _ikY, _ikZ);
  _ikQuatWorld.setFromRotationMatrix(_ikMat);

  bones.leftArm.getWorldPosition(_ikS);
  _ikPole
    .copy(_ikS)
    .addScaledVector(_ikRootUp, -0.85)
    .addScaledVector(_ikRootRight, -0.42)
    .addScaledVector(_ikRootBack, 0.3);
  solveTwoBoneArmIK(
    bones.leftArm,
    bones.leftForeArm,
    bones.leftHand,
    _ikForePos,
    _ikPole,
    _ikQuatWorld,
  );

  // Curl fingers around pistol grip (+X) and foregrip (-X)
  for (let i = 0; i < bones.rightCurlBones.length; i++) {
    bones.rightCurlBones[i].rotation.set(0.95, 0, 0);
  }
  for (let i = 0; i < bones.leftCurlBones.length; i++) {
    bones.leftCurlBones[i].rotation.set(-0.9, 0, 0);
  }
  if (bones.rightThumb) bones.rightThumb.rotation.set(0.45, 0, 0.55);
  if (bones.leftThumb) bones.leftThumb.rotation.set(-0.4, 0, 0.5);
}

/**
 * Builds a multi-part 3rd-person weapon mesh with exact pistol-grip, foregrip, and muzzle anchors.
 */
export function buildThirdPersonWeaponMesh(
  weaponId: WeaponId,
  tintHex: number,
): {
  root: THREE.Group;
  gripOffset: THREE.Vector3;
  foregripOffset: THREE.Vector3;
  muzzleOffset: THREE.Vector3;
} {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0c0e12,
    roughness: 0.86,
    metalness: 0.14,
    envMapIntensity: 0.26,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    roughness: 0.72,
    metalness: 0.34,
    envMapIntensity: 0.36,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x111318,
    roughness: 0.82,
    metalness: 0.1,
  });
  const accentColor =
    weaponId === 'rail-rifle'
      ? 0x06b6d4
      : weaponId === 'scatter-gun'
        ? 0xf97316
        : weaponId === 'frag-launcher'
          ? 0xef4444
          : tintHex;
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.5,
  });

  // Pistol grip sits at (0, -0.04, 0.04) so RightHand grips firmly behind receiver
  const pistolGrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.055), gripMat);
  pistolGrip.position.set(0, -0.05, 0.04);
  pistolGrip.rotation.x = -0.25;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.11, 0.2), gripMat);
  stock.position.set(0, -0.01, 0.16);
  root.add(pistolGrip, stock);

  if (weaponId === 'rail-rifle') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.1, 0.54), bodyMat);
    body.position.set(0, 0.02, -0.14);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, 0.44), barrelMat);
    railTop.position.set(0, 0.055, -0.44);
    const railCore = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.03, 0.42), glowMat);
    railCore.position.set(0, 0.02, -0.43);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.2, 8), gripMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.095, -0.1);
    root.add(body, railTop, railCore, scope);
    return {
      root,
      gripOffset: new THREE.Vector3(0, -0.05, 0.04),
      foregripOffset: new THREE.Vector3(-0.015, -0.01, -0.18),
      muzzleOffset: new THREE.Vector3(0, 0.02, -0.68),
    };
  }

  if (weaponId === 'scatter-gun') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.11, 0.4), bodyMat);
    body.position.set(0, 0.01, -0.1);
    const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 8), barrelMat);
    barrelL.rotation.x = Math.PI / 2;
    barrelL.position.set(-0.02, 0.035, -0.38);
    const barrelR = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 8), barrelMat);
    barrelR.rotation.x = Math.PI / 2;
    barrelR.position.set(0.02, 0.035, -0.38);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.18), gripMat);
    pump.position.set(0, -0.015, -0.22);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.02, 0.16), barrelMat);
    vent.position.set(0, 0.04, -0.1);
    root.add(body, barrelL, barrelR, pump, vent);
    return {
      root,
      gripOffset: new THREE.Vector3(0, -0.05, 0.04),
      foregripOffset: new THREE.Vector3(-0.015, -0.02, -0.19),
      muzzleOffset: new THREE.Vector3(0, 0.035, -0.58),
    };
  }

  if (weaponId === 'frag-launcher') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.115, 0.38), bodyMat);
    frame.position.set(0, 0.01, -0.09);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.15, 10), gripMat);
    drum.rotation.x = Math.PI / 2;
    drum.position.set(0, -0.01, -0.12);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.32, 10), barrelMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.03, -0.34);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.009, 6, 12), barrelMat);
    ring.position.set(0, 0.03, -0.49);
    root.add(frame, drum, tube, ring);
    return {
      root,
      gripOffset: new THREE.Vector3(0, -0.05, 0.04),
      foregripOffset: new THREE.Vector3(-0.018, -0.03, -0.18),
      muzzleOffset: new THREE.Vector3(0, 0.03, -0.52),
    };
  }

  // Default: Pulse Carbine
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.11, 0.44), bodyMat);
  receiver.position.set(0, 0.02, -0.12);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), barrelMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.035, -0.42);
  const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.068, 0.22), gripMat);
  shroud.position.set(0, 0.015, -0.22);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.15, 0.065), gripMat);
  mag.position.set(0, -0.09, -0.08);
  mag.rotation.x = 0.2;
  const optic = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.04, 0.12), gripMat);
  optic.position.set(0, 0.088, -0.08);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.018, 0.22), barrelMat);
  strip.position.set(0, 0.032, -0.12);
  root.add(receiver, barrel, shroud, mag, optic, strip);

  return {
    root,
    gripOffset: new THREE.Vector3(0, -0.05, 0.04),
    foregripOffset: new THREE.Vector3(-0.015, -0.015, -0.18),
    muzzleOffset: new THREE.Vector3(0, 0.035, -0.6),
  };
}

class AssetRegistry {
  private loader = new GLTFLoader();
  private cache = new Map<GlbAssetKey, LoadedGlbAsset>();
  private inflight = new Map<GlbAssetKey, Promise<LoadedGlbAsset | null>>();

  public preloadAll(): Promise<void> {
    return Promise.all(
      (Object.keys(ASSET_URLS) as GlbAssetKey[]).map((key) => this.load(key)),
    ).then(() => undefined);
  }

  public load(key: GlbAssetKey): Promise<LoadedGlbAsset | null> {
    const cached = this.cache.get(key);
    if (cached) return Promise.resolve(cached);

    const existing = this.inflight.get(key);
    if (existing) return existing;

    const promise = new Promise<LoadedGlbAsset | null>((resolve) => {
      this.loader.load(
        ASSET_URLS[key],
        (gltf: GLTF) => {
          gltf.scene.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (mesh.isMesh) {
              mesh.castShadow = true;
              mesh.receiveShadow = true;
            }
          });
          const asset: LoadedGlbAsset = {
            scene: gltf.scene,
            animations: gltf.animations ?? [],
          };
          this.cache.set(key, asset);
          resolve(asset);
        },
        undefined,
        () => {
          resolve(null);
        },
      );
    });

    this.inflight.set(key, promise);
    return promise;
  }

  public getCached(key: GlbAssetKey): LoadedGlbAsset | null {
    return this.cache.get(key) ?? null;
  }

  public instantiateDynamicProp(kind: 'crate' | 'barrel', size: number): THREE.Group | null {
    const key: GlbAssetKey = kind === 'barrel' ? 'barrel' : 'container';
    const asset = this.cache.get(key);
    if (!asset) return null;

    const wrapper = new THREE.Group();
    const clone = asset.scene.clone(true);
    const box = new THREE.Box3().setFromObject(clone);
    const dims = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(dims);
    box.getCenter(center);

    const targetHeight = kind === 'barrel' ? size * 1.15 : size;
    const scale = targetHeight / Math.max(0.05, dims.y);
    clone.scale.setScalar(scale);
    clone.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (kind === 'crate') {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (mat && mat.clone) {
            const muted = mat.clone();
            muted.color.setHex(0x5c4f41);
            muted.roughness = Math.max(muted.roughness ?? 0.5, 0.88);
            muted.metalness = Math.min(muted.metalness ?? 0.2, 0.16);
            muted.envMapIntensity = 0.28;
            mesh.material = muted;
          }
        }
      }
    });
    wrapper.add(clone);
    return wrapper;
  }

  public instantiateCharacter(
    characterId: CharacterId,
    tintHex: number,
    weaponId: WeaponId = 'pulse-carbine',
  ): CharacterInstance {
    // Always use real human Soldier.glb for all bots and players (no yellow robot models)
    const asset = this.cache.get('soldier');
    const root = new THREE.Group();
    const gunAnchor = new THREE.Group();
    gunAnchor.position.set(0.155, 1.31, -0.23);
    gunAnchor.rotation.set(0, 0.21, 0);
    root.add(gunAnchor);

    const gripAnchor = new THREE.Object3D();
    const foregripAnchor = new THREE.Object3D();
    gunAnchor.add(gripAnchor, foregripAnchor);

    const flashGeo = new THREE.OctahedronGeometry(0.11, 0);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const tpMuzzleFlash = new THREE.Mesh(flashGeo, flashMat);
    tpMuzzleFlash.visible = false;
    gunAnchor.add(tpMuzzleFlash);

    const weaponBuilt = buildThirdPersonWeaponMesh(weaponId, tintHex);
    gunAnchor.add(weaponBuilt.root);
    gripAnchor.position.copy(weaponBuilt.gripOffset);
    foregripAnchor.position.copy(weaponBuilt.foregripOffset);
    tpMuzzleFlash.position.copy(weaponBuilt.muzzleOffset);

    if (asset) {
      const cloned = SkeletonUtils.clone(asset.scene) as THREE.Group;
      cloned.scale.setScalar(1.0);
      cloned.rotation.y = 0;

      const isSpecOps = characterId === 'apex-mech';
      const detailTex = getWeaponDetailTextures();
      const oliveBase = new THREE.Color(isSpecOps ? 0x363d46 : 0x3e4637);
      const teamTint = new THREE.Color(tintHex);
      cloned.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (mat && mat.clone) {
            const clonedMat = mat.clone();
            if (mesh.name.toLowerCase().includes('visor')) {
              clonedMat.color.setHex(tintHex);
              clonedMat.emissive.setHex(tintHex);
              clonedMat.emissiveIntensity = 0.25;
            } else {
              clonedMat.bumpMap = detailTex.fabricBump;
              clonedMat.bumpScale = 0.01;
              clonedMat.roughness = Math.max(clonedMat.roughness ?? 0.5, 0.86);
              clonedMat.metalness = Math.min(clonedMat.metalness ?? 0.2, 0.1);
              clonedMat.color.copy(oliveBase).lerp(teamTint, 0.14);
            }
            mesh.material = clonedMat;
          }
        }
      });

      root.add(cloned);

      const badgeMat = new THREE.MeshStandardMaterial({
        color: tintHex,
        emissive: tintHex,
        emissiveIntensity: 0.3,
        roughness: 0.45,
        metalness: 0.35,
      });
      const chestBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.016, 0.018), badgeMat);
      chestBeacon.position.set(0, 1.36, -0.15);
      root.add(chestBeacon);

      const boneMap = new Map<string, THREE.Bone>();
      cloned.traverse((obj) => {
        if ((obj as THREE.Bone).isBone || obj.type === 'Bone') {
          const normalized = obj.name.replace(/^mixamorig[:_]?/i, '');
          boneMap.set(obj.name, obj as THREE.Bone);
          boneMap.set(normalized, obj as THREE.Bone);
        }
      });
      const findBone = (shortName: string): THREE.Bone | undefined => {
        const clean = shortName.replace(/^mixamorig[:_]?/i, '');
        return boneMap.get(clean) ?? boneMap.get(`mixamorig${clean}`) ?? boneMap.get(`mixamorig:${clean}`);
      };
      const rightCurlNames = [
        'RightHandIndex1',
        'RightHandIndex2',
        'RightHandMiddle1',
        'RightHandMiddle2',
        'RightHandRing1',
        'RightHandRing2',
        'RightHandPinky1',
        'RightHandPinky2',
      ];
      const leftCurlNames = [
        'LeftHandIndex1',
        'LeftHandIndex2',
        'LeftHandMiddle1',
        'LeftHandMiddle2',
        'LeftHandRing1',
        'LeftHandRing2',
        'LeftHandPinky1',
        'LeftHandPinky2',
      ];
      const bones: SoldierBoneRig = {
        spine2: findBone('Spine2'),
        rightArm: findBone('RightArm'),
        rightForeArm: findBone('RightForeArm'),
        rightHand: findBone('RightHand'),
        leftArm: findBone('LeftArm'),
        leftForeArm: findBone('LeftForeArm'),
        leftHand: findBone('LeftHand'),
        rightCurlBones: rightCurlNames
          .map((n) => findBone(n))
          .filter((b): b is THREE.Bone => Boolean(b)),
        leftCurlBones: leftCurlNames
          .map((n) => findBone(n))
          .filter((b): b is THREE.Bone => Boolean(b)),
        rightThumb: findBone('RightHandThumb1'),
        leftThumb: findBone('LeftHandThumb1'),
      };

      const mixer = new THREE.AnimationMixer(cloned);
      const findClip = (names: string[]) => {
        for (const n of names) {
          const c = THREE.AnimationClip.findByName(asset.animations, n);
          if (c) return c;
        }
        return asset.animations[0];
      };

      const idleClip = findClip(['Idle']);
      const walkClip = findClip(['Walking', 'Walk']);
      const runClip = findClip(['Running', 'Run']);

      const idle = idleClip ? mixer.clipAction(idleClip) : undefined;
      const walk = walkClip ? mixer.clipAction(walkClip) : undefined;
      const run = runClip ? mixer.clipAction(runClip) : undefined;

      idle?.play();
      if (walk) {
        walk.play();
        walk.setEffectiveWeight(0);
      }
      if (run) {
        run.play();
        run.setEffectiveWeight(0);
      }

      const instance: CharacterInstance = {
        root,
        mixer,
        actions: { idle, walk, run },
        isGlb: true,
        bones,
        gunAnchor,
        gripAnchor,
        foregripAnchor,
        tpMuzzleFlash,
        tpWeaponRoot: weaponBuilt.root,
        equippedWeaponId: weaponId,
        tintHex,
      };
      updateSoldierTwoHandedPose(instance, 0, 0, 0, 0);
      return instance;
    }

    const fallback = createProceduralOperative(tintHex);
    root.add(fallback);
    return {
      root,
      mixer: null,
      actions: {},
      isGlb: false,
      bones: null,
      gunAnchor,
      gripAnchor,
      foregripAnchor,
      tpMuzzleFlash,
      tpWeaponRoot: weaponBuilt.root,
      equippedWeaponId: weaponId,
      tintHex,
    };
  }
}

export const assetRegistry = new AssetRegistry();

export function createProceduralOperative(accentHex: number): THREE.Group {
  const group = new THREE.Group();
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.45,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.8,
    metalness: 0.15,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 1.1,
    roughness: 0.15,
    metalness: 0.8,
  });

  const legGeo = new THREE.BoxGeometry(0.18, 0.72, 0.22);
  const leftLeg = new THREE.Mesh(legGeo, darkMat);
  leftLeg.position.set(-0.14, 0.36, 0);
  leftLeg.castShadow = true;
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, darkMat);
  rightLeg.position.set(0.14, 0.36, 0);
  rightLeg.castShadow = true;
  group.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.32), armorMat);
  torso.position.set(0, 1.05, 0);
  torso.castShadow = true;
  group.add(torso);

  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.34), armorMat);
  helmet.position.set(0, 1.56, 0);
  helmet.castShadow = true;
  group.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.06), visorMat);
  visor.position.set(0, 1.58, -0.16);
  group.add(visor);

  return group;
}

function buildLimbSegment(
  start: THREE.Vector3,
  end: THREE.Vector3,
  radiusTop: number,
  radiusBot: number,
  mat: THREE.Material,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = Math.max(0.02, dir.length());
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBot, len, 8), mat);
  mesh.position.copy(start).lerp(end, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

interface WeaponDetailTextures {
  metalBump: THREE.CanvasTexture;
  metalRough: THREE.CanvasTexture;
  fabricMap: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
}

let cachedWeaponDetailTextures: WeaponDetailTextures | null = null;

function getWeaponDetailTextures(): WeaponDetailTextures {
  if (cachedWeaponDetailTextures) return cachedWeaponDetailTextures;

  const size = 256;
  let s = 4242;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // Brushed gunmetal bump & roughness maps
  const mBumpCanvas = document.createElement('canvas');
  const mRoughCanvas = document.createElement('canvas');
  mBumpCanvas.width = mRoughCanvas.width = size;
  mBumpCanvas.height = mRoughCanvas.height = size;
  const mbCtx = mBumpCanvas.getContext('2d')!;
  const mrCtx = mRoughCanvas.getContext('2d')!;
  mbCtx.fillStyle = '#808080';
  mbCtx.fillRect(0, 0, size, size);
  mrCtx.fillStyle = '#909090';
  mrCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const v = 90 + Math.floor(rand() * 80);
    mbCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    mbCtx.fillRect(rand() * size, rand() * size, 12 + rand() * 36, 1.5);
    const rv = 95 + Math.floor(rand() * 75);
    mrCtx.fillStyle = `rgba(${rv},${rv},${rv},0.35)`;
    mrCtx.fillRect(rand() * size, rand() * size, 12 + rand() * 36, 1.5);
  }

  // Tactical ripstop fabric weave
  const fMapCanvas = document.createElement('canvas');
  const fBumpCanvas = document.createElement('canvas');
  fMapCanvas.width = fBumpCanvas.width = size;
  fMapCanvas.height = fBumpCanvas.height = size;
  const fmCtx = fMapCanvas.getContext('2d')!;
  const fbCtx = fBumpCanvas.getContext('2d')!;
  fmCtx.fillStyle = '#363f35';
  fmCtx.fillRect(0, 0, size, size);
  fbCtx.fillStyle = '#787878';
  fbCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < size; i += 8) {
    fmCtx.fillStyle = 'rgba(20,26,20,0.22)';
    fmCtx.fillRect(i, 0, 2, size);
    fmCtx.fillRect(0, i, size, 2);
    fbCtx.fillStyle = '#b4b4b4';
    fbCtx.fillRect(i, 0, 2, size);
    fbCtx.fillRect(0, i, size, 2);
  }
  for (let i = 0; i < 2400; i++) {
    const shade = 44 + Math.floor(rand() * 24);
    fmCtx.fillStyle = `rgba(${shade},${shade + 6},${shade - 2},0.35)`;
    fmCtx.fillRect(rand() * size, rand() * size, 3, 3);
  }

  const finalize = (c: HTMLCanvasElement, cs: THREE.ColorSpace, rep: number): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = cs;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep, rep);
    t.needsUpdate = true;
    return t;
  };

  cachedWeaponDetailTextures = {
    metalBump: finalize(mBumpCanvas, THREE.NoColorSpace, 2),
    metalRough: finalize(mRoughCanvas, THREE.NoColorSpace, 2),
    fabricMap: finalize(fMapCanvas, THREE.SRGBColorSpace, 3),
    fabricBump: finalize(fBumpCanvas, THREE.NoColorSpace, 3),
  };
  return cachedWeaponDetailTextures;
}

function createFirstPersonHandsRig(
  rightGripPos: THREE.Vector3,
  leftGripPos: THREE.Vector3,
): { leftArmGroup: THREE.Group; rightArmGroup: THREE.Group } {
  const tex = getWeaponDetailTextures();
  const sleeveMat = new THREE.MeshStandardMaterial({
    map: tex.fabricMap,
    bumpMap: tex.fabricBump,
    bumpScale: 0.012,
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.04,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0x1e242d,
    bumpMap: tex.fabricBump,
    bumpScale: 0.008,
    roughness: 0.72,
    metalness: 0.22,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    bumpMap: tex.fabricBump,
    bumpScale: 0.01,
    roughness: 0.82,
    metalness: 0.08,
  });
  const knuckleMat = new THREE.MeshStandardMaterial({
    color: 0x3b4554,
    bumpMap: tex.metalBump,
    bumpScale: 0.006,
    roughness: 0.42,
    metalness: 0.58,
  });

  // Right Forearm & Gloved Trigger Hand (prominently framed gripping pistol grip)
  const rightArmGroup = new THREE.Group();
  const rShoulder = new THREE.Vector3(0.21, -0.22, 0.34);
  const rWrist = new THREE.Vector3(
    rightGripPos.x + 0.044,
    rightGripPos.y - 0.012,
    rightGripPos.z + 0.088,
  );
  const rForearm = buildLimbSegment(rShoulder, rWrist, 0.046, 0.036, sleeveMat);
  const rCuff = buildLimbSegment(
    new THREE.Vector3().lerpVectors(rShoulder, rWrist, 0.7),
    rWrist,
    0.041,
    0.039,
    cuffMat,
  );
  const rPalm = new THREE.Mesh(new RoundedBoxGeometry(0.056, 0.068, 0.072, 2, 0.012), gloveMat);
  rPalm.position.set(rightGripPos.x + 0.018, rightGripPos.y + 0.008, rightGripPos.z + 0.012);
  const rKnuckle = new THREE.Mesh(new RoundedBoxGeometry(0.062, 0.024, 0.055, 2, 0.007), knuckleMat);
  rKnuckle.position.set(rightGripPos.x + 0.022, rightGripPos.y + 0.022, rightGripPos.z - 0.01);
  const rFingers = new THREE.Mesh(new RoundedBoxGeometry(0.052, 0.054, 0.034, 2, 0.008), gloveMat);
  rFingers.position.set(rightGripPos.x - 0.006, rightGripPos.y - 0.004, rightGripPos.z - 0.026);
  const rThumb = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.024, 0.048, 2, 0.007), gloveMat);
  rThumb.position.set(rightGripPos.x - 0.024, rightGripPos.y + 0.032, rightGripPos.z + 0.005);
  rightArmGroup.add(rForearm, rCuff, rPalm, rKnuckle, rFingers, rThumb);

  // Left Forearm & Gloved Support Hand + Tactical Wristwatch
  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.copy(leftGripPos);
  const lShoulder = new THREE.Vector3(-0.33, -0.2, 0.41);
  const lWrist = new THREE.Vector3(-0.048, -0.024, 0.068);
  const lForearm = buildLimbSegment(lShoulder, lWrist, 0.046, 0.036, sleeveMat);
  const lCuff = buildLimbSegment(
    new THREE.Vector3().lerpVectors(lShoulder, lWrist, 0.72),
    lWrist,
    0.041,
    0.039,
    cuffMat,
  );
  const watchPos = new THREE.Vector3().lerpVectors(lShoulder, lWrist, 0.84);
  const watchGroup = new THREE.Group();
  watchGroup.position.copy(watchPos);
  watchGroup.quaternion.copy(lForearm.quaternion);
  const watchStrap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.041, 0.04, 0.024, 14),
    gloveMat,
  );
  const watchBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.017, 0.012, 14),
    knuckleMat,
  );
  watchBezel.rotation.z = -Math.PI / 2;
  watchBezel.position.set(0.036, 0, 0);
  const watchDial = new THREE.Mesh(
    new THREE.CircleGeometry(0.013, 14),
    new THREE.MeshStandardMaterial({
      color: 0x0b121c,
      emissive: 0x10b981,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    }),
  );
  watchDial.rotation.y = Math.PI / 2;
  watchDial.position.set(0.043, 0, 0);
  watchGroup.add(watchStrap, watchBezel, watchDial);

  const lPalm = new THREE.Mesh(new RoundedBoxGeometry(0.066, 0.046, 0.078, 2, 0.012), gloveMat);
  lPalm.position.set(-0.018, -0.01, 0.004);
  const lFingers = new THREE.Mesh(new RoundedBoxGeometry(0.028, 0.052, 0.068, 2, 0.009), gloveMat);
  lFingers.position.set(0.026, 0.006, -0.004);
  const lKnuckle = new THREE.Mesh(new RoundedBoxGeometry(0.032, 0.022, 0.066, 2, 0.007), knuckleMat);
  lKnuckle.position.set(-0.038, 0.0, -0.002);
  const lThumb = new THREE.Mesh(new RoundedBoxGeometry(0.048, 0.022, 0.028, 2, 0.007), gloveMat);
  lThumb.position.set(-0.024, 0.03, -0.014);
  leftArmGroup.add(lForearm, lCuff, watchGroup, lPalm, lFingers, lKnuckle, lThumb);

  return { leftArmGroup, rightArmGroup };
}

function addPicatinnyTeeth(
  root: THREE.Group,
  startZ: number,
  endZ: number,
  y: number,
  count: number,
  mat: THREE.Material,
): void {
  const geo = new THREE.BoxGeometry(0.052, 0.008, 0.014);
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const tooth = new THREE.Mesh(geo, mat);
    tooth.position.set(0, y, startZ + (endZ - startZ) * t);
    root.add(tooth);
  }
}

/**
 * Builds composite multi-part beveled PBR first-person weapon viewmodels WITH two-handed tactical arms
 * and animatable mechanical sub-parts (bolt, pump, cylinder drum, magazine).
 */
export function buildFirstPersonWeaponModel(weaponId: WeaponId): FirstPersonWeaponRig {
  const root = new THREE.Group();
  const tex = getWeaponDetailTextures();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0c0e12,
    bumpMap: tex.metalBump,
    bumpScale: 0.006,
    roughness: 0.88,
    metalness: 0.14,
    envMapIntensity: 0.24,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x0b0d11,
    bumpMap: tex.fabricBump,
    bumpScale: 0.009,
    roughness: 0.92,
    metalness: 0.04,
    envMapIntensity: 0.18,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    bumpMap: tex.metalBump,
    bumpScale: 0.005,
    roughness: 0.72,
    metalness: 0.34,
    envMapIntensity: 0.36,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc29b45,
    roughness: 0.3,
    metalness: 0.85,
  });

  const accentColor =
    weaponId === 'rail-rifle'
      ? 0x06b6d4
      : weaponId === 'scatter-gun'
        ? 0xf97316
        : weaponId === 'frag-launcher'
          ? 0xef4444
          : 0xf59e0b;

  const glowMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    metalness: 0.35,
  });
  const redDotMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.4,
    roughness: 0.12,
  });

  // Ergonomic textured pistol grip + trigger guard
  const pistolGrip = new THREE.Mesh(new RoundedBoxGeometry(0.048, 0.135, 0.062, 2, 0.01), gripMat);
  pistolGrip.position.set(0, -0.085, 0.015);
  pistolGrip.rotation.x = -0.26;
  const triggerGuard = new THREE.Mesh(new RoundedBoxGeometry(0.022, 0.036, 0.055, 1, 0.005), bodyMat);
  triggerGuard.position.set(0, -0.064, -0.032);
  root.add(pistolGrip, triggerGuard);

  let boltPart: THREE.Object3D | null = null;
  let pumpPart: THREE.Object3D | null = null;
  let drumPart: THREE.Object3D | null = null;
  let magPart: THREE.Object3D | null = null;
  let rightGripPos = new THREE.Vector3(0, -0.075, 0.01);
  let leftGripPos = new THREE.Vector3(-0.008, -0.045, -0.34);
  let muzzleLocalPos = new THREE.Vector3(0, 0.02, -0.68);

  if (weaponId === 'pulse-carbine') {
    const receiver = new THREE.Mesh(new RoundedBoxGeometry(0.086, 0.118, 0.52, 2, 0.014), bodyMat);
    receiver.position.set(0, 0, -0.12);
    const upperReceiver = new THREE.Mesh(new RoundedBoxGeometry(0.076, 0.044, 0.48, 2, 0.01), bodyMat);
    upperReceiver.position.set(0, 0.046, -0.13);
    const topRail = new THREE.Mesh(new RoundedBoxGeometry(0.046, 0.012, 0.44, 1, 0.003), barrelMat);
    topRail.position.set(0, 0.069, -0.15);
    addPicatinnyTeeth(root, 0.04, -0.34, 0.077, 11, barrelMat);

    // Ejection port + bolt carrier + charging handle
    const ejectPort = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.026, 0.08), brassMat);
    ejectPort.position.set(0.04, 0.025, -0.11);
    const bolt = new THREE.Mesh(new RoundedBoxGeometry(0.032, 0.024, 0.095, 1, 0.005), barrelMat);
    bolt.position.set(0.042, 0.025, -0.11);
    boltPart = bolt;

    // Free-float barrel + 3-prong flash hider + perforated M-LOK shroud
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.38, 12), barrelMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.47);
    const flashBase = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.021, 0.04, 10), gripMat);
    flashBase.rotation.x = Math.PI / 2;
    flashBase.position.set(0, 0.02, -0.645);
    const prongGeo = new THREE.BoxGeometry(0.008, 0.008, 0.042);
    for (let p = 0; p < 3; p++) {
      const a = (p / 3) * Math.PI * 2;
      const prong = new THREE.Mesh(prongGeo, barrelMat);
      prong.position.set(Math.cos(a) * 0.016, 0.02 + Math.sin(a) * 0.016, -0.68);
      root.add(prong);
    }

    const shroud = new THREE.Mesh(new RoundedBoxGeometry(0.074, 0.082, 0.28, 2, 0.012), gripMat);
    shroud.position.set(0, 0.012, -0.35);
    const ventGeo = new THREE.BoxGeometry(0.078, 0.012, 0.032);
    for (let v = 0; v < 4; v++) {
      const vent = new THREE.Mesh(ventGeo, barrelMat);
      vent.position.set(0, 0.022, -0.26 - v * 0.052);
      root.add(vent);
    }

    const foregrip = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.105, 0.05, 2, 0.008), gripMat);
    foregrip.position.set(0, -0.075, -0.34);
    foregrip.rotation.x = 0.14;

    // Curved ribbed magazine
    const magGroup = new THREE.Group();
    magGroup.position.set(0, -0.11, -0.12);
    const magUpper = new THREE.Mesh(new RoundedBoxGeometry(0.046, 0.11, 0.072, 1, 0.006), gripMat);
    magUpper.rotation.x = 0.15;
    const magLower = new THREE.Mesh(new RoundedBoxGeometry(0.044, 0.1, 0.068, 1, 0.006), gripMat);
    magLower.position.set(0, -0.085, -0.022);
    magLower.rotation.x = 0.34;
    const magPlate = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.018, 0.076, 1, 0.004), barrelMat);
    magPlate.position.set(0, -0.132, -0.042);
    magPlate.rotation.x = 0.34;
    magGroup.add(magUpper, magLower, magPlate);
    magPart = magGroup;

    // Hooded Holographic Reflex Optic (side guards, arch bridge, tinted lens, crisp reticle)
    const opticMount = new THREE.Mesh(new RoundedBoxGeometry(0.054, 0.018, 0.085, 1, 0.004), gripMat);
    opticMount.position.set(0, 0.082, -0.085);
    const hoodSideGeo = new RoundedBoxGeometry(0.009, 0.046, 0.072, 1, 0.003);
    const hoodL = new THREE.Mesh(hoodSideGeo, gripMat);
    hoodL.position.set(-0.025, 0.108, -0.085);
    const hoodR = new THREE.Mesh(hoodSideGeo, gripMat);
    hoodR.position.set(0.025, 0.108, -0.085);
    const hoodTop = new THREE.Mesh(new RoundedBoxGeometry(0.058, 0.01, 0.072, 1, 0.003), gripMat);
    hoodTop.position.set(0, 0.132, -0.085);
    const reflexLens = new THREE.Mesh(
      new THREE.PlaneGeometry(0.04, 0.036),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.28,
        roughness: 0.05,
        metalness: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    reflexLens.position.set(0, 0.11, -0.085);
    const sightDot = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 8), redDotMat);
    sightDot.position.set(0, 0.11, -0.085);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.011, 0.24), barrelMat);
    strip.position.set(0, 0.024, -0.16);
    root.add(
      receiver,
      upperReceiver,
      topRail,
      ejectPort,
      bolt,
      barrel,
      flashBase,
      shroud,
      foregrip,
      magGroup,
      opticMount,
      hoodL,
      hoodR,
      hoodTop,
      reflexLens,
      sightDot,
      strip,
    );
    leftGripPos = new THREE.Vector3(-0.008, -0.055, -0.34);
    muzzleLocalPos = new THREE.Vector3(0, 0.02, -0.71);
  } else if (weaponId === 'rail-rifle') {
    const chassis = new THREE.Mesh(new RoundedBoxGeometry(0.084, 0.115, 0.66, 2, 0.012), bodyMat);
    chassis.position.set(0, 0, -0.18);
    addPicatinnyTeeth(root, 0.02, -0.34, 0.062, 10, barrelMat);
    const upperRail = new THREE.Mesh(new RoundedBoxGeometry(0.032, 0.026, 0.48, 1, 0.004), barrelMat);
    upperRail.position.set(0, 0.058, -0.44);
    boltPart = upperRail;
    const lowerRail = new THREE.Mesh(new RoundedBoxGeometry(0.032, 0.026, 0.48, 1, 0.004), barrelMat);
    lowerRail.position.set(0, -0.025, -0.44);
    const core = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.032, 0.46), glowMat);
    core.position.set(0, 0.016, -0.43);
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.024, 0.25, 16), gripMat);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.098, -0.13);
    const scopeRing = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.024, 14), barrelMat);
    scopeRing.rotation.x = Math.PI / 2;
    scopeRing.position.set(0, 0.098, -0.23);
    const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.02, 10), barrelMat);
    turret.position.set(0, 0.128, -0.13);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.021, 14), glowMat);
    lens.position.set(0, 0.098, -0.004);
    lens.rotation.y = Math.PI;
    const mag = new THREE.Mesh(new RoundedBoxGeometry(0.044, 0.14, 0.09, 1, 0.006), glowMat);
    mag.position.set(0, -0.11, -0.14);
    magPart = mag;
    const stock = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.1, 0.18, 2, 0.01), gripMat);
    stock.position.set(0, -0.01, 0.16);
    root.add(chassis, upperRail, lowerRail, core, scopeTube, scopeRing, turret, lens, mag, stock);
    leftGripPos = new THREE.Vector3(-0.008, -0.04, -0.36);
    muzzleLocalPos = new THREE.Vector3(0, 0.016, -0.7);
  } else if (weaponId === 'scatter-gun') {
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.13, 0.46, 2, 0.014), bodyMat);
    body.position.set(0, -0.01, -0.12);
    const twinBarrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.38, 12), barrelMat);
    twinBarrelL.rotation.x = Math.PI / 2;
    twinBarrelL.position.set(-0.026, 0.025, -0.43);
    const twinBarrelR = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.38, 12), barrelMat);
    twinBarrelR.rotation.x = Math.PI / 2;
    twinBarrelR.position.set(0.026, 0.025, -0.43);
    const pump = new THREE.Mesh(new RoundedBoxGeometry(0.098, 0.068, 0.2, 2, 0.01), gripMat);
    pump.position.set(0, -0.03, -0.37);
    pumpPart = pump;
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.114, 0.018, 0.18), barrelMat);
    vent.position.set(0, 0.03, -0.14);
    const ironSight = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.024, 0.03, 1, 0.004), brassMat);
    ironSight.position.set(0, 0.065, -0.58);
    root.add(body, twinBarrelL, twinBarrelR, pump, vent, ironSight);
    leftGripPos = new THREE.Vector3(-0.008, -0.045, -0.37);
    muzzleLocalPos = new THREE.Vector3(0, 0.025, -0.63);
  } else {
    const frame = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.14, 0.42, 2, 0.014), bodyMat);
    frame.position.set(0, -0.02, -0.1);
    const drumPivot = new THREE.Group();
    drumPivot.position.set(0, -0.04, -0.14);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.18, 14), gripMat);
    drum.rotation.x = Math.PI / 2;
    drumPivot.add(drum);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.185, 8), brassMat);
      flute.rotation.x = Math.PI / 2;
      flute.position.set(Math.cos(a) * 0.058, Math.sin(a) * 0.058, 0);
      drumPivot.add(flute);
    }
    drumPart = drumPivot;
    const muzzleTube = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.34, 16), barrelMat);
    muzzleTube.rotation.x = Math.PI / 2;
    muzzleTube.position.set(0, 0.02, -0.37);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.011, 8, 16), barrelMat);
    ring.position.set(0, 0.02, -0.52);
    const sightPost = new THREE.Mesh(new RoundedBoxGeometry(0.036, 0.04, 0.08, 1, 0.005), barrelMat);
    sightPost.position.set(0, 0.08, -0.08);
    root.add(frame, drumPivot, muzzleTube, ring, sightPost);
    leftGripPos = new THREE.Vector3(-0.012, -0.055, -0.31);
    muzzleLocalPos = new THREE.Vector3(0, 0.02, -0.56);
  }

  const { leftArmGroup, rightArmGroup } = createFirstPersonHandsRig(rightGripPos, leftGripPos);
  root.add(leftArmGroup, rightArmGroup);

  return {
    group: root,
    leftArmGroup,
    rightArmGroup,
    boltPart,
    pumpPart,
    drumPart,
    magPart,
    muzzleLocalPos,
  };
}
