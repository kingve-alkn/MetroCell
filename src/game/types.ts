export type TrainEra = 'steam' | 'diesel' | 'electric';

export type CarType =
  | 'enclosed'
  | 'flatcar'
  | 'tank'
  | 'greenhouse'
  | 'battle_50mm'
  | 'battle_75mm'
  | 'howitzer'
  | 'garage_civilian'
  | 'garage_military'
  | 'railway_crane';

export type VehicleKind = 'civ_bike' | 'civ_car' | 'mil_tank';

export type TurretMode = 'auto' | 'heavy' | 'hold';

export type WeatherType = 'clear' | 'rain' | 'fog' | 'blizzard';

export type ObstacleKind = 'derailed_wagon' | 'fallen_log' | 'bandit_barricade';

export type EnemyVariant = 'walker' | 'sprinter' | 'brute' | 'bandit' | 'sniper';

export type ThrottleLevel = 0 | 1 | 2 | 3; // 0: Stop, 1: Slow, 2: Cruise, 3: Full

export type BiomeType = 'plains' | 'city' | 'yard' | 'station_fort';

export type ControlMode = 'pc' | 'mobile';

export type EngineBreakdownKind =
  | 'boiler_leak'
  | 'fuel_injector'
  | 'axle_seize'
  | 'cooling_failure';

export interface EngineBreakdownState {
  kind: EngineBreakdownKind;
  repairProgress: number; // 0..requiredSec
  requiredSec: number;
}

export interface UpgradeProgressState {
  targetEra: TrainEra;
  elapsedSec: number;
  totalSec: number;
}

export interface RouteNode {
  id: string;
  name: string;
  region: string;
  biome: BiomeType;
  description: string;
  x: number; // map percentage 0..100
  y: number; // map percentage 0..100
  segmentKm: number;
  nextIds: string[];
}

export type ItemId =
  | 'scrap'
  | 'wood'
  | 'coal'
  | 'diesel_fuel'
  | 'battery_cell'
  | 'electronics'
  | 'ammo'
  | 'raw_meat'
  | 'seed_potato'
  | 'fresh_crop'
  | 'ration'
  | 'bandage'
  | 'medkit'
  | 'crowbar'
  | 'pistol'
  | 'shotgun'
  | 'rifle'
  | 'artillery_shell'
  | 'flare_shell';

export type ItemCategory = 'resource' | 'fuel' | 'consumable' | 'weapon';

export interface ItemDef {
  id: ItemId;
  name: string;
  category: ItemCategory;
  description: string;
  stackable: boolean;
  healHp?: number;
  restoreHunger?: number;
  restoreStamina?: number;
  curesBleeding?: boolean;
  warmthGain?: number;
  damage?: number;
  range?: number;
  cooldown?: number;
  isMelee?: boolean;
  ammoCost?: number;
  spread?: number;
  pellets?: number;
  color: string;
}

export type BuildingType =
  | 'barricade_wood'
  | 'barricade_steel'
  | 'electric_fence'
  | 'workbench'
  | 'stove'
  | 'storage'
  | 'bunk'
  | 'planter'
  | 'turret'
  | 'generator'
  | 'floodlight';

export type BuildTool = 'place' | 'move' | 'repair';

export interface BuildingDef {
  type: BuildingType;
  name: string;
  description: string;
  maxHp: number;
  cost: Partial<Record<ItemId, number>>;
  requiresWorkbench?: boolean;
  requiredEra?: TrainEra;
  edgeOnly?: boolean;
  disallowEnclosed?: boolean;
  indoorBonus?: boolean;
  upgradeFrom?: BuildingType;
  color: string;
}

export interface PlacedBuilding {
  id: string;
  type: BuildingType;
  carIndex: number;
  slotX: number;
  slotZ: number;
  hp: number;
  maxHp: number;
  cooldown: number;
  cropPlanted?: boolean;
  cropProgress?: number; // 0..100 (>= 100 ready to harvest)
}

export interface CraftRecipe {
  id: string;
  outputId: ItemId;
  outputQty: number;
  ingredients: Partial<Record<ItemId, number>>;
  requiresWorkbench?: boolean;
  requiresStove?: boolean;
  requiredEra?: TrainEra;
  category: 'survival' | 'weapon' | 'fuel' | 'component';
}

export type NpcRole = 'guard' | 'mechanic' | 'stoker' | 'gunner';

export type TracksideEventKind =
  | 'ammo_train'
  | 'medical_convoy'
  | 'fuel_depot'
  | 'mortar_bunker';

export interface CrewMemberData {
  id: string;
  name: string;
  role: NpcRole;
  activity: string;
  hp: number;
  maxHp: number;
  carIndex: number;
  x: number;
  z: number;
  shirtColor: string;
  bark: string;
  barkTimer: number;
}

export type EncounterType = 'none' | 'market' | 'bandit' | 'bandit_wreck';

export type BanditWreckChoice = 'loot' | 'take_car' | 'leave';

export interface MarketOffer {
  id: string;
  giveId: ItemId;
  giveQty: number;
  costId: ItemId;
  costQty: number;
  stock: number;
}

export interface EraSpec {
  era: TrainEra;
  name: string;
  subtitle: string;
  fuelId: ItemId;
  fuelName: string;
  maxCars: number;
  maxSpeed: number;
  fuelBurnPerSec: number;
  noiseFactor: number;
  powerOutput: number;
  upgradeCost?: Partial<Record<ItemId, number>>;
  nextEra?: TrainEra;
  accentColor: string;
}

export interface SaveState {
  version: number;
  savedAt: number;
  day: number;
  timeOfDay: number;
  distanceKm: number;
  currentNodeId: string;
  nextNodeId: string;
  segmentProgressKm: number;
  era: TrainEra;
  carCount: number;
  carTypes: CarType[];
  carIntegrity?: number[];
  battleCarModes?: Record<number, TurretMode>;
  hasCowcatcher: boolean;
  sandboxMode?: boolean;
  expeditionLoops?: number;
  engineCondition?: number; // 0..100
  engineAgeKm?: number;
  vehicles?: Array<{
    kind: VehicleKind;
    carrierCarIndex: number;
    mode: 'stowed' | 'parked';
    x: number;
    z: number;
    yaw: number;
    hp: number;
    fuel?: number;
    maxFuel?: number;
    ammo?: number;
    maxAmmo?: number;
  }>;
  deployedRampIndices?: number[];
  throttle: ThrottleLevel;
  fuel: number;
  maxFuel: number;
  water: number;
  maxWater: number;
  weather: WeatherType;
  player: {
    hp: number;
    maxHp: number;
    stamina: number;
    maxStamina: number;
    hunger: number;
    maxHunger: number;
    bodyTempC: number;
    bleeding: boolean;
    x: number;
    z: number;
    equippedWeapon: ItemId;
  };
  inventory: Partial<Record<ItemId, number>>;
  buildings: PlacedBuilding[];
  crew: CrewMemberData[];
  stats: {
    zombiesKilled: number;
    banditsKilled: number;
    daysSurvived: number;
    tradesCompleted: number;
  };
  visitedStationFort?: boolean;
  defeatedBanditTrain?: boolean;
  reachedPragueFort?: boolean;
  tutorialDismissed?: boolean;
  completedGoalIds?: string[];
}

export interface SaveSlotSummary {
  slotId: string;
  label: string;
  exists: boolean;
  savedAt?: number;
  era?: TrainEra;
  day?: number;
  distanceKm?: number;
  crewCount?: number;
  sandboxMode?: boolean;
}

export type ServiceStopKind = 'water_tower' | 'fuel_crane' | 'maintenance_pit';

export interface RadarBlip {
  zOffset: number; // relative to locomotive nose (positive ahead, negative behind)
  kind:
    | 'enemy'
    | 'fort'
    | 'bandit_train'
    | 'dreadnought'
    | 'market_train'
    | 'event'
    | 'station'
    | 'service_stop';
}

export type ActiveModal =
  | 'none'
  | 'inventory'
  | 'upgrade'
  | 'crew'
  | 'market'
  | 'map'
  | 'station'
  | 'bandit_victory'
  | 'victory'
  | 'pause'
  | 'gameover';

export interface CabTelemetry {
  throttlePct: number; // 0..100 continuous manual lever
  brakeEngaged: boolean;
  headlightOn: boolean;
  floodlightsOn: boolean;
  boilerPressureBar: number; // 0..18 bar (or RPM/Flux equivalent)
  engineTempC: number; // 20..120 °C
  voltageV: number; // 24V / 110V / 750V nominal
  brakePipeBar: number; // 0..5.5 bar
  electricalLoadPct: number; // 0..150%
  trainMassTons: number;
  gradePct: number; // negative downhill, positive uphill
  wheelSlip: boolean;
  brakingDistM: number;
  slackJolt: number; // 0..1 coupler tug intensity
}

export interface GameHudSnapshot {
  phase: 'title' | 'playing' | 'paused' | 'gameover';
  era: TrainEra;
  biome: BiomeType;
  weather: WeatherType;
  currentNodeId: string;
  nextNodeId: string;
  segmentProgressKm: number;
  segmentTotalKm: number;
  atStationFort: boolean;
  stationApproachMeters: number | null;
  obstacleAlert: { kind: ObstacleKind; distanceM: number } | null;
  tracksideEventAlert: { kind: TracksideEventKind; label: string; distanceM: number } | null;
  radioFeed: string;
  carCount: number;
  carTypes: CarType[];
  carIntegrity: number[];
  battleCarModes: TurretMode[];
  maxCars: number;
  hasCowcatcher: boolean;
  inTunnel: boolean;
  onBridge: boolean;
  birdsEyeView: boolean;
  expeditionLoops: number;
  radarBlips: RadarBlip[];
  engineCondition: number; // 0..100
  engineAgeKm: number;
  upgradeProgress: UpgradeProgressState | null;
  breakdown: EngineBreakdownState | null;
  hasRailwayCrane: boolean;
  craneRecovery: {
    active: boolean;
    label: string;
    progressPct: number;
  } | null;
  activeVehicle: {
    kind: VehicleKind;
    label: string;
    hp: number;
    maxHp: number;
    fuel: number;
    maxFuel: number;
    ammo: number;
    maxAmmo: number;
    speedKmh: number;
    canFire: boolean;
    fireReady: boolean;
    reloadPct: number; // 0..100 while reloading
    damagedMobility: boolean;
    terrainDrag: 'CLEAR' | 'MUD' | 'SNOW' | 'DECK';
    onRamp: boolean;
    rampOpen: boolean;
  } | null;
  serviceStopNearby: {
    kind: ServiceStopKind;
    label: string;
    detail: string;
    used: boolean;
  } | null;
  crewStaffing: {
    mechanics: number;
    stokers: number;
    gunners: number;
    reloadSpeedMult: number;
    craneSpeedMult: number;
  };
  trainCompass: {
    visible: boolean;
    distanceM: number;
    angleDeg: number; // CSS rotate deg pointing toward train from screen center
  } | null;
  rampCarNearby: {
    carIndex: number;
    carType: 'garage_civilian' | 'garage_military';
    deployed: boolean;
    civKind?: 'civ_bike' | 'civ_car';
  } | null;
  derelictCarNearby: {
    label: string;
    hasCrane: boolean;
  } | null;
  throttle: ThrottleLevel;
  speedKmh: number;
  fuel: number;
  maxFuel: number;
  water: number;
  maxWater: number;
  powerUsed: number;
  powerCapacity: number;
  distanceKm: number;
  day: number;
  timeOfDay: number;
  stoppedDuration: number;
  threatLevel: number;
  activeEnemies: number;
  cab: CabTelemetry;
  player: {
    hp: number;
    maxHp: number;
    stamina: number;
    maxStamina: number;
    hunger: number;
    maxHunger: number;
    bodyTempC: number;
    bleeding: boolean;
    sheltered: boolean;
    coldRisk: boolean;
    equippedWeapon: ItemId;
    onTrain: boolean;
    flashlightOn: boolean;
    nearPrompt: string | null;
  };
  inventory: Partial<Record<ItemId, number>>;
  buildingsCount: number;
  hasWorkbench: boolean;
  hasStove: boolean;
  crew: CrewMemberData[];
  encounter: {
    type: EncounterType;
    timeRemaining: number;
    banditsAlive: number;
    banditTrainHp?: number;
    banditTrainMaxHp?: number;
    banditCrashing?: boolean;
    isDreadnought?: boolean;
    offers: MarketOffer[];
    recruitAvailable: boolean;
  };
  howitzer: {
    hasCar: boolean;
    aiming: boolean;
    ready: boolean;
    cooldown: number;
    shells: number;
    flareShells: number;
    shellMode: 'he' | 'flare';
    targetDistM: number;
    elevationDeg: number;
    enemyFortsNearby: number;
  };
  stationOffers: MarketOffer[];
  buildMode: {
    active: boolean;
    tool: BuildTool;
    selectedType: BuildingType;
    movingBuildingId: string | null;
    hoverInfo: {
      carIndex: number;
      carType: CarType;
      valid: boolean;
      reason?: string;
      upgradeFromName?: string;
      upgradeCost?: Partial<Record<ItemId, number>>;
      existingBuilding?: {
        id: string;
        type: BuildingType;
        name: string;
        hp: number;
        maxHp: number;
        repairCostScrap: number;
        refund: Partial<Record<ItemId, number>>;
      };
    } | null;
  };
  stats: {
    zombiesKilled: number;
    banditsKilled: number;
    daysSurvived: number;
    tradesCompleted: number;
  };
  goals: MissionGoal[];
  tutorialDismissed: boolean;
  notifications: Array<{ id: number; text: string; tone: 'info' | 'warn' | 'danger' | 'good' }>;
  muted: boolean;
  sandboxUnlocked: boolean;
  sandboxMode: boolean;
  sandboxGodMode: boolean;
  sandboxInfiniteResources: boolean;
  sandboxTimeFrozen: boolean;
  victoryPending: boolean;
  gameOverReason?: string;
}

export type SandboxSpawnKind =
  | 'zombie_wave'
  | 'brute'
  | 'sprinter'
  | 'bandit_train'
  | 'dreadnought'
  | 'market_train'
  | 'enemy_fort'
  | 'military_base'
  | 'derelict_car'
  | 'trackside_event'
  | 'clear_enemies'
  | 'give_all_items'
  | 'heal_refill';

export interface MissionGoal {
  id: string;
  title: string;
  detail: string;
  done: boolean;
  progressText: string;
}
