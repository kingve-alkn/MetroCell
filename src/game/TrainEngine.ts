import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  BIOME_INFO,
  BUILDING_DEFS,
  CAR_TYPE_DEFS,
  CRAFT_RECIPES,
  CREW_BARKS,
  CREW_NAMES,
  ERA_SPECS,
  ITEM_DEFS,
  OBSTACLE_INFO,
  ROUTE_NODES,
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
  buildBuildingMesh,
  buildCharacterMesh,
  buildEnemyFortificationMesh,
  buildLocomotive,
  buildParallelTrain,
  buildScavengeNodeMesh,
  buildTrackObstacleMesh,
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
  GameHudSnapshot,
  ItemId,
  MarketOffer,
  MissionGoal,
  NpcRole,
  ObstacleKind,
  PlacedBuilding,
  RouteNode,
  SaveState,
  ThrottleLevel,
  TrainEra,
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
  mesh: THREE.Mesh;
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
  private deckFloodLights: THREE.PointLight[] = [];
  private buildingGlowObjs: THREE.Object3D[] = [];
  private landmarkGlowObjs: THREE.Object3D[] = [];

  // World scrolling meshes
  private groundMesh!: THREE.Mesh;
  private sleepersMesh!: THREE.InstancedMesh;
  private polesMesh!: THREE.InstancedMesh;
  private treesMesh!: THREE.InstancedMesh;
  private treeCrownsMesh!: THREE.InstancedMesh;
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
  private treeData: Array<{ x: number; z: number; s: number }> = [];
  private grassData: Array<{ x: number; z: number; s: number }> = [];
  private rockData: Array<{ x: number; z: number; s: number }> = [];
  private landmarks: Array<{
    kind:
      | 'derailed_car'
      | 'bridge_ruin'
      | 'signal_gantry'
      | 'rubble_pile'
      | 'parked_train'
      | 'small_fort_workshop'
      | 'farmland'
      | 'yard_gantry';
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

  // 150mm Howitzer & Enemy Fortifications
  private howitzerAiming = false;
  private howitzerCooldown = 0;
  private howitzerRecoil = 0;
  private howitzerTargetX = 11;
  private howitzerTargetZ = 20;
  private howitzerElevDeg = 34;
  private howitzerArcLine!: THREE.Line;
  private howitzerArcPos!: THREE.BufferAttribute;
  private howitzerArcMat!: THREE.LineBasicMaterial;
  private howitzerReticleGroup!: THREE.Group;
  private howitzerReticleMat!: THREE.MeshBasicMaterial;
  private artilleryShells: ActiveArtilleryShell[] = [];
  private enemyForts: ActiveEnemyFort[] = [];
  private enemyFortSpawnTimer = 26;

  // Entities
  private playerMesh!: ArticulatedCharacter;
  private crewRuntimes: CrewRuntime[] = [];
  private enemies: ActiveEnemy[] = [];
  private projectiles: ActiveProjectile[] = [];
  private particles: ActiveParticle[] = [];
  private scavengeNodes: ScavengeNode[] = [];

  // Shared geometries/materials for projectiles, shells & particles
  private projGeo = new THREE.SphereGeometry(0.11, 6, 6);
  private projPlayerMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  private projEnemyMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  private shellGeo = new THREE.SphereGeometry(0.24, 8, 8);
  private shellMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf97316,
    emissiveIntensity: 2.2,
    metalness: 0.7,
    roughness: 0.25,
  });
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
  private virtualAimFiring = false;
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
    this.renderer.shadowMap.type = THREE.BasicShadowMap;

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

  private initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1f2226);
    this.scene.fog = new THREE.FogExp2(0x1f2226, 0.015);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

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

    // Three-point warm/cool lighting
    this.hemiLight = new THREE.HemisphereLight(0x8fa8c8, 0x3b3127, 0.72);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffdca8, 1.85);
    this.keyLight.position.set(22, 34, 18);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 95;
    const d = 28;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x7aa2d4, 0.45);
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

    // Warm cabin/deck helium point light & pooled floodlight point lights
    this.cabDeckLight = new THREE.PointLight(0xffb86c, 4.0, 18, 1.35);
    this.cabDeckLight.position.set(0, 3.2, getCarCenterZ(0));
    this.trainRoot.add(this.cabDeckLight);

    for (let i = 0; i < 4; i++) {
      const fl = new THREE.PointLight(0xfef08a, 0, 20, 1.3);
      fl.userData.assigned = false;
      this.trainRoot.add(fl);
      this.deckFloodLights.push(fl);
    }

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
    // Wasteland ground
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.wastelandGround,
      roughness: 0.96,
      metalness: 0.02,
    });
    this.groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.position.y = 0;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);

    // Ballast gravel beds for both wider-gauge tracks
    const ballastMat = new THREE.MeshStandardMaterial({
      color: 0x34312d,
      roughness: 0.95,
    });
    [0, PARALLEL_TRACK_X].forEach((tx) => {
      const bed = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 220), ballastMat);
      bed.rotation.x = -Math.PI / 2;
      bed.position.set(tx, 0.015, -10);
      bed.receiveShadow = true;
      this.scene.add(bed);

      // Continuous steel rails at wider gauge
      const railMat = new THREE.MeshStandardMaterial({
        color: 0x717882,
        metalness: 0.88,
        roughness: 0.3,
      });
      [-TRACK_GAUGE / 2, TRACK_GAUGE / 2].forEach((rx) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 220), railMat);
        rail.position.set(tx + rx, 0.1, -10);
        this.scene.add(rail);
      });
    });

    // Instanced wooden sleepers (main + parallel wider-gauge track)
    const sleeperCount = 160;
    const sleeperGeo = new THREE.BoxGeometry(4.0, 0.08, 0.36);
    const sleeperMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodDeck,
      color: 0x4b3828,
      roughness: 0.9,
    });
    this.sleepersMesh = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount);
    this.sleepersMesh.frustumCulled = false;
    for (let i = 0; i < sleeperCount; i++) {
      const trackIdx = i % 2;
      const z = -95 + Math.floor(i / 2) * 2.2;
      this.sleeperZ.push(z);
      _dummy.position.set(trackIdx === 0 ? 0 : PARALLEL_TRACK_X, 0.04, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.sleepersMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sleepersMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.sleepersMesh);

    // Instanced telegraph poles along the wasteland track
    const poleCount = 14;
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 6.2, 7);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x4d3a2c, roughness: 0.88 });
    this.polesMesh = new THREE.InstancedMesh(poleGeo, poleMat, poleCount);
    this.polesMesh.frustumCulled = false;
    this.polesMesh.castShadow = !this.isSoftwareGl;
    for (let i = 0; i < poleCount; i++) {
      const z = -95 + i * 14;
      this.poleZ.push(z);
      _dummy.position.set(-6.4, 3.1, z);
      _dummy.rotation.set(0, 0, 0.04);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.polesMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.polesMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.polesMesh);

    // Instanced overgrown grass & moss tufts along tracks and valley (non-barren!)
    const grassCount = 260;
    const grassGeo = new THREE.ConeGeometry(0.32, 0.52, 4);
    const grassMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
    this.grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
    this.grassMesh.frustumCulled = false;
    for (let i = 0; i < grassCount; i++) {
      const band = i % 3;
      const x =
        band === 0
          ? -2.8 - Math.random() * 18
          : band === 1
            ? 2.7 + Math.random() * 1.35 // strip between wider track 1 & track 2
            : 9.4 + Math.random() * 20;
      const z = -95 + Math.random() * 190;
      const s = 0.7 + Math.random() * 0.9;
      this.grassData.push({ x, z, s });
      _dummy.position.set(x, 0.22 * s, z);
      _dummy.rotation.set(0, Math.random() * Math.PI, 0);
      _dummy.scale.set(s * 1.1, s, s * 1.1);
      _dummy.updateMatrix();
      this.grassMesh.setMatrixAt(i, _dummy.matrix);
      _color.setHSL(0.24 + Math.random() * 0.08, 0.34, 0.24 + Math.random() * 0.12);
      this.grassMesh.setColorAt(i, _color);
    }
    this.grassMesh.instanceMatrix.needsUpdate = true;
    if (this.grassMesh.instanceColor) this.grassMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.grassMesh);

    // Instanced pine & post-apoc leafy trees (trunks + crowns)
    const treeCount = 68;
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 2.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x453528, roughness: 0.94 });
    this.treesMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    this.treesMesh.frustumCulled = false;

    const crownGeo = new THREE.ConeGeometry(1.35, 3.6, 6);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
    this.treeCrownsMesh = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    this.treeCrownsMesh.frustumCulled = false;
    this.treeCrownsMesh.castShadow = !this.isSoftwareGl;

    for (let i = 0; i < treeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side === -1 ? -9.2 - Math.random() * 44 : 12.6 + Math.random() * 42;
      const z = -95 + Math.random() * 190;
      const s = 0.75 + Math.random() * 0.85;
      this.treeData.push({ x, z, s });

      _dummy.position.set(x, 1.0 * s, z);
      _dummy.rotation.set(0, i * 0.7, 0);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.treesMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(x, 3.2 * s, z);
      _dummy.updateMatrix();
      this.treeCrownsMesh.setMatrixAt(i, _dummy.matrix);

      // Mix of Metro Volga pine green & autumn rust foliage
      if (i % 4 === 0) {
        _color.setHSL(0.08, 0.42, 0.28 + Math.random() * 0.08);
      } else {
        _color.setHSL(0.28 + Math.random() * 0.05, 0.32, 0.2 + Math.random() * 0.09);
      }
      this.treeCrownsMesh.setColorAt(i, _color);
    }
    this.treesMesh.instanceMatrix.needsUpdate = true;
    this.treeCrownsMesh.instanceMatrix.needsUpdate = true;
    if (this.treeCrownsMesh.instanceColor) this.treeCrownsMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.treesMesh, this.treeCrownsMesh);

    // Instanced wasteland boulders
    const rockCount = 56;
    const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x4b4742, roughness: 0.94 });
    this.rocksMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    this.rocksMesh.frustumCulled = false;
    for (let i = 0; i < rockCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side === -1 ? -7.2 - Math.random() * 45 : 10.8 + Math.random() * 45;
      const z = -95 + Math.random() * 190;
      const s = 0.5 + Math.random() * 1.3;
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

    // Rich Metro Exodus scrolling landmarks (rubble, ruins, farmlands, yard gantries, parked trains, small workshops)
    const landmarkSpecs: Array<{
      kind:
        | 'derailed_car'
        | 'bridge_ruin'
        | 'signal_gantry'
        | 'rubble_pile'
        | 'parked_train'
        | 'small_fort_workshop'
        | 'farmland'
        | 'yard_gantry';
      x: number;
      z: number;
    }> = [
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
      { kind: 'farmland', x: -12.6, z: -4 },
      { kind: 'farmland', x: 15.2, z: -44 },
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

    // Adjust locomotive headlight color by era
    this.locoLight.color.setHex(
      this.state.era === 'electric' ? 0x67e8f9 : this.state.era === 'diesel' ? 0xfef08a : 0xffcc70,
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
    this.banditCrashing = false;
    this.banditCrashProgress = 0;
    this.banditTrainHp = 0;
    this.banditTrainMaxHp = 0;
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
  };

  private onBlur = () => {
    this.heldKeys.clear();
    this.pointerDown = false;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualAimActive = false;
    this.virtualAimFiring = false;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    this.heldKeys.add(e.code);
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
    } else if (e.code === 'KeyH') {
      this.blowHorn();
    } else if (e.code === 'KeyR') {
      this.setThrottle(Math.min(3, this.state.throttle + 1) as ThrottleLevel);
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
    this.frustumSize = THREE.MathUtils.clamp(this.frustumSize + e.deltaY * 0.012, 10, 26);
    this.onResize();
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
    this.pushHudSnapshot();
  }

  public exportSaveState(): SaveState {
    return {
      ...this.state,
      savedAt: Date.now(),
    };
  }

  private ensureCanDriveTrain(): boolean {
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
    this.state.throttle = level;
    this.throttlePct = [0, 33, 66, 100][level];
    this.brakeEngaged = level === 0;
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

  public setVirtualAimVec(sx: number, sy: number, active: boolean, firing: boolean) {
    this.virtualAimActive = active;
    this.virtualAimFiring = active && firing;
    if (!active) return;
    this.usingMouseAim = false;
    if (Math.hypot(sx, sy) > 0.14) {
      const fx = -Math.sin(this.camYaw);
      const fz = -Math.cos(this.camYaw);
      const rx = Math.cos(this.camYaw);
      const rz = -Math.sin(this.camYaw);
      const wx = rx * sx + fx * sy;
      const wz = rz * sx + fz * sy;
      this.virtualAimAngle = Math.atan2(wx, wz);
    }
  }

  public blowHorn() {
    soundEngine.unlock();
    soundEngine.playHorn(this.state.era);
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
    if (!this.hasCost(spec.upgradeCost)) {
      this.notify('Not enough materials for locomotive evolution!', 'warn');
      return false;
    }
    this.consumeCost(spec.upgradeCost);
    this.state.era = spec.nextEra;
    const newSpec = ERA_SPECS[this.state.era];
    this.recalcTrainCapacities();
    this.state.fuel = Math.max(this.state.fuel, 40);
    this.rebuildTrainMeshes();
    this.camShake = 0.35;
    soundEngine.playHorn(this.state.era);
    this.radioFeed = `Locomotive evolved to ${newSpec.name}!`;
    this.notify(`UPGRADE COMPLETE! Welcome to ${newSpec.name}!`, 'good');
    this.pushHudSnapshot();
    return true;
  }

  public attachNewCar(carType: CarType = 'flatcar'): boolean {
    const spec = ERA_SPECS[this.state.era];
    if (this.state.carCount >= spec.maxCars) {
      this.notify(`${spec.name} car limit reached (${spec.maxCars} cars). Upgrade locomotive era!`, 'warn');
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
    this.state.carCount = this.state.carTypes.length;
    this.rebuildTrainMeshes();
    soundEngine.playBuild();
    this.notify(`Car #${this.state.carCount} (${def.name}) coupled to train!`, 'good');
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
      this.notify('Power substation only supports Era III Electric Locomotives.', 'warn');
      return;
    }
    this.state.fuel = this.state.maxFuel;
    soundEngine.playBuild();
    this.notify('Station Mag-Rail substation recharged all Energy Cells to full!', 'good');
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
    this.scheduleNextTick();
  }

  private updateTitleScene(dt: number) {
    this.titlePanTime += dt;
    const demoSpeed = 12;
    this.updateAtmosphereLighting(dt);
    this.updateTrainMotion(dt, demoSpeed);
    this.updateWorldScroll(dt, demoSpeed);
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

  private updatePlaying(dt: number) {
    const spec = ERA_SPECS[this.state.era];
    const effectiveThrottle =
      this.brakeEngaged || this.state.fuel <= 0 ? 0 : this.throttlePct / 100;
    const steamWaterPenalty = this.state.era === 'steam' && this.state.water <= 0.1 ? 0.45 : 1.0;
    const targetSpeed = effectiveThrottle * spec.maxSpeed * steamWaterPenalty;
    const dampRate = this.brakeEngaged ? 6.2 : 2.2;

    this.currentSpeed = THREE.MathUtils.damp(this.currentSpeed, targetSpeed, dampRate, dt);
    this.updateCabTelemetry(dt, effectiveThrottle);

    // Fuel consumption, Steam water & solar recharge
    const stokers = this.state.crew.filter((c) => c.role === 'stoker').length;
    const burnMult = Math.max(0.55, 1 - stokers * 0.15);
    if (this.state.weather === 'rain' && this.state.water < this.state.maxWater) {
      this.state.water = Math.min(this.state.maxWater, this.state.water + 0.45 * dt);
    }
    if (this.state.era === 'steam' && effectiveThrottle > 0.01 && this.state.water > 0) {
      const prevW = this.state.water;
      this.state.water = Math.max(0, this.state.water - 0.14 * effectiveThrottle * dt);
      if (prevW > 0 && this.state.water <= 0.05) {
        this.notify('Boiler water empty! Steam speed dropping—refill at a Station Fort or melt ice!', 'danger');
      }
    }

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
    this.updateRouteAndBiome(dt, dKm);
    this.state.timeOfDay = (this.state.timeOfDay + dt * 0.0045) % 1;
    if (this.state.timeOfDay < dt * 0.0045) {
      this.state.day += 1;
      this.state.stats.daysSurvived = this.state.day;
      this.notify(`Day ${this.state.day} dawns across the ash rails.`, 'info');
    }

    this.updateWeather(dt);
    this.updateAtmosphereLighting(dt);
    this.updateTrainMotion(dt, this.currentSpeed);
    this.updateWorldScroll(dt, this.currentSpeed);
    this.updateTrackObstacles(dt);
    this.updateEnemyForts(dt);
    soundEngine.updateTrainRhythm(dt, this.currentSpeed, this.state.era);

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

    // Crew AI, Station Guards, Turrets, Enemies, Projectiles, Shells, Particles
    this.updateCrewAI(dt);
    this.updateStationGuards(dt);
    this.updateTurrets(dt);
    this.updateEnemies(dt);
    this.updateEnemyVisibility();
    this.updateProjectiles(dt);
    this.updateArtilleryShells(dt);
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

    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.04, 0.9, dayFactor);
    this.keyLight.intensity = (0.12 + dayFactor * 2.1) * weatherInfo.lightMult;
    this.keyLight.color
      .setHex(0x4b6b9c)
      .lerp(_color.setHex(0xffdca8), THREE.MathUtils.clamp(dayFactor * 1.35, 0, 1));
    this.hemiLight.intensity = (0.09 + dayFactor * 0.72) * (0.65 + weatherInfo.lightMult * 0.35);
    this.rimLight.intensity = 0.06 + dayFactor * 0.4;

    const bgDay = _color.setHex(biomeInfo.fogHex);
    const bgNight = _vec3A.set(0.012, 0.018, 0.034);
    const r = THREE.MathUtils.lerp(bgNight.x, bgDay.r, dayFactor);
    const g = THREE.MathUtils.lerp(bgNight.y, bgDay.g, dayFactor);
    const b = THREE.MathUtils.lerp(bgNight.z, bgDay.b, dayFactor);
    (this.scene.background as THREE.Color).lerp(_color.setRGB(r, g, b), Math.min(1, dt * 2));
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.scene.background as THREE.Color);
      this.scene.fog.density = THREE.MathUtils.damp(
        this.scene.fog.density,
        0.013 + nightStrength * 0.0045 + weatherInfo.fogBoost,
        2.5,
        dt,
      );
    }

    // Morph ground color smoothly as region changes
    const groundMat = this.groundMesh.material as THREE.MeshStandardMaterial;
    const targetGroundHex = this.state.weather === 'blizzard' ? 0xb8c4cc : biomeInfo.groundTint;
    groundMat.color.lerp(_color.setHex(targetGroundHex), Math.min(1, dt * 1.5));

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

    this.cabDeckLight.intensity = 1.4 + nightStrength * 7.5;
    for (const fl of this.deckFloodLights) {
      fl.intensity = fl.userData.assigned && this.floodlightsOn ? 3.2 + nightStrength * 15 : 0;
    }

    const glowMult = 0.35 + nightStrength * 0.95;
    const floodMult = this.floodlightsOn ? 0.32 + nightStrength * 1.05 : 0;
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
    for (const car of this.carObjs) {
      for (const w of car.wheels) {
        w.rotation.x += wheelDelta;
      }
      const spL = car.group.getObjectByName('spadeLeft');
      const spR = car.group.getObjectByName('spadeRight');
      if (spL) spL.position.y = THREE.MathUtils.damp(spL.position.y, spadeTargetY, 9, dt);
      if (spR) spR.position.y = THREE.MathUtils.damp(spR.position.y, spadeTargetY, 9, dt);
    }
    // Subtle suspension bob when moving
    this.trainRoot.position.y = speed > 0.5 ? Math.sin(this.worldScrollZ * 2.2) * 0.025 : 0;
  }

  private updateWorldScroll(dt: number, speed: number) {
    if (speed <= 0.01) return;
    const dz = speed * dt;
    this.worldScrollZ += dz;

    // Ground texture UV scroll
    this.textures.wastelandGround.offset.y -= dz * 0.066;

    // Sleepers
    for (let i = 0; i < this.sleeperZ.length; i++) {
      let z = this.sleeperZ[i] - dz;
      if (z < -95) z += 176;
      this.sleeperZ[i] = z;
      const trackIdx = i % 2;
      _dummy.position.set(trackIdx === 0 ? 0 : PARALLEL_TRACK_X, 0.04, z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.sleepersMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.sleepersMesh.instanceMatrix.needsUpdate = true;

    // Poles
    for (let i = 0; i < this.poleZ.length; i++) {
      let z = this.poleZ[i] - dz;
      if (z < -95) z += 196;
      this.poleZ[i] = z;
      _dummy.position.set(-6.4, 3.1, z);
      _dummy.rotation.set(0, 0, 0.04);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.polesMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.polesMesh.instanceMatrix.needsUpdate = true;

    // Grass tufts
    for (let i = 0; i < this.grassData.length; i++) {
      const g = this.grassData[i];
      g.z -= dz;
      if (g.z < -95) g.z += 190;
      _dummy.position.set(g.x, 0.22 * g.s, g.z);
      _dummy.rotation.set(0, i * 0.9, 0);
      _dummy.scale.set(g.s * 1.1, g.s, g.s * 1.1);
      _dummy.updateMatrix();
      this.grassMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.grassMesh.instanceMatrix.needsUpdate = true;

    // Trees (trunks + crowns)
    for (let i = 0; i < this.treeData.length; i++) {
      const t = this.treeData[i];
      t.z -= dz;
      if (t.z < -95) t.z += 190;
      _dummy.position.set(t.x, 1.0 * t.s, t.z);
      _dummy.rotation.set(0, i * 0.7, 0);
      _dummy.scale.set(t.s, t.s, t.s);
      _dummy.updateMatrix();
      this.treesMesh.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(t.x, 3.2 * t.s, t.z);
      _dummy.updateMatrix();
      this.treeCrownsMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.treesMesh.instanceMatrix.needsUpdate = true;
    this.treeCrownsMesh.instanceMatrix.needsUpdate = true;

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
    return cType === 'enclosed' || cType === 'greenhouse';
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

    if (this.playerHitFlash > 0) {
      this.playerHitFlash -= dt;
      for (const m of this.playerMesh.hitMaterials) {
        m.emissive.setHex(this.playerHitFlash > 0 ? 0x991b1b : 0x000000);
      }
    }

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
    const coldRisk = p.bodyTempC < 34.8;
    if (coldRisk) {
      p.hp = Math.max(0, p.hp - 1.05 * dt);
      if (p.hp <= 0) {
        this.triggerGameOver('Froze to death from hypothermia along the snowy tracks.');
        return;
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
        // Free to roam train, parallel track (6.7), and station fort (-16.5) when stopped
        nextX = THREE.MathUtils.clamp(nextX, -16.5, 13.5);
        nextZ = THREE.MathUtils.clamp(nextZ, backLimit - 14, 16);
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
      } else {
        _aimPlane.constant = -(this.playerMesh.group.position.y + 0.85);
        this.raycaster.setFromCamera(this.pointerNdc, this.camera);
        if (this.raycaster.ray.intersectPlane(_aimPlane, _vec3A)) {
          this.playerAimAngle = Math.atan2(_vec3A.x - p.x, _vec3A.z - p.z);
        }
      }
    }

    // Continuous fire if holding Space, left mouse button, or virtual fire stick
    if ((this.pointerDown || this.heldKeys.has('Space') || this.virtualAimFiring) && !this.buildActive) {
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

    // Nearby solid landmarks (workshops, derailed cars, bridge pillars, parked trains)
    const px = this.state.player.x;
    const pz = this.state.player.z;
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
      }
    }

    // Nearby boulders & thick trees for crisp wilderness shadows
    for (const r of this.rockData) {
      if (Math.abs(r.x - px) < 34 && Math.abs(r.z - pz) < 34 && r.s > 0.85) {
        const rad = r.s * 0.65;
        this.losBlockers.push({ minX: r.x - rad, maxX: r.x + rad, minZ: r.z - rad, maxZ: r.z + rad });
      }
    }
    for (const t of this.treeData) {
      if (Math.abs(t.x - px) < 34 && Math.abs(t.z - pz) < 34) {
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
    const py = this.playerMesh.group.position.y;
    const sunAngle = this.state.timeOfDay * Math.PI * 2;
    const rawSun = Math.sin(sunAngle) * 0.5 + 0.5;
    const dayFactor = THREE.MathUtils.clamp(Math.pow(rawSun, 1.45), 0.015, 1);
    const nightStrength = 1 - dayFactor;

    const fx = Math.sin(this.playerAimAngle);
    const fz = Math.cos(this.playerAimAngle);

    // 1. Tactical Flashlight Spotlight + Helium Volumetric Cone
    const torchOn = this.flashlightOn;
    if (this.playerFlashlightRig) {
      this.playerFlashlightRig.rig.visible = torchOn;
      const beamVis = 0.22 + nightStrength * 0.92;
      this.playerFlashlightRig.haloMat.opacity = torchOn ? 0.55 * beamVis : 0;
      this.playerFlashlightRig.beamMat.opacity = torchOn ? 0.16 * beamVis : 0;
    }
    this.playerFlashlight.position.set(p.x + fx * 0.3, py + 1.25, p.z + fz * 0.3);
    this.playerFlashlightTarget.position.set(p.x + fx * 15, Math.max(0, py - 0.25), p.z + fz * 15);
    this.playerFlashlight.intensity = torchOn ? 14 + nightStrength * 44 : 0;
    this.playerFlashlight.distance = torchOn ? 25 + nightStrength * 6 : 1;

    // 2. Build 2D LOS Blockers & Cast 360 Zomboid Vision Rays
    this.rebuildLosBlockers();

    const weatherPenalty =
      this.state.weather === 'fog' || this.state.weather === 'blizzard' ? 0.82 : 1.0;
    const baseNightRange = this.howitzerAiming
      ? 47
      : torchOn
        ? THREE.MathUtils.lerp(28, 25, nightStrength)
        : THREE.MathUtils.lerp(26, 9.5, nightStrength);
    const maxConeRange = this.howitzerAiming ? 47 : baseNightRange * weatherPenalty;
    this.activeConeRange = maxConeRange;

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

      let sectorMax = CLOSE_SENSE_RADIUS;
      if (diff <= VISION_HALF_ANGLE * 0.78) {
        sectorMax = maxConeRange;
      } else if (diff <= VISION_HALF_ANGLE * 1.15) {
        const t = (diff - VISION_HALF_ANGLE * 0.78) / (VISION_HALF_ANGLE * 0.37);
        const smooth = 1 - t * t * (3 - 2 * t);
        sectorMax = CLOSE_SENSE_RADIUS + (maxConeRange - CLOSE_SENSE_RADIUS) * smooth;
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

    // 3. Faint Gun Aim Line (helpful on Desktop, essential on iPad / Mobile touch)
    const wDef = ITEM_DEFS[p.equippedWeapon];
    if (!this.buildActive && !this.howitzerAiming && wDef && !wDef.isMelee) {
      const mx = p.x + fx * 0.48;
      const mz = p.z + fz * 0.48;
      const my = py + 0.94;
      const maxAimDist = 23;
      const losDist = this.raycastLos2D(mx, mz, fx, fz, maxAimDist);

      let enemyHitDist = maxAimDist + 1;
      for (const e of this.enemies) {
        if (!e.mesh.group.visible) continue;
        const ex = e.x - mx;
        const ez = e.z - mz;
        const proj = ex * fx + ez * fz;
        if (proj > 0 && proj < losDist) {
          const perpSq = ex * ex + ez * ez - proj * proj;
          if (perpSq < 0.42) {
            enemyHitDist = Math.min(enemyHitDist, proj);
          }
        }
      }

      const lockedEnemy = enemyHitDist <= maxAimDist && enemyHitDist < losDist;
      const finalAimDist = Math.max(0.4, Math.min(maxAimDist, losDist, enemyHitDist));

      this.aimLineMesh.visible = true;
      this.aimLineMesh.position.set(mx, my, mz);
      this.aimLineMesh.rotation.y = this.playerAimAngle;
      this.aimLineMesh.scale.set(lockedEnemy ? 1.45 : 1.0, 1, finalAimDist);
      this.aimLineMat.color.setHex(lockedEnemy ? 0xfca5a5 : 0xfef3c7);
      this.aimLineMat.opacity = lockedEnemy ? 0.44 : 0.25;

      this.aimTipDot.visible = true;
      this.aimTipDot.position.set(mx + fx * finalAimDist, my + 0.01, mz + fz * finalAimDist);
      this.aimTipMat.color.setHex(lockedEnemy ? 0xf87171 : 0xfef08a);
      this.aimTipMat.opacity = lockedEnemy ? 0.68 : 0.32;

      if (p.equippedWeapon === 'shotgun') {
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
    for (const e of this.enemies) {
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const dist = Math.hypot(dx, dz);
      const revealed = (e.revealTimer || 0) > 0 || e.hitFlash > 0;
      if (dist <= CLOSE_SENSE_RADIUS || revealed) {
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
    if (this.howitzerAiming) {
      return '[E / G] Exit 150mm Howitzer';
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
    if (Math.abs(p.x) < 2.2 && p.z > -6.8) {
      return `[E] Refuel Locomotive (${ERA_SPECS[this.state.era].fuelName})`;
    }
    return null;
  }

  private tryInteract() {
    const p = this.state.player;
    if (this.howitzerAiming) {
      this.toggleHowitzerAiming();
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
      if (haveAmmo < ammoCost) {
        this.notify('Out of ammo! Switching to Crowbar [1] or craft rounds.', 'warn');
        this.equipWeapon('crowbar');
        return;
      }
      this.state.inventory.ammo = haveAmmo - ammoCost;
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
      this.spawnParticles(
        p.x + Math.sin(this.playerAimAngle) * 0.7,
        py,
        p.z + Math.cos(this.playerAimAngle) * 0.7,
        0xfef08a,
        4,
        2.5,
      );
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
        this.threatLevel + dt * 4.8 * spec.noiseFactor * nightBoost * biomeThreat,
      );

      const maxZombies = biome === 'city' ? 24 : biome === 'plains' ? 8 : 16;
      const spawnDelay = biome === 'city' ? 3.0 : biome === 'plains' ? 11.0 : 6.2;

      if (this.stoppedDuration > spawnDelay && this.enemies.length < maxZombies) {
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
                : 'HORDE DETECTED! Train stopped for too long!',
              'danger',
            );
          }
        }
      }
    } else {
      this.stoppedDuration = Math.max(0, this.stoppedDuration - dt * 2.5);
      this.threatLevel = Math.max(0, this.threatLevel - dt * 7);

      // In dense city ruins, stray zombies can appear if moving slowly!
      if (biome === 'city' && this.currentSpeed < 6.0 && this.enemies.length < 10) {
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
      if (this.currentSpeed > 3.5) {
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
          if (this.banditTurretCds[hi] <= 0 && Math.abs(carWorldZ - p.z) < 26) {
            this.banditTurretCds[hi] = 2.15 + Math.random() * 0.65;
            const shotDmg = 10 + Math.min(8, this.state.day * 2);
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
            this.spawnParticles(sx, CAR_DECK_Y + 0.9, sz, 0xf87171, 3, 1.8);
            // Enemy autocannons also chip exposed player edge barricades
            const edgeBuildings = this.state.buildings.filter(
              (b) => b.slotX >= 0 && Math.abs(this.slotToWorld(b.carIndex, b.slotX, b.slotZ)[2] - carWorldZ) < 10,
            );
            if (edgeBuildings.length > 0 && Math.random() < 0.35) {
              const targetB = edgeBuildings[Math.floor(Math.random() * edgeBuildings.length)];
              targetB.hp -= 12;
              if (targetB.hp <= 0) this.destroyBuilding(targetB.id);
            }
          }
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
      const spec = ERA_SPECS[this.state.era];
      if (this.state.carCount < spec.maxCars) {
        this.syncCarTypesArray();
        this.state.carTypes.push('enclosed');
        this.state.carCount = this.state.carTypes.length;
        this.rebuildTrainMeshes();
        soundEngine.playBuild();
        this.notify(
          `Captured Raider Boxcar coupled! Your train now has ${this.state.carCount} cars.`,
          'good',
        );
      } else {
        this.addItem('scrap', 28);
        this.addItem('electronics', 6);
        this.addItem('ammo', 14);
        soundEngine.playBuild();
        this.notify(
          'Era car limit reached—salvaged raider car (+28 Scrap, +6 Electronics, +14 Ammo)!',
          'good',
        );
      }
      this.endParallelEncounter('Salvage operation complete.');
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
      soundEngine.playAlert(true);
      this.banditTrainMaxHp = 380 + this.state.day * 55;
      this.banditTrainHp = this.banditTrainMaxHp;
      this.banditCrashing = false;
      this.banditCrashProgress = 0;
      this.banditTurretCds = [1.2, 2.0];
      this.radioFeed = 'DANGER SIGNAL: Armored Raider train with roof turrets on parallel track!';
      this.notify(
        'ALERT: ARMED RAIDER TRAIN ALONGSIDE! Watch the roof turrets—fight, bombard, or push FULL throttle!',
        'danger',
      );
      const count = 2 + Math.min(3, Math.floor(this.state.day / 2) + 1);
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
          hp: 82 + this.state.day * 9,
          maxHp: 82 + this.state.day * 9,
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
    this.encounterType = 'none';
    this.encounterTimeRemaining = 0;
    this.banditCrashing = false;
    this.banditCrashProgress = 0;
    this.banditTrainHp = 0;
    this.banditTrainMaxHp = 0;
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

    // Aim target on ground plane using mouse OR virtual touch aim stick
    if (this.virtualAimActive) {
      const range = 26;
      this.howitzerTargetX = Math.sin(this.virtualAimAngle) * range;
      this.howitzerTargetZ = gunZ + Math.cos(this.virtualAimAngle) * range;
    } else {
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
    const ready = this.howitzerCooldown <= 0 && (this.state.inventory.artillery_shell || 0) > 0;
    this.howitzerArcMat.color.setHex(ready ? 0xf97316 : 0x71717a);
    this.howitzerReticleMat.color.setHex(ready ? 0xf97316 : 0x71717a);
    this.howitzerReticleGroup.visible = true;
    this.howitzerReticleGroup.position.set(this.howitzerTargetX, 0.14, this.howitzerTargetZ);
    this.howitzerReticleGroup.rotation.y += dt * 1.4;
  }

  private tryFireHowitzer() {
    if (!this.howitzerAiming || this.howitzerCooldown > 0) return;
    const shells = this.state.inventory.artillery_shell || 0;
    if (shells <= 0) {
      soundEngine.playAlert(false);
      this.notify('Out of 150mm HE Shells! Craft at Workbench or trade at Station Forts.', 'warn');
      return;
    }
    const howIdx = this.getHowitzerCarIndex();
    if (howIdx < 0) return;

    this.state.inventory.artillery_shell = shells - 1;
    this.howitzerCooldown = 3.2;
    this.howitzerRecoil = 1.0;
    this.camShake = 0.48;
    soundEngine.playHowitzerBlast();

    const gunZ = getCarCenterZ(howIdx) + 0.2;
    const yaw = Math.atan2(this.howitzerTargetX, this.howitzerTargetZ - gunZ);
    const dist = Math.hypot(this.howitzerTargetX, this.howitzerTargetZ - gunZ);
    const elevRad = THREE.MathUtils.degToRad(this.howitzerElevDeg);
    const sx = Math.sin(yaw) * 4.0;
    const sz = gunZ + Math.cos(yaw) * 4.0;
    const sy = CAR_DECK_Y + 1.38 + Math.sin(elevRad) * 3.5;

    this.spawnParticles(sx, sy, sz, 0xfbbf24, 14, 4.5);
    this.spawnParticles(sx, sy + 0.3, sz, 0xcbd5e1, 10, 3.2);

    const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
    mesh.position.set(sx, sy, sz);
    this.scene.add(mesh);

    this.artilleryShells.push({
      sx,
      sy,
      sz,
      tx: this.howitzerTargetX,
      tz: this.howitzerTargetZ,
      t: 0,
      duration: 0.52 + dist * 0.018,
      apex: Math.max(4.8, dist * 0.28),
      radius: 6.2,
      damage: 250,
      mesh,
    });
    this.pushHudSnapshot();
  }

  private updateArtilleryShells(dt: number) {
    for (let i = this.artilleryShells.length - 1; i >= 0; i--) {
      const sh = this.artilleryShells[i];
      sh.t += dt;
      // Keep target scrolling smoothly with ground if moving slowly
      if (this.currentSpeed > 0.01) {
        sh.tz -= this.currentSpeed * dt;
      }
      const f = Math.min(1, sh.t / sh.duration);
      const x = THREE.MathUtils.lerp(sh.sx, sh.tx, f);
      const y = THREE.MathUtils.lerp(sh.sy, 0.2, f) + 4 * sh.apex * f * (1 - f);
      const z = THREE.MathUtils.lerp(sh.sz, sh.tz, f);
      sh.mesh.position.set(x, y, z);

      if (Math.random() < 0.55) {
        this.spawnParticles(x, y, z, 0x94a3b8, 1, 0.8);
      }

      if (sh.t >= sh.duration) {
        this.scene.remove(sh.mesh);
        this.artilleryShells.splice(i, 1);
        this.detonateArtilleryShell(sh.tx, sh.tz, sh.radius, sh.damage);
      }
    }
  }

  private detonateArtilleryShell(tx: number, tz: number, radius: number, damage: number) {
    soundEngine.playExplosion();
    this.camShake = Math.max(this.camShake, 0.62);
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
        this.damageEnemy(e, Math.round(damage * falloff), kx * 3.2, kz * 3.2);
      }
    }

    // 2. Blast enemy fortifications
    for (const fort of this.enemyForts) {
      if (fort.destroyed) continue;
      const dist = Math.hypot(fort.x - tx, fort.z - tz);
      if (dist <= radius + 3.2) {
        fort.hp -= damage;
        if (fort.hp <= 0) {
          this.destroyEnemyFort(fort);
        } else {
          this.notify(`Direct hit on enemy bunker! (${Math.max(0, Math.round(fort.hp))} HP left)`, 'info');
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

    for (let idx = 0; idx < this.crewRuntimes.length; idx++) {
      const c = this.crewRuntimes[idx];
      c.attackCd = Math.max(0, c.attackCd - dt);
      c.decisionTimer -= dt;
      c.data.barkTimer = Math.max(0, c.data.barkTimer - dt);

      if (c.data.barkTimer <= 0 && Math.random() < 0.025 * dt) {
        const pool =
          this.enemies.length > 0
            ? CREW_BARKS.combat
            : this.stoppedDuration > 6
              ? CREW_BARKS.stoppedWarn
              : CREW_BARKS.idle;
        c.data.bark = pool[Math.floor(Math.random() * pool.length)];
        c.data.barkTimer = 5.5;
      }

      // Find nearest enemy
      let nearestEnemy: ActiveEnemy | null = null;
      let nearestDist = 16;
      for (const e of this.enemies) {
        const d = Math.hypot(e.x - c.data.x, e.z - c.data.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestEnemy = e;
        }
      }

      let isMoving = false;
      const backLimit = getCarCenterZ(this.state.carCount - 1) - CAR_LENGTH / 2 + 0.6;

      if (nearestEnemy) {
        c.data.activity = 'Firing at Hostiles';
        const angle = Math.atan2(nearestEnemy.x - c.data.x, nearestEnemy.z - c.data.z);
        c.mesh.group.rotation.y = angle;
        if (c.attackCd <= 0) {
          c.attackCd = c.data.role === 'guard' ? 0.85 : 1.35;
          soundEngine.playGunshot(false);
          this.spawnProjectile(
            c.data.x + Math.sin(angle) * 0.5,
            CAR_DECK_Y + 1.05,
            c.data.z + Math.cos(angle) * 0.5,
            Math.sin(angle) * 30,
            Math.cos(angle) * 30,
            c.data.role === 'guard' ? 24 : 15,
            false,
          );
        }
      } else if (c.data.role === 'mechanic' && this.state.buildings.some((b) => b.hp < b.maxHp) && (this.state.inventory.scrap || 0) > 0) {
        const damaged = this.state.buildings.find((b) => b.hp < b.maxHp)!;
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
      } else if (planter && idx === this.crewRuntimes.length - 1) {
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
          if (c.data.role === 'stoker' && Math.random() < 0.65) {
            c.targetX = (Math.random() - 0.5) * 1.4;
            c.targetZ = -6.2 - Math.random() * 2.2;
            c.data.activity = 'Tending Engine';
          } else if (stove && Math.random() < 0.25) {
            const [sx, , sz] = this.slotToWorld(stove.carIndex, stove.slotX, stove.slotZ);
            c.targetX = sx > 0 ? sx - 0.8 : sx + 0.8;
            c.targetZ = sz;
            c.data.activity = 'Warming Up';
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
        if (d < bestDist) {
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
        this.spawnProjectile(
          bx + Math.sin(angle) * 0.7,
          by + 0.95,
          bz + Math.cos(angle) * 0.7,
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

      if (dist > 1.35) {
        e.x += (dx / dist) * e.speed * dt;
        e.z += (dz / dist) * e.speed * dt;
        const onTrain = this.isPointOnTrain(e.x, e.z);
        e.onPlayerTrain = onTrain;
        e.y = THREE.MathUtils.damp(e.y, onTrain ? CAR_DECK_Y : 0, 10, dt);
        const walk = Math.sin(performance.now() * 0.01 + i) * 0.55;
        e.mesh.leftLeg.rotation.x = walk;
        e.mesh.rightLeg.rotation.x = -walk;
      } else if (e.attackCd <= 0) {
        e.attackCd = 1.05;
        if (targetBuilding && !e.onPlayerTrain) {
          targetBuilding.hp -= e.damage;
          this.spawnParticles(targetX, CAR_DECK_Y + 0.5, targetZ, 0x92400e, 4, 2);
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
        if (Math.hypot(pr.x - p.x, pr.z - p.z) < 0.75) {
          const mitigated = this.isPlayerSheltered() ? Math.max(2, Math.round(pr.damage * 0.35)) : pr.damage;
          this.damagePlayer(mitigated, true);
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
          this.spawnParticles(pr.x, pr.y, pr.z, 0xfbbf24, 3, 2.2);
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
    this.state.player.hp = Math.max(0, this.state.player.hp - amount);
    this.playerHitFlash = 0.18;
    this.camShake = Math.max(this.camShake, 0.25);
    const bleedChance = highBleedRisk ? 0.36 : 0.18;
    if (!this.state.player.bleeding && Math.random() < bleedChance) {
      this.state.player.bleeding = true;
      this.notify('BLEEDING WOUND! Use a Bandage or Medkit immediately!', 'danger');
    }
    if (this.state.player.hp <= 0) {
      this.triggerGameOver('Fell in combat defending the train.');
    }
  }

  private damageEnemy(enemy: ActiveEnemy, amount: number, kx: number, kz: number) {
    enemy.hp -= amount;
    enemy.hitFlash = 0.12;
    enemy.x += kx * 0.45;
    enemy.z += kz * 0.45;
    if (!enemy.onPlayerTrain && !enemy.onParallelTrain) {
      const res = this.resolveLocoHitbox(enemy.x, enemy.z, 0.46);
      enemy.x = res.x;
      enemy.z = res.z;
    }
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

    const dist = 34;
    let shakeX = 0;
    let shakeZ = 0;
    if (this.camShake > 0.001) {
      shakeX = (Math.random() - 0.5) * this.camShake;
      shakeZ = (Math.random() - 0.5) * this.camShake;
      this.camShake = THREE.MathUtils.damp(this.camShake, 0, 12, dt);
    }

    this.camera.position.set(
      this.camFocus.x + Math.sin(this.camYaw) * dist + shakeX,
      27,
      this.camFocus.z + Math.cos(this.camYaw) * dist + shakeZ,
    );
    this.camera.lookAt(this.camFocus);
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
    for (const [id, need] of Object.entries(cost)) {
      if ((need || 0) > (this.state.inventory[id as ItemId] || 0)) {
        return false;
      }
    }
    return true;
  }

  private consumeCost(cost: Partial<Record<ItemId, number>>) {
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
        title: 'Mag-Rail Trans-Europe',
        detail: 'Reach Era III Electric & arrive at Prague Station Fort',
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
      radioFeed: this.radioFeed,
      carCount: this.state.carCount,
      carTypes: [...(this.state.carTypes || [])],
      maxCars: spec.maxCars,
      hasCowcatcher: Boolean(this.state.hasCowcatcher),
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
        return {
          hasCar: howIdx >= 0,
          aiming: this.howitzerAiming,
          ready: this.howitzerCooldown <= 0 && (this.state.inventory.artillery_shell || 0) > 0,
          cooldown: Math.round(this.howitzerCooldown * 10) / 10,
          shells: this.state.inventory.artillery_shell || 0,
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
      gameOverReason: this.gameOverReason,
    });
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
    this.textures.dispose();
    this.projGeo.dispose();
    this.projPlayerMat.dispose();
    this.projEnemyMat.dispose();
    this.partGeo.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
