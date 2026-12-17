import * as THREE from 'three';
import { ARENA_MAPS, ArenaMapSpec } from '../shared/maps';
import {
  AppScreenState,
  CameraPerspective,
  CharacterId,
  MapId,
  NetPlayerState,
  WeaponId,
} from '../shared/types';
import { WEAPON_ORDER, WEAPONS } from '../shared/weapons';
import {
  assetRegistry,
  buildFirstPersonWeaponModel,
  buildThirdPersonWeaponMesh,
  CharacterInstance,
  FirstPersonWeaponRig,
  updateSoldierTwoHandedPose,
} from './assets';
import { tacticalAudio } from './audio';
import {
  buildArenaMapScene,
  BuiltArenaScene,
  preloadPbrTextures,
  setupSceneEnvironment,
} from './mapBuilder';
import {
  ArenaPhysicsWorld,
  CharacterMoveInput,
  CharacterMoveState,
  MOVE_CONFIG,
  applyCrateImpulse,
  applyRadialExplosionImpulse,
  createArenaPhysicsWorld,
  createInitialMoveState,
  spawnPhysicsProjectile,
  stepArenaPhysicsWorld,
  stepCharacterMovement,
} from './physicsMovement';
import {
  computeEffectiveSpread,
  computeHitZone,
  evaluateTouchAimAssist,
  TargetBodyCenter,
  updateFireInputBuffer,
} from './shooting';
import {
  computeRelativeDamageAngle,
  DirectionalDamageHudItem,
  DirectionalDamageState,
  FloatingDamageHudItem,
  stepDirectionalDamageIndicators,
  TargetHealthHudItem,
  toDirectionalDamageHudItems,
  upsertDirectionalDamageIndicator,
} from './damageIndicators';

export interface HudTelemetrySnapshot {
  hp: number;
  maxHp: number;
  ammo: number;
  magSize: number;
  reloading: boolean;
  reloadProgress: number;
  weaponId: WeaponId;
  dashReadyRatio: number;
  slideReadyRatio: number;
  speedMs: number;
  sliding: boolean;
  crouching: boolean;
  sprinting: boolean;
  grounded: boolean;
  alive: boolean;
  respawnTimer: number;
  perspective: CameraPerspective;
  hitmarkerKind: 'none' | 'hit' | 'crit' | 'kill';
  damageFlash: number;
  damageAngle: number | null;
  damageIndicators: DirectionalDamageHudItem[];
  floatingDamageNumbers: FloatingDamageHudItem[];
  targetHealthBar: TargetHealthHudItem | null;
  killStreak: number;
  pointerLocked: boolean;
  adsHeld: boolean;
  playerPos: [number, number, number];
  playerYaw: number;
  spreadRatio: number;
  autoFireEnabled: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudTelemetrySnapshot) => void;
  onLocalTransform: (payload: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    yaw: number;
    pitch: number;
    weaponId: WeaponId;
    crouching: boolean;
    sliding: boolean;
    grounded: boolean;
  }) => void;
  onLocalFire: (payload: {
    weaponId: WeaponId;
    origin: [number, number, number];
    dir: [number, number, number];
    hitTargetId?: string;
    hitPoint?: [number, number, number];
    isHeadshot?: boolean;
    pelletsHit?: number;
  }) => void;
  onShotStats?: (didHit: boolean) => void;
  onPointerLockChange?: (locked: boolean) => void;
}

interface RemoteActorVisual {
  id: string;
  name: string;
  characterId: CharacterId;
  isBot: boolean;
  root: THREE.Group;
  hitbox: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  mixer: THREE.AnimationMixer | null;
  actions: { idle?: THREE.AnimationAction; walk?: THREE.AnimationAction; run?: THREE.AnimationAction };
  characterInstance: CharacterInstance;
  targetPos: THREE.Vector3;
  targetYaw: number;
  targetPitch: number;
  alive: boolean;
  hp: number;
  hurtFlashTimer: number;
  koTimer: number;
  speed: number;
  fireRecoil: number;
  tpMuzzleFlashTimer: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

interface TracerSlot {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _vec3D = new THREE.Vector3();
const _tracerStart = new THREE.Vector3();
const _tracerEnd = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _mat4A = new THREE.Matrix4();
const _scaleVec = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ArenaEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private contextLost = false;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private disposeEnv: () => void;
  private envMapId: MapId | null = null;

  private currentMap: ArenaMapSpec = ARENA_MAPS['tilted-boulevard'];
  private builtMap: BuiltArenaScene | null = null;
  private physicsWorld: ArenaPhysicsWorld | null = null;

  private appState: AppScreenState = 'title';
  private perspective: CameraPerspective = 'first-person';
  private sensitivity = 0.0022;
  private localPlayerId = 'local';
  private localCharacterId: CharacterId = 'vanguard-soldier';
  private localAlive = true;
  private localHp = 100;
  private localMaxHp = 100;
  private localRespawnTimer = 0;

  private moveState: CharacterMoveState;
  private keys = new Set<string>();
  private jumpJustPressed = false;
  private slideJustPressed = false;
  private dashJustPressed = false;
  private mouseFiring = false;
  private touchFiring = false;
  private touchMode = false;
  private autoFireEnabled = false;
  private adsHeld = false;
  private draggingLook = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private lastCursorX: number | null = null;
  private lastCursorY: number | null = null;
  private cursorActiveTimer = 0;
  private skipNextLockedMouseMove = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;
  private touchCrouch = false;
  private touchJumpHeld = false;

  // Weapons & combat
  private weaponId: WeaponId = 'pulse-carbine';
  private ammoMap: Record<WeaponId, number> = {
    'pulse-carbine': WEAPONS['pulse-carbine'].magSize,
    'rail-rifle': WEAPONS['rail-rifle'].magSize,
    'scatter-gun': WEAPONS['scatter-gun'].magSize,
    'frag-launcher': WEAPONS['frag-launcher'].magSize,
  };
  private fireCooldown = 0;
  private fireBufferTimer = 0;
  private weaponBloom = 0;
  private reloading = false;
  private reloadTimer = 0;
  private fireTriggerConsumed = false;
  private recoilPitch = 0;
  private recoilKickZ = 0;
  private recoilRoll = 0;
  private boltCycleTimer = 0;
  private pumpCycleTimer = 0;
  private drumAngle = 0;
  private drumTargetAngle = 0;
  private hitmarkerKind: 'none' | 'hit' | 'crit' | 'kill' = 'none';
  private hitmarkerTimer = 0;
  private damageFlash = 0;
  private damageAngle: number | null = null;
  private damageIndicatorId = 1;
  private activeDamageIndicators: DirectionalDamageState[] = [];
  private floatingDamageId = 1;
  private floatingDamagePool: Array<{
    id: number;
    worldPos: THREE.Vector3;
    jitterX: number;
    amount: number;
    kind: 'hit' | 'crit' | 'kill';
    life: number;
    maxLife: number;
  }> = [];
  private lastHitTarget: { id: string; hp: number; maxHp: number; life: number } | null = null;
  private killStreak = 0;
  private sprinting = false;
  private trauma = 0;
  private lastStrideFootstep = 0;

  // Scratch pools for zero-alloc per-frame shooting & aim-assist
  private rayTargetsScratch: THREE.Object3D[] = [];
  private touchAssistTargetsScratch: TargetBodyCenter[] = [];

  // First-person weapon rig & local third-person character rig
  private fpWeaponHolder = new THREE.Group();
  private fpWeaponMesh: THREE.Group | null = null;
  private fpWeaponRig: FirstPersonWeaponRig | null = null;
  private fpLeftArmBasePos = new THREE.Vector3();
  private fpMagBasePos = new THREE.Vector3();
  private fpBoltBasePos = new THREE.Vector3();
  private fpPumpBaseZ = 0;
  private localTpRig: RemoteActorVisual | null = null;
  private muzzleLight = new THREE.PointLight(0xffb74d, 0, 12, 1.8);
  private muzzleFlashMesh: THREE.Mesh;
  private muzzleFlashTimer = 0;

  // Remote actors & bots
  private remoteActors = new Map<string, RemoteActorVisual>();
  private contactShadowTex: THREE.CanvasTexture;
  private contactShadowGeo = new THREE.CircleGeometry(0.68, 16);
  private contactShadowMat: THREE.MeshBasicMaterial;

  // Pooled particle InstancedMesh & tracer pool
  private readonly MAX_PARTICLES = 96;
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private tracers: TracerSlot[] = [];
  private projMeshes = new Map<string, THREE.Mesh>();
  private projGeo = new THREE.SphereGeometry(0.18, 10, 10);
  private projMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xf97316,
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });

  // Loop & throttling
  private timer = new THREE.Timer();
  private frameId = 0;
  private disposed = false;
  private flyoverAngle = 0;
  private netSyncAccum = 0;
  private hudSyncAccum = 0;
  private hitstopTimer = 0;
  private resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const initW = Math.max(1, container.clientWidth || window.innerWidth);
    const initH = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(initW, initH);

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(76, initW / initH, 0.1, 450);
    this.scene.add(this.camera);
    this.fpWeaponHolder.visible = false;
    this.camera.add(this.fpWeaponHolder);
    this.muzzleLight.position.set(0.22, -0.15, -0.9);
    this.camera.add(this.muzzleLight);

    const flashGeo = new THREE.OctahedronGeometry(0.038, 0);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.muzzleFlashMesh = new THREE.Mesh(flashGeo, flashMat);
    const finMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const finGeoH = new THREE.PlaneGeometry(0.11, 0.026);
    const finGeoV = new THREE.PlaneGeometry(0.026, 0.11);
    const finH = new THREE.Mesh(finGeoH, finMat);
    const finV = new THREE.Mesh(finGeoV, finMat);
    this.muzzleFlashMesh.add(finH, finV);
    this.muzzleFlashMesh.position.set(0.22, -0.16, -1.04);
    this.muzzleFlashMesh.visible = false;
    this.fpWeaponHolder.add(this.muzzleFlashMesh);

    this.disposeEnv = setupSceneEnvironment(this.scene, this.renderer, this.currentMap);
    this.envMapId = this.currentMap.id;

    this.contactShadowTex = createContactShadowTexture();
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });

    // Pooled sparks / debris
    const pGeo = new THREE.SphereGeometry(0.032, 6, 5);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xf59e0b),
      });
      _vec3A.set(0, -500, 0);
      _quatA.identity();
      _scaleVec.set(0.001, 0.001, 0.001);
      _mat4A.compose(_vec3A, _quatA, _scaleVec);
      this.particleMesh.setMatrixAt(i, _mat4A);
      this.particleMesh.setColorAt(i, this.particles[i].color);
    }
    this.scene.add(this.particleMesh);

    // Pooled tracers
    const tGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 6);
    tGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const tMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(tGeo, tMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.tracers.push({ mesh, life: 0, maxLife: 0.12 });
    }

    const sp = this.currentMap.spawnPoints[0];
    this.moveState = createInitialMoveState(sp.x, sp.y, sp.z, sp.yaw);

    this.loadMap('tilted-boulevard');
    this.equipWeapon('pulse-carbine');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Preload 1K PBR textures and GLB models together, performing one clean visual refresh
    Promise.all([preloadPbrTextures(this.renderer), assetRegistry.preloadAll()]).then(() => {
      if (this.disposed) return;
      this.loadMap(this.currentMap.id, false, true, true);
      this.rebuildLocalTpRig();
      this.upgradeFallbackRemoteActors();
    });

    this.timer.connect(document);
    this.timer.reset();
    const [cx, cy, cz] = this.currentMap.flyoverCenter;
    const r = this.currentMap.flyoverRadius;
    this.camera.position.set(cx + r, this.currentMap.flyoverHeight, cz);
    this.camera.lookAt(cx, cy, cz);
    this.renderFrame();
    this.tick();
  }

  public setCallbacks(cb: EngineCallbacks): void {
    this.callbacks = cb;
  }

  public setSensitivity(sens: number): void {
    this.sensitivity = Math.max(0.0006, Math.min(0.008, sens));
  }

  public setPerspective(p: CameraPerspective): void {
    this.perspective = p;
    this.fpWeaponHolder.visible = p === 'first-person' && this.appState === 'playing';
    if (this.localTpRig) {
      this.localTpRig.root.visible = p === 'third-person' && this.appState === 'playing';
    }
  }

  public togglePerspective(): CameraPerspective {
    const next: CameraPerspective =
      this.perspective === 'first-person' ? 'third-person' : 'first-person';
    this.setPerspective(next);
    return next;
  }

  public setAppState(state: AppScreenState): void {
    this.appState = state;
    if (state !== 'playing') {
      this.clearHeldInputs();
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      this.fpWeaponHolder.visible = false;
      if (this.localTpRig) this.localTpRig.root.visible = false;
    } else {
      this.fpWeaponHolder.visible = this.perspective === 'first-person';
      if (this.localTpRig) this.localTpRig.root.visible = this.perspective === 'third-person';
      this.hudSyncAccum = 0.2;
      this.updateCameraRig(0.016);
      this.renderFrame();
    }
  }

  public setLocalIdentity(id: string, characterId: CharacterId): void {
    this.localPlayerId = id;
    if (this.localCharacterId !== characterId) {
      this.localCharacterId = characterId;
      this.rebuildLocalTpRig();
    }
  }

  public loadMap(
    mapId: ArenaMapSpec['id'],
    resetSpawn = true,
    forceRebuild = false,
    preservePhysics = false,
  ): void {
    const spec = ARENA_MAPS[mapId] ?? ARENA_MAPS['obsidian-foundry'];
    const sameMapAlreadyBuilt = !forceRebuild && this.builtMap !== null && this.currentMap.id === spec.id;
    this.currentMap = spec;

    if (!sameMapAlreadyBuilt) {
      if (this.builtMap) {
        this.builtMap.dispose();
        this.builtMap = null;
      }
      if (!preservePhysics) {
        this.clearProjectiles();
      }

      if (this.envMapId !== spec.id) {
        this.disposeEnv();
        this.disposeEnv = setupSceneEnvironment(this.scene, this.renderer, spec);
        this.envMapId = spec.id;
      }

      this.builtMap = buildArenaMapScene(this.scene, spec, this.renderer, this.isSoftwareGl);
      if (!preservePhysics || !this.physicsWorld) {
        this.physicsWorld = createArenaPhysicsWorld(spec);
      }
    } else {
      this.clearProjectiles();
    }

    if (resetSpawn) {
      const sp = spec.spawnPoints[0];
      this.moveState = createInitialMoveState(sp.x, sp.y, sp.z, sp.yaw);
      this.localAlive = true;
      this.localHp = 100;
      this.localRespawnTimer = 0;
      this.ammoMap = {
        'pulse-carbine': WEAPONS['pulse-carbine'].magSize,
        'rail-rifle': WEAPONS['rail-rifle'].magSize,
        'scatter-gun': WEAPONS['scatter-gun'].magSize,
        'frag-launcher': WEAPONS['frag-launcher'].magSize,
      };
      this.reloading = false;
      this.activeDamageIndicators = [];
      this.floatingDamagePool = [];
      this.lastHitTarget = null;
      this.damageFlash = 0;
      this.damageAngle = null;
      this.hitmarkerKind = 'none';
      this.hudSyncAccum = 0.2;
    }

    this.updateCameraRig(0.016);
    this.renderFrame();
  }

  public applyLocalSpawn(x: number, y: number, z: number, yaw: number): void {
    this.moveState = createInitialMoveState(x, y, z, yaw);
    this.localAlive = true;
    this.localHp = 100;
    this.localRespawnTimer = 0;
    this.activeDamageIndicators = [];
    this.floatingDamagePool = [];
    this.lastHitTarget = null;
    this.damageFlash = 0;
    this.damageAngle = null;
    this.hitmarkerKind = 'none';
    this.hudSyncAccum = 0.2;
  }

  public syncRemotePlayers(players: NetPlayerState[]): void {
    const seenIds = new Set<string>();

    for (const p of players) {
      if (p.id === this.localPlayerId) {
        const wasAlive = this.localAlive;
        if (p.hp < this.localHp && p.alive) {
          this.damageFlash = 0.75;
          this.trauma = Math.min(1, this.trauma + 0.35);
          tacticalAudio.playHurt();
        }
        this.localHp = p.hp;
        this.localMaxHp = p.maxHp;
        this.localAlive = p.alive;
        this.localRespawnTimer = p.respawnTimer;
        if (!wasAlive && p.alive) {
          this.applyLocalSpawn(p.x, p.y, p.z, p.yaw);
          this.killStreak = 0;
        }
        continue;
      }

      seenIds.add(p.id);
      let actor = this.remoteActors.get(p.id);
      if (!actor || actor.characterId !== p.characterId) {
        if (actor) this.removeRemoteActor(actor);
        actor = this.createRemoteActor(p);
        this.remoteActors.set(p.id, actor);
      }

      actor.targetPos.set(p.x, p.y, p.z);
      actor.name = p.name;
      actor.targetYaw = p.yaw;
      actor.targetPitch = p.pitch ?? 0;
      actor.speed = Math.hypot(p.vx, p.vz);

      if (actor.characterInstance.equippedWeaponId !== p.weaponId) {
        const ci = actor.characterInstance;
        if (ci.tpWeaponRoot) ci.gunAnchor.remove(ci.tpWeaponRoot);
        const swapped = buildThirdPersonWeaponMesh(p.weaponId, ci.tintHex);
        ci.gunAnchor.add(swapped.root);
        ci.tpWeaponRoot = swapped.root;
        ci.equippedWeaponId = p.weaponId;
        ci.gripAnchor.position.copy(swapped.gripOffset);
        ci.foregripAnchor.position.copy(swapped.foregripOffset);
        ci.tpMuzzleFlash.position.copy(swapped.muzzleOffset);
      }

      if (p.hp < actor.hp) {
        actor.hurtFlashTimer = 0.08;
      }
      if (actor.alive && !p.alive) {
        actor.koTimer = 0.45;
      }
      actor.hp = p.hp;
      actor.alive = p.alive;
      if (this.lastHitTarget && this.lastHitTarget.id === p.id) {
        this.lastHitTarget.hp = Math.max(0, p.hp);
        this.lastHitTarget.maxHp = p.maxHp || 100;
      }
    }

    for (const [id, actor] of this.remoteActors.entries()) {
      if (!seenIds.has(id)) {
        this.removeRemoteActor(actor);
        this.remoteActors.delete(id);
      }
    }
  }

  public handleRemoteFire(
    shooterId: string,
    weaponId: WeaponId,
    origin: [number, number, number],
    dir: [number, number, number],
    hitPoint?: [number, number, number],
  ): void {
    const spec = WEAPONS[weaponId] ?? WEAPONS['pulse-carbine'];
    const shooterActor = this.remoteActors.get(shooterId);
    if (shooterActor && shooterActor.alive) {
      shooterActor.fireRecoil = 1.0;
      shooterActor.tpMuzzleFlashTimer = 0.055;
      shooterActor.characterInstance.tpMuzzleFlash.visible = true;
      shooterActor.characterInstance.tpMuzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    }
    const end: [number, number, number] = hitPoint ?? [
      origin[0] + dir[0] * 45,
      origin[1] + dir[1] * 45,
      origin[2] + dir[2] * 45,
    ];
    this.spawnTracer(origin, end, spec.color);
    this.spawnBurstParticles(origin[0], origin[1], origin[2], '#6b7280', 2);
    if (hitPoint) {
      this.spawnBurstParticles(hitPoint[0], hitPoint[1], hitPoint[2], '#ffb74d', 4);
      this.spawnBurstParticles(hitPoint[0], hitPoint[1], hitPoint[2], '#4b525c', 3);
    }
    if (shooterId !== this.localPlayerId && spec.projectileSpeed > 0 && this.physicsWorld) {
      const proj = spawnPhysicsProjectile(
        this.physicsWorld,
        `rproj-${Date.now()}-${Math.random()}`,
        shooterId,
        origin,
        dir,
        spec.projectileSpeed,
        spec.damage,
        spec.explosionRadius,
        spec.impulse,
      );
      const m = new THREE.Mesh(this.projGeo, this.projMat);
      m.position.set(origin[0], origin[1], origin[2]);
      this.scene.add(m);
      this.projMeshes.set(proj.id, m);
    }
  }

  public notifyHitConfirm(
    kind: 'hit' | 'crit' | 'kill',
    targetId?: string,
    damage?: number,
    newHp?: number,
  ): void {
    this.hitmarkerKind = kind;
    this.hitmarkerTimer = kind === 'kill' ? 0.32 : kind === 'crit' ? 0.22 : 0.16;
    if (kind === 'kill') {
      this.killStreak += 1;
      this.hitstopTimer = 0.035;
      this.trauma = Math.min(1, this.trauma + 0.28);
    } else if (kind === 'crit') {
      this.trauma = Math.min(1, this.trauma + 0.12);
    }

    if (targetId && damage && damage > 0) {
      const actor = this.remoteActors.get(targetId);
      const anchor = actor
        ? new THREE.Vector3(
            actor.root.position.x,
            actor.root.position.y + (kind === 'crit' ? 1.78 : 1.38),
            actor.root.position.z,
          )
        : new THREE.Vector3(this.moveState.x, this.moveState.y + 1.5, this.moveState.z);
      const maxLife = kind === 'kill' ? 1.05 : 0.82;
      this.floatingDamagePool.push({
        id: this.floatingDamageId++,
        worldPos: anchor,
        jitterX: (Math.random() - 0.5) * 0.42,
        amount: Math.round(damage),
        kind,
        life: maxLife,
        maxLife,
      });
      if (this.floatingDamagePool.length > 10) {
        this.floatingDamagePool.shift();
      }
      this.lastHitTarget = {
        id: targetId,
        hp: Math.max(0, newHp ?? (actor?.hp ?? 0)),
        maxHp: 100,
        life: 2.2,
      };
      this.hudSyncAccum = 0.2;
    }

    tacticalAudio.playHitmarker(kind);
  }

  public notifyLocalDamaged(attackerId: string, damage = 20): void {
    const actor = this.remoteActors.get(attackerId);
    const relAngle = actor
      ? computeRelativeDamageAngle(
          actor.targetPos.x,
          actor.targetPos.z,
          this.moveState.x,
          this.moveState.z,
          this.moveState.yaw,
        )
      : Math.PI;
    this.damageAngle = relAngle;
    this.damageFlash = Math.min(1, Math.max(this.damageFlash, 0.82));
    const res = upsertDirectionalDamageIndicator(
      this.activeDamageIndicators,
      this.damageIndicatorId,
      relAngle,
      damage,
      1.4,
      5,
    );
    this.activeDamageIndicators = res.nextList;
    this.damageIndicatorId = res.usedId;
    this.hudSyncAccum = 0.2;
  }

  // Mobile / Touch Input API
  public setTouchMode(enabled: boolean): void {
    this.touchMode = enabled;
  }

  public setAutoFire(enabled: boolean): void {
    this.autoFireEnabled = enabled;
  }

  public toggleAutoFire(): boolean {
    this.autoFireEnabled = !this.autoFireEnabled;
    this.hudSyncAccum = 0.2;
    return this.autoFireEnabled;
  }

  public setTouchMove(x: number, y: number, sprint: boolean): void {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
    this.touchSprint = sprint;
  }

  private evaluateMobileAssist() {
    this.camera.getWorldPosition(_vec3A);
    this.camera.getWorldDirection(_vec3B);
    this.touchAssistTargetsScratch.length = 0;
    for (const actor of this.remoteActors.values()) {
      if (!actor.alive) continue;
      this.touchAssistTargetsScratch.push({
        id: actor.id,
        x: actor.root.position.x,
        y: actor.root.position.y + 1.25,
        z: actor.root.position.z,
      });
    }
    return evaluateTouchAimAssist({
      camPos: [_vec3A.x, _vec3A.y, _vec3A.z],
      camDir: [_vec3B.x, _vec3B.y, _vec3B.z],
      targets: this.touchAssistTargetsScratch,
      maxRange: WEAPONS[this.weaponId].range,
    });
  }

  public addTouchLook(dx: number, dy: number): void {
    if (this.appState !== 'playing') return;
    const assist = this.evaluateMobileAssist();
    const scale = assist.lookScale * 1.45;
    this.moveState.yaw -= dx * this.sensitivity * scale;
    this.moveState.pitch = Math.max(
      -1.4,
      Math.min(1.4, this.moveState.pitch - dy * this.sensitivity * scale),
    );
  }

  public setTouchFiring(firing: boolean): void {
    const justPressed = firing && !this.touchFiring;
    this.touchFiring = firing;
    if (justPressed) {
      this.fireBufferTimer = updateFireInputBuffer({
        currentBuffer: this.fireBufferTimer,
        justPressed: true,
        dt: 0,
      });
    }
    if (!firing) this.fireTriggerConsumed = false;
  }

  public triggerJump(): void {
    this.jumpJustPressed = true;
  }

  public setTouchJump(held: boolean): void {
    if (held && !this.touchJumpHeld) {
      this.jumpJustPressed = true;
    }
    this.touchJumpHeld = held;
  }

  public triggerDash(): void {
    this.dashJustPressed = true;
  }

  public setTouchCrouch(crouch: boolean): void {
    if (crouch && !this.touchCrouch) {
      this.slideJustPressed = true;
    }
    this.touchCrouch = crouch;
  }

  public setAdsHeld(held: boolean): void {
    this.adsHeld = held;
  }

  public toggleAds(): boolean {
    this.adsHeld = !this.adsHeld;
    this.hudSyncAccum = 0.2;
    return this.adsHeld;
  }

  public equipWeapon(id: WeaponId): void {
    if (this.weaponId === id && this.fpWeaponMesh) return;
    this.weaponId = id;
    this.reloading = false;
    this.reloadTimer = 0;
    this.boltCycleTimer = 0;
    this.pumpCycleTimer = 0;
    this.drumAngle = 0;
    this.drumTargetAngle = 0;
    this.hudSyncAccum = 0.2;

    if (this.fpWeaponMesh) {
      this.fpWeaponMesh.remove(this.muzzleFlashMesh);
      this.fpWeaponHolder.remove(this.fpWeaponMesh);
      this.fpWeaponMesh = null;
      this.fpWeaponRig = null;
    }
    const rig = buildFirstPersonWeaponModel(id);
    rig.group.position.set(0.22, -0.21, -0.4);
    rig.group.add(this.muzzleFlashMesh);
    this.muzzleFlashMesh.position.copy(rig.muzzleLocalPos);
    this.muzzleFlashMesh.visible = false;
    this.fpWeaponHolder.add(rig.group);
    this.fpWeaponMesh = rig.group;
    this.fpWeaponRig = rig;
    this.fpLeftArmBasePos.copy(rig.leftArmGroup.position);
    if (rig.magPart) this.fpMagBasePos.copy(rig.magPart.position);
    if (rig.boltPart) this.fpBoltBasePos.copy(rig.boltPart.position);
    if (rig.pumpPart) this.fpPumpBaseZ = rig.pumpPart.position.z;

    if (this.localTpRig && this.localTpRig.characterInstance.equippedWeaponId !== id) {
      const ci = this.localTpRig.characterInstance;
      if (ci.tpWeaponRoot) ci.gunAnchor.remove(ci.tpWeaponRoot);
      const swapped = buildThirdPersonWeaponMesh(id, ci.tintHex);
      ci.gunAnchor.add(swapped.root);
      ci.tpWeaponRoot = swapped.root;
      ci.equippedWeaponId = id;
      ci.gripAnchor.position.copy(swapped.gripOffset);
      ci.foregripAnchor.position.copy(swapped.foregripOffset);
      ci.tpMuzzleFlash.position.copy(swapped.muzzleOffset);
    }
  }

  public cycleWeapon(): void {
    const idx = WEAPON_ORDER.indexOf(this.weaponId);
    const next = WEAPON_ORDER[(idx + 1) % WEAPON_ORDER.length];
    this.equipWeapon(next);
  }

  public startReload(): void {
    const spec = WEAPONS[this.weaponId];
    if (this.reloading || this.ammoMap[this.weaponId] >= spec.magSize) return;
    this.reloading = true;
    this.reloadTimer = spec.reloadTime;
    tacticalAudio.playReload();
  }

  public requestPointerLock(): void {
    if (this.appState !== 'playing') return;
    try {
      const maybePromise = this.renderer.domElement.requestPointerLock?.() as
        | Promise<void>
        | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          // Iframe/headless sandbox may disallow pointer lock; free-cursor look remains active
        });
      }
    } catch {
      // Headless or touch fallback handled seamlessly
    }
  }

  public togglePointerLock(): boolean {
    if (this.appState !== 'playing') return false;
    if (document.pointerLockElement === this.renderer.domElement) {
      try {
        document.exitPointerLock?.();
      } catch {
        // Ignore
      }
      return false;
    }
    this.requestPointerLock();
    return true;
  }

  private rebuildLocalTpRig(): void {
    if (this.localTpRig) {
      this.removeRemoteActor(this.localTpRig);
      this.localTpRig = null;
    }
    const inst = assetRegistry.instantiateCharacter(this.localCharacterId, 0x06b6d4, this.weaponId);
    const hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 1.85, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitbox.position.y = 0.92;
    inst.root.add(hitbox);

    const shadowDisc = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.02;
    inst.root.add(shadowDisc);

    inst.root.visible = this.perspective === 'third-person' && this.appState === 'playing';
    this.scene.add(inst.root);

    this.localTpRig = {
      id: this.localPlayerId,
      name: 'Operative',
      characterId: this.localCharacterId,
      isBot: false,
      root: inst.root,
      hitbox,
      shadowDisc,
      mixer: inst.mixer,
      actions: inst.actions,
      characterInstance: inst,
      targetPos: new THREE.Vector3(),
      targetYaw: 0,
      targetPitch: 0,
      alive: true,
      hp: 100,
      hurtFlashTimer: 0,
      koTimer: 0,
      speed: 0,
      fireRecoil: 0,
      tpMuzzleFlashTimer: 0,
    };
  }

  private upgradeFallbackRemoteActors(): void {
    if (!assetRegistry.getCached('soldier')) return;
    for (const [id, actor] of this.remoteActors.entries()) {
      if (actor.characterInstance.isGlb) continue;
      const upgraded = this.createRemoteActor({
        id: actor.id,
        name: actor.name,
        characterId: actor.characterId,
        isBot: actor.isBot,
        x: actor.targetPos.x,
        y: actor.targetPos.y,
        z: actor.targetPos.z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: actor.targetYaw,
        pitch: actor.targetPitch,
        hp: actor.hp,
        maxHp: 100,
        kills: 0,
        deaths: 0,
        score: 0,
        alive: actor.alive,
        crouching: false,
        sliding: false,
        grounded: true,
        respawnTimer: 0,
        weaponId: actor.characterInstance.equippedWeaponId,
      });
      upgraded.hurtFlashTimer = actor.hurtFlashTimer;
      upgraded.koTimer = actor.koTimer;
      upgraded.speed = actor.speed;
      upgraded.fireRecoil = actor.fireRecoil;
      upgraded.tpMuzzleFlashTimer = actor.tpMuzzleFlashTimer;
      upgraded.root.visible = actor.alive;
      this.removeRemoteActor(actor);
      this.remoteActors.set(id, upgraded);
    }
  }

  private createRemoteActor(p: NetPlayerState): RemoteActorVisual {
    const tint = p.isBot ? 0xef4444 : 0x06b6d4;
    const inst = assetRegistry.instantiateCharacter(p.characterId, tint, p.weaponId);
    inst.root.position.set(p.x, p.y, p.z);
    inst.root.rotation.y = p.yaw;

    const hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 1.9, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitbox.position.y = 0.95;
    hitbox.userData.targetPlayerId = p.id;
    inst.root.add(hitbox);

    const shadowDisc = new THREE.Mesh(this.contactShadowGeo, this.contactShadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.025;
    inst.root.add(shadowDisc);

    this.scene.add(inst.root);

    return {
      id: p.id,
      name: p.name,
      characterId: p.characterId,
      isBot: p.isBot,
      root: inst.root,
      hitbox,
      shadowDisc,
      mixer: inst.mixer,
      actions: inst.actions,
      characterInstance: inst,
      targetPos: new THREE.Vector3(p.x, p.y, p.z),
      targetYaw: p.yaw,
      targetPitch: p.pitch ?? 0,
      alive: p.alive,
      hp: p.hp,
      hurtFlashTimer: 0,
      koTimer: 0,
      speed: 0,
      fireRecoil: 0,
      tpMuzzleFlashTimer: 0,
    };
  }

  private removeRemoteActor(actor: RemoteActorVisual): void {
    this.scene.remove(actor.root);
    actor.hitbox.geometry.dispose();
    (actor.hitbox.material as THREE.Material).dispose();
  }

  private clearProjectiles(): void {
    for (const m of this.projMeshes.values()) {
      this.scene.remove(m);
    }
    this.projMeshes.clear();
  }

  private clearHeldInputs(): void {
    this.keys.clear();
    this.mouseFiring = false;
    this.touchFiring = false;
    this.touchJumpHeld = false;
    this.touchCrouch = false;
    this.slideJustPressed = false;
    this.adsHeld = false;
    this.draggingLook = false;
    this.lastCursorX = null;
    this.lastCursorY = null;
    this.cursorActiveTimer = 0;
    this.fireTriggerConsumed = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
  }

  private renderFrame(): void {
    if (this.disposed || this.contextLost) return;
    this.renderer.render(this.scene, this.camera);
  }

  private handleResize(): void {
    if (this.disposed || this.contextLost) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w < 1 || h < 1) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderFrame();
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.tagName === 'SELECT')
    ) {
      return;
    }

    if (this.appState !== 'playing') return;

    if (!this.keys.has(e.code)) {
      if (e.code === 'Space') {
        e.preventDefault();
        this.jumpJustPressed = true;
      }
      if (e.code === 'KeyQ') {
        e.preventDefault();
        this.slideJustPressed = true;
      }
      if (e.code === 'KeyE') this.dashJustPressed = true;
      if (e.code === 'KeyL') this.togglePointerLock();
      if (e.code === 'KeyR') this.startReload();
      if (e.code === 'Digit1') this.equipWeapon('pulse-carbine');
      if (e.code === 'Digit2') this.equipWeapon('rail-rifle');
      if (e.code === 'Digit3') this.equipWeapon('scatter-gun');
      if (e.code === 'Digit4') this.equipWeapon('frag-launcher');
    }
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.appState !== 'playing') return;
    if (document.pointerLockElement === this.renderer.domElement) {
      if (this.skipNextLockedMouseMove) {
        this.skipNextLockedMouseMove = false;
        return;
      }
      if (Math.abs(e.movementX) > 450 || Math.abs(e.movementY) > 450) {
        return;
      }
      const mx = Math.max(-95, Math.min(95, e.movementX));
      const my = Math.max(-95, Math.min(95, e.movementY));
      this.moveState.yaw -= mx * this.sensitivity;
      this.moveState.pitch = Math.max(
        -1.35,
        Math.min(1.35, this.moveState.pitch - my * this.sensitivity),
      );
      return;
    }

    if (this.touchMode) return;

    const overCanvas = e.target === this.renderer.domElement;
    if (this.draggingLook || overCanvas || this.mouseFiring || this.adsHeld) {
      if (this.lastCursorX !== null && this.lastCursorY !== null) {
        const dx = Math.max(-90, Math.min(90, e.clientX - this.lastCursorX));
        const dy = Math.max(-90, Math.min(90, e.clientY - this.lastCursorY));
        const mult = this.draggingLook ? 1.4 : 1.25;
        this.moveState.yaw -= dx * this.sensitivity * mult;
        this.moveState.pitch = Math.max(
          -1.35,
          Math.min(1.35, this.moveState.pitch - dy * this.sensitivity * mult * 0.9),
        );
      }
      if (overCanvas) {
        this.cursorActiveTimer = 0.28;
      }
    }
    this.lastCursorX = e.clientX;
    this.lastCursorY = e.clientY;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.appState !== 'playing') return;
    if (e.target !== this.renderer.domElement) return;
    if (e.button === 0) {
      this.lastCursorX = e.clientX;
      this.lastCursorY = e.clientY;
      this.lastDragX = e.clientX;
      this.lastDragY = e.clientY;
      this.draggingLook = true;
      if (!this.mouseFiring) {
        this.fireBufferTimer = updateFireInputBuffer({
          currentBuffer: this.fireBufferTimer,
          justPressed: true,
          dt: 0,
        });
      }
      this.mouseFiring = true;
    } else if (e.button === 2) {
      this.adsHeld = true;
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) {
      this.mouseFiring = false;
      this.draggingLook = false;
      this.fireTriggerConsumed = false;
    } else if (e.button === 2) {
      this.adsHeld = false;
    }
  };

  private onMouseLeave = () => {
    this.lastCursorX = null;
    this.lastCursorY = null;
    this.cursorActiveTimer = 0;
  };

  private onContextMenu = (e: MouseEvent) => {
    if (this.appState === 'playing') e.preventDefault();
  };

  private onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    if (locked) {
      this.skipNextLockedMouseMove = true;
    } else {
      this.lastCursorX = null;
      this.lastCursorY = null;
    }
    this.hudSyncAccum = 0.2;
    this.callbacks.onPointerLockChange?.(locked);
  };

  private onPointerLockError = () => {
    this.lastCursorX = null;
    this.lastCursorY = null;
    this.hudSyncAccum = 0.2;
    this.callbacks.onPointerLockChange?.(false);
  };

  private onWindowBlur = () => {
    this.clearHeldInputs();
  };

  private onVisibilityChange = () => {
    if (document.hidden) this.clearHeldInputs();
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private onContextRestored = () => {
    this.contextLost = false;
    this.envMapId = null;
    this.loadMap(this.currentMap.id, false, true, true);
    this.handleResize();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);
    this.renderer.domElement.addEventListener('mouseleave', this.onMouseLeave);
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    this.renderer.domElement.removeEventListener('mouseleave', this.onMouseLeave);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);
  }

  private spawnBurstParticles(
    x: number,
    y: number,
    z: number,
    colorHex: string,
    count: number,
  ): void {
    if (this.appState === 'playing' && this.perspective === 'first-person') {
      const dx = x - this.camera.position.x;
      const dy = y - this.camera.position.y;
      const dz = z - this.camera.position.z;
      if (dx * dx + dy * dy + dz * dz < 1.96) {
        return;
      }
    }
    for (let i = 0; i < count; i++) {
      const idx = this.particleCursor;
      const slot = this.particles[idx];
      this.particleCursor = (idx + 1) % this.MAX_PARTICLES;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = (Math.random() - 0.5) * 10;
      slot.vy = 2 + Math.random() * 7;
      slot.vz = (Math.random() - 0.5) * 10;
      slot.maxLife = 0.25 + Math.random() * 0.3;
      slot.life = slot.maxLife;
      slot.scale = 0.6 + Math.random() * 0.8;
      slot.color.set(colorHex);
      this.particleMesh.setColorAt(idx, slot.color);
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private spawnTracer(
    origin: [number, number, number],
    end: [number, number, number],
    colorHex: string,
  ): void {
    const slot = this.tracers.find((t) => t.life <= 0) ?? this.tracers[0];
    _tracerStart.set(origin[0], origin[1], origin[2]);
    _tracerEnd.set(end[0], end[1], end[2]);
    if (_tracerEnd.distanceTo(this.camera.position) < 0.65) {
      _vec3C.copy(_tracerEnd).sub(_tracerStart);
      const len = _vec3C.length();
      if (len > 0.7) {
        _tracerEnd.copy(_tracerStart).addScaledVector(_vec3C, (len - 0.65) / len);
      }
    }
    const dist = _tracerStart.distanceTo(_tracerEnd);
    if (dist < 0.2) return;

    slot.mesh.position.copy(_tracerStart).lerp(_tracerEnd, 0.5);
    slot.mesh.lookAt(_tracerEnd);
    slot.mesh.scale.set(1, 1, dist);
    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.set(colorHex);
    mat.opacity = 0.58;
    slot.mesh.visible = true;
    slot.maxLife = 0.075;
    slot.life = slot.maxLife;
  }

  private tryFireWeapon(): void {
    const spec = WEAPONS[this.weaponId];
    let autoTrigger = false;
    let assistMagnetDir: [number, number, number] | null = null;
    if (this.touchMode) {
      const assist = this.evaluateMobileAssist();
      assistMagnetDir = assist.magnetDir;
      autoTrigger = this.autoFireEnabled && assist.autoFireLocked;
    }

    const manualHeld = this.mouseFiring || this.touchFiring;
    const bufferedTrigger = !spec.automatic && this.fireBufferTimer > 0 && !this.fireTriggerConsumed;
    const wantsFire = manualHeld || bufferedTrigger || autoTrigger;
    if (!wantsFire || !this.localAlive || this.reloading || this.fireCooldown > 0) return;
    if (!spec.automatic && this.fireTriggerConsumed && !bufferedTrigger && !autoTrigger) return;

    if (this.ammoMap[this.weaponId] <= 0) {
      this.startReload();
      return;
    }

    this.fireTriggerConsumed = true;
    this.fireBufferTimer = 0;
    this.fireCooldown = spec.fireInterval;
    this.ammoMap[this.weaponId] -= 1;

    tacticalAudio.playFire(this.weaponId);
    this.recoilPitch += spec.recoilPitch;
    this.recoilKickZ += spec.recoilKick;
    this.recoilRoll += (Math.random() - 0.5) * 0.095;
    this.boltCycleTimer = spec.id === 'pulse-carbine' ? 0.11 : spec.id === 'rail-rifle' ? 0.24 : 0;
    this.pumpCycleTimer = spec.id === 'scatter-gun' ? 0.34 : 0;
    if (spec.id === 'frag-launcher') {
      this.drumTargetAngle += Math.PI / 3;
    }
    this.weaponBloom = Math.min(0.032, this.weaponBloom + (spec.id === 'pulse-carbine' ? 0.004 : 0.009));
    this.trauma = Math.min(1, this.trauma + (spec.id === 'pulse-carbine' ? 0.12 : 0.26));
    this.muzzleLight.color.set(spec.color);
    this.muzzleLight.intensity = 4.5;
    (this.muzzleFlashMesh.material as THREE.MeshBasicMaterial).color.set(spec.color);
    this.muzzleFlashMesh.visible = this.perspective === 'first-person';
    this.muzzleFlashMesh.rotation.z = Math.random() * Math.PI * 2;
    this.muzzleFlashMesh.scale.setScalar(0.85 + Math.random() * 0.5);
    this.muzzleFlashTimer = 0.055;

    if (this.localTpRig) {
      this.localTpRig.fireRecoil = 1.0;
      this.localTpRig.tpMuzzleFlashTimer = 0.055;
      this.localTpRig.characterInstance.tpMuzzleFlash.visible = this.perspective === 'third-person';
      this.localTpRig.characterInstance.tpMuzzleFlash.rotation.z = Math.random() * Math.PI * 2;
    }

    // Raycast origin from camera center
    this.camera.getWorldPosition(_vec3A);
    this.camera.getWorldDirection(_vec3B);
    if (assistMagnetDir && spec.pellets === 1 && spec.projectileSpeed === 0) {
      _vec3B.set(assistMagnetDir[0], assistMagnetDir[1], assistMagnetDir[2]).normalize();
    }

    _vec3D.crossVectors(_vec3B, this.camera.up).normalize();
    const rightOffset = this.adsHeld ? 0.04 : 0.22;
    const visualOrigin: [number, number, number] = [
      _vec3A.x + _vec3B.x * 0.72 + _vec3D.x * rightOffset,
      _vec3A.y + _vec3B.y * 0.72 - 0.14,
      _vec3A.z + _vec3B.z * 0.72 + _vec3D.z * rightOffset,
    ];

    // Eject subtle glowing brass/energy casing to the right on ballistic shots
    if (this.perspective === 'first-person' && (spec.id === 'pulse-carbine' || spec.id === 'scatter-gun')) {
      const idx = this.particleCursor;
      const slot = this.particles[idx];
      this.particleCursor = (idx + 1) % this.MAX_PARTICLES;
      slot.active = true;
      slot.x = _vec3A.x + _vec3B.x * 0.48 + _vec3D.x * (rightOffset + 0.08);
      slot.y = _vec3A.y + _vec3B.y * 0.48 - 0.18;
      slot.z = _vec3A.z + _vec3B.z * 0.48 + _vec3D.z * (rightOffset + 0.08);
      slot.vx = _vec3D.x * (3.2 + Math.random() * 1.4);
      slot.vy = 2.6 + Math.random() * 1.1;
      slot.vz = _vec3D.z * (3.2 + Math.random() * 1.4);
      slot.maxLife = 0.28;
      slot.life = 0.28;
      slot.scale = 0.45;
      slot.color.setHex(spec.id === 'scatter-gun' ? 0xf97316 : 0xfbbf24);
      this.particleMesh.setColorAt(idx, slot.color);
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }

    if (spec.projectileSpeed > 0 && this.physicsWorld) {
      const proj = spawnPhysicsProjectile(
        this.physicsWorld,
        `lproj-${Date.now()}-${Math.random()}`,
        this.localPlayerId,
        visualOrigin,
        [_vec3B.x, _vec3B.y, _vec3B.z],
        spec.projectileSpeed,
        spec.damage,
        spec.explosionRadius,
        spec.impulse,
      );
      const m = new THREE.Mesh(this.projGeo, this.projMat);
      m.position.set(visualOrigin[0], visualOrigin[1], visualOrigin[2]);
      this.scene.add(m);
      this.projMeshes.set(proj.id, m);

      this.callbacks.onLocalFire({
        weaponId: spec.id,
        origin: visualOrigin,
        dir: [_vec3B.x, _vec3B.y, _vec3B.z],
      });
      return;
    }

    // Zero-alloc raycast against lightweight analytical colliders + live enemy hitboxes
    this.rayTargetsScratch.length = 0;
    if (this.builtMap) {
      for (const cm of this.builtMap.raycastColliders) this.rayTargetsScratch.push(cm);
    }
    for (const actor of this.remoteActors.values()) {
      if (actor.alive) this.rayTargetsScratch.push(actor.hitbox);
    }

    const speedMs = Math.hypot(this.moveState.vx, this.moveState.vz);
    const spreadFactor = computeEffectiveSpread({
      baseSpread: spec.spread,
      speedMs,
      adsHeld: this.adsHeld,
      weaponBloom: this.weaponBloom,
      grounded: this.moveState.grounded,
    });

    let bestTargetId: string | undefined;
    let bestHitPoint: [number, number, number] | undefined;
    let pelletsHit = 0;
    let anyHeadshot = false;

    for (let p = 0; p < spec.pellets; p++) {
      _vec3C.copy(_vec3B);
      _vec3C.x += (Math.random() - 0.5) * spreadFactor * 2;
      _vec3C.y += (Math.random() - 0.5) * spreadFactor * 2;
      _vec3C.z += (Math.random() - 0.5) * spreadFactor * 2;
      _vec3C.normalize();

      _raycaster.set(_vec3A, _vec3C);
      _raycaster.far = spec.range;
      const hits = _raycaster.intersectObjects(this.rayTargetsScratch, false);

      if (hits.length > 0) {
        const hit = hits[0];
        const hp: [number, number, number] = [hit.point.x, hit.point.y, hit.point.z];
        this.spawnTracer(visualOrigin, hp, spec.color);
        this.spawnBurstParticles(hp[0], hp[1], hp[2], '#ffb74d', p === 0 ? 5 : 2);
        this.spawnBurstParticles(hp[0], hp[1], hp[2], '#4b525c', p === 0 ? 4 : 1);

        const targetPlayerId = hit.object.userData.targetPlayerId as string | undefined;
        const crateId = hit.object.userData.crateId as string | undefined;
        if (targetPlayerId) {
          pelletsHit += 1;
          bestTargetId = targetPlayerId;
          bestHitPoint = hp;
          const actor = this.remoteActors.get(targetPlayerId);
          if (actor) {
            const hz = computeHitZone({
              hitY: hit.point.y,
              actorBaseY: actor.root.position.y,
              actorHeight: 1.9,
            });
            if (hz.isHeadshot) anyHeadshot = true;
          }
        } else if (crateId && this.physicsWorld) {
          applyCrateImpulse(
            this.physicsWorld,
            crateId,
            hp,
            [_vec3C.x, _vec3C.y, _vec3C.z],
            spec.impulse,
          );
          if (!bestHitPoint) bestHitPoint = hp;
        } else if (!bestHitPoint) {
          bestHitPoint = hp;
        }
      } else {
        const missEnd: [number, number, number] = [
          _vec3A.x + _vec3C.x * 55,
          _vec3A.y + _vec3C.y * 55,
          _vec3A.z + _vec3C.z * 55,
        ];
        this.spawnTracer(visualOrigin, missEnd, spec.color);
      }
    }

    this.callbacks.onShotStats?.(Boolean(bestTargetId));
    this.callbacks.onLocalFire({
      weaponId: spec.id,
      origin: visualOrigin,
      dir: [_vec3B.x, _vec3B.y, _vec3B.z],
      hitTargetId: bestTargetId,
      hitPoint: bestHitPoint,
      isHeadshot: anyHeadshot,
      pelletsHit: pelletsHit > 0 ? pelletsHit : undefined,
    });
  }

  private tick = (): void => {
    if (this.disposed) return;

    this.timer.update();
    const rawDt = this.timer.getDelta();
    const elapsedTime = this.timer.getElapsed();
    const dt = Math.min(rawDt, 0.05);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }

    const simDt = this.hitstopTimer > 0 ? dt * 0.08 : dt;

    // Update arena animations (jump pads, radar arrays, biome motes, Sky clouds, spinning artifact)
    if (this.builtMap) {
      for (const ring of this.builtMap.jumpPadRings) {
        ring.position.y = 0.45 + Math.sin(elapsedTime * 4.5) * 0.14;
      }
      for (const dish of this.builtMap.radarDishes) {
        dish.rotation.y += dt * 0.65;
      }
      if (this.builtMap.ambientMotes) {
        this.builtMap.ambientMotes.rotation.y += dt * 0.03;
      }
      if (this.builtMap.tiltedAtmosphere) {
        this.builtMap.tiltedAtmosphere.update(dt, elapsedTime, this.scene);
      }
      if (this.builtMap.cloudLayer) {
        this.builtMap.cloudLayer.rotation.y += dt * 0.006;
      }
      if (this.builtMap.skyMesh) {
        this.builtMap.skyMesh.material.uniforms['time'].value = elapsedTime * 1.5;
      }
      if (this.builtMap.relicGroup) {
        this.builtMap.relicGroup.rotation.y += dt * 0.9;
      }
    }

    if (this.appState === 'title') {
      // Smooth world flyover camera on title/lobby screen
      this.flyoverAngle += dt * 0.16;
      const [cx, cy, cz] = this.currentMap.flyoverCenter;
      const r = this.currentMap.flyoverRadius;
      this.camera.position.set(
        cx + Math.cos(this.flyoverAngle) * r,
        this.currentMap.flyoverHeight + Math.sin(this.flyoverAngle * 1.4) * 2.5,
        cz + Math.sin(this.flyoverAngle) * r,
      );
      this.camera.lookAt(cx, cy, cz);
      this.camera.fov = 68;
      this.camera.updateProjectionMatrix();
    } else if (this.appState === 'playing') {
      this.updateGameplay(simDt, dt);
    }

    this.updateRemoteActors(dt);
    this.updateParticlesAndTracers(dt);

    this.renderFrame();

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateGameplay(simDt: number, realDt: number): void {
    // Cooldowns & timers
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - realDt);
    this.fireBufferTimer = updateFireInputBuffer({
      currentBuffer: this.fireBufferTimer,
      justPressed: false,
      dt: realDt,
    });
    this.weaponBloom = Math.max(0, this.weaponBloom * Math.exp(-8.5 * realDt) - realDt * 0.01);
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - realDt);
      if (this.hitmarkerTimer === 0) this.hitmarkerKind = 'none';
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - realDt * 2.0);
      if (this.damageFlash === 0) this.damageAngle = null;
    }
    if (this.activeDamageIndicators.length > 0) {
      this.activeDamageIndicators = stepDirectionalDamageIndicators(this.activeDamageIndicators, realDt);
    }
    for (let i = this.floatingDamagePool.length - 1; i >= 0; i--) {
      const f = this.floatingDamagePool[i];
      f.life -= realDt;
      f.worldPos.y += realDt * 0.9;
      if (f.life <= 0) {
        this.floatingDamagePool.splice(i, 1);
      }
    }
    if (this.lastHitTarget) {
      this.lastHitTarget.life -= realDt;
      if (this.lastHitTarget.life <= 0) this.lastHitTarget = null;
    }
    if (this.trauma > 0) this.trauma = Math.max(0, this.trauma - realDt * 2.8);
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - realDt);
      if (this.muzzleFlashTimer === 0) {
        this.muzzleLight.intensity = 0;
        this.muzzleFlashMesh.visible = false;
      }
    }

    if (this.reloading) {
      this.reloadTimer -= realDt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        this.ammoMap[this.weaponId] = WEAPONS[this.weaponId].magSize;
      }
    }

    if (this.localAlive) {
      const forward =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
        this.touchMoveY;
      const right =
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
        this.touchMoveX;

      if (
        !this.touchMode &&
        document.pointerLockElement !== this.renderer.domElement &&
        this.lastCursorX !== null
      ) {
        this.cursorActiveTimer = Math.max(0, this.cursorActiveTimer - realDt);
        if (this.mouseFiring || this.adsHeld || this.cursorActiveTimer > 0) {
          const rect = this.renderer.domElement.getBoundingClientRect();
          if (rect.width > 40) {
            const edgePx = rect.width * 0.09;
            if (this.lastCursorX < rect.left + edgePx) {
              const ratio = Math.min(1, (rect.left + edgePx - this.lastCursorX) / edgePx);
              this.moveState.yaw += ratio * 2.2 * realDt;
            } else if (this.lastCursorX > rect.right - edgePx) {
              const ratio = Math.min(1, (this.lastCursorX - (rect.right - edgePx)) / edgePx);
              this.moveState.yaw -= ratio * 2.2 * realDt;
            }
          }
        }
      }

      const sprintHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint;
      this.sprinting = sprintHeld && Math.hypot(forward, right) > 0.2 && !this.moveState.crouching;
      const input: CharacterMoveInput = {
        forward: Math.max(-1, Math.min(1, forward)),
        right: Math.max(-1, Math.min(1, right)),
        yaw: this.moveState.yaw,
        pitch: this.moveState.pitch,
        jumpHeld: this.keys.has('Space') || this.touchJumpHeld,
        jumpJustPressed: this.jumpJustPressed,
        sprintHeld,
        crouchHeld:
          this.keys.has('KeyQ') ||
          this.keys.has('KeyC') ||
          this.keys.has('ControlLeft') ||
          this.touchCrouch,
        slideJustPressed: this.slideJustPressed,
        dashJustPressed: this.dashJustPressed,
      };
      this.jumpJustPressed = false;
      this.slideJustPressed = false;
      this.dashJustPressed = false;

      stepCharacterMovement(this.moveState, input, this.currentMap, simDt);

      // Movement audio feedback
      if (this.moveState.justJumped) tacticalAudio.playJump(false);
      if (this.moveState.justHitJumpPad) {
        tacticalAudio.playJump(true);
        this.spawnBurstParticles(this.moveState.x, this.moveState.y + 0.3, this.moveState.z, '#06b6d4', 10);
      }
      if (this.moveState.justDashed) {
        tacticalAudio.playDash();
        this.trauma = Math.min(1, this.trauma + 0.16);
      }
      if (this.moveState.justLanded) {
        tacticalAudio.playLand(this.moveState.landingImpactSpeed);
      }
      if (this.moveState.strideDistance - this.lastStrideFootstep >= 2.35) {
        this.lastStrideFootstep = this.moveState.strideDistance;
        tacticalAudio.playFootstep(input.sprintHeld);
      }

      this.tryFireWeapon();
    } else {
      this.jumpJustPressed = false;
      this.slideJustPressed = false;
      this.dashJustPressed = false;
    }

    // Step Cannon-ES physics world & sync dynamic crates + projectiles
    if (this.physicsWorld && this.builtMap) {
      stepArenaPhysicsWorld(this.physicsWorld, this.moveState, simDt);

      for (const crate of this.physicsWorld.crates) {
        const mesh = this.builtMap.crateMeshes.get(crate.id);
        if (mesh) {
          mesh.position.set(crate.body.position.x, crate.body.position.y, crate.body.position.z);
          mesh.quaternion.set(
            crate.body.quaternion.x,
            crate.body.quaternion.y,
            crate.body.quaternion.z,
            crate.body.quaternion.w,
          );
        }
      }

      // Update bouncing physics grenades
      for (let i = this.physicsWorld.projectiles.length - 1; i >= 0; i--) {
        const proj = this.physicsWorld.projectiles[i];
        proj.life -= simDt;
        const pm = this.projMeshes.get(proj.id);
        if (pm) {
          pm.position.set(proj.body.position.x, proj.body.position.y, proj.body.position.z);
        }

        // Check proximity detonation against enemies or fuse expiry
        let detonate = proj.life <= 0;
        if (!detonate) {
          for (const actor of this.remoteActors.values()) {
            if (!actor.alive || actor.id === proj.ownerId) continue;
            const d = Math.hypot(
              actor.root.position.x - proj.body.position.x,
              actor.root.position.y + 0.9 - proj.body.position.y,
              actor.root.position.z - proj.body.position.z,
            );
            if (d < 1.35) {
              detonate = true;
              break;
            }
          }
        }

        if (detonate) {
          const exPos: [number, number, number] = [
            proj.body.position.x,
            proj.body.position.y,
            proj.body.position.z,
          ];
          applyRadialExplosionImpulse(this.physicsWorld, exPos, proj.explosionRadius, proj.impulse);
          this.spawnBurstParticles(exPos[0], exPos[1], exPos[2], '#f59e0b', 14);
          this.spawnBurstParticles(exPos[0], exPos[1], exPos[2], '#374151', 14);
          tacticalAudio.playExplosion();
          this.trauma = Math.min(1, this.trauma + 0.45);

          if (proj.ownerId === this.localPlayerId) {
            this.callbacks.onLocalFire({
              weaponId: 'frag-launcher',
              origin: exPos,
              dir: [0, 1, 0],
              hitPoint: exPos,
            });
          }

          this.physicsWorld.world.removeBody(proj.body);
          this.physicsWorld.projectiles.splice(i, 1);
          if (pm) {
            this.scene.remove(pm);
            this.projMeshes.delete(proj.id);
          }
        }
      }
    }

    // Update Camera (First-Person or Third-Person Over-The-Shoulder with wall pull-in)
    this.updateCameraRig(realDt);

    // Network transform sync at 20Hz
    this.netSyncAccum += realDt;
    if (this.netSyncAccum >= 0.05) {
      this.netSyncAccum = 0;
      this.callbacks.onLocalTransform({
        x: this.moveState.x,
        y: this.moveState.y,
        z: this.moveState.z,
        vx: this.moveState.vx,
        vy: this.moveState.vy,
        vz: this.moveState.vz,
        yaw: this.moveState.yaw,
        pitch: this.moveState.pitch,
        weaponId: this.weaponId,
        crouching: this.moveState.crouching,
        sliding: this.moveState.sliding,
        grounded: this.moveState.grounded,
      });
    }

    // Throttled HUD telemetry update (30Hz when damage indicators animate, 10Hz otherwise)
    const hudInterval =
      this.floatingDamagePool.length > 0 || this.activeDamageIndicators.length > 0 || this.lastHitTarget
        ? 0.033
        : 0.1;
    this.hudSyncAccum += realDt;
    if (this.hudSyncAccum >= hudInterval) {
      this.hudSyncAccum = 0;
      const spec = WEAPONS[this.weaponId];
      const speedMs = Math.hypot(this.moveState.vx, this.moveState.vz);

      const floatingDamageNumbers: FloatingDamageHudItem[] = [];
      for (const f of this.floatingDamagePool) {
        _projVec.copy(f.worldPos).project(this.camera);
        if (_projVec.z >= 1 || _projVec.z <= -1) continue;
        const xPct = (_projVec.x * 0.5 + 0.5) * 100 + f.jitterX * 4;
        const yPct = (-_projVec.y * 0.5 + 0.5) * 100;
        if (xPct < -5 || xPct > 105 || yPct < -5 || yPct > 105) continue;
        const ratio = Math.max(0, Math.min(1, f.life / f.maxLife));
        floatingDamageNumbers.push({
          id: f.id,
          xPct,
          yPct,
          amount: f.amount,
          kind: f.kind,
          opacity: Math.min(1, ratio * 1.4),
          scale: ratio > 0.8 ? 1.18 : 1.0,
        });
      }

      let targetHealthBar: TargetHealthHudItem | null = null;
      if (this.lastHitTarget) {
        const targetActor = this.remoteActors.get(this.lastHitTarget.id);
        if (targetActor && targetActor.alive) {
          _projVec
            .set(targetActor.root.position.x, targetActor.root.position.y + 2.12, targetActor.root.position.z)
            .project(this.camera);
          if (_projVec.z > -1 && _projVec.z < 1) {
            const xPct = (_projVec.x * 0.5 + 0.5) * 100;
            const yPct = (-_projVec.y * 0.5 + 0.5) * 100;
            if (xPct >= 4 && xPct <= 96 && yPct >= 4 && yPct <= 92) {
              targetHealthBar = {
                name: targetActor.name,
                hp: Math.max(0, targetActor.hp),
                maxHp: this.lastHitTarget.maxHp,
                xPct,
                yPct,
                opacity: Math.min(1, this.lastHitTarget.life * 1.5),
              };
            }
          }
        }
      }

      this.callbacks.onHudUpdate({
        hp: this.localHp,
        maxHp: this.localMaxHp,
        ammo: this.ammoMap[this.weaponId],
        magSize: spec.magSize,
        reloading: this.reloading,
        reloadProgress: this.reloading ? 1 - Math.max(0, this.reloadTimer) / spec.reloadTime : 0,
        weaponId: this.weaponId,
        dashReadyRatio: 1 - this.moveState.dashCooldownTimer / MOVE_CONFIG.dashCooldown,
        slideReadyRatio: 1 - this.moveState.slideCooldownTimer / MOVE_CONFIG.slideCooldown,
        speedMs,
        sliding: this.moveState.sliding,
        crouching: this.moveState.crouching,
        sprinting: this.sprinting,
        grounded: this.moveState.grounded,
        alive: this.localAlive,
        respawnTimer: this.localRespawnTimer,
        perspective: this.perspective,
        hitmarkerKind: this.hitmarkerKind,
        damageFlash: this.damageFlash,
        damageAngle: this.damageAngle,
        damageIndicators: toDirectionalDamageHudItems(this.activeDamageIndicators),
        floatingDamageNumbers,
        targetHealthBar,
        killStreak: this.killStreak,
        pointerLocked: document.pointerLockElement === this.renderer.domElement,
        adsHeld: this.adsHeld,
        playerPos: [this.moveState.x, this.moveState.y, this.moveState.z],
        playerYaw: this.moveState.yaw,
        spreadRatio: Math.min(
          1,
          speedMs / 14 * 0.55 + (this.adsHeld ? 0 : 0.22) + this.weaponBloom * 22,
        ),
        autoFireEnabled: this.autoFireEnabled,
      });
    }
  }

  private updateCameraRig(dt: number): void {
    const speed = Math.hypot(this.moveState.vx, this.moveState.vz);
    const bob =
      this.moveState.grounded && !this.moveState.sliding && speed > 0.8
        ? Math.sin(this.moveState.strideDistance * 1.9) * 0.045 * Math.min(1, speed / 9)
        : 0;

    // Decay recoil springs & mechanical cycling timers
    const recDecay = Math.exp(-14 * dt);
    this.recoilPitch *= recDecay;
    this.recoilKickZ *= recDecay;
    this.recoilRoll *= recDecay;
    if (this.boltCycleTimer > 0) this.boltCycleTimer = Math.max(0, this.boltCycleTimer - dt);
    if (this.pumpCycleTimer > 0) this.pumpCycleTimer = Math.max(0, this.pumpCycleTimer - dt);
    this.drumAngle = THREE.MathUtils.damp(this.drumAngle, this.drumTargetAngle, 18, dt);

    const shakeMag = this.trauma * this.trauma * 0.045;
    const shakeX = (Math.random() - 0.5) * shakeMag;
    const shakeY = (Math.random() - 0.5) * shakeMag;

    // Dynamic FOV kick for speed / slide / ADS
    const targetFov = this.adsHeld
      ? 56
      : this.moveState.sliding
        ? 86
        : 76 + Math.min(9, speed * 0.65);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 12, dt);
    this.camera.updateProjectionMatrix();

    if (this.perspective === 'first-person') {
      this.camera.position.set(
        this.moveState.x + shakeX,
        this.moveState.y + this.moveState.eyeHeight + bob + shakeY,
        this.moveState.z,
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.moveState.yaw;
      this.camera.rotation.x = Math.max(-1.45, Math.min(1.45, this.moveState.pitch + this.recoilPitch));
      this.camera.rotation.z = this.moveState.sliding ? -0.05 : 0;

      // First-person two-handed viewmodel sway, sprint cant, shooting recoil, mechanical action, & reload
      if (this.fpWeaponMesh && this.fpWeaponRig) {
        const swayX = Math.cos(this.moveState.strideDistance * 0.95) * 0.014 * Math.min(1, speed / 9);
        const swayY = Math.abs(bob) * 0.45;
        const reloadFrac = this.reloading
          ? 1 - Math.max(0, this.reloadTimer) / Math.max(0.1, WEAPONS[this.weaponId].reloadTime)
          : 0;
        const reloadCurve = this.reloading ? Math.sin(reloadFrac * Math.PI) : 0;
        const sprintTilt = this.sprinting && !this.adsHeld && !this.reloading ? 1 : 0;

        const targetX = (this.adsHeld ? 0.04 : 0.22) - reloadCurve * 0.05 - sprintTilt * 0.04;
        const targetY = (this.adsHeld ? -0.16 : -0.21) - reloadCurve * 0.085 - sprintTilt * 0.045;
        this.fpWeaponMesh.position.x = THREE.MathUtils.damp(this.fpWeaponMesh.position.x, targetX + swayX, 16, dt);
        this.fpWeaponMesh.position.y = THREE.MathUtils.damp(this.fpWeaponMesh.position.y, targetY - swayY, 16, dt);
        this.fpWeaponMesh.position.z = -0.4 + this.recoilKickZ + reloadCurve * 0.04;
        this.fpWeaponMesh.rotation.x = this.recoilPitch * 2.1 - reloadCurve * 0.34 - sprintTilt * 0.14;
        this.fpWeaponMesh.rotation.y = THREE.MathUtils.damp(
          this.fpWeaponMesh.rotation.y,
          sprintTilt * 0.38 + reloadCurve * 0.28,
          12,
          dt,
        );
        this.fpWeaponMesh.rotation.z = this.recoilRoll + reloadCurve * 0.46 + sprintTilt * 0.18;

        // Mechanical firing sub-animations
        const rig = this.fpWeaponRig;
        if (rig.boltPart) {
          const boltPulse =
            this.boltCycleTimer > 0
              ? Math.sin((this.boltCycleTimer / (this.weaponId === 'rail-rifle' ? 0.24 : 0.11)) * Math.PI)
              : 0;
          if (this.weaponId === 'rail-rifle') {
            rig.boltPart.position.y = this.fpBoltBasePos.y + boltPulse * 0.022;
          } else {
            rig.boltPart.position.z = this.fpBoltBasePos.z + boltPulse * 0.075;
          }
        }
        if (rig.pumpPart) {
          const pumpPull =
            this.pumpCycleTimer > 0 ? Math.sin((this.pumpCycleTimer / 0.34) * Math.PI) * 0.09 : 0;
          rig.pumpPart.position.z = this.fpPumpBaseZ + pumpPull;
          rig.leftArmGroup.position.z = this.fpLeftArmBasePos.z + pumpPull;
        } else {
          rig.leftArmGroup.position.set(
            this.fpLeftArmBasePos.x - reloadCurve * 0.04,
            this.fpLeftArmBasePos.y - reloadCurve * 0.12,
            this.fpLeftArmBasePos.z + reloadCurve * 0.08,
          );
        }
        if (rig.drumPart) {
          rig.drumPart.rotation.z = this.drumAngle;
        }
        if (rig.magPart) {
          rig.magPart.position.y = this.fpMagBasePos.y - reloadCurve * 0.18;
        }
      }
    } else {
      // Third-Person Unreal Over-the-Shoulder Rig with wall pull-in
      const pivotX = this.moveState.x;
      const pivotY = this.moveState.y + (this.moveState.crouching ? 1.15 : 1.55);
      const pivotZ = this.moveState.z;

      const sinY = Math.sin(this.moveState.yaw);
      const cosY = Math.cos(this.moveState.yaw);
      const cosP = Math.cos(this.moveState.pitch);
      const sinP = Math.sin(this.moveState.pitch);

      // Desired offset behind & slightly right of shoulder
      const desiredDist = this.adsHeld ? 2.1 : 3.4;
      const shoulderOffset = 0.62;
      _vec3A.set(pivotX, pivotY, pivotZ);
      _vec3B.set(
        pivotX + sinY * cosP * desiredDist + cosY * shoulderOffset,
        Math.max(this.moveState.y + 0.55, pivotY - sinP * desiredDist + 0.35),
        pivotZ + cosY * cosP * desiredDist - sinY * shoulderOffset,
      );

      // Wall pull-in raycast
      let finalDist = desiredDist;
      if (this.builtMap) {
        _vec3C.copy(_vec3B).sub(_vec3A);
        const fullLen = _vec3C.length();
        if (fullLen > 0.01) {
          _vec3C.divideScalar(fullLen);
          _raycaster.set(_vec3A, _vec3C);
          _raycaster.far = fullLen;
          const hits = _raycaster.intersectObjects(this.builtMap.collidableMeshes, false);
          if (hits.length > 0 && hits[0].distance < fullLen) {
            finalDist = Math.max(0.8, hits[0].distance - 0.35);
            _vec3B.copy(_vec3A).addScaledVector(_vec3C, finalDist);
            _vec3B.y = Math.max(this.moveState.y + 0.55, _vec3B.y);
          }
        }
      }

      this.camera.position.set(_vec3B.x + shakeX, _vec3B.y + shakeY, _vec3B.z);
      // Look forward along aim direction
      _vec3D.set(
        pivotX - sinY * cosP * 25,
        pivotY + sinP * 25,
        pivotZ - cosY * cosP * 25,
      );
      this.camera.lookAt(_vec3D);

      if (this.localTpRig) {
        this.localTpRig.root.position.set(this.moveState.x, this.moveState.y, this.moveState.z);
        this.localTpRig.root.rotation.y = this.moveState.yaw;
        this.localTpRig.targetPitch = this.moveState.pitch;
        this.localTpRig.root.visible = this.localAlive;
        this.driveActorAnimation(this.localTpRig, speed, dt);
      }
    }
  }

  private driveActorAnimation(actor: RemoteActorVisual, speed: number, dt: number): void {
    if (actor.fireRecoil > 0) {
      actor.fireRecoil = Math.max(0, actor.fireRecoil * Math.exp(-15 * dt) - dt * 0.8);
    }
    if (actor.tpMuzzleFlashTimer > 0) {
      actor.tpMuzzleFlashTimer = Math.max(0, actor.tpMuzzleFlashTimer - dt);
      if (actor.tpMuzzleFlashTimer === 0) {
        actor.characterInstance.tpMuzzleFlash.visible = false;
      }
    }

    if (actor.mixer) {
      actor.mixer.update(dt);
      const { idle, walk, run } = actor.actions;
      if (idle) {
        if (speed < 0.6) {
          idle.setEffectiveWeight(1);
          walk?.setEffectiveWeight(0);
          run?.setEffectiveWeight(0);
        } else if (speed < 9.5) {
          const t = Math.min(1, speed / 7);
          idle.setEffectiveWeight(1 - t);
          walk?.setEffectiveWeight(t);
          run?.setEffectiveWeight(0);
        } else {
          idle.setEffectiveWeight(0);
          walk?.setEffectiveWeight(0.25);
          run?.setEffectiveWeight(0.75);
        }
      }
    }

    updateSoldierTwoHandedPose(
      actor.characterInstance,
      actor.targetPitch,
      actor.fireRecoil,
      speed,
      this.timer.getElapsed(),
    );
  }

  private updateRemoteActors(dt: number): void {
    const smooth = 1 - Math.exp(-15 * dt);
    for (const actor of this.remoteActors.values()) {
      if (!actor.alive) {
        actor.characterInstance.tpMuzzleFlash.visible = false;
        if (actor.koTimer > 0) {
          actor.koTimer = Math.max(0, actor.koTimer - dt);
          actor.root.rotation.x = THREE.MathUtils.damp(actor.root.rotation.x, -Math.PI * 0.45, 14, dt);
          actor.root.visible = true;
        } else {
          actor.root.visible = false;
        }
        continue;
      }

      actor.root.rotation.x = THREE.MathUtils.damp(actor.root.rotation.x, 0, 18, dt);
      actor.root.position.lerp(actor.targetPos, smooth);

      const dxCam = actor.root.position.x - this.camera.position.x;
      const dzCam = actor.root.position.z - this.camera.position.z;
      const dyCam = actor.root.position.y + 1.4 - this.camera.position.y;
      const tooCloseInFp =
        this.appState === 'playing' &&
        this.perspective === 'first-person' &&
        dxCam * dxCam + dzCam * dzCam < 0.72 &&
        Math.abs(dyCam) < 1.25;
      actor.root.visible = !tooCloseInFp;

      // Shortest angular interpolation for yaw
      let diff = actor.targetYaw - actor.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      actor.root.rotation.y += diff * smooth;

      this.driveActorAnimation(actor, actor.speed, dt);
    }
  }

  private updateParticlesAndTracers(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _vec3A.set(0, -500, 0);
        _quatA.identity();
        _scaleVec.set(0.001, 0.001, 0.001);
        _mat4A.compose(_vec3A, _quatA, _scaleVec);
        this.particleMesh.setMatrixAt(i, _mat4A);
        continue;
      }
      p.vy -= 18 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.scale * (p.life / p.maxLife);
      _vec3A.set(p.x, p.y, p.z);
      _scaleVec.set(s, s, s);
      _quatA.identity();
      _mat4A.compose(_vec3A, _quatA, _scaleVec);
      this.particleMesh.setMatrixAt(i, _mat4A);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }

    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      const mat = t.mesh.material as THREE.MeshBasicMaterial;
      if (t.life <= 0) {
        t.mesh.visible = false;
        mat.opacity = 0;
      } else {
        mat.opacity = 0.85 * (t.life / t.maxLife);
      }
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.unbindEvents();

    if (this.builtMap) this.builtMap.dispose();
    if (this.localTpRig) this.removeRemoteActor(this.localTpRig);
    for (const actor of this.remoteActors.values()) {
      this.removeRemoteActor(actor);
    }
    this.remoteActors.clear();
    this.clearProjectiles();

    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.muzzleFlashMesh.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
    this.contactShadowGeo.dispose();
    this.contactShadowMat.dispose();
    this.contactShadowTex.dispose();
    this.projGeo.dispose();
    this.projMat.dispose();
    this.timer.dispose();
    this.disposeEnv();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
