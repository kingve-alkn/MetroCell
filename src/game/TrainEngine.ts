import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  BIOME_INFO,
  BUILDING_DEFS,
  CAR_MASS_TONS,
  CAR_TYPE_DEFS,
  CRAFT_RECIPES,
  CREW_BARKS,
  CREW_NAMES,
  ERA_LOCO_MASS_TONS,
  ERA_SPECS,
  ITEM_DEFS,
  NODE_GRADE_PCT,
  OBSTACLE_INFO,
  ROUTE_NODES,
  SERVICE_STOP_INFO,
  TRACKSIDE_EVENT_INFO,
  WEATHER_INFO,
  createInitialSaveState,
  createMarketOffers,
  eraRank,
} from './data';
import {
  AnimatedLocomotive,
  ArticulatedCharacter,
  CAR_DECK_Y,
  CAR_GAP,
  CAR_LENGTH,
  CAR_WIDTH,
  LOCO_Z,
  ParallelTrainModel,
  TRACK_GAUGE,
  GroundVehicleMesh,
  buildBuildingMesh,
  buildCharacterMesh,
  buildDerelictRailcarMesh,
  buildEnemyFortificationMesh,
  buildGroundVehicleMesh,
  buildLocomotive,
  buildMilitaryBaseMesh,
  buildParallelTrain,
  buildScavengeNodeMesh,
  buildServiceStopMesh,
  buildTrackObstacleMesh,
  buildTrackSwitchMesh,
  buildTrainCar,
  buildWastelandLandmark,
  attachPlayerFlashlightRig,
  getBuildingSlotRotation,
  getCarCenterZ,
} from './models';
import { soundEngine } from './audio';
import { saveGameToSlot } from './saveSystem';
import { ProceduralTextureSet, createProceduralTextures } from './textures';
import {
  BanditWreckChoice,
  BiomeType,
  BuildTool,
  BuildingType,
  CabTelemetry,
  CarType,
  CrewMemberData,
  EncounterType,
  EnemyVariant,
  EngineBreakdownKind,
  EngineBreakdownState,
  GameHudSnapshot,
  ItemId,
  MarketOffer,
  MissionGoal,
  NpcRole,
  ObstacleKind,
  PlacedBuilding,
  RadarBlip,
  RouteNode,
  SaveState,
  ServiceStopKind,
  SandboxSpawnKind,
  ThrottleLevel,
  TracksideEventKind,
  TrainEra,
  TurretMode,
  UpgradeProgressState,
  VehicleKind,
  WeatherType,
} from './types';

interface ActiveEnemy {
  id: string;
  kind: 'zombie' | 'bandit';
  variant: EnemyVariant;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  attackCd: number;
  fenceZapCd: number;
  hitFlash: number;
  onPlayerTrain: boolean;
  onParallelTrain: boolean;
  revealTimer?: number;
  mesh: ArticulatedCharacter;
}

interface ActiveProjectile {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  fromEnemy: boolean;
  life: number;
  mesh: THREE.Mesh;
}

interface ActiveParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  mesh: THREE.Mesh;
}

interface ScavengeNode {
  id: string;
  kind: 'wreck' | 'crate' | 'coal' | 'timber';
  x: number;
  z: number;
  loot: Partial<Record<ItemId, number>>;
  mesh: THREE.Group;
  collected: boolean;
}

interface CrewRuntime {
  data: CrewMemberData;
  mesh: ArticulatedCharacter;
  attackCd: number;
  repairAccum: number;
  walkPhase: number;
  targetX: number;
  targetZ: number;
  decisionTimer: number;
}

interface ActiveArtilleryShell {
  sx: number;
  sy: number;
  sz: number;
  tx: number;
  tz: number;
  t: number;
  duration: number;
  apex: number;
  radius: number;
  damage: number;
  isFlare?: boolean;
  mesh: THREE.Mesh;
}

interface ActiveFlare {
  x: number;
  z: number;
  y: number;
  life: number;
  maxLife: number;
  colorHex: number;
  mesh: THREE.Mesh;
}

interface ActiveCrater {
  x: number;
  z: number;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
}

interface ActiveEnemyHazard {
  x: number;
  z: number;
  life: number;
  maxLife: number;
  radius: number;
  tickCd: number;
  mesh: THREE.Mesh;
}

interface ActiveArcGrenade {
  sx: number;
  sy: number;
  sz: number;
  tx: number;
  tz: number;
  t: number;
  duration: number;
  apex: number;
  mesh: THREE.Mesh;
}

interface ActiveTracksideEvent {
  kind: TracksideEventKind;
  x: number;
  z: number;
  flarePopped: boolean;
  group: THREE.Group;
}

interface FloatingWorldText {
  x: number;
  y: number;
  z: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big?: boolean;
}

interface ActiveEnemyFort {
  id: string;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  turretCd: number;
  mesh: {
    group: THREE.Group;
    intactGroup: THREE.Group;
    ruinsGroup: THREE.Group;
    turretHead: THREE.Group;
  };
}

interface GroundVehicleRuntime {
  id: string;
  kind: VehicleKind;
  carrierCarIndex: number;
  mode: 'stowed' | 'driving' | 'parked';
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  turretYaw: number;
  hp: number;
  maxHp: number;
  fuel: number;
  maxFuel: number;
  ammo: number;
  maxAmmo: number;
  fireCd: number;
  maxFireCd: number;
  terrainDrag: 'CLEAR' | 'MUD' | 'SNOW' | 'DECK';
  barrelRecoil?: number;
  steerVis?: number;
  prevSpeed?: number;
  rutTimer?: number;
  mesh: GroundVehicleMesh;
}

interface ServiceStopRuntime {
  id: string;
  kind: ServiceStopKind;
  z: number;
  used: boolean;
  mesh: THREE.Group;
}

interface DerelictCarRuntime {
  id: string;
  carType: CarType;
  x: number;
  z: number;
  salvaged: boolean;
  mesh: THREE.Group;
}

interface MilitaryBaseRuntime {
  id: string;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  turretCd: number;
  group: THREE.Group;
  turretHead: THREE.Group;
  radarDish?: THREE.Object3D;
}

interface CraneRecoveryState {
  source: 'bandit' | 'derelict';
  derelictId?: string;
  carType: CarType;
  targetX: number;
  targetZ: number;
  elapsed: number;
  duration: number;
}

const PARALLEL_TRACK_X = 6.7;
const PIXEL_SCALE = 2.5;
const SLOT_X_VALUES = [-1, 0, 1];
const SLOT_Z_VALUES = [-3, -2, -1, 0, 1, 2, 3];
const VISION_RAY_COUNT = 72;
const VISION_HALF_ANGLE = THREE.MathUtils.degToRad(62);
const CLOSE_SENSE_RADIUS = 4.2;
const VISION_MAX_DIST = 48;

// Pre-allocated math helpers for zero-GC loop
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _deckPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -CAR_DECK_Y);
const _aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -CAR_DECK_Y);
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export class TrainEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: GameHudSnapshot) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.OrthographicCamera;
  private isSoftwareGl = false;
  private textures!: ProceduralTextureSet;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;

  // Lighting
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private locoLight!: THREE.SpotLight;
  private locoLightTarget!: THREE.Object3D;
  private cabDeckLight!: THREE.PointLight;
  private fireboxLight!: THREE.PointLight;
  private deckFloodLights: THREE.PointLight[] = [];
  private muzzleLight!: THREE.PointLight;
  private muzzleFlashIntensity = 0;
  private flareLight!: THREE.PointLight;
  private buildingGlowObjs: THREE.Object3D[] = [];
  private landmarkGlowObjs: THREE.Object3D[] = [];
  private overlayCanvas!: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D | null = null;

  // World scrolling meshes
  private groundMesh!: THREE.Mesh;
  private sleepersMesh!: THREE.InstancedMesh;
  private polesMesh!: THREE.InstancedMesh;
  private poleCrossarmsMesh!: THREE.InstancedMesh;
  private telegraphWireMat!: THREE.LineBasicMaterial;
  private telegraphWireLines: THREE.Line[] = [];
  private kmPostsMesh!: THREE.InstancedMesh;
  private kmPostZ: number[] = [];
  private tireRutGeo = new THREE.PlaneGeometry(1.75, 0.9);
  private tireRuts: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; life: number; maxLife: number }> = [];
  private envDisposables: Array<{ dispose: () => void }> = [];
  private treesMesh!: THREE.InstancedMesh;
  private treeCrownsMesh!: THREE.InstancedMesh;
  private treeUpperCrownsMesh!: THREE.InstancedMesh;
  private bushesMesh!: THREE.InstancedMesh;
  private fallenLogsMesh!: THREE.InstancedMesh;
  private groundPatchesMesh!: THREE.InstancedMesh;
  private ambientMotesMesh!: THREE.InstancedMesh;
  private ambientMotes: Array<{ x: number; y: number; z: number; vx: number; vy: number; vz: number; phase: number }> = [];
  private grassMesh!: THREE.InstancedMesh;
  private rocksMesh!: THREE.InstancedMesh;
  private weatherMesh!: THREE.InstancedMesh;
  private weatherParticles: Array<{ x: number; y: number; z: number; vx: number; vy: number }> = [];
  private weatherTimer = 46;
  private activeObstacle: { kind: ObstacleKind; z: number; mesh: THREE.Group } | null = null;
  private obstacleSpawnTimer = 44;
  private radioFeed = 'Rail radio open — monitoring Russia–Europe corridor.';
  private sleeperZ: number[] = [];
  private poleZ: number[] = [];
  private treeData: Array<{ x: number; z: number; s: number; leanX: number; leanZ: number }> = [];
  private bushData: Array<{ x: number; z: number; s: number }> = [];
  private logData: Array<{ x: number; z: number; s: number; rotY: number }> = [];
  private patchData: Array<{ x: number; z: number; sx: number; sz: number }> = [];
  private grassData: Array<{ x: number; z: number; s: number }> = [];
  private rockData: Array<{ x: number; z: number; s: number }> = [];
  private birdsEyeView = false;
  private camHeight = 27;
  private camDist = 34;
  private worldSeed = Math.floor(Math.random() * 999999) + 1;
  private worldChunks = new Map<
    string,
    {
      key: string;
      cx: number;
      cz: number;
      worldX: number;
      worldZ: number;
      group: THREE.Group;
      glowObjs: THREE.Object3D[];
      blockers: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
    }
  >();
  private landmarks: Array<{
    kind:
      | 'derailed_car'
      | 'bridge_ruin'
      | 'signal_gantry'
      | 'rubble_pile'
      | 'parked_train'
      | 'small_fort_workshop'
      | 'farmland'
      | 'yard_gantry'
      | 'ruined_building'
      | 'war_torn_zone'
      | 'overgrown_grove'
      | 'abandoned_convoy'
      | 'watch_ruin';
    group: THREE.Group;
    x: number;
    z: number;
  }> = [];
  private stationFortMesh!: THREE.Group;
  private stationFortZ = -10;
  private stationGuards: Array<{
    mesh: ArticulatedCharacter;
    localX: number;
    localZ: number;
    attackCd: number;
    phase: number;
  }> = [];
  private stationOffers: MarketOffer[] = createMarketOffers('steam');
  private stationRecruitAvailable = true;

  // Train groups
  private trainRoot = new THREE.Group();
  private locoObj: AnimatedLocomotive | null = null;
  private carObjs: Array<{ group: THREE.Group; wheels: THREE.Object3D[] }> = [];
  private buildingMeshes = new Map<string, THREE.Group>();
  private ghostMesh: THREE.Group | null = null;
  private ghostType: BuildingType | null = null;

  // Parallel train encounter & crash dynamics
  private parallelTrainGroup: ParallelTrainModel | null = null;
  private parallelTrainZ = -90;
  private parallelTargetZ = 0;
  private wreckSmokeTimer = 0;
  private banditTrainHp = 0;
  private banditTrainMaxHp = 0;
  private banditTurretCds: number[] = [1.4, 2.2];
  private banditCrashing = false;
  private banditCrashProgress = 0;
  private banditIsDreadnought = false;
  private banditGrenadeCd = 6.5;
  private banditFlareCd = 10.0;
  private banditEncounterCount = 0;
  private encounterCooldown = 0;

  // 150mm Howitzer & Enemy Fortifications
  private howitzerAiming = false;
  private howitzerShellMode: 'he' | 'flare' = 'he';
  private howitzerCooldown = 0;
  private howitzerRecoil = 0;
  private trainRecoilX = 0;
  private howitzerTargetX = 11;
  private howitzerTargetZ = 20;
  private howitzerElevDeg = 34;
  private howitzerArcLine!: THREE.Line;
  private howitzerArcPos!: THREE.BufferAttribute;
  private howitzerArcMat!: THREE.LineBasicMaterial;
  private howitzerReticleGroup!: THREE.Group;
  private howitzerReticleMat!: THREE.MeshBasicMaterial;
  private artilleryShells: ActiveArtilleryShell[] = [];
  private activeFlares: ActiveFlare[] = [];
  private craters: ActiveCrater[] = [];
  private enemyHazards: ActiveEnemyHazard[] = [];
  private enemyGrenades: ActiveArcGrenade[] = [];
  private activeTracksideEvent: ActiveTracksideEvent | null = null;
  private tracksideEventTimer = 34;
  private floatingTexts: FloatingWorldText[] = [];
  private enemyForts: ActiveEnemyFort[] = [];
  private enemyFortSpawnTimer = 26;
  private soundNoiseLevel = 0;
  private brakeSparkTimer = 0;
  private steamLeakTimer = 0;

  // WW1/WW2 Battle Car Turret Cooldowns, Recoil & Fire Modes
  private battleCarCds: Record<number, number> = {};
  private battleCarRecoils: Record<number, number> = {};

  // Route Passages (Tunnels & Steel Trestle Bridges)
  private tunnelMesh: THREE.Group | null = null;
  private bridgeMesh: THREE.Group | null = null;
  private routePassageKind: 'none' | 'tunnel' | 'bridge' = 'none';
  private routePassageZ = -999;
  private routePassageTimer = 38;
  private tunnelDim = 0;
  private inTunnel = false;
  private onBridge = false;
  private victoryShownForLoop = 0;
  private victoryTriggerPending = false;

  // Timed Era Upgrades & Engine Age / Breakdowns
  private upgradeProgress: UpgradeProgressState | null = null;
  private upgradeSparkTimer = 0;
  private breakdown: EngineBreakdownState | null = null;
  private breakdownCheckTimer = 26;
  private engineCondition = 100;
  private engineAgeKm = 0;

  // Off-Track Exploration, Vehicles, Loading Ramps, Cranes & Military Bases
  private vehicles: GroundVehicleRuntime[] = [];
  private deployedRamps: Set<number> = new Set();
  private derelictCars: DerelictCarRuntime[] = [];
  private derelictSpawnTimer = 38;
  private militaryBases: MilitaryBaseRuntime[] = [];
  private militaryBaseSpawnTimer = 28;
  private craneRecovery: CraneRecoveryState | null = null;
  private craneSparkTimer = 0;

  // Weight / Grade / Slip / Slack & Per-Car Suspension Recoil
  private currentGradePct = 0.4;
  private wheelSlipActive = false;
  private wheelSlipTimer = 0;
  private slackJolt = 0;
  private carRecoilRoll: number[] = [];
  private carRecoilRollVel: number[] = [];
  private carRecoilPitch: number[] = [];
  private serviceStops: ServiceStopRuntime[] = [];
  private serviceStopSpawnTimer = 22;
  private trackSwitches: THREE.Group[] = [];
  private trackSwitchSpawnTimer = 18;
  private tankLowFuelWarned = false;
  private tankDeckWarnCd = 0;

  // Secret Sandbox / Creative Mode
  private sandboxUnlocked = false;
  private sandboxMode = false;
  private sandboxGodMode = true;
  private sandboxInfiniteResources = true;
  private sandboxTimeFrozen = false;
  private secretBuffer = '';

  // Entities
  private playerMesh!: ArticulatedCharacter;
  private crewRuntimes: CrewRuntime[] = [];
  private enemies: ActiveEnemy[] = [];
  private projectiles: ActiveProjectile[] = [];
  private particles: ActiveParticle[] = [];
  private scavengeNodes: ScavengeNode[] = [];

  // Shared geometries/materials for projectiles, shells & particles
  private projGeo = new THREE.BoxGeometry(0.08, 0.08, 1.35);
  private projPlayerMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private projEnemyMat = new THREE.MeshBasicMaterial({
    color: 0xff5a4a,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private shellGeo = new THREE.SphereGeometry(0.24, 8, 8);
  private shellMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf97316,
    emissiveIntensity: 2.2,
    metalness: 0.7,
    roughness: 0.25,
  });
  private flareShellMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  private craterGeo = new THREE.RingGeometry(0.7, 2.3, 18);
  private hazardGeo = new THREE.CircleGeometry(1.9, 16);
  private grenadeGeo = new THREE.SphereGeometry(0.18, 6, 6);
  private grenadeMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  private partGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);

  // Game state
  private phase: 'title' | 'playing' | 'paused' | 'gameover' = 'title';
  private gameOverReason = '';
  private state: SaveState = createInitialSaveState();
  private currentSpeed = 0;
  private worldScrollZ = 0;
  private stoppedDuration = 0;
  private threatLevel = 0;
  private enemySpawnTimer = 0;
  private encounterTimer = 38;
  private encounterType: EncounterType = 'none';
  private encounterTimeRemaining = 0;
  private marketOffers: MarketOffer[] = [];
  private recruitAvailable = false;
  private outrunTimer = 0;
  private autoSaveTimer = 0;
  private smokeTimer = 0;

  // Driver Cab manual telemetry & switches
  private throttlePct = 33;
  private brakeEngaged = false;
  private headlightOn = true;
  private floodlightsOn = true;
  private boilerPressureBar = 8.4;
  private engineTempC = 64;
  private voltageV = 24;
  private brakePipeBar = 5.0;

  // Player runtime
  private playerAttackCd = 0;
  private playerWalkPhase = 0;
  private playerSwingAnim = 0;
  private playerHitFlash = 0;
  private playerAimAngle = 0;
  private flashlightOn = true;
  private playerFlashlight!: THREE.SpotLight;
  private playerFlashlightTarget!: THREE.Object3D;
  private playerFlashlightRig: {
    rig: THREE.Group;
    haloMat: THREE.SpriteMaterial;
    beamMat: THREE.MeshBasicMaterial;
  } | null = null;

  // Gun Aim Line & Zomboid Vision / LOS System
  private aimLineMesh!: THREE.Mesh;
  private aimLineMat!: THREE.MeshBasicMaterial;
  private aimSpreadLeft!: THREE.Mesh;
  private aimSpreadRight!: THREE.Mesh;
  private aimSpreadMat!: THREE.MeshBasicMaterial;
  private aimTipDot!: THREE.Mesh;
  private aimTipMat!: THREE.MeshBasicMaterial;
  private visionVeilMesh!: THREE.Mesh;
  private visionVeilMat!: THREE.MeshBasicMaterial;
  private visionVeilPos!: THREE.BufferAttribute;
  private losBlockers: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  private activeConeRange = 24;

  // Mobile / iPad Virtual Twin-Stick Input
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualAimActive = false;
  private virtualAimMag = 0.6;
  private virtualFire = false;
  private virtualAimAngle = 0;
  private usingMouseAim = false;

  // Build mode
  private buildActive = false;
  private buildTool: BuildTool = 'place';
  private buildType: BuildingType = 'barricade_wood';
  private movingBuildingId: string | null = null;
  private lastHoverKey = '';
  private buildGridGroup = new THREE.Group();
  private buildGridGeo = new THREE.PlaneGeometry(1.48, 1.32);
  private buildGridTiles: Array<{
    carIndex: number;
    slotX: number;
    slotZ: number;
    mat: THREE.MeshBasicMaterial;
  }> = [];
  private hoveredSlot: {
    carIndex: number;
    slotX: number;
    slotZ: number;
    valid: boolean;
    reason?: string;
  } | null = null;

  // Camera & Feel
  private frustumSize = 17;
  private userZoomOffset = 0;
  private pinchStartDist = 0;
  private pinchStartZoom = 0;
  private camYaw = Math.PI / 4; // Isometric diagonal angle
  private camTargetYaw = Math.PI / 4;
  private camFocus = new THREE.Vector3(0, 1.5, -8);
  private camShake = 0;
  private hitstopTimer = 0;
  private titlePanTime = 0;

  // Input
  private heldKeys = new Set<string>();
  private pointerNdc = new THREE.Vector2(0, 0);
  private pointerDown = false;
  private raycaster = new THREE.Raycaster();

  // Loop
  private frameId = 0;
  private lastTime = performance.now();
  private hudSyncAccum = 0;
  private notifSeq = 1;
  private notifications: Array<{
    id: number;
    text: string;
    tone: 'info' | 'warn' | 'danger' | 'good';
    ttl: number;
  }> = [];
  private disposed = false;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: GameHudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    this.initRenderer();
    this.initScene();
    this.initEnvironment();
    this.rebuildTrainMeshes();
    this.rebuildBuildings();
    this.rebuildCrew();
    this.initPlayerMesh();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.pushHudSnapshot();
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private initRenderer() {
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = this.isSoftwareGl ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(
      Math.max(320, Math.floor(w / PIXEL_SCALE)),
      Math.max(180, Math.floor(h / PIXEL_SCALE)),
      false,
    );
    this.renderer.domElement.className = 'pixel-canvas w-full h-full block';
    this.container.appendChild(this.renderer.domElement);

    this.textures = createProceduralTextures(1);
  }

  private createWastelandEnvTexture(): THREE.Texture {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();

    // Gradient sky dome: cool slate overcast zenith -> warm amber-dusk horizon -> dark scorched earth
    const skyGeo = new THREE.SphereGeometry(20, 24, 16);
    const pos = skyGeo.attributes.position;
    const colors: number[] = [];
    const zenith = new THREE.Color(0x2d3b4f);
    const mid = new THREE.Color(0x4b4e54);
    const horizon = new THREE.Color(0xc47b42);
    const ground = new THREE.Color(0x211b16);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 20;
      if (y > 0.25) {
        tmp.copy(mid).lerp(zenith, Math.min(1, (y - 0.25) / 0.75));
      } else if (y >= 0) {
        tmp.copy(horizon).lerp(mid, y / 0.25);
      } else {
        tmp.copy(horizon).lerp(ground, Math.min(1, Math.abs(y) / 0.35));
      }
      colors.push(tmp.r, tmp.g, tmp.b);
    }
    skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(skyGeo, skyMat));

    // Soft dusk sun bounce panel for warm specular glints on weathered steel rails & armor
    const sunGeo = new THREE.SphereGeometry(2.4, 12, 8);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffc784 });
    const sunDisc = new THREE.Mesh(sunGeo, sunMat);
    sunDisc.position.set(12, 6, 10);
    envScene.add(sunDisc);

    // Subtle cool overcast bounce panel opposite sun
    const coolGeo = new THREE.SphereGeometry(3.2, 10, 8);
    const coolMat = new THREE.MeshBasicMaterial({ color: 0x6f8fb8 });
    const coolDisc = new THREE.Mesh(coolGeo, coolMat);
    coolDisc.position.set(-14, 9, -8);
    envScene.add(coolDisc);

    const envRT = pmrem.fromScene(envScene, 0.06);
    skyGeo.dispose();
    skyMat.dispose();
    sunGeo.dispose();
    sunMat.dispose();
    coolGeo.dispose();
    coolMat.dispose();
    pmrem.dispose();
    this.envDisposables.push(envRT);
    return envRT.texture;
  }

  private initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1f2226);
    this.scene.fog = new THREE.FogExp2(0x1f2226, 0.015);

    this.scene.environment = this.createWastelandEnvTexture();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const aspect = w / h;
    this.camera = new THREE.OrthographicCamera(
      (-this.frustumSize * aspect) / 2,
      (this.frustumSize * aspect) / 2,
      this.frustumSize / 2,
      -this.frustumSize / 2,
      -60,
      180,
    );

    // Three-point warm-vs-cool wasteland lighting
    this.hemiLight = new THREE.HemisphereLight(0x88a4c8, 0x3b2d22, 0.7);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffd49e, 1.9);
    this.keyLight.position.set(22, 34, 18);
    this.keyLight.castShadow = !this.isSoftwareGl;
    const shadowRes = this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 95;
    const d = 30;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.keyLight.shadow.radius = 2.2;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x6e98cc, 0.52);
    this.rimLight.position.set(-20, 14, -22);
    this.scene.add(this.rimLight);

    // Locomotive forward spotlight
    this.locoLightTarget = new THREE.Object3D();
    this.locoLightTarget.position.set(0, 0, 35);
    this.scene.add(this.locoLightTarget);
    this.locoLight = new THREE.SpotLight(0xffe4a0, 55, 68, Math.PI / 4.6, 0.55, 1.3);
    this.locoLight.position.set(0, 3.0, 9.8);
    this.locoLight.target = this.locoLightTarget;
    this.scene.add(this.locoLight);

    // Warm cabin/deck helium point light, firebox under-glow & pooled floodlight point lights
    this.cabDeckLight = new THREE.PointLight(0xffb86c, 4.0, 18, 1.35);
    this.cabDeckLight.position.set(0, 3.2, getCarCenterZ(0));
    this.trainRoot.add(this.cabDeckLight);

    this.fireboxLight = new THREE.PointLight(0xff6b24, 3.2, 11, 1.6);
    this.fireboxLight.position.set(0, 1.15, LOCO_Z - 3.6);
    this.trainRoot.add(this.fireboxLight);

    for (let i = 0; i < 4; i++) {
      const fl = new THREE.PointLight(0xfef08a, 0, 20, 1.3);
      fl.userData.assigned = false;
      this.trainRoot.add(fl);
      this.deckFloodLights.push(fl);
    }

    // Pooled dynamic muzzle flash light & bright helium illumination flare light
    this.muzzleLight = new THREE.PointLight(0xffd27d, 0, 22, 1.8);
    this.scene.add(this.muzzleLight);
    this.flareLight = new THREE.PointLight(0xfef9c3, 0, 44, 1.05);
    this.scene.add(this.flareLight);

    // Lightweight diegetic 2D overlay canvas (damage numbers, HP bars, crew speech bubbles)
    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.style.position = 'absolute';
    this.overlayCanvas.style.inset = '0';
    this.overlayCanvas.style.width = '100%';
    this.overlayCanvas.style.height = '100%';
    this.overlayCanvas.style.pointerEvents = 'none';
    this.overlayCanvas.style.zIndex = '5';
    this.container.appendChild(this.overlayCanvas);
    this.overlayCtx = this.overlayCanvas.getContext('2d');
    const ow = this.container.clientWidth || window.innerWidth;
    const oh = this.container.clientHeight || window.innerHeight;
    this.overlayCanvas.width = ow;
    this.overlayCanvas.height = oh;

    this.buildGridGroup.visible = false;
    this.trainRoot.add(this.buildGridGroup);
    this.scene.add(this.trainRoot);

    if (!this.isSoftwareGl) {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const pw = Math.max(320, Math.floor(w / PIXEL_SCALE));
      const ph = Math.max(180, Math.floor(h / PIXEL_SCALE));
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(pw, ph), 0.5, 0.62, 0.72);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    }
  }

  private initEnvironment() {
    // Tactile wasteland ground with matching bump map (weather-reactive in updateAtmosphereLighting)
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.wastelandGround,
      bumpMap: this.textures.wastelandGroundBump,
      bumpScale: 0.09,
      roughness: 0.95,
      metalness: 0.02,
    });
    this.groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(440, 440), groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = 0;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);
    this.envDisposables.push(this.groundMesh.geometry, groundMat);

    // Raised beveled gravel ballast embankments for both wider-gauge tracks
    const ballastMat = new THREE.MeshStandardMaterial({
      map: this.textures.ballastTex,
      bumpMap: this.textures.ballastBump,
      bumpScale: 0.08,
      roughness: 0.94,
      metalness: 0.04,
    });
    const slopeGeo = new THREE.PlaneGeometry(1.1, 220);
    const topDeckGeo = new THREE.PlaneGeometry(4.4, 220);
    const railWebMat = new THREE.MeshStandardMaterial({
      color: 0x4b3c32,
      metalness: 0.52,
      roughness: 0.8,
    });
    const railHeadMat = new THREE.MeshStandardMaterial({
      color: 0xd0d8e2,
      metalness: 0.94,
      roughness: 0.16,
    });
    const railWebGeo = new THREE.BoxGeometry(0.16, 0.12, 220);
    const railHeadGeo = new THREE.BoxGeometry(0.11, 0.045, 220);
    this.envDisposables.push(ballastMat, slopeGeo, topDeckGeo, railWebMat, railHeadMat, railWebGeo, railHeadGeo);

    [0, PARALLEL_TRACK_X].forEach((tx) => {
      // Top flat gravel crown
      const bedTop = new THREE.Mesh(topDeckGeo, ballastMat);
      bedTop.rotation.x = -Math.PI / 2;
      bedTop.position.set(tx, 0.055, -10);
      bedTop.receiveShadow = true;
      this.scene.add(bedTop);

      // Sloped beveled embankment shoulders (-X and +X)
      const leftSlope = new THREE.Mesh(slopeGeo, ballastMat);
      leftSlope.rotation.x = -Math.PI / 2;
      leftSlope.rotation.y = -0.055;
      leftSlope.position.set(tx - 2.72, 0.025, -10);
      leftSlope.receiveShadow = true;
      this.scene.add(leftSlope);

      const rightSlope = new THREE.Mesh(slopeGeo, ballastMat);
      rightSlope.rotation.x = -Math.PI / 2;
      rightSlope.rotation.y = 0.055;
      rightSlope.position.set(tx + 2.72, 0.025, -10);
      rightSlope.receiveShadow = true;
      this.scene.add(rightSlope);

      // Two-part steel rails: darker rusted web + shiny worn rail-head crown
      [-TRACK_GAUGE / 2, TRACK_GAUGE / 2].forEach((rx) => {
        const railWeb = new THREE.Mesh(railWebGeo, railWebMat);
        railWeb.position.set(tx + rx, 0.115, -10);
        railWeb.receiveShadow = true;
        this.scene.add(railWeb);

        const railHead = new THREE.Mesh(railHeadGeo, railHeadMat);
        railHead.position.set(tx + rx, 0.185, -10);
        this.scene.add(railHead);
      });
    });

    // Instanced wooden sleepers sitting proud on the raised ballast crown
    const sleeperCount = 160;
    const sleeperGeo = new THREE.BoxGeometry(4.0, 0.08, 0.36);
    const sleeperMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodDeck,
      bumpMap: this.textures.woodDeckBump,
      bumpScale: 0.045,
      color: 0x4b3828,
      roughness: 0.9,
    });
    this.sleepersMesh = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount);
    this.sleepersMesh.frustumCulled = false;
    this.sleepersMesh.receiveShadow = true;
    for (let i = 0; i < sleeperCount; i++) {
      const trackIdx = i % 2;
      const z = -95 + Math.floor(i / 2) * 2.2;
      this.sleeperZ.push(z);
      _dummy.position.set(trackIdx === 0 ? 0 : PARALLEL_TRACK_X, 0.072, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.sleepersMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sleepersMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.sleepersMesh);
    this.envDisposables.push(sleeperGeo, sleeperMat);

    // Instanced telegraph poles + crossarms along the wasteland track
    const poleCount = 14;
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 6.2, 7);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x4d3a2c, roughness: 0.88 });
    this.polesMesh = new THREE.InstancedMesh(poleGeo, poleMat, poleCount);
    this.polesMesh.frustumCulled = false;
    this.polesMesh.castShadow = !this.isSoftwareGl;

    const armGeo = new THREE.BoxGeometry(1.75, 0.1, 0.12);
    this.poleCrossarmsMesh = new THREE.InstancedMesh(armGeo, poleMat, poleCount);
    this.poleCrossarmsMesh.frustumCulled = false;
    this.poleCrossarmsMesh.castShadow = !this.isSoftwareGl;

    for (let i = 0; i < poleCount; i++) {
      const z = -95 + i * 14;
      this.poleZ.push(z);
      _dummy.position.set(-6.4, 3.1, z);
      _dummy.rotation.set(0, 0, 0.04);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.polesMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(-6.2, 5.55, z);
      _dummy.rotation.set(0, 0, 0.04);
      _dummy.updateMatrix();
      this.poleCrossarmsMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.polesMesh.instanceMatrix.needsUpdate = true;
    this.poleCrossarmsMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.polesMesh);
    this.scene.add(this.poleCrossarmsMesh);

    // Sagging catenary telegraph wires spanning between consecutive poles
    this.telegraphWireMat = new THREE.LineBasicMaterial({
      color: 0x20242a,
      transparent: true,
      opacity: 0.68,
    });
    const wireOffsets = [-0.68, 0, 0.68];
    const segs = 6;
    for (let i = 0; i < poleCount; i++) {
      for (const ox of wireOffsets) {
        const pts: THREE.Vector3[] = [];
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const sag = Math.sin(t * Math.PI) * 0.68;
          pts.push(new THREE.Vector3(-6.2 + ox, 5.52 - sag, t * 14));
        }
        const wGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const line = new THREE.Line(wGeo, this.telegraphWireMat);
        line.position.z = this.poleZ[i];
        line.frustumCulled = false;
        this.scene.add(line);
        this.telegraphWireLines.push(line);
        this.envDisposables.push(wGeo);
      }
    }
    this.envDisposables.push(poleGeo, poleMat, armGeo, this.telegraphWireMat);

    // Scrolling concrete trackside kilometer marker posts along +X shoulder
    const kmCount = 10;
    const kmGeo = new THREE.BoxGeometry(0.14, 1.05, 0.24);
    const kmMat = new THREE.MeshStandardMaterial({ color: 0xd1ccc0, roughness: 0.85 });
    this.kmPostsMesh = new THREE.InstancedMesh(kmGeo, kmMat, kmCount);
    this.kmPostsMesh.frustumCulled = false;
    this.kmPostsMesh.castShadow = !this.isSoftwareGl;
    for (let i = 0; i < kmCount; i++) {
      const z = -85 + i * 20;
      this.kmPostZ.push(z);
      _dummy.position.set(3.45, 0.5, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.kmPostsMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.kmPostsMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.kmPostsMesh);
    this.envDisposables.push(kmGeo, kmMat);

    // Natural forest & biome grove centers across the full ±100m explorable map
    const groveCenters: Array<{ x: number; z: number; r: number; kind: 'forest' | 'moss' | 'scorch' }> = [
      { x: -24, z: -64, r: 16, kind: 'forest' },
      { x: -56, z: -28, r: 20, kind: 'forest' },
      { x: -34, z: 24, r: 17, kind: 'moss' },
      { x: -72, z: 54, r: 22, kind: 'forest' },
      { x: -22, z: 72, r: 14, kind: 'forest' },
      { x: 26, z: -56, r: 18, kind: 'forest' },
      { x: 58, z: -18, r: 21, kind: 'forest' },
      { x: 30, z: 34, r: 16, kind: 'moss' },
      { x: 74, z: 62, r: 22, kind: 'forest' },
      { x: 42, z: -80, r: 16, kind: 'moss' },
      { x: -64, z: -72, r: 17, kind: 'scorch' },
      { x: 66, z: 20, r: 18, kind: 'scorch' },
      { x: -42, z: -4, r: 15, kind: 'moss' },
      { x: 22, z: -2, r: 14, kind: 'forest' },
    ];

    // Instanced ground biome patches (mossy forest floors, scorched clearings, olive meadows)
    const patchCount = 44;
    const patchGeo = new THREE.CircleGeometry(1, 14);
    patchGeo.rotateX(-Math.PI / 2);
    const patchMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.98,
      metalness: 0,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.groundPatchesMesh = new THREE.InstancedMesh(patchGeo, patchMat, patchCount);
    this.groundPatchesMesh.frustumCulled = false;
    this.groundPatchesMesh.receiveShadow = true;
    for (let i = 0; i < patchCount; i++) {
      let x = 0;
      let z = 0;
      let kind: 'forest' | 'moss' | 'scorch' = 'moss';
      if (i < groveCenters.length) {
        x = groveCenters[i].x;
        z = groveCenters[i].z;
        kind = groveCenters[i].kind;
      } else {
        const side = i % 2 === 0 ? -1 : 1;
        x = side === -1 ? -14 - Math.random() * 82 : 16 + Math.random() * 82;
        z = -95 + Math.random() * 190;
        kind = i % 4 === 0 ? 'scorch' : i % 2 === 0 ? 'forest' : 'moss';
      }
      const sx = 6.5 + Math.random() * 10.5;
      const sz = 6.5 + Math.random() * 11.5;
      this.patchData.push({ x, z, sx, sz });
      _dummy.position.set(x, 0.014, z);
      _dummy.rotation.set(0, Math.random() * Math.PI, 0);
      _dummy.scale.set(sx, 1, sz);
      _dummy.updateMatrix();
      this.groundPatchesMesh.setMatrixAt(i, _dummy.matrix);
      if (kind === 'scorch') {
        _color.setHex(0x1f1914);
      } else if (kind === 'forest') {
        _color.setHex(0x283619);
      } else {
        _color.setHex(0x364d1f);
      }
      this.groundPatchesMesh.setColorAt(i, _color);
    }
    this.groundPatchesMesh.instanceMatrix.needsUpdate = true;
    if (this.groundPatchesMesh.instanceColor) this.groundPatchesMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.groundPatchesMesh);
    this.envDisposables.push(patchGeo, patchMat);

    // Dense instanced overgrown grass & wild reeds across the entire wide map (±100m)
    const grassCount = 620;
    const grassGeo = new THREE.ConeGeometry(0.34, 0.58, 4);
    const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
    this.grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    this.grassMesh.frustumCulled = false;
    for (let i = 0; i < grassCount; i++) {
      let x = 0;
      let z = 0;
      if (i < 160) {
        // Trackside & between parallel wider-gauge tracks
        const band = i % 3;
        x =
          band === 0
            ? -2.9 - Math.random() * 18
            : band === 1
              ? 2.6 + Math.random() * 1.45
              : 9.6 + Math.random() * 20;
        z = -95 + Math.random() * 190;
      } else if (i < 420) {
        // Clustered around overgrown & forest groves
        const gc = groveCenters[i % groveCenters.length];
        const a = Math.random() * Math.PI * 2;
        const dist = Math.sqrt(Math.random()) * gc.r * 1.05;
        x = gc.x + Math.cos(a) * dist;
        z = gc.z + Math.sin(a) * dist;
        if (x > -5.5 && x < 10.2) x += x < 2 ? -8 : 10;
      } else {
        const side = i % 2 === 0 ? -1 : 1;
        x = side === -1 ? -8 - Math.random() * 94 : 11 + Math.random() * 94;
        z = -95 + Math.random() * 190;
      }
      z = ((z + 95) % 190 + 190) % 190 - 95;
      const s = 0.65 + Math.random() * 1.05;
      this.grassData.push({ x, z, s });
      _dummy.position.set(x, 0.24 * s, z);
      _dummy.rotation.set(0, Math.random() * Math.PI, 0);
      _dummy.scale.set(s * 1.1, s, s * 1.1);
      _dummy.updateMatrix();
      this.grassMesh.setMatrixAt(i, _dummy.matrix);
      if (i % 9 === 0) {
        _color.setHSL(0.11 + Math.random() * 0.04, 0.42, 0.34 + Math.random() * 0.1); // dry golden reed
      } else {
        _color.setHSL(0.24 + Math.random() * 0.09, 0.38, 0.22 + Math.random() * 0.14);
      }
      this.grassMesh.setColorAt(i, _color);
    }
    this.grassMesh.instanceMatrix.needsUpdate = true;
    if (this.grassMesh.instanceColor) this.grassMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.grassMesh);
    this.envDisposables.push(grassGeo, grassMat);

    // Instanced leafy shrubs / overgrown bush clusters
    const bushCount = 170;
    const bushGeo = new THREE.DodecahedronGeometry(0.85, 0);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    this.bushesMesh = new THREE.InstancedMesh(bushGeo, bushMat, bushCount);
    this.bushesMesh.frustumCulled = false;
    this.bushesMesh.castShadow = !this.isSoftwareGl;
    for (let i = 0; i < bushCount; i++) {
      let x = 0;
      let z = 0;
      if (i < 120) {
        const gc = groveCenters[i % groveCenters.length];
        const a = Math.random() * Math.PI * 2;
        const dist = 2 + Math.sqrt(Math.random()) * gc.r * 1.05;
        x = gc.x + Math.cos(a) * dist;
        z = gc.z + Math.sin(a) * dist;
      } else {
        const side = i % 2 === 0 ? -1 : 1;
        x = side === -1 ? -8.5 - Math.random() * 88 : 11.8 + Math.random() * 88;
        z = -95 + Math.random() * 190;
      }
      if (x > -7.2 && x < 11.2) x += x < 2 ? -8 : 10;
      z = ((z + 95) % 190 + 190) % 190 - 95;
      const s = 0.65 + Math.random() * 0.95;
      this.bushData.push({ x, z, s });
      _dummy.position.set(x, 0.42 * s, z);
      _dummy.rotation.set(0, Math.random() * Math.PI, 0);
      _dummy.scale.set(s * 1.25, s * 0.72, s * 1.15);
      _dummy.updateMatrix();
      this.bushesMesh.setMatrixAt(i, _dummy.matrix);
      if (i % 6 === 0) {
        _color.setHSL(0.08 + Math.random() * 0.03, 0.42, 0.25 + Math.random() * 0.08);
      } else {
        _color.setHSL(0.26 + Math.random() * 0.07, 0.36, 0.21 + Math.random() * 0.11);
      }
      this.bushesMesh.setColorAt(i, _color);
    }
    this.bushesMesh.instanceMatrix.needsUpdate = true;
    if (this.bushesMesh.instanceColor) this.bushesMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.bushesMesh);
    this.envDisposables.push(bushGeo, bushMat);

    // Dense clustered pine forests with TWO-TIER sculptural crowns across ±102m
    const treeCount = 210;
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 2.5, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x453528, roughness: 0.94 });
    this.treesMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    this.treesMesh.frustumCulled = false;

    const crownGeo = new THREE.ConeGeometry(1.55, 3.3, 6);
    const upperCrownGeo = new THREE.ConeGeometry(1.05, 2.7, 6);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
    this.treeCrownsMesh = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    this.treeCrownsMesh.frustumCulled = false;
    this.treeCrownsMesh.castShadow = !this.isSoftwareGl;

    this.treeUpperCrownsMesh = new THREE.InstancedMesh(upperCrownGeo, crownMat, treeCount);
    this.treeUpperCrownsMesh.frustumCulled = false;
    this.treeUpperCrownsMesh.castShadow = !this.isSoftwareGl;

    for (let i = 0; i < treeCount; i++) {
      let x = 0;
      let z = 0;
      if (i < 160) {
        // Dense natural forest groves
        const gc = groveCenters[i % groveCenters.length];
        const a = Math.random() * Math.PI * 2;
        const dist = Math.sqrt(Math.random()) * gc.r;
        x = gc.x + Math.cos(a) * dist;
        z = gc.z + Math.sin(a) * dist;
      } else {
        // Scattered lone pines framing the horizon & tracks
        const side = i % 2 === 0 ? -1 : 1;
        x = side === -1 ? -9.5 - Math.random() * 90 : 12.8 + Math.random() * 90;
        z = -95 + Math.random() * 190;
      }
      if (x > -8.6 && x < 12.0) x += x < 2 ? -9.5 : 12;
      z = ((z + 95) % 190 + 190) % 190 - 95;
      const s = 0.72 + Math.random() * 1.05;
      const leanX = (Math.random() - 0.5) * 0.08;
      const leanZ = (Math.random() - 0.5) * 0.08;
      this.treeData.push({ x, z, s, leanX, leanZ });

      _dummy.position.set(x, 1.15 * s, z);
      _dummy.rotation.set(leanX, i * 0.7, leanZ);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.treesMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(x + leanZ * 1.2, 3.0 * s, z - leanX * 1.2);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.treeCrownsMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(x + leanZ * 2.2, 4.75 * s, z - leanX * 2.2);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.treeUpperCrownsMesh.setMatrixAt(i, _dummy.matrix);

      // Rich palette: deep boreal pine, mossy spruce, occasional autumn rust birch
      if (i % 5 === 0) {
        _color.setHSL(0.08 + Math.random() * 0.02, 0.46, 0.28 + Math.random() * 0.09);
      } else if (i % 3 === 0) {
        _color.setHSL(0.32 + Math.random() * 0.04, 0.3, 0.17 + Math.random() * 0.07);
      } else {
        _color.setHSL(0.26 + Math.random() * 0.05, 0.35, 0.21 + Math.random() * 0.09);
      }
      this.treeCrownsMesh.setColorAt(i, _color);
      _color.offsetHSL(0, 0.03, 0.05); // slightly sunlit upper tier!
      this.treeUpperCrownsMesh.setColorAt(i, _color);
    }
    this.treesMesh.instanceMatrix.needsUpdate = true;
    this.treeCrownsMesh.instanceMatrix.needsUpdate = true;
    this.treeUpperCrownsMesh.instanceMatrix.needsUpdate = true;
    if (this.treeCrownsMesh.instanceColor) this.treeCrownsMesh.instanceColor.needsUpdate = true;
    if (this.treeUpperCrownsMesh.instanceColor) this.treeUpperCrownsMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.treesMesh, this.treeCrownsMesh, this.treeUpperCrownsMesh);
    this.envDisposables.push(trunkGeo, trunkMat, crownGeo, upperCrownGeo, crownMat);

    // Instanced mossy fallen logs inside forest groves
    const logCount = 34;
    const logGeo = new THREE.CylinderGeometry(0.22, 0.28, 3.6, 6);
    const logMat = new THREE.MeshStandardMaterial({ color: 0x3f3422, roughness: 0.96 });
    this.fallenLogsMesh = new THREE.InstancedMesh(logGeo, logMat, logCount);
    this.fallenLogsMesh.frustumCulled = false;
    this.fallenLogsMesh.castShadow = !this.isSoftwareGl;
    for (let i = 0; i < logCount; i++) {
      const gc = groveCenters[i % groveCenters.length];
      const a = Math.random() * Math.PI * 2;
      const dist = 2 + Math.random() * (gc.r * 0.8);
      let x = gc.x + Math.cos(a) * dist;
      const z = ((gc.z + Math.sin(a) * dist + 95) % 190 + 190) % 190 - 95;
      if (x > -8 && x < 11.5) x += x < 2 ? -9 : 11;
      const s = 0.75 + Math.random() * 0.7;
      const rotY = Math.random() * Math.PI;
      this.logData.push({ x, z, s, rotY });
      _dummy.position.set(x, 0.18 * s, z);
      _dummy.rotation.set(0, rotY, Math.PI / 2);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.fallenLogsMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.fallenLogsMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.fallenLogsMesh);
    this.envDisposables.push(logGeo, logMat);

    // Instanced wasteland boulders spread across full ±100m map
    const rockCount = 110;
    const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x4b4742, roughness: 0.94 });
    this.rocksMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    this.rocksMesh.frustumCulled = false;
    for (let i = 0; i < rockCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side === -1 ? -7.2 - Math.random() * 92 : 10.8 + Math.random() * 92;
      const z = -95 + Math.random() * 190;
      const s = 0.48 + Math.random() * 1.45;
      this.rockData.push({ x, z, s });
      _dummy.position.set(x, s * 0.42, z);
      _dummy.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      _dummy.scale.set(s, s * 0.7, s);
      _dummy.updateMatrix();
      this.rocksMesh.setMatrixAt(i, _dummy.matrix);
      _color.setHSL(0.08, 0.06, 0.24 + Math.random() * 0.1);
      this.rocksMesh.setColorAt(i, _color);
    }
    this.rocksMesh.instanceMatrix.needsUpdate = true;
    if (this.rocksMesh.instanceColor) this.rocksMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.rocksMesh);
    this.envDisposables.push(rockGeo, rockMat);

    // Ambient drifting dust motes / forest pollen / ash embers across the air
    const moteCount = 90;
    const moteGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const moteMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.ambientMotesMesh = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    this.ambientMotesMesh.frustumCulled = false;
    for (let i = 0; i < moteCount; i++) {
      this.ambientMotes.push({
        x: (Math.random() - 0.5) * 62,
        y: 0.6 + Math.random() * 7.5,
        z: (Math.random() - 0.5) * 62,
        vx: (Math.random() - 0.5) * 0.65,
        vy: 0.12 + Math.random() * 0.28,
        vz: (Math.random() - 0.5) * 0.55,
        phase: Math.random() * Math.PI * 2,
      });
    }
    this.scene.add(this.ambientMotesMesh);
    this.envDisposables.push(moteGeo, moteMat);

    // Rich Metro Exodus scrolling landmarks covering BOTH trackside AND deep off-track exploration zones!
    const landmarkSpecs: Array<{
      kind:
        | 'derailed_car'
        | 'bridge_ruin'
        | 'signal_gantry'
        | 'rubble_pile'
        | 'parked_train'
        | 'small_fort_workshop'
        | 'farmland'
        | 'yard_gantry'
        | 'ruined_building'
        | 'war_torn_zone'
        | 'overgrown_grove'
        | 'abandoned_convoy'
        | 'watch_ruin';
      x: number;
      z: number;
    }> = [
      // Trackside rail corridor
      { kind: 'signal_gantry', x: -3.6, z: -20 },
      { kind: 'derailed_car', x: -12.5, z: -48 },
      { kind: 'bridge_ruin', x: 15.5, z: -65 },
      { kind: 'signal_gantry', x: -3.6, z: 32 },
      { kind: 'derailed_car', x: 13.8, z: 18 },
      { kind: 'bridge_ruin', x: -16.5, z: 65 },
      { kind: 'rubble_pile', x: -8.5, z: -12 },
      { kind: 'rubble_pile', x: 12.2, z: -38 },
      { kind: 'rubble_pile', x: -13.5, z: 42 },
      { kind: 'rubble_pile', x: 11.8, z: 72 },
      { kind: 'parked_train', x: -10.5, z: -25 },
      { kind: 'parked_train', x: 12.2, z: 45 },
      { kind: 'yard_gantry', x: 12.6, z: -16 },
      { kind: 'small_fort_workshop', x: -10.8, z: 10 },
      { kind: 'farmland', x: -14.6, z: -4 },
      { kind: 'farmland', x: 17.2, z: -44 },
    ];
    for (const spec of landmarkSpecs) {
      const group = buildWastelandLandmark(spec.kind, this.textures);
      group.position.set(spec.x, 0, spec.z);
      this.scene.add(group);
      this.landmarks.push({ kind: spec.kind, group, x: spec.x, z: spec.z });
      group.traverse((child) => {
        if (child.userData.isGlow) this.landmarkGlowObjs.push(child);
      });
    }

    // Fortified Railway Station complex (fixed world-space position; scrolls past as train moves!)
    this.stationFortMesh = buildWastelandLandmark('station_fortress', this.textures);
    this.stationFortMesh.position.set(-8.8, 0, -10);
    this.stationFortMesh.visible = false;
    this.scene.add(this.stationFortMesh);
    this.stationFortMesh.traverse((child) => {
      if (child.userData.isGlow) this.landmarkGlowObjs.push(child);
    });
    this.buildRoutePassageMeshes();

    // Garrison NPCs guarding the Station Fortress perimeter & gate
    const guardSpecs = [
      { localX: -4.1, localZ: -4.2, shirtColor: '#0284c7', phase: 0 },
      { localX: -4.1, localZ: 4.2, shirtColor: '#0284c7', phase: 2.1 },
      { localX: -6.8, localZ: 0.5, shirtColor: '#38bdf8', phase: 4.2 },
    ];
    for (const gs of guardSpecs) {
      const mesh = buildCharacterMesh({
        kind: 'npc',
        shirtColor: gs.shirtColor,
        contactShadowTexture: this.textures.contactShadow,
      });
      mesh.group.position.set(gs.localX, 0.8, this.stationFortZ + gs.localZ);
      mesh.group.visible = false;
      this.scene.add(mesh.group);
      this.stationGuards.push({
        mesh,
        localX: gs.localX,
        localZ: gs.localZ,
        attackCd: 0.4,
        phase: gs.phase,
      });
    }

    // Weather precipitation particles (Instanced rain streaks & snow flakes)
    const weatherCount = 160;
    const weatherGeo = new THREE.BoxGeometry(0.05, 0.72, 0.05);
    const weatherMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.52,
    });
    this.weatherMesh = new THREE.InstancedMesh(weatherGeo, weatherMat, weatherCount);
    this.weatherMesh.frustumCulled = false;
    this.weatherMesh.visible = false;
    for (let i = 0; i < weatherCount; i++) {
      this.weatherParticles.push({
        x: (Math.random() - 0.5) * 34,
        y: 1 + Math.random() * 15,
        z: (Math.random() - 0.5) * 44,
        vx: (Math.random() - 0.5) * 1.5,
        vy: 0.8 + Math.random() * 0.45,
      });
    }
    this.scene.add(this.weatherMesh);

    this.applyBiomeToScenery(this.getCurrentRouteNode().biome);
  }

  private initPlayerMesh() {
    this.playerMesh = buildCharacterMesh({
      kind: 'player',
      contactShadowTexture: this.textures.contactShadow,
    });
    this.playerMesh.group.position.set(this.state.player.x, CAR_DECK_Y, this.state.player.z);
    this.scene.add(this.playerMesh.group);

    this.playerFlashlightRig = attachPlayerFlashlightRig(this.playerMesh, this.textures);
    this.playerFlashlightTarget = new THREE.Object3D();
    this.playerFlashlightTarget.position.set(0, CAR_DECK_Y, 12);
    this.scene.add(this.playerFlashlightTarget);

    this.playerFlashlight = new THREE.SpotLight(0xfff1c9, 36, 26, Math.PI / 4.2, 0.58, 1.45);
    this.playerFlashlight.position.set(0, CAR_DECK_Y + 1.25, 0);
    this.playerFlashlight.target = this.playerFlashlightTarget;
    this.scene.add(this.playerFlashlight);

    // Faint Gun Aim Line + Optional Shotgun Spread Guides + Target Tip Dot
    const aimGeo = new THREE.PlaneGeometry(0.068, 1);
    aimGeo.rotateX(-Math.PI / 2);
    aimGeo.translate(0, 0, 0.5);
    this.aimLineMat = new THREE.MeshBasicMaterial({
      map: this.textures.lightBeam,
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.aimLineMesh = new THREE.Mesh(aimGeo, this.aimLineMat);
    this.aimLineMesh.visible = false;
    this.aimLineMesh.renderOrder = 3;
    this.scene.add(this.aimLineMesh);

    this.aimSpreadMat = new THREE.MeshBasicMaterial({
      map: this.textures.lightBeam,
      color: 0xfde68a,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.aimSpreadLeft = new THREE.Mesh(aimGeo, this.aimSpreadMat);
    this.aimSpreadRight = new THREE.Mesh(aimGeo, this.aimSpreadMat);
    this.aimSpreadLeft.visible = false;
    this.aimSpreadRight.visible = false;
    this.aimSpreadLeft.renderOrder = 3;
    this.aimSpreadRight.renderOrder = 3;
    this.scene.add(this.aimSpreadLeft, this.aimSpreadRight);

    const tipGeo = new THREE.RingGeometry(0.08, 0.17, 12);
    tipGeo.rotateX(-Math.PI / 2);
    this.aimTipMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.aimTipDot = new THREE.Mesh(tipGeo, this.aimTipMat);
    this.aimTipDot.visible = false;
    this.aimTipDot.renderOrder = 3;
    this.scene.add(this.aimTipDot);

    // Zomboid-Style Raycast Vision Shadow Veil
    const vertCount = (VISION_RAY_COUNT + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const indices: number[] = [];
    for (let i = 0; i < VISION_RAY_COUNT; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, c, b, d);
    }
    const veilGeo = new THREE.BufferGeometry();
    this.visionVeilPos = new THREE.BufferAttribute(positions, 3);
    this.visionVeilPos.setUsage(THREE.DynamicDrawUsage);
    veilGeo.setAttribute('position', this.visionVeilPos);
    veilGeo.setIndex(indices);
    this.visionVeilMat = new THREE.MeshBasicMaterial({
      color: 0x03060d,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.visionVeilMesh = new THREE.Mesh(veilGeo, this.visionVeilMat);
    this.visionVeilMesh.frustumCulled = false;
    this.visionVeilMesh.visible = false;
    this.visionVeilMesh.renderOrder = 2;
    this.scene.add(this.visionVeilMesh);

    // 150mm Howitzer Ballistic Arc + Target Blast Reticle
    const arcPts = new Float32Array(25 * 3);
    const arcGeo = new THREE.BufferGeometry();
    this.howitzerArcPos = new THREE.BufferAttribute(arcPts, 3);
    this.howitzerArcPos.setUsage(THREE.DynamicDrawUsage);
    arcGeo.setAttribute('position', this.howitzerArcPos);
    this.howitzerArcMat = new THREE.LineBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.78,
    });
    this.howitzerArcLine = new THREE.Line(arcGeo, this.howitzerArcMat);
    this.howitzerArcLine.frustumCulled = false;
    this.howitzerArcLine.visible = false;
    this.howitzerArcLine.renderOrder = 4;
    this.scene.add(this.howitzerArcLine);

    this.howitzerReticleGroup = new THREE.Group();
    this.howitzerReticleMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const blastRing = new THREE.Mesh(new THREE.RingGeometry(5.35, 5.75, 32), this.howitzerReticleMat);
    blastRing.rotation.x = -Math.PI / 2;
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.05, 16), this.howitzerReticleMat);
    innerRing.rotation.x = -Math.PI / 2;
    this.howitzerReticleGroup.add(blastRing, innerRing);
    this.howitzerReticleGroup.visible = false;
    this.howitzerReticleGroup.renderOrder = 4;
    this.scene.add(this.howitzerReticleGroup);
  }

  private syncCarTypesArray() {
    if (!Array.isArray(this.state.carTypes)) {
      this.state.carTypes = [];
    }
    while (this.state.carTypes.length < this.state.carCount) {
      this.state.carTypes.push(this.state.carTypes.length === 0 ? 'enclosed' : 'flatcar');
    }
    if (this.state.carTypes.length > this.state.carCount) {
      this.state.carTypes.length = this.state.carCount;
    }
    if (!Array.isArray(this.state.carIntegrity)) {
      this.state.carIntegrity = [];
    }
    while (this.state.carIntegrity.length < this.state.carCount) {
      this.state.carIntegrity.push(100);
    }
    if (this.state.carIntegrity.length > this.state.carCount) {
      this.state.carIntegrity.length = this.state.carCount;
    }
  }

  private recalcTrainCapacities() {
    this.syncCarTypesArray();
    const tankCount = this.state.carTypes.filter((t) => t === 'tank').length;
    const baseFuel = this.state.era === 'electric' ? 110 : this.state.era === 'diesel' ? 85 : 60;
    this.state.maxFuel = baseFuel + tankCount * 30;
    this.state.maxWater = 60 + tankCount * 30;
    this.state.fuel = Math.min(this.state.fuel, this.state.maxFuel);
    this.state.water = Math.min(this.state.water, this.state.maxWater);
  }

  private rebuildTrainMeshes() {
    this.syncCarTypesArray();
    // Clear existing locomotive & cars
    if (this.locoObj) {
      this.trainRoot.remove(this.locoObj.group);
    }
    this.carObjs.forEach((c) => this.trainRoot.remove(c.group));
    this.carObjs = [];

    this.locoObj = buildLocomotive(this.state.era, this.textures, Boolean(this.state.hasCowcatcher));
    this.trainRoot.add(this.locoObj.group);

    for (let i = 0; i < this.state.carCount; i++) {
      const carType = this.state.carTypes[i] || (i === 0 ? 'enclosed' : 'flatcar');
      const car = buildTrainCar(i, this.textures, carType);
      car.group.position.set(0, 0, getCarCenterZ(i));
      this.trainRoot.add(car.group);
      this.carObjs.push(car);
    }

    this.recalcTrainCapacities();
    this.rebuildBuildGrid();
    this.syncVehiclesWithCarriers();

    // Adjust locomotive headlight color by era
    this.locoLight.color.setHex(
      this.state.era === 'electric' ? 0xfbbf24 : this.state.era === 'diesel' ? 0xfef08a : 0xffcc70,
    );
  }

  private rebuildBuildGrid() {
    for (const tile of this.buildGridTiles) {
      tile.mat.dispose();
    }
    this.buildGridTiles = [];
    this.buildGridGroup.clear();

    for (let c = 0; c < this.state.carCount; c++) {
      for (const sx of SLOT_X_VALUES) {
        for (const sz of SLOT_Z_VALUES) {
          const [wx, wy, wz] = this.slotToWorld(c, sx, sz);
          const mat = new THREE.MeshBasicMaterial({
            map: this.textures.buildSlotTile,
            color: 0x22c55e,
            transparent: true,
            opacity: 0.35,
            depthWrite: false,
          });
          const mesh = new THREE.Mesh(this.buildGridGeo, mat);
          mesh.rotation.x = -Math.PI / 2;
          mesh.position.set(wx, wy + 0.03, wz);
          this.buildGridGroup.add(mesh);
          this.buildGridTiles.push({ carIndex: c, slotX: sx, slotZ: sz, mat });
        }
      }
    }
  }

  private slotToWorld(carIndex: number, slotX: number, slotZ: number): [number, number, number] {
    const cz = getCarCenterZ(carIndex);
    const wx = slotX * 1.82; // -1.82, 0, +1.82
    const wz = cz + slotZ * 1.62;
    return [wx, CAR_DECK_Y, wz];
  }

  private worldToNearestSlot(wx: number, wz: number): { carIndex: number; slotX: number; slotZ: number } | null {
    for (let c = 0; c < this.state.carCount; c++) {
      const cz = getCarCenterZ(c);
      if (Math.abs(wz - cz) <= CAR_LENGTH / 2 + 0.3 && Math.abs(wx) <= CAR_WIDTH / 2 + 0.6) {
        let bestX = 0;
        let minDx = 999;
        for (const sx of SLOT_X_VALUES) {
          const dx = Math.abs(wx - sx * 1.82);
          if (dx < minDx) {
            minDx = dx;
            bestX = sx;
          }
        }
        let bestZ = 0;
        let minDz = 999;
        for (const sz of SLOT_Z_VALUES) {
          const dz = Math.abs(wz - (cz + sz * 1.62));
          if (dz < minDz) {
            minDz = dz;
            bestZ = sz;
          }
        }
        return { carIndex: c, slotX: bestX, slotZ: bestZ };
      }
    }
    return null;
  }

  private syncBuildingLightingPool() {
    this.buildingGlowObjs = [];
    for (const fl of this.deckFloodLights) {
      fl.userData.assigned = false;
      fl.intensity = 0;
    }
    let floodLightIdx = 0;
    for (const b of this.state.buildings) {
      const mesh = this.buildingMeshes.get(b.id);
      if (!mesh) continue;
      mesh.traverse((child) => {
        if (child.userData.isGlow || child.userData.isFloodGlow) {
          this.buildingGlowObjs.push(child);
        }
      });
      if (b.type === 'floodlight' && floodLightIdx < this.deckFloodLights.length) {
        const [wx, wy, wz] = this.slotToWorld(b.carIndex, b.slotX, b.slotZ);
        const fl = this.deckFloodLights[floodLightIdx++];
        fl.position.set(wx, wy + 2.6, wz);
        fl.userData.assigned = true;
      }
    }
  }

  private rebuildBuildings() {
    this.buildingMeshes.forEach((m) => this.trainRoot.remove(m));
    this.buildingMeshes.clear();

    for (const b of this.state.buildings) {
      if (b.carIndex >= this.state.carCount) continue;
      const mesh = buildBuildingMesh(b.type, this.textures, false);
      const [wx, wy, wz] = this.slotToWorld(b.carIndex, b.slotX, b.slotZ);
      mesh.position.set(wx, wy, wz);
      mesh.rotation.y = getBuildingSlotRotation(b.type, b.slotX);
      this.trainRoot.add(mesh);
      this.buildingMeshes.set(b.id, mesh);
      this.syncPlanterVisual(b, mesh);
    }

    this.syncBuildingLightingPool();
  }

  private syncPlanterVisual(b: PlacedBuilding, mesh: THREE.Group) {
    if (b.type !== 'planter') return;
    const s1 = mesh.getObjectByName('cropStage1');
    const s2 = mesh.getObjectByName('cropStage2');
    const s3 = mesh.getObjectByName('cropStage3');
    const planted = Boolean(b.cropPlanted);
    const prog = b.cropProgress || 0;
    if (s1) s1.visible = planted && prog < 45;
    if (s2) s2.visible = planted && prog >= 45 && prog < 100;
    if (s3) s3.visible = planted && prog >= 100;
  }

  private rebuildCrew() {
    this.crewRuntimes.forEach((c) => this.scene.remove(c.mesh.group));
    this.crewRuntimes = [];

    for (const member of this.state.crew) {
      if (!member.activity) member.activity = 'Berpatroli';
      const mesh = buildCharacterMesh({
        kind: 'npc',
        shirtColor: member.shirtColor,
        contactShadowTexture: this.textures.contactShadow,
      });
      mesh.group.position.set(member.x, CAR_DECK_Y, member.z);
      this.scene.add(mesh.group);
      this.crewRuntimes.push({
        data: member,
        mesh,
        attackCd: 0,
        repairAccum: 0,
        walkPhase: Math.random() * 6,
        targetX: member.x,
        targetZ: member.z,
        decisionTimer: 1 + Math.random() * 3,
      });
    }
  }

  private clearDynamicWorldEntities() {
    this.enemies.forEach((e) => this.scene.remove(e.mesh.group));
    this.enemies = [];
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles = [];
    this.artilleryShells.forEach((s) => this.scene.remove(s.mesh));
    this.artilleryShells = [];
    this.enemyForts.forEach((f) => this.scene.remove(f.mesh.group));
    this.enemyForts = [];
    this.activeFlares.forEach((fl) => {
      this.scene.remove(fl.mesh);
      (fl.mesh.material as THREE.Material).dispose();
    });
    this.activeFlares = [];
    this.craters.forEach((cr) => {
      this.scene.remove(cr.mesh);
      (cr.mesh.material as THREE.Material).dispose();
    });
    this.craters = [];
    this.enemyHazards.forEach((hz) => {
      this.scene.remove(hz.mesh);
      (hz.mesh.material as THREE.Material).dispose();
    });
    this.enemyHazards = [];
    this.tireRuts.forEach((rut) => {
      this.scene.remove(rut.mesh);
      rut.mat.dispose();
    });
    this.tireRuts = [];
    this.enemyGrenades.forEach((g) => this.scene.remove(g.mesh));
    this.enemyGrenades = [];
    if (this.activeTracksideEvent) {
      this.scene.remove(this.activeTracksideEvent.group);
      this.activeTracksideEvent = null;
    }
    this.floatingTexts = [];
    this.clearWorldChunks();
    this.scavengeNodes.forEach((n) => this.scene.remove(n.mesh));
    this.scavengeNodes = [];
    if (this.parallelTrainGroup) {
      this.scene.remove(this.parallelTrainGroup.group);
      this.parallelTrainGroup = null;
    }
    if (this.activeObstacle) {
      this.scene.remove(this.activeObstacle.mesh);
      this.activeObstacle = null;
    }
    this.howitzerAiming = false;
    this.howitzerShellMode = 'he';
    this.trainRecoilX = 0;
    this.soundNoiseLevel = 0;
    this.encounterCooldown = 0;
    this.banditIsDreadnought = false;
    this.banditCrashing = false;
    this.banditCrashProgress = 0;
    this.vehicles.forEach((v) => this.scene.remove(v.mesh.group));
    this.vehicles = [];
    this.deployedRamps.clear();
    this.derelictCars.forEach((d) => this.scene.remove(d.mesh));
    this.derelictCars = [];
    this.militaryBases.forEach((b) => this.scene.remove(b.group));
    this.militaryBases = [];
    this.serviceStops.forEach((s) => this.scene.remove(s.mesh));
    this.serviceStops = [];
    this.trackSwitches.forEach((sw) => this.scene.remove(sw));
    this.trackSwitches = [];
    this.carRecoilRoll = [];
    this.carRecoilRollVel = [];
    this.carRecoilPitch = [];
    this.slackJolt = 0;
    this.wheelSlipActive = false;
    this.serviceStopSpawnTimer = 18;
    this.trackSwitchSpawnTimer = 14;
    this.craneRecovery = null;
    this.playerMesh.group.visible = true;
    this.banditTrainHp = 0;
    this.banditTrainMaxHp = 0;
    this.routePassageKind = 'none';
    this.routePassageZ = -999;
    this.routePassageTimer = 38;
    this.tunnelDim = 0;
    this.inTunnel = false;
    this.onBridge = false;
    this.victoryTriggerPending = false;
    this.upgradeProgress = null;
    this.breakdown = null;
    this.breakdownCheckTimer = 26;
    if (this.tunnelMesh) this.tunnelMesh.visible = false;
    if (this.bridgeMesh) this.bridgeMesh.visible = false;
    if (this.howitzerArcLine) this.howitzerArcLine.visible = false;
    if (this.howitzerReticleGroup) this.howitzerReticleGroup.visible = false;
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('touchstart', this.onTouchStart, { passive: true });
    dom.addEventListener('touchmove', this.onTouchMove, { passive: false });
    dom.addEventListener('touchend', this.onTouchEnd, { passive: true });
    dom.addEventListener('contextmenu', this.onContextMenu);
  }

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
    if (this.phase === 'playing' && this.buildActive) {
      if (this.movingBuildingId) {
        this.movingBuildingId = null;
        soundEngine.playUiClick();
        this.notify('Relocation cancelled.', 'info');
        this.pushHudSnapshot();
        return;
      }
      // Right-click in build mode demolishes hovered building with proportional refund or exits build mode
      if (this.hoveredSlot) {
        const idx = this.state.buildings.findIndex(
          (b) =>
            b.carIndex === this.hoveredSlot!.carIndex &&
            b.slotX === this.hoveredSlot!.slotX &&
            b.slotZ === this.hoveredSlot!.slotZ,
        );
        if (idx >= 0) {
          const removed = this.state.buildings[idx];
          this.state.buildings.splice(idx, 1);
          const mesh = this.buildingMeshes.get(removed.id);
          if (mesh) {
            this.trainRoot.remove(mesh);
            this.buildingMeshes.delete(removed.id);
          }
          this.syncBuildingLightingPool();
          const refund = this.getBuildingRefund(removed.type);
          const refundParts: string[] = [];
          for (const [id, qty] of Object.entries(refund)) {
            if (qty && qty > 0) {
              this.addItem(id as ItemId, qty);
              refundParts.push(`+${qty} ${ITEM_DEFS[id as ItemId].name}`);
            }
          }
          soundEngine.playUiClick();
          this.notify(
            `${BUILDING_DEFS[removed.type].name} dismantled (${refundParts.join(', ')})`,
            'info',
          );
          this.pushHudSnapshot();
          return;
        }
      }
      if (this.howitzerAiming) {
        this.howitzerAiming = false;
        this.pushHudSnapshot();
        return;
      }
      this.setBuildMode(false);
    }
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const aspect = w / h;
    this.camera.left = (-this.frustumSize * aspect) / 2;
    this.camera.right = (this.frustumSize * aspect) / 2;
    this.camera.top = this.frustumSize / 2;
    this.camera.bottom = -this.frustumSize / 2;
    this.camera.updateProjectionMatrix();
    const pw = Math.max(320, Math.floor(w / PIXEL_SCALE));
    const ph = Math.max(180, Math.floor(h / PIXEL_SCALE));
    this.renderer.setSize(pw, ph, false);
    this.composer?.setSize(pw, ph);
    this.bloomPass?.setSize(pw, ph);
    if (this.overlayCanvas) {
      this.overlayCanvas.width = w;
      this.overlayCanvas.height = h;
    }
  };

  private onBlur = () => {
    this.heldKeys.clear();
    this.pointerDown = false;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualAimActive = false;
    this.virtualFire = false;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.heldKeys.add(e.code);

    // Secret keyboard unlock for Sandbox / Creative Mode (` or F9 or typing "sandbox")
    if (e.code === 'Backquote' || e.code === 'F9') {
      e.preventDefault();
      this.unlockAndToggleSandbox();
      return;
    }
    if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
      this.secretBuffer = (this.secretBuffer + e.key.toLowerCase()).slice(-7);
      if (this.secretBuffer === 'sandbox') {
        this.secretBuffer = '';
        this.unlockAndToggleSandbox();
        return;
      }
    }

    if (this.phase !== 'playing') return;

    if (e.code === 'KeyB') {
      this.setBuildMode(!this.buildActive);
    } else if (e.code === 'KeyG') {
      this.toggleHowitzerAiming();
    } else if (this.buildActive && e.code === 'KeyV') {
      this.setBuildTool(this.buildTool === 'move' ? 'place' : 'move');
    } else if (this.buildActive && e.code === 'KeyX') {
      this.setBuildTool(this.buildTool === 'repair' ? 'place' : 'repair');
    } else if (e.code === 'KeyQ') {
      this.camTargetYaw -= Math.PI / 4;
    } else if (e.code === 'KeyE') {
      this.tryInteract();
    } else if (e.code === 'KeyL') {
      this.toggleFlashlight();
    } else if (e.code === 'KeyZ') {
      this.toggleBirdsEyeView();
    } else if (e.code === 'KeyH') {
      this.blowHorn();
    } else if (e.code === 'KeyR') {
      if (this.getActiveVehicle()) {
        this.repairActiveVehicle();
      } else {
        this.setThrottle(Math.min(3, this.state.throttle + 1) as ThrottleLevel);
      }
    } else if (e.code === 'KeyF') {
      this.setThrottle(Math.max(0, this.state.throttle - 1) as ThrottleLevel);
    } else if (e.code === 'Digit1') {
      this.equipWeapon('crowbar');
    } else if (e.code === 'Digit2') {
      this.equipWeapon('pistol');
    } else if (e.code === 'Digit3') {
      this.equipWeapon('shotgun');
    } else if (e.code === 'Digit4') {
      this.equipWeapon('rifle');
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') {
      this.usingMouseAim = true;
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  };

  private onPointerDown = (e: PointerEvent) => {
    soundEngine.unlock();
    if (this.phase !== 'playing') return;
    if (e.pointerType === 'mouse') {
      this.usingMouseAim = true;
    }
    if (e.button === 0) {
      if (this.buildActive) {
        this.handleBuildLeftClick();
      } else if (this.howitzerAiming && e.pointerType === 'mouse') {
        this.pointerDown = true;
        this.tryFireHowitzer();
      } else if (e.pointerType === 'mouse') {
        this.pointerDown = true;
        this.tryPlayerAttack();
      }
    }
  };

  private onPointerUp = () => {
    this.pointerDown = false;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.userZoomOffset = THREE.MathUtils.clamp(this.userZoomOffset + e.deltaY * 0.012, -7, 11);
  };

  private onTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      this.pinchStartDist = Math.hypot(dx, dy);
      this.pinchStartZoom = this.userZoomOffset;
    }
  };

  private onTouchMove = (e: TouchEvent) => {
    if (e.touches.length === 2 && this.pinchStartDist > 10) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const delta = (this.pinchStartDist - dist) * 0.045;
      this.userZoomOffset = THREE.MathUtils.clamp(this.pinchStartZoom + delta, -7, 11);
    }
  };

  private onTouchEnd = () => {
    this.pinchStartDist = 0;
  };

  // ---------------- Public Control APIs for React UI ----------------

  public startNewGame() {
    soundEngine.unlock();
    this.state = createInitialSaveState();
    this.gameOverReason = '';
    this.phase = 'playing';
    this.stoppedDuration = 0;
    this.threatLevel = 0;
    this.encounterType = 'none';
    this.encounterTimer = 35;
    this.weatherTimer = 46;
    this.obstacleSpawnTimer = 42;
    this.enemyFortSpawnTimer = 24;
    this.howitzerCooldown = 0;
    this.howitzerRecoil = 0;
    this.howitzerAiming = false;
    this.radioFeed = 'Rail radio open — monitoring Russia–Europe corridor.';
    this.currentSpeed = 4;
    this.buildActive = false;
    this.buildTool = 'place';
    this.movingBuildingId = null;
    this.hoveredSlot = null;
    this.lastHoverKey = '';
    this.buildGridGroup.visible = false;
    if (this.ghostMesh) {
      this.trainRoot.remove(this.ghostMesh);
      this.ghostMesh = null;
      this.ghostType = null;
    }
    this.throttlePct = [0, 33, 66, 100][this.state.throttle] ?? 33;
    this.brakeEngaged = this.state.throttle === 0;
    this.headlightOn = true;
    this.floodlightsOn = true;
    this.boilerPressureBar = 8.4;
    this.engineTempC = 64;
    this.brakePipeBar = 5.0;
    this.stationOffers = createMarketOffers(this.state.era);
    this.stationRecruitAvailable = this.state.crew.length < 4;
    this.setStationFortVisibility(false);
    this.clearDynamicWorldEntities();
    this.rebuildTrainMeshes();
    this.rebuildBuildings();
    this.rebuildCrew();
    this.applyBiomeToScenery(this.getCurrentRouteNode().biome);
    this.playerMesh.group.position.set(this.state.player.x, CAR_DECK_Y, this.state.player.z);
    this.notify('Departing Moscow Outskirts! Press [K] for Cab Console or [M] for Rail Map.', 'info');
    this.pushHudSnapshot();
  }

  public loadFromState(saved: SaveState) {
    soundEngine.unlock();
    const loaded = JSON.parse(JSON.stringify(saved)) as SaveState;
    if (!loaded.currentNodeId || !ROUTE_NODES.some((n) => n.id === loaded.currentNodeId)) {
      loaded.currentNodeId = 'moskow_edge';
    }
    const curNode = ROUTE_NODES.find((n) => n.id === loaded.currentNodeId) || ROUTE_NODES[0];
    if (!loaded.nextNodeId || !ROUTE_NODES.some((n) => n.id === loaded.nextNodeId)) {
      loaded.nextNodeId = curNode.nextIds[0] || 'volga_steppe';
    }
    if (typeof loaded.segmentProgressKm !== 'number') {
      loaded.segmentProgressKm = 0;
    }
    if (!Array.isArray(loaded.carTypes) || loaded.carTypes.length === 0) {
      loaded.carTypes = Array.from({ length: loaded.carCount || 2 }, (_, idx) =>
        idx === 0 ? 'enclosed' : 'flatcar',
      );
    }
    if (typeof loaded.hasCowcatcher !== 'boolean') loaded.hasCowcatcher = false;
    if (typeof loaded.water !== 'number') loaded.water = 50;
    if (typeof loaded.maxWater !== 'number') loaded.maxWater = 60;
    if (!loaded.weather) loaded.weather = 'clear';
    if (typeof loaded.player.bodyTempC !== 'number') loaded.player.bodyTempC = 36.8;
    if (typeof loaded.player.bleeding !== 'boolean') loaded.player.bleeding = false;
    if (!Array.isArray(loaded.completedGoalIds)) loaded.completedGoalIds = [];
    for (const m of loaded.crew) {
      if (!m.activity) m.activity = 'Patrolling';
    }
    this.state = loaded;
    this.sandboxUnlocked = Boolean(loaded.sandboxMode) || this.sandboxUnlocked;
    this.sandboxMode = Boolean(loaded.sandboxMode);
    this.victoryShownForLoop = loaded.expeditionLoops || 0;
    this.victoryTriggerPending = false;
    this.engineCondition = typeof loaded.engineCondition === 'number' ? THREE.MathUtils.clamp(loaded.engineCondition, 0, 100) : 100;
    this.engineAgeKm = typeof loaded.engineAgeKm === 'number' ? Math.max(0, loaded.engineAgeKm) : loaded.distanceKm * 0.65;
    this.upgradeProgress = null;
    this.breakdown = null;
    this.breakdownCheckTimer = 26;
    this.gameOverReason = '';
    this.phase = 'playing';
    this.stoppedDuration = 0;
    this.threatLevel = 0;
    this.encounterType = 'none';
    this.encounterTimer = 35;
    this.weatherTimer = 46;
    this.obstacleSpawnTimer = 44;
    this.enemyFortSpawnTimer = 24;
    this.howitzerCooldown = 0;
    this.howitzerRecoil = 0;
    this.howitzerAiming = false;
    this.radioFeed = `Signal active in ${curNode.name} (${curNode.region}).`;
    this.currentSpeed = this.state.throttle * 4;
    this.buildActive = false;
    this.buildTool = 'place';
    this.movingBuildingId = null;
    this.hoveredSlot = null;
    this.lastHoverKey = '';
    this.buildGridGroup.visible = false;
    if (this.ghostMesh) {
      this.trainRoot.remove(this.ghostMesh);
      this.ghostMesh = null;
      this.ghostType = null;
    }
    this.throttlePct = [0, 33, 66, 100][this.state.throttle] ?? 33;
    this.brakeEngaged = this.state.throttle === 0;
    this.headlightOn = true;
    this.floodlightsOn = true;
    this.stationOffers = createMarketOffers(this.state.era);
    this.stationRecruitAvailable = this.state.crew.length < 4;
    this.stationFortZ = -10;
    this.stationFortMesh.position.set(-8.8, 0, this.stationFortZ);
    this.setStationFortVisibility(curNode.biome === 'station_fort');
    this.clearDynamicWorldEntities();
    this.rebuildTrainMeshes();
    this.rebuildBuildings();
    this.rebuildCrew();
    if (Array.isArray(saved.deployedRampIndices)) {
      saved.deployedRampIndices.forEach((idx) => {
        if (idx >= 0 && idx < this.state.carCount) this.deployedRamps.add(idx);
      });
    }
    if (Array.isArray(saved.vehicles)) {
      for (const sv of saved.vehicles) {
        const match = this.vehicles.find((v) => v.carrierCarIndex === sv.carrierCarIndex);
        if (match) {
          if (match.kind !== sv.kind) {
            this.scene.remove(match.mesh.group);
            match.kind = sv.kind;
            match.mesh = buildGroundVehicleMesh(sv.kind, this.textures);
            this.scene.add(match.mesh.group);
          }
          match.mode = sv.mode;
          match.x = sv.x;
          match.z = sv.z;
          match.yaw = sv.yaw;
          match.hp = Math.max(1, sv.hp);
          const sp = this.getVehicleSpecs(sv.kind);
          match.maxFuel = sp.maxFuel;
          match.fuel = typeof sv.fuel === 'number' ? THREE.MathUtils.clamp(sv.fuel, 0, sp.maxFuel) : sp.maxFuel;
          match.maxAmmo = sp.maxAmmo;
          match.ammo = typeof sv.ammo === 'number' ? THREE.MathUtils.clamp(sv.ammo, 0, sp.maxAmmo) : sp.maxAmmo;
        }
      }
    }
    this.applyBiomeToScenery(curNode.biome);
    const onTrain = this.isPointOnTrain(this.state.player.x, this.state.player.z);
    this.playerMesh.group.position.set(
      this.state.player.x,
      onTrain ? CAR_DECK_Y : 0,
      this.state.player.z,
    );
    this.notify(`Save loaded: Day ${this.state.day} at ${curNode.name}`, 'good');
    this.pushHudSnapshot();
  }

  public setPhase(phase: 'title' | 'playing' | 'paused' | 'gameover') {
    this.phase = phase;
    this.heldKeys.clear();
    this.pointerDown = false;
    if (phase !== 'playing') {
      soundEngine.updateWeatherAmbient(0.1, this.state.weather, false);
    }
    this.pushHudSnapshot();
  }

  public exportSaveState(): SaveState {
    return {
      ...this.state,
      engineCondition: Math.round(this.engineCondition),
      engineAgeKm: Math.round(this.engineAgeKm * 10) / 10,
      vehicles: this.vehicles.map((v) => ({
        kind: v.kind,
        carrierCarIndex: v.carrierCarIndex,
        mode: v.mode === 'driving' ? 'parked' : v.mode,
        x: Math.round(v.x * 100) / 100,
        z: Math.round(v.z * 100) / 100,
        yaw: v.yaw,
        hp: Math.round(v.hp),
        fuel: Math.round(v.fuel * 10) / 10,
        maxFuel: v.maxFuel,
        ammo: Math.round(v.ammo),
        maxAmmo: v.maxAmmo,
      })),
      deployedRampIndices: Array.from(this.deployedRamps),
      savedAt: Date.now(),
    };
  }

  private ensureCanDriveTrain(): boolean {
    if (this.getActiveVehicle()) {
      this.notify('Stow or park your vehicle and board the train before moving!', 'warn');
      return false;
    }
    if (this.craneRecovery) {
      this.notify('Railway crane lift in progress — wait for recovery to finish!', 'warn');
      return false;
    }
    if (this.upgradeProgress) {
      const rem = Math.max(1, Math.ceil(this.upgradeProgress.totalSec - this.upgradeProgress.elapsedSec));
      this.notify(`Locomotive refit in progress (${rem}s remaining) — stay stopped to finish!`, 'warn');
      return false;
    }
    if (this.breakdown) {
      this.notify(`Engine breakdown active! Repair at the locomotive [E] or Engine Bay.`, 'danger');
      return false;
    }
    if (this.state.fuel <= 0.1) {
      this.notify(`Out of fuel (${ERA_SPECS[this.state.era].fuelName})! Refuel first.`, 'danger');
      return false;
    }
    if (!this.isPointOnTrain(this.state.player.x, this.state.player.z)) {
      const lastCarZ = getCarCenterZ(this.state.carCount - 1) - CAR_LENGTH / 2;
      if (Math.abs(this.state.player.x) < 5.5 && this.state.player.z >= lastCarZ - 3 && this.state.player.z <= 2) {
        this.state.player.x = 0;
        this.state.player.z = Math.min(-6, Math.max(lastCarZ + 2, this.state.player.z));
      } else {
        this.notify('You are off the train! Board the deck before moving.', 'warn');
        return false;
      }
    }
    return true;
  }

  public setThrottle(level: ThrottleLevel) {
    soundEngine.unlock();
    if (level > 0 && !this.ensureCanDriveTrain()) return;
    const prevLevel = this.state.throttle;
    this.state.throttle = level;
    this.throttlePct = [0, 33, 66, 100][level];
    this.brakeEngaged = level === 0;
    if (Math.abs(level - prevLevel) >= 2 && this.currentSpeed > 0.2) {
      this.slackJolt = Math.min(1, this.slackJolt + 0.72);
      this.camShake = Math.max(this.camShake, 0.14);
    }
    soundEngine.playUiClick();
    if (level === 0) {
      this.spawnScavengeNodesAroundTrain();
      this.notify('Train stopped. Step off to scavenge [E]—but do not linger too long!', 'warn');
    }
    this.pushHudSnapshot();
  }

  public setManualThrottlePct(pct: number) {
    soundEngine.unlock();
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (clamped > 0 && !this.ensureCanDriveTrain()) return;
    const prevThrottle = this.state.throttle;
    this.throttlePct = clamped;
    if (clamped > 0) this.brakeEngaged = false;
    this.state.throttle =
      clamped <= 2 ? 0 : clamped < 45 ? 1 : clamped < 80 ? 2 : 3;
    if (prevThrottle > 0 && this.state.throttle === 0) {
      this.spawnScavengeNodesAroundTrain();
    }
    this.pushHudSnapshot();
  }

  public toggleBrake(force?: boolean) {
    soundEngine.unlock();
    const next = force !== undefined ? force : !this.brakeEngaged;
    this.brakeEngaged = next;
    if (next) {
      if (this.currentSpeed > 2.0) {
        this.slackJolt = Math.min(1, this.slackJolt + 0.85);
      }
      this.state.throttle = 0;
      this.throttlePct = 0;
      this.spawnScavengeNodesAroundTrain();
    }
    soundEngine.playUiClick();
    this.notify(
      next
        ? 'Air brakes engaged! Brake pipe pressure dropping to halt the train.'
        : 'Air brakes released. Ready to advance throttle.',
      next ? 'warn' : 'info',
    );
    this.pushHudSnapshot();
  }

  public toggleHeadlight() {
    soundEngine.unlock();
    this.headlightOn = !this.headlightOn;
    soundEngine.playUiClick();
    this.pushHudSnapshot();
  }

  public toggleFloodlights() {
    soundEngine.unlock();
    this.floodlightsOn = !this.floodlightsOn;
    soundEngine.playUiClick();
    this.pushHudSnapshot();
  }

  public toggleFlashlight() {
    soundEngine.unlock();
    this.flashlightOn = !this.flashlightOn;
    soundEngine.playUiClick();
    this.pushHudSnapshot();
  }

  public getHowitzerCarIndex(): number {
    this.syncCarTypesArray();
    return this.state.carTypes.indexOf('howitzer');
  }

  public toggleHowitzerAiming() {
    soundEngine.unlock();
    if (this.phase !== 'playing') return;
    const howIdx = this.getHowitzerCarIndex();
    if (howIdx < 0) {
      this.notify('No 150mm Howitzer Gun Carriage attached! Couple one in the Engine Upgrade panel.', 'warn');
      return;
    }
    if (this.howitzerAiming) {
      this.howitzerAiming = false;
      soundEngine.playUiClick();
      this.pushHudSnapshot();
      return;
    }
    // Must be at dead stop or very slow speed (Throttle 0 Stop or Throttle 1 Slow)
    if (this.currentSpeed > 4.8 || this.state.throttle > 1) {
      soundEngine.playAlert(false);
      this.notify(
        'Too fast to deploy stabilizer spades! Slow to STOP [F] or Throttle I to aim the 150mm Howitzer.',
        'warn',
      );
      return;
    }
    if (this.buildActive) {
      this.setBuildMode(false);
    }
    this.howitzerAiming = true;
    soundEngine.playUiClick();
    this.notify(
      '150mm Howitzer manned! Aim reticle at targets & Click or Space to bombard. [G/Esc] Exit.',
      'info',
    );
    this.pushHudSnapshot();
  }

  public toggleHowitzerShellMode() {
    soundEngine.unlock();
    this.howitzerShellMode = this.howitzerShellMode === 'he' ? 'flare' : 'he';
    soundEngine.playUiClick();
    this.notify(
      this.howitzerShellMode === 'he'
        ? '150mm loaded: High-Explosive (HE) shell.'
        : '150mm loaded: Helium Illumination Flare shell.',
      'info',
    );
    this.pushHudSnapshot();
  }

  public triggerInteract() {
    soundEngine.unlock();
    if (this.phase === 'playing') {
      this.tryInteract();
    }
  }

  public rotateCamera() {
    soundEngine.unlock();
    this.camTargetYaw -= Math.PI / 4;
  }

  public setVirtualMove(right: number, forward: number) {
    this.virtualMoveX = THREE.MathUtils.clamp(right, -1, 1);
    this.virtualMoveY = THREE.MathUtils.clamp(forward, -1, 1);
  }

  public setVirtualAimVec(sx: number, sy: number, active: boolean) {
    this.virtualAimActive = active;
    if (!active) return;
    this.usingMouseAim = false;
    const mag = Math.hypot(sx, sy);
    if (mag > 0.14) {
      this.virtualAimMag = Math.min(1, mag);
      const fx = -Math.sin(this.camYaw);
      const fz = -Math.cos(this.camYaw);
      const rx = Math.cos(this.camYaw);
      const rz = -Math.sin(this.camYaw);
      const wx = rx * sx + fx * sy;
      const wz = rz * sx + fz * sy;
      this.virtualAimAngle = Math.atan2(wx, wz);
    }
  }

  public setVirtualFire(firing: boolean) {
    soundEngine.unlock();
    this.virtualFire = firing;
    if (firing && this.phase === 'playing' && !this.buildActive) {
      if (this.howitzerAiming) {
        this.tryFireHowitzer();
      } else {
        this.tryPlayerAttack();
      }
    }
  }

  public clearVirtualInputs() {
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualAimActive = false;
    this.virtualFire = false;
  }

  public blowHorn() {
    soundEngine.unlock();
    soundEngine.playHorn(this.state.era);
    this.soundNoiseLevel = Math.min(100, this.soundNoiseLevel + 42);
    this.spawnParticles(0, 4.5, 4.5, 0xe2e8f0, 8, 2.5);
    if (this.encounterType === 'market') {
      this.notify('Horn sounded! The merchant train signals back from the adjacent rail.', 'good');
    }
  }

  public setBuildMode(active: boolean, type?: BuildingType, tool?: BuildTool) {
    if (active && this.howitzerAiming) {
      this.howitzerAiming = false;
    }
    this.buildActive = active;
    if (type) {
      this.buildType = type;
      if (!tool) this.buildTool = 'place';
    }
    if (tool) {
      this.buildTool = tool;
      if (tool !== 'move') this.movingBuildingId = null;
    }
    if (!active) {
      this.movingBuildingId = null;
      this.hoveredSlot = null;
      this.lastHoverKey = '';
      this.buildGridGroup.visible = false;
      if (this.ghostMesh) {
        this.trainRoot.remove(this.ghostMesh);
        this.ghostMesh = null;
        this.ghostType = null;
      }
    } else {
      this.buildGridGroup.visible = true;
    }
    soundEngine.playUiClick();
    this.pushHudSnapshot();
  }

  public setBuildTool(tool: BuildTool) {
    this.buildTool = tool;
    if (tool !== 'move') {
      this.movingBuildingId = null;
    }
    soundEngine.playUiClick();
    this.pushHudSnapshot();
  }

  private getBuildingRefund(type: BuildingType): Partial<Record<ItemId, number>> {
    const def = BUILDING_DEFS[type];
    const refund: Partial<Record<ItemId, number>> = {};
    for (const [id, amt] of Object.entries(def.cost)) {
      if (amt && amt > 0) {
        refund[id as ItemId] = Math.max(1, Math.floor(amt * 0.65));
      }
    }
    return refund;
  }

  private getUpgradeDeltaCost(
    fromType: BuildingType,
    toType: BuildingType,
  ): Partial<Record<ItemId, number>> {
    const targetCost = BUILDING_DEFS[toType].cost;
    const credit = this.getBuildingRefund(fromType);
    const delta: Partial<Record<ItemId, number>> = {};
    for (const [id, amt] of Object.entries(targetCost)) {
      if (!amt || amt <= 0) continue;
      const saved = credit[id as ItemId] || 0;
      const net = Math.max(0, amt - saved);
      if (net > 0) delta[id as ItemId] = net;
    }
    if (Object.keys(delta).length === 0) {
      delta.scrap = 1;
    }
    return delta;
  }

  private getRepairCostScrap(b: PlacedBuilding): number {
    if (b.hp >= b.maxHp) return 0;
    const missingFrac = Math.max(0, (b.maxHp - b.hp) / Math.max(1, b.maxHp));
    return Math.max(1, Math.ceil(missingFrac * 5));
  }

  public equipWeapon(weaponId: ItemId) {
    if ((this.state.inventory[weaponId] || 0) <= 0) return;
    if (ITEM_DEFS[weaponId].category !== 'weapon') return;
    this.state.player.equippedWeapon = weaponId;
    soundEngine.playUiClick();
    this.pushHudSnapshot();
  }

  public useConsumable(itemId: ItemId) {
    const qty = this.state.inventory[itemId] || 0;
    if (qty <= 0) return;
    const def = ITEM_DEFS[itemId];
    if (def.category !== 'consumable') return;

    this.state.inventory[itemId] = qty - 1;
    if (def.healHp) {
      this.state.player.hp = Math.min(this.state.player.maxHp, this.state.player.hp + def.healHp);
    }
    if (def.restoreHunger) {
      this.state.player.hunger = Math.min(
        this.state.player.maxHunger,
        this.state.player.hunger + def.restoreHunger,
      );
    }
    if (def.restoreStamina) {
      this.state.player.stamina = Math.min(
        this.state.player.maxStamina,
        this.state.player.stamina + def.restoreStamina,
      );
    }
    if (def.curesBleeding) {
      this.state.player.bleeding = false;
    }
    if (def.warmthGain) {
      this.state.player.bodyTempC = Math.min(37.2, this.state.player.bodyTempC + def.warmthGain);
    }
    soundEngine.playUiClick();
    this.notify(
      def.curesBleeding
        ? `Used ${def.name} — bleeding stopped!`
        : `Used ${def.name}`,
      'good',
    );
    this.pushHudSnapshot();
  }

  public refuelTrain(amount = 10): boolean {
    const spec = ERA_SPECS[this.state.era];
    const avail = this.state.inventory[spec.fuelId] || 0;
    if (avail <= 0) {
      if (this.state.era === 'steam' && (this.state.inventory.wood || 0) >= 2) {
        const takeWood = Math.min(this.state.inventory.wood || 0, 6);
        this.state.inventory.wood = (this.state.inventory.wood || 0) - takeWood;
        this.state.fuel = Math.min(this.state.maxFuel, this.state.fuel + takeWood * 1.4);
        soundEngine.playBuild();
        this.notify(`Burned ${takeWood} Hardwood as emergency steam fuel!`, 'info');
        this.pushHudSnapshot();
        return true;
      }
      this.notify(`Out of ${spec.fuelName}!`, 'warn');
      return false;
    }
    const take = Math.min(avail, amount, Math.ceil(this.state.maxFuel - this.state.fuel));
    if (take <= 0) {
      this.notify('Fuel tank / firebox is already full.', 'info');
      return false;
    }
    this.state.inventory[spec.fuelId] = avail - take;
    this.state.fuel = Math.min(this.state.maxFuel, this.state.fuel + take * 2.2);
    soundEngine.playBuild();
    this.notify(`Loaded ${take} ${spec.fuelName} into locomotive.`, 'good');
    this.pushHudSnapshot();
    return true;
  }

  public craftRecipe(recipeId: string): boolean {
    const recipe = CRAFT_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return false;
    if (recipe.requiresWorkbench && !this.hasBuildingType('workbench')) {
      this.notify('Requires a Workbench onboard!', 'warn');
      return false;
    }
    if (recipe.requiresStove && !this.hasBuildingType('stove')) {
      this.notify('Requires a Furnace & Stove onboard!', 'warn');
      return false;
    }
    if (recipe.requiredEra && eraRank(this.state.era) < eraRank(recipe.requiredEra)) {
      this.notify(`Requires ${ERA_SPECS[recipe.requiredEra].name}!`, 'warn');
      return false;
    }
    if (!this.hasCost(recipe.ingredients)) {
      this.notify('Insufficient materials for this recipe.', 'warn');
      return false;
    }
    this.consumeCost(recipe.ingredients);
    this.addItem(recipe.outputId, recipe.outputQty);
    soundEngine.playBuild();
    this.notify(`Crafted ${recipe.outputQty}x ${ITEM_DEFS[recipe.outputId].name}!`, 'good');
    this.pushHudSnapshot();
    return true;
  }

  public upgradeEra(): boolean {
    const spec = ERA_SPECS[this.state.era];
    if (!spec.nextEra || !spec.upgradeCost) return false;
    if (this.upgradeProgress) {
      const rem = Math.max(1, Math.ceil(this.upgradeProgress.totalSec - this.upgradeProgress.elapsedSec));
      this.notify(`Conversion already underway (${rem}s left). Defend the stopped train!`, 'warn');
      return false;
    }
    if (!this.hasCost(spec.upgradeCost)) {
      this.notify('Not enough materials for locomotive conversion!', 'warn');
      return false;
    }
    this.consumeCost(spec.upgradeCost);

    // Creative Free-Craft completes instantly
    if (this.sandboxMode && this.sandboxInfiniteResources) {
      this.completeEraUpgrade(spec.nextEra);
      return true;
    }

    const mechanics = this.state.crew.filter((c) => c.role === 'mechanic').length;
    const baseSec = spec.nextEra === 'diesel' ? 24 : 34;
    const totalSec = Math.max(10, baseSec - mechanics * 3);
    this.upgradeProgress = {
      targetEra: spec.nextEra,
      elapsedSec: 0,
      totalSec,
    };
    this.upgradeSparkTimer = 0.25;
    this.brakeEngaged = true;
    this.throttlePct = 0;
    this.state.throttle = 0;
    soundEngine.playBuild();
    this.radioFeed = `Refitting locomotive → ${ERA_SPECS[spec.nextEra].name} (${totalSec}s).`;
    this.notify(
      `Refit started: ${ERA_SPECS[spec.nextEra].name} (${totalSec}s). Hold position & defend the loco!`,
      'warn',
    );
    this.pushHudSnapshot();
    return true;
  }

  private completeEraUpgrade(targetEra: TrainEra) {
    this.upgradeProgress = null;
    this.breakdown = null;
    this.state.era = targetEra;
    const newSpec = ERA_SPECS[this.state.era];
    this.engineCondition = 100;
    this.engineAgeKm = 0;
    this.recalcTrainCapacities();
    this.state.fuel = Math.max(this.state.fuel, 40);
    this.rebuildTrainMeshes();
    this.camShake = 0.42;
    soundEngine.playHorn(this.state.era);
    this.spawnParticles(0, 2.8, 3.5, 0xfbbf24, 18, 4.5);
    this.radioFeed = `Locomotive conversion complete: ${newSpec.name}!`;
    this.notify(`CONVERSION COMPLETE! Welcome aboard ${newSpec.name}!`, 'good');
    this.pushHudSnapshot();
  }

  public repairBreakdownAction(): boolean {
    if (!this.breakdown) return false;
    const free = this.sandboxMode && this.sandboxInfiniteResources;
    if (this.breakdown.repairProgress === 0 && !free && (this.state.inventory.scrap || 0) >= 1) {
      this.state.inventory.scrap = (this.state.inventory.scrap || 0) - 1;
    }
    this.breakdown.repairProgress += 2.2;
    soundEngine.playBuild();
    this.spawnParticles(0, 1.9, 5.2, 0xfbbf24, 7, 3.2);
    if (this.breakdown.repairProgress >= this.breakdown.requiredSec) {
      const fixedLabel = this.getBreakdownLabel(this.breakdown.kind);
      this.breakdown = null;
      this.engineCondition = Math.min(100, Math.max(this.engineCondition + 28, 62));
      this.notify(`${fixedLabel} repaired! Locomotive cleared to roll.`, 'good');
    } else {
      const pct = Math.min(99, Math.round((this.breakdown.repairProgress / this.breakdown.requiredSec) * 100));
      this.notify(`Repairing locomotive fault... ${pct}%`, 'info');
    }
    this.pushHudSnapshot();
    return true;
  }

  public overhaulEngine(): boolean {
    if (!this.breakdown && this.engineCondition >= 99) {
      this.notify('Locomotive is already in peak mechanical condition.', 'info');
      return false;
    }
    const cost: Partial<Record<ItemId, number>> = { scrap: 12, electronics: 2 };
    if (!this.hasCost(cost)) {
      this.notify('Need 12 Scrap Metal & 2 Electronics for a full engine overhaul.', 'warn');
      return false;
    }
    this.consumeCost(cost);
    this.breakdown = null;
    this.engineCondition = 100;
    this.engineAgeKm = Math.max(0, this.engineAgeKm * 0.35);
    this.spawnParticles(0, 2.2, 4.5, 0xfde68a, 14, 3.5);
    soundEngine.playBuild();
    soundEngine.playHorn(this.state.era);
    this.notify('Engine Overhaul Complete! Condition 100% & wear reset.', 'good');
    this.pushHudSnapshot();
    return true;
  }

  private getBreakdownLabel(kind: EngineBreakdownKind): string {
    if (kind === 'boiler_leak') return 'Boiler Pressure Leak';
    if (kind === 'fuel_injector') return 'Clogged Fuel Injector';
    if (kind === 'axle_seize') return 'Seized Axle Bearing';
    return 'Radiator Cooling Failure';
  }

  public attachNewCar(carType: CarType = 'flatcar'): boolean {
    const spec = ERA_SPECS[this.state.era];
    const maxAllowed = this.sandboxMode ? 10 : spec.maxCars;
    if (this.state.carCount >= maxAllowed) {
      this.notify(
        this.sandboxMode
          ? 'Sandbox max length reached (10 cars).'
          : `${spec.name} car limit reached (${spec.maxCars} cars). Upgrade locomotive era!`,
        'warn',
      );
      return false;
    }
    const def = CAR_TYPE_DEFS[carType];
    if (!this.hasCost(def.cost)) {
      const reqText = Object.entries(def.cost)
        .map(([id, n]) => `${n} ${ITEM_DEFS[id as ItemId].name}`)
        .join(', ');
      this.notify(`Requires ${reqText} to assemble ${def.name}.`, 'warn');
      return false;
    }
    this.consumeCost(def.cost);
    this.syncCarTypesArray();
    this.state.carTypes.push(carType);
    this.state.carIntegrity = this.state.carIntegrity || [];
    this.state.carIntegrity.push(100);
    this.state.carCount = this.state.carTypes.length;
    this.rebuildTrainMeshes();
    soundEngine.playBuild();
    this.notify(`Car #${this.state.carCount} (${def.name}) coupled to train!`, 'good');
    this.pushHudSnapshot();
    return true;
  }

  // ---------------- Secret Sandbox / Creative Mode APIs ----------------

  public unlockAndToggleSandbox() {
    soundEngine.unlock();
    if (!this.sandboxUnlocked) {
      this.sandboxUnlocked = true;
      this.sandboxMode = true;
      this.sandboxGodMode = true;
      this.sandboxInfiniteResources = true;
      this.state.sandboxMode = true;
      soundEngine.playHorn('electric');
      this.notify('SECRET SANDBOX MODE UNLOCKED! Creative tools active.', 'good');
    } else {
      this.sandboxMode = !this.sandboxMode;
      this.state.sandboxMode = this.sandboxMode;
      soundEngine.playUiClick();
      this.notify(
        this.sandboxMode ? 'Creative Sandbox Mode ON.' : 'Creative Sandbox Mode OFF.',
        'info',
      );
    }
    this.pushHudSnapshot();
  }

  public unlockSandboxFromTitle() {
    this.sandboxUnlocked = true;
    this.sandboxMode = true;
    this.sandboxGodMode = true;
    this.sandboxInfiniteResources = true;
    this.state.sandboxMode = true;
    soundEngine.unlock();
    soundEngine.playHorn('electric');
    if (this.phase === 'title') {
      this.startNewGame();
      this.sandboxUnlocked = true;
      this.sandboxMode = true;
      this.state.sandboxMode = true;
    }
    this.notify('SECRET SANDBOX CREATIVE MODE ACTIVATED!', 'good');
    this.pushHudSnapshot();
  }

  public setSandboxGodMode(enabled: boolean) {
    this.sandboxGodMode = enabled;
    soundEngine.playUiClick();
    this.pushHudSnapshot();
  }

  public setSandboxInfiniteResources(enabled: boolean) {
    this.sandboxInfiniteResources = enabled;
    soundEngine.playUiClick();
    this.pushHudSnapshot();
  }

  public toggleSandboxTimeFreeze() {
    this.sandboxTimeFrozen = !this.sandboxTimeFrozen;
    soundEngine.playUiClick();
    this.notify(
      this.sandboxTimeFrozen ? 'Time cycle frozen.' : 'Time cycle resumed.',
      'info',
    );
    this.pushHudSnapshot();
  }

  public setSandboxWeather(weather: WeatherType) {
    this.state.weather = weather;
    this.weatherTimer = 180;
    soundEngine.playUiClick();
    this.notify(`Weather set to ${WEATHER_INFO[weather].label}.`, 'info');
    this.pushHudSnapshot();
  }

  public setSandboxTimePreset(timeOfDay: number) {
    this.state.timeOfDay = timeOfDay;
    soundEngine.playUiClick();
    this.pushHudSnapshot();
  }

  public setSandboxEra(era: TrainEra) {
    this.state.era = era;
    this.rebuildTrainMeshes();
    this.state.fuel = this.state.maxFuel;
    this.state.water = this.state.maxWater;
    soundEngine.playHorn(era);
    this.notify(`Switched locomotive to ${ERA_SPECS[era].name}!`, 'good');
    this.pushHudSnapshot();
  }

  public setSandboxBiome(biome: BiomeType) {
    const match = ROUTE_NODES.find((n) => n.biome === biome);
    if (!match) return;
    this.state.currentNodeId = match.id;
    if (match.nextIds.length > 0) this.state.nextNodeId = match.nextIds[0];
    this.state.segmentProgressKm = 0;
    this.applyBiomeToScenery(biome);
    if (biome === 'station_fort') {
      this.stationFortZ = -10;
      this.setStationFortVisibility(true);
    } else {
      this.setStationFortVisibility(false);
    }
    soundEngine.playUiClick();
    this.notify(`Warped to ${match.name}!`, 'good');
    this.pushHudSnapshot();
  }

  public sandboxSpawn(kind: SandboxSpawnKind) {
    soundEngine.unlock();
    if (kind === 'zombie_wave') {
      for (let i = 0; i < 6; i++) this.spawnZombieFromWasteland();
      this.notify('Spawned zombie wave (6).', 'info');
    } else if (kind === 'brute') {
      const side = Math.random() < 0.5 ? -8.5 : 10.5;
      const z = getCarCenterZ(0) + (Math.random() - 0.5) * 8;
      const mesh = buildCharacterMesh({
        kind: 'brute',
        contactShadowTexture: this.textures.contactShadow,
      });
      mesh.group.position.set(side, 0, z);
      this.scene.add(mesh.group);
      this.enemies.push({
        id: `sb_brute_${Date.now()}_${Math.random()}`,
        kind: 'zombie',
        variant: 'brute',
        hp: 180,
        maxHp: 180,
        speed: 2.1,
        damage: 24,
        x: side,
        y: 0,
        z,
        vy: 0,
        attackCd: 0.4,
        fenceZapCd: 0,
        hitFlash: 0,
        onPlayerTrain: false,
        onParallelTrain: false,
        mesh,
      });
      this.notify('Spawned Brute.', 'info');
    } else if (kind === 'sprinter') {
      const side = Math.random() < 0.5 ? -8.5 : 10.5;
      const z = getCarCenterZ(0) + (Math.random() - 0.5) * 8;
      const mesh = buildCharacterMesh({
        kind: 'sprinter',
        contactShadowTexture: this.textures.contactShadow,
      });
      mesh.group.position.set(side, 0, z);
      this.scene.add(mesh.group);
      this.enemies.push({
        id: `sb_spr_${Date.now()}_${Math.random()}`,
        kind: 'zombie',
        variant: 'sprinter',
        hp: 65,
        maxHp: 65,
        speed: 5.1,
        damage: 14,
        x: side,
        y: 0,
        z,
        vy: 0,
        attackCd: 0.4,
        fenceZapCd: 0,
        hitFlash: 0,
        onPlayerTrain: false,
        onParallelTrain: false,
        mesh,
      });
      this.notify('Spawned Sprinter.', 'info');
    } else if (kind === 'bandit_train') {
      this.endParallelEncounter('Clearing track...');
      this.startParallelEncounter('bandit');
    } else if (kind === 'dreadnought') {
      this.endParallelEncounter('Clearing track...');
      this.banditEncounterCount = 2; // next bandit spawn triggers Dreadnought (count % 3 === 0)
      this.startParallelEncounter('bandit');
    } else if (kind === 'market_train') {
      this.endParallelEncounter('Clearing track...');
      this.startParallelEncounter('market');
    } else if (kind === 'enemy_fort') {
      const side = Math.random() < 0.5 ? -13.5 : 14.5;
      const fortMesh = buildEnemyFortificationMesh(this.textures);
      fortMesh.group.position.set(side, 0, 26);
      this.scene.add(fortMesh.group);
      const maxHp = 260;
      this.enemyForts.push({
        id: `sb_fort_${Date.now()}`,
        x: side,
        z: 26,
        hp: maxHp,
        maxHp,
        destroyed: false,
        turretCd: 1.2,
        mesh: fortMesh,
      });
      this.notify('Spawned Enemy Bunker Fort ahead.', 'warn');
    } else if (kind === 'military_base') {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.spawnMilitaryBase(side * 46, 12);
      this.notify('Spawned Off-Track Military Base! Lower a ramp & drive out to assault it.', 'warn');
    } else if (kind === 'derelict_car') {
      this.spawnDerelictCar(16);
      this.notify('Spawned Derelict Trackside Railcar! Attach a Railway Crane to recover it.', 'info');
    } else if (kind === 'trackside_event') {
      this.tracksideEventTimer = 0.05;
      this.notify('Spawning Trackside Event ahead...', 'info');
    } else if (kind === 'clear_enemies') {
      this.enemies.forEach((e) => this.scene.remove(e.mesh.group));
      this.enemies = [];
      this.enemyHazards.forEach((h) => {
        this.scene.remove(h.mesh);
        (h.mesh.material as THREE.Material).dispose();
      });
      this.enemyHazards = [];
      this.enemyGrenades.forEach((g) => this.scene.remove(g.mesh));
      this.enemyGrenades = [];
      this.threatLevel = 0;
      this.notify('Cleared all hostiles & hazards.', 'good');
    } else if (kind === 'give_all_items') {
      (Object.keys(ITEM_DEFS) as ItemId[]).forEach((id) => {
        this.state.inventory[id] = Math.max(this.state.inventory[id] || 0, id === 'crowbar' || id === 'pistol' || id === 'shotgun' || id === 'rifle' ? 1 : 99);
      });
      this.notify('Granted all weapons & 99x of every resource!', 'good');
    } else if (kind === 'heal_refill') {
      this.state.player.hp = this.state.player.maxHp;
      this.state.player.hunger = this.state.player.maxHunger;
      this.state.player.stamina = this.state.player.maxStamina;
      this.state.player.bodyTempC = 36.9;
      this.state.player.bleeding = false;
      this.state.fuel = this.state.maxFuel;
      this.state.water = this.state.maxWater;
      this.state.buildings.forEach((b) => (b.hp = b.maxHp));
      this.state.carIntegrity = (this.state.carIntegrity || []).map(() => 100);
      this.notify('Restored HP, Fuel, Water, Hulls & Buildings!', 'good');
    }
    this.pushHudSnapshot();
  }

  public reorderCar(index: number, delta: -1 | 1): boolean {
    this.syncCarTypesArray();
    const target = index + delta;
    if (index < 0 || index >= this.state.carCount || target < 0 || target >= this.state.carCount) {
      return false;
    }
    const tmpType = this.state.carTypes[index];
    this.state.carTypes[index] = this.state.carTypes[target];
    this.state.carTypes[target] = tmpType;

    const integ = this.state.carIntegrity!;
    const tmpHp = integ[index];
    integ[index] = integ[target];
    integ[target] = tmpHp;

    if (this.state.battleCarModes) {
      const mA = this.state.battleCarModes[index];
      const mB = this.state.battleCarModes[target];
      if (mB) this.state.battleCarModes[index] = mB;
      else delete this.state.battleCarModes[index];
      if (mA) this.state.battleCarModes[target] = mA;
      else delete this.state.battleCarModes[target];
    }

    for (const b of this.state.buildings) {
      if (b.carIndex === index) b.carIndex = target;
      else if (b.carIndex === target) b.carIndex = index;
    }
    for (const v of this.vehicles) {
      if (v.carrierCarIndex === index) v.carrierCarIndex = target;
      else if (v.carrierCarIndex === target) v.carrierCarIndex = index;
    }
    const rA = this.deployedRamps.has(index);
    const rB = this.deployedRamps.has(target);
    this.deployedRamps.delete(index);
    this.deployedRamps.delete(target);
    if (rA) this.deployedRamps.add(target);
    if (rB) this.deployedRamps.add(index);
    this.movingBuildingId = null;
    this.rebuildTrainMeshes();
    this.rebuildBuildings();
    soundEngine.playBuild();
    this.notify(`Shunted car #${index + 1} with #${target + 1}.`, 'info');
    this.pushHudSnapshot();
    return true;
  }

  public detachCar(index: number): boolean {
    this.syncCarTypesArray();
    if (this.state.carCount <= 1) {
      this.notify('Must keep at least 1 car coupled to the locomotive.', 'warn');
      return false;
    }
    if (index < 0 || index >= this.state.carCount) return false;
    const removedType = this.state.carTypes[index];
    const def = CAR_TYPE_DEFS[removedType];

    // Refund 65% of any buildings on the removed car
    const remainingBuildings: PlacedBuilding[] = [];
    for (const b of this.state.buildings) {
      if (b.carIndex === index) {
        const ref = this.getBuildingRefund(b.type);
        for (const [id, qty] of Object.entries(ref)) {
          if (qty) this.addItem(id as ItemId, qty);
        }
      } else {
        remainingBuildings.push({
          ...b,
          carIndex: b.carIndex > index ? b.carIndex - 1 : b.carIndex,
        });
      }
    }
    this.state.buildings = remainingBuildings;

    // Refund 50% of the car materials
    for (const [id, qty] of Object.entries(def.cost)) {
      if (qty) this.addItem(id as ItemId, Math.max(1, Math.floor(qty * 0.5)));
    }

    this.state.carTypes.splice(index, 1);
    if (this.state.carIntegrity) {
      this.state.carIntegrity.splice(index, 1);
    }
    this.state.carCount = this.state.carTypes.length;

    // Shift vehicle carrier links & ramps down
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v.carrierCarIndex === index) {
        if (v.mode === 'driving') {
          this.playerMesh.group.visible = true;
        }
        this.scene.remove(v.mesh.group);
        this.vehicles.splice(i, 1);
      } else if (v.carrierCarIndex > index) {
        v.carrierCarIndex -= 1;
      }
    }
    const nextRamps = new Set<number>();
    this.deployedRamps.forEach((ri) => {
      if (ri < index) nextRamps.add(ri);
      else if (ri > index) nextRamps.add(ri - 1);
    });
    this.deployedRamps = nextRamps;

    // Shift turret modes down
    if (this.state.battleCarModes) {
      const nextModes: Record<number, TurretMode> = {};
      for (const [k, v] of Object.entries(this.state.battleCarModes)) {
        const ki = Number(k);
        if (ki < index) nextModes[ki] = v;
        else if (ki > index) nextModes[ki - 1] = v;
      }
      this.state.battleCarModes = nextModes;
    }

    this.movingBuildingId = null;
    this.howitzerAiming = false;
    this.rebuildTrainMeshes();
    this.rebuildBuildings();
    soundEngine.playBuild();
    this.notify(`Uncoupled & salvaged ${def.name} (50% materials refunded).`, 'good');
    this.pushHudSnapshot();
    return true;
  }

  public cycleBattleCarMode(index: number): TurretMode {
    if (!this.state.battleCarModes) this.state.battleCarModes = {};
    const cur = this.state.battleCarModes[index] || 'auto';
    const next: TurretMode = cur === 'auto' ? 'heavy' : cur === 'heavy' ? 'hold' : 'auto';
    this.state.battleCarModes[index] = next;
    soundEngine.playUiClick();
    const label = next === 'auto' ? 'Auto (All)' : next === 'heavy' ? 'Anti-Armor/Fort' : 'Hold Fire';
    this.notify(`Car #${index + 1} Turret Mode: ${label}.`, 'info');
    this.pushHudSnapshot();
    return next;
  }

  public continueEndlessLoop() {
    this.victoryTriggerPending = false;
    this.state.expeditionLoops = (this.state.expeditionLoops || 0) + 1;
    this.victoryShownForLoop = this.state.expeditionLoops;
    this.phase = 'playing';
    this.state.fuel = Math.min(this.state.maxFuel, this.state.fuel + 35);
    this.addItem('ammo', 25);
    this.addItem('ration', 4);
    soundEngine.playHorn(this.state.era);
    this.notify(`Loop #${this.state.expeditionLoops + 1} begins! Resupplied for the eastern rails.`, 'good');
    this.pushHudSnapshot();
  }

  public dismissVictoryDebrief() {
    this.victoryTriggerPending = false;
    this.phase = 'playing';
    this.pushHudSnapshot();
  }

  public repairCarHull(index: number): boolean {
    this.syncCarTypesArray();
    const integ = this.state.carIntegrity!;
    if (index < 0 || index >= integ.length || integ[index] >= 100) return false;
    const costScrap = Math.max(2, Math.ceil((100 - integ[index]) / 12));
    if ((this.state.inventory.scrap || 0) < costScrap) {
      this.notify(`Need ${costScrap} Scrap Metal to patch Car #${index + 1} hull.`, 'warn');
      return false;
    }
    this.state.inventory.scrap = (this.state.inventory.scrap || 0) - costScrap;
    integ[index] = 100;
    this.spawnParticles(0, CAR_DECK_Y + 0.8, getCarCenterZ(index), 0xfbbf24, 8, 3);
    soundEngine.playBuild();
    this.notify(`Car #${index + 1} hull reinforced to 100% (-${costScrap} Scrap).`, 'good');
    this.pushHudSnapshot();
    return true;
  }

  public installCowcatcher(): boolean {
    if (this.state.hasCowcatcher) {
      this.notify('Armored Steel Cowcatcher is already mounted!', 'info');
      return false;
    }
    const cost: Partial<Record<ItemId, number>> = { scrap: 16, electronics: 4 };
    if (!this.hasCost(cost)) {
      this.notify('Requires 16 Scrap Metal & 4 Electronics to mount Cowcatcher.', 'warn');
      return false;
    }
    this.consumeCost(cost);
    this.state.hasCowcatcher = true;
    this.rebuildTrainMeshes();
    this.spawnParticles(0, 1.1, 10.5, 0xdc2626, 12, 3);
    soundEngine.playBuild();
    this.notify('Cowcatcher mounted! You can now smash through timber and light raider blockades!', 'good');
    this.pushHudSnapshot();
    return true;
  }

  public refillWaterAtStation() {
    if (!this.isAtStationFort()) return;
    this.state.water = this.state.maxWater;
    soundEngine.playBuild();
    this.notify('Station Fort water tower refilled the boiler tank!', 'good');
    this.pushHudSnapshot();
  }

  public refillEmergencyWater() {
    if (this.isAtStationFort()) {
      this.refillWaterAtStation();
      return;
    }
    if (this.state.water >= this.state.maxWater - 1) {
      this.notify('Boiler water tank is already full.', 'info');
      return;
    }
    const wood = this.state.inventory.wood || 0;
    const coal = this.state.inventory.coal || 0;
    if (wood > 0) {
      this.state.inventory.wood = wood - 1;
    } else if (coal > 0) {
      this.state.inventory.coal = coal - 1;
    } else {
      this.notify('Requires 1 Hardwood or Coal to melt ice into boiler water, or refill at a Station Fort!', 'warn');
      return;
    }
    this.state.water = Math.min(this.state.maxWater, this.state.water + 24);
    soundEngine.playBuild();
    this.notify('Melted ice reserves into boiler tank (+24 Boiler Water).', 'good');
    this.pushHudSnapshot();
  }

  public rechargeElectricAtStation() {
    if (!this.isAtStationFort()) return;
    if (this.state.era !== 'electric') {
      this.notify('Power substation only supports Era III Breitspurbahn locomotives.', 'warn');
      return;
    }
    this.state.fuel = this.state.maxFuel;
    soundEngine.playBuild();
    this.notify('Station substation recharged all Breitspurbahn power cells!', 'good');
    this.pushHudSnapshot();
  }

  public assignCrewRole(crewId: string, role: NpcRole) {
    const c = this.state.crew.find((m) => m.id === crewId);
    if (!c) return;
    c.role = role;
    c.bark =
      role === 'guard'
        ? 'Weapons hot, standing guard on deck!'
        : role === 'mechanic'
          ? 'Keeping the barricades and cars patched up.'
          : role === 'gunner'
            ? 'Heading to the 150mm Howitzer carriage!'
            : 'Tending the engine to stretch our fuel reserves!';
    c.barkTimer = 4;
    soundEngine.playUiClick();
    this.pushHudSnapshot();
  }

  public executeMarketTrade(offerId: string) {
    if (this.encounterType !== 'market') return;
    const offer = this.marketOffers.find((o) => o.id === offerId);
    if (!offer || offer.stock <= 0) return;
    const have = this.state.inventory[offer.costId] || 0;
    if (have < offer.costQty) {
      this.notify(`Need ${offer.costQty} ${ITEM_DEFS[offer.costId].name}.`, 'warn');
      return;
    }
    this.state.inventory[offer.costId] = have - offer.costQty;
    this.addItem(offer.giveId, offer.giveQty);
    offer.stock -= 1;
    this.state.stats.tradesCompleted += 1;
    soundEngine.playBuild();
    this.notify(`Trade complete: +${offer.giveQty} ${ITEM_DEFS[offer.giveId].name}`, 'good');
    this.pushHudSnapshot();
  }

  public recruitFromMarket() {
    if (this.encounterType !== 'market' || !this.recruitAvailable) return;
    if (this.state.crew.length >= 4) {
      this.notify('Train crew is full (max 4 members).', 'warn');
      return;
    }
    const rations = this.state.inventory.ration || 0;
    const scrap = this.state.inventory.scrap || 0;
    if (rations < 2 || scrap < 8) {
      this.notify('Requires 2 Hot Rations & 8 Scrap Metal to recruit a new survivor.', 'warn');
      return;
    }
    this.state.inventory.ration = rations - 2;
    this.state.inventory.scrap = scrap - 8;
    this.recruitAvailable = false;

    const usedNames = new Set(this.state.crew.map((c) => c.name));
    const name = CREW_NAMES.find((n) => !usedNames.has(n)) || 'Alexei';
    const colors = ['#10b981', '#8b5cf6', '#ec4899', '#06b6d4'];
    const newMember: CrewMemberData = {
      id: `npc_${Date.now()}`,
      name,
      role: 'guard',
      activity: 'Patrolling',
      hp: 100,
      maxHp: 100,
      carIndex: Math.min(this.state.carCount - 1, this.state.crew.length % this.state.carCount),
      x: 0,
      z: getCarCenterZ(0),
      shirtColor: colors[this.state.crew.length % colors.length],
      bark: 'Glad to be aboard, Captain!',
      barkTimer: 5,
    };
    this.state.crew.push(newMember);
    this.rebuildCrew();
    soundEngine.playBuild();
    this.notify(`${name} joined your train crew!`, 'good');
    this.pushHudSnapshot();
  }

  public selectNextRouteNode(nodeId: string) {
    const cur = this.getCurrentRouteNode();
    if (!cur.nextIds.includes(nodeId)) return;
    const target = ROUTE_NODES.find((n) => n.id === nodeId);
    if (!target) return;
    this.state.nextNodeId = nodeId;
    soundEngine.playUiClick();
    this.notify(`Next rail switch set toward ${target.name} (${target.region}).`, 'info');
    this.pushHudSnapshot();
  }

  public repairAllAtStation() {
    if (!this.isAtStationFort()) return;
    const damaged = this.state.buildings.filter((b) => b.hp < b.maxHp);
    const injuredCrew = this.state.crew.filter((c) => c.hp < c.maxHp);
    if (damaged.length === 0 && injuredCrew.length === 0 && this.state.player.hp >= this.state.player.maxHp) {
      this.notify('All train cars and crew are already in top shape!', 'info');
      return;
    }
    const costScrap = Math.min(this.state.inventory.scrap || 0, Math.max(2, damaged.length * 2));
    this.state.inventory.scrap = Math.max(0, (this.state.inventory.scrap || 0) - costScrap);
    for (const b of this.state.buildings) b.hp = b.maxHp;
    for (const c of this.state.crew) c.hp = c.maxHp;
    this.state.player.hp = this.state.player.maxHp;
    soundEngine.playBuild();
    this.notify(`Station workshop repaired all structures and healed crew (-${costScrap} Scrap).`, 'good');
    this.pushHudSnapshot();
  }

  public executeStationTrade(offerId: string) {
    if (!this.isAtStationFort()) return;
    const offer = this.stationOffers.find((o) => o.id === offerId);
    if (!offer || offer.stock <= 0) return;
    const have = this.state.inventory[offer.costId] || 0;
    if (have < offer.costQty) {
      this.notify(`Need ${offer.costQty} ${ITEM_DEFS[offer.costId].name}.`, 'warn');
      return;
    }
    this.state.inventory[offer.costId] = have - offer.costQty;
    this.addItem(offer.giveId, offer.giveQty);
    offer.stock -= 1;
    this.state.stats.tradesCompleted += 1;
    soundEngine.playBuild();
    this.notify(`Station Trade: +${offer.giveQty} ${ITEM_DEFS[offer.giveId].name}`, 'good');
    this.pushHudSnapshot();
  }

  public recruitFromStation() {
    if (!this.isAtStationFort() || !this.stationRecruitAvailable) return;
    if (this.state.crew.length >= 4) {
      this.notify('Train crew is full (max 4 members).', 'warn');
      return;
    }
    const rations = this.state.inventory.ration || 0;
    const scrap = this.state.inventory.scrap || 0;
    if (rations < 2 || scrap < 6) {
      this.notify('Requires 2 Hot Rations & 6 Scrap Metal to hire a garrison mechanic.', 'warn');
      return;
    }
    this.state.inventory.ration = rations - 2;
    this.state.inventory.scrap = scrap - 6;
    this.stationRecruitAvailable = false;

    const usedNames = new Set(this.state.crew.map((c) => c.name));
    const name = CREW_NAMES.find((n) => !usedNames.has(n)) || 'Alexei';
    const colors = ['#10b981', '#8b5cf6', '#ec4899', '#06b6d4'];
    this.state.crew.push({
      id: `npc_${Date.now()}`,
      name,
      role: 'mechanic',
      activity: 'Patrolling',
      hp: 100,
      maxHp: 100,
      carIndex: Math.min(this.state.carCount - 1, this.state.crew.length % this.state.carCount),
      x: 0,
      z: getCarCenterZ(0),
      shirtColor: colors[this.state.crew.length % colors.length],
      bark: 'Ready to keep the train rolling out of the fortress!',
      barkTimer: 5,
    });
    this.rebuildCrew();
    soundEngine.playBuild();
    this.notify(`${name} from the station garrison joined your crew!`, 'good');
    this.pushHudSnapshot();
  }

  public setTutorialDismissed(dismissed: boolean) {
    this.state.tutorialDismissed = dismissed;
    soundEngine.playUiClick();
    this.pushHudSnapshot();
  }

  public toggleMute(): boolean {
    const next = !soundEngine.isMuted();
    soundEngine.setMuted(next);
    this.pushHudSnapshot();
    return next;
  }

  // ---------------- Core Simulation Loop ----------------

  private scheduleNextTick() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick() {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.phase === 'title') {
      this.updateTitleScene(dt);
    } else if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.updatePlaying(dt);
      }
    }

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.renderWorldOverlays();
    this.scheduleNextTick();
  }

  private updateTitleScene(dt: number) {
    this.titlePanTime += dt;
    const demoSpeed = 12;
    this.updateAtmosphereLighting(dt);
    this.updateTrainMotion(dt, demoSpeed);
    this.updateWorldScroll(dt, demoSpeed);
    this.updateProceduralChunks();
    this.updateSmokeAndParticles(dt, demoSpeed);

    // Smooth atmospheric camera orbit around the steaming train
    const angle = Math.PI / 4 + Math.sin(this.titlePanTime * 0.18) * 0.28;
    const dist = 36;
    const focusZ = -6 + Math.sin(this.titlePanTime * 0.12) * 3;
    this.camera.position.set(
      Math.sin(angle) * dist,
      25,
      focusZ + Math.cos(angle) * dist,
    );
    this.camera.lookAt(0, 1.8, focusZ);
  }

  private getPowerMetrics(): { powerUsed: number; powerCapacity: number } {
    const spec = ERA_SPECS[this.state.era];
    const genCount = this.state.buildings.filter((b) => b.type === 'generator').length;
    const tankCount = (this.state.carTypes || []).filter((t) => t === 'tank').length;
    const powerUsed =
      this.state.buildings.filter((b) => b.type === 'turret').length * 2 +
      this.state.buildings.filter((b) => b.type === 'electric_fence').length * 1 +
      (this.floodlightsOn ? this.state.buildings.filter((b) => b.type === 'floodlight').length : 0) +
      (this.headlightOn ? 1 : 0);
    const powerCapacity = spec.powerOutput + genCount * 3 + tankCount * 3;
    return { powerUsed, powerCapacity };
  }

  private updateCabTelemetry(dt: number, effectiveThrottle: number) {
    const spec = ERA_SPECS[this.state.era];
    const hasFuel = this.state.fuel > 0.1;
    const drySteam = this.state.era === 'steam' && this.state.water <= 0.1;
    const { powerUsed, powerCapacity } = this.getPowerMetrics();

    const targetPressure = !hasFuel
      ? 1.1
      : this.state.era === 'steam'
        ? (drySteam ? 3.2 : 6.2) + effectiveThrottle * 9.8
        : this.state.era === 'diesel'
          ? 4.0 + effectiveThrottle * 9.5
          : 7.5 + effectiveThrottle * 9.0;
    this.boilerPressureBar = THREE.MathUtils.damp(this.boilerPressureBar, targetPressure, 2.2, dt);

    const targetTemp = 34 + effectiveThrottle * 58 + (spec.era === 'steam' ? (drySteam ? 30 : 14) : 6);
    this.engineTempC = THREE.MathUtils.damp(this.engineTempC, targetTemp, 1.3, dt);

    const targetBrakePipe = this.brakeEngaged ? 1.8 : 5.0;
    this.brakePipeBar = THREE.MathUtils.damp(this.brakePipeBar, targetBrakePipe, 4.5, dt);

    const nominalV = spec.era === 'electric' ? 750 : spec.era === 'diesel' ? 110 : 24;
    const loadRatio = powerUsed / Math.max(1, powerCapacity);
    const sag = Math.max(0, loadRatio - 0.85) * 0.22;
    const targetV = !hasFuel ? nominalV * 0.15 : nominalV * (1 - sag);
    this.voltageV = THREE.MathUtils.damp(this.voltageV, targetV, 3.0, dt);
  }

  private getTrainMassTons(): number {
    let tons = ERA_LOCO_MASS_TONS[this.state.era] || 300;
    for (let i = 0; i < this.state.carCount; i++) {
      tons += CAR_MASS_TONS[this.state.carTypes[i] || 'flatcar'] || 35;
    }
    for (const v of this.vehicles) {
      if (v.mode === 'stowed') {
        tons += v.kind === 'mil_tank' ? 32 : v.kind === 'civ_car' ? 3 : 0.4;
      }
    }
    tons += Math.round(this.state.fuel * 0.25 + this.state.water * 0.2);
    return Math.round(tons);
  }

  private getCrewStaffing() {
    const mechanics = this.state.crew.filter((c) => c.role === 'mechanic').length;
    const stokers = this.state.crew.filter((c) => c.role === 'stoker').length;
    const gunners = this.state.crew.filter((c) => c.role === 'gunner').length;
    return {
      mechanics,
      stokers,
      gunners,
      reloadSpeedMult: 1 + Math.min(0.65, gunners * 0.28),
      craneSpeedMult: 1 + Math.min(0.85, mechanics * 0.35),
    };
  }

  private getBrakingDistM(): number {
    if (this.currentSpeed < 0.4) return 0;
    const massFactor = this.getTrainMassTons() / 620;
    const gradePenalty = this.currentGradePct < 0 ? 1 + Math.abs(this.currentGradePct) * 0.28 : 0.85;
    const wetPenalty = this.state.weather === 'rain' ? 1.18 : this.state.weather === 'blizzard' ? 1.32 : 1.0;
    const decel = Math.max(0.8, 4.2 / (massFactor * gradePenalty * wetPenalty));
    return Math.round((this.currentSpeed * this.currentSpeed) / (2 * decel) * 2.2);
  }

  private updatePlaying(dt: number) {
    const spec = ERA_SPECS[this.state.era];
    this.updateUpgradeAndEngineWear(dt);
    this.updateVehiclesAndRamps(dt);
    this.updateCraneRecovery(dt);
    this.updateDerelictCarsAndBases(dt);
    this.updateServiceStopsAndSwitches(dt);

    const condSpeedMult = this.engineCondition < 40 ? 0.8 : this.engineCondition < 65 ? 0.92 : 1.0;
    const forcedStop = Boolean(this.upgradeProgress || this.breakdown || this.craneRecovery);
    const effectiveThrottle =
      forcedStop || this.brakeEngaged || this.state.fuel <= 0 ? 0 : this.throttlePct / 100;
    const steamWaterPenalty = this.state.era === 'steam' && this.state.water <= 0.1 ? 0.45 : 1.0;

    // Route grade (% slope) smoothly interpolates per node
    const curNode = this.getCurrentRouteNode();
    const targetGrade = NODE_GRADE_PCT[curNode.id] ?? 0;
    this.currentGradePct = THREE.MathUtils.damp(this.currentGradePct, targetGrade, 0.35, dt);

    // Weight, tractive effort, grade resistance & wheel slip
    const massTons = this.getTrainMassTons();
    const baseMass = ERA_LOCO_MASS_TONS[this.state.era] + 90;
    const weightRatio = THREE.MathUtils.clamp(massTons / baseMass, 0.85, 2.35);
    const stokers = this.state.crew.filter((c) => c.role === 'stoker').length;
    const stokerSpeedMult = 1 + Math.min(0.16, stokers * 0.08);
    const maxPullSpeed = spec.maxSpeed * steamWaterPenalty * stokerSpeedMult * condSpeedMult;
    const gradePullOffset = -this.currentGradePct * 0.85; // uphill drags down, downhill speeds up

    // Wheel slip when slamming high throttle at low speed on wet rails or heavy grade
    const railWet = this.state.weather === 'rain' || this.state.weather === 'blizzard';
    const wantSlip =
      effectiveThrottle > 0.72 &&
      this.currentSpeed < 7.5 &&
      (railWet || this.currentGradePct > 1.4 || weightRatio > 1.55);
    this.wheelSlipActive = wantSlip;
    const slipTraction = wantSlip ? 0.58 : 1.0;
    if (wantSlip) {
      this.wheelSlipTimer -= dt;
      if (this.wheelSlipTimer <= 0) {
        this.wheelSlipTimer = 0.09;
        this.spawnParticles(
          Math.random() < 0.5 ? -TRACK_GAUGE / 2 : TRACK_GAUGE / 2,
          0.22,
          LOCO_Z + (Math.random() - 0.5) * 3,
          0xfef08a,
          2,
          2.0,
        );
      }
    }

    let nextSpeed = this.currentSpeed;
    if (this.brakeEngaged || forcedStop) {
      // Heavy consists & downhill grades take noticeably longer to brake!
      const brakeMassMult = THREE.MathUtils.clamp(1.25 / weightRatio, 0.42, 1.15);
      const brakeGradeMult = this.currentGradePct < 0 ? 1 / (1 + Math.abs(this.currentGradePct) * 0.22) : 1.18;
      const wetBrakeMult = this.state.weather === 'blizzard' ? 0.72 : this.state.weather === 'rain' ? 0.84 : 1.0;
      const brakeDecel = 5.4 * brakeMassMult * brakeGradeMult * wetBrakeMult;
      nextSpeed = Math.max(0, nextSpeed - brakeDecel * dt);
    } else {
      const tractiveAccel =
        ((effectiveThrottle * (maxPullSpeed * 0.46) * slipTraction) / weightRatio) +
        gradePullOffset * 0.65;
      const aeroDrag = 0.14 * nextSpeed;
      nextSpeed += (tractiveAccel - aeroDrag) * dt;
      const speedCap =
        this.currentGradePct < -0.5 ? maxPullSpeed * 1.16 : maxPullSpeed * Math.max(0.68, 1 - Math.max(0, this.currentGradePct) * 0.06);
      nextSpeed = THREE.MathUtils.clamp(nextSpeed, 0, speedCap);
    }
    this.currentSpeed = nextSpeed;
    this.slackJolt = THREE.MathUtils.damp(this.slackJolt, 0, 5.5, dt);
    this.updateCabTelemetry(dt, effectiveThrottle);

    const gradeBurnMult = this.currentGradePct > 0.5 ? 1 + this.currentGradePct * 0.14 : this.currentGradePct < -0.5 ? 0.78 : 1.0;
    const burnMult = Math.max(0.55, 1 - stokers * 0.18) * (0.85 + weightRatio * 0.22) * gradeBurnMult;
    if (this.state.weather === 'rain' && this.state.water < this.state.maxWater) {
      this.state.water = Math.min(this.state.maxWater, this.state.water + 0.45 * dt);
    }
    if (this.state.era === 'steam' && effectiveThrottle > 0.01 && this.state.water > 0) {
      const prevW = this.state.water;
      this.state.water = Math.max(0, this.state.water - 0.14 * effectiveThrottle * burnMult * dt);
      if (prevW > 0 && this.state.water <= 0.05) {
        this.notify('Boiler water empty! Stop beside a Water Tower [E] or Station Fort!', 'danger');
      }
    }

    // Engine & gunfire noise level decays gradually
    this.soundNoiseLevel = Math.max(
      effectiveThrottle * 22 * spec.noiseFactor,
      this.soundNoiseLevel - dt * 14,
    );
    this.encounterCooldown = Math.max(0, this.encounterCooldown - dt);

    if (effectiveThrottle > 0.01 && this.state.fuel > 0) {
      const burn =
        spec.fuelBurnPerSec * (0.32 + effectiveThrottle * 0.68) * burnMult * dt;
      this.state.fuel = Math.max(0, this.state.fuel - burn);
      if (this.state.fuel <= 0.01) {
        this.state.fuel = 0;
        this.state.throttle = 0;
        this.throttlePct = 0;
        this.brakeEngaged = true;
        this.spawnScavengeNodesAroundTrain();
        this.notify(
          `Out of ${spec.fuelName}! Emergency stop—refuel or scavenge nearby tracks!`,
          'danger',
        );
        soundEngine.playAlert(true);
      }
    }

    // Generator solar recharge for Electric era
    const genCount = this.state.buildings.filter((b) => b.type === 'generator').length;
    if (this.state.era === 'electric' && genCount > 0 && this.state.fuel < this.state.maxFuel) {
      this.state.fuel = Math.min(this.state.maxFuel, this.state.fuel + genCount * 0.18 * dt);
    }

    // Distance, Route Progression & Day/Night cycle
    const dKm = (this.currentSpeed * dt) / 28;
    this.state.distanceKm += dKm;
    if (dKm > 0.0001 && !(this.sandboxMode && this.sandboxGodMode)) {
      this.engineAgeKm += dKm;
    }
    this.updateRouteAndBiome(dt, dKm);
    if (this.sandboxMode && this.sandboxInfiniteResources) {
      this.state.fuel = this.state.maxFuel;
      this.state.water = this.state.maxWater;
    }
    if (!this.sandboxTimeFrozen) {
      this.state.timeOfDay = (this.state.timeOfDay + dt * 0.0045) % 1;
      if (this.state.timeOfDay < dt * 0.0045) {
        this.state.day += 1;
        this.state.stats.daysSurvived = this.state.day;
        this.notify(`Day ${this.state.day} dawns across the ash rails.`, 'info');
      }
    }

    this.updateWeather(dt);
    this.updateRoutePassages(dt);
    this.updateAtmosphereLighting(dt);
    this.updateTrainMotion(dt, this.currentSpeed);
    this.updateWorldScroll(dt, this.currentSpeed);
    this.updateProceduralChunks();
    this.updateTrackObstacles(dt);
    this.updateTracksideEvents(dt);
    this.updateEnemyForts(dt);
    soundEngine.updateTrainRhythm(dt, this.currentSpeed, this.state.era);
    soundEngine.updateWeatherAmbient(dt, this.state.weather, this.phase === 'playing');

    // Player survival, howitzer artillery, vision/LOS & movement
    this.updatePlayer(dt);
    this.updateHowitzer(dt);
    this.updateVisionAndFlashlight(dt);
    this.updateFarming(dt);
    this.updateBuildGhost();

    // Stopped-train horde threat logic
    this.updateStoppedThreatAndSpawns(dt);

    // Parallel Train Encounters
    this.updateEncounters(dt);

    // Crew AI, Station Guards, Turrets, Enemies, Projectiles, Shells, Flares, Craters, Hazards, Particles
    this.updateCrewAI(dt);
    this.updateStationGuards(dt);
    this.updateTurrets(dt);
    this.updateBattleCars(dt);
    this.updateEnemies(dt);
    this.updateEnemyVisibility();
    this.updateProjectiles(dt);
    this.updateArtilleryShells(dt);
    this.updateFlares(dt);
    this.updateCraters(dt);
    this.updateEnemyGrenadesAndHazards(dt);
    this.updateFloatingTexts(dt);
    this.updateSmokeAndParticles(dt, this.currentSpeed);

    // Camera follow with smooth damping + shake
    this.updateCamera(dt);

    // Notifications TTL & Auto-save
    for (let i = this.notifications.length - 1; i >= 0; i--) {
      this.notifications[i].ttl -= dt;
      if (this.notifications[i].ttl <= 0) this.notifications.splice(i, 1);
    }
    this.autoSaveTimer += dt;
    if (this.autoSaveTimer >= 30) {
      this.autoSaveTimer = 0;
      saveGameToSlot('auto', this.exportSaveState());
    }

    // Throttled HUD sync (~10Hz)
    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.1) {
      this.hudSyncAccum = 0;
      this.pushHudSnapshot();
    }
  }

  private getCurrentRouteNode(): RouteNode {
    return ROUTE_NODES.find((n) => n.id === this.state.currentNodeId) || ROUTE_NODES[0];
  }

  private getNextRouteNode(): RouteNode {
    return ROUTE_NODES.find((n) => n.id === this.state.nextNodeId) || ROUTE_NODES[1];
  }

  private setStationFortVisibility(visible: boolean) {
    this.stationFortMesh.visible = visible;
    for (const g of this.stationGuards) {
      g.mesh.group.visible = visible;
    }
  }

  private isAtStationFort(): boolean {
    const cur = this.getCurrentRouteNode();
    return (
      cur.biome === 'station_fort' &&
      this.stationFortMesh.visible &&
      this.stationFortZ >= -24 &&
      this.stationFortZ <= 12
    );
  }

  private applyBiomeToScenery(biome: BiomeType) {
    for (let i = 0; i < this.landmarks.length; i++) {
      const lm = this.landmarks[i];
      if (lm.kind === 'parked_train') {
        lm.group.visible = biome === 'yard' || (biome === 'city' && i % 2 === 0);
      } else if (lm.kind === 'yard_gantry') {
        lm.group.visible = biome === 'yard';
      } else if (lm.kind === 'farmland') {
        lm.group.visible = biome === 'plains' || biome === 'station_fort';
      } else if (lm.kind === 'small_fort_workshop') {
        lm.group.visible = biome === 'yard' || biome === 'plains';
      } else if (lm.kind === 'rubble_pile') {
        lm.group.visible = biome === 'city' || biome === 'yard' || i % 2 === 0;
      } else {
        // Ruins, war-torn zones, overgrown groves, abandoned convoys & watchtowers always keep the map alive!
        lm.group.visible = true;
      }
    }
  }

  private updateRouteAndBiome(dt: number, dKm: number) {
    const cur = this.getCurrentRouteNode();
    this.state.segmentProgressKm += dKm;

    // Station fortress has a FIXED world position: it scrolls past at train speed and stays still when stopped!
    if (this.stationFortMesh.visible) {
      if (this.currentSpeed > 0.01) {
        this.stationFortZ -= this.currentSpeed * dt;
        if (this.stationFortZ < -95) {
          this.setStationFortVisibility(false);
        }
      }
      this.stationFortMesh.position.z = this.stationFortZ;
    }

    if (this.state.segmentProgressKm >= cur.segmentKm) {
      const next = this.getNextRouteNode();
      this.state.currentNodeId = next.id;
      this.state.segmentProgressKm = 0;
      this.state.nextNodeId = next.nextIds[0] || ROUTE_NODES[0].id;
      this.applyBiomeToScenery(next.biome);

      if (next.biome === 'station_fort') {
        this.state.visitedStationFort = true;
        if (next.id === 'prague_fort') {
          this.state.reachedPragueFort = true;
          const curLoop = this.state.expeditionLoops || 0;
          if (this.victoryShownForLoop <= curLoop) {
            this.victoryShownForLoop = curLoop + 1;
            this.victoryTriggerPending = true;
          }
        }
        this.stationFortZ = 56;
        this.stationFortMesh.position.set(-8.8, 0, this.stationFortZ);
        this.setStationFortVisibility(true);
        this.stationOffers = createMarketOffers(this.state.era);
        this.stationRecruitAvailable = this.state.crew.length < 4;
        this.threatLevel = 0;
        soundEngine.playHorn(this.state.era);
        this.radioFeed = `${next.name} beacon detected ahead — platform ready for docking.`;
        this.notify(
          `Approaching ${next.name}! Engage Brake [F] or use Cab [K] beside the platform to dock.`,
          'good',
        );
      } else if (next.biome === 'city') {
        this.radioFeed = `Warning! Entering ruined city zone ${next.name}. Heavy infected & sniper activity reported.`;
        this.notify(
          `Entering ${next.name} (${next.region}) — High-Threat City Ruins! Stay alert!`,
          'danger',
        );
        if (this.crewRuntimes[0]) {
          this.crewRuntimes[0].data.bark = CREW_BARKS.cityWarn[0];
          this.crewRuntimes[0].data.barkTimer = 5;
        }
      } else if (next.biome === 'yard') {
        this.radioFeed = `Entering ${next.name} — old switchyard rich in scrap and diesel.`;
        this.notify(
          `Entering ${next.name} — Rail Yard & Old Depot. Salvage freight wrecks ahead!`,
          'info',
        );
      } else {
        this.radioFeed = `Open track in ${next.name} (${next.region}). Monitor body warmth and weather.`;
        this.notify(
          `Entering ${next.name} (${next.region}) — Open steppe & abandoned farmlands.`,
          'good',
        );
      }
    }
  }

  private updateStationGuards(dt: number) {
    if (!this.stationFortMesh.visible) return;
    const t = performance.now() * 0.001;
    for (const g of this.stationGuards) {
      const worldX = g.localX;
      const worldZ = this.stationFortZ + g.localZ;
      g.mesh.group.position.set(worldX, 0.8, worldZ);
      g.attackCd = Math.max(0, g.attackCd - dt);

      // Scan for enemies near the fortress perimeter
      let nearest: ActiveEnemy | null = null;
      let bestDist = 20;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - worldX, e.z - worldZ);
        if (d < bestDist) {
          bestDist = d;
          nearest = e;
        }
      }

      if (nearest) {
        const angle = Math.atan2(nearest.x - worldX, nearest.z - worldZ);
        g.mesh.group.rotation.y = angle;
        if (g.attackCd <= 0) {
          g.attackCd = 0.95;
          soundEngine.playGunshot(false);
          this.spawnProjectile(
            worldX + Math.sin(angle) * 0.5,
            0.8 + 1.05,
            worldZ + Math.cos(angle) * 0.5,
            Math.sin(angle) * 32,
            Math.cos(angle) * 32,
            26,
            false,
          );
        }
      } else {
        // Guard idle scanning motion facing the track (+X = PI/2)
        g.mesh.group.rotation.y = Math.PI / 2 + Math.sin(t * 0.9 + g.phase) * 0.55;
      }
    }
  }

  private updateWeather(dt: number) {
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 42 + Math.random() * 28;
      const node = this.getCurrentRouteNode();
      const pool: WeatherType[] =
        node.biome === 'city'
          ? ['fog', 'rain', 'clear', 'blizzard']
          : node.biome === 'station_fort'
            ? ['clear', 'clear', 'rain', 'fog']
            : node.id === 'ural_yard' || node.id === 'warsaw_ruins' || node.id === 'kiev_plains'
              ? ['blizzard', 'blizzard', 'fog', 'clear', 'rain']
              : ['clear', 'rain', 'fog', 'blizzard'];
      const next = pool[Math.floor(Math.random() * pool.length)];
      if (next !== this.state.weather) {
        this.state.weather = next;
        const info = WEATHER_INFO[next];
        this.radioFeed = `Weather Report: ${info.label} sweeping across ${node.region}.`;
        this.notify(
          next === 'blizzard'
            ? 'BLIZZARD! Take shelter in an Enclosed/Greenhouse car or stand near a Stove!'
            : next === 'rain'
              ? 'Heavy rain — boiler water refills automatically; watch your body temp.'
              : next === 'fog'
                ? 'Thick ash fog rolling over the tracks — visibility reduced!'
                : 'Skies clearing along the rail corridor.',
          next === 'blizzard' ? 'warn' : 'info',
        );
      }
    }

    const w = this.state.weather;
    if (w !== 'rain' && w !== 'blizzard') {
      this.weatherMesh.visible = false;
      return;
    }

    this.weatherMesh.visible = true;
    const mat = this.weatherMesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(w === 'rain' ? 0x7dd3fc : 0xf8fafc);
    mat.opacity = w === 'rain' ? 0.56 : 0.78;

    const fallSpeed = w === 'rain' ? 23 : 6.2;
    const windX = w === 'rain' ? -1.5 : -4.8;
    for (let i = 0; i < this.weatherParticles.length; i++) {
      const p = this.weatherParticles[i];
      p.y -= fallSpeed * p.vy * dt;
      p.x += (windX + p.vx) * dt;
      p.z -= this.currentSpeed * 0.45 * dt;
      if (p.y < 0.2) {
        p.y = 14 + Math.random() * 3;
        p.x = (Math.random() - 0.5) * 34;
        p.z = (Math.random() - 0.5) * 44;
      }
      if (p.x < -17) p.x += 34;
      if (p.z < -22) p.z += 44;

      _dummy.position.set(this.camFocus.x + p.x, p.y, this.camFocus.z + p.z);
      _dummy.rotation.set(0, 0, w === 'rain' ? 0.08 : 0.32);
      if (w === 'rain') {
        _dummy.scale.set(0.8, 1.35, 0.8);
      } else {
        _dummy.scale.set(2.4, 0.25, 2.4);
      }
      _dummy.updateMatrix();
      this.weatherMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.weatherMesh.instanceMatrix.needsUpdate = true;
  }

  private updateTrackObstacles(dt: number) {
    const curNode = this.getCurrentRouteNode();
    if (!this.activeObstacle) {
      if (this.currentSpeed > 3.2 && curNode.biome !== 'station_fort' && this.encounterType === 'none') {
        this.obstacleSpawnTimer -= dt;
        if (this.obstacleSpawnTimer <= 0) {
          this.obstacleSpawnTimer = 44 + Math.random() * 24;
          const kinds: ObstacleKind[] = ['fallen_log', 'bandit_barricade', 'derailed_wagon'];
          const kind = kinds[Math.floor(Math.random() * kinds.length)];
          const mesh = buildTrackObstacleMesh(kind, this.textures);
          mesh.position.set(0, 0, 66);
          this.scene.add(mesh);
          this.activeObstacle = { kind, z: 66, mesh };
          const info = OBSTACLE_INFO[kind];
          this.radioFeed = `TRACK BLOCKADE: ${info.name} ahead! Brake [F] or smash through with a Cowcatcher!`;
          soundEngine.playAlert(true);
          this.notify(`WARNING! ${info.name} blocking the rails ahead!`, 'danger');
        }
      }
      return;
    }

    if (this.currentSpeed > 0.01) {
      this.activeObstacle.z -= this.currentSpeed * dt;
      this.activeObstacle.mesh.position.z = this.activeObstacle.z;
    }

    if (this.activeObstacle.z <= 10.5) {
      const obs = this.activeObstacle;
      const info = OBSTACLE_INFO[obs.kind];
      this.scene.remove(obs.mesh);
      this.activeObstacle = null;

      if (this.state.hasCowcatcher && !info.heavy) {
        this.addItem('scrap', info.scrapReward);
        this.addItem('wood', info.woodReward);
        this.camShake = Math.max(this.camShake, 0.28);
        this.spawnParticles(0, 1.0, 10.5, 0xf59e0b, 14, 4);
        soundEngine.playBuild();
        this.radioFeed = `Cowcatcher smashed ${info.name}! (+${info.scrapReward} Scrap, +${info.woodReward} Wood)`;
        this.notify(
          `COWCATCHER BREACH! Shattered ${info.name} (+${info.scrapReward} Scrap, +${info.woodReward} Wood)!`,
          'good',
        );
      } else {
        const impactSpeed = this.currentSpeed;
        this.currentSpeed = 0;
        this.state.throttle = 0;
        this.throttlePct = 0;
        this.brakeEngaged = true;
        this.camShake = 0.65;
        this.spawnParticles(0, 1.1, 10.5, 0xef4444, 18, 5);
        soundEngine.playAlert(true);

        if (impactSpeed > 5.5) {
          this.damagePlayer(14, false);
          const frontBuilding = this.state.buildings[0];
          if (frontBuilding) {
            frontBuilding.hp -= 55;
            if (frontBuilding.hp <= 0) this.destroyBuilding(frontBuilding.id);
          }
        }
        this.addItem('scrap', 2);
        this.radioFeed = `RAIL COLLISION! Train halted against ${info.name}.`;
        this.notify(
          `CRASH! Train slammed into ${info.name} and stopped! Mount a Cowcatcher or brake earlier.`,
          'danger',
        );
      }
      this.pushHudSnapshot();
    }
  }

  private updateAtmosphereLighting(dt: number) {
    const biome = this.getCurrentRouteNode().biome;
    const biomeInfo = BIOME_INFO[biome];
    const weatherInfo = WEATHER_INFO[this.state.weather];

    // Daylight curve: 0.25=noon, 0.75=midnight (darker, steeper night falloff)
    const sunAngle = this.state.timeOfDay * Math.PI * 2;
    const rawSun = Math.sin(sunAngle) * 0.5 + 0.5;
    const dayFactor = THREE.MathUtils.clamp(Math.pow(rawSun, 1.45), 0.015, 1);
    const nightStrength = 1 - dayFactor;

    const tunnelMult = 1 - this.tunnelDim * 0.78;
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.04, 0.9, dayFactor) * tunnelMult;
    this.keyLight.intensity = (0.12 + dayFactor * 2.1) * weatherInfo.lightMult * tunnelMult;
    this.keyLight.color
      .setHex(0x4b6b9c)
      .lerp(_color.setHex(0xffdca8), THREE.MathUtils.clamp(dayFactor * 1.35, 0, 1));
    this.hemiLight.intensity = (0.09 + dayFactor * 0.72) * (0.65 + weatherInfo.lightMult * 0.35) * tunnelMult;
    this.rimLight.intensity = (0.06 + dayFactor * 0.4) * tunnelMult;

    const bgDay = _color.setHex(biomeInfo.fogHex);
    const bgNight = _vec3A.set(0.012, 0.018, 0.034);
    const r = THREE.MathUtils.lerp(bgNight.x, bgDay.r, dayFactor);
    const g = THREE.MathUtils.lerp(bgNight.y, bgDay.g, dayFactor);
    const b = THREE.MathUtils.lerp(bgNight.z, bgDay.b, dayFactor);
    (this.scene.background as THREE.Color).lerp(_color.setRGB(r, g, b), Math.min(1, dt * 2));
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.scene.background as THREE.Color);
      const offTrackBoost = Math.min(1, Math.max(0, Math.abs(this.state.player.x) - 14) / 70);
      const exploreDensityMult = 1 - offTrackBoost * 0.42;
      const reconFogMult = this.birdsEyeView ? 0.38 : 1.0;
      this.scene.fog.density = THREE.MathUtils.damp(
        this.scene.fog.density,
        (0.013 + nightStrength * 0.0045 + weatherInfo.fogBoost) * exploreDensityMult * reconFogMult,
        2.5,
        dt,
      );
    }

    // Morph ground color, wetness sheen & snow frost smoothly by region & weather
    const groundMat = this.groundMesh.material as THREE.MeshStandardMaterial;
    const isRain = this.state.weather === 'rain';
    const isBlizz = this.state.weather === 'blizzard';
    const targetGroundHex = isBlizz ? 0xb8c4cc : biomeInfo.groundTint;
    _color.setHex(targetGroundHex);
    if (isRain) _color.multiplyScalar(0.72);
    groundMat.color.lerp(_color, Math.min(1, dt * 1.5));
    const targetRough = isRain ? 0.5 : isBlizz ? 0.86 : 0.95;
    const targetMetal = isRain ? 0.14 : 0.02;
    groundMat.roughness = THREE.MathUtils.damp(groundMat.roughness, targetRough, 1.8, dt);
    groundMat.metalness = THREE.MathUtils.damp(groundMat.metalness, targetMetal, 1.8, dt);

    const floodCount = this.floodlightsOn
      ? this.state.buildings.filter((b) => b.type === 'floodlight').length
      : 0;
    this.locoLight.intensity = this.headlightOn
      ? (2.15 - dayFactor * 1.45) * (58 + floodCount * 16)
      : 0;

    if (this.locoObj) {
      const beamMult = this.headlightOn ? 0.3 + nightStrength * 1.05 : 0;
      for (const mat of this.locoObj.headlightBeamMats) {
        const m = mat as THREE.MeshBasicMaterial | THREE.SpriteMaterial;
        const base = (m.userData.baseOpacity as number | undefined) ?? 0.5;
        m.opacity = THREE.MathUtils.clamp(base * beamMult, 0, 1);
      }
    }

    const stormFlicker =
      this.state.weather === 'rain' || this.state.weather === 'blizzard'
        ? 0.88 + Math.sin(performance.now() * 0.017) * 0.08 + Math.sin(performance.now() * 0.043) * 0.04
        : 1.0;

    this.cabDeckLight.intensity = (1.4 + nightStrength * 7.5) * stormFlicker;
    if (this.fireboxLight) {
      const fPulse = 0.86 + Math.sin(performance.now() * 0.014) * 0.14 + Math.sin(performance.now() * 0.031) * 0.06;
      const throttleBoost = this.state.throttle > 0 ? 1.35 : 0.85;
      this.fireboxLight.intensity = (1.8 + nightStrength * 5.2) * fPulse * throttleBoost;
    }
    for (const fl of this.deckFloodLights) {
      fl.intensity = fl.userData.assigned && this.floodlightsOn ? (3.2 + nightStrength * 15) * stormFlicker : 0;
    }

    // Dynamic muzzle flash light decay
    if (this.muzzleLight) {
      this.muzzleFlashIntensity = THREE.MathUtils.damp(this.muzzleFlashIntensity, 0, 26, dt);
      this.muzzleLight.intensity = this.muzzleFlashIntensity;
    }

    // Active illumination flare bright helium light
    if (this.flareLight) {
      if (this.activeFlares.length > 0) {
        const fl = this.activeFlares[this.activeFlares.length - 1];
        const fade = Math.min(1, fl.life / 2.2);
        this.flareLight.color.setHex(fl.colorHex);
        this.flareLight.position.set(fl.x, fl.y, fl.z);
        this.flareLight.intensity = (42 + Math.sin(performance.now() * 0.022) * 8) * fade;
      } else {
        this.flareLight.intensity = 0;
      }
    }

    const glowMult = (0.35 + nightStrength * 0.95) * stormFlicker;
    const floodMult = this.floodlightsOn ? (0.32 + nightStrength * 1.05) * stormFlicker : 0;
    for (const obj of this.buildingGlowObjs) {
      const mult = obj.userData.isFloodGlow ? floodMult : glowMult;
      const mat = (obj as THREE.Mesh | THREE.Sprite).material as THREE.MeshBasicMaterial | THREE.SpriteMaterial;
      const base =
        (mat.userData.baseOpacity as number | undefined) ??
        (obj.userData.baseOpacity as number | undefined) ??
        0.5;
      mat.opacity = THREE.MathUtils.clamp(base * mult, 0, 1);
    }
    for (const obj of this.landmarkGlowObjs) {
      const mat = (obj as THREE.Mesh | THREE.Sprite).material as THREE.MeshBasicMaterial | THREE.SpriteMaterial;
      const base =
        (mat.userData.baseOpacity as number | undefined) ??
        (obj.userData.baseOpacity as number | undefined) ??
        0.5;
      mat.opacity = THREE.MathUtils.clamp(base * glowMult, 0, 1);
    }

    if (this.parallelTrainGroup) {
      this.parallelTrainGroup.group.traverse((child) => {
        if (child.userData.isGlow) {
          const mat = (child as THREE.Mesh | THREE.Sprite).material as THREE.MeshBasicMaterial | THREE.SpriteMaterial;
          const base = (mat.userData.baseOpacity as number | undefined) ?? 0.6;
          mat.opacity = THREE.MathUtils.clamp(base * glowMult, 0, 1);
        }
      });
    }

    if (this.bloomPass) {
      this.bloomPass.strength = 0.34 + nightStrength * 0.42;
      this.bloomPass.radius = 0.55 + nightStrength * 0.22;
    }

    // Drift ambient pollen / dust motes lazily around the active player/camera anchor
    if (this.ambientMotesMesh) {
      const mMat = this.ambientMotesMesh.material as THREE.MeshBasicMaterial;
      mMat.color.setHex(nightStrength > 0.55 ? 0xfb923c : 0xfde68a);
      mMat.opacity = this.state.weather === 'rain' ? 0.14 : 0.34 + dayFactor * 0.2;
      const now = performance.now() * 0.001;
      const ax = this.state.player.x;
      const az = this.state.player.z;
      for (let i = 0; i < this.ambientMotes.length; i++) {
        const m = this.ambientMotes[i];
        m.x += (m.vx + Math.sin(now * 0.6 + m.phase) * 0.28) * dt;
        m.y += Math.sin(now * 0.9 + m.phase) * 0.18 * dt;
        m.z += (m.vz - this.currentSpeed * 0.32) * dt;
        if (m.x - ax > 32) m.x -= 64;
        if (m.x - ax < -32) m.x += 64;
        if (m.z - az > 32) m.z -= 64;
        if (m.z - az < -32) m.z += 64;
        if (m.y < 0.4) m.y = 7.2;
        if (m.y > 8.2) m.y = 0.6;
        _dummy.position.set(m.x, m.y, m.z);
        _dummy.rotation.set(0, now + m.phase, 0);
        const s = 0.7 + Math.sin(now * 2.2 + m.phase) * 0.35;
        _dummy.scale.set(s, s, s);
        _dummy.updateMatrix();
        this.ambientMotesMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.ambientMotesMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateTrainMotion(dt: number, speed: number) {
    if (!this.locoObj) return;
    const wheelDelta = speed * dt * 1.4;
    for (const w of this.locoObj.wheels) {
      w.rotation.x += wheelDelta;
    }
    for (const rod of this.locoObj.rods) {
      rod.position.y = 0.66 + Math.sin(this.worldScrollZ * 1.4) * 0.14;
      rod.position.z = LOCO_Z + Math.cos(this.worldScrollZ * 1.4) * 0.16;
    }
    const spadesDeployed = speed <= 4.8 && this.state.throttle <= 1;
    const spadeTargetY = spadesDeployed ? 0.36 : 0.88;
    for (let ci = 0; ci < this.carObjs.length; ci++) {
      const car = this.carObjs[ci];
      for (const w of car.wheels) {
        w.rotation.x += wheelDelta;
      }
      const spL = car.group.getObjectByName('spadeLeft');
      const spR = car.group.getObjectByName('spadeRight');
      if (spL) spL.position.y = THREE.MathUtils.damp(spL.position.y, spadeTargetY, 9, dt);
      if (spR) spR.position.y = THREE.MathUtils.damp(spR.position.y, spadeTargetY, 9, dt);

      // Bogie suspension rocking from cannon/howitzer/tank-on-deck recoil!
      const roll = this.carRecoilRoll[ci] ?? 0;
      let rollVel = this.carRecoilRollVel[ci] ?? 0;
      rollVel += (-roll * 42 - rollVel * 7.5) * dt;
      const nextRoll = roll + rollVel * dt;
      this.carRecoilRoll[ci] = nextRoll;
      this.carRecoilRollVel[ci] = rollVel;
      this.carRecoilPitch[ci] = THREE.MathUtils.damp(this.carRecoilPitch[ci] ?? 0, 0, 8.5, dt);
      car.group.rotation.z = nextRoll;
      car.group.rotation.x = this.carRecoilPitch[ci];
    }
    // Lateral recoil jolt, slack-action coupler surge & suspension bob when moving
    this.trainRecoilX = THREE.MathUtils.damp(this.trainRecoilX, 0, 10, dt);
    const slackOffset = Math.sin(performance.now() * 0.04) * this.slackJolt * 0.14;
    this.trainRoot.position.x = this.trainRecoilX;
    this.trainRoot.position.z = slackOffset;
    this.trainRoot.position.y = speed > 0.5 ? Math.sin(this.worldScrollZ * 2.2) * 0.025 : 0;

    // Emergency brake wheel spark showers
    if (this.brakeEngaged && speed > 2.5) {
      this.brakeSparkTimer -= dt;
      if (this.brakeSparkTimer <= 0) {
        this.brakeSparkTimer = 0.06;
        const side = Math.random() < 0.5 ? -TRACK_GAUGE / 2 : TRACK_GAUGE / 2;
        const carIdx = Math.floor(Math.random() * this.state.carCount);
        const cz = getCarCenterZ(carIdx) + (Math.random() - 0.5) * 4;
        this.spawnParticles(side, 0.25, cz, 0xfbbf24, 2, 2.2);
      }
    }

    // Dynamic steam/smoke leaks on damaged train cars (carIntegrity < 55)
    this.steamLeakTimer -= dt;
    if (this.steamLeakTimer <= 0 && Array.isArray(this.state.carIntegrity)) {
      this.steamLeakTimer = 0.26;
      for (let i = 0; i < this.state.carCount; i++) {
        if ((this.state.carIntegrity[i] ?? 100) < 55) {
          const cz = getCarCenterZ(i) + (Math.random() - 0.5) * 3;
          const col = (this.state.carIntegrity[i] ?? 100) < 30 ? 0x334155 : 0xcbd5e1;
          this.spawnParticles((Math.random() - 0.5) * 1.8, CAR_DECK_Y + 0.5, cz, col, 1, 1.1);
        }
      }
    }
  }

  private updateWorldScroll(dt: number, speed: number) {
    if (speed <= 0.01) return;
    const dz = speed * dt;
    this.worldScrollZ += dz;

    // Ground & ballast PBR texture UV scroll (color + bump stay pixel-locked)
    this.textures.wastelandGround.offset.y -= dz * 0.066;
    this.textures.wastelandGroundBump.offset.y -= dz * 0.066;
    this.textures.ballastTex.offset.y -= dz * (42 / 220);
    this.textures.ballastBump.offset.y -= dz * (42 / 220);

    // Sleepers
    for (let i = 0; i < this.sleeperZ.length; i++) {
      let z = this.sleeperZ[i] - dz;
      if (z < -95) z += 176;
      this.sleeperZ[i] = z;
      const trackIdx = i % 2;
      _dummy.position.set(trackIdx === 0 ? 0 : PARALLEL_TRACK_X, 0.072, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.sleepersMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sleepersMesh.instanceMatrix.needsUpdate = true;

    // Poles, crossarms & sagging telegraph wire spans
    for (let i = 0; i < this.poleZ.length; i++) {
      let z = this.poleZ[i] - dz;
      if (z < -95) z += 196;
      this.poleZ[i] = z;
      _dummy.position.set(-6.4, 3.1, z);
      _dummy.rotation.set(0, 0, 0.04);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.polesMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(-6.2, 5.55, z);
      _dummy.rotation.set(0, 0, 0.04);
      _dummy.updateMatrix();
      this.poleCrossarmsMesh.setMatrixAt(i, _dummy.matrix);

      // Move 3 sagging wires attached to this pole
      const baseIdx = i * 3;
      const hideWrap = z > 86;
      for (let w = 0; w < 3; w++) {
        const line = this.telegraphWireLines[baseIdx + w];
        if (line) {
          line.position.z = z;
          line.visible = !hideWrap;
        }
      }
    }
    this.polesMesh.instanceMatrix.needsUpdate = true;
    this.poleCrossarmsMesh.instanceMatrix.needsUpdate = true;

    // Trackside kilometer posts along +X edge
    for (let i = 0; i < this.kmPostZ.length; i++) {
      let z = this.kmPostZ[i] - dz;
      if (z < -95) z += 200;
      this.kmPostZ[i] = z;
      _dummy.position.set(3.45, 0.5, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.kmPostsMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.kmPostsMesh.instanceMatrix.needsUpdate = true;

    // Scroll fading tire/tread rut decals behind the train
    for (let i = this.tireRuts.length - 1; i >= 0; i--) {
      const rut = this.tireRuts[i];
      rut.mesh.position.z -= dz;
      if (rut.mesh.position.z < -120) {
        this.scene.remove(rut.mesh);
        rut.mat.dispose();
        this.tireRuts.splice(i, 1);
      }
    }

    // Ground biome patches
    for (let i = 0; i < this.patchData.length; i++) {
      const p = this.patchData[i];
      p.z -= dz;
      if (p.z < -95) p.z += 190;
      _dummy.position.set(p.x, 0.014, p.z);
      _dummy.rotation.set(0, i * 0.7, 0);
      _dummy.scale.set(p.sx, 1, p.sz);
      _dummy.updateMatrix();
      this.groundPatchesMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.groundPatchesMesh.instanceMatrix.needsUpdate = true;

    // Grass tufts
    for (let i = 0; i < this.grassData.length; i++) {
      const g = this.grassData[i];
      g.z -= dz;
      if (g.z < -95) g.z += 190;
      _dummy.position.set(g.x, 0.24 * g.s, g.z);
      _dummy.rotation.set(0, i * 0.9, 0);
      _dummy.scale.set(g.s * 1.1, g.s, g.s * 1.1);
      _dummy.updateMatrix();
      this.grassMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.grassMesh.instanceMatrix.needsUpdate = true;

    // Leafy overgrown shrubs & bushes
    for (let i = 0; i < this.bushData.length; i++) {
      const b = this.bushData[i];
      b.z -= dz;
      if (b.z < -95) b.z += 190;
      _dummy.position.set(b.x, 0.42 * b.s, b.z);
      _dummy.rotation.set(0, i * 1.1, 0);
      _dummy.scale.set(b.s * 1.25, b.s * 0.72, b.s * 1.15);
      _dummy.updateMatrix();
      this.bushesMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.bushesMesh.instanceMatrix.needsUpdate = true;

    // Two-tier pine trees (trunks + lower & upper crowns)
    for (let i = 0; i < this.treeData.length; i++) {
      const t = this.treeData[i];
      t.z -= dz;
      if (t.z < -95) t.z += 190;
      _dummy.position.set(t.x, 1.15 * t.s, t.z);
      _dummy.rotation.set(t.leanX, i * 0.7, t.leanZ);
      _dummy.scale.set(t.s, t.s, t.s);
      _dummy.updateMatrix();
      this.treesMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(t.x + t.leanZ * 1.2, 3.0 * t.s, t.z - t.leanX * 1.2);
      _dummy.scale.set(t.s, t.s, t.s);
      _dummy.updateMatrix();
      this.treeCrownsMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(t.x + t.leanZ * 2.2, 4.75 * t.s, t.z - t.leanX * 2.2);
      _dummy.scale.set(t.s, t.s, t.s);
      _dummy.updateMatrix();
      this.treeUpperCrownsMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.treesMesh.instanceMatrix.needsUpdate = true;
    this.treeCrownsMesh.instanceMatrix.needsUpdate = true;
    this.treeUpperCrownsMesh.instanceMatrix.needsUpdate = true;

    // Fallen mossy forest logs
    for (let i = 0; i < this.logData.length; i++) {
      const lg = this.logData[i];
      lg.z -= dz;
      if (lg.z < -95) lg.z += 190;
      _dummy.position.set(lg.x, 0.18 * lg.s, lg.z);
      _dummy.rotation.set(0, lg.rotY, Math.PI / 2);
      _dummy.scale.set(lg.s, lg.s, lg.s);
      _dummy.updateMatrix();
      this.fallenLogsMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.fallenLogsMesh.instanceMatrix.needsUpdate = true;

    // Rocks
    for (let i = 0; i < this.rockData.length; i++) {
      const r = this.rockData[i];
      r.z -= dz;
      if (r.z < -95) r.z += 190;
      _dummy.position.set(r.x, r.s * 0.42, r.z);
      _dummy.rotation.set(i, i * 0.5, 0);
      _dummy.scale.set(r.s, r.s * 0.7, r.s);
      _dummy.updateMatrix();
      this.rocksMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.rocksMesh.instanceMatrix.needsUpdate = true;

    // Landmarks
    for (const lm of this.landmarks) {
      lm.z -= dz;
      if (lm.z < -95) lm.z += 190;
      lm.group.position.z = lm.z;
    }

    // Scroll away uncollected scavenge nodes if train speeds up
    for (let i = this.scavengeNodes.length - 1; i >= 0; i--) {
      const node = this.scavengeNodes[i];
      node.z -= dz;
      node.mesh.position.z = node.z;
      if (node.z < -75) {
        this.scene.remove(node.mesh);
        this.scavengeNodes.splice(i, 1);
      }
    }
  }

  public toggleBirdsEyeView() {
    this.birdsEyeView = !this.birdsEyeView;
    this.notify(
      this.birdsEyeView
        ? "Bird's-Eye / Binocular recon active — distant sectors rendered."
        : "Standard view restored — distant sectors unloaded.",
      'info',
    );
    this.updateProceduralChunks();
    this.pushHudSnapshot();
  }

  private disposeChunk(chunk: { group: THREE.Group; glowObjs: THREE.Object3D[] }) {
    this.scene.remove(chunk.group);
    if (chunk.glowObjs.length > 0) {
      const dead = new Set(chunk.glowObjs);
      this.landmarkGlowObjs = this.landmarkGlowObjs.filter((o) => !dead.has(o));
    }
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    chunk.group.traverse((child) => {
      const mesh = child as THREE.Mesh | THREE.Sprite;
      if ((mesh as THREE.Mesh).geometry && !disposedGeos.has((mesh as THREE.Mesh).geometry)) {
        disposedGeos.add((mesh as THREE.Mesh).geometry);
        (mesh as THREE.Mesh).geometry.dispose();
      }
      const mat = mesh.material;
      if (mat && !Array.isArray(mat) && !disposedMats.has(mat)) {
        disposedMats.add(mat);
        mat.dispose();
      }
    });
  }

  private clearWorldChunks() {
    for (const chunk of this.worldChunks.values()) {
      this.disposeChunk(chunk);
    }
    this.worldChunks.clear();
  }

  private createChunkRng(cx: number, cz: number): () => number {
    let seed = (Math.imul(cx, 374761393) + Math.imul(cz, 668265263) + Math.imul(this.worldSeed, 1442695041)) >>> 0;
    return () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  private buildProceduralChunk(cx: number, cz: number) {
    const CHUNK_SIZE = 38;
    const worldX = cx * CHUNK_SIZE;
    const worldZ = cz * CHUNK_SIZE;
    const key = `${cx},${cz}`;
    const rng = this.createChunkRng(cx, cz);
    const group = new THREE.Group();
    const glowObjs: THREE.Object3D[] = [];
    const blockers: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];

    // Choose rich thematic zone deterministically for this sector
    const roll = rng();
    let kind:
      | 'ruined_building'
      | 'war_torn_zone'
      | 'overgrown_grove'
      | 'abandoned_convoy'
      | 'watch_ruin'
      | 'forest_pocket';
    if (roll < 0.2) kind = 'ruined_building';
    else if (roll < 0.37) kind = 'war_torn_zone';
    else if (roll < 0.56) kind = 'overgrown_grove';
    else if (roll < 0.72) kind = 'abandoned_convoy';
    else if (roll < 0.85) kind = 'watch_ruin';
    else kind = 'forest_pocket';

    // Offset inside chunk away from immediate railway corridor [-10 .. +14]
    let ox = (rng() - 0.5) * 14;
    let oz = (rng() - 0.5) * 14;
    const placeX = worldX + ox;
    const placeZ = worldZ + oz;

    if (Math.abs(placeX - 2.0) > 13.5) {
      if (kind !== 'forest_pocket') {
        const lm = buildWastelandLandmark(kind, this.textures);
        lm.position.set(ox, 0, oz);
        lm.rotation.y = Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.22;
        group.add(lm);
        lm.traverse((child) => {
          if (child.userData.isGlow) {
            this.landmarkGlowObjs.push(child);
            glowObjs.push(child);
          }
        });
        if (kind === 'ruined_building') {
          blockers.push({ minX: placeX - 5.2, maxX: placeX + 4.4, minZ: placeZ - 5.0, maxZ: placeZ + 4.2 });
        } else if (kind === 'abandoned_convoy') {
          blockers.push({ minX: placeX - 2.2, maxX: placeX + 2.0, minZ: placeZ - 4.8, maxZ: placeZ + 2.8 });
        }
      } else {
        // Dense procedural mini-forest clearing with shrubs & mossy ground
        const mossMat = new THREE.MeshStandardMaterial({ color: 0x2a3b1a, roughness: 0.96 });
        const pad = new THREE.Mesh(new THREE.CircleGeometry(10.5, 10), mossMat);
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(ox, 0.015, oz);
        pad.receiveShadow = true;
        group.add(pad);

        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x453528, roughness: 0.94 });
        const treeCount = 4 + Math.floor(rng() * 4);
        for (let i = 0; i < treeCount; i++) {
          const a = (i / treeCount) * Math.PI * 2 + rng() * 0.5;
          const r = 2.5 + rng() * 6.5;
          const tx = ox + Math.cos(a) * r;
          const tz = oz + Math.sin(a) * r;
          const s = 0.8 + rng() * 0.7;
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.28 * s, 2.5 * s, 5), trunkMat);
          trunk.position.set(tx, 1.2 * s, tz);
          group.add(trunk);
          const colHex = rng() < 0.22 ? 0x7c4a21 : rng() < 0.55 ? 0x2f4d20 : 0x3b5e27;
          const cMat = new THREE.MeshStandardMaterial({ color: colHex, roughness: 0.9 });
          const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.55 * s, 3.3 * s, 5), cMat);
          c1.position.set(tx, 3.0 * s, tz);
          c1.castShadow = !this.isSoftwareGl;
          group.add(c1);
          const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.05 * s, 2.6 * s, 5), cMat);
          c2.position.set(tx, 4.7 * s, tz);
          group.add(c2);
        }
      }
    }

    group.position.set(worldX, 0, worldZ - this.worldScrollZ);
    this.scene.add(group);
    this.worldChunks.set(key, { key, cx, cz, worldX, worldZ, group, glowObjs, blockers });
  }

  private updateProceduralChunks() {
    const CHUNK_SIZE = 38;
    const isRecon = this.birdsEyeView || this.userZoomOffset >= 6.5;
    const renderRadius = isRecon ? 114 : 54;
    const unloadRadius = isRecon ? 136 : 72;
    const px = this.state.player.x;
    const pz = this.state.player.z;

    // 1. Update positions & cull / unload far procedural chunks
    for (const [key, chunk] of this.worldChunks.entries()) {
      const zNow = chunk.worldZ - this.worldScrollZ;
      chunk.group.position.z = zNow;
      const dist = Math.hypot(chunk.worldX - px, zNow - pz);
      if (dist > unloadRadius) {
        this.disposeChunk(chunk);
        this.worldChunks.delete(key);
      } else {
        chunk.group.visible = dist <= renderRadius;
      }
    }

    // 2. Also proximity-cull static off-center landmarks (keep overhead signal gantries always ready near tracks)
    for (const lm of this.landmarks) {
      if (lm.kind === 'signal_gantry') continue;
      const dist = Math.hypot(lm.x - px, lm.z - pz);
      if (dist > renderRadius + 8) {
        lm.group.visible = false;
      } else if (!lm.group.visible) {
        const biome = this.getCurrentRouteNode().biome;
        if (lm.kind === 'yard_gantry') lm.group.visible = biome === 'yard';
        else if (lm.kind === 'parked_train') lm.group.visible = biome === 'yard' || biome === 'city';
        else if (lm.kind === 'farmland') lm.group.visible = biome === 'plains' || biome === 'station_fort';
        else lm.group.visible = true;
      }
    }

    // 3. Generate new chunks ONLY when player arrives near them or zooms into Bird's-Eye/Binocular view
    const minCx = Math.floor((px - renderRadius) / CHUNK_SIZE);
    const maxCx = Math.floor((px + renderRadius) / CHUNK_SIZE);
    const minCz = Math.floor((pz + this.worldScrollZ - renderRadius) / CHUNK_SIZE);
    const maxCz = Math.floor((pz + this.worldScrollZ + renderRadius) / CHUNK_SIZE);
    let builtThisTick = 0;
    const maxBuildPerTick = isRecon ? 6 : 2;
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        // Keep the central track corridor clear of chunk landmark spawns
        const wx = cx * CHUNK_SIZE;
        if (Math.abs(wx - 2.0) < 16) continue;
        const wzNow = cz * CHUNK_SIZE - this.worldScrollZ;
        if (Math.hypot(wx - px, wzNow - pz) > renderRadius) continue;
        const key = `${cx},${cz}`;
        if (!this.worldChunks.has(key) && builtThisTick < maxBuildPerTick) {
          this.buildProceduralChunk(cx, cz);
          builtThisTick++;
        }
      }
    }
  }

  private getCarIndexAtPoint(x: number, z: number): number {
    if (Math.abs(x) > CAR_WIDTH / 2 + 0.15) return -1;
    for (let i = 0; i < this.state.carCount; i++) {
      if (Math.abs(z - getCarCenterZ(i)) <= CAR_LENGTH / 2 + 0.55) {
        return i;
      }
    }
    return -1;
  }

  private isPlayerSheltered(): boolean {
    if (this.isAtStationFort()) return true;
    const idx = this.getCarIndexAtPoint(this.state.player.x, this.state.player.z);
    if (idx < 0) return false;
    const cType = this.state.carTypes?.[idx] || 'flatcar';
    return (
      cType === 'enclosed' ||
      cType === 'greenhouse' ||
      cType === 'battle_50mm' ||
      cType === 'battle_75mm'
    );
  }

  private isPlayerNearStove(): boolean {
    const p = this.state.player;
    for (const b of this.state.buildings) {
      if (b.type === 'stove') {
        const [bx, , bz] = this.slotToWorld(b.carIndex, b.slotX, b.slotZ);
        if (Math.hypot(bx - p.x, bz - p.z) < 4.8) return true;
      }
    }
    return false;
  }

  private isPointOnTrain(x: number, z: number): boolean {
    if (Math.abs(x) > CAR_WIDTH / 2 + 0.15) return false;
    const frontZ = -5.0;
    const backZ = getCarCenterZ(this.state.carCount - 1) - CAR_LENGTH / 2 - 0.1;
    return z <= frontZ && z >= backZ;
  }

  private getLocoHitboxBounds() {
    return {
      minX: -2.28,
      maxX: 2.28,
      minZ: -4.2,
      maxZ: this.state.hasCowcatcher ? 11.2 : 10.45,
      maxY: 3.9,
    };
  }

  private resolveLocoHitbox(
    x: number,
    z: number,
    radius: number,
  ): { x: number; z: number; collided: boolean } {
    const b = this.getLocoHitboxBounds();
    const minX = b.minX - radius;
    const maxX = b.maxX + radius;
    const minZ = b.minZ - radius;
    const maxZ = b.maxZ + radius;

    if (x > minX && x < maxX && z > minZ && z < maxZ) {
      const dxLeft = x - minX;
      const dxRight = maxX - x;
      const dzBack = z - minZ;
      const dzFront = maxZ - z;
      const minPen = Math.min(dxLeft, dxRight, dzBack, dzFront);
      if (minPen === dxLeft) return { x: minX, z, collided: true };
      if (minPen === dxRight) return { x: maxX, z, collided: true };
      if (minPen === dzBack) return { x, z: minZ, collided: true };
      return { x, z: maxZ, collided: true };
    }
    return { x, z, collided: false };
  }

  private applyLocoCollisionToEnemy(e: ActiveEnemy): boolean {
    if (e.onPlayerTrain || e.onParallelTrain) return false;
    const b = this.getLocoHitboxBounds();

    // Moving locomotive front ramming impact
    if (
      this.currentSpeed > 2.2 &&
      e.x >= b.minX - 0.38 &&
      e.x <= b.maxX + 0.38 &&
      e.z >= 7.5 &&
      e.z <= b.maxZ + 0.65
    ) {
      const sideDir = e.x >= 0 ? 1 : -1;
      const ramDmg = this.state.hasCowcatcher ? 85 : 45;
      this.spawnParticles(e.x, e.y + 0.85, e.z, 0xf59e0b, 7, 3.2);
      this.camShake = Math.max(this.camShake, 0.14);
      this.damageEnemy(e, ramDmg, sideDir * 3.8, -1.2);
      if (e.hp <= 0) return true;
    }

    const res = this.resolveLocoHitbox(e.x, e.z, 0.46);
    if (res.collided) {
      e.x = res.x;
      e.z = res.z;
    }
    return false;
  }

  private updatePlayer(dt: number) {
    const p = this.state.player;
    this.playerAttackCd = Math.max(0, this.playerAttackCd - dt);
    this.playerSwingAnim = Math.max(0, this.playerSwingAnim - dt * 5);

    if (this.getActiveVehicle()) {
      this.playerMesh.group.visible = false;
      return;
    }
    this.playerMesh.group.visible = true;

    if (this.playerHitFlash > 0) {
      this.playerHitFlash -= dt;
      for (const m of this.playerMesh.hitMaterials) {
        m.emissive.setHex(this.playerHitFlash > 0 ? 0x991b1b : 0x000000);
      }
    }

    let coldRisk = false;
    if (this.sandboxMode && this.sandboxGodMode) {
      p.hp = p.maxHp;
      p.hunger = p.maxHunger;
      p.stamina = p.maxStamina;
      p.bodyTempC = 36.9;
      p.bleeding = false;
    } else {
      // Gentle hunger drain (slower with storage crates)
      const storageCount = this.state.buildings.filter((b) => b.type === 'storage').length;
      const hungerDrain = Math.max(0.045, 0.085 - storageCount * 0.012);
      p.hunger = Math.max(0, p.hunger - hungerDrain * dt);
      if (p.hunger <= 0) {
        p.hp = Math.max(0, p.hp - 0.55 * dt);
        if (p.hp <= 0) {
          this.triggerGameOver('Starved to death in the ash wastes.');
          return;
        }
      }

      // Bleeding drain
      if (p.bleeding) {
        p.hp = Math.max(0, p.hp - 0.85 * dt);
        if (p.hp <= 0) {
          this.triggerGameOver('Bled out from combat wounds.');
          return;
        }
      }

      // Body temperature & weather shelter check
      const isNight = Math.sin(this.state.timeOfDay * Math.PI * 2) < -0.1;
      const sheltered = this.isPlayerSheltered();
      const nearStove = this.isPlayerNearStove();
      if (sheltered || nearStove) {
        p.bodyTempC = Math.min(36.9, p.bodyTempC + (nearStove ? 0.52 : 0.28) * dt);
      } else {
        const weatherDrain = WEATHER_INFO[this.state.weather].tempDrain;
        const nightDrain = isNight ? 0.08 : 0;
        p.bodyTempC = Math.max(31.5, p.bodyTempC - (weatherDrain + nightDrain) * dt);
      }
      coldRisk = p.bodyTempC < 34.8;
      if (coldRisk) {
        p.hp = Math.max(0, p.hp - 1.05 * dt);
        if (p.hp <= 0) {
          this.triggerGameOver('Froze to death from hypothermia along the snowy tracks.');
          return;
        }
      }
    }

    // Camera-aligned WASD + Touch Twin-Stick Movement
    let inForward = this.virtualMoveY;
    let inRight = this.virtualMoveX;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) inForward += 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) inForward -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) inRight += 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) inRight -= 1;
    inForward = THREE.MathUtils.clamp(inForward, -1, 1);
    inRight = THREE.MathUtils.clamp(inRight, -1, 1);

    const hasMoveInput = !this.howitzerAiming && Math.hypot(inForward, inRight) > 0.12;
    const virtualFullPush = Math.hypot(this.virtualMoveX, this.virtualMoveY) > 0.88;
    const sprinting =
      (this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight') || virtualFullPush) &&
      p.stamina > 5 &&
      hasMoveInput;

    if (sprinting) {
      p.stamina = Math.max(0, p.stamina - 22 * dt);
    } else if (!coldRisk) {
      p.stamina = Math.min(p.maxStamina, p.stamina + 14 * dt);
    }

    const moveSpeed = sprinting ? 7.8 : 4.9;
    let moved = false;
    let moveWorldX = 0;
    let moveWorldZ = 0;

    if (this.howitzerAiming) {
      const howIdx = this.getHowitzerCarIndex();
      if (howIdx < 0 || this.currentSpeed > 4.8 || this.state.throttle > 1) {
        this.howitzerAiming = false;
        this.notify('Train accelerating! 150mm Howitzer dismounted for safety.', 'warn');
        this.pushHudSnapshot();
      } else {
        const gunZ = getCarCenterZ(howIdx) + 0.2;
        p.x = THREE.MathUtils.damp(p.x, 0.9, 12, dt);
        p.z = THREE.MathUtils.damp(p.z, gunZ - 2.35, 12, dt);
      }
    }

    if (!this.howitzerAiming && hasMoveInput) {
      // Camera forward on XZ is (-sin(camYaw), -cos(camYaw)); right is (cos(camYaw), -sin(camYaw))
      const fx = -Math.sin(this.camYaw);
      const fz = -Math.cos(this.camYaw);
      const rx = Math.cos(this.camYaw);
      const rz = -Math.sin(this.camYaw);

      let mx = fx * inForward + rx * inRight;
      let mz = fz * inForward + rz * inRight;
      const len = Math.hypot(mx, mz) || 1;
      mx /= len;
      mz /= len;
      moveWorldX = mx;
      moveWorldZ = mz;

      const analogScale = Math.min(1, Math.hypot(inForward, inRight));
      let nextX = p.x + mx * moveSpeed * analogScale * dt;
      let nextZ = p.z + mz * moveSpeed * analogScale * dt;

      const backLimit = getCarCenterZ(this.state.carCount - 1) - CAR_LENGTH / 2;
      if (this.currentSpeed > 1.2) {
        // Clamp onto train deck while moving
        nextX = THREE.MathUtils.clamp(nextX, -CAR_WIDTH / 2 + 0.35, CAR_WIDTH / 2 - 0.35);
        nextZ = THREE.MathUtils.clamp(nextZ, backLimit + 0.35, -5.2);
      } else {
        // Expanded off-track exploration box for scouting, vehicles & military bases
        nextX = THREE.MathUtils.clamp(nextX, -110, 110);
        nextZ = THREE.MathUtils.clamp(nextZ, backLimit - 95, 110);
        const locoRes = this.resolveLocoHitbox(nextX, nextZ, 0.42);
        nextX = locoRes.x;
        nextZ = locoRes.z;
      }

      p.x = nextX;
      p.z = nextZ;
      moved = true;
    }

    // Aim via right touch stick OR mouse cursor projected at player torso height
    if (!this.howitzerAiming) {
      if (this.virtualAimActive) {
        this.playerAimAngle = this.virtualAimAngle;
      } else if (!this.usingMouseAim && moved) {
        this.playerAimAngle = Math.atan2(moveWorldX, moveWorldZ);
      } else if (this.usingMouseAim) {
        _aimPlane.constant = -(this.playerMesh.group.position.y + 0.85);
        this.raycaster.setFromCamera(this.pointerNdc, this.camera);
        if (this.raycaster.ray.intersectPlane(_aimPlane, _vec3A)) {
          this.playerAimAngle = Math.atan2(_vec3A.x - p.x, _vec3A.z - p.z);
        }
      }
    }

    // Continuous fire if holding Space, left mouse button, or dedicated mobile FIRE button
    if ((this.pointerDown || this.heldKeys.has('Space') || this.virtualFire) && !this.buildActive) {
      if (this.howitzerAiming) {
        this.tryFireHowitzer();
      } else {
        this.tryPlayerAttack();
      }
    }

    const onTrain = this.isPointOnTrain(p.x, p.z);
    const targetY = onTrain ? CAR_DECK_Y : 0;
    this.playerMesh.group.position.x = p.x;
    this.playerMesh.group.position.z = p.z;
    this.playerMesh.group.position.y = THREE.MathUtils.damp(
      this.playerMesh.group.position.y,
      targetY,
      14,
      dt,
    );
    this.playerMesh.group.rotation.y = this.playerAimAngle;

    // Walk & attack limb animations
    if (moved) {
      this.playerWalkPhase += dt * (sprinting ? 14 : 9.5);
      const swing = Math.sin(this.playerWalkPhase) * 0.65;
      this.playerMesh.leftLeg.rotation.x = swing;
      this.playerMesh.rightLeg.rotation.x = -swing;
    } else {
      this.playerMesh.leftLeg.rotation.x = THREE.MathUtils.damp(this.playerMesh.leftLeg.rotation.x, 0, 10, dt);
      this.playerMesh.rightLeg.rotation.x = THREE.MathUtils.damp(this.playerMesh.rightLeg.rotation.x, 0, 10, dt);
    }
    this.playerMesh.rightArm.rotation.x = -Math.PI / 2.4 - this.playerSwingAnim * 1.1;
  }

  private rebuildLosBlockers() {
    this.losBlockers.length = 0;

    // Locomotive solid hull
    const lb = this.getLocoHitboxBounds();
    this.losBlockers.push({ minX: lb.minX, maxX: lb.maxX, minZ: lb.minZ, maxZ: lb.maxZ });

    // Train car structures: enclosed car armored side walls (leaving central 3.4m doorway open!) & tank cylinders
    for (let c = 0; c < this.state.carCount; c++) {
      const cType = this.state.carTypes[c] || 'flatcar';
      const cz = getCarCenterZ(c);
      if (cType === 'enclosed') {
        const wallX = CAR_WIDTH / 2 - 0.12;
        for (const sx of [-wallX, wallX]) {
          for (const wz of [cz - 3.75, cz + 3.75]) {
            this.losBlockers.push({
              minX: sx - 0.16,
              maxX: sx + 0.16,
              minZ: wz - 2.05,
              maxZ: wz + 2.05,
            });
          }
        }
        // End bulkheads flanking walkways
        for (const bz of [cz - CAR_LENGTH / 2 + 0.16, cz + CAR_LENGTH / 2 - 0.16]) {
          for (const bx of [-1.58, 1.58]) {
            this.losBlockers.push({
              minX: bx - 0.74,
              maxX: bx + 0.74,
              minZ: bz - 0.15,
              maxZ: bz + 0.15,
            });
          }
        }
      } else if (cType === 'tank') {
        for (const tx of [-1.88, 1.88]) {
          this.losBlockers.push({
            minX: tx - 0.56,
            maxX: tx + 0.56,
            minZ: cz - 5.1,
            maxZ: cz + 5.1,
          });
        }
      }
    }

    // Parallel encountered train hull
    if (this.parallelTrainGroup && this.encounterType !== 'none') {
      this.losBlockers.push({
        minX: PARALLEL_TRACK_X - 2.1,
        maxX: PARALLEL_TRACK_X + 2.1,
        minZ: this.parallelTrainZ - 4.0,
        maxZ: this.parallelTrainZ + 9.8,
      });
      for (let i = 0; i < 2; i++) {
        const pcz = this.parallelTrainZ + getCarCenterZ(i);
        this.losBlockers.push({
          minX: PARALLEL_TRACK_X - 1.9,
          maxX: PARALLEL_TRACK_X + 1.9,
          minZ: pcz - CAR_LENGTH / 2,
          maxZ: pcz + CAR_LENGTH / 2,
        });
      }
    }

    // Station Fortress perimeter walls & bunker hall (leaving central gate open)
    if (this.stationFortMesh.visible) {
      const fx = -8.8;
      const fz = this.stationFortZ;
      this.losBlockers.push({ minX: fx - 8.75, maxX: fx - 7.65, minZ: fz - 15, maxZ: fz + 15 });
      this.losBlockers.push({ minX: fx - 8.4, maxX: fx + 5.4, minZ: fz - 15.15, maxZ: fz - 14.05 });
      this.losBlockers.push({ minX: fx - 8.4, maxX: fx + 5.4, minZ: fz + 14.05, maxZ: fz + 15.15 });
      this.losBlockers.push({ minX: fx + 4.3, maxX: fx + 5.3, minZ: fz - 14.5, maxZ: fz - 3.1 });
      this.losBlockers.push({ minX: fx + 4.3, maxX: fx + 5.3, minZ: fz + 3.1, maxZ: fz + 14.5 });
    }

    // Enemy Fortifications (solid concrete pillboxes until demolished by artillery!)
    for (const fort of this.enemyForts) {
      if (!fort.destroyed) {
        this.losBlockers.push({
          minX: fort.x - 3.1,
          maxX: fort.x + 3.1,
          minZ: fort.z - 3.1,
          maxZ: fort.z + 3.1,
        });
      }
    }

    // Off-track Military Bases (perimeter walls with track-facing entrance gap, command bunker & watchtower)
    const px = this.state.player.x;
    const pz = this.state.player.z;
    for (const base of this.militaryBases) {
      if (Math.abs(base.x - px) > 75 || Math.abs(base.z - pz) > 75) continue;
      const rot = base.x > 0 ? -1 : 1; // group.rotation.y = Math.PI flips both X and Z
      const boxes: Array<{ lx: number; lz: number; w: number; d: number }> = [
        { lx: 0, lz: -10.5, w: 21, d: 0.9 },
        { lx: 0, lz: 10.5, w: 21, d: 0.9 },
        { lx: -10.5, lz: 0, w: 0.9, d: 21 },
        { lx: 10.5, lz: -6.5, w: 0.9, d: 8 },
        { lx: 10.5, lz: 6.5, w: 0.9, d: 8 },
        { lx: -4.2, lz: -3.5, w: 7.2, d: 8.6 }, // command bunker
        { lx: 5.5, lz: 4.8, w: 2.6, d: 2.6 }, // watchtower turret base
      ];
      for (const bx of boxes) {
        const wx = base.x + bx.lx * rot;
        const wz = base.z + bx.lz * rot;
        this.losBlockers.push({
          minX: wx - bx.w * 0.5,
          maxX: wx + bx.w * 0.5,
          minZ: wz - bx.d * 0.5,
          maxZ: wz + bx.d * 0.5,
        });
      }
    }

    // Nearby solid landmarks (workshops, derailed cars, bridge pillars, parked trains)
    for (const lm of this.landmarks) {
      if (!lm.group.visible || Math.abs(lm.z - pz) > 42) continue;
      if (lm.kind === 'small_fort_workshop') {
        this.losBlockers.push({ minX: lm.x - 2.9, maxX: lm.x + 1.7, minZ: lm.z - 3.0, maxZ: lm.z + 3.0 });
      } else if (lm.kind === 'derailed_car') {
        this.losBlockers.push({ minX: lm.x - 1.8, maxX: lm.x + 1.8, minZ: lm.z - 3.6, maxZ: lm.z + 3.6 });
      } else if (lm.kind === 'parked_train') {
        this.losBlockers.push({ minX: lm.x - 1.9, maxX: lm.x + 1.9, minZ: lm.z - 12.2, maxZ: lm.z + 11.2 });
      } else if (lm.kind === 'bridge_ruin') {
        this.losBlockers.push({ minX: lm.x - 1.2, maxX: lm.x + 1.2, minZ: lm.z - 1.2, maxZ: lm.z + 1.2 });
      } else if (lm.kind === 'ruined_building') {
        this.losBlockers.push({ minX: lm.x - 5.4, maxX: lm.x - 4.4, minZ: lm.z - 4.8, maxZ: lm.z + 4.0 });
        this.losBlockers.push({ minX: lm.x - 5.2, maxX: lm.x + 4.4, minZ: lm.z - 5.0, maxZ: lm.z - 4.2 });
      } else if (lm.kind === 'abandoned_convoy') {
        this.losBlockers.push({ minX: lm.x - 1.8, maxX: lm.x + 0.6, minZ: lm.z - 5.2, maxZ: lm.z + 0.6 });
      } else if (lm.kind === 'overgrown_grove') {
        this.losBlockers.push({ minX: lm.x - 2.9, maxX: lm.x - 1.9, minZ: lm.z - 1.7, maxZ: lm.z - 0.7 });
        this.losBlockers.push({ minX: lm.x + 1.9, maxX: lm.x + 2.9, minZ: lm.z - 1.7, maxZ: lm.z - 0.7 });
      }
    }

    // Active procedural chunk blockers (ruins, convoys, watchtowers, arches)
    for (const chunk of this.worldChunks.values()) {
      if (!chunk.group.visible) continue;
      const czNow = chunk.worldZ - this.worldScrollZ;
      if (Math.abs(chunk.worldX - px) > 56 || Math.abs(czNow - pz) > 56) continue;
      for (const b of chunk.blockers) {
        this.losBlockers.push({
          minX: b.minX,
          maxX: b.maxX,
          minZ: b.minZ - this.worldScrollZ,
          maxZ: b.maxZ - this.worldScrollZ,
        });
      }
    }

    // Nearby boulders & thick trees for crisp wilderness shadows
    for (const r of this.rockData) {
      if (Math.abs(r.x - px) < 40 && Math.abs(r.z - pz) < 40 && r.s > 0.85) {
        const rad = r.s * 0.65;
        this.losBlockers.push({ minX: r.x - rad, maxX: r.x + rad, minZ: r.z - rad, maxZ: r.z + rad });
      }
    }
    for (const t of this.treeData) {
      if (Math.abs(t.x - px) < 40 && Math.abs(t.z - pz) < 40) {
        const rad = 0.48 * t.s;
        this.losBlockers.push({ minX: t.x - rad, maxX: t.x + rad, minZ: t.z - rad, maxZ: t.z + rad });
      }
    }
  }

  private raycastLos2D(ox: number, oz: number, dx: number, dz: number, maxDist: number): number {
    let closest = maxDist;
    const invX = Math.abs(dx) > 1e-6 ? 1 / dx : 1e9;
    const invZ = Math.abs(dz) > 1e-6 ? 1 / dz : 1e9;

    for (let i = 0; i < this.losBlockers.length; i++) {
      const b = this.losBlockers[i];
      // Ignore any AABB that currently contains the player origin (e.g., walking alongside a lip)
      if (ox >= b.minX && ox <= b.maxX && oz >= b.minZ && oz <= b.maxZ) continue;

      const t1 = (b.minX - ox) * invX;
      const t2 = (b.maxX - ox) * invX;
      const t3 = (b.minZ - oz) * invZ;
      const t4 = (b.maxZ - oz) * invZ;

      const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4));
      const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));

      if (tmax >= 0 && tmin <= tmax && tmin > 0.08 && tmin < closest) {
        closest = tmin;
      }
    }
    return closest;
  }

  private hasLineOfSight(x1: number, z1: number, x2: number, z2: number): boolean {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) return true;
    const hit = this.raycastLos2D(x1, z1, dx / dist, dz / dist, dist);
    return hit >= dist - 0.52;
  }

  private updateVisionAndFlashlight(dt: number) {
    if (this.phase !== 'playing' && this.phase !== 'paused') {
      this.visionVeilMesh.visible = false;
      this.aimLineMesh.visible = false;
      this.aimSpreadLeft.visible = false;
      this.aimSpreadRight.visible = false;
      this.aimTipDot.visible = false;
      if (this.playerFlashlightRig) this.playerFlashlightRig.rig.visible = false;
      this.playerFlashlight.intensity = 0;
      return;
    }

    const p = this.state.player;
    const activeVeh = this.getActiveVehicle();
    if (activeVeh) {
      this.playerAimAngle = activeVeh.kind === 'mil_tank' ? activeVeh.turretYaw : activeVeh.yaw;
    }
    const py = activeVeh ? activeVeh.y : this.playerMesh.group.position.y;
    const sunAngle = this.state.timeOfDay * Math.PI * 2;
    const rawSun = Math.sin(sunAngle) * 0.5 + 0.5;
    const dayFactor = THREE.MathUtils.clamp(Math.pow(rawSun, 1.45), 0.015, 1);
    const nightStrength = 1 - dayFactor;

    const fx = Math.sin(this.playerAimAngle);
    const fz = Math.cos(this.playerAimAngle);

    // 1. Tactical Flashlight Spotlight / Vehicle Headlights + Volumetric Cone
    const torchOn = activeVeh ? true : this.flashlightOn;
    if (this.playerFlashlightRig) {
      this.playerFlashlightRig.rig.visible = !activeVeh && torchOn;
      const beamVis = 0.22 + nightStrength * 0.92;
      this.playerFlashlightRig.haloMat.opacity = !activeVeh && torchOn ? 0.55 * beamVis : 0;
      this.playerFlashlightRig.beamMat.opacity = !activeVeh && torchOn ? 0.16 * beamVis : 0;
    }
    const lightFwd = activeVeh
      ? activeVeh.kind === 'civ_bike'
        ? 0.85
        : activeVeh.kind === 'mil_tank'
          ? 1.8
          : 1.9
      : 0.3;
    const lightY = activeVeh?.kind === 'mil_tank' ? py + 1.55 : py + 1.25;
    const targetDist = activeVeh ? 20 : 15;
    this.playerFlashlight.position.set(p.x + fx * lightFwd, lightY, p.z + fz * lightFwd);
    this.playerFlashlightTarget.position.set(p.x + fx * targetDist, Math.max(0, py - 0.2), p.z + fz * targetDist);
    this.playerFlashlight.intensity = torchOn
      ? activeVeh
        ? 20 + nightStrength * 52
        : 14 + nightStrength * 44
      : 0;
    this.playerFlashlight.distance = torchOn
      ? activeVeh
        ? 34 + nightStrength * 8
        : 25 + nightStrength * 6
      : 1;

    // 2. Build 2D LOS Blockers & Cast 360 Zomboid Vision Rays
    this.rebuildLosBlockers();

    const weatherPenalty =
      this.state.weather === 'fog' || this.state.weather === 'blizzard' ? 0.82 : 1.0;
    const baseNightRange = this.howitzerAiming
      ? 47
      : activeVeh
        ? activeVeh.kind === 'mil_tank'
          ? 36
          : activeVeh.kind === 'civ_car'
            ? 32
            : 29
        : torchOn
          ? THREE.MathUtils.lerp(28, 25, nightStrength)
          : THREE.MathUtils.lerp(26, 9.5, nightStrength);
    const maxConeRange = this.howitzerAiming ? 47 : baseNightRange * weatherPenalty;
    this.activeConeRange = maxConeRange;
    const closeR = activeVeh ? 6.2 : CLOSE_SENSE_RADIUS;

    const arr = this.visionVeilPos.array as Float32Array;
    const veilY = py + 0.05;
    const outerR = VISION_MAX_DIST + 12;

    for (let i = 0; i <= VISION_RAY_COUNT; i++) {
      const rayAngle = ((i % VISION_RAY_COUNT) / VISION_RAY_COUNT) * Math.PI * 2;
      const rx = Math.sin(rayAngle);
      const rz = Math.cos(rayAngle);
      const diff = Math.abs(
        Math.atan2(
          Math.sin(rayAngle - this.playerAimAngle),
          Math.cos(rayAngle - this.playerAimAngle),
        ),
      );

      let sectorMax = closeR;
      if (diff <= VISION_HALF_ANGLE * 0.78) {
        sectorMax = maxConeRange;
      } else if (diff <= VISION_HALF_ANGLE * 1.15) {
        const t = (diff - VISION_HALF_ANGLE * 0.78) / (VISION_HALF_ANGLE * 0.37);
        const smooth = 1 - t * t * (3 - 2 * t);
        sectorMax = closeR + (maxConeRange - closeR) * smooth;
      }

      const hitDist = this.raycastLos2D(p.x, p.z, rx, rz, sectorMax);
      const vIdx = i * 6;
      arr[vIdx] = p.x + rx * hitDist;
      arr[vIdx + 1] = veilY;
      arr[vIdx + 2] = p.z + rz * hitDist;
      arr[vIdx + 3] = p.x + rx * outerR;
      arr[vIdx + 4] = veilY;
      arr[vIdx + 5] = p.z + rz * outerR;
    }
    this.visionVeilPos.needsUpdate = true;
    this.visionVeilMesh.visible = true;
    const buildDim = this.buildActive ? 0.55 : 1.0;
    const targetVeilAlpha = (0.24 + nightStrength * 0.44) * buildDim;
    this.visionVeilMat.opacity = THREE.MathUtils.damp(this.visionVeilMat.opacity, targetVeilAlpha, 10, dt);

    // 3. Faint Gun / Tank Cannon Aim Line (hidden for civilian vehicles)
    const wDef = ITEM_DEFS[p.equippedWeapon];
    const showTankAim = activeVeh?.kind === 'mil_tank' && !this.buildActive && !this.howitzerAiming;
    const showGunAim = !activeVeh && !this.buildActive && !this.howitzerAiming && Boolean(wDef && !wDef.isMelee);
    if (showTankAim || showGunAim) {
      const muzzleOff = showTankAim ? 3.2 : 0.48;
      const mx = p.x + fx * muzzleOff;
      const mz = p.z + fz * muzzleOff;
      const my = showTankAim ? py + 1.55 : py + 0.94;
      const maxAimDist = showTankAim ? 38 : 23;
      const losDist = this.raycastLos2D(mx, mz, fx, fz, maxAimDist);

      let enemyHitDist = maxAimDist + 1;
      const perpLimitSq = showTankAim ? 1.1 : 0.42;
      for (const e of this.enemies) {
        if (!e.mesh.group.visible) continue;
        const ex = e.x - mx;
        const ez = e.z - mz;
        const proj = ex * fx + ez * fz;
        if (proj > 0 && proj < losDist) {
          const perpSq = ex * ex + ez * ez - proj * proj;
          if (perpSq < perpLimitSq) {
            enemyHitDist = Math.min(enemyHitDist, proj);
          }
        }
      }

      const lockedEnemy = enemyHitDist <= maxAimDist && enemyHitDist < losDist;
      const finalAimDist = Math.max(0.4, Math.min(maxAimDist, losDist, enemyHitDist));

      this.aimLineMesh.visible = true;
      this.aimLineMesh.position.set(mx, my, mz);
      this.aimLineMesh.rotation.y = this.playerAimAngle;
      this.aimLineMesh.scale.set(lockedEnemy ? 1.45 : showTankAim ? 1.25 : 1.0, 1, finalAimDist);
      this.aimLineMat.color.setHex(lockedEnemy ? 0xfca5a5 : showTankAim ? 0xfde68a : 0xfef3c7);
      this.aimLineMat.opacity = lockedEnemy ? 0.44 : showTankAim ? 0.34 : 0.25;

      this.aimTipDot.visible = true;
      this.aimTipDot.position.set(mx + fx * finalAimDist, my + 0.01, mz + fz * finalAimDist);
      this.aimTipMat.color.setHex(lockedEnemy ? 0xf87171 : 0xfef08a);
      this.aimTipMat.opacity = lockedEnemy ? 0.68 : showTankAim ? 0.48 : 0.32;

      if (showGunAim && p.equippedWeapon === 'shotgun' && wDef) {
        const halfSpread = (wDef.spread || 0.28) * 0.5;
        const spreadDist = Math.min(12, finalAimDist);
        this.aimSpreadLeft.visible = true;
        this.aimSpreadRight.visible = true;
        this.aimSpreadLeft.position.set(mx, my, mz);
        this.aimSpreadLeft.rotation.y = this.playerAimAngle - halfSpread;
        this.aimSpreadLeft.scale.set(0.65, 1, spreadDist);
        this.aimSpreadRight.position.set(mx, my, mz);
        this.aimSpreadRight.rotation.y = this.playerAimAngle + halfSpread;
        this.aimSpreadRight.scale.set(0.65, 1, spreadDist);
      } else {
        this.aimSpreadLeft.visible = false;
        this.aimSpreadRight.visible = false;
      }
    } else {
      this.aimLineMesh.visible = false;
      this.aimSpreadLeft.visible = false;
      this.aimSpreadRight.visible = false;
      this.aimTipDot.visible = false;
    }
  }

  private updateEnemyVisibility() {
    if (this.phase === 'title' || this.phase === 'gameover') {
      for (const e of this.enemies) e.mesh.group.visible = true;
      return;
    }
    const p = this.state.player;
    const closeR = this.getActiveVehicle() ? 6.2 : CLOSE_SENSE_RADIUS;
    for (const e of this.enemies) {
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const dist = Math.hypot(dx, dz);
      const revealedByFlare = this.activeFlares.some(
        (fl) => Math.hypot(e.x - fl.x, e.z - fl.z) <= 18.5,
      );
      const revealed = (e.revealTimer || 0) > 0 || e.hitFlash > 0 || revealedByFlare;
      if (dist <= closeR || revealed) {
        e.mesh.group.visible = true;
        continue;
      }
      if (dist > this.activeConeRange + 1.2) {
        e.mesh.group.visible = false;
        continue;
      }
      const ang = Math.atan2(dx, dz);
      const diff = Math.abs(
        Math.atan2(Math.sin(ang - this.playerAimAngle), Math.cos(ang - this.playerAimAngle)),
      );
      if (diff > VISION_HALF_ANGLE * 1.08) {
        e.mesh.group.visible = false;
        continue;
      }
      e.mesh.group.visible = this.hasLineOfSight(p.x, p.z, e.x, e.z);
    }
  }

  private updateFarming(dt: number) {
    const sunAngle = this.state.timeOfDay * Math.PI * 2;
    const isDay = Math.sin(sunAngle) > -0.1;
    const hasGardener = this.crewRuntimes.some((c) => c.data.activity === 'Tending Crops');
    const baseRate = (isDay ? 2.6 : 1.1) * (hasGardener ? 1.75 : 1.0);

    for (const b of this.state.buildings) {
      if (b.type !== 'planter' || !b.cropPlanted) continue;
      if ((b.cropProgress || 0) < 100) {
        const carType = this.state.carTypes?.[b.carIndex] || 'flatcar';
        const isGreenhouse = carType === 'greenhouse';
        const weatherMult = isGreenhouse
          ? 1.65
          : this.state.weather === 'blizzard'
            ? 0.35
            : this.state.weather === 'rain'
              ? 1.25
              : 1.0;
        const prev = b.cropProgress || 0;
        b.cropProgress = Math.min(100, prev + baseRate * weatherMult * dt);
        const mesh = this.buildingMeshes.get(b.id);
        if (mesh) this.syncPlanterVisual(b, mesh);
        if (prev < 100 && b.cropProgress >= 100) {
          this.notify('Planter crops are ready to harvest [E]!', 'good');
        }
      }
    }
  }

  private getNearInteractPrompt(): string | null {
    const p = this.state.player;
    const activeVeh = this.getActiveVehicle();
    if (activeVeh) {
      const cz = getCarCenterZ(activeVeh.carrierCarIndex);
      if (Math.abs(activeVeh.x) < 2.2 && Math.abs(activeVeh.z - cz) < 5.0) {
        return '[E] Stow Vehicle on Carrier';
      }
      return `[E] Exit ${this.getVehicleLabel(activeVeh.kind)}`;
    }
    if (this.howitzerAiming) {
      return '[E / G] Exit 150mm Howitzer';
    }
    // Trackside Water Tower / Fuel Crane / Maintenance Pit service stop
    const nearStop = this.getNearbyServiceStop();
    if (nearStop) {
      if (this.currentSpeed > 1.2) {
        return `Stop train beside ${SERVICE_STOP_INFO[nearStop.kind].label}`;
      }
      return nearStop.used
        ? `${SERVICE_STOP_INFO[nearStop.kind].label} (Depleted)`
        : `[E] Use ${SERVICE_STOP_INFO[nearStop.kind].label}`;
    }
    // Near a derelict railcar beside the tracks
    const nearDerelict = this.getNearbyDerelictCar();
    if (nearDerelict) {
      return this.hasRailwayCrane()
        ? `[E] Hoist ${CAR_TYPE_DEFS[nearDerelict.carType].name} with Crane`
        : 'Needs Railway Crane Car to Lift!';
    }
    // Near any drivable vehicle (parked on ground or stowed on carrier)
    for (const v of this.vehicles) {
      if (Math.hypot(v.x - p.x, v.z - p.z) < 3.4) {
        return `[E] Drive ${this.getVehicleLabel(v.kind)}`;
      }
    }
    if (this.activeObstacle && this.activeObstacle.z <= 13.5 && Math.abs(p.x) < 3.5 && p.z > -11) {
      return `[E] Clear ${OBSTACLE_INFO[this.activeObstacle.kind].name}`;
    }
    for (const n of this.scavengeNodes) {
      if (!n.collected && Math.hypot(n.x - p.x, n.z - p.z) < 2.6) {
        return '[E] Scavenge Scrap & Supplies';
      }
    }
    const howIdx = this.getHowitzerCarIndex();
    if (howIdx >= 0 && Math.hypot(p.x, p.z - getCarCenterZ(howIdx)) < 3.4) {
      return this.currentSpeed <= 4.8 && this.state.throttle <= 1
        ? '[E / G] Man 150mm Howitzer'
        : 'Slow to STOP / Throttle I to aim Howitzer';
    }
    for (const b of this.state.buildings) {
      if (b.type === 'planter') {
        const [bx, , bz] = this.slotToWorld(b.carIndex, b.slotX, b.slotZ);
        if (Math.hypot(bx - p.x, bz - p.z) < 2.3) {
          if (!b.cropPlanted) return '[E] Plant Crop Seeds';
          if ((b.cropProgress || 0) >= 100) return '[E] Harvest Fresh Produce!';
          return `Growing Crops (${Math.floor(b.cropProgress || 0)}%)`;
        }
      }
    }
    for (const b of this.state.buildings) {
      if (b.type === 'bunk') {
        const [bx, , bz] = this.slotToWorld(b.carIndex, b.slotX, b.slotZ);
        if (Math.hypot(bx - p.x, bz - p.z) < 2.3) {
          return '[E] Rest on Bunk (+HP/Warmth)';
        }
      }
    }
    if (Math.abs(p.x) < 2.6 && p.z > -6.8) {
      if (this.breakdown) {
        return `[E] Repair ${this.getBreakdownLabel(this.breakdown.kind)} (${Math.round((this.breakdown.repairProgress / this.breakdown.requiredSec) * 100)}%)`;
      }
      return `[E] Refuel Locomotive (${ERA_SPECS[this.state.era].fuelName})`;
    }
    return null;
  }

  private tryInteract() {
    const p = this.state.player;
    if (this.getActiveVehicle()) {
      this.exitOrStowActiveVehicle();
      return;
    }
    if (this.howitzerAiming) {
      this.toggleHowitzerAiming();
      return;
    }
    const nearStop = this.getNearbyServiceStop();
    if (nearStop && this.currentSpeed <= 1.2) {
      this.useServiceStop(nearStop);
      return;
    }
    const nearDerelict = this.getNearbyDerelictCar();
    if (nearDerelict) {
      this.attemptCraneSalvageDerelict(nearDerelict);
      return;
    }
    for (const v of this.vehicles) {
      if (Math.hypot(v.x - p.x, v.z - p.z) < 3.4) {
        this.enterVehicle(v);
        return;
      }
    }
    if (this.breakdown && Math.abs(p.x) < 2.8 && p.z > -6.8) {
      this.repairBreakdownAction();
      return;
    }
    if (this.activeObstacle && this.activeObstacle.z <= 13.5 && Math.abs(p.x) < 3.5 && p.z > -11) {
      const obs = this.activeObstacle;
      const info = OBSTACLE_INFO[obs.kind];
      this.scene.remove(obs.mesh);
      this.activeObstacle = null;
      this.addItem('scrap', info.scrapReward);
      this.addItem('wood', info.woodReward);
      soundEngine.playBuild();
      this.spawnParticles(0, 1.0, obs.z, 0xf59e0b, 12, 3);
      this.radioFeed = `Cleared ${info.name} — tracks ahead are open.`;
      this.notify(
        `Cleared ${info.name}: +${info.scrapReward} Scrap, +${info.woodReward} Wood!`,
        'good',
      );
      this.pushHudSnapshot();
      return;
    }

    for (const n of this.scavengeNodes) {
      if (!n.collected && Math.hypot(n.x - p.x, n.z - p.z) < 2.8) {
        n.collected = true;
        this.scene.remove(n.mesh);
        const gained: string[] = [];
        for (const [id, qty] of Object.entries(n.loot)) {
          if (qty && qty > 0) {
            this.addItem(id as ItemId, qty);
            gained.push(`+${qty} ${ITEM_DEFS[id as ItemId].name}`);
          }
        }
        soundEngine.playBuild();
        this.spawnParticles(n.x, 0.8, n.z, 0xd97706, 10, 3);
        this.notify(`Scavenged: ${gained.join(', ')}`, 'good');
        this.pushHudSnapshot();
        return;
      }
    }

    const howIdx = this.getHowitzerCarIndex();
    if (howIdx >= 0 && Math.hypot(p.x, p.z - getCarCenterZ(howIdx)) < 3.4) {
      this.toggleHowitzerAiming();
      return;
    }

    for (const b of this.state.buildings) {
      if (b.type === 'planter') {
        const [bx, , bz] = this.slotToWorld(b.carIndex, b.slotX, b.slotZ);
        if (Math.hypot(bx - p.x, bz - p.z) < 2.4) {
          if (!b.cropPlanted) {
            if ((this.state.inventory.seed_potato || 0) <= 0) {
              this.notify('No seeds! Craft seeds from Fresh Produce or trade at Markets/Stations.', 'warn');
              return;
            }
            this.state.inventory.seed_potato = (this.state.inventory.seed_potato || 1) - 1;
            b.cropPlanted = true;
            b.cropProgress = 0;
            const mesh = this.buildingMeshes.get(b.id);
            if (mesh) this.syncPlanterVisual(b, mesh);
            soundEngine.playBuild();
            this.spawnParticles(bx, CAR_DECK_Y + 0.5, bz, 0x84cc16, 6, 1.5);
            this.notify('Planted Crop Seeds in deck Planter Box!', 'good');
            this.pushHudSnapshot();
            return;
          }
          if ((b.cropProgress || 0) >= 100) {
            b.cropPlanted = false;
            b.cropProgress = 0;
            const cropYield = 2 + (Math.random() > 0.5 ? 1 : 0);
            const seedYield = 1 + (Math.random() > 0.45 ? 1 : 0);
            this.addItem('fresh_crop', cropYield);
            this.addItem('seed_potato', seedYield);
            const mesh = this.buildingMeshes.get(b.id);
            if (mesh) this.syncPlanterVisual(b, mesh);
            soundEngine.playBuild();
            this.spawnParticles(bx, CAR_DECK_Y + 0.6, bz, 0x22c55e, 10, 2);
            this.notify(`Harvest complete: +${cropYield} Fresh Produce, +${seedYield} Seeds!`, 'good');
            this.pushHudSnapshot();
            return;
          }
          this.notify(`Crops still growing (${Math.floor(b.cropProgress || 0)}%). Crew assists growth.`, 'info');
          return;
        }
      }
    }

    for (const b of this.state.buildings) {
      if (b.type === 'bunk') {
        const [bx, , bz] = this.slotToWorld(b.carIndex, b.slotX, b.slotZ);
        if (Math.hypot(bx - p.x, bz - p.z) < 2.5) {
          if (this.enemies.length > 0) {
            this.notify('Cannot rest while hostiles are nearby!', 'warn');
            return;
          }
          const isIndoors = (this.state.carTypes[b.carIndex] || 'flatcar') === 'enclosed';
          const healGain = isIndoors ? 44 : 35;
          p.hp = Math.min(p.maxHp, p.hp + healGain);
          p.stamina = p.maxStamina;
          p.bodyTempC = Math.min(37.1, p.bodyTempC + (isIndoors ? 2.4 : 1.8));
          soundEngine.playUiClick();
          this.notify(
            `Rested warmly in bunk (+${healGain} HP${isIndoors ? ' indoors' : ''}, full Stamina).`,
            'good',
          );
          this.pushHudSnapshot();
          return;
        }
      }
    }

    if (Math.abs(p.x) < 2.4 && p.z > -7.2) {
      this.refuelTrain(8);
    }
  }

  private tryPlayerAttack() {
    if (this.playerAttackCd > 0) return;
    const weaponId = this.state.player.equippedWeapon;
    const wDef = ITEM_DEFS[weaponId];
    if (!wDef) return;

    const p = this.state.player;
    this.playerAttackCd = wDef.cooldown || 0.4;
    this.playerSwingAnim = 1;

    if (wDef.isMelee) {
      soundEngine.playMelee();
      const range = wDef.range || 2.4;
      let hitAny = false;
      for (const e of this.enemies) {
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= range) {
          this.damageEnemy(e, wDef.damage || 28, dx / (dist || 1), dz / (dist || 1));
          hitAny = true;
        }
      }
      if (hitAny) {
        this.hitstopTimer = 0.045;
        this.camShake = Math.max(this.camShake, 0.22);
      }
    } else {
      const ammoCost = wDef.ammoCost || 1;
      const haveAmmo = this.state.inventory.ammo || 0;
      const infinite = this.sandboxMode && this.sandboxInfiniteResources;
      if (!infinite && haveAmmo < ammoCost) {
        this.notify('Out of ammo! Switching to Crowbar [1] or craft rounds.', 'warn');
        this.equipWeapon('crowbar');
        return;
      }
      if (!infinite) {
        this.state.inventory.ammo = haveAmmo - ammoCost;
      }
      soundEngine.playGunshot(weaponId === 'shotgun' || weaponId === 'rifle');
      this.camShake = Math.max(this.camShake, weaponId === 'shotgun' ? 0.26 : 0.12);

      const pellets = wDef.pellets || 1;
      const spread = wDef.spread || 0.03;
      const py = this.playerMesh.group.position.y + 1.05;
      for (let i = 0; i < pellets; i++) {
        const ang = this.playerAimAngle + (Math.random() - 0.5) * spread;
        this.spawnProjectile(
          p.x + Math.sin(ang) * 0.6,
          py,
          p.z + Math.cos(ang) * 0.6,
          Math.sin(ang) * 34,
          Math.cos(ang) * 34,
          wDef.damage || 30,
          false,
        );
      }
      const mx = p.x + Math.sin(this.playerAimAngle) * 0.7;
      const mz = p.z + Math.cos(this.playerAimAngle) * 0.7;
      this.triggerMuzzleFlash(mx, py, mz, weaponId === 'shotgun' ? 28 : 18, 0xffd27d);
      this.soundNoiseLevel = Math.min(100, this.soundNoiseLevel + (weaponId === 'shotgun' ? 26 : 16));
      this.spawnParticles(mx, py, mz, 0xfef08a, 4, 2.5);
    }
  }

  private evaluateSlotForBuild(
    carIndex: number,
    slotX: number,
    slotZ: number,
  ): {
    valid: boolean;
    reason?: string;
    existing?: PlacedBuilding;
    isUpgrade?: boolean;
  } {
    const existing = this.state.buildings.find(
      (b) => b.carIndex === carIndex && b.slotX === slotX && b.slotZ === slotZ,
    );
    const carType = this.state.carTypes[carIndex] || 'flatcar';

    if (this.buildTool === 'repair') {
      if (!existing) return { valid: false, reason: 'Hover a structure to repair' };
      if (existing.hp >= existing.maxHp) {
        return { valid: false, reason: 'Already at full durability', existing };
      }
      const scrapNeed = this.getRepairCostScrap(existing);
      if ((this.state.inventory.scrap || 0) < scrapNeed) {
        return { valid: false, reason: `Needs ${scrapNeed} Scrap Metal`, existing };
      }
      return { valid: true, existing };
    }

    if (this.buildTool === 'move') {
      if (!this.movingBuildingId) {
        if (!existing) return { valid: false, reason: 'Click a structure to move it' };
        return { valid: true, existing };
      }
      const src = this.state.buildings.find((b) => b.id === this.movingBuildingId);
      if (!src) return { valid: false, reason: 'Select a structure to relocate' };
      if (existing && existing.id !== src.id) {
        return { valid: false, reason: 'Destination slot occupied', existing };
      }
      const srcDef = BUILDING_DEFS[src.type];
      if (srcDef.edgeOnly && slotX === 0) {
        return { valid: false, reason: 'Car edge slots only' };
      }
      if (carType === 'howitzer' && slotX === 0 && Math.abs(slotZ) <= 1) {
        return { valid: false, reason: 'Occupied by 150mm Howitzer mount' };
      }
      if ((carType === 'battle_50mm' || carType === 'battle_75mm') && Math.abs(slotZ) <= 1) {
        return { valid: false, reason: 'Occupied by Armored Cannon Turret' };
      }
      if (srcDef.disallowEnclosed && carType === 'enclosed') {
        return { valid: false, reason: 'Open deck car only (boxcar has roof)' };
      }
      return { valid: true, existing };
    }

    // Tool === 'place'
    const def = BUILDING_DEFS[this.buildType];
    if (existing) {
      if (def.upgradeFrom && existing.type === def.upgradeFrom) {
        if (def.requiresWorkbench && !this.hasBuildingType('workbench')) {
          return { valid: false, reason: 'Requires Workbench onboard', existing, isUpgrade: true };
        }
        if (def.requiredEra && eraRank(this.state.era) < eraRank(def.requiredEra)) {
          return {
            valid: false,
            reason: `Requires ${ERA_SPECS[def.requiredEra].name}`,
            existing,
            isUpgrade: true,
          };
        }
        const upgCost = this.getUpgradeDeltaCost(existing.type, this.buildType);
        if (!this.hasCost(upgCost)) {
          return { valid: false, reason: 'Insufficient materials to upgrade', existing, isUpgrade: true };
        }
        return { valid: true, existing, isUpgrade: true };
      }
      return { valid: false, reason: 'Slot occupied', existing };
    }

    if (carType === 'howitzer' && slotX === 0 && Math.abs(slotZ) <= 1) {
      return { valid: false, reason: 'Occupied by 150mm Howitzer mount' };
    }
    if ((carType === 'battle_50mm' || carType === 'battle_75mm') && Math.abs(slotZ) <= 1) {
      return { valid: false, reason: 'Occupied by Armored Cannon Turret' };
    }
    if (def.edgeOnly && slotX === 0) {
      return { valid: false, reason: 'Car edge slots only' };
    }
    if (def.disallowEnclosed && carType === 'enclosed') {
      return { valid: false, reason: 'Open deck car only (boxcar has roof)' };
    }
    if (def.requiresWorkbench && !this.hasBuildingType('workbench')) {
      return { valid: false, reason: 'Requires Workbench onboard' };
    }
    if (def.requiredEra && eraRank(this.state.era) < eraRank(def.requiredEra)) {
      return { valid: false, reason: `Requires ${ERA_SPECS[def.requiredEra].name}` };
    }
    if (!this.hasCost(def.cost)) {
      return { valid: false, reason: 'Insufficient materials' };
    }
    return { valid: true };
  }

  private updateBuildGridVisuals() {
    this.buildGridGroup.visible = this.buildActive;
    if (!this.buildActive) return;

    const movingSrc = this.movingBuildingId
      ? this.state.buildings.find((b) => b.id === this.movingBuildingId) || null
      : null;
    const activeType = movingSrc ? movingSrc.type : this.buildType;
    const def = BUILDING_DEFS[activeType];

    for (const tile of this.buildGridTiles) {
      const isHovered =
        this.hoveredSlot &&
        this.hoveredSlot.carIndex === tile.carIndex &&
        this.hoveredSlot.slotX === tile.slotX &&
        this.hoveredSlot.slotZ === tile.slotZ;

      const existing = this.state.buildings.find(
        (b) => b.carIndex === tile.carIndex && b.slotX === tile.slotX && b.slotZ === tile.slotZ,
      );
      const carType = this.state.carTypes[tile.carIndex] || 'flatcar';

      if (isHovered && this.hoveredSlot) {
        tile.mat.color.setHex(
          this.hoveredSlot.valid
            ? this.buildTool === 'place'
              ? 0x4ade80
              : 0x38bdf8
            : 0xef4444,
        );
        tile.mat.opacity = 0.88;
        continue;
      }

      if (movingSrc && existing?.id === movingSrc.id) {
        tile.mat.color.setHex(0xf59e0b);
        tile.mat.opacity = 0.78;
        continue;
      }

      if (existing) {
        if (this.buildTool === 'repair') {
          if (existing.hp < existing.maxHp) {
            tile.mat.color.setHex(0xf97316);
            tile.mat.opacity = 0.72;
          } else {
            tile.mat.color.setHex(0x475569);
            tile.mat.opacity = 0.16;
          }
        } else if (this.buildTool === 'move') {
          tile.mat.color.setHex(0x22d3ee);
          tile.mat.opacity = 0.48;
        } else if (def.upgradeFrom && existing.type === def.upgradeFrom) {
          tile.mat.color.setHex(0xfacc15);
          tile.mat.opacity = 0.65;
        } else {
          tile.mat.color.setHex(0x64748b);
          tile.mat.opacity = 0.22;
        }
        continue;
      }

      const geoCompat =
        (!def.edgeOnly || tile.slotX !== 0) && (!def.disallowEnclosed || carType !== 'enclosed');
      if (this.buildTool === 'repair') {
        tile.mat.color.setHex(0x334155);
        tile.mat.opacity = 0.08;
      } else if (this.buildTool === 'move') {
        if (!movingSrc) {
          tile.mat.color.setHex(0x334155);
          tile.mat.opacity = 0.1;
        } else {
          tile.mat.color.setHex(geoCompat ? 0x38bdf8 : 0x334155);
          tile.mat.opacity = geoCompat ? 0.35 : 0.1;
        }
      } else {
        tile.mat.color.setHex(geoCompat ? 0x22c55e : 0x475569);
        tile.mat.opacity = geoCompat ? 0.34 : 0.12;
      }
    }
  }

  private updateBuildGhost() {
    if (!this.buildActive) {
      this.hoveredSlot = null;
      this.buildGridGroup.visible = false;
      return;
    }

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    if (!this.raycaster.ray.intersectPlane(_deckPlane, _vec3A)) {
      if (this.hoveredSlot !== null) {
        this.hoveredSlot = null;
        this.lastHoverKey = '';
        this.pushHudSnapshot();
      }
      if (this.ghostMesh) this.ghostMesh.visible = false;
      this.updateBuildGridVisuals();
      return;
    }

    const slot = this.worldToNearestSlot(_vec3A.x, _vec3A.z);
    if (!slot) {
      if (this.hoveredSlot !== null) {
        this.hoveredSlot = null;
        this.lastHoverKey = '';
        this.pushHudSnapshot();
      }
      if (this.ghostMesh) this.ghostMesh.visible = false;
      this.updateBuildGridVisuals();
      return;
    }

    const evalRes = this.evaluateSlotForBuild(slot.carIndex, slot.slotX, slot.slotZ);
    const hoverKey = `${slot.carIndex}:${slot.slotX}:${slot.slotZ}:${this.buildTool}:${this.buildType}:${this.movingBuildingId || ''}:${evalRes.valid}:${evalRes.reason || ''}`;
    this.hoveredSlot = { ...slot, valid: evalRes.valid, reason: evalRes.reason };

    const showGhost =
      this.buildTool === 'place' || (this.buildTool === 'move' && Boolean(this.movingBuildingId));
    const ghostTargetType =
      this.buildTool === 'move' && this.movingBuildingId
        ? this.state.buildings.find((b) => b.id === this.movingBuildingId)?.type || this.buildType
        : this.buildType;

    if (showGhost) {
      if (!this.ghostMesh || this.ghostType !== ghostTargetType) {
        if (this.ghostMesh) this.trainRoot.remove(this.ghostMesh);
        this.ghostMesh = buildBuildingMesh(ghostTargetType, this.textures, true);
        this.ghostType = ghostTargetType;
        this.trainRoot.add(this.ghostMesh);
      }

      const [wx, wy, wz] = this.slotToWorld(slot.carIndex, slot.slotX, slot.slotZ);
      this.ghostMesh.position.set(wx, wy, wz);
      this.ghostMesh.rotation.y = getBuildingSlotRotation(ghostTargetType, slot.slotX);
      this.ghostMesh.visible = true;
      this.ghostMesh.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
          mat.emissive.setHex(
            evalRes.valid ? (this.buildTool === 'move' ? 0x0284c7 : 0x16a34a) : 0xdc2626,
          );
          mat.emissiveIntensity = 0.7;
        }
      });
    } else if (this.ghostMesh) {
      this.ghostMesh.visible = false;
    }

    this.updateBuildGridVisuals();

    if (hoverKey !== this.lastHoverKey) {
      this.lastHoverKey = hoverKey;
      this.pushHudSnapshot();
    }
  }

  private handleBuildLeftClick() {
    if (!this.hoveredSlot) return;
    const { carIndex, slotX, slotZ } = this.hoveredSlot;
    const evalRes = this.evaluateSlotForBuild(carIndex, slotX, slotZ);

    if (this.buildTool === 'repair') {
      if (!evalRes.valid || !evalRes.existing) {
        this.notify(evalRes.reason || 'Nothing to repair here.', 'warn');
        return;
      }
      const target = evalRes.existing;
      const cost = this.getRepairCostScrap(target);
      this.state.inventory.scrap = Math.max(0, (this.state.inventory.scrap || 0) - cost);
      target.hp = target.maxHp;
      const [wx, wy, wz] = this.slotToWorld(carIndex, slotX, slotZ);
      soundEngine.playBuild();
      this.spawnParticles(wx, wy + 0.6, wz, 0x4ade80, 7, 2.2);
      this.notify(`Repaired ${BUILDING_DEFS[target.type].name} to full HP (-${cost} Scrap).`, 'good');
      this.lastHoverKey = '';
      this.pushHudSnapshot();
      return;
    }

    if (this.buildTool === 'move') {
      if (!this.movingBuildingId) {
        if (!evalRes.existing) {
          this.notify('Click an existing structure to relocate it.', 'info');
          return;
        }
        this.movingBuildingId = evalRes.existing.id;
        this.buildType = evalRes.existing.type;
        soundEngine.playUiClick();
        this.notify(
          `Moving ${BUILDING_DEFS[evalRes.existing.type].name} — click destination slot (Right-click cancels).`,
          'info',
        );
        this.lastHoverKey = '';
        this.pushHudSnapshot();
        return;
      }

      if (!evalRes.valid) {
        this.notify(evalRes.reason || 'Cannot relocate there.', 'warn');
        return;
      }

      const src = this.state.buildings.find((b) => b.id === this.movingBuildingId);
      if (!src) {
        this.movingBuildingId = null;
        return;
      }
      if (src.carIndex === carIndex && src.slotX === slotX && src.slotZ === slotZ) {
        this.movingBuildingId = null;
        soundEngine.playUiClick();
        this.lastHoverKey = '';
        this.pushHudSnapshot();
        return;
      }

      src.carIndex = carIndex;
      src.slotX = slotX;
      src.slotZ = slotZ;
      const def = BUILDING_DEFS[src.type];
      const carType = this.state.carTypes[carIndex] || 'flatcar';
      const newMaxHp = def.indoorBonus && carType === 'enclosed' ? Math.round(def.maxHp * 1.25) : def.maxHp;
      const hpRatio = src.hp / Math.max(1, src.maxHp);
      src.maxHp = newMaxHp;
      src.hp = Math.min(newMaxHp, Math.max(1, Math.round(newMaxHp * hpRatio)));

      const mesh = this.buildingMeshes.get(src.id);
      const [wx, wy, wz] = this.slotToWorld(carIndex, slotX, slotZ);
      if (mesh) {
        mesh.position.set(wx, wy, wz);
        mesh.rotation.y = getBuildingSlotRotation(src.type, slotX);
      }
      this.syncBuildingLightingPool();
      soundEngine.playBuild();
      this.spawnParticles(wx, wy + 0.5, wz, 0x38bdf8, 8, 2.4);
      this.notify(`Relocated ${def.name} to Car #${carIndex + 1}.`, 'good');
      this.movingBuildingId = null;
      this.lastHoverKey = '';
      this.pushHudSnapshot();
      return;
    }

    // Tool === 'place'
    const def = BUILDING_DEFS[this.buildType];
    if (!evalRes.valid) {
      this.notify(evalRes.reason || 'Cannot build here.', 'warn');
      return;
    }

    const carType = this.state.carTypes[carIndex] || 'flatcar';
    const [wx, wy, wz] = this.slotToWorld(carIndex, slotX, slotZ);

    if (evalRes.isUpgrade && evalRes.existing) {
      const target = evalRes.existing;
      const upgCost = this.getUpgradeDeltaCost(target.type, this.buildType);
      this.consumeCost(upgCost);
      const newMaxHp =
        def.indoorBonus && carType === 'enclosed' ? Math.round(def.maxHp * 1.25) : def.maxHp;
      target.type = this.buildType;
      target.maxHp = newMaxHp;
      target.hp = newMaxHp;
      const oldMesh = this.buildingMeshes.get(target.id);
      if (oldMesh) this.trainRoot.remove(oldMesh);
      const newMesh = buildBuildingMesh(target.type, this.textures, false);
      newMesh.position.set(wx, wy, wz);
      newMesh.rotation.y = getBuildingSlotRotation(target.type, slotX);
      this.trainRoot.add(newMesh);
      this.buildingMeshes.set(target.id, newMesh);
      this.syncBuildingLightingPool();
      soundEngine.playBuild();
      this.spawnParticles(wx, wy + 0.6, wz, 0xfacc15, 10, 2.8);
      this.notify(`Upgraded to ${def.name} on Car #${carIndex + 1}!`, 'good');
      this.lastHoverKey = '';
      this.pushHudSnapshot();
      return;
    }

    this.consumeCost(def.cost);
    const maxHp =
      def.indoorBonus && carType === 'enclosed' ? Math.round(def.maxHp * 1.25) : def.maxHp;
    const placed: PlacedBuilding = {
      id: `bld_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      type: this.buildType,
      carIndex,
      slotX,
      slotZ,
      hp: maxHp,
      maxHp,
      cooldown: 0,
    };
    this.state.buildings.push(placed);
    const mesh = buildBuildingMesh(placed.type, this.textures, false);
    mesh.position.set(wx, wy, wz);
    mesh.rotation.y = getBuildingSlotRotation(placed.type, placed.slotX);
    this.trainRoot.add(mesh);
    this.buildingMeshes.set(placed.id, mesh);
    this.syncBuildingLightingPool();
    soundEngine.playBuild();
    this.spawnParticles(wx, wy + 0.5, wz, 0xf59e0b, 8, 2.5);
    this.notify(
      `${def.name} built on Car #${placed.carIndex + 1}${def.indoorBonus && carType === 'enclosed' ? ' (+25% Indoor Durability)' : ''}.`,
      'good',
    );
    this.lastHoverKey = '';
    this.pushHudSnapshot();
  }

  private updateStoppedThreatAndSpawns(dt: number) {
    const spec = ERA_SPECS[this.state.era];
    const biome = this.getCurrentRouteNode().biome;
    const biomeThreat = BIOME_INFO[biome].threatMult;

    if (this.currentSpeed < 0.8) {
      this.stoppedDuration += dt;
      const nightBoost = Math.sin(this.state.timeOfDay * Math.PI * 2) < 0 ? 1.35 : 1.0;

      if (biome === 'station_fort') {
        this.threatLevel = Math.max(0, this.threatLevel - dt * 12);
        return;
      }

      this.threatLevel = Math.min(
        100,
        this.threatLevel +
          dt * (4.8 * spec.noiseFactor + this.soundNoiseLevel * 0.045) * nightBoost * biomeThreat,
      );

      const maxZombies = biome === 'city' ? 24 : biome === 'plains' ? 8 : 16;
      const spawnDelay = biome === 'city' ? 3.0 : biome === 'plains' ? 11.0 : 6.2;

      if ((this.stoppedDuration > spawnDelay || this.soundNoiseLevel > 65) && this.enemies.length < maxZombies) {
        this.enemySpawnTimer -= dt;
        if (this.enemySpawnTimer <= 0) {
          const baseWave = this.threatLevel > 65 ? 3 : this.threatLevel > 30 ? 2 : 1;
          const waveCount =
            biome === 'city'
              ? Math.min(4, baseWave + 1)
              : biome === 'plains'
                ? 1
                : baseWave;
          for (let i = 0; i < waveCount; i++) {
            this.spawnZombieFromWasteland();
          }
          const baseCd = Math.max(2.3, (6.4 - this.threatLevel * 0.035) / Math.max(0.45, biomeThreat));
          this.enemySpawnTimer = baseCd;
          if (this.enemies.length <= waveCount) {
            soundEngine.playAlert(true);
            this.notify(
              biome === 'city'
                ? 'CITY SWARM INCOMING! Stopping in city ruins draws heavy hordes!'
                : this.soundNoiseLevel > 65
                  ? 'LOUD NOISE! Infected rushing toward the sound!'
                  : 'HORDE DETECTED! Train stopped for too long!',
              'danger',
            );
          }
        }
      }
    } else {
      this.stoppedDuration = Math.max(0, this.stoppedDuration - dt * 2.5);
      this.threatLevel = Math.max(0, this.threatLevel - dt * 7);

      // In dense city ruins (or when very loud), stray zombies rush toward the train
      if (
        (biome === 'city' && this.currentSpeed < 6.0 || this.soundNoiseLevel > 72) &&
        this.enemies.length < 10
      ) {
        this.enemySpawnTimer -= dt;
        if (this.enemySpawnTimer <= 0) {
          this.enemySpawnTimer = 5.5;
          this.spawnZombieFromWasteland();
        }
      }

      // Zombies still on ground fall behind if train moves fast
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (!e.onPlayerTrain && !e.onParallelTrain) {
          e.z -= this.currentSpeed * dt;
          e.mesh.group.position.z = e.z;
          if (e.z < -70) {
            this.scene.remove(e.mesh.group);
            this.enemies.splice(i, 1);
          }
        }
      }
    }
  }

  private spawnZombieFromWasteland() {
    const side = Math.random() > 0.5 ? 1 : -1;
    const x = side === -1 ? -14 - Math.random() * 6 : 11.5 + Math.random() * 6;
    const backZ = getCarCenterZ(this.state.carCount - 1);
    const z = THREE.MathUtils.lerp(backZ - 4, -4, Math.random());

    const biome = this.getCurrentRouteNode().biome;
    const isNight = Math.sin(this.state.timeOfDay * Math.PI * 2) < -0.1;
    const roll = Math.random();
    let variant: EnemyVariant = 'walker';
    let kind: 'zombie' | 'bandit' = 'zombie';
    let hp = 62 + this.state.day * 6;
    let speed = 2.8 + Math.random() * 1.0;
    let damage = 11 + this.state.day * 1.5;

    if ((biome === 'city' || isNight) && roll < 0.24) {
      variant = 'sprinter';
      hp = 44 + this.state.day * 4;
      speed = 4.9 + Math.random() * 0.7;
      damage = 13 + this.state.day * 1.2;
    } else if ((biome === 'city' || this.threatLevel > 45) && roll >= 0.24 && roll < 0.38) {
      variant = 'brute';
      hp = 155 + this.state.day * 12;
      speed = 1.95;
      damage = 22 + this.state.day * 2.0;
    } else if (biome === 'city' && roll >= 0.88) {
      variant = 'sniper';
      kind = 'bandit';
      hp = 68 + this.state.day * 5;
      speed = 2.6;
      damage = 16;
    }

    const meshKind = variant === 'walker' ? 'zombie' : variant;
    const mesh = buildCharacterMesh({
      kind: meshKind,
      contactShadowTexture: this.textures.contactShadow,
    });
    mesh.group.position.set(x, 0, z);
    this.scene.add(mesh.group);

    this.enemies.push({
      id: `z_${Date.now()}_${Math.random()}`,
      kind,
      variant,
      hp,
      maxHp: hp,
      speed,
      damage,
      x,
      y: 0,
      z,
      vy: 0,
      attackCd: 0.5,
      fenceZapCd: 0,
      hitFlash: 0,
      onPlayerTrain: false,
      onParallelTrain: false,
      mesh,
    });
  }

  private spawnScavengeNodesAroundTrain() {
    if (this.scavengeNodes.length >= 7) return;
    const biome = this.getCurrentRouteNode().biome;
    const kinds: Array<'wreck' | 'crate' | 'coal' | 'timber'> = [
      'wreck',
      'crate',
      'coal',
      'timber',
    ];
    const spawnTotal = biome === 'yard' || biome === 'city' ? 5 : 4;
    for (let i = 0; i < spawnTotal; i++) {
      const kind = kinds[(Math.floor(Math.random() * kinds.length) + i) % kinds.length];
      const side = i % 2 === 0 ? -1 : 1;
      const x = side === -1 ? -4.8 - Math.random() * 4.5 : 8.8 + Math.random() * 2.8;
      const backZ = getCarCenterZ(this.state.carCount - 1);
      const z = THREE.MathUtils.lerp(backZ - 2, -2, Math.random());

      const loot: Partial<Record<ItemId, number>> = {};
      if (kind === 'wreck') {
        loot.scrap = (biome === 'yard' ? 7 : 4) + Math.floor(Math.random() * 5);
        if (Math.random() > 0.38 || biome === 'city') {
          loot.electronics = 1 + Math.floor(Math.random() * 2);
        }
      } else if (kind === 'crate') {
        loot.ammo = 6 + Math.floor(Math.random() * 8);
        loot.ration = 1;
        if (Math.random() > 0.55) loot.seed_potato = 2;
      } else if (kind === 'coal') {
        loot.coal = 5 + Math.floor(Math.random() * 5);
        if (biome === 'yard' && Math.random() > 0.4) loot.diesel_fuel = 3;
      } else {
        loot.wood = 5 + Math.floor(Math.random() * 5);
      }

      const mesh = buildScavengeNodeMesh(kind, this.textures);
      mesh.position.set(x, 0, z);
      this.scene.add(mesh);
      this.scavengeNodes.push({
        id: `scav_${Date.now()}_${i}`,
        kind,
        x,
        z,
        loot,
        mesh,
        collected: false,
      });
    }
  }

  private updateEncounters(dt: number) {
    if (this.encounterType === 'none') {
      if (this.currentSpeed > 3.5 && this.encounterCooldown <= 0) {
        this.encounterTimer -= dt;
        if (this.encounterTimer <= 0) {
          this.encounterTimer = 58 + Math.random() * 28;
          const isBandit = Math.random() < 0.48;
          this.startParallelEncounter(isBandit ? 'bandit' : 'market');
        }
      }
      return;
    }

    // Active encounter!
    if (this.parallelTrainGroup) {
      if (this.encounterType === 'bandit_wreck') {
        if (this.banditCrashing) {
          // Multi-segment derailment crash animation over ~2.1s!
          this.banditCrashProgress = Math.min(1, this.banditCrashProgress + dt / 2.1);
          const p = this.banditCrashProgress;
          const ease = 1 - Math.pow(1 - p, 2.2);

          // Loco jackknifes off the right shoulder and digs into the gravel
          const loco = this.parallelTrainGroup.locoGroup;
          loco.position.x = ease * 1.45;
          loco.position.y = Math.abs(Math.sin(p * Math.PI * 2.4)) * (1 - p) * 0.72;
          loco.position.z = -ease * 1.4;
          loco.rotation.z = -ease * 0.46;
          loco.rotation.y = ease * 0.24;
          loco.rotation.x = ease * 0.08;

          // Trailing cars whip outward, roll over and telescope into each other
          const car0 = this.parallelTrainGroup.carGroups[0];
          if (car0) {
            car0.position.x = -ease * 1.85;
            car0.position.y = Math.abs(Math.sin(p * Math.PI * 3.0 + 0.5)) * (1 - p) * 0.95;
            car0.position.z = getCarCenterZ(0) + ease * 1.5;
            car0.rotation.z = ease * 0.78;
            car0.rotation.y = -ease * 0.36;
            car0.rotation.x = -ease * 0.14;
          }
          const car1 = this.parallelTrainGroup.carGroups[1];
          if (car1) {
            car1.position.x = ease * 2.35;
            car1.position.y = Math.abs(Math.sin(p * Math.PI * 2.6 + 1.1)) * (1 - p) * 1.05;
            car1.position.z = getCarCenterZ(1) + ease * 2.4;
            car1.rotation.z = -ease * 0.92;
            car1.rotation.y = ease * 0.42;
            car1.rotation.x = ease * 0.16;
          }

          this.wreckSmokeTimer -= dt;
          if (this.wreckSmokeTimer <= 0) {
            this.wreckSmokeTimer = 0.09;
            this.spawnParticles(PARALLEL_TRACK_X + 0.8, 1.4, this.parallelTrainZ + 2, 0xf97316, 3, 4.5);
            this.spawnParticles(PARALLEL_TRACK_X - 1.2, 1.6, this.parallelTrainZ - 11, 0x334155, 4, 4.0);
            this.spawnParticles(PARALLEL_TRACK_X + 1.5, 1.2, this.parallelTrainZ - 21, 0xfbbf24, 2, 3.8);
          }

          if (this.banditCrashProgress >= 1) {
            this.banditCrashing = false;
            this.pushHudSnapshot();
          }
          return;
        }

        // Settled wreck scrolls behind if player drives away
        if (this.currentSpeed > 0.5) {
          this.parallelTrainZ -= this.currentSpeed * dt;
          this.parallelTrainGroup.group.position.z = this.parallelTrainZ;
        }
        this.wreckSmokeTimer -= dt;
        if (this.wreckSmokeTimer <= 0) {
          this.wreckSmokeTimer = 0.18;
          this.spawnParticles(PARALLEL_TRACK_X, 2.4, this.parallelTrainZ + 1.5, 0x1e293b, 2, 1.5);
          this.spawnParticles(PARALLEL_TRACK_X, 1.8, this.parallelTrainZ - 6.0, 0xf97316, 1, 1.2);
        }
        if (this.parallelTrainZ < -85) {
          this.endParallelEncounter('Raider train wreck fell far behind.');
        }
        return;
      }

      this.parallelTrainZ = THREE.MathUtils.damp(this.parallelTrainZ, this.parallelTargetZ, 1.8, dt);
      this.parallelTrainGroup.group.position.set(PARALLEL_TRACK_X, 0, this.parallelTrainZ);
      for (const w of this.parallelTrainGroup.wheels) {
        w.rotation.x += Math.max(this.currentSpeed, 10) * dt * 1.4;
      }

      // Enemy Train Roof Twin-Autocannon Turrets aim & suppress player train!
      if (this.encounterType === 'bandit') {
        const p = this.state.player;
        const heads = this.parallelTrainGroup.banditTurretHeads;
        for (let hi = 0; hi < heads.length; hi++) {
          const head = heads[hi];
          const carWorldZ = this.parallelTrainZ + getCarCenterZ(hi);
          const ang = Math.atan2(p.x - PARALLEL_TRACK_X, p.z - carWorldZ);
          head.rotation.y = ang;
          this.banditTurretCds[hi] = Math.max(0, (this.banditTurretCds[hi] ?? 1.5) - dt);
          if (this.banditTurretCds[hi] <= 0 && Math.abs(carWorldZ - p.z) < 28) {
            this.banditTurretCds[hi] = this.banditIsDreadnought
              ? 1.45 + Math.random() * 0.45
              : 2.15 + Math.random() * 0.65;
            const shotDmg =
              (this.banditIsDreadnought ? 14 : 10) + Math.min(8, this.state.day * 2);
            const sx = PARALLEL_TRACK_X + Math.sin(ang) * 1.1;
            const sz = carWorldZ + Math.cos(ang) * 1.1;
            this.spawnProjectile(
              sx,
              CAR_DECK_Y + 0.9,
              sz,
              Math.sin(ang) * 26,
              Math.cos(ang) * 26,
              shotDmg,
              true,
            );
            this.triggerMuzzleFlash(sx, CAR_DECK_Y + 0.9, sz, 16, 0xff8a65);
            this.spawnParticles(sx, CAR_DECK_Y + 0.9, sz, 0xf87171, 3, 1.8);
          }
        }

        // Raiders lob arcing Molotov/incendiary flasks onto player train decks
        this.banditGrenadeCd -= dt;
        if (this.banditGrenadeCd <= 0 && this.parallelTrainZ > -18) {
          this.banditGrenadeCd = this.banditIsDreadnought ? 5.8 : 9.2;
          const targetCar = Math.floor(Math.random() * this.state.carCount);
          const tx = (Math.random() - 0.5) * (CAR_WIDTH - 1.2);
          const tz = getCarCenterZ(targetCar) + (Math.random() - 0.5) * 3.8;
          this.spawnEnemyGrenade(PARALLEL_TRACK_X - 0.8, CAR_DECK_Y + 1.4, this.parallelTrainZ - 4, tx, tz);
        }

        // Raiders occasionally fire a red night spotter flare
        const isNight = Math.sin(this.state.timeOfDay * Math.PI * 2) < -0.05;
        this.banditFlareCd -= dt;
        if (isNight && this.banditFlareCd <= 0 && this.parallelTrainZ > -20) {
          this.banditFlareCd = 16;
          this.spawnFlare(PARALLEL_TRACK_X - 2.0, this.parallelTrainZ + 4, 0xff4d4d, 11);
        }
      }
    }

    this.encounterTimeRemaining -= dt;

    if (this.encounterType === 'bandit') {
      // If running at Throttle 3 (Full), player can outrun bandit train!
      if (this.state.throttle === 3 && this.currentSpeed >= ERA_SPECS[this.state.era].maxSpeed * 0.9) {
        this.outrunTimer += dt;
        if (this.outrunTimer >= 10) {
          this.endParallelEncounter('Pushed full throttle and outran the raider train!');
          return;
        }
      } else {
        this.outrunTimer = Math.max(0, this.outrunTimer - dt * 0.5);
      }

      const banditsAlive = this.enemies.filter((e) => e.kind === 'bandit').length;
      if ((banditsAlive === 0 && this.encounterTimeRemaining < 43) || this.banditTrainHp <= 0) {
        this.startBanditTrainCrash();
        return;
      }
    }

    if (this.encounterTimeRemaining <= 0) {
      this.endParallelEncounter(
        this.encounterType === 'market'
          ? 'Merchant train switched rails and vanished into the fog.'
          : 'Raider train fell back and retreated.',
      );
    }
  }

  private startBanditTrainCrash() {
    if (this.encounterType !== 'bandit' || this.banditCrashing) return;
    this.encounterType = 'bandit_wreck';
    this.banditTrainHp = 0;
    this.banditCrashing = true;
    this.banditCrashProgress = 0;
    this.encounterTimeRemaining = 90;
    this.state.defeatedBanditTrain = true;
    this.camShake = 0.72;
    soundEngine.playTrainCrash();
    soundEngine.playExplosion();

    // Clear surviving parallel boarders caught in the derailment
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].onParallelTrain) {
        this.scene.remove(this.enemies[i].mesh.group);
        this.enemies.splice(i, 1);
      }
    }

    if (this.parallelTrainGroup) {
      this.spawnParticles(PARALLEL_TRACK_X, 2.5, this.parallelTrainZ + 1.5, 0xf97316, 18, 6);
      this.spawnParticles(PARALLEL_TRACK_X, 2.2, this.parallelTrainZ - 10, 0x334155, 16, 5);
      this.spawnParticles(PARALLEL_TRACK_X, 2.2, this.parallelTrainZ - 20, 0xfbbf24, 14, 5);
    }

    this.notify('RAIDER TRAIN DERAILING! Heavy armored cars crashing off the rails!', 'good');
    this.pushHudSnapshot();
  }

  public resolveBanditWreck(choice: BanditWreckChoice) {
    if (this.encounterType !== 'bandit_wreck') return;
    soundEngine.playUiClick();

    if (choice === 'loot') {
      this.state.throttle = 0;
      const wreckBaseZ = this.parallelTrainZ;
      const lootConfigs: Array<{
        kind: 'wreck' | 'crate';
        x: number;
        z: number;
        loot: Partial<Record<ItemId, number>>;
      }> = [
        {
          kind: 'crate',
          x: PARALLEL_TRACK_X - 2.3,
          z: wreckBaseZ - 3.5,
          loot: { ammo: 18, scrap: 10 },
        },
        {
          kind: 'wreck',
          x: PARALLEL_TRACK_X - 2.4,
          z: wreckBaseZ - 9.5,
          loot: { electronics: 4, diesel_fuel: 5, medkit: 1 },
        },
        {
          kind: 'crate',
          x: PARALLEL_TRACK_X - 2.2,
          z: wreckBaseZ - 16.5,
          loot: {
            ration: 3,
            coal: 8,
            ...((this.state.inventory.shotgun || 0) === 0 ? { shotgun: 1 } : { scrap: 12 }),
          },
        },
      ];
      lootConfigs.forEach((cfg, idx) => {
        const mesh = buildScavengeNodeMesh(cfg.kind, this.textures);
        mesh.position.set(cfg.x, 0, cfg.z);
        this.scene.add(mesh);
        this.scavengeNodes.push({
          id: `bwreck_${Date.now()}_${idx}`,
          kind: cfg.kind,
          x: cfg.x,
          z: cfg.z,
          loot: cfg.loot,
          mesh,
          collected: false,
        });
      });
      this.notify(
        'Train halted! Step onto the adjacent track [E] to loot the raider supply crates.',
        'good',
      );
      this.pushHudSnapshot();
      return;
    }

    if (choice === 'take_car') {
      const freeBypass = this.sandboxMode && this.sandboxInfiniteResources;
      if (!this.hasRailwayCrane() && !freeBypass) {
        this.notify(
          'Heavy railcar too massive to lift by hand! Couple a Railway Crane Car in Engine Bay to claim it.',
          'danger',
        );
        return;
      }
      if (freeBypass) {
        this.completeCarSalvage('enclosed', 'bandit');
        return;
      }
      this.state.throttle = 0;
      this.brakeEngaged = true;
      this.craneRecovery = {
        source: 'bandit',
        carType: 'enclosed',
        targetX: PARALLEL_TRACK_X,
        targetZ: this.parallelTrainZ - 6,
        elapsed: 0,
        duration: 4.2,
      };
      soundEngine.playBuild();
      this.notify('Railway Crane deploying outriggers to hoist Raider Boxcar!', 'info');
      this.pushHudSnapshot();
      return;
    }

    this.endParallelEncounter('Left the burning raider wreck behind.');
  }

  private startParallelEncounter(type: 'market' | 'bandit') {
    this.encounterType = type;
    this.encounterTimeRemaining = 45;
    this.outrunTimer = 0;
    this.parallelTrainZ = -85;
    this.parallelTargetZ = -2;
    this.banditIsDreadnought = false;
    this.parallelTrainGroup = buildParallelTrain(type, this.textures);
    this.parallelTrainGroup.group.position.set(PARALLEL_TRACK_X, 0, this.parallelTrainZ);
    this.scene.add(this.parallelTrainGroup.group);

    soundEngine.playHorn(type === 'market' ? 'diesel' : 'steam');

    if (type === 'market') {
      this.marketOffers = createMarketOffers(this.state.era);
      this.recruitAvailable = this.state.crew.length < 4;
      this.radioFeed = 'Radio Contact: Merchant train alongside! Ready to barter supplies.';
      this.notify(
        'MERCHANT TRAIN ALONGSIDE! Click "Rail Market" to trade or hire crew!',
        'good',
      );
    } else {
      this.banditEncounterCount += 1;
      const isDread =
        this.banditEncounterCount % 3 === 0 ||
        (this.state.distanceKm >= 12 && this.state.day >= 2 && Math.random() < 0.35);
      this.banditIsDreadnought = isDread;
      if (isDread) {
        this.parallelTrainGroup.group.scale.set(1.08, 1.12, 1.05);
        this.parallelTrainGroup.group.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
            child.material = child.material.clone();
            child.material.color.lerp(_color.setHex(0x2b0a0a), 0.35);
          }
        });
      }

      soundEngine.playAlert(true);
      this.banditTrainMaxHp = isDread
        ? 820 + this.state.day * 80
        : 380 + this.state.day * 55;
      this.banditTrainHp = this.banditTrainMaxHp;
      this.banditCrashing = false;
      this.banditCrashProgress = 0;
      this.banditTurretCds = [1.2, 2.0];
      this.banditGrenadeCd = isDread ? 4.5 : 7.5;
      this.banditFlareCd = 5.0;
      this.radioFeed = isDread
        ? 'MAYDAY! Armored DREADNOUGHT Gun-Train intercepting — use 150mm Howitzer!'
        : 'DANGER SIGNAL: Armored Raider train with roof turrets on parallel track!';
      this.notify(
        isDread
          ? 'BOSS ALERT: ARMORED DREADNOUGHT! Heavy turrets & incendiary barrages incoming!'
          : 'ALERT: ARMED RAIDER TRAIN ALONGSIDE! Watch the roof turrets—fight, bombard, or push FULL throttle!',
        'danger',
      );
      const count = (isDread ? 4 : 2) + Math.min(3, Math.floor(this.state.day / 2) + 1);
      for (let i = 0; i < count; i++) {
        const isSniper = i === count - 1;
        const bx = PARALLEL_TRACK_X - 0.8;
        const bz = getCarCenterZ(i % 2) + (Math.random() - 0.5) * 3;
        const mesh = buildCharacterMesh({
          kind: isSniper ? 'sniper' : 'bandit',
          contactShadowTexture: this.textures.contactShadow,
        });
        mesh.group.position.set(bx, CAR_DECK_Y, bz);
        this.scene.add(mesh.group);
        this.enemies.push({
          id: `bandit_${Date.now()}_${i}`,
          kind: 'bandit',
          variant: isSniper ? 'sniper' : 'bandit',
          hp: (isDread ? 105 : 82) + this.state.day * 9,
          maxHp: (isDread ? 105 : 82) + this.state.day * 9,
          speed: 3.5,
          damage: isSniper ? 18 : 14,
          x: bx,
          y: CAR_DECK_Y,
          z: bz,
          vy: 0,
          attackCd: 1.4 + i * 0.5,
          fenceZapCd: 0,
          hitFlash: 0,
          onPlayerTrain: false,
          onParallelTrain: true,
          mesh,
        });
      }
    }
    this.pushHudSnapshot();
  }

  private endParallelEncounter(msg: string) {
    const wasBandit = this.encounterType === 'bandit_wreck';
    this.encounterType = 'none';
    this.encounterTimeRemaining = 0;
    this.banditCrashing = false;
    this.banditCrashProgress = 0;
    this.banditTrainHp = 0;
    this.banditTrainMaxHp = 0;
    this.banditIsDreadnought = false;
    if (wasBandit) {
      // Breathing cooldown after big raider fights
      this.encounterCooldown = 28;
    }
    if (this.parallelTrainGroup) {
      this.scene.remove(this.parallelTrainGroup.group);
      this.parallelTrainGroup = null;
    }
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].onParallelTrain) {
        this.scene.remove(this.enemies[i].mesh.group);
        this.enemies.splice(i, 1);
      }
    }
    this.notify(msg, 'info');
    this.pushHudSnapshot();
  }

  private updateEnemyForts(dt: number) {
    const curNode = this.getCurrentRouteNode();
    if (
      curNode.biome !== 'station_fort' &&
      this.encounterType === 'none' &&
      this.currentSpeed > 2.5 &&
      this.enemyForts.length < 2
    ) {
      this.enemyFortSpawnTimer -= dt;
      if (this.enemyFortSpawnTimer <= 0) {
        this.enemyFortSpawnTimer = 28 + Math.random() * 18;
        const side = Math.random() < 0.5 ? -13.5 : 14.5;
        const fortMesh = buildEnemyFortificationMesh(this.textures);
        fortMesh.group.position.set(side, 0, 66);
        this.scene.add(fortMesh.group);
        const maxHp = 240 + this.state.day * 25;
        this.enemyForts.push({
          id: `efort_${Date.now()}`,
          x: side,
          z: 66,
          hp: maxHp,
          maxHp,
          destroyed: false,
          turretCd: 1.4,
          mesh: fortMesh,
        });
        this.radioFeed = 'RECON ALERT: Enemy fortified bunker spotted ahead — bombard with 150mm Howitzer!';
        this.notify('HOSTILE FORTIFICATION AHEAD! Slow down to aim 150mm Howitzer [G] or speed past!', 'warn');
      }
    }

    const p = this.state.player;
    for (let i = this.enemyForts.length - 1; i >= 0; i--) {
      const fort = this.enemyForts[i];
      if (this.currentSpeed > 0.01) {
        fort.z -= this.currentSpeed * dt;
        fort.mesh.group.position.z = fort.z;
      }
      if (fort.z < -72) {
        this.scene.remove(fort.mesh.group);
        this.enemyForts.splice(i, 1);
        continue;
      }
      if (fort.destroyed) continue;

      const ang = Math.atan2(p.x - fort.x, p.z - fort.z);
      fort.mesh.turretHead.rotation.y = ang;
      const dist = Math.hypot(p.x - fort.x, p.z - fort.z);
      fort.turretCd = Math.max(0, fort.turretCd - dt);
      if (fort.turretCd <= 0 && dist < 34) {
        fort.turretCd = 2.4;
        const sx = fort.x + Math.sin(ang) * 2.0;
        const sz = fort.z + Math.cos(ang) * 2.0;
        this.spawnProjectile(
          sx,
          2.9,
          sz,
          Math.sin(ang) * 24,
          Math.cos(ang) * 24,
          12,
          true,
        );
        this.spawnParticles(sx, 2.9, sz, 0xf87171, 3, 1.5);
      }
    }
  }

  private destroyEnemyFort(fort: ActiveEnemyFort) {
    if (fort.destroyed) return;
    fort.destroyed = true;
    fort.hp = 0;
    fort.mesh.intactGroup.visible = false;
    fort.mesh.ruinsGroup.visible = true;
    this.spawnParticles(fort.x, 1.6, fort.z, 0xf97316, 18, 6);
    this.spawnParticles(fort.x, 2.2, fort.z, 0x334155, 12, 4);

    // Drop salvage crates along the track shoulder so player can stop and loot
    const dropX = fort.x > 0 ? 5.2 : -5.2;
    const lootConfigs: Array<{ kind: 'crate' | 'wreck'; dz: number; loot: Partial<Record<ItemId, number>> }> = [
      { kind: 'crate', dz: -2.2, loot: { scrap: 14, electronics: 3, artillery_shell: 2 } },
      { kind: 'wreck', dz: 2.2, loot: { ammo: 16, coal: 6, diesel_fuel: 4 } },
    ];
    lootConfigs.forEach((cfg, idx) => {
      const m = buildScavengeNodeMesh(cfg.kind, this.textures);
      m.position.set(dropX, 0, fort.z + cfg.dz);
      this.scene.add(m);
      this.scavengeNodes.push({
        id: `fort_loot_${Date.now()}_${idx}`,
        kind: cfg.kind,
        x: dropX,
        z: fort.z + cfg.dz,
        loot: cfg.loot,
        mesh: m,
        collected: false,
      });
    });

    this.radioFeed = 'Enemy fortification obliterated! Salvage crates scattered beside tracks.';
    this.notify('ENEMY FORTIFICATION DESTROYED! Supply crates scattered on the trackside!', 'good');
    this.pushHudSnapshot();
  }

  private updateHowitzer(dt: number) {
    this.howitzerCooldown = Math.max(0, this.howitzerCooldown - dt);
    this.howitzerRecoil = THREE.MathUtils.damp(this.howitzerRecoil, 0, 9, dt);

    const howIdx = this.getHowitzerCarIndex();
    if (howIdx >= 0 && this.carObjs[howIdx]) {
      const tube = this.carObjs[howIdx].group.getObjectByName('howitzerTube');
      if (tube) {
        tube.position.z = -this.howitzerRecoil * 0.95;
      }
    }

    if (!this.howitzerAiming || howIdx < 0 || !this.carObjs[howIdx]) {
      this.howitzerArcLine.visible = false;
      this.howitzerReticleGroup.visible = false;
      return;
    }

    const gunZ = getCarCenterZ(howIdx) + 0.2;
    const gunY = CAR_DECK_Y + 1.38;

    // Aim target on ground plane using mouse OR virtual touch aim stick (scale range with stick deflection)
    if (this.virtualAimActive) {
      const range = 8 + this.virtualAimMag * 36;
      this.howitzerTargetX = Math.sin(this.virtualAimAngle) * range;
      this.howitzerTargetZ = gunZ + Math.cos(this.virtualAimAngle) * range;
    } else if (this.usingMouseAim) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(_groundPlane, _vec3A)) {
        this.howitzerTargetX = _vec3A.x;
        this.howitzerTargetZ = _vec3A.z;
      }
    }

    // Clamp radial distance from howitzer carriage to [7.5m .. 46m]
    let dx = this.howitzerTargetX;
    let dz = this.howitzerTargetZ - gunZ;
    let dist = Math.hypot(dx, dz) || 1;
    if (dist < 7.5) {
      dx = (dx / dist) * 7.5;
      dz = (dz / dist) * 7.5;
      dist = 7.5;
    } else if (dist > 46) {
      dx = (dx / dist) * 46;
      dz = (dz / dist) * 46;
      dist = 46;
    }
    this.howitzerTargetX = dx;
    this.howitzerTargetZ = gunZ + dz;

    const yaw = Math.atan2(dx, dz);
    this.playerAimAngle = yaw;
    this.howitzerElevDeg = THREE.MathUtils.clamp(22 + dist * 0.65, 22, 54);

    const carGroup = this.carObjs[howIdx].group;
    const turret = carGroup.getObjectByName('howitzerTurret');
    const barrel = carGroup.getObjectByName('howitzerBarrel');
    if (turret) turret.rotation.y = yaw;
    if (barrel) barrel.rotation.x = -THREE.MathUtils.degToRad(this.howitzerElevDeg);

    // Compute muzzle tip & update 25-point parabolic arc preview
    const sx = Math.sin(yaw) * 3.8;
    const sz = gunZ + Math.cos(yaw) * 3.8;
    const sy = gunY + Math.sin(THREE.MathUtils.degToRad(this.howitzerElevDeg)) * 3.4;
    const apex = Math.max(4.8, dist * 0.28);

    const arcArr = this.howitzerArcPos.array as Float32Array;
    for (let i = 0; i <= 24; i++) {
      const f = i / 24;
      arcArr[i * 3] = THREE.MathUtils.lerp(sx, this.howitzerTargetX, f);
      arcArr[i * 3 + 1] = THREE.MathUtils.lerp(sy, 0.14, f) + 4 * apex * f * (1 - f);
      arcArr[i * 3 + 2] = THREE.MathUtils.lerp(sz, this.howitzerTargetZ, f);
    }
    this.howitzerArcPos.needsUpdate = true;
    this.howitzerArcLine.visible = true;
    const activeShellId: ItemId =
      this.howitzerShellMode === 'flare' ? 'flare_shell' : 'artillery_shell';
    const ready = this.howitzerCooldown <= 0 && (this.state.inventory[activeShellId] || 0) > 0;
    const reticleHex =
      !ready ? 0x71717a : this.howitzerShellMode === 'flare' ? 0xfef08a : 0xf97316;
    this.howitzerArcMat.color.setHex(reticleHex);
    this.howitzerReticleMat.color.setHex(reticleHex);
    this.howitzerReticleGroup.visible = true;
    this.howitzerReticleGroup.position.set(this.howitzerTargetX, 0.14, this.howitzerTargetZ);
    this.howitzerReticleGroup.rotation.y += dt * 1.4;
  }

  private tryFireHowitzer(overrideX?: number, overrideZ?: number, forceHe = false) {
    if (overrideX === undefined && !this.howitzerAiming) return;
    if (this.howitzerCooldown > 0) return;
    const mode: 'he' | 'flare' = forceHe ? 'he' : this.howitzerShellMode;
    const itemId: ItemId = mode === 'flare' ? 'flare_shell' : 'artillery_shell';
    const shells = this.state.inventory[itemId] || 0;
    const infinite = this.sandboxMode && this.sandboxInfiniteResources;
    if (!infinite && shells <= 0) {
      if (overrideX === undefined) {
        soundEngine.playAlert(false);
        this.notify(
          mode === 'flare'
            ? 'Out of 150mm Flare Shells! Craft at Workbench or switch to HE.'
            : 'Out of 150mm HE Shells! Craft at Workbench or trade at Station Forts.',
          'warn',
        );
      }
      return;
    }
    const howIdx = this.getHowitzerCarIndex();
    if (howIdx < 0) return;

    const tx = overrideX ?? this.howitzerTargetX;
    const tz = overrideZ ?? this.howitzerTargetZ;
    if (!infinite) {
      this.state.inventory[itemId] = shells - 1;
    }
    const staffing = this.getCrewStaffing();
    this.howitzerCooldown = Math.max(1.8, 3.8 / staffing.reloadSpeedMult);
    this.howitzerRecoil = 1.0;
    this.camShake = Math.max(this.camShake, 0.48);
    this.soundNoiseLevel = Math.min(100, this.soundNoiseLevel + 58);
    soundEngine.playHowitzerBlast();

    const gunZ = getCarCenterZ(howIdx) + 0.2;
    const yaw = Math.atan2(tx, tz - gunZ);
    const dist = Math.hypot(tx, tz - gunZ);
    const elevRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(22 + dist * 0.65, 22, 54));
    const sx = Math.sin(yaw) * 4.0;
    const sz = gunZ + Math.cos(yaw) * 4.0;
    const sy = CAR_DECK_Y + 1.38 + Math.sin(elevRad) * 3.5;

    // Physical lateral recoil jolt & bogie roll rocking when firing sideways!
    this.trainRecoilX = -Math.sin(yaw) * 0.42;
    this.applyCarRecoil(howIdx, Math.sin(yaw) * 0.26, -Math.cos(yaw) * 0.08);

    const turret = this.carObjs[howIdx]?.group.getObjectByName('howitzerTurret');
    const barrel = this.carObjs[howIdx]?.group.getObjectByName('howitzerBarrel');
    if (turret) turret.rotation.y = yaw;
    if (barrel) barrel.rotation.x = -elevRad;

    this.triggerMuzzleFlash(sx, sy, sz, 48, mode === 'flare' ? 0xfef9c3 : 0xffb347);
    this.spawnParticles(sx, sy, sz, mode === 'flare' ? 0xfef08a : 0xfbbf24, 14, 4.5);
    this.spawnParticles(sx, sy + 0.3, sz, 0xcbd5e1, 10, 3.2);

    const mesh = new THREE.Mesh(
      this.shellGeo,
      mode === 'flare' ? this.flareShellMat : this.shellMat,
    );
    mesh.position.set(sx, sy, sz);
    this.scene.add(mesh);

    this.artilleryShells.push({
      sx,
      sy,
      sz,
      tx,
      tz,
      t: 0,
      duration: 0.52 + dist * 0.018,
      apex: Math.max(4.8, dist * 0.28),
      radius: 6.2,
      damage: mode === 'flare' ? 0 : 250,
      isFlare: mode === 'flare',
      mesh,
    });
    this.pushHudSnapshot();
  }

  private updateArtilleryShells(dt: number) {
    for (let i = this.artilleryShells.length - 1; i >= 0; i--) {
      const sh = this.artilleryShells[i];
      sh.t += dt;
      if (this.currentSpeed > 0.01) {
        sh.tz -= this.currentSpeed * dt;
      }
      const f = Math.min(1, sh.t / sh.duration);
      const x = THREE.MathUtils.lerp(sh.sx, sh.tx, f);
      const y = THREE.MathUtils.lerp(sh.sy, 0.2, f) + 4 * sh.apex * f * (1 - f);
      const z = THREE.MathUtils.lerp(sh.sz, sh.tz, f);
      sh.mesh.position.set(x, y, z);

      if (Math.random() < 0.78) {
        this.spawnParticles(x, y, z, sh.isFlare ? 0xfef08a : 0xcbd5e1, sh.isFlare ? 1 : 2, sh.isFlare ? 0.8 : 1.3);
      }

      if (sh.t >= sh.duration) {
        this.scene.remove(sh.mesh);
        this.artilleryShells.splice(i, 1);
        if (sh.isFlare) {
          this.spawnFlare(sh.tx, sh.tz, 0xfef08a, 18);
          this.notify('HELIUM FLARE DEPLOYED! Battlefield illuminated for 18s.', 'good');
        } else {
          this.detonateArtilleryShell(sh.tx, sh.tz, sh.radius, sh.damage);
        }
      }
    }
  }

  private detonateArtilleryShell(tx: number, tz: number, radius: number, damage: number) {
    soundEngine.playExplosion();
    this.camShake = Math.max(this.camShake, 0.62);
    this.triggerMuzzleFlash(tx, 2.2, tz, 55, 0xff9e44);
    this.spawnCrater(tx, tz);
    this.spawnParticles(tx, 1.0, tz, 0xf97316, 22, 8.0);
    this.spawnParticles(tx, 1.6, tz, 0xfef08a, 14, 6.0);
    this.spawnParticles(tx, 2.2, tz, 0x334155, 16, 5.5);

    // 1. Blast enemies in radius
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dist = Math.hypot(e.x - tx, e.z - tz);
      if (dist <= radius) {
        const falloff = 1 - (dist / radius) * 0.55;
        e.revealTimer = 4.0;
        const kx = (e.x - tx) / (dist || 1);
        const kz = (e.z - tz) / (dist || 1);
        this.damageEnemy(e, Math.round(damage * falloff), kx * 3.2, kz * 3.2, true);
      }
    }

    // 2. Blast enemy fortifications
    for (const fort of this.enemyForts) {
      if (fort.destroyed) continue;
      const dist = Math.hypot(fort.x - tx, fort.z - tz);
      if (dist <= radius + 3.2) {
        fort.hp -= damage;
        this.spawnFloatingText(fort.x, 3.2, fort.z, `-${damage}`, '#fb923c', true);
        if (fort.hp <= 0) {
          this.destroyEnemyFort(fort);
        } else {
          this.notify(`Direct hit on enemy bunker! (${Math.max(0, Math.round(fort.hp))} HP left)`, 'info');
        }
      }
    }

    // 2b. Blast off-track Military Base defenses!
    for (const base of this.militaryBases) {
      if (base.destroyed) continue;
      const dist = Math.hypot(base.x - tx, base.z - tz);
      if (dist <= radius + 11.5) {
        base.hp -= damage;
        this.spawnFloatingText(base.x, 4.4, base.z, `-${damage}`, '#fb923c', true);
        if (base.hp <= 0) {
          base.destroyed = true;
          base.turretHead.visible = false;
          this.spawnParticles(base.x, 3.2, base.z, 0xf97316, 22, 6);
          soundEngine.playExplosion();
          this.addItem('scrap', 22);
          this.addItem('electronics', 4);
          this.notify('Military Base turret knocked out! Compound ready to loot (+22 Scrap, +4 Elec)!', 'good');
        } else {
          this.notify(`Military Base hit! (${Math.max(0, Math.round(base.hp))} HP left)`, 'info');
        }
      }
    }

    // 3. Bombard parallel Raider Train!
    if (
      this.encounterType === 'bandit' &&
      !this.banditCrashing &&
      Math.abs(tx - PARALLEL_TRACK_X) < radius + 1.8 &&
      tz <= this.parallelTrainZ + 11 &&
      tz >= this.parallelTrainZ - 32
    ) {
      this.banditTrainHp = Math.max(0, this.banditTrainHp - 220);
      this.spawnFloatingText(PARALLEL_TRACK_X, 3.4, tz, '-220', '#fb923c', true);
      this.spawnParticles(PARALLEL_TRACK_X, 2.4, tz, 0xfbbf24, 14, 5);
      if (this.banditTrainHp <= 0) {
        this.startBanditTrainCrash();
      } else {
        this.notify(`150mm shell hammered the Raider Train! (${Math.round(this.banditTrainHp)} Hull HP)`, 'good');
      }
    }

    // 4. Obliterate track blockades ahead!
    if (this.activeObstacle && Math.hypot(tx, tz - this.activeObstacle.z) <= radius + 1.5) {
      const obs = this.activeObstacle;
      const info = OBSTACLE_INFO[obs.kind];
      this.scene.remove(obs.mesh);
      this.activeObstacle = null;
      this.addItem('scrap', info.scrapReward);
      this.addItem('wood', info.woodReward);
      this.radioFeed = `150mm HE shell blasted ${info.name} off the tracks!`;
      this.notify(`BLASTED ${info.name}! (+${info.scrapReward} Scrap, +${info.woodReward} Wood)`, 'good');
    }

    this.pushHudSnapshot();
  }

  private updateCrewAI(dt: number) {
    const planter = this.state.buildings.find(
      (b) => b.type === 'planter' && b.cropPlanted && (b.cropProgress || 0) < 100,
    );
    const stove = this.state.buildings.find((b) => b.type === 'stove');
    const enclosedIdx = this.state.carTypes.indexOf('enclosed');
    const howIdx = this.getHowitzerCarIndex();
    const isBlizzard = this.state.weather === 'blizzard';

    for (let idx = 0; idx < this.crewRuntimes.length; idx++) {
      const c = this.crewRuntimes[idx];
      c.attackCd = Math.max(0, c.attackCd - dt);
      c.decisionTimer -= dt;
      c.data.barkTimer = Math.max(0, c.data.barkTimer - dt);

      if (c.data.barkTimer <= 0 && Math.random() < 0.028 * dt) {
        const pool =
          this.enemies.length > 0
            ? CREW_BARKS.combat
            : this.banditIsDreadnought && this.encounterType === 'bandit'
              ? CREW_BARKS.dreadnought
              : isBlizzard
                ? CREW_BARKS.shelter
                : c.data.role === 'gunner' && howIdx >= 0
                  ? CREW_BARKS.gunner
                  : this.stoppedDuration > 6
                    ? CREW_BARKS.stoppedWarn
                    : CREW_BARKS.idle;
        c.data.bark = pool[Math.floor(Math.random() * pool.length)];
        c.data.barkTimer = 5.5;
      }

      // Find nearest enemy with true Line-of-Sight
      let nearestEnemy: ActiveEnemy | null = null;
      let nearestDist = 17;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - c.data.x, e.z - c.data.z);
        if (d < nearestDist && this.hasLineOfSight(c.data.x, c.data.z, e.x, e.z)) {
          nearestDist = d;
          nearestEnemy = e;
        }
      }

      // Nearest active enemy fortification for Gunners
      const targetFort =
        howIdx >= 0
          ? this.enemyForts.find(
              (f) =>
                !f.destroyed &&
                Math.hypot(f.x, f.z - getCarCenterZ(howIdx)) <= 45 &&
                Math.hypot(f.x, f.z - getCarCenterZ(howIdx)) >= 8,
            ) || null
          : null;

      let isMoving = false;
      const backLimit = getCarCenterZ(this.state.carCount - 1) - CAR_LENGTH / 2 + 0.6;

      if (
        c.data.role === 'gunner' &&
        howIdx >= 0 &&
        (targetFort || (this.encounterType === 'bandit' && !this.banditCrashing))
      ) {
        const gunZ = getCarCenterZ(howIdx);
        const dx = 0 - c.data.x;
        const dz = gunZ - c.data.z;
        const dist = Math.hypot(dx, dz);
        c.data.activity = 'Manning 150mm';
        if (dist > 1.35) {
          c.data.x += (dx / dist) * 2.8 * dt;
          c.data.z += (dz / dist) * 2.8 * dt;
          c.mesh.group.rotation.y = Math.atan2(dx, dz);
          isMoving = true;
        } else if (
          this.currentSpeed <= 4.8 &&
          this.state.throttle <= 1 &&
          this.howitzerCooldown <= 0 &&
          (this.state.inventory.artillery_shell || 0) > 0
        ) {
          const tx = targetFort ? targetFort.x : PARALLEL_TRACK_X;
          const tz = targetFort ? targetFort.z : this.parallelTrainZ - 4;
          c.data.bark = CREW_BARKS.gunner[Math.floor(Math.random() * CREW_BARKS.gunner.length)];
          c.data.barkTimer = 3.2;
          this.tryFireHowitzer(tx, tz, true);
        }
      } else if (nearestEnemy) {
        c.data.activity = 'Firing at Hostiles';
        const angle = Math.atan2(nearestEnemy.x - c.data.x, nearestEnemy.z - c.data.z);
        c.mesh.group.rotation.y = angle;
        if (c.attackCd <= 0) {
          c.attackCd = c.data.role === 'guard' ? 0.78 : 1.3;
          soundEngine.playGunshot(false);
          const sx = c.data.x + Math.sin(angle) * 0.5;
          const sz = c.data.z + Math.cos(angle) * 0.5;
          this.triggerMuzzleFlash(sx, CAR_DECK_Y + 1.05, sz, 12, 0xffd27d);
          this.spawnProjectile(
            sx,
            CAR_DECK_Y + 1.05,
            sz,
            Math.sin(angle) * 30,
            Math.cos(angle) * 30,
            c.data.role === 'guard' ? 24 : 15,
            false,
          );
        }
      } else if (
        c.data.role === 'mechanic' &&
        (this.state.buildings.some((b) => b.hp < b.maxHp) ||
          (this.state.carIntegrity || []).some((hp) => hp < 100)) &&
        (this.state.inventory.scrap || 0) > 0
      ) {
        const damaged = this.state.buildings.find((b) => b.hp < b.maxHp);
        if (damaged) {
          const [tx, , tz] = this.slotToWorld(damaged.carIndex, damaged.slotX, damaged.slotZ);
          const dx = tx - c.data.x;
          const dz = tz - c.data.z;
          const dist = Math.hypot(dx, dz);
          c.data.activity = 'Repairing Cars';
          if (dist > 1.2) {
            c.data.x += (dx / dist) * 2.6 * dt;
            c.data.z += (dz / dist) * 2.6 * dt;
            c.mesh.group.rotation.y = Math.atan2(dx, dz);
            isMoving = true;
          } else {
            damaged.hp = Math.min(damaged.maxHp, damaged.hp + 16 * dt);
            c.mesh.rightArm.rotation.x = -Math.PI / 2.2 + Math.sin(performance.now() * 0.018) * 0.45;
            c.repairAccum += dt;
            if (c.repairAccum >= 4) {
              c.repairAccum = 0;
              this.state.inventory.scrap = Math.max(0, (this.state.inventory.scrap || 1) - 1);
              this.spawnParticles(tx, CAR_DECK_Y + 0.6, tz, 0xfbbf24, 3, 1.4);
            }
          }
        } else if (this.state.carIntegrity) {
          const badCar = this.state.carIntegrity.findIndex((hp) => hp < 100);
          if (badCar >= 0) {
            const cz = getCarCenterZ(badCar);
            const dx = 0 - c.data.x;
            const dz = cz - c.data.z;
            const dist = Math.hypot(dx, dz);
            c.data.activity = 'Patching Hull';
            if (dist > 1.4) {
              c.data.x += (dx / dist) * 2.5 * dt;
              c.data.z += (dz / dist) * 2.5 * dt;
              c.mesh.group.rotation.y = Math.atan2(dx, dz);
              isMoving = true;
            } else {
              this.state.carIntegrity[badCar] = Math.min(100, this.state.carIntegrity[badCar] + 5 * dt);
            }
          }
        }
      } else if (planter && idx === this.crewRuntimes.length - 1 && !isBlizzard) {
        const [px, , pz] = this.slotToWorld(planter.carIndex, planter.slotX, planter.slotZ);
        const standX = px > 0 ? px - 0.85 : px + 0.85;
        const dx = standX - c.data.x;
        const dz = pz - c.data.z;
        const dist = Math.hypot(dx, dz);
        c.data.activity = 'Tending Crops';
        if (dist > 0.6) {
          c.data.x += (dx / dist) * 2.2 * dt;
          c.data.z += (dz / dist) * 2.2 * dt;
          c.mesh.group.rotation.y = Math.atan2(dx, dz);
          isMoving = true;
        } else {
          c.mesh.group.rotation.y = Math.atan2(px - c.data.x, pz - c.data.z);
          c.mesh.rightArm.rotation.x = -Math.PI / 2.6 + Math.sin(performance.now() * 0.008) * 0.25;
        }
      } else {
        if (c.decisionTimer <= 0) {
          c.decisionTimer = 4.5 + Math.random() * 4.5;
          if (c.data.role === 'stoker' && Math.random() < 0.72) {
            c.targetX = (Math.random() - 0.5) * 1.4;
            c.targetZ = -6.2 - Math.random() * 2.2;
            c.data.activity = 'Tending Engine';
          } else if (isBlizzard && enclosedIdx >= 0) {
            c.targetX = (Math.random() - 0.5) * 1.3;
            c.targetZ = getCarCenterZ(enclosedIdx) + (Math.random() - 0.5) * 3.8;
            c.data.activity = 'Sheltering';
          } else if (stove && (Math.random() < 0.28 || isBlizzard)) {
            const [sx, , sz] = this.slotToWorld(stove.carIndex, stove.slotX, stove.slotZ);
            c.targetX = sx > 0 ? sx - 0.8 : sx + 0.8;
            c.targetZ = sz;
            c.data.activity = 'Warming Up';
          } else if (c.data.role === 'gunner' && howIdx >= 0) {
            c.targetX = (Math.random() - 0.5) * 1.2;
            c.targetZ = getCarCenterZ(howIdx) + (Math.random() - 0.5) * 2.2;
            c.data.activity = 'Standing by 150mm';
          } else {
            const randCar = Math.floor(Math.random() * this.state.carCount);
            c.targetX = (Math.random() - 0.5) * 1.8;
            c.targetZ = getCarCenterZ(randCar) + (Math.random() - 0.5) * 5.2;
            c.data.activity = 'Patrolling';
          }
        }

        const dx = c.targetX - c.data.x;
        const dz = c.targetZ - c.data.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.45) {
          c.data.x += (dx / dist) * 2.1 * dt;
          c.data.z += (dz / dist) * 2.1 * dt;
          c.mesh.group.rotation.y = Math.atan2(dx, dz);
          isMoving = true;
        }
      }

      // Light obstacle avoidance around placed structures so crew walk aisles
      for (const b of this.state.buildings) {
        if (b.type === 'barricade_wood' || b.type === 'barricade_steel' || b.type === 'electric_fence') continue;
        const [bx, , bz] = this.slotToWorld(b.carIndex, b.slotX, b.slotZ);
        const ox = c.data.x - bx;
        const oz = c.data.z - bz;
        const od = Math.hypot(ox, oz);
        if (od > 0.01 && od < 0.86) {
          c.data.x += (ox / od) * (0.86 - od) * 0.45;
          c.data.z += (oz / od) * (0.86 - od) * 0.45;
        }
      }

      c.data.x = THREE.MathUtils.clamp(c.data.x, -CAR_WIDTH / 2 + 0.5, CAR_WIDTH / 2 - 0.5);
      c.data.z = THREE.MathUtils.clamp(c.data.z, backLimit, -5.4);

      if (isMoving) {
        c.walkPhase += dt * 8.5;
        const swing = Math.sin(c.walkPhase) * 0.55;
        c.mesh.leftLeg.rotation.x = swing;
        c.mesh.rightLeg.rotation.x = -swing;
      } else {
        c.mesh.leftLeg.rotation.x = THREE.MathUtils.damp(c.mesh.leftLeg.rotation.x, 0, 10, dt);
        c.mesh.rightLeg.rotation.x = THREE.MathUtils.damp(c.mesh.rightLeg.rotation.x, 0, 10, dt);
      }

      c.mesh.group.position.set(c.data.x, CAR_DECK_Y, c.data.z);
    }
  }

  private updateTurrets(dt: number) {
    for (const b of this.state.buildings) {
      if (b.type !== 'turret') continue;
      b.cooldown = Math.max(0, b.cooldown - dt);
      if (b.cooldown > 0 || (this.state.inventory.ammo || 0) <= 0) continue;

      const [bx, by, bz] = this.slotToWorld(b.carIndex, b.slotX, b.slotZ);
      let target: ActiveEnemy | null = null;
      let bestDist = 17;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - bx, e.z - bz);
        if (d < bestDist && this.hasLineOfSight(bx, bz, e.x, e.z)) {
          bestDist = d;
          target = e;
        }
      }
      if (target) {
        const angle = Math.atan2(target.x - bx, target.z - bz);
        const mesh = this.buildingMeshes.get(b.id);
        const head = mesh?.getObjectByName('turretHead');
        if (head) head.rotation.y = angle;
        b.cooldown = 0.68;
        this.state.inventory.ammo = Math.max(0, (this.state.inventory.ammo || 1) - 1);
        soundEngine.playGunshot(false);
        const sx = bx + Math.sin(angle) * 0.7;
        const sz = bz + Math.cos(angle) * 0.7;
        this.triggerMuzzleFlash(sx, by + 0.95, sz, 14, 0xffd27d);
        this.spawnProjectile(
          sx,
          by + 0.95,
          sz,
          Math.sin(angle) * 34,
          Math.cos(angle) * 34,
          28,
          false,
        );
      }
    }
  }

  private updateEnemies(dt: number) {
    const p = this.state.player;
    const { powerUsed, powerCapacity } = this.getPowerMetrics();
    const fencePowered = powerUsed <= powerCapacity;
    const electricFences = this.state.buildings.filter((b) => b.type === 'electric_fence');

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.attackCd = Math.max(0, e.attackCd - dt);
      e.fenceZapCd = Math.max(0, e.fenceZapCd - dt);
      if ((e.revealTimer || 0) > 0) {
        e.revealTimer = Math.max(0, (e.revealTimer || 0) - dt);
      }
      if (e.hitFlash > 0) {
        e.hitFlash -= dt;
        for (const m of e.mesh.hitMaterials) {
          m.emissive.setHex(e.hitFlash > 0 ? 0xffffff : 0x000000);
        }
      }

      if (e.kind === 'bandit' && e.onParallelTrain) {
        // Shoot across the gap or leap onto player's train!
        const angle = Math.atan2(p.x - e.x, p.z - e.z);
        e.mesh.group.rotation.y = angle;
        if (e.attackCd <= 0) {
          e.attackCd = e.variant === 'sniper' ? 2.4 : 1.9 + Math.random() * 0.7;
          e.revealTimer = 1.0;
          soundEngine.playGunshot(e.variant === 'sniper');
          this.spawnProjectile(
            e.x - 0.6,
            CAR_DECK_Y + 1.0,
            e.z,
            Math.sin(angle) * (e.variant === 'sniper' ? 28 : 20),
            Math.cos(angle) * (e.variant === 'sniper' ? 28 : 20),
            e.damage,
            true,
          );
        }
        // Snipers prefer holding distance; regular bandits leap onto train
        if (e.variant !== 'sniper' && this.parallelTrainZ > -14 && Math.random() < 0.14 * dt) {
          e.onParallelTrain = false;
          e.vy = 5.5;
        }
        continue;
      }

      // If bandit is leaping across the narrower track gap toward player train
      if (e.kind === 'bandit' && !e.onPlayerTrain && !e.onParallelTrain && e.variant !== 'sniper') {
        e.x -= 6.5 * dt;
        e.vy -= 14 * dt;
        e.y = Math.max(CAR_DECK_Y, e.y + e.vy * dt);
        if (e.x <= CAR_WIDTH / 2 - 0.3) {
          e.onPlayerTrain = true;
          e.y = CAR_DECK_Y;
          e.vy = 0;
        }
        e.mesh.group.position.set(e.x, e.y, e.z);
        continue;
      }

      // Ground sniper bandit behavior (holds position at 12..16m and fires)
      if (e.variant === 'sniper' && !e.onParallelTrain && !e.onPlayerTrain) {
        const dx = p.x - e.x;
        const dz = p.z - e.z;
        const dist = Math.hypot(dx, dz) || 1;
        const angle = Math.atan2(dx, dz);
        e.mesh.group.rotation.y = angle;
        if (dist > 14.5) {
          e.x += (dx / dist) * e.speed * dt;
          e.z += (dz / dist) * e.speed * dt;
        } else if (e.attackCd <= 0) {
          e.attackCd = 2.6;
          e.revealTimer = 1.0;
          soundEngine.playGunshot(true);
          this.spawnProjectile(
            e.x + Math.sin(angle) * 0.6,
            1.1,
            e.z + Math.cos(angle) * 0.6,
            Math.sin(angle) * 29,
            Math.cos(angle) * 29,
            e.damage,
            true,
          );
        }
        if (this.applyLocoCollisionToEnemy(e)) continue;
        e.mesh.group.position.set(e.x, e.y, e.z);
        continue;
      }

      // Electric fence perimeter shock!
      if (fencePowered && electricFences.length > 0 && e.fenceZapCd <= 0) {
        for (const ef of electricFences) {
          const [fx, , fz] = this.slotToWorld(ef.carIndex, ef.slotX, ef.slotZ);
          if (Math.hypot(fx - e.x, fz - e.z) < 2.2) {
            e.fenceZapCd = 1.3;
            this.spawnParticles(e.x, e.y + 0.85, e.z, 0x22d3ee, 6, 3);
            this.damageEnemy(e, 24, (e.x - fx) * 0.9, (e.z - fz) * 0.5);
            break;
          }
        }
        if (e.hp <= 0) continue;
      }

      // Target nearest barricade (if off-train) or player/crew
      let targetX = p.x;
      let targetZ = p.z;
      let targetBuilding: PlacedBuilding | null = null;

      if (!e.onPlayerTrain) {
        // Seek nearest barricade/building on the side facing the enemy
        let bestBldDist = 999;
        for (const b of this.state.buildings) {
          const [bx, , bz] = this.slotToWorld(b.carIndex, b.slotX, b.slotZ);
          const d = Math.hypot(bx - e.x, bz - e.z);
          if (d < bestBldDist && d < 6.5) {
            bestBldDist = d;
            targetBuilding = b;
            targetX = bx;
            targetZ = bz;
          }
        }
      }

      const dx = targetX - e.x;
      const dz = targetZ - e.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      e.mesh.group.rotation.y = Math.atan2(dx, dz);

      const noiseRush = this.soundNoiseLevel > 50 ? 1.25 : 1.0;
      const moveSpeed = e.speed * noiseRush;
      if (dist > 1.35) {
        // Sprinters weave laterally to flank around barricades
        const flank =
          e.variant === 'sprinter' && !e.onPlayerTrain
            ? Math.sin(performance.now() * 0.005 + i * 2) * 0.32
            : 0;
        const dirX = dx / dist;
        const dirZ = dz / dist;
        e.x += (dirX - dirZ * flank) * moveSpeed * dt;
        e.z += (dirZ + dirX * flank) * moveSpeed * dt;
        const onTrain = this.isPointOnTrain(e.x, e.z);
        e.onPlayerTrain = onTrain;
        e.y = THREE.MathUtils.damp(e.y, onTrain ? CAR_DECK_Y : 0, 10, dt);
        const walk = Math.sin(performance.now() * 0.01 + i) * 0.55;
        e.mesh.leftLeg.rotation.x = walk;
        e.mesh.rightLeg.rotation.x = -walk;
      } else if (e.attackCd <= 0) {
        e.attackCd = 1.05;
        if (targetBuilding && !e.onPlayerTrain) {
          targetBuilding.hp -= e.variant === 'brute' ? e.damage * 1.45 : e.damage;
          this.spawnParticles(targetX, CAR_DECK_Y + 0.5, targetZ, 0x92400e, 4, 2);
          if (this.state.carIntegrity && this.state.carIntegrity[targetBuilding.carIndex] !== undefined) {
            this.state.carIntegrity[targetBuilding.carIndex] = Math.max(
              10,
              this.state.carIntegrity[targetBuilding.carIndex] - (e.variant === 'brute' ? 3.5 : 1.5),
            );
          }
          if (targetBuilding.hp <= 0) {
            this.destroyBuilding(targetBuilding.id);
          }
        } else if (dist <= 1.65) {
          this.damagePlayer(e.damage, e.variant === 'sprinter' || e.variant === 'brute');
        }
      }

      if (!e.onPlayerTrain && !e.onParallelTrain) {
        if (this.applyLocoCollisionToEnemy(e)) continue;
      }

      e.mesh.group.position.set(e.x, e.y, e.z);
    }
  }

  private destroyBuilding(id: string) {
    const idx = this.state.buildings.findIndex((b) => b.id === id);
    if (idx < 0) return;
    const removed = this.state.buildings[idx];
    this.state.buildings.splice(idx, 1);
    const mesh = this.buildingMeshes.get(id);
    if (mesh) {
      this.trainRoot.remove(mesh);
      this.buildingMeshes.delete(id);
    }
    this.syncBuildingLightingPool();
    this.notify(`${BUILDING_DEFS[removed.type].name} destroyed by hostiles!`, 'danger');
  }

  private spawnProjectile(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    damage: number,
    fromEnemy: boolean,
  ) {
    const mesh = new THREE.Mesh(
      this.projGeo,
      fromEnemy ? this.projEnemyMat : this.projPlayerMat,
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = Math.atan2(vx, vz);
    this.scene.add(mesh);
    this.projectiles.push({
      x,
      y,
      z,
      vx,
      vz,
      damage,
      fromEnemy,
      life: 1.4,
      mesh,
    });
  }

  private updateProjectiles(dt: number) {
    const p = this.state.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.z += pr.vz * dt;
      pr.mesh.position.set(pr.x, pr.y, pr.z);

      let hit = false;
      const locoBounds = this.getLocoHitboxBounds();
      if (
        pr.y <= locoBounds.maxY &&
        pr.x >= locoBounds.minX &&
        pr.x <= locoBounds.maxX &&
        pr.z >= locoBounds.minZ &&
        pr.z <= locoBounds.maxZ
      ) {
        hit = true;
        this.spawnParticles(pr.x, pr.y, pr.z, 0xfbbf24, 3, 2.4);
      } else if (pr.fromEnemy) {
        // Check solid barricade / steel wall / electric fence cover
        for (const b of this.state.buildings) {
          if (
            b.type !== 'barricade_wood' &&
            b.type !== 'barricade_steel' &&
            b.type !== 'electric_fence'
          ) {
            continue;
          }
          const [bx, , bz] = this.slotToWorld(b.carIndex, b.slotX, b.slotZ);
          if (Math.abs(pr.x - bx) < 0.72 && Math.abs(pr.z - bz) < 0.78) {
            b.hp -= pr.damage * 0.65;
            this.spawnParticles(pr.x, pr.y, pr.z, 0xfbbf24, 3, 2.2);
            if (b.hp <= 0) this.destroyBuilding(b.id);
            hit = true;
            break;
          }
        }
        // Enclosed boxcar walls absorb enemy shots from outside
        if (!hit && !this.isPlayerSheltered()) {
          for (let ci = 0; ci < this.state.carCount; ci++) {
            if (this.state.carTypes[ci] !== 'enclosed') continue;
            const cz = getCarCenterZ(ci);
            if (Math.abs(pr.x) < CAR_WIDTH / 2 + 0.12 && Math.abs(pr.z - cz) < CAR_LENGTH / 2 - 0.1) {
              if (this.state.carIntegrity && this.state.carIntegrity[ci] !== undefined) {
                this.state.carIntegrity[ci] = Math.max(10, this.state.carIntegrity[ci] - 0.6);
              }
              this.spawnParticles(pr.x, pr.y, pr.z, 0x94a3b8, 2, 1.8);
              hit = true;
              break;
            }
          }
        }
        if (!hit && Math.hypot(pr.x - p.x, pr.z - p.z) < 0.75) {
          const av = this.getActiveVehicle();
          if (av) {
            this.damageVehicle(av, pr.damage);
          } else {
            const mitigated = this.isPlayerSheltered() ? Math.max(2, Math.round(pr.damage * 0.35)) : pr.damage;
            this.damagePlayer(mitigated, true);
          }
          hit = true;
        }
      } else {
        for (const e of this.enemies) {
          if (Math.hypot(pr.x - e.x, pr.z - e.z) < 0.75) {
            this.damageEnemy(e, pr.damage, pr.vx * 0.02, pr.vz * 0.02);
            hit = true;
            break;
          }
        }
        // Player bullets & turrets can also chip enemy armored train cars or bunker armor
        if (
          !hit &&
          this.encounterType === 'bandit' &&
          !this.banditCrashing &&
          Math.abs(pr.x - PARALLEL_TRACK_X) < 2.2 &&
          pr.z <= this.parallelTrainZ + 9.5 &&
          pr.z >= this.parallelTrainZ - 31
        ) {
          this.banditTrainHp = Math.max(0, this.banditTrainHp - pr.damage * 0.45);
          this.spawnParticles(pr.x, pr.y, pr.z, 0xfef9c3, 4, 3.2);
          this.spawnParticles(pr.x, pr.y, pr.z, 0xfbbf24, 3, 2.4);
          if (Math.random() < 0.35) {
            soundEngine.playArmorRicochet();
          }
          hit = true;
          if (this.banditTrainHp <= 0) {
            this.startBanditTrainCrash();
          }
        }
        if (!hit) {
          for (const fort of this.enemyForts) {
            if (!fort.destroyed && Math.abs(pr.x - fort.x) < 3.4 && Math.abs(pr.z - fort.z) < 3.4) {
              fort.hp -= pr.damage * 0.35;
              this.spawnParticles(pr.x, pr.y, pr.z, 0xfbbf24, 3, 2.0);
              hit = true;
              if (fort.hp <= 0) {
                this.destroyEnemyFort(fort);
              }
              break;
            }
          }
        }
      }

      if (hit || pr.life <= 0) {
        this.scene.remove(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private damagePlayer(amount: number, highBleedRisk = false) {
    if (this.sandboxMode && this.sandboxGodMode) return;
    this.state.player.hp = Math.max(0, this.state.player.hp - amount);
    this.playerHitFlash = 0.18;
    this.camShake = Math.max(this.camShake, 0.25);
    this.spawnFloatingText(
      this.state.player.x,
      this.playerMesh.group.position.y + 2.0,
      this.state.player.z,
      `-${Math.round(amount)}`,
      '#f87171',
      false,
    );
    const bleedChance = highBleedRisk ? 0.36 : 0.18;
    if (!this.state.player.bleeding && Math.random() < bleedChance) {
      this.state.player.bleeding = true;
      this.notify('BLEEDING WOUND! Use a Bandage or Medkit immediately!', 'danger');
    }
    if (this.state.player.hp <= 0) {
      this.triggerGameOver('Fell in combat defending the train.');
    }
  }

  private damageEnemy(
    enemy: ActiveEnemy,
    amount: number,
    kx: number,
    kz: number,
    isHeavy = false,
  ) {
    enemy.hp -= amount;
    enemy.hitFlash = 0.12;
    enemy.x += kx * 0.45;
    enemy.z += kz * 0.45;
    if (!enemy.onPlayerTrain && !enemy.onParallelTrain) {
      const res = this.resolveLocoHitbox(enemy.x, enemy.z, 0.46);
      enemy.x = res.x;
      enemy.z = res.z;
    }
    this.spawnFloatingText(
      enemy.x,
      enemy.y + 2.0,
      enemy.z,
      `-${Math.round(amount)}`,
      isHeavy ? '#fb923c' : '#fef08a',
      isHeavy,
    );
    this.spawnParticles(enemy.x, enemy.y + 0.9, enemy.z, 0xb91c1c, 5, 2.5);

    if (enemy.hp <= 0) {
      this.scene.remove(enemy.mesh.group);
      const idx = this.enemies.indexOf(enemy);
      if (idx >= 0) this.enemies.splice(idx, 1);

      if (enemy.kind === 'zombie') {
        this.state.stats.zombiesKilled += 1;
        if (Math.random() < 0.45) this.addItem('raw_meat', 1);
        if (Math.random() < 0.35) this.addItem('scrap', 1);
      } else {
        this.state.stats.banditsKilled += 1;
        this.addItem('ammo', 4);
        this.addItem('scrap', 3);
      }
    }
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    spread: number,
  ) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 90) break;
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.85,
      });
      const mesh = new THREE.Mesh(this.partGeo, mat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.particles.push({
        x,
        y,
        z,
        vx: (Math.random() - 0.5) * spread,
        vy: 1.5 + Math.random() * 2.5,
        vz: (Math.random() - 0.5) * spread,
        life: 0.65,
        maxLife: 0.65,
        scale: 0.6 + Math.random() * 0.8,
        mesh,
      });
    }
  }

  private updateSmokeAndParticles(dt: number, speed: number) {
    // Locomotive exhaust smoke
    if (this.locoObj && this.state.era !== 'electric') {
      this.smokeTimer -= dt;
      const rate = this.state.era === 'steam' ? 0.11 : 0.22;
      if (this.smokeTimer <= 0 && (speed > 0.2 || this.state.fuel > 0)) {
        this.smokeTimer = rate;
        const origin = this.locoObj.smokeOrigin;
        const mat = new THREE.MeshBasicMaterial({
          color: this.state.era === 'steam' ? 0xcbd5e1 : 0x334155,
          transparent: true,
          opacity: 0.55,
        });
        const mesh = new THREE.Mesh(this.partGeo, mat);
        mesh.position.set(origin.x, origin.y, origin.z);
        this.scene.add(mesh);
        this.particles.push({
          x: origin.x,
          y: origin.y,
          z: origin.z,
          vx: (Math.random() - 0.5) * 0.8,
          vy: 2.2 + Math.random(),
          vz: -speed * 0.65 - 1.2,
          life: 1.2,
          maxLife: 1.2,
          scale: 1.4,
          mesh,
        });
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      const ratio = Math.max(0, pt.life / pt.maxLife);
      pt.mesh.position.set(pt.x, pt.y, pt.z);
      pt.mesh.scale.setScalar(pt.scale * (0.5 + (1 - ratio) * 1.1));
      (pt.mesh.material as THREE.MeshBasicMaterial).opacity = ratio * 0.7;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number) {
    this.camYaw = THREE.MathUtils.damp(this.camYaw, this.camTargetYaw, 8, dt);
    const p = this.state.player;
    this.camFocus.x = THREE.MathUtils.damp(this.camFocus.x, p.x, 7, dt);
    this.camFocus.z = THREE.MathUtils.damp(this.camFocus.z, p.z, 7, dt);
    this.camFocus.y = 1.2;

    // Dynamic consist framing + Bird's-Eye / Binocular recon camera!
    const consistBoost = Math.max(0, this.state.carCount - 3) * 1.15;
    const targetFrustum = this.birdsEyeView
      ? 56
      : THREE.MathUtils.clamp(17 + consistBoost + this.userZoomOffset, 10, 32);
    if (Math.abs(targetFrustum - this.frustumSize) > 0.04) {
      this.frustumSize = THREE.MathUtils.damp(this.frustumSize, targetFrustum, 4.5, dt);
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const aspect = w / h;
      this.camera.left = (-this.frustumSize * aspect) / 2;
      this.camera.right = (this.frustumSize * aspect) / 2;
      this.camera.top = this.frustumSize / 2;
      this.camera.bottom = -this.frustumSize / 2;
      this.camera.updateProjectionMatrix();
    }

    const targetDist = this.birdsEyeView ? 14 : 34;
    const targetHeight = this.birdsEyeView ? 54 : 27;
    this.camDist = THREE.MathUtils.damp(this.camDist, targetDist, 5.2, dt);
    this.camHeight = THREE.MathUtils.damp(this.camHeight, targetHeight, 5.2, dt);
    let shakeX = 0;
    let shakeZ = 0;
    if (this.camShake > 0.001) {
      shakeX = (Math.random() - 0.5) * this.camShake;
      shakeZ = (Math.random() - 0.5) * this.camShake;
      this.camShake = THREE.MathUtils.damp(this.camShake, 0, 12, dt);
    }

    // Subtle pitch shift matching track grade (% uphill / downhill)
    const gradeOffset = this.birdsEyeView ? 0 : THREE.MathUtils.clamp(this.currentGradePct * 0.55, -1.8, 1.8);
    this.camera.position.set(
      this.camFocus.x + Math.sin(this.camYaw) * this.camDist + shakeX,
      this.camHeight - gradeOffset,
      this.camFocus.z + Math.cos(this.camYaw) * this.camDist + shakeZ,
    );
    this.camera.lookAt(this.camFocus.x, this.camFocus.y + gradeOffset * 0.45, this.camFocus.z);

    // Keep shadow frustum centered on player/vehicle anywhere across the expanded 440x440 world
    this.keyLight.target.position.set(this.camFocus.x, 0, this.camFocus.z);
    this.keyLight.position.set(this.camFocus.x + 22, 34, this.camFocus.z + 18);
  }

  private buildRoutePassageMeshes() {
    // 1. Dark arched iron/concrete tunnel
    const tunnel = new THREE.Group();
    const archMat = new THREE.MeshStandardMaterial({ color: 0x25282c, roughness: 0.92, metalness: 0.25 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.78, metalness: 0.45 });
    const wallGeo = new THREE.BoxGeometry(1.1, 6.2, 42);
    const leftW = new THREE.Mesh(wallGeo, archMat);
    leftW.position.set(-4.3, 3.1, 0);
    const rightW = new THREE.Mesh(wallGeo, archMat);
    rightW.position.set(4.3, 3.1, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(9.8, 1.0, 42), archMat);
    roof.position.set(0, 6.4, 0);
    roof.castShadow = true;
    const portalGeo = new THREE.BoxGeometry(10.6, 1.4, 1.6);
    const frontPortal = new THREE.Mesh(portalGeo, trimMat);
    frontPortal.position.set(0, 6.6, -20.6);
    const rearPortal = new THREE.Mesh(portalGeo, trimMat);
    rearPortal.position.set(0, 6.6, 20.6);
    // Warm flickering tunnel work lights
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const lampGeo = new THREE.BoxGeometry(0.35, 0.25, 0.6);
    for (let z = -15; z <= 15; z += 10) {
      const l = new THREE.Mesh(lampGeo, lampMat);
      l.position.set(-3.4, 4.9, z);
      tunnel.add(l);
      const r = new THREE.Mesh(lampGeo, lampMat);
      r.position.set(3.4, 4.9, z);
      tunnel.add(r);
    }
    tunnel.add(leftW, rightW, roof, frontPortal, rearPortal);
    tunnel.visible = false;
    this.scene.add(tunnel);
    this.tunnelMesh = tunnel;

    // 2. Riveted steel trestle bridge
    const bridge = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.65, metalness: 0.65 });
    const girderGeo = new THREE.BoxGeometry(0.42, 0.48, 48);
    const gLeft = new THREE.Mesh(girderGeo, steelMat);
    gLeft.position.set(-2.9, 1.35, 0);
    const gRight = new THREE.Mesh(girderGeo, steelMat);
    gRight.position.set(2.9, 1.35, 0);
    const deckDropGeo = new THREE.BoxGeometry(6.6, 0.3, 48);
    const subDeck = new THREE.Mesh(deckDropGeo, steelMat);
    subDeck.position.set(0, -0.25, 0);
    const postGeo = new THREE.BoxGeometry(0.28, 3.2, 0.28);
    const topBarGeo = new THREE.BoxGeometry(6.2, 0.22, 0.28);
    for (let z = -22; z <= 22; z += 7.3) {
      const pL = new THREE.Mesh(postGeo, steelMat);
      pL.position.set(-2.9, 1.9, z);
      const pR = new THREE.Mesh(postGeo, steelMat);
      pR.position.set(2.9, 1.9, z);
      const cross = new THREE.Mesh(topBarGeo, steelMat);
      cross.position.set(0, 3.5, z);
      bridge.add(pL, pR, cross);
    }
    bridge.add(gLeft, gRight, subDeck);
    bridge.visible = false;
    this.scene.add(bridge);
    this.bridgeMesh = bridge;
  }

  private updateRoutePassages(dt: number) {
    if (!this.tunnelMesh || !this.bridgeMesh) return;
    if (this.routePassageKind === 'none') {
      if (!this.stationFortMesh.visible && this.currentSpeed > 1.2) {
        this.routePassageTimer -= dt;
        if (this.routePassageTimer <= 0) {
          this.routePassageKind = Math.random() < 0.5 ? 'tunnel' : 'bridge';
          this.routePassageZ = 95;
          this.routePassageTimer = 58 + Math.random() * 28;
          this.tunnelMesh.visible = this.routePassageKind === 'tunnel';
          this.bridgeMesh.visible = this.routePassageKind === 'bridge';
          this.notify(
            this.routePassageKind === 'tunnel'
              ? 'Approaching steel rail tunnel — check headlight & flashlight!'
              : 'Crossing riveted steel trestle bridge.',
            'info',
          );
        }
      }
      this.inTunnel = false;
      this.onBridge = false;
      this.tunnelDim = THREE.MathUtils.damp(this.tunnelDim, 0, 3.5, dt);
      return;
    }

    if (this.currentSpeed > 0.01) {
      this.routePassageZ -= this.currentSpeed * dt;
    }
    if (this.routePassageKind === 'tunnel') {
      this.tunnelMesh.position.set(0, 0, this.routePassageZ);
      this.inTunnel = Math.abs(this.routePassageZ - this.state.player.z) < 20;
      this.onBridge = false;
    } else {
      this.bridgeMesh.position.set(0, 0, this.routePassageZ);
      this.onBridge = Math.abs(this.routePassageZ - this.state.player.z) < 23;
      this.inTunnel = false;
    }
    this.tunnelDim = THREE.MathUtils.damp(this.tunnelDim, this.inTunnel ? 1 : 0, 4.0, dt);

    if (this.routePassageZ < -105) {
      this.routePassageKind = 'none';
      this.tunnelMesh.visible = false;
      this.bridgeMesh.visible = false;
      this.inTunnel = false;
      this.onBridge = false;
    }
  }

  private triggerGameOver(reason: string) {
    this.phase = 'gameover';
    this.gameOverReason = reason;
    soundEngine.playAlert(true);
    this.pushHudSnapshot();
  }

  // ---------------- Inventory & Helpers ----------------

  private addItem(id: ItemId, qty: number) {
    this.state.inventory[id] = (this.state.inventory[id] || 0) + qty;
  }

  private hasCost(cost: Partial<Record<ItemId, number>>): boolean {
    if (this.sandboxMode && this.sandboxInfiniteResources) return true;
    for (const [id, need] of Object.entries(cost)) {
      if ((need || 0) > (this.state.inventory[id as ItemId] || 0)) {
        return false;
      }
    }
    return true;
  }

  private consumeCost(cost: Partial<Record<ItemId, number>>) {
    if (this.sandboxMode && this.sandboxInfiniteResources) return;
    for (const [id, need] of Object.entries(cost)) {
      if (need && need > 0) {
        const cur = this.state.inventory[id as ItemId] || 0;
        this.state.inventory[id as ItemId] = Math.max(0, cur - need);
      }
    }
  }

  private hasBuildingType(type: BuildingType): boolean {
    return this.state.buildings.some((b) => b.type === type);
  }

  private notify(text: string, tone: 'info' | 'warn' | 'danger' | 'good') {
    this.notifications.unshift({
      id: this.notifSeq++,
      text,
      tone,
      ttl: 5.5,
    });
    if (this.notifications.length > 4) this.notifications.length = 4;
  }

  private computeMissionGoals(): MissionGoal[] {
    const bCount = this.state.buildings.length;
    const dist = Math.min(5.0, this.state.distanceKm);
    const curNode = this.getCurrentRouteNode();
    const visitedFort = Boolean(this.state.visitedStationFort) || curNode.biome === 'station_fort';
    const defeatedBandit = Boolean(this.state.defeatedBanditTrain);
    const rank = eraRank(this.state.era);
    const reachedPrague = Boolean(this.state.reachedPragueFort) || curNode.id === 'prague_fort';

    const goals: MissionGoal[] = [
      {
        id: 'goal_fortify',
        title: 'Fortify the Train',
        detail: 'Build 6 structures or barricades on deck [B]',
        done: bCount >= 6,
        progressText: `${Math.min(6, bCount)}/6`,
      },
      {
        id: 'goal_travel_5km',
        title: 'Leave Moscow Outskirts',
        detail: 'Travel 5.0 km along the rail line',
        done: this.state.distanceKm >= 5.0,
        progressText: `${dist.toFixed(1)}/5.0 km`,
      },
      {
        id: 'goal_station_fort',
        title: 'Dock at a Station Fort',
        detail: 'Reach Kazan or Prague Station Fort and brake at the platform',
        done: visitedFort,
        progressText: visitedFort ? 'Done' : '0/1',
      },
      {
        id: 'goal_defeat_bandits',
        title: 'Repel a Raider Train',
        detail: 'Defeat an attacking Bandit Train on the parallel track',
        done: defeatedBandit,
        progressText: defeatedBandit ? 'Done' : '0/1',
      },
      {
        id: 'goal_diesel_era',
        title: 'Diesel Evolution',
        detail: 'Upgrade your locomotive to Era II Diesel in Engines',
        done: rank >= 2,
        progressText: rank >= 2 ? 'Done' : 'Era I',
      },
      {
        id: 'goal_electric_prague',
        title: 'Breitspurbahn Trans-Europe',
        detail: 'Refit to Era III Breitspurbahn & arrive at Prague Station Fort',
        done: rank >= 3 && reachedPrague,
        progressText: `${rank >= 3 ? 'Era III' : `Era ${rank}`}`,
      },
    ];

    if (!Array.isArray(this.state.completedGoalIds)) {
      this.state.completedGoalIds = [];
    }
    for (const g of goals) {
      if (g.done && !this.state.completedGoalIds.includes(g.id)) {
        this.state.completedGoalIds.push(g.id);
        this.notify(`Goal Completed: ${g.title}!`, 'good');
      }
    }
    return goals;
  }

  private pushHudSnapshot() {
    const spec = ERA_SPECS[this.state.era];
    const curNode = this.getCurrentRouteNode();
    const { powerUsed, powerCapacity } = this.getPowerMetrics();
    const goals = this.computeMissionGoals();
    const cab: CabTelemetry = {
      throttlePct: this.throttlePct,
      brakeEngaged: this.brakeEngaged,
      headlightOn: this.headlightOn,
      floodlightsOn: this.floodlightsOn,
      boilerPressureBar: Math.round(this.boilerPressureBar * 10) / 10,
      engineTempC: Math.round(this.engineTempC),
      voltageV: Math.round(this.voltageV),
      brakePipeBar: Math.round(this.brakePipeBar * 10) / 10,
      electricalLoadPct: Math.min(150, Math.round((powerUsed / Math.max(1, powerCapacity)) * 100)),
      trainMassTons: this.getTrainMassTons(),
      gradePct: Math.round(this.currentGradePct * 10) / 10,
      wheelSlip: this.wheelSlipActive,
      brakingDistM: this.getBrakingDistM(),
      slackJolt: Math.round(this.slackJolt * 100) / 100,
    };
    const stationApproachMeters =
      curNode.biome === 'station_fort' && this.stationFortMesh.visible && this.stationFortZ > 12
        ? Math.max(1, Math.round(this.stationFortZ - 12))
        : null;

    const obstacleAlert = this.activeObstacle
      ? {
          kind: this.activeObstacle.kind,
          distanceM: Math.max(0, Math.round(this.activeObstacle.z - 10.5)),
        }
      : null;

    const tracksideEventAlert = this.activeTracksideEvent
      ? {
          kind: this.activeTracksideEvent.kind,
          label: TRACKSIDE_EVENT_INFO[this.activeTracksideEvent.kind].label,
          distanceM: Math.max(0, Math.round(this.activeTracksideEvent.z - 8)),
        }
      : null;

    this.onHudUpdate({
      phase: this.phase,
      era: this.state.era,
      biome: curNode.biome,
      weather: this.state.weather,
      currentNodeId: curNode.id,
      nextNodeId: this.getNextRouteNode().id,
      segmentProgressKm: Math.round(this.state.segmentProgressKm * 10) / 10,
      segmentTotalKm: curNode.segmentKm,
      atStationFort: this.isAtStationFort(),
      stationApproachMeters,
      obstacleAlert,
      tracksideEventAlert,
      radioFeed: this.radioFeed,
      carCount: this.state.carCount,
      carTypes: [...(this.state.carTypes || [])],
      carIntegrity: (this.state.carIntegrity || []).map((v) => Math.round(v)),
      battleCarModes: Array.from(
        { length: this.state.carCount },
        (_, idx) => this.state.battleCarModes?.[idx] || 'auto',
      ),
      maxCars: spec.maxCars,
      hasCowcatcher: Boolean(this.state.hasCowcatcher),
      inTunnel: this.inTunnel,
      onBridge: this.onBridge,
      birdsEyeView: this.birdsEyeView,
      expeditionLoops: this.state.expeditionLoops || 0,
      engineCondition: Math.round(this.engineCondition),
      engineAgeKm: Math.round(this.engineAgeKm * 10) / 10,
      upgradeProgress: this.upgradeProgress ? { ...this.upgradeProgress } : null,
      breakdown: this.breakdown ? { ...this.breakdown } : null,
      hasRailwayCrane: this.hasRailwayCrane(),
      craneRecovery: this.craneRecovery
        ? {
            active: true,
            label: `Hoisting ${CAR_TYPE_DEFS[this.craneRecovery.carType].name}`,
            progressPct: Math.min(
              100,
              Math.round((this.craneRecovery.elapsed / Math.max(0.1, this.craneRecovery.duration)) * 100),
            ),
          }
        : null,
      activeVehicle: (() => {
        const av = this.getActiveVehicle();
        if (!av) return null;
        const cz = getCarCenterZ(av.carrierCarIndex);
        const onRamp = av.x < -2.35 && av.x > -6.15 && Math.abs(av.z - cz) < 2.5;
        return {
          kind: av.kind,
          label: this.getVehicleLabel(av.kind),
          hp: Math.round(av.hp),
          maxHp: av.maxHp,
          fuel: Math.round(av.fuel * 10) / 10,
          maxFuel: av.maxFuel,
          ammo: av.ammo,
          maxAmmo: av.maxAmmo,
          speedKmh: Math.round(Math.abs(av.speed) * 3.8),
          canFire: av.kind === 'mil_tank',
          fireReady: av.fireCd <= 0.05 && (av.ammo > 0 || (this.sandboxMode && this.sandboxInfiniteResources)),
          reloadPct: av.maxFireCd > 0 ? Math.max(0, Math.min(100, Math.round((1 - av.fireCd / av.maxFireCd) * 100))) : 100,
          damagedMobility: av.hp < av.maxHp * 0.55,
          terrainDrag: av.terrainDrag,
          onRamp,
          rampOpen: this.deployedRamps.has(av.carrierCarIndex),
        };
      })(),
      serviceStopNearby: (() => {
        const s = this.getNearbyServiceStop();
        if (!s) return null;
        return {
          kind: s.kind,
          label: SERVICE_STOP_INFO[s.kind].label,
          detail: SERVICE_STOP_INFO[s.kind].detail,
          used: s.used,
        };
      })(),
      crewStaffing: this.getCrewStaffing(),
      trainCompass: this.computeTrainCompass(),
      rampCarNearby: this.getNearbyRampCar(),
      derelictCarNearby: (() => {
        const d = this.getNearbyDerelictCar();
        if (!d) return null;
        return {
          label: CAR_TYPE_DEFS[d.carType].name,
          hasCrane: this.hasRailwayCrane(),
        };
      })(),
      radarBlips: (() => {
        const blips: RadarBlip[] = [];
        for (const e of this.enemies) {
          if (Math.abs(e.z - LOCO_Z) <= 90) {
            blips.push({ zOffset: Math.round(e.z - LOCO_Z), kind: 'enemy' });
          }
          if (blips.length >= 10) break;
        }
        for (const f of this.enemyForts) {
          if (!f.destroyed && Math.abs(f.z - LOCO_Z) <= 90) {
            blips.push({ zOffset: Math.round(f.z - LOCO_Z), kind: 'fort' });
          }
        }
        for (const mb of this.militaryBases) {
          if (!mb.destroyed && Math.abs(mb.z - LOCO_Z) <= 95) {
            blips.push({ zOffset: Math.round(mb.z - LOCO_Z), kind: 'fort' });
          }
        }
        for (const dc of this.derelictCars) {
          if (!dc.salvaged && Math.abs(dc.z - LOCO_Z) <= 95) {
            blips.push({ zOffset: Math.round(dc.z - LOCO_Z), kind: 'event' });
          }
        }
        if (this.encounterType === 'bandit' && !this.banditCrashing) {
          blips.push({
            zOffset: Math.round(this.parallelTrainZ - LOCO_Z),
            kind: this.banditIsDreadnought ? 'dreadnought' : 'bandit_train',
          });
        } else if (this.encounterType === 'market') {
          blips.push({ zOffset: Math.round(this.parallelTrainZ - LOCO_Z), kind: 'market_train' });
        }
        if (this.activeTracksideEvent && Math.abs(this.activeTracksideEvent.z - LOCO_Z) <= 95) {
          blips.push({ zOffset: Math.round(this.activeTracksideEvent.z - LOCO_Z), kind: 'event' });
        }
        if (this.stationFortMesh.visible && Math.abs(this.stationFortZ - LOCO_Z) <= 95) {
          blips.push({ zOffset: Math.round(this.stationFortZ - LOCO_Z), kind: 'station' });
        }
        for (const s of this.serviceStops) {
          if (!s.used && Math.abs(s.z - LOCO_Z) <= 95) {
            blips.push({ zOffset: Math.round(s.z - LOCO_Z), kind: 'service_stop' });
          }
        }
        return blips;
      })(),
      throttle: this.state.throttle,
      speedKmh: Math.round(this.currentSpeed * 3.8),
      fuel: Math.round(this.state.fuel * 10) / 10,
      maxFuel: this.state.maxFuel,
      water: Math.round(this.state.water * 10) / 10,
      maxWater: this.state.maxWater,
      powerUsed,
      powerCapacity,
      distanceKm: Math.round(this.state.distanceKm * 10) / 10,
      day: this.state.day,
      timeOfDay: this.state.timeOfDay,
      stoppedDuration: Math.round(this.stoppedDuration),
      threatLevel: Math.round(this.threatLevel),
      activeEnemies: this.enemies.length,
      cab,
      player: {
        hp: Math.round(this.state.player.hp),
        maxHp: this.state.player.maxHp,
        stamina: Math.round(this.state.player.stamina),
        maxStamina: this.state.player.maxStamina,
        hunger: Math.round(this.state.player.hunger),
        maxHunger: this.state.player.maxHunger,
        bodyTempC: Math.round(this.state.player.bodyTempC * 10) / 10,
        bleeding: Boolean(this.state.player.bleeding),
        sheltered: this.isPlayerSheltered(),
        coldRisk: this.state.player.bodyTempC < 34.8,
        equippedWeapon: this.state.player.equippedWeapon,
        onTrain: this.isPointOnTrain(this.state.player.x, this.state.player.z),
        flashlightOn: this.flashlightOn,
        nearPrompt: this.getNearInteractPrompt(),
      },
      inventory: { ...this.state.inventory },
      buildingsCount: this.state.buildings.length,
      hasWorkbench: this.hasBuildingType('workbench'),
      hasStove: this.hasBuildingType('stove'),
      crew: this.state.crew.map((c) => ({ ...c })),
      encounter: {
        type: this.encounterType,
        timeRemaining: Math.ceil(this.encounterTimeRemaining),
        banditsAlive: this.enemies.filter((e) => e.kind === 'bandit').length,
        banditTrainHp: Math.round(this.banditTrainHp),
        banditTrainMaxHp: Math.round(this.banditTrainMaxHp),
        banditCrashing: this.banditCrashing,
        isDreadnought: this.banditIsDreadnought,
        offers: this.marketOffers.map((o) => ({ ...o })),
        recruitAvailable: this.recruitAvailable,
      },
      howitzer: (() => {
        const howIdx = this.getHowitzerCarIndex();
        const gunZ = howIdx >= 0 ? getCarCenterZ(howIdx) + 0.2 : 0;
        const targetDistM =
          howIdx >= 0 ? Math.round(Math.hypot(this.howitzerTargetX, this.howitzerTargetZ - gunZ)) : 0;
        const enemyFortsNearby = this.enemyForts.filter(
          (f) => !f.destroyed && Math.hypot(f.x, f.z - gunZ) < 48,
        ).length;
        const activeShellId: ItemId =
          this.howitzerShellMode === 'flare' ? 'flare_shell' : 'artillery_shell';
        return {
          hasCar: howIdx >= 0,
          aiming: this.howitzerAiming,
          ready:
            this.howitzerCooldown <= 0 &&
            ((this.state.inventory[activeShellId] || 0) > 0 ||
              (this.sandboxMode && this.sandboxInfiniteResources)),
          cooldown: Math.round(this.howitzerCooldown * 10) / 10,
          shells: this.state.inventory.artillery_shell || 0,
          flareShells: this.state.inventory.flare_shell || 0,
          shellMode: this.howitzerShellMode,
          targetDistM,
          elevationDeg: Math.round(this.howitzerElevDeg),
          enemyFortsNearby,
        };
      })(),
      stationOffers: this.stationOffers.map((o) => ({ ...o })),
      buildMode: {
        active: this.buildActive,
        tool: this.buildTool,
        selectedType: this.buildType,
        movingBuildingId: this.movingBuildingId,
        hoverInfo:
          this.buildActive && this.hoveredSlot
            ? (() => {
                const { carIndex, slotX, slotZ, valid, reason } = this.hoveredSlot;
                const carType = this.state.carTypes[carIndex] || 'flatcar';
                const existing = this.state.buildings.find(
                  (b) => b.carIndex === carIndex && b.slotX === slotX && b.slotZ === slotZ,
                );
                const selDef = BUILDING_DEFS[this.buildType];
                const isUpgrade =
                  this.buildTool === 'place' &&
                  Boolean(existing && selDef.upgradeFrom && existing.type === selDef.upgradeFrom);
                return {
                  carIndex,
                  carType,
                  valid,
                  reason,
                  upgradeFromName: isUpgrade && existing ? BUILDING_DEFS[existing.type].name : undefined,
                  upgradeCost:
                    isUpgrade && existing
                      ? this.getUpgradeDeltaCost(existing.type, this.buildType)
                      : undefined,
                  existingBuilding: existing
                    ? {
                        id: existing.id,
                        type: existing.type,
                        name: BUILDING_DEFS[existing.type].name,
                        hp: Math.round(existing.hp),
                        maxHp: Math.round(existing.maxHp),
                        repairCostScrap: this.getRepairCostScrap(existing),
                        refund: this.getBuildingRefund(existing.type),
                      }
                    : undefined,
                };
              })()
            : null,
      },
      stats: { ...this.state.stats },
      goals,
      tutorialDismissed: Boolean(this.state.tutorialDismissed),
      notifications: this.notifications.map(({ id, text, tone }) => ({ id, text, tone })),
      muted: soundEngine.isMuted(),
      sandboxUnlocked: this.sandboxUnlocked,
      sandboxMode: this.sandboxMode,
      sandboxGodMode: this.sandboxGodMode,
      sandboxInfiniteResources: this.sandboxInfiniteResources,
      sandboxTimeFrozen: this.sandboxTimeFrozen,
      victoryPending: this.victoryTriggerPending,
      gameOverReason: this.gameOverReason,
    });
  }

  // ---------------- Timed Locomotive Conversion, Age Wear & Breakdowns ----------------

  private updateUpgradeAndEngineWear(dt: number) {
    // 1. Active timed era conversion (welding sparks + metallic clanks!)
    if (this.upgradeProgress) {
      this.brakeEngaged = true;
      this.upgradeProgress.elapsedSec += dt;
      this.upgradeSparkTimer -= dt;
      if (this.upgradeSparkTimer <= 0) {
        this.upgradeSparkTimer = 0.28 + Math.random() * 0.22;
        const sx = (Math.random() - 0.5) * 3.8;
        const sz = (Math.random() - 0.5) * 9.0 + 3.2;
        this.spawnParticles(sx, 2.2 + Math.random() * 1.4, sz, 0xfef08a, 7, 3.8);
        this.spawnParticles(sx, 2.6, sz, 0xf97316, 4, 2.6);
        if (Math.random() < 0.32) soundEngine.playBuild();
      }
      if (this.upgradeProgress.elapsedSec >= this.upgradeProgress.totalSec) {
        this.completeEraUpgrade(this.upgradeProgress.targetEra);
      }
      return;
    }

    const mechanics = this.state.crew.filter((c) => c.role === 'mechanic').length;
    const god = this.sandboxMode && this.sandboxGodMode;

    // 2. Active mechanical breakdown: emit dark smoke + hiss + mechanic auto-repair
    if (this.breakdown) {
      this.brakeEngaged = true;
      if (Math.random() < 0.35) {
        this.spawnParticles((Math.random() - 0.5) * 2.2, 2.6, 5.2 + Math.random() * 2.5, 0x3f3f46, 2, 1.8);
      }
      if (this.breakdown.kind === 'boiler_leak' && Math.random() < 0.28) {
        this.spawnParticles((Math.random() - 0.5) * 2.4, 2.2, 3.5, 0xe2e8f0, 2, 2.6);
      }
      if (mechanics > 0) {
        this.breakdown.repairProgress += dt * (0.65 * mechanics);
        if (this.breakdown.repairProgress >= this.breakdown.requiredSec) {
          const label = this.getBreakdownLabel(this.breakdown.kind);
          this.breakdown = null;
          this.engineCondition = Math.min(100, Math.max(this.engineCondition + 25, 60));
          soundEngine.playBuild();
          this.notify(`Crew Mechanic fixed ${label}! Ready to roll.`, 'good');
          this.pushHudSnapshot();
        }
      }
      return;
    }

    if (god) {
      this.engineCondition = 100;
      return;
    }

    // 3. Gradual condition wear with speed, age, and harsh weather
    if (this.currentSpeed > 0.6) {
      const weatherMult = this.state.weather === 'blizzard' ? 1.38 : this.state.weather === 'rain' ? 1.1 : 1.0;
      const ageMult = 1 + Math.min(1.0, this.engineAgeKm / 35);
      const mechMitigate = Math.max(0.5, 1 - mechanics * 0.22);
      const wear = 0.085 * (this.currentSpeed / 14) * weatherMult * ageMult * mechMitigate * dt;
      this.engineCondition = Math.max(0, this.engineCondition - wear);
      if (this.engineCondition < 42 && Math.random() < 0.14) {
        this.spawnParticles((Math.random() - 0.5) * 1.8, 2.8, 4.0, 0x27272a, 1, 1.5);
      }
    } else if (mechanics > 0 && this.engineCondition < 85) {
      this.engineCondition = Math.min(85, this.engineCondition + mechanics * 0.48 * dt);
    }

    // 4. Periodic breakdown risk when aged or worn down below 62%
    if (this.currentSpeed > 2.5 && this.engineCondition < 62) {
      this.breakdownCheckTimer -= dt;
      if (this.breakdownCheckTimer <= 0) {
        this.breakdownCheckTimer = 24 + Math.random() * 14;
        const severity = (62 - this.engineCondition) / 62; // 0..1
        const ageBonus = Math.min(0.22, this.engineAgeKm / 120);
        const chance = 0.12 + severity * 0.42 + ageBonus;
        if (Math.random() < chance) {
          const pool: EngineBreakdownKind[] =
            this.state.era === 'steam'
              ? ['boiler_leak', 'axle_seize']
              : this.state.era === 'diesel'
                ? ['fuel_injector', 'cooling_failure', 'axle_seize']
                : ['cooling_failure', 'axle_seize', 'fuel_injector'];
          const kind = pool[Math.floor(Math.random() * pool.length)];
          this.breakdown = {
            kind,
            repairProgress: 0,
            requiredSec: 6.5,
          };
          this.brakeEngaged = true;
          this.throttlePct = 0;
          this.state.throttle = 0;
          soundEngine.playAlert(true);
          this.notify(
            `BREAKDOWN! ${this.getBreakdownLabel(kind)} — walk to loco [E] or open Engine Bay to repair!`,
            'danger',
          );
          this.pushHudSnapshot();
        }
      }
    }
  }

  // ---------------- WW1 / WW2 Armored Battle Cars (50mm & 75mm Auto-Turrets) ----------------

  private updateBattleCars(dt: number) {
    const infiniteAmmo = this.sandboxMode && this.sandboxInfiniteResources;
    for (let i = 0; i < this.state.carCount; i++) {
      const carType = this.state.carTypes[i];
      if (carType !== 'battle_50mm' && carType !== 'battle_75mm') continue;
      const carObj = this.carObjs[i];
      if (!carObj) continue;

      const is75 = carType === 'battle_75mm';
      this.battleCarCds[i] = Math.max(0, (this.battleCarCds[i] ?? 0) - dt);
      this.battleCarRecoils[i] = THREE.MathUtils.damp(this.battleCarRecoils[i] ?? 0, 0, 9.5, dt);

      const tube = carObj.group.getObjectByName('battleTube');
      if (tube) {
        tube.position.z = -(this.battleCarRecoils[i] ?? 0) * (is75 ? 0.85 : 0.48);
      }

      const gunZ = getCarCenterZ(i) + (is75 ? 0.35 : 0);
      const range = is75 ? 36 : 26;
      const mode: TurretMode = this.state.battleCarModes?.[i] || 'auto';
      if (mode === 'hold') continue;

      // Priority target: Raider Train / Dreadnought -> Enemy Bunker Fort -> Nearest Hostile (auto only)
      let targetX: number | null = null;
      let targetZ: number | null = null;
      let isFortOrTrain = false;

      if (this.encounterType === 'bandit' && !this.banditCrashing && Math.abs(this.parallelTrainZ - gunZ) < range) {
        targetX = PARALLEL_TRACK_X;
        targetZ = this.parallelTrainZ - 4;
        isFortOrTrain = true;
      } else {
        for (const fort of this.enemyForts) {
          if (fort.destroyed) continue;
          const d = Math.hypot(fort.x, fort.z - gunZ);
          if (d <= range && d >= 6.5) {
            targetX = fort.x;
            targetZ = fort.z;
            isFortOrTrain = true;
            break;
          }
        }
      }

      if (targetX === null && mode === 'auto') {
        let bestDist = range;
        for (const e of this.enemies) {
          const d = Math.hypot(e.x, e.z - gunZ);
          if (d < bestDist && d >= 3.2) {
            bestDist = d;
            targetX = e.x;
            targetZ = e.z;
          }
        }
      }

      if (targetX === null || targetZ === null) continue;

      const yaw = Math.atan2(targetX, targetZ - gunZ);
      const turret = carObj.group.getObjectByName('battleTurret');
      if (turret) {
        const diff = Math.atan2(Math.sin(yaw - turret.rotation.y), Math.cos(yaw - turret.rotation.y));
        turret.rotation.y += diff * Math.min(1, dt * (is75 ? 3.4 : 5.2));
      }

      const ammoNeed = is75 ? 2 : 1;
      if (this.battleCarCds[i] > 0) continue;
      if (!infiniteAmmo && (this.state.inventory.ammo || 0) < ammoNeed) continue;

      if (!infiniteAmmo) {
        this.state.inventory.ammo = Math.max(0, (this.state.inventory.ammo || 0) - ammoNeed);
      }

      const staffing = this.getCrewStaffing();
      this.battleCarCds[i] = (is75 ? 2.65 : 1.35) / staffing.reloadSpeedMult;
      this.battleCarRecoils[i] = 1.0;
      const sx = Math.sin(yaw) * (is75 ? 4.4 : 3.2);
      const sz = gunZ + Math.cos(yaw) * (is75 ? 4.4 : 3.2);
      const sy = CAR_DECK_Y + (is75 ? 2.15 : 2.25);

      this.soundNoiseLevel = Math.min(100, this.soundNoiseLevel + (is75 ? 32 : 18));
      this.triggerMuzzleFlash(sx, sy, sz, is75 ? 38 : 22, is75 ? 0xffb347 : 0xfef08a);
      this.spawnParticles(sx, sy, sz, 0xfbbf24, is75 ? 9 : 5, is75 ? 3.8 : 2.6);
      this.spawnParticles(sx, sy + 0.15, sz, 0xcbd5e1, is75 ? 6 : 3, 2.2);
      this.applyCarRecoil(i, Math.sin(yaw) * (is75 ? 0.16 : 0.055), -Math.cos(yaw) * (is75 ? 0.045 : 0.015));

      if (is75) {
        // WW2 75mm High-Velocity HE Cannon!
        soundEngine.playCannon75mm();
        this.trainRecoilX = -Math.sin(yaw) * 0.18;
        const dist = Math.hypot(targetX, targetZ - gunZ);
        const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
        mesh.scale.setScalar(0.62);
        mesh.position.set(sx, sy, sz);
        this.scene.add(mesh);
        this.artilleryShells.push({
          sx,
          sy,
          sz,
          tx: targetX,
          tz: targetZ,
          t: 0,
          duration: Math.max(0.18, dist / 46),
          apex: isFortOrTrain ? Math.min(2.2, dist * 0.05) : 0.9,
          radius: 3.1,
          damage: 115,
          mesh,
        });
      } else {
        // WW1 50mm Rapid-Fire AP Cannon!
        soundEngine.playCannon50mm();
        this.spawnProjectile(
          sx,
          sy,
          sz,
          Math.sin(yaw) * 44,
          Math.cos(yaw) * 44,
          58,
          false,
        );
      }
    }
  }

  // ---------------- Visual Juice, Flares, Craters, Hazards & Diegetic Overlays ----------------

  private triggerMuzzleFlash(x: number, y: number, z: number, intensity: number, colorHex: number) {
    if (!this.muzzleLight) return;
    this.muzzleLight.position.set(x, y, z);
    this.muzzleLight.color.setHex(colorHex);
    this.muzzleFlashIntensity = Math.max(this.muzzleFlashIntensity, intensity);
  }

  private spawnFlare(x: number, z: number, colorHex: number, duration = 16) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    const mesh = new THREE.Mesh(this.shellGeo, mat);
    mesh.scale.setScalar(0.85);
    mesh.position.set(x, 8.5, z);
    this.scene.add(mesh);
    this.activeFlares.push({
      x,
      z,
      y: 8.5,
      life: duration,
      maxLife: duration,
      colorHex,
      mesh,
    });
  }

  private updateFlares(dt: number) {
    for (let i = this.activeFlares.length - 1; i >= 0; i--) {
      const fl = this.activeFlares[i];
      fl.life -= dt;
      fl.y = Math.max(1.2, fl.y - dt * 0.42);
      if (this.currentSpeed > 0.01) {
        fl.z -= this.currentSpeed * dt * 0.25;
      }
      fl.mesh.position.set(fl.x, fl.y, fl.z);
      if (Math.random() < 0.35) {
        this.spawnParticles(fl.x, fl.y, fl.z, fl.colorHex, 1, 0.9);
      }
      if (fl.life <= 0) {
        this.scene.remove(fl.mesh);
        (fl.mesh.material as THREE.Material).dispose();
        this.activeFlares.splice(i, 1);
      }
    }
  }

  private spawnCrater(x: number, z: number) {
    if (this.craters.length >= 16) {
      const oldest = this.craters.shift()!;
      this.scene.remove(oldest.mesh);
      (oldest.mesh.material as THREE.Material).dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      color: 0x1c1917,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.craterGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.03, z);
    this.scene.add(mesh);
    this.craters.push({ x, z, life: 22, maxLife: 22, mesh });
  }

  private updateCraters(dt: number) {
    for (let i = this.craters.length - 1; i >= 0; i--) {
      const cr = this.craters[i];
      cr.life -= dt;
      if (this.currentSpeed > 0.01) {
        cr.z -= this.currentSpeed * dt;
        cr.mesh.position.z = cr.z;
      }
      (cr.mesh.material as THREE.MeshBasicMaterial).opacity =
        Math.max(0, (cr.life / cr.maxLife) * 0.72);
      if (cr.life <= 0 || cr.z < -78) {
        this.scene.remove(cr.mesh);
        (cr.mesh.material as THREE.Material).dispose();
        this.craters.splice(i, 1);
      }
    }
  }

  private spawnEnemyGrenade(sx: number, sy: number, sz: number, tx: number, tz: number) {
    const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    mesh.position.set(sx, sy, sz);
    this.scene.add(mesh);
    this.enemyGrenades.push({
      sx,
      sy,
      sz,
      tx,
      tz,
      t: 0,
      duration: 1.05,
      apex: 4.5,
      mesh,
    });
  }

  private updateEnemyGrenadesAndHazards(dt: number) {
    for (let i = this.enemyGrenades.length - 1; i >= 0; i--) {
      const g = this.enemyGrenades[i];
      g.t += dt;
      const f = Math.min(1, g.t / g.duration);
      const x = THREE.MathUtils.lerp(g.sx, g.tx, f);
      const y = THREE.MathUtils.lerp(g.sy, CAR_DECK_Y + 0.1, f) + 4 * g.apex * f * (1 - f);
      const z = THREE.MathUtils.lerp(g.sz, g.tz, f);
      g.mesh.position.set(x, y, z);
      if (Math.random() < 0.45) {
        this.spawnParticles(x, y, z, 0xf97316, 1, 0.7);
      }
      if (g.t >= g.duration) {
        this.scene.remove(g.mesh);
        this.enemyGrenades.splice(i, 1);
        soundEngine.playExplosion();
        this.spawnParticles(g.tx, CAR_DECK_Y + 0.4, g.tz, 0xf97316, 10, 3.2);
        const hMat = new THREE.MeshBasicMaterial({
          color: 0xea580c,
          transparent: true,
          opacity: 0.58,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const hMesh = new THREE.Mesh(this.hazardGeo, hMat);
        hMesh.rotation.x = -Math.PI / 2;
        hMesh.position.set(g.tx, CAR_DECK_Y + 0.04, g.tz);
        this.scene.add(hMesh);
        this.enemyHazards.push({
          x: g.tx,
          z: g.tz,
          life: 6.0,
          maxLife: 6.0,
          radius: 1.9,
          tickCd: 0.3,
          mesh: hMesh,
        });
      }
    }

    const p = this.state.player;
    for (let i = this.enemyHazards.length - 1; i >= 0; i--) {
      const hz = this.enemyHazards[i];
      hz.life -= dt;
      hz.tickCd -= dt;
      (hz.mesh.material as THREE.MeshBasicMaterial).opacity =
        (hz.life / hz.maxLife) * (0.48 + Math.sin(performance.now() * 0.02 + i) * 0.14);
      if (Math.random() < 0.25) {
        this.spawnParticles(
          hz.x + (Math.random() - 0.5) * 1.4,
          CAR_DECK_Y + 0.2,
          hz.z + (Math.random() - 0.5) * 1.4,
          0xf97316,
          1,
          0.9,
        );
      }
      if (hz.tickCd <= 0 && Math.hypot(p.x - hz.x, p.z - hz.z) <= hz.radius) {
        hz.tickCd = 0.75;
        this.damagePlayer(6, false);
      }
      if (hz.life <= 0) {
        this.scene.remove(hz.mesh);
        (hz.mesh.material as THREE.Material).dispose();
        this.enemyHazards.splice(i, 1);
      }
    }
  }

  private updateTracksideEvents(dt: number) {
    const curNode = this.getCurrentRouteNode();
    if (!this.activeTracksideEvent) {
      if (curNode.biome !== 'station_fort' && this.encounterType === 'none' && this.currentSpeed > 3.0) {
        this.tracksideEventTimer -= dt;
        if (this.tracksideEventTimer <= 0) {
          this.tracksideEventTimer = 52 + Math.random() * 24;
          const kinds: TracksideEventKind[] = [
            'ammo_train',
            'medical_convoy',
            'fuel_depot',
            'mortar_bunker',
          ];
          const kind = kinds[Math.floor(Math.random() * kinds.length)];
          const side = Math.random() < 0.5 ? -8.5 : 10.5;
          const group = new THREE.Group();
          const lootKind =
            kind === 'ammo_train'
              ? 'crate'
              : kind === 'medical_convoy'
                ? 'crate'
                : kind === 'fuel_depot'
                  ? 'coal'
                  : 'wreck';
          const mainMesh = buildScavengeNodeMesh(lootKind, this.textures);
          mainMesh.scale.setScalar(1.35);
          group.add(mainMesh);
          const beacon = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.14, 3.6, 6),
            new THREE.MeshBasicMaterial({ color: TRACKSIDE_EVENT_INFO[kind].flareColor }),
          );
          beacon.position.y = 1.8;
          group.add(beacon);
          group.position.set(side, 0, 68);
          this.scene.add(group);
          this.activeTracksideEvent = { kind, x: side, z: 68, flarePopped: false, group };
        }
      }
      return;
    }

    const ev = this.activeTracksideEvent;
    if (this.currentSpeed > 0.01) {
      ev.z -= this.currentSpeed * dt;
      ev.group.position.z = ev.z;
    }

    if (!ev.flarePopped && ev.z < 56) {
      ev.flarePopped = true;
      const info = TRACKSIDE_EVENT_INFO[ev.kind];
      this.spawnFlare(ev.x, ev.z, info.flareColor, 14);
      this.radioFeed = `SCOUT FLARE: ${info.label} spotted ahead — stop [F] to salvage!`;
      this.notify(`${info.label.toUpperCase()} AHEAD! Slow down to claim bonus cargo.`, 'info');
      // Drop collectible salvage node beside tracks
      const loot: Partial<Record<ItemId, number>> =
        ev.kind === 'ammo_train'
          ? { ammo: 20, artillery_shell: 2, flare_shell: 2 }
          : ev.kind === 'medical_convoy'
            ? { medkit: 2, bandage: 3, ration: 3 }
            : ev.kind === 'fuel_depot'
              ? { coal: 12, diesel_fuel: 6, scrap: 8 }
              : { scrap: 16, electronics: 4, artillery_shell: 3 };
      const scMesh = buildScavengeNodeMesh(ev.kind === 'fuel_depot' ? 'coal' : 'crate', this.textures);
      const sx = ev.x > 0 ? 5.2 : -5.2;
      scMesh.position.set(sx, 0, ev.z);
      this.scene.add(scMesh);
      this.scavengeNodes.push({
        id: `tevent_${Date.now()}`,
        kind: ev.kind === 'fuel_depot' ? 'coal' : 'crate',
        x: sx,
        z: ev.z,
        loot,
        mesh: scMesh,
        collected: false,
      });
    }

    if (ev.z < -65) {
      this.scene.remove(ev.group);
      this.activeTracksideEvent = null;
    }
  }

  private spawnFloatingText(
    x: number,
    y: number,
    z: number,
    text: string,
    color: string,
    big = false,
  ) {
    if (this.floatingTexts.length > 28) this.floatingTexts.shift();
    this.floatingTexts.push({ x, y, z, vy: big ? 2.4 : 1.7, text, color, life: 0.9, maxLife: 0.9, big });
  }

  private updateFloatingTexts(dt: number) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private renderWorldOverlays() {
    const ctx = this.overlayCtx;
    if (!ctx || !this.overlayCanvas || this.phase !== 'playing') {
      if (ctx && this.overlayCanvas) {
        ctx.clearRect(0, 0, this.overlayCanvas.width, this.overlayCanvas.height);
      }
      return;
    }
    const w = this.overlayCanvas.width;
    const h = this.overlayCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const project = (x: number, y: number, z: number): [number, number] | null => {
      _vec3A.set(x, y, z).project(this.camera);
      if (_vec3A.z < -1 || _vec3A.z > 1) return null;
      return [(_vec3A.x * 0.5 + 0.5) * w, (-_vec3A.y * 0.5 + 0.5) * h];
    };

    // 1. In-world HP bars for damaged enemy forts
    for (const fort of this.enemyForts) {
      if (fort.destroyed || fort.hp >= fort.maxHp) continue;
      const pt = project(fort.x, 4.4, fort.z);
      if (!pt) continue;
      const bw = 52;
      const bh = 6;
      const ratio = Math.max(0, fort.hp / fort.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(pt[0] - bw / 2 - 1, pt[1] - 1, bw + 2, bh + 2);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(pt[0] - bw / 2, pt[1], bw * ratio, bh);
    }

    // 2. In-world HP bars for damaged player buildings
    for (const b of this.state.buildings) {
      if (b.hp >= b.maxHp) continue;
      const [bx, by, bz] = this.slotToWorld(b.carIndex, b.slotX, b.slotZ);
      const pt = project(bx, by + 1.55, bz);
      if (!pt) continue;
      const bw = 34;
      const bh = 4;
      const ratio = Math.max(0, b.hp / b.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.68)';
      ctx.fillRect(pt[0] - bw / 2 - 1, pt[1] - 1, bw + 2, bh + 2);
      ctx.fillStyle = ratio < 0.35 ? '#ef4444' : '#f59e0b';
      ctx.fillRect(pt[0] - bw / 2, pt[1], bw * ratio, bh);
    }

    // 3. Diegetic Crew Bark Speech Bubbles
    ctx.font = 'bold 10px MetroCell, monospace';
    ctx.textAlign = 'center';
    for (const c of this.crewRuntimes) {
      if (c.data.barkTimer <= 0 || !c.data.bark) continue;
      const pt = project(c.data.x, CAR_DECK_Y + 2.55, c.data.z);
      if (!pt) continue;
      const alpha = Math.min(1, c.data.barkTimer / 1.1);
      const text = c.data.bark.length > 34 ? `${c.data.bark.slice(0, 32)}…` : c.data.bark;
      const tw = ctx.measureText(text).width + 14;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(15,23,42,0.88)';
      ctx.strokeStyle = 'rgba(251,191,36,0.72)';
      ctx.lineWidth = 1;
      ctx.fillRect(pt[0] - tw / 2, pt[1] - 18, tw, 18);
      ctx.strokeRect(pt[0] - tw / 2, pt[1] - 18, tw, 18);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(text, pt[0], pt[1] - 5);
    }
    ctx.globalAlpha = 1;

    // 4. Floating Damage Numbers
    for (const ft of this.floatingTexts) {
      const pt = project(ft.x, ft.y, ft.z);
      if (!pt) continue;
      const alpha = Math.max(0, ft.life / ft.maxLife);
      ctx.globalAlpha = alpha;
      ctx.font = ft.big ? 'bold 16px MetroCell, monospace' : 'bold 11px MetroCell, monospace';
      ctx.fillStyle = 'rgba(0,0,0,0.82)';
      ctx.fillText(ft.text, pt[0] + 2, pt[1] + 2);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, pt[0], pt[1]);
    }
    ctx.globalAlpha = 1;
  }

  // === VEHICLES, LOADING RAMPS, RAILWAY CRANE SALVAGE & OFF-TRACK MILITARY BASES ===

  public hasRailwayCrane(): boolean {
    return (this.state.carTypes || []).includes('railway_crane');
  }

  private getActiveVehicle(): GroundVehicleRuntime | null {
    return this.vehicles.find((v) => v.mode === 'driving') || null;
  }

  private getVehicleLabel(kind: VehicleKind): string {
    if (kind === 'civ_bike') return 'Scavenger Bike';
    if (kind === 'civ_car') return '4×4 Scout Car';
    return 'Light Tank (75mm)';
  }

  private getVehicleSpecs(kind: VehicleKind) {
    if (kind === 'civ_bike') {
      return { maxSpeed: 21, reverseSpeed: 7, turnRate: 3.3, maxHp: 90, radius: 0.9, maxFuel: 18, fuelBurn: 0.36, maxAmmo: 0 };
    }
    if (kind === 'civ_car') {
      return { maxSpeed: 15.5, reverseSpeed: 6, turnRate: 2.35, maxHp: 190, radius: 1.45, maxFuel: 28, fuelBurn: 0.52, maxAmmo: 0 };
    }
    return { maxSpeed: 10.5, reverseSpeed: 4.5, turnRate: 1.65, maxHp: 520, radius: 1.8, maxFuel: 40, fuelBurn: 0.85, maxAmmo: 12 };
  }

  private applyCarRecoil(carIndex: number, rollImpulse: number, pitchOffset = 0) {
    if (carIndex < 0 || carIndex >= this.carObjs.length) return;
    this.carRecoilRollVel[carIndex] = (this.carRecoilRollVel[carIndex] ?? 0) + rollImpulse * 14;
    this.carRecoilPitch[carIndex] = THREE.MathUtils.clamp(
      (this.carRecoilPitch[carIndex] ?? 0) + pitchOffset,
      -0.14,
      0.14,
    );
  }

  private damageVehicle(v: GroundVehicleRuntime, amount: number) {
    if (this.sandboxMode && this.sandboxGodMode) return;
    const armorMult = v.kind === 'mil_tank' ? 0.38 : v.kind === 'civ_car' ? 0.78 : 1.0;
    const hullDmg = Math.max(1, Math.round(amount * armorMult));
    v.hp = Math.max(0, v.hp - hullDmg);
    this.camShake = Math.max(this.camShake, v.kind === 'mil_tank' ? 0.16 : 0.24);
    this.spawnParticles(v.x, v.y + 1.0, v.z, 0xfbbf24, 4, 2.4);
    if (v.kind === 'mil_tank' && Math.random() < 0.6) {
      soundEngine.playArmorRicochet();
    }
    this.spawnFloatingText(v.x, v.y + 2.2, v.z, `-${hullDmg} HULL`, '#fb923c', false);
    if (v.kind === 'civ_bike' && Math.random() < 0.45) {
      this.damagePlayer(Math.max(2, Math.round(amount * 0.35)), true);
    }
    if (v.hp <= 0) {
      v.hp = Math.max(10, Math.round(v.maxHp * 0.15));
      v.speed = 0;
      this.notify(`${this.getVehicleLabel(v.kind)} crippled! Repair with [R] (3 Scrap) or stow on carrier.`, 'danger');
    }
  }

  public repairActiveVehicle(): boolean {
    const v = this.getActiveVehicle();
    if (!v) return false;
    if (v.hp >= v.maxHp) {
      this.notify(`${this.getVehicleLabel(v.kind)} hull & tires are already intact.`, 'info');
      return false;
    }
    const free = this.sandboxMode && this.sandboxInfiniteResources;
    if (!free && (this.state.inventory.scrap || 0) < 3) {
      this.notify('Need 3 Scrap Metal to patch vehicle armor & tires!', 'warn');
      return false;
    }
    if (!free) this.state.inventory.scrap = (this.state.inventory.scrap || 0) - 3;
    v.hp = Math.min(v.maxHp, v.hp + Math.round(v.maxHp * 0.42));
    soundEngine.playBuild();
    this.spawnParticles(v.x, v.y + 1.0, v.z, 0xfef08a, 8, 3.0);
    this.notify(`Patched ${this.getVehicleLabel(v.kind)} (+42% Hull & Tire/Track service).`, 'good');
    this.pushHudSnapshot();
    return true;
  }

  private syncVehiclesWithCarriers() {
    const validCarrierIndices = new Set<number>();
    for (let i = 0; i < this.state.carCount; i++) {
      const ct = this.state.carTypes[i];
      if (ct === 'garage_civilian' || ct === 'garage_military') {
        validCarrierIndices.add(i);
        const existing = this.vehicles.find((v) => v.carrierCarIndex === i);
        if (!existing) {
          const kind: VehicleKind = ct === 'garage_military' ? 'mil_tank' : 'civ_car';
          const sp = this.getVehicleSpecs(kind);
          const mesh = buildGroundVehicleMesh(kind, this.textures);
          const cz = getCarCenterZ(i);
          mesh.group.position.set(0, CAR_DECK_Y, cz);
          this.scene.add(mesh.group);
          this.vehicles.push({
            id: `veh_${i}_${Date.now()}`,
            kind,
            carrierCarIndex: i,
            mode: 'stowed',
            x: 0,
            y: CAR_DECK_Y,
            z: cz,
            yaw: 0,
            speed: 0,
            turretYaw: 0,
            hp: sp.maxHp,
            maxHp: sp.maxHp,
            fuel: sp.maxFuel,
            maxFuel: sp.maxFuel,
            ammo: sp.maxAmmo,
            maxAmmo: sp.maxAmmo,
            fireCd: 0,
            maxFireCd: kind === 'mil_tank' ? 2.6 : 1.2,
            terrainDrag: 'DECK',
            barrelRecoil: 0,
            steerVis: 0,
            prevSpeed: 0,
            rutTimer: 0,
            mesh,
          });
        }
      }
    }
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      if (!validCarrierIndices.has(this.vehicles[i].carrierCarIndex)) {
        this.scene.remove(this.vehicles[i].mesh.group);
        this.vehicles.splice(i, 1);
      }
    }
  }

  public toggleRamp(carIndex?: number) {
    let idx = carIndex;
    if (idx === undefined) {
      const near = this.getNearbyRampCar();
      if (near) idx = near.carIndex;
      else {
        const av = this.getActiveVehicle();
        if (av) idx = av.carrierCarIndex;
      }
    }
    if (idx === undefined) return;
    const ct = this.state.carTypes[idx];
    if (ct !== 'garage_civilian' && ct !== 'garage_military') return;
    if (this.currentSpeed > 1.2) {
      this.notify('Stop the train before lowering vehicle loading ramps!', 'warn');
      return;
    }
    if (this.deployedRamps.has(idx)) {
      this.deployedRamps.delete(idx);
      this.notify('Loading ramp retracted.', 'info');
    } else {
      this.deployedRamps.add(idx);
      this.notify('Loading ramp lowered — drive down off the left (-X) side!', 'good');
    }
    soundEngine.playBuild();
    this.pushHudSnapshot();
  }

  public swapCivilianVehicle(carIndex: number) {
    const v = this.vehicles.find((veh) => veh.carrierCarIndex === carIndex);
    if (!v || this.state.carTypes[carIndex] !== 'garage_civilian') return;
    if (v.mode !== 'stowed') {
      this.notify('Stow the current vehicle back onto the carrier first to swap!', 'warn');
      return;
    }
    const nextKind: VehicleKind = v.kind === 'civ_car' ? 'civ_bike' : 'civ_car';
    const sp = this.getVehicleSpecs(nextKind);
    this.scene.remove(v.mesh.group);
    v.kind = nextKind;
    v.hp = sp.maxHp;
    v.maxHp = sp.maxHp;
    v.fuel = sp.maxFuel;
    v.maxFuel = sp.maxFuel;
    v.ammo = sp.maxAmmo;
    v.maxAmmo = sp.maxAmmo;
    v.mesh = buildGroundVehicleMesh(nextKind, this.textures);
    v.mesh.group.position.set(v.x, v.y, v.z);
    this.scene.add(v.mesh.group);
    soundEngine.playBuild();
    this.notify(`Swapped carrier vehicle to ${this.getVehicleLabel(nextKind)}.`, 'good');
    this.pushHudSnapshot();
  }

  private enterVehicle(v: GroundVehicleRuntime) {
    if (this.currentSpeed > 1.2) {
      this.notify('Stop the train before boarding a ground vehicle!', 'warn');
      return;
    }
    // Automatically lower the ramp if you hop into a stowed vehicle
    if (v.mode === 'stowed' && !this.deployedRamps.has(v.carrierCarIndex)) {
      this.deployedRamps.add(v.carrierCarIndex);
      this.notify(
        `Boarding ${this.getVehicleLabel(v.kind)} — lowering ramp on left side!`,
        'good',
      );
    } else {
      this.notify(`Driving ${this.getVehicleLabel(v.kind)}. [E] Exit/Stow · Drive off left ramp!`, 'good');
    }
    v.mode = 'driving';
    v.speed = 0;
    this.state.player.x = v.x;
    this.state.player.z = v.z;
    this.playerAimAngle = v.kind === 'mil_tank' ? v.turretYaw : v.yaw;
    this.playerMesh.group.visible = false;
    soundEngine.playUiClick();
    this.pushHudSnapshot();
  }

  public exitOrStowActiveVehicle() {
    const v = this.getActiveVehicle();
    if (!v) return;
    const cz = getCarCenterZ(v.carrierCarIndex);
    const backOnDeck = Math.abs(v.x) < 2.15 && Math.abs(v.z - cz) < 5.0 && v.y > CAR_DECK_Y * 0.6;
    if (backOnDeck) {
      v.mode = 'stowed';
      v.x = 0;
      v.z = cz;
      v.y = CAR_DECK_Y;
      v.yaw = 0;
      v.speed = 0;
      // Top off vehicle fuel & 75mm ammo from train stores when stowed back on carrier deck!
      if (v.fuel < v.maxFuel) {
        const free = this.sandboxMode && this.sandboxInfiniteResources;
        if (free) {
          v.fuel = v.maxFuel;
        } else if (this.state.fuel > 1) {
          const take = Math.min(v.maxFuel - v.fuel, this.state.fuel * 0.5);
          this.state.fuel = Math.max(0.5, this.state.fuel - take * 0.35);
          v.fuel = Math.min(v.maxFuel, v.fuel + take);
        }
      }
      if (v.maxAmmo > 0 && v.ammo < v.maxAmmo) {
        const free = this.sandboxMode && this.sandboxInfiniteResources;
        if (free) {
          v.ammo = v.maxAmmo;
        } else {
          const avail = this.state.inventory.ammo || 0;
          const load = Math.min(v.maxAmmo - v.ammo, Math.floor(avail / 2));
          if (load > 0) {
            this.state.inventory.ammo = avail - load * 2;
            v.ammo += load;
          }
        }
      }
      this.state.player.x = 0.85;
      this.state.player.z = cz + 2.8;
      this.notify(`${this.getVehicleLabel(v.kind)} stowed, refueled & rearmed on carrier deck.`, 'good');
    } else {
      v.mode = 'parked';
      v.speed = 0;
      this.state.player.x = THREE.MathUtils.clamp(v.x + 2.1, -110, 110);
      this.state.player.z = THREE.MathUtils.clamp(v.z, -160, 110);
      this.notify(`Exited ${this.getVehicleLabel(v.kind)}. Press [E] nearby to re-enter.`, 'info');
    }
    this.playerMesh.group.visible = true;
    soundEngine.playUiClick();
    this.pushHudSnapshot();
  }

  private getNearbyRampCar(): {
    carIndex: number;
    carType: 'garage_civilian' | 'garage_military';
    deployed: boolean;
    civKind?: 'civ_bike' | 'civ_car';
  } | null {
    const p = this.state.player;
    for (let i = 0; i < this.state.carCount; i++) {
      const ct = this.state.carTypes[i];
      if (ct === 'garage_civilian' || ct === 'garage_military') {
        const cz = getCarCenterZ(i);
        if (Math.hypot(p.x, p.z - cz) < 7.8) {
          const v = this.vehicles.find((veh) => veh.carrierCarIndex === i);
          return {
            carIndex: i,
            carType: ct,
            deployed: this.deployedRamps.has(i),
            civKind: ct === 'garage_civilian' && v && (v.kind === 'civ_bike' || v.kind === 'civ_car') ? v.kind : undefined,
          };
        }
      }
    }
    return null;
  }

  private getNearbyDerelictCar(): DerelictCarRuntime | null {
    const p = this.state.player;
    for (const d of this.derelictCars) {
      if (!d.salvaged && Math.hypot(d.x - p.x, d.z - p.z) < 11.5) return d;
    }
    return null;
  }

  public attemptCraneSalvageDerelict(target?: DerelictCarRuntime) {
    const d = target || this.getNearbyDerelictCar();
    if (!d || d.salvaged) return;
    if (this.craneRecovery) return;
    const freeBypass = this.sandboxMode && this.sandboxInfiniteResources;
    if (!this.hasRailwayCrane() && !freeBypass) {
      this.notify(
        'Derelict railcar is far too heavy to lift by hand! Attach a Railway Crane Car in Engine Bay.',
        'danger',
      );
      return;
    }
    if (freeBypass) {
      this.completeCarSalvage(d.carType, 'derelict', d.id);
      return;
    }
    this.state.throttle = 0;
    this.brakeEngaged = true;
    const staffing = this.getCrewStaffing();
    this.craneRecovery = {
      source: 'derelict',
      derelictId: d.id,
      carType: d.carType,
      targetX: d.x,
      targetZ: d.z,
      elapsed: 0,
      duration: Math.max(2.2, 5.2 / staffing.craneSpeedMult),
    };
    soundEngine.playBuild();
    this.notify(`Crane outriggers locked — lifting ${CAR_TYPE_DEFS[d.carType].name}...`, 'info');
    this.pushHudSnapshot();
  }

  private completeCarSalvage(carType: CarType, source: 'bandit' | 'derelict', derelictId?: string) {
    if (source === 'derelict' && derelictId) {
      const idx = this.derelictCars.findIndex((c) => c.id === derelictId);
      if (idx >= 0) {
        this.derelictCars[idx].salvaged = true;
        this.scene.remove(this.derelictCars[idx].mesh);
        this.derelictCars.splice(idx, 1);
      }
    }
    const maxLimit = this.sandboxMode ? 10 : ERA_SPECS[this.state.era].maxCars;
    if (this.state.carCount < maxLimit) {
      this.syncCarTypesArray();
      this.state.carTypes.push(carType);
      this.state.carCount = this.state.carTypes.length;
      this.rebuildTrainMeshes();
      soundEngine.playBuild();
      this.notify(
        `Crane hoisted & coupled ${CAR_TYPE_DEFS[carType].name}! Train now has ${this.state.carCount} cars.`,
        'good',
      );
    } else {
      this.addItem('scrap', 30);
      this.addItem('electronics', 6);
      this.addItem('ammo', 12);
      soundEngine.playBuild();
      this.notify(
        'Consist at max capacity — crane broke down railcar (+30 Scrap, +6 Electronics, +12 Ammo)!',
        'good',
      );
    }
    if (source === 'bandit') {
      this.endParallelEncounter('Raider car recovered by Railway Crane.');
    }
    this.pushHudSnapshot();
  }

  private updateCraneRecovery(dt: number) {
    const rec = this.craneRecovery;
    const craneIdx = (this.state.carTypes || []).indexOf('railway_crane');
    const craneObj = craneIdx >= 0 ? this.carObjs[craneIdx] : undefined;
    const turret = craneObj?.group.userData.craneTurret as THREE.Group | undefined;
    const boom = craneObj?.group.userData.craneBoom as THREE.Group | undefined;
    const cable = craneObj?.group.userData.craneCable as THREE.Group | undefined;
    const outriggers = craneObj?.group.userData.craneOutriggers as THREE.Group[] | undefined;

    if (!rec) {
      // Smoothly stow crane boom & outriggers when idle
      if (turret) turret.rotation.y = THREE.MathUtils.damp(turret.rotation.y, 0, 2.2, dt);
      if (boom) boom.rotation.x = THREE.MathUtils.damp(boom.rotation.x, -0.58, 2.2, dt);
      if (cable) cable.rotation.x = THREE.MathUtils.damp(cable.rotation.x, 0.58, 2.2, dt);
      if (outriggers) {
        outriggers.forEach((rig) => {
          const sx = rig.position.x >= 0 ? 1 : -1;
          rig.position.x = THREE.MathUtils.damp(rig.position.x, sx * 1.25, 3, dt);
          rig.position.y = THREE.MathUtils.damp(rig.position.y, CAR_DECK_Y + 0.24, 3, dt);
        });
      }
      return;
    }

    rec.elapsed += dt;
    const f = Math.min(1, rec.elapsed / rec.duration);
    if (craneIdx >= 0 && turret && boom && cable && outriggers) {
      const cz = getCarCenterZ(craneIdx);
      const targetAngle = Math.atan2(rec.targetX, rec.targetZ - cz);
      const liftPhase = f < 0.72 ? targetAngle : 0;
      turret.rotation.y = THREE.MathUtils.damp(turret.rotation.y, liftPhase, 3.5, dt);
      const boomAngle = f < 0.45 ? -0.22 : -0.55;
      boom.rotation.x = THREE.MathUtils.damp(boom.rotation.x, boomAngle, 3.0, dt);
      cable.rotation.x = -boom.rotation.x;
      outriggers.forEach((rig) => {
        const sx = rig.position.x >= 0 ? 1 : -1;
        rig.position.x = THREE.MathUtils.damp(rig.position.x, sx * 2.18, 4.5, dt);
        rig.position.y = THREE.MathUtils.damp(rig.position.y, CAR_DECK_Y - 0.02, 4.5, dt);
      });
    }

    this.craneSparkTimer -= dt;
    if (this.craneSparkTimer <= 0) {
      this.craneSparkTimer = 0.22;
      this.spawnParticles(rec.targetX, 1.8, rec.targetZ, 0xfbbf24, 4, 3.5);
    }

    if (rec.elapsed >= rec.duration) {
      const { carType, source, derelictId } = rec;
      this.craneRecovery = null;
      this.completeCarSalvage(carType, source, derelictId);
    }
  }

  private updateVehiclesAndRamps(dt: number) {
    // Auto-retract ramps when train starts rolling
    if (this.currentSpeed > 1.5 && this.deployedRamps.size > 0) {
      this.deployedRamps.clear();
      this.notify('Loading ramps auto-retracted for departure.', 'info');
    }

    // Animate folding two-panel steel ramps on all carrier cars
    for (let i = 0; i < this.carObjs.length; i++) {
      const ud = this.carObjs[i].group.userData;
      const pivot = ud.rampPivot as THREE.Group | undefined;
      const tipPivot = ud.rampTipPivot as THREE.Group | undefined;
      const guideMat = ud.rampGuideMat as THREE.MeshBasicMaterial | undefined;
      if (!pivot || !tipPivot) continue;
      const target = this.deployedRamps.has(i) ? 1 : 0;
      const prev = typeof ud.rampDeployed === 'number' ? ud.rampDeployed : 0;
      const cur = THREE.MathUtils.damp(prev, target, 4.5, dt);
      ud.rampDeployed = cur;
      pivot.rotation.z = THREE.MathUtils.lerp(-1.52, 0.244, cur);
      tipPivot.rotation.z = THREE.MathUtils.lerp(Math.PI - 0.12, 0, cur);
      if (guideMat) {
        guideMat.opacity = cur > 0.45 ? (0.48 + Math.sin(performance.now() * 0.008) * 0.18) * cur : 0;
      }
    }

    // Update all vehicle physics & meshes
    for (const v of this.vehicles) {
      v.fireCd = Math.max(0, v.fireCd - dt);
      const cz = getCarCenterZ(v.carrierCarIndex);
      if (v.mode === 'stowed') {
        v.x = 0;
        v.z = cz;
        v.y = CAR_DECK_Y;
        v.yaw = 0;
        v.speed = 0;
      } else if (v.mode === 'driving') {
        const sp = this.getVehicleSpecs(v.kind);
        let throttleIn = 0;
        let steerIn = 0;
        if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) throttleIn += 1;
        if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) throttleIn -= 1;
        if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) steerIn -= 1;
        if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) steerIn += 1;

        if (Math.hypot(this.virtualMoveX, this.virtualMoveY) > 0.12) {
          throttleIn = THREE.MathUtils.clamp(this.virtualMoveY, -1, 1);
          steerIn = THREE.MathUtils.clamp(this.virtualMoveX, -1, 1);
        }

        // Individual vehicle fuel drain while moving off-deck
        const free = this.sandboxMode && this.sandboxInfiniteResources;
        if (free) {
          v.fuel = v.maxFuel;
          if (v.maxAmmo > 0) v.ammo = v.maxAmmo;
        }
        const onCarrierDeck = v.y > CAR_DECK_Y * 0.6 && Math.abs(v.x) < 2.6 && Math.abs(v.z - cz) < 5.4;
        if (!free && !onCarrierDeck && Math.abs(throttleIn) > 0.08 && v.fuel > 0) {
          v.fuel = Math.max(0, v.fuel - sp.fuelBurn * Math.abs(throttleIn) * dt);
          if (v.fuel <= 0.05 && !this.tankLowFuelWarned) {
            this.tankLowFuelWarned = true;
            this.notify(`${this.getVehicleLabel(v.kind)} out of fuel! Limp back to the train carrier to refuel!`, 'danger');
          }
        } else if (v.fuel > 2) {
          this.tankLowFuelWarned = false;
        }

        // Off-track weather terrain drag (tanks handle mud & snow far better than tires!)
        let dragMult = 1.0;
        let dragLabel: 'CLEAR' | 'MUD' | 'SNOW' | 'DECK' = onCarrierDeck ? 'DECK' : 'CLEAR';
        if (!onCarrierDeck) {
          if (this.state.weather === 'rain') {
            dragLabel = 'MUD';
            dragMult = v.kind === 'mil_tank' ? 0.92 : 0.74;
          } else if (this.state.weather === 'blizzard') {
            dragLabel = 'SNOW';
            dragMult = v.kind === 'mil_tank' ? 0.85 : 0.62;
          }
        }
        v.terrainDrag = dragLabel;

        // Damaged tires/tracks slow top speed & add slight wobble
        const dmgMult = v.hp < v.maxHp * 0.55 ? 0.68 : 1.0;
        const fuelMult = v.fuel <= 0.05 ? 0.24 : 1.0;
        const effMult = dragMult * dmgMult * fuelMult;

        const targetSpd =
          throttleIn >= 0 ? throttleIn * sp.maxSpeed * effMult : throttleIn * sp.reverseSpeed * effMult;
        v.speed = THREE.MathUtils.damp(v.speed, targetSpd, throttleIn === 0 ? 4.5 : 3.0, dt);

        // Mild snow drift / damaged tire pull
        const wobble = v.hp < v.maxHp * 0.55 ? Math.sin(performance.now() * 0.012) * 0.16 : 0;
        const snowSlip = dragLabel === 'SNOW' && v.kind !== 'mil_tank' ? 0.78 : 1.0;
        if (Math.abs(v.speed) > 0.25 && Math.abs(steerIn) > 0.05) {
          const dir = v.speed >= 0 ? 1 : -1;
          v.yaw -= (steerIn * snowSlip + wobble) * sp.turnRate * dir * Math.min(1, Math.abs(v.speed) / 3.5) * dt;
        } else if (v.kind === 'mil_tank' && Math.abs(steerIn) > 0.05 && Math.abs(throttleIn) < 0.1) {
          // Neutral-steer tank in place!
          v.yaw -= steerIn * sp.turnRate * 0.75 * dt;
        }

        let nx = v.x + Math.sin(v.yaw) * v.speed * dt;
        let nz = v.z + Math.cos(v.yaw) * v.speed * dt;
        const backLimit = getCarCenterZ(this.state.carCount - 1) - CAR_LENGTH / 2;
        nx = THREE.MathUtils.clamp(nx, -108, 108);
        nz = THREE.MathUtils.clamp(nz, backLimit - 92, 108);

        const rampOpen = this.deployedRamps.has(v.carrierCarIndex);
        const inRampLaneZ = Math.abs(nz - cz) < 2.4;
        const wasOnDeck = v.y > CAR_DECK_Y * 0.55 && Math.abs(v.x) < 2.8 && Math.abs(v.z - cz) < 5.4;

        // Ramp & carrier-deck elevation math (-X side ramp: x = -2.4 top -> x = -6.1 bottom)
        let targetY = 0;
        let pitch = 0;
        if (Math.abs(nx) < 2.5 && Math.abs(nz - cz) < 5.3 && (wasOnDeck || (rampOpen && inRampLaneZ && v.y > 0.18))) {
          targetY = CAR_DECK_Y;
          // Keep vehicle inside fixed +X guardrail and front/rear end walls
          nx = Math.min(1.1, nx);
          nz = THREE.MathUtils.clamp(nz, cz - 3.9, cz + 3.9);
          if (!rampOpen) {
            nx = Math.max(-1.1, nx);
          }
        } else if (rampOpen && inRampLaneZ && nx <= -2.4 && nx >= -6.15 && (wasOnDeck || v.y > 0.04 || nx > -6.05)) {
          const t = THREE.MathUtils.clamp((-2.4 - nx) / 3.75, 0, 1);
          targetY = CAR_DECK_Y * (1 - t);
          pitch = 0.244 * Math.sin(v.yaw); // tilt naturally nose-down facing -X, nose-up facing +X
        } else {
          // On ground: prevent driving through solid train sides/loco
          if (Math.abs(nx) < 3.6 && nz > backLimit - 1.5 && nz < 10.5) {
            nx = v.x < 0 ? Math.min(nx, -3.65) : Math.max(nx, 3.65);
            v.speed *= 0.2;
          }
        }

        v.x = nx;
        v.z = nz;
        v.y = THREE.MathUtils.damp(v.y, targetY, 16, dt);
        v.mesh.group.rotation.x = THREE.MathUtils.damp(v.mesh.group.rotation.x, pitch, 10, dt);

        // Update player anchor to vehicle so camera, fog, LOS & enemy aggro follow seamlessly
        this.state.player.x = v.x;
        this.state.player.z = v.z;

        // Wheel spin
        for (const w of v.mesh.wheels) {
          w.rotation.x += (v.speed / 0.36) * dt;
        }

        // Dynamic body lean/roll, nose dip, tank antenna sway & barrel recoil recovery
        const accel = (v.speed - (v.prevSpeed ?? v.speed)) / Math.max(dt, 0.001);
        v.prevSpeed = v.speed;
        v.steerVis = THREE.MathUtils.damp(v.steerVis ?? 0, steerIn, 7.5, dt);
        if (v.mesh.bodyGroup) {
          const speedRatio = Math.min(1, Math.abs(v.speed) / Math.max(4, sp.maxSpeed * 0.65));
          if (v.kind === 'civ_bike') {
            v.mesh.bodyGroup.rotation.z = THREE.MathUtils.damp(
              v.mesh.bodyGroup.rotation.z,
              -v.steerVis * 0.32 * speedRatio * (v.speed >= 0 ? 1 : -1),
              8.0,
              dt,
            );
          } else if (v.kind === 'civ_car') {
            v.mesh.bodyGroup.rotation.z = THREE.MathUtils.damp(
              v.mesh.bodyGroup.rotation.z,
              -v.steerVis * 0.085 * speedRatio,
              7.5,
              dt,
            );
            const targetDip = THREE.MathUtils.clamp(-accel * 0.0065, -0.07, 0.07);
            v.mesh.bodyGroup.rotation.x = THREE.MathUtils.damp(
              v.mesh.bodyGroup.rotation.x,
              targetDip,
              8.5,
              dt,
            );
          } else if (v.kind === 'mil_tank') {
            const pitchDip = THREE.MathUtils.clamp(-accel * 0.004, -0.045, 0.045);
            v.mesh.bodyGroup.rotation.x = THREE.MathUtils.damp(
              v.mesh.bodyGroup.rotation.x,
              pitchDip,
              6.5,
              dt,
            );
          }
        }
        if (v.mesh.antenna) {
          const recoilKick = (v.barrelRecoil ?? 0) * 0.65;
          const sway = Math.sin(performance.now() * 0.009 + v.x) * 0.06 * Math.min(1, Math.abs(v.speed) / 4);
          v.mesh.antenna.rotation.x = THREE.MathUtils.damp(
            v.mesh.antenna.rotation.x,
            -v.speed * 0.026 - recoilKick + sway,
            7.0,
            dt,
          );
          v.mesh.antenna.rotation.z = THREE.MathUtils.damp(
            v.mesh.antenna.rotation.z,
            v.steerVis * 0.14 + sway * 0.6,
            6.5,
            dt,
          );
        }

        // Spawn fading tire / tank-tread rut decals behind moving off-deck vehicles
        if (!onCarrierDeck && Math.abs(v.speed) > 1.4 && v.y < 0.2) {
          v.rutTimer = (v.rutTimer ?? 0) - dt;
          if (v.rutTimer <= 0) {
            v.rutTimer = Math.max(0.08, 0.55 / Math.abs(v.speed));
            const baseOpacity =
              dragLabel === 'MUD' ? 0.58 : dragLabel === 'SNOW' ? 0.62 : 0.34;
            const rutMat = new THREE.MeshBasicMaterial({
              map: this.textures.tireRut,
              color: dragLabel === 'SNOW' ? 0x64748b : 0x261c14,
              transparent: true,
              opacity: baseOpacity,
              depthWrite: false,
            });
            const rutMesh = new THREE.Mesh(this.tireRutGeo, rutMat);
            const widthScale = v.kind === 'mil_tank' ? 1.45 : v.kind === 'civ_bike' ? 0.35 : 1.0;
            rutMesh.scale.set(widthScale, 1, 1);
            rutMesh.rotation.x = -Math.PI / 2;
            rutMesh.rotation.z = v.yaw;
            rutMesh.position.set(v.x, 0.018, v.z);
            this.scene.add(rutMesh);
            this.tireRuts.push({ mesh: rutMesh, mat: rutMat, life: 16, maxLife: 16 });
            if (this.tireRuts.length > 90) {
              const oldest = this.tireRuts.shift()!;
              this.scene.remove(oldest.mesh);
              oldest.mat.dispose();
            }
          }
        }

        // Roadkill / armor ramming against zombies
        if (Math.abs(v.speed) > 3.2) {
          for (let ei = this.enemies.length - 1; ei >= 0; ei--) {
            const e = this.enemies[ei];
            if (Math.hypot(e.x - v.x, e.z - v.z) < sp.radius + 0.65) {
              const ramDmg = v.kind === 'mil_tank' ? 120 : v.kind === 'civ_car' ? 58 : 24;
              const kx = Math.sin(v.yaw) * 2.2;
              const kz = Math.cos(v.yaw) * 2.2;
              this.damageEnemy(e, ramDmg, kx, kz, v.kind === 'mil_tank');
              this.spawnParticles(e.x, 0.8, e.z, 0x991b1b, 6, 3.2);
              this.camShake = Math.max(this.camShake, 0.22);
              // Realistic ramming wear on bumpers/tires (tanks shrug it off!)
              if (v.kind !== 'mil_tank') {
                v.hp = Math.max(10, v.hp - (v.kind === 'civ_bike' ? 9 : 4));
              }
            }
          }
        }

        // Tank turret aim & 75mm cannon firing
        if (v.kind === 'mil_tank' && v.mesh.turret) {
          if (this.virtualAimActive) {
            v.turretYaw = this.virtualAimAngle;
          } else if (this.usingMouseAim) {
            _aimPlane.constant = -(v.y + 1.4);
            this.raycaster.setFromCamera(this.pointerNdc, this.camera);
            if (this.raycaster.ray.intersectPlane(_aimPlane, _vec3A)) {
              v.turretYaw = Math.atan2(_vec3A.x - v.x, _vec3A.z - v.z);
            }
          } else {
            v.turretYaw = v.yaw;
          }
          v.mesh.turret.rotation.y = v.turretYaw - v.yaw;

          if ((this.pointerDown || this.heldKeys.has('Space') || this.virtualFire) && v.fireCd <= 0) {
            this.fireTankCannon(v);
          }
          this.playerAimAngle = v.turretYaw;
        } else {
          this.playerAimAngle = v.yaw;
          if ((this.heldKeys.has('Space') || this.virtualFire) && v.fireCd <= 0) {
            v.fireCd = 1.2;
            soundEngine.playHorn('diesel');
          }
        }
      }

      // Recover tank cannon barrel recoil smoothly even when parked
      if (v.mesh.barrelGroup) {
        v.barrelRecoil = THREE.MathUtils.damp(v.barrelRecoil ?? 0, 0, 7.2, dt);
        v.mesh.barrelGroup.position.z = 0.75 - v.barrelRecoil;
      }

      v.mesh.group.position.set(v.x, v.y, v.z);
      v.mesh.group.rotation.y = v.yaw;
    }

    // Fade out old tire/tread rut decals smoothly
    for (let i = this.tireRuts.length - 1; i >= 0; i--) {
      const rut = this.tireRuts[i];
      rut.life -= dt;
      if (rut.life <= 0) {
        this.scene.remove(rut.mesh);
        rut.mat.dispose();
        this.tireRuts.splice(i, 1);
      } else if (rut.life < 4) {
        rut.mat.opacity *= Math.max(0, 1 - dt * 0.85);
      }
    }
  }

  private fireTankCannon(v: GroundVehicleRuntime) {
    const free = this.sandboxMode && this.sandboxInfiniteResources;
    if (!free && v.ammo <= 0) {
      soundEngine.playAlert(false);
      this.notify('Tank out of 75mm HE shells! Return to carrier deck to rearm from train ammo.', 'warn');
      v.fireCd = 0.8;
      return;
    }
    if (!free) v.ammo = Math.max(0, v.ammo - 1);
    const staffing = this.getCrewStaffing();
    v.maxFireCd = Math.max(1.25, 2.65 / staffing.reloadSpeedMult);
    v.fireCd = v.maxFireCd;

    const muzzleX = v.x + Math.sin(v.turretYaw) * 3.2;
    const muzzleZ = v.z + Math.cos(v.turretYaw) * 3.2;
    const muzzleY = v.y + 1.55;
    this.soundNoiseLevel = Math.min(100, this.soundNoiseLevel + 44);
    this.camShake = Math.max(this.camShake, 0.35);
    v.barrelRecoil = 0.44;
    this.triggerMuzzleFlash(muzzleX, muzzleY, muzzleZ, 22, 0xffaa44);
    this.spawnParticles(muzzleX, muzzleY, muzzleZ, 0xfbbf24, 10, 4.5);
    soundEngine.playCannon75mm();

    // Firing the 75mm tank cannon while still parked on the carrier flatcar rocks the railcar hard!
    if (v.y > CAR_DECK_Y * 0.6 && Math.abs(v.x) < 2.6) {
      const lateral = Math.sin(v.turretYaw);
      this.applyCarRecoil(v.carrierCarIndex, lateral * 0.34, -Math.cos(v.turretYaw) * 0.08);
      this.trainRecoilX = -lateral * 0.32;
      this.camShake = Math.max(this.camShake, 0.55);
      this.spawnParticles(v.x, v.y + 0.1, v.z, 0xfbbf24, 8, 3.0);
      this.tankDeckWarnCd -= 1;
      if (Math.abs(lateral) > 0.65 && this.tankDeckWarnCd <= 0) {
        this.tankDeckWarnCd = 3;
        this.notify('Heavy 75mm recoil rocking the carrier flatcar! Drive down the ramp to brace on ground.', 'warn');
      }
    }

    // Direct high-explosive shell impact along aim vector up to 42m
    const dx = Math.sin(v.turretYaw);
    const dz = Math.cos(v.turretYaw);
    let tx = muzzleX + dx * 30;
    let tz = muzzleZ + dz * 30;
    if (this.usingMouseAim && !this.virtualAimActive) {
      _aimPlane.constant = -0.2;
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(_aimPlane, _vec3A)) {
        const d = Math.min(42, Math.hypot(_vec3A.x - v.x, _vec3A.z - v.z));
        tx = v.x + dx * d;
        tz = v.z + dz * d;
      }
    }
    const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
    mesh.position.set(muzzleX, muzzleY, muzzleZ);
    this.scene.add(mesh);
    this.artilleryShells.push({
      sx: muzzleX,
      sy: muzzleY,
      sz: muzzleZ,
      tx,
      tz,
      t: 0,
      duration: Math.max(0.22, Math.hypot(tx - muzzleX, tz - muzzleZ) / 46),
      apex: 1.4,
      radius: 6.2,
      damage: 135,
      isFlare: false,
      mesh,
    });
  }

  private spawnDerelictCar(zPos = 68) {
    if (this.derelictCars.length >= 2) return;
    const side = Math.random() < 0.5 ? -10.5 : PARALLEL_TRACK_X + 6.5;
    const pool: CarType[] = ['enclosed', 'flatcar', 'tank', 'greenhouse', 'battle_50mm', 'battle_75mm'];
    const carType = pool[Math.floor(Math.random() * pool.length)];
    const mesh = buildDerelictRailcarMesh(carType, this.textures);
    mesh.position.set(side, 0, zPos);
    this.scene.add(mesh);
    this.derelictCars.push({
      id: `der_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      carType,
      x: side,
      z: zPos,
      salvaged: false,
      mesh,
    });
  }

  private spawnMilitaryBase(xPos: number, zPos: number) {
    if (this.militaryBases.length >= 2) return;
    const built = buildMilitaryBaseMesh(this.textures);
    built.group.position.set(xPos, 0, zPos);
    if (xPos > 0) built.group.rotation.y = Math.PI; // entrance faces tracks!
    this.scene.add(built.group);
    const base: MilitaryBaseRuntime = {
      id: `mil_${Date.now()}`,
      x: xPos,
      z: zPos,
      hp: 340,
      maxHp: 340,
      destroyed: false,
      turretCd: 2.0,
      group: built.group,
      turretHead: built.turretHead,
      radarDish: built.radarDish,
    };
    this.militaryBases.push(base);

    // High-value military loot crates inside compound
    const crateConfigs: Array<{ ox: number; oz: number; loot: Partial<Record<ItemId, number>> }> = [
      { ox: 2.2, oz: -2.0, loot: { ammo: 26, artillery_shell: 3, scrap: 16 } },
      { ox: 2.0, oz: 2.8, loot: { electronics: 6, diesel_fuel: 8, medkit: 2 } },
      { ox: -3.2, oz: 4.5, loot: { scrap: 24, ration: 3, ...((this.state.inventory.rifle || 0) === 0 ? { rifle: 1 } : { ammo: 20 }) } },
    ];
    crateConfigs.forEach((cfg, idx) => {
      const m = buildScavengeNodeMesh('crate', this.textures);
      const wx = xPos + (xPos > 0 ? -cfg.ox : cfg.ox);
      const wz = zPos + cfg.oz;
      m.position.set(wx, 0, wz);
      this.scene.add(m);
      this.scavengeNodes.push({
        id: `mil_loot_${Date.now()}_${idx}`,
        kind: 'crate',
        x: wx,
        z: wz,
        loot: cfg.loot,
        mesh: m,
        collected: false,
      });
    });

    // Spawn 2 armored guards at base perimeter
    for (let i = 0; i < 2; i++) {
      const gx = xPos + (Math.random() - 0.5) * 10;
      const gz = zPos + (Math.random() - 0.5) * 10;
      const gMesh = buildCharacterMesh({
        kind: 'bandit',
        contactShadowTexture: this.textures.contactShadow,
      });
      gMesh.group.position.set(gx, 0, gz);
      this.scene.add(gMesh.group);
      this.enemies.push({
        id: `mil_g_${Date.now()}_${i}`,
        kind: 'bandit',
        variant: 'bandit',
        hp: 75,
        maxHp: 75,
        speed: 2.5,
        damage: 14,
        x: gx,
        y: 0,
        z: gz,
        vy: 0,
        attackCd: 1.0,
        fenceZapCd: 0,
        hitFlash: 0,
        onPlayerTrain: false,
        onParallelTrain: false,
        mesh: gMesh,
      });
    }
  }

  private updateDerelictCarsAndBases(dt: number) {
    // Spawn & scroll derelict trackside railcars
    if (this.currentSpeed > 1.2) {
      this.derelictSpawnTimer -= dt;
      if (this.derelictSpawnTimer <= 0 && this.derelictCars.length < 2) {
        this.derelictSpawnTimer = 46 + Math.random() * 24;
        this.spawnDerelictCar(76);
        this.notify('Spotter: Derelict railcar sighted ahead beside the tracks!', 'info');
      }
      for (let i = this.derelictCars.length - 1; i >= 0; i--) {
        const d = this.derelictCars[i];
        d.z -= this.currentSpeed * dt;
        d.mesh.position.z = d.z;
        if (d.z < -120) {
          this.scene.remove(d.mesh);
          this.derelictCars.splice(i, 1);
        }
      }

      // Spawn & scroll off-track fortified military bases
      this.militaryBaseSpawnTimer -= dt;
      if (this.militaryBaseSpawnTimer <= 0 && this.militaryBases.length < 2) {
        this.militaryBaseSpawnTimer = 54 + Math.random() * 30;
        const side = Math.random() < 0.5 ? -1 : 1;
        this.spawnMilitaryBase(side * (44 + Math.random() * 22), 82);
        this.notify('Long-range radar: Military Base detected off-track! Stop & deploy a vehicle.', 'warn');
      }
      for (let i = this.militaryBases.length - 1; i >= 0; i--) {
        const b = this.militaryBases[i];
        b.z -= this.currentSpeed * dt;
        b.group.position.z = b.z;
        if (b.z < -130) {
          this.scene.remove(b.group);
          this.militaryBases.splice(i, 1);
        }
      }
    }

    // Military base spinning radar dish & watchtower turret engagement
    const px = this.state.player.x;
    const pz = this.state.player.z;
    for (const b of this.militaryBases) {
      if (b.destroyed) {
        if (b.radarDish) b.radarDish.rotation.z = 0.35;
        continue;
      }
      if (b.radarDish) {
        b.radarDish.rotation.y += dt * 1.15;
      }
      const dist = Math.hypot(px - b.x, pz - b.z);
      if (dist < 32) {
        b.turretHead.rotation.y = Math.atan2(px - b.x, pz - b.z) - b.group.rotation.y;
        b.turretCd -= dt;
        if (b.turretCd <= 0) {
          b.turretCd = 2.6;
          const dx = px - b.x;
          const dz = pz - b.z;
          const len = Math.hypot(dx, dz) || 1;
          this.spawnProjectile(b.x, 4.1, b.z, (dx / len) * 26, (dz / len) * 26, 10, true);
          this.spawnParticles(b.x, 4.1, b.z, 0xf59e0b, 4, 2.5);
        }
      }
    }
  }

  private getNearbyServiceStop(): ServiceStopRuntime | null {
    const p = this.state.player;
    for (const s of this.serviceStops) {
      if (Math.abs(s.z - p.z) < 8.5 && Math.abs(p.x - -2.2) < 6.8) {
        return s;
      }
    }
    return null;
  }

  private useServiceStop(stop: ServiceStopRuntime) {
    if (stop.used) {
      this.notify(`${SERVICE_STOP_INFO[stop.kind].label} reserves are already depleted.`, 'info');
      return;
    }
    stop.used = true;
    soundEngine.playBuild();
    if (stop.kind === 'water_tower') {
      const gained = Math.min(45, this.state.maxWater - this.state.water);
      this.state.water = Math.min(this.state.maxWater, this.state.water + 45);
      this.spawnParticles(-2.5, 2.6, stop.z, 0x38bdf8, 12, 3.0);
      this.notify(`Pumped +${Math.round(gained || 45)} Boiler Water from Trackside Water Tower!`, 'good');
    } else if (stop.kind === 'fuel_crane') {
      this.state.fuel = Math.min(this.state.maxFuel, this.state.fuel + 28);
      this.spawnParticles(-2.5, 2.4, stop.z, 0xf59e0b, 10, 2.8);
      this.notify(`Loaded +28 ${ERA_SPECS[this.state.era].fuelName} from Coaling & Fuel Crane!`, 'good');
    } else {
      const staffing = this.getCrewStaffing();
      const boost = 28 + staffing.mechanics * 8;
      this.engineCondition = Math.min(100, this.engineCondition + boost);
      this.breakdown = null;
      this.spawnParticles(-2.5, 1.4, stop.z, 0x22c55e, 10, 2.5);
      this.notify(`Serviced axles & bearings at Inspection Pit (+${boost}% Condition)!`, 'good');
    }
    this.pushHudSnapshot();
  }

  private updateServiceStopsAndSwitches(dt: number) {
    this.tankDeckWarnCd = Math.max(0, this.tankDeckWarnCd - dt);
    if (this.currentSpeed > 0.6) {
      this.serviceStopSpawnTimer -= dt;
      if (this.serviceStopSpawnTimer <= 0 && this.serviceStops.length < 2) {
        this.serviceStopSpawnTimer = 38 + Math.random() * 20;
        const pool: ServiceStopKind[] =
          this.state.era === 'steam'
            ? ['water_tower', 'water_tower', 'fuel_crane', 'maintenance_pit']
            : ['fuel_crane', 'maintenance_pit', 'water_tower'];
        const kind = pool[Math.floor(Math.random() * pool.length)];
        const mesh = buildServiceStopMesh(kind, this.textures);
        mesh.position.set(-5.8, 0, 82);
        this.scene.add(mesh);
        this.serviceStops.push({
          id: `srv_${Date.now()}`,
          kind,
          z: 82,
          used: false,
          mesh,
        });
        this.notify(`Signal ahead: ${SERVICE_STOP_INFO[kind].label} coming up on the left!`, 'info');
      }

      // Railroad turnout switches along the corridor for authentic rail-network feel
      this.trackSwitchSpawnTimer -= dt;
      if (this.trackSwitchSpawnTimer <= 0 && this.trackSwitches.length < 2) {
        this.trackSwitchSpawnTimer = 34 + Math.random() * 22;
        const sw = buildTrackSwitchMesh();
        sw.position.set(0, 0, 86);
        this.scene.add(sw);
        this.trackSwitches.push(sw);
      }

      for (let i = this.serviceStops.length - 1; i >= 0; i--) {
        const s = this.serviceStops[i];
        s.z -= this.currentSpeed * dt;
        s.mesh.position.z = s.z;
        if (s.z < -125) {
          this.scene.remove(s.mesh);
          this.serviceStops.splice(i, 1);
        }
      }
      for (let i = this.trackSwitches.length - 1; i >= 0; i--) {
        const sw = this.trackSwitches[i];
        sw.position.z -= this.currentSpeed * dt;
        if (sw.position.z < -125) {
          this.scene.remove(sw);
          this.trackSwitches.splice(i, 1);
        }
      }
    }
  }

  private computeTrainCompass(): { visible: boolean; distanceM: number; angleDeg: number } | null {
    const dx = 0 - this.state.player.x;
    const dz = LOCO_Z - this.state.player.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 15) return null;
    // Project train direction into camera XZ screen axes
    const fx = -Math.sin(this.camYaw);
    const fz = -Math.cos(this.camYaw);
    const rx = Math.cos(this.camYaw);
    const rz = -Math.sin(this.camYaw);
    const screenX = dx * rx + dz * rz;
    const screenY = -(dx * fx + dz * fz); // up = negative CSS Y
    const angleDeg = (Math.atan2(screenY, screenX) * 180) / Math.PI + 90;
    return {
      visible: true,
      distanceM: Math.round(dist),
      angleDeg,
    };
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('pointerup', this.onPointerUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('touchstart', this.onTouchStart);
    dom.removeEventListener('touchmove', this.onTouchMove);
    dom.removeEventListener('touchend', this.onTouchEnd);
    dom.removeEventListener('contextmenu', this.onContextMenu);

    for (const tile of this.buildGridTiles) {
      tile.mat.dispose();
    }
    this.buildGridGeo.dispose();
    this.aimLineMesh?.geometry.dispose();
    this.aimLineMat?.dispose();
    this.aimSpreadMat?.dispose();
    this.aimTipDot?.geometry.dispose();
    this.aimTipMat?.dispose();
    this.visionVeilMesh?.geometry.dispose();
    this.visionVeilMat?.dispose();
    this.howitzerArcLine?.geometry.dispose();
    this.howitzerArcMat?.dispose();
    this.howitzerReticleMat?.dispose();
    this.shellGeo.dispose();
    this.shellMat.dispose();
    this.flareShellMat.dispose();
    this.craterGeo.dispose();
    this.hazardGeo.dispose();
    this.tireRutGeo.dispose();
    this.tireRuts.forEach((rut) => rut.mat.dispose());
    this.tireRuts = [];
    this.clearWorldChunks();
    this.envDisposables.forEach((d) => d.dispose());
    this.envDisposables = [];
    this.grenadeGeo.dispose();
    this.grenadeMat.dispose();
    this.textures.dispose();
    this.projGeo.dispose();
    this.projPlayerMat.dispose();
    this.projEnemyMat.dispose();
    this.partGeo.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.overlayCanvas && this.overlayCanvas.parentNode === this.container) {
      this.container.removeChild(this.overlayCanvas);
    }
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
