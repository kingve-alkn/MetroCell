import React from 'react';
import {
  BIOME_INFO,
  BUILDING_DEFS,
  CAR_TYPE_DEFS,
  ERA_SPECS,
  ITEM_DEFS,
  OBSTACLE_INFO,
  ROUTE_NODES,
  WEATHER_INFO,
  eraRank,
} from '../game/data';
import {
  ActiveModal,
  BuildTool,
  BuildingType,
  ControlMode,
  GameHudSnapshot,
  ItemId,
  ThrottleLevel,
} from '../game/types';
import {
  AlertTriangle,
  Backpack,
  Binoculars,
  Castle,
  Check,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Cpu,
  Crosshair,
  Droplets,
  Flame,
  Flashlight,
  Gauge,
  Hammer,
  Heart,
  Lock,
  Map as MapIcon,
  Move,
  Pause,
  Shield,
  Sparkles,
  Target,
  Thermometer,
  TrainFront,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { DriverCabConsole } from './DriverCabConsole';

interface GameHUDProps {
  hud: GameHudSnapshot;
  activeModal: ActiveModal;
  cabOpen: boolean;
  controlMode: ControlMode;
  onToggleCab: () => void;
  onOpenModal: (modal: ActiveModal) => void;
  onSetThrottle: (level: ThrottleLevel) => void;
  onSetThrottlePct: (pct: number) => void;
  onToggleBrake: () => void;
  onToggleHeadlight: () => void;
  onToggleFloodlights: () => void;
  onToggleFlashlight: () => void;
  onBlowHorn: () => void;
  onRefuel: () => void;
  onRefillWater: () => void;
  onEquipWeapon: (id: ItemId) => void;
  onUseConsumable: (id: ItemId) => void;
  onToggleBuildMode: (active: boolean, type?: BuildingType, tool?: BuildTool) => void;
  onSetBuildTool: (tool: BuildTool) => void;
  onToggleHowitzer: () => void;
  onToggleHowitzerShellMode: () => void;
  onToggleMute: () => void;
  onToggleTutorial: (dismissed: boolean) => void;
  onToggleBirdsEye: () => void;
  onRepairBreakdown: () => void;
  onToggleRamp: () => void;
  onSwapCivVehicle: (carIndex: number) => void;
  onExitVehicle: () => void;
  onRepairVehicle: () => void;
  onSalvageDerelict: () => void;
  sandboxOpen?: boolean;
  onToggleSandboxPanel?: () => void;
}

const WEAPON_SLOTS: Array<{ id: ItemId; keyLabel: string }> = [
  { id: 'crowbar', keyLabel: '1' },
  { id: 'pistol', keyLabel: '2' },
  { id: 'shotgun', keyLabel: '3' },
  { id: 'rifle', keyLabel: '4' },
];

const BUILD_LIST: BuildingType[] = [
  'barricade_wood',
  'barricade_steel',
  'electric_fence',
  'planter',
  'workbench',
  'stove',
  'storage',
  'bunk',
  'turret',
  'generator',
  'floodlight',
];

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  activeModal,
  cabOpen,
  controlMode,
  onToggleCab,
  onOpenModal,
  onSetThrottle,
  onSetThrottlePct,
  onToggleBrake,
  onToggleHeadlight,
  onToggleFloodlights,
  onToggleFlashlight,
  onBlowHorn,
  onRefuel,
  onRefillWater,
  onEquipWeapon,
  onUseConsumable,
  onToggleBuildMode,
  onSetBuildTool,
  onToggleHowitzer,
  onToggleHowitzerShellMode,
  onToggleMute,
  onToggleTutorial,
  onToggleBirdsEye,
  onRepairBreakdown,
  onToggleRamp,
  onSwapCivVehicle,
  onExitVehicle,
  onRepairVehicle,
  onSalvageDerelict,
  sandboxOpen,
  onToggleSandboxPanel,
}) => {
  const [dockCollapsed, setDockCollapsed] = React.useState(false);
  const [goalsExpanded, setGoalsExpanded] = React.useState(false);
  const isMobile = controlMode === 'mobile';

  const eraSpec = ERA_SPECS[hud.era];
  const fuelPct = Math.min(100, Math.round((hud.fuel / Math.max(1, hud.maxFuel)) * 100));
  const waterPct = Math.min(100, Math.round((hud.water / Math.max(1, hud.maxWater)) * 100));
  const hpPct = Math.round((hud.player.hp / hud.player.maxHp) * 100);
  const hungerPct = Math.round((hud.player.hunger / hud.player.maxHunger) * 100);
  const staminaPct = Math.round((hud.player.stamina / hud.player.maxStamina) * 100);

  const curNode = ROUTE_NODES.find((n) => n.id === hud.currentNodeId) || ROUTE_NODES[0];
  const nextNode = ROUTE_NODES.find((n) => n.id === hud.nextNodeId) || ROUTE_NODES[1];
  const biomeMeta = BIOME_INFO[hud.biome];
  const weatherMeta = WEATHER_INFO[hud.weather];
  const segPct = Math.min(
    100,
    Math.round((hud.segmentProgressKm / Math.max(0.5, hud.segmentTotalKm)) * 100),
  );

  const isNight = Math.sin(hud.timeOfDay * Math.PI * 2) < -0.1;
  const completedGoalsCount = hud.goals.filter((g) => g.done).length;
  const activeGoal = hud.goals.find((g) => !g.done) || hud.goals[hud.goals.length - 1];

  return (
    <>
      {hud.player.hunger <= 0 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-20 pointer-events-none hunger-perimeter-pulse"
        />
      )}
      <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2 sm:p-3 md:p-4">
        {/* TOP PERIMETER CLUSTER */}
        <div className="flex items-start justify-between gap-2 sm:gap-3">
          {/* Top-Left: Survivor Vitals, Train Core & Optional Beginner Guide */}
          <div className="pointer-events-auto flex flex-col gap-1.5 sm:gap-2 max-w-[192px] sm:max-w-[300px]">
            {/* Survivor Bars */}
            <div className="bg-[#14171c]/95 border border-zinc-700/90 rounded px-2 sm:px-3 py-1.5 sm:py-2 shadow-lg">
              <div className="flex items-center justify-between gap-4 mb-1.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-100">
                  <Heart className="w-3.5 h-3.5 text-red-500" />
                  <span className="font-mono-num">{hud.player.hp}</span>
                </div>
                <div className="flex-1 h-2 bg-zinc-800 rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-red-600 transition-all duration-150"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono-num text-amber-400 font-semibold">
                  {hud.player.onTrain ? 'ON TRAIN' : 'OFF TRAIN'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <div
                    className={`flex justify-between mb-0.5 ${
                      hud.player.hunger <= 0 ? 'text-red-400 font-bold' : 'text-zinc-400'
                    }`}
                  >
                    <span>{hud.player.hunger <= 0 ? 'STARVING!' : 'Hunger'}</span>
                    <span className="font-mono-num">{hud.player.hunger}%</span>
                  </div>
                  <div className="h-1.5 bg-zinc-800 rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-orange-500"
                      style={{ width: `${hungerPct}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-zinc-400 mb-0.5">
                    <span>Stamina</span>
                    <span className="font-mono-num">{hud.player.stamina}%</span>
                  </div>
                  <div className="h-1.5 bg-zinc-800 rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-sky-400"
                      style={{ width: `${staminaPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Body Temp, Shelter & Bleeding Status */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 mt-2 pt-1.5 border-t border-zinc-800 text-[10px]">
                <span
                  className={`flex items-center gap-1 font-mono-num font-bold ${
                    hud.player.coldRisk ? 'text-sky-300' : 'text-amber-300'
                  }`}
                >
                  <Thermometer className="w-3 h-3" />
                  {hud.player.bodyTempC.toFixed(1)}°C
                  {hud.player.coldRisk && ' (HYPOTHERMIA)'}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded border font-semibold ${
                    hud.player.sheltered
                      ? 'bg-emerald-950/70 border-emerald-700 text-emerald-300'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                  }`}
                >
                  {hud.player.sheltered ? 'Sheltered' : 'Exposed'}
                </span>
                {hud.player.bleeding && (
                  <span className="px-1.5 py-0.5 rounded bg-red-900 border border-red-500 text-red-100 font-bold">
                    BLEEDING!
                  </span>
                )}
              </div>
            </div>

            {/* Locomotive Era & Fuel */}
            <div className="bg-[#14171c]/95 border border-zinc-700/90 rounded px-3 py-2 shadow-lg">
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-1.5">
                  <TrainFront className="w-3.5 h-3.5" style={{ color: eraSpec.accentColor }} />
                  <span className="text-xs font-bold text-zinc-100">{eraSpec.name}</span>
                </div>
                <div className="flex items-center gap-1.5 font-mono-num text-xs">
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                      hud.breakdown
                        ? 'bg-red-950/90 border-red-500 text-red-200'
                        : hud.engineCondition < 45
                          ? 'bg-red-950/70 border-red-700 text-red-300'
                          : hud.engineCondition < 75
                            ? 'bg-amber-950/70 border-amber-700 text-amber-300'
                            : 'bg-emerald-950/60 border-emerald-800 text-emerald-300'
                    }`}
                    title={`Engine condition · Age: ${hud.engineAgeKm.toFixed(1)} km`}
                  >
                    {Math.round(hud.engineCondition)}%
                  </span>
                  <span className="font-bold text-amber-400">{hud.speedKmh} km/h</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <div className="flex justify-between text-[11px] text-zinc-400 mb-0.5">
                    <span>{eraSpec.fuelName}</span>
                    <span className="font-mono-num">
                      {hud.fuel.toFixed(0)}/{hud.maxFuel}
                    </span>
                  </div>
                  <div className="h-1.5 bg-zinc-800 rounded-sm overflow-hidden">
                    <div
                      className="h-full transition-all duration-150"
                      style={{
                        width: `${fuelPct}%`,
                        backgroundColor: fuelPct < 20 ? '#ef4444' : eraSpec.accentColor,
                      }}
                    />
                  </div>
                </div>
                <button
                  onClick={onRefuel}
                  title="Load Fuel"
                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-amber-600 hover:text-zinc-950 border border-zinc-600 text-[11px] font-bold text-zinc-200 transition-colors cursor-pointer"
                >
                  +Refuel
                </button>
              </div>

              {hud.era === 'steam' && (
                <div className="flex items-center gap-2 mt-1.5">
                  <div className="flex-1">
                    <div className="flex justify-between text-[11px] text-zinc-400 mb-0.5">
                      <span className="flex items-center gap-1">
                        <Droplets className="w-3 h-3 text-sky-400" />
                        Boiler Water
                      </span>
                      <span className="font-mono-num">
                        {hud.water.toFixed(0)}/{hud.maxWater}
                      </span>
                    </div>
                    <div className="h-1.5 bg-zinc-800 rounded-sm overflow-hidden">
                      <div
                        className="h-full transition-all duration-150 bg-sky-500"
                        style={{ width: `${waterPct}%` }}
                      />
                    </div>
                  </div>
                  <button
                    onClick={onRefillWater}
                    title="Melt snow/ice (+24 Water) or pump free at Station Forts"
                    className="px-2 py-1 rounded bg-zinc-800 hover:bg-sky-600 hover:text-zinc-950 border border-zinc-600 text-[11px] font-bold text-sky-200 transition-colors cursor-pointer"
                  >
                    +Water
                  </button>
                </div>
              )}

              {hud.throttle === 0 && (
                <div className="mt-2 pt-1.5 border-t border-zinc-800">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1 text-red-400 font-semibold">
                      <AlertTriangle className="w-3 h-3" />
                      Stopped Threat ({hud.stoppedDuration}s)
                    </span>
                    <span className="font-mono-num text-red-300">{hud.threatLevel}%</span>
                  </div>
                  <div className="h-1.5 bg-zinc-800 rounded-sm overflow-hidden mt-0.5">
                    <div
                      className="h-full bg-red-600 transition-all duration-150"
                      style={{ width: `${hud.threatLevel}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Compact Beginner Quick-Start Guide (hidden on mobile during aim/creative to keep thumbs clear) */}
            {!hud.tutorialDismissed && !(isMobile && (hud.howitzer.aiming || sandboxOpen)) && (
              <div className="bg-[#14171c]/95 border border-amber-600/70 rounded px-3 py-2 shadow-lg text-[11px]">
                <div className="flex items-center justify-between gap-2 mb-1.5 pb-1 border-b border-zinc-800">
                  <span className="font-bold uppercase tracking-wider text-amber-400">
                    Quick Start Guide
                  </span>
                  <button
                    onClick={() => onToggleTutorial(true)}
                    className="text-zinc-400 hover:text-white cursor-pointer"
                    title="Hide Quick Guide"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <ul className="space-y-1 text-zinc-300 leading-snug">
                  {isMobile ? (
                    <>
                      <li>
                        <span className="font-mono-num text-amber-300 font-bold">Left Stick</span>{' '}
                        Move (full push = Sprint)
                      </li>
                      <li>
                        <span className="font-mono-num text-amber-300 font-bold">Right Stick</span>{' '}
                        Aim · <span className="font-mono-num text-amber-300 font-bold">FIRE</span>{' '}
                        Shoot
                      </li>
                      <li>
                        Tap <span className="font-mono-num text-amber-300 font-bold">Action</span>{' '}
                        to loot / harvest / rest
                      </li>
                    </>
                  ) : (
                    <>
                      <li>
                        <span className="font-mono-num text-amber-300 font-bold">WASD</span> Move ·{' '}
                        <span className="font-mono-num text-amber-300 font-bold">Q</span> Orbit Camera
                      </li>
                      <li>
                        <span className="font-mono-num text-amber-300 font-bold">Click / Space</span>{' '}
                        Attack · <span className="font-mono-num text-amber-300 font-bold">E</span> Loot /
                        Crops / Rest
                      </li>
                      <li>
                        <span className="font-mono-num text-amber-300 font-bold">B</span> Build Defenses ·{' '}
                        <span className="font-mono-num text-amber-300 font-bold">K</span> Driver Cab
                      </li>
                      <li>
                        <span className="font-mono-num text-amber-300 font-bold">M</span> Rail Map ·{' '}
                        <span className="font-mono-num text-amber-300 font-bold">L</span> Flashlight ·{' '}
                        <span className="font-mono-num text-amber-300 font-bold">F</span> Brake
                      </li>
                    </>
                  )}
                </ul>
                <button
                  onClick={() => onToggleTutorial(true)}
                  className="mt-2 w-full py-1 rounded bg-zinc-800 hover:bg-amber-600 hover:text-zinc-950 border border-zinc-700 text-[10px] font-bold text-zinc-200 transition-colors cursor-pointer"
                >
                  Got It
                </button>
              </div>
            )}
          </div>

          {/* Top-Center: Track Threat Radar, Passage Badge, Notifications, Station Fort & Alerts */}
          <div className="flex flex-col items-center gap-1.5 max-w-md w-full px-1">
            {/* Compact Diegetic Track Threat Radar Strip */}
            <div className="relative w-full max-w-[270px] h-5 rounded bg-[#101318]/90 border border-zinc-700/80 overflow-hidden shadow">
              <div className="absolute inset-x-2 top-1/2 -translate-y-1/2 h-[1px] bg-zinc-700" />
              {/* Your consist bar centered slightly left of center for forward lookahead */}
              <div
                className="absolute top-1/2 -translate-y-1/2 h-2 rounded-sm bg-amber-500/85 border border-amber-300"
                style={{ left: '42%', width: `${Math.min(18, Math.max(6, hud.carCount * 2))}%` }}
                title="Your Train"
              />
              {hud.radarBlips.map((blip, i) => {
                // Map -90..+90m Z offset -> 4%..96% horizontally (forward = right)
                const pct = Math.max(4, Math.min(96, 50 + (blip.zOffset / 95) * 46));
                const colorClass =
                  blip.kind === 'dreadnought'
                    ? 'w-2.5 h-2.5 bg-red-400 border border-white'
                    : blip.kind === 'bandit_train'
                      ? 'w-2 h-2 bg-red-500'
                      : blip.kind === 'fort'
                        ? 'w-2 h-2 bg-orange-400'
                        : blip.kind === 'market_train'
                          ? 'w-2 h-2 bg-emerald-400'
                          : blip.kind === 'station'
                            ? 'w-2 h-2 bg-sky-400'
                            : blip.kind === 'service_stop'
                              ? 'w-2 h-2 bg-cyan-300'
                              : blip.kind === 'event'
                                ? 'w-2 h-2 bg-amber-300'
                                : 'w-1.5 h-1.5 bg-red-500/90';
                return (
                  <span
                    key={i}
                    className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-sm ${colorClass}`}
                    style={{ left: `${pct}%` }}
                  />
                );
              })}
              <span className="absolute left-1 top-1/2 -translate-y-1/2 text-[8px] font-mono-num text-zinc-500">
                R
              </span>
              <span className="absolute right-1 top-1/2 -translate-y-1/2 text-[8px] font-mono-num text-zinc-500">
                FWD
              </span>
            </div>

            {(hud.inTunnel || hud.onBridge) && (
              <div className="px-2.5 py-0.5 rounded bg-[#14181e]/95 border border-amber-500/70 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                {hud.inTunnel ? 'Inside Rail Tunnel' : 'Trestle Bridge'}
              </div>
            )}

            {hud.trainCompass?.visible && (
              <div className="pointer-events-none flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#101318]/92 border border-amber-500/80 text-[11px] font-mono-num font-bold text-amber-300 shadow">
                <span
                  className="inline-block text-amber-400 leading-none"
                  style={{ transform: `rotate(${Math.round(hud.trainCompass.angleDeg)}deg)` }}
                >
                  ▲
                </span>
                <span>TRAIN {hud.trainCompass.distanceM}m</span>
              </div>
            )}

            {hud.craneRecovery?.active && (
              <div className="pointer-events-auto w-full max-w-[300px] px-3 py-1.5 rounded bg-[#1e1a0e]/95 border border-amber-400 shadow-lg text-xs">
                <div className="flex items-center justify-between gap-2 text-amber-200 font-bold">
                  <span className="truncate">{hud.craneRecovery.label}</span>
                  <span className="font-mono-num text-amber-300 shrink-0">
                    {hud.craneRecovery.progressPct}%
                  </span>
                </div>
                <div className="h-1.5 bg-zinc-900 rounded-sm overflow-hidden mt-1 border border-amber-900/70">
                  <div
                    className="h-full bg-amber-400 transition-all duration-150"
                    style={{ width: `${hud.craneRecovery.progressPct}%` }}
                  />
                </div>
              </div>
            )}

            {hud.upgradeProgress && (
              <div className="pointer-events-auto w-full max-w-[300px] px-3 py-1.5 rounded bg-[#1d1810]/95 border border-amber-500/90 shadow-lg text-xs">
                <div className="flex items-center justify-between gap-2 text-amber-200 font-bold">
                  <span className="flex items-center gap-1.5 truncate">
                    <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">
                      Refit → {ERA_SPECS[hud.upgradeProgress.targetEra].name}
                    </span>
                  </span>
                  <span className="font-mono-num text-amber-300 shrink-0">
                    {Math.max(
                      0,
                      Math.ceil(hud.upgradeProgress.totalSec - hud.upgradeProgress.elapsedSec),
                    )}
                    s
                  </span>
                </div>
                <div className="h-1.5 bg-zinc-900 rounded-sm overflow-hidden mt-1 border border-amber-900/60">
                  <div
                    className="h-full bg-amber-400 transition-all duration-150"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (hud.upgradeProgress.elapsedSec /
                            Math.max(1, hud.upgradeProgress.totalSec)) *
                            100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {hud.breakdown && (() => {
              const bd = hud.breakdown;
              const pct = Math.min(
                100,
                Math.round((bd.repairProgress / Math.max(1, bd.requiredSec)) * 100),
              );
              const labelMap: Record<typeof bd.kind, string> = {
                boiler_leak: 'Boiler Steam Leak',
                fuel_injector: 'Clogged Fuel Injector',
                axle_seize: 'Seized Drive Axle',
                cooling_failure: 'Cooling Failure',
              };
              return (
                <div className="pointer-events-auto flex items-center gap-2.5 w-full max-w-[330px] px-3 py-1.5 rounded bg-[#2b1012]/95 border border-red-500 shadow-lg text-xs">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 text-red-100 font-bold">
                      <span className="truncate">{labelMap[bd.kind]}</span>
                      <span className="font-mono-num text-red-300 shrink-0">{pct}%</span>
                    </div>
                    <div className="h-1.5 bg-red-950 rounded-sm overflow-hidden mt-1 border border-red-800/70">
                      <div
                        className="h-full bg-red-400 transition-all duration-150"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  <button
                    onClick={onRepairBreakdown}
                    className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                  >
                    Repair
                  </button>
                </div>
              );
            })()}

            {hud.tracksideEventAlert && (
              <div className="pointer-events-auto flex items-center gap-2.5 px-3.5 py-1.5 rounded border bg-[#112027]/95 border-amber-400 text-amber-100 shadow-lg text-xs">
                <span className="font-bold uppercase tracking-wider font-mono-num">
                  Flare: {hud.tracksideEventAlert.label} ({hud.tracksideEventAlert.distanceM}m)
                </span>
                <button
                  onClick={onToggleBrake}
                  className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[11px] cursor-pointer"
                >
                  Stop
                </button>
              </div>
            )}

            {hud.obstacleAlert && (
              <div className="pointer-events-auto flex items-center gap-3 px-4 py-2 rounded border bg-[#2c1114]/95 border-red-500 text-red-100 shadow-lg">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <div className="text-xs">
                  <div className="font-bold uppercase tracking-wider font-mono-num">
                    TRACK BLOCKADE: {OBSTACLE_INFO[hud.obstacleAlert.kind].name} (
                    {hud.obstacleAlert.distanceM}m)
                  </div>
                  <div className="text-[11px] opacity-90">
                    {hud.hasCowcatcher && !OBSTACLE_INFO[hud.obstacleAlert.kind].heavy
                      ? 'Cowcatcher armed to smash right through!'
                      : 'Pull Brake [F], step off and dismantle [E] ahead of loco!'}
                  </div>
                </div>
                <button
                  onClick={onToggleBrake}
                  className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-bold text-xs shrink-0 cursor-pointer"
                >
                  Pull Brake
                </button>
              </div>
            )}

            {hud.stationApproachMeters !== null && !hud.atStationFort && (
              <div className="pointer-events-auto flex items-center gap-3 px-4 py-2 rounded border bg-[#10202b]/95 border-amber-500 text-amber-100 shadow-lg">
                <Castle className="w-4 h-4 text-amber-400 shrink-0" />
                <div className="text-xs">
                  <div className="font-bold uppercase tracking-wider font-mono-num">
                    Station Fort Ahead ({hud.stationApproachMeters}m)
                  </div>
                  <div className="text-[11px] opacity-85">
                    Pull Brake [F] or use Cab [K] along the platform to dock!
                  </div>
                </div>
                <button
                  onClick={onToggleBrake}
                  className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-bold text-xs shrink-0 cursor-pointer"
                >
                  Pull Brake
                </button>
              </div>
            )}

            {hud.atStationFort && (
              <div className="pointer-events-auto flex items-center gap-3 px-4 py-2 rounded border bg-[#0f2230]/95 border-sky-500 text-sky-100 shadow-lg">
                <Castle className="w-4 h-4 text-sky-400 shrink-0" />
                <div className="text-xs">
                  <div className="font-bold uppercase tracking-wider">{curNode.name}</div>
                  <div className="text-[11px] opacity-85">
                    Garrison safe zone · Repair cars, barter &amp; hire crew
                  </div>
                </div>
                <button
                  onClick={() => onOpenModal('station')}
                  className="px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-zinc-950 font-bold text-xs shrink-0 cursor-pointer"
                >
                  Enter Fort
                </button>
              </div>
            )}

            {hud.encounter.type !== 'none' && (
              <div
                className={`pointer-events-auto flex items-center gap-3 px-4 py-2 rounded border shadow-lg ${
                  hud.encounter.type === 'market'
                    ? 'bg-[#10261e]/95 border-emerald-500 text-emerald-100'
                    : hud.encounter.type === 'bandit_wreck'
                      ? 'bg-[#2a1d10]/95 border-amber-500 text-amber-100'
                      : 'bg-[#2a1215]/95 border-red-500 text-red-100'
                }`}
              >
                <div className="text-xs min-w-[205px]">
                  <div className="font-bold uppercase tracking-wider">
                    {hud.encounter.type === 'market'
                      ? 'Merchant Train Alongside!'
                      : hud.encounter.type === 'bandit_wreck'
                        ? hud.encounter.banditCrashing
                          ? 'Raider Train Derailing!'
                          : 'Raider Train Destroyed!'
                        : hud.encounter.isDreadnought
                          ? 'BOSS: ARMORED DREADNOUGHT!'
                          : 'RAIDER TRAIN ATTACK!'}
                  </div>
                  <div className="text-[11px] opacity-85 font-mono-num">
                    {hud.encounter.type === 'market'
                      ? `${hud.encounter.timeRemaining}s left on adjacent track`
                      : hud.encounter.type === 'bandit_wreck'
                        ? hud.encounter.banditCrashing
                          ? 'Armored cars crashing off the rails!'
                          : 'Smoking wreck beside your train — choose your action!'
                        : `${hud.encounter.banditsAlive} Raiders active · Full throttle or destroy!`}
                  </div>
                  {hud.encounter.type === 'bandit' &&
                    typeof hud.encounter.banditTrainHp === 'number' &&
                    typeof hud.encounter.banditTrainMaxHp === 'number' &&
                    hud.encounter.banditTrainMaxHp > 0 && (
                      <div className="mt-1">
                        <div className="flex justify-between text-[10px] font-mono-num text-red-200/90">
                          <span>Raider Train Hull</span>
                          <span>
                            {hud.encounter.banditTrainHp}/{hud.encounter.banditTrainMaxHp}
                          </span>
                        </div>
                        <div className="h-1.5 bg-red-950 rounded-sm overflow-hidden mt-0.5 border border-red-800/70">
                          <div
                            className="h-full bg-red-500 transition-all duration-150"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (hud.encounter.banditTrainHp / hud.encounter.banditTrainMaxHp) * 100,
                                ),
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                </div>
                {hud.encounter.type === 'market' && (
                  <button
                    onClick={() => onOpenModal('market')}
                    className="px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs cursor-pointer"
                  >
                    Open Rail Market
                  </button>
                )}
                {hud.encounter.type === 'bandit_wreck' && !hud.encounter.banditCrashing && (
                  <button
                    onClick={() => onOpenModal('bandit_victory')}
                    className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs cursor-pointer"
                  >
                    Loot / Claim Car
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-col items-center gap-1">
              {hud.notifications.slice(0, 2).map((n) => (
                <div
                  key={n.id}
                  className={`px-3 py-1 rounded text-xs font-medium border shadow ${
                    n.tone === 'danger'
                      ? 'bg-red-950/95 border-red-600 text-red-100'
                      : n.tone === 'warn'
                        ? 'bg-amber-950/95 border-amber-600 text-amber-100'
                        : n.tone === 'good'
                          ? 'bg-emerald-950/95 border-emerald-600 text-emerald-100'
                          : 'bg-[#161a20]/95 border-zinc-700 text-zinc-200'
                  }`}
                >
                  {n.text}
                </div>
              ))}
            </div>
          </div>

          {/* Top-Right: Region, Day, Distance, Utility Buttons & Goals Checklist */}
          <div className="pointer-events-auto flex flex-col items-end gap-2">
            <div className="flex items-start gap-2">
              <div className="bg-[#14171c]/95 border border-zinc-700/90 rounded px-3 py-1.5 text-right shadow-lg min-w-[205px]">
                <div className="text-xs font-bold text-zinc-100 font-mono-num">
                  DAY {hud.day} · {isNight ? 'NIGHT' : 'DAY'} · {hud.distanceKm.toFixed(1)} km
                </div>
                <div className="text-[11px] font-bold mt-0.5" style={{ color: biomeMeta.badgeColor }}>
                  {curNode.name} ({curNode.region})
                </div>
                <div className="text-[10px] text-zinc-400 font-mono-num">
                  {biomeMeta.label} · {hud.carCount} Cars
                </div>
                <div
                  className="text-[10px] font-semibold mt-0.5"
                  style={{ color: weatherMeta.badgeColor }}
                >
                  Weather: {weatherMeta.label}
                </div>
                <div className="mt-1">
                  <div className="flex justify-between text-[10px] text-zinc-400 font-mono-num">
                    <span>To {nextNode.name}</span>
                    <span>{segPct}%</span>
                  </div>
                  <div className="h-1 bg-zinc-800 rounded-sm overflow-hidden mt-0.5">
                    <div className="h-full bg-amber-500" style={{ width: `${segPct}%` }} />
                  </div>
                </div>
              </div>

              <button
                onClick={() => onOpenModal(activeModal === 'map' ? 'none' : 'map')}
                className="p-2 rounded bg-[#14171c]/95 border border-zinc-700 text-amber-400 hover:border-amber-500 hover:text-amber-300 cursor-pointer"
                title="Rail Network Map [M]"
              >
                <MapIcon className="w-4 h-4" />
              </button>
              <button
                onClick={onToggleBirdsEye}
                className={`p-2 rounded bg-[#14171c]/95 border cursor-pointer ${
                  hud.birdsEyeView
                    ? 'border-amber-400 text-amber-300 bg-amber-950/60'
                    : 'border-zinc-700 text-zinc-300 hover:border-amber-500 hover:text-white'
                }`}
                title="Bird's-Eye / Binocular View [Z]"
              >
                <Binoculars className="w-4 h-4" />
              </button>
              <button
                onClick={onToggleFlashlight}
                className={`p-2 rounded bg-[#14171c]/95 border cursor-pointer ${
                  hud.player.flashlightOn
                    ? 'border-amber-500 text-amber-300'
                    : 'border-zinc-700 text-zinc-400 hover:border-amber-500 hover:text-white'
                }`}
                title="Toggle Flashlight [L]"
              >
                <Flashlight className="w-4 h-4" />
              </button>
              <button
                onClick={() => onToggleTutorial(!hud.tutorialDismissed)}
                className={`p-2 rounded bg-[#14171c]/95 border cursor-pointer ${
                  !hud.tutorialDismissed
                    ? 'border-amber-500 text-amber-300'
                    : 'border-zinc-700 text-zinc-300 hover:border-amber-500 hover:text-white'
                }`}
                title="Quick Start Guide"
              >
                <CircleHelp className="w-4 h-4" />
              </button>
              <button
                onClick={onToggleMute}
                className="p-2 rounded bg-[#14171c]/95 border border-zinc-700 text-zinc-300 hover:border-amber-500 hover:text-white cursor-pointer"
                title="Mute / Unmute Audio"
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              {hud.sandboxUnlocked && onToggleSandboxPanel && (
                <button
                  type="button"
                  onClick={onToggleSandboxPanel}
                  className={`flex items-center gap-1 px-2 py-2 rounded border text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                    sandboxOpen || hud.sandboxMode
                      ? 'bg-amber-600/30 border-amber-400 text-amber-200'
                      : 'bg-[#14171c]/95 border-amber-700/70 text-amber-400 hover:border-amber-400'
                  }`}
                  title="Creative Sandbox Drawer (` / F9)"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Creative</span>
                </button>
              )}
              <button
                onClick={() => onOpenModal('pause')}
                className="p-2 rounded bg-[#14171c]/95 border border-zinc-700 text-zinc-300 hover:border-amber-500 hover:text-white cursor-pointer"
                title="Pause & Save (Esc)"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>

            {/* Compact Expedition Goals Tracker */}
            {hud.goals.length > 0 && (
              <div className="bg-[#14171c]/95 border border-zinc-700/90 rounded shadow-lg w-[224px] text-xs">
                <button
                  onClick={() => setGoalsExpanded((prev) => !prev)}
                  className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#1a1f26] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Target className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="font-bold uppercase tracking-wider text-[11px] text-amber-300">
                      Goals
                    </span>
                    <span className="text-[10px] font-mono-num text-zinc-400">
                      {completedGoalsCount}/{hud.goals.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!goalsExpanded && activeGoal && (
                      <span className="text-[10px] font-mono-num text-zinc-300">
                        {activeGoal.progressText}
                      </span>
                    )}
                    {goalsExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                    )}
                  </div>
                </button>

                {!goalsExpanded && activeGoal && (
                  <div className="px-2.5 pb-1.5 pt-0.5 border-t border-zinc-800/80 text-[11px]">
                    <div className="font-medium text-zinc-200 truncate">
                      {activeGoal.done ? 'All Goals Complete' : activeGoal.title}
                    </div>
                  </div>
                )}

                {goalsExpanded && (
                  <div className="px-3 pb-2.5 pt-1.5 border-t border-zinc-800 space-y-1.5 max-h-[260px] overflow-y-auto">
                    {hud.goals.map((goal) => (
                      <div
                        key={goal.id}
                        className={`p-1.5 rounded border text-[11px] ${
                          goal.done
                            ? 'bg-emerald-950/35 border-emerald-800/70 text-emerald-200'
                            : 'bg-[#1a1f26] border-zinc-800 text-zinc-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-semibold min-w-0">
                            {goal.done ? (
                              <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                            ) : (
                              <span className="w-2 h-2 rounded-sm border border-amber-400 shrink-0 inline-block" />
                            )}
                            <span className={goal.done ? 'line-through opacity-80 truncate' : 'truncate'}>
                              {goal.title}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono-num text-amber-300 shrink-0">
                            {goal.progressText}
                          </span>
                        </div>
                        <div className="text-[10px] text-zinc-400 mt-0.5 pl-4">{goal.detail}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* BOTTOM INTERACTION PROMPT + HOWITZER SIGHT STRIP + DRIVER CAB OR ACTION DOCK */}
        <div className="flex flex-col items-center gap-2">
          {hud.howitzer.aiming && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded bg-[#1c1410]/95 border border-orange-500 text-xs shadow-lg">
              <span className="font-bold text-orange-400 uppercase tracking-wider">
                150mm
              </span>
              <span className="font-mono-num text-zinc-200">
                {hud.howitzer.elevationDeg}° · {hud.howitzer.targetDistM}m
              </span>
              <button
                onClick={onToggleHowitzerShellMode}
                className={`px-2 py-0.5 rounded font-bold text-[11px] cursor-pointer border ${
                  hud.howitzer.shellMode === 'flare'
                    ? 'bg-amber-200 text-zinc-950 border-amber-300'
                    : 'bg-orange-950 text-orange-200 border-orange-500/70'
                }`}
              >
                {hud.howitzer.shellMode === 'flare'
                  ? `FLARE: ${hud.howitzer.flareShells}`
                  : `HE: ${hud.howitzer.shells}`}
              </button>
              <span
                className={`font-mono-num font-bold ${
                  hud.howitzer.ready ? 'text-emerald-400' : 'text-zinc-400'
                }`}
              >
                {hud.howitzer.ready
                  ? isMobile
                    ? 'READY'
                    : 'Click/Space'
                  : (hud.howitzer.shellMode === 'flare' ? hud.howitzer.flareShells : hud.howitzer.shells) <= 0
                    ? 'EMPTY'
                    : `${hud.howitzer.cooldown}s`}
              </span>
              <button
                onClick={onToggleHowitzer}
                className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-bold cursor-pointer"
              >
                {isMobile ? 'Exit' : 'Exit [G]'}
              </button>
            </div>
          )}

          {hud.activeVehicle && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded bg-[#161c14]/95 border border-lime-500/80 text-xs shadow-lg">
              <span className="font-bold text-lime-300 uppercase tracking-wider">
                {hud.activeVehicle.label}
              </span>
              <span className="font-mono-num text-zinc-200">
                {hud.activeVehicle.speedKmh} km/h · HP {hud.activeVehicle.hp}/{hud.activeVehicle.maxHp}
              </span>
              <span
                className={`font-mono-num font-bold text-[11px] ${
                  hud.activeVehicle.fuel <= hud.activeVehicle.maxFuel * 0.2 ? 'text-red-400' : 'text-amber-300'
                }`}
              >
                FUEL {hud.activeVehicle.fuel.toFixed(0)}/{hud.activeVehicle.maxFuel}
              </span>
              {hud.activeVehicle.terrainDrag !== 'CLEAR' && (
                <span className="px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-600 text-sky-300 font-bold text-[10px]">
                  {hud.activeVehicle.terrainDrag}
                </span>
              )}
              {hud.activeVehicle.damagedMobility && (
                <span className="px-1.5 py-0.5 rounded bg-red-700/90 text-white font-bold text-[10px]">
                  {hud.activeVehicle.kind === 'mil_tank' ? 'TRACK DMG' : 'TIRE DMG'}
                </span>
              )}
              {hud.activeVehicle.onRamp && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/90 text-zinc-950 font-bold text-[10px]">
                  ON RAMP
                </span>
              )}
              {hud.activeVehicle.canFire && (
                <span
                  className={`font-mono-num font-bold text-[11px] ${
                    hud.activeVehicle.ammo <= 0
                      ? 'text-red-400'
                      : hud.activeVehicle.fireReady
                        ? 'text-emerald-400'
                        : 'text-zinc-400'
                  }`}
                >
                  {hud.activeVehicle.ammo <= 0
                    ? 'NO 75mm'
                    : hud.activeVehicle.fireReady
                      ? `75mm RDY (${hud.activeVehicle.ammo}/${hud.activeVehicle.maxAmmo})`
                      : `LOAD ${hud.activeVehicle.reloadPct}% (${hud.activeVehicle.ammo})`}
                </span>
              )}
              {hud.activeVehicle.hp < hud.activeVehicle.maxHp && (
                <button
                  onClick={onRepairVehicle}
                  className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-500 text-zinc-950 text-[11px] font-bold cursor-pointer"
                  title="Patch armor & tires/tracks (3 Scrap)"
                >
                  {isMobile ? 'Repair' : 'Repair [R]'}
                </button>
              )}
              <button
                onClick={onToggleRamp}
                className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-amber-300 text-[11px] font-bold cursor-pointer"
              >
                {hud.activeVehicle.rampOpen ? 'Raise Ramp' : 'Lower Ramp'}
              </button>
              <button
                onClick={onExitVehicle}
                className="px-2.5 py-0.5 rounded bg-lime-600 hover:bg-lime-500 text-zinc-950 text-[11px] font-bold cursor-pointer"
              >
                {isMobile ? 'Exit / Stow' : 'Exit / Stow [E]'}
              </button>
            </div>
          )}

          {!hud.activeVehicle && hud.serviceStopNearby && (
            <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded bg-[#0f1c24]/95 border border-cyan-500/80 text-xs shadow-lg">
              <span className="font-bold text-cyan-300">{hud.serviceStopNearby.label}</span>
              <span className="text-zinc-300 text-[11px]">
                {hud.serviceStopNearby.used ? 'Reserves depleted' : hud.serviceStopNearby.detail}
              </span>
            </div>
          )}

          {!hud.activeVehicle && hud.rampCarNearby && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded bg-[#181a1f]/95 border border-amber-500/80 text-xs shadow-lg">
              <span className="font-bold text-amber-300">
                {hud.rampCarNearby.carType === 'garage_military' ? 'Armor Carrier' : 'Auto Carrier'}
              </span>
              <button
                onClick={onToggleRamp}
                className="px-2.5 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[11px] cursor-pointer"
              >
                {hud.rampCarNearby.deployed ? 'Raise Ramp' : 'Lower Ramp'}
              </button>
              {hud.rampCarNearby.carType === 'garage_civilian' && hud.rampCarNearby.civKind && (
                <button
                  onClick={() => onSwapCivVehicle(hud.rampCarNearby!.carIndex)}
                  className="px-2.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-200 font-bold text-[11px] cursor-pointer"
                >
                  Swap to {hud.rampCarNearby.civKind === 'civ_car' ? 'Scavenger Bike' : '4×4 Car'}
                </button>
              )}
            </div>
          )}

          {!hud.activeVehicle && hud.derelictCarNearby && (
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded bg-[#21190e]/95 border border-amber-400 text-xs shadow-lg">
              <span className="font-bold text-amber-200">
                Derelict {hud.derelictCarNearby.label}
              </span>
              {hud.derelictCarNearby.hasCrane ? (
                <button
                  onClick={onSalvageDerelict}
                  className="px-2.5 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[11px] cursor-pointer"
                >
                  Hoist with Crane
                </button>
              ) : (
                <span className="text-[11px] text-red-300 font-semibold">
                  Needs Railway Crane Car to Lift
                </span>
              )}
            </div>
          )}

          {!isMobile && hud.player.nearPrompt && (
            <div className="px-3.5 py-1.5 rounded bg-amber-600 text-zinc-950 font-bold text-xs tracking-wide shadow-lg">
              {hud.player.nearPrompt}
            </div>
          )}

          {cabOpen ? (
            <DriverCabConsole
              hud={hud}
              onSetThrottlePct={onSetThrottlePct}
              onSetThrottleNotch={onSetThrottle}
              onToggleBrake={onToggleBrake}
              onToggleHeadlight={onToggleHeadlight}
              onToggleFloodlights={onToggleFloodlights}
              onBlowHorn={onBlowHorn}
              onRefuel={onRefuel}
              onRefillWater={onRefillWater}
              onClose={onToggleCab}
            />
          ) : (
            <div className="pointer-events-auto flex flex-col items-center max-w-[940px] w-full">
              <button
                onClick={() => setDockCollapsed((c) => !c)}
                className="flex items-center gap-1 px-3 py-0.5 rounded-t bg-[#14171c]/95 border border-b-0 border-zinc-700 text-[11px] text-zinc-400 hover:text-amber-400 cursor-pointer"
              >
                {dockCollapsed ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Show Control Dock</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Hide Panel</span>
                  </>
                )}
              </button>

              {!dockCollapsed && (
                <div className="w-full bg-[#14171c]/95 border border-zinc-700/90 rounded p-2 shadow-2xl flex flex-col gap-2">
                  {/* Compact Build Tools & Blueprints */}
                  {hud.buildMode.active && (
                    <div className="flex flex-col gap-1.5 pb-1.5 border-b border-zinc-800">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => onSetBuildTool('place')}
                            title="Place or Upgrade Structures (Right-click dismantles for 65% refund)"
                            className={`flex items-center gap-1 px-2 py-0.5 rounded border font-bold cursor-pointer transition-colors ${
                              hud.buildMode.tool === 'place'
                                ? 'bg-amber-600 border-amber-400 text-zinc-950'
                                : 'bg-[#1b1f26] border-zinc-700 text-zinc-300 hover:border-zinc-500'
                            }`}
                          >
                            <Hammer className="w-3 h-3" />
                            <span>Build</span>
                          </button>
                          <button
                            onClick={() => onSetBuildTool('move')}
                            title="Relocate built structures for free [V]"
                            className={`flex items-center gap-1 px-2 py-0.5 rounded border font-bold cursor-pointer transition-colors ${
                              hud.buildMode.tool === 'move'
                                ? 'bg-sky-600 border-sky-400 text-zinc-950'
                                : 'bg-[#1b1f26] border-zinc-700 text-zinc-300 hover:border-zinc-500'
                            }`}
                          >
                            <Move className="w-3 h-3" />
                            <span>Move [V]</span>
                          </button>
                          <button
                            onClick={() => onSetBuildTool('repair')}
                            title="Repair damaged structures with Scrap [X]"
                            className={`flex items-center gap-1 px-2 py-0.5 rounded border font-bold cursor-pointer transition-colors ${
                              hud.buildMode.tool === 'repair'
                                ? 'bg-emerald-600 border-emerald-400 text-zinc-950'
                                : 'bg-[#1b1f26] border-zinc-700 text-zinc-300 hover:border-zinc-500'
                            }`}
                          >
                            <Wrench className="w-3 h-3" />
                            <span>Repair [X]</span>
                          </button>
                        </div>

                        {/* Single Concise Status Readout */}
                        <div className="text-[11px] truncate text-right">
                          {hud.buildMode.hoverInfo ? (
                            !hud.buildMode.hoverInfo.valid && hud.buildMode.hoverInfo.reason ? (
                              <span className="text-red-400 font-medium">
                                {hud.buildMode.hoverInfo.reason}
                              </span>
                            ) : hud.buildMode.hoverInfo.upgradeCost ? (
                              <span className="text-yellow-300 font-semibold font-mono-num">
                                Upgrade:{' '}
                                {Object.entries(hud.buildMode.hoverInfo.upgradeCost)
                                  .map(([k, v]) => `${v} ${ITEM_DEFS[k as ItemId].name.split(' ')[0]}`)
                                  .join(', ')}
                              </span>
                            ) : hud.buildMode.tool === 'repair' &&
                              hud.buildMode.hoverInfo.existingBuilding ? (
                              <span className="text-emerald-300 font-mono-num">
                                {hud.buildMode.hoverInfo.existingBuilding.name} ·{' '}
                                {hud.buildMode.hoverInfo.existingBuilding.repairCostScrap} Scrap
                              </span>
                            ) : hud.buildMode.hoverInfo.existingBuilding ? (
                              <span className="text-zinc-300 font-mono-num">
                                {hud.buildMode.hoverInfo.existingBuilding.name} (
                                {hud.buildMode.hoverInfo.existingBuilding.hp}/
                                {hud.buildMode.hoverInfo.existingBuilding.maxHp})
                              </span>
                            ) : (
                              <span className="text-zinc-400">
                                Car #{hud.buildMode.hoverInfo.carIndex + 1} ·{' '}
                                {CAR_TYPE_DEFS[hud.buildMode.hoverInfo.carType].name}
                              </span>
                            )
                          ) : (
                            <span className="text-zinc-500">
                              {hud.buildMode.tool === 'move'
                                ? hud.buildMode.movingBuildingId
                                  ? 'Click blue slot to place (R-Click cancels)'
                                  : 'Click a structure to move'
                                : hud.buildMode.tool === 'repair'
                                  ? 'Click an orange damaged structure'
                                  : 'L-Click Place · R-Click Dismantle'}
                            </span>
                          )}
                        </div>
                      </div>

                      {hud.buildMode.tool === 'place' && (
                        <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
                          {BUILD_LIST.map((bType) => {
                            const def = BUILDING_DEFS[bType];
                            const selected = hud.buildMode.selectedType === bType;
                            const missingWorkbench = Boolean(def.requiresWorkbench && !hud.hasWorkbench);
                            const missingEra = Boolean(
                              def.requiredEra && eraRank(hud.era) < eraRank(def.requiredEra),
                            );
                            const locked = missingWorkbench || missingEra;
                            const canAfford = Object.entries(def.cost).every(
                              ([k, v]) => (hud.inventory[k as ItemId] || 0) >= (v || 0),
                            );
                            const costStr = Object.entries(def.cost)
                              .map(([k, v]) => `${v} ${ITEM_DEFS[k as ItemId].name.split(' ')[0]}`)
                              .join(', ');
                            const zoneNote = def.disallowEnclosed
                              ? 'Open deck car only'
                              : def.indoorBonus
                                ? '+25% durability indoors'
                                : def.edgeOnly
                                  ? 'Car edge slots'
                                  : 'Any car slot';

                            return (
                              <button
                                key={bType}
                                onClick={() => onToggleBuildMode(true, bType, 'place')}
                                title={`${def.description} · ${zoneNote} (${costStr})`}
                                className={`shrink-0 px-2.5 py-1 rounded text-left border text-[11px] cursor-pointer transition-colors ${
                                  selected
                                    ? 'bg-amber-600/25 border-amber-500 text-amber-200'
                                    : locked
                                      ? 'bg-[#12151a] border-zinc-800 text-zinc-500 hover:border-zinc-600 opacity-70'
                                      : canAfford
                                        ? 'bg-[#1b1f26] border-zinc-700 text-zinc-200 hover:border-zinc-500'
                                        : 'bg-[#171a20] border-red-900/40 text-zinc-400 hover:border-red-700/70'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="font-bold leading-tight">{def.name}</span>
                                  {locked && <Lock className="w-2.5 h-2.5 text-zinc-500 shrink-0" />}
                                </div>
                                <div
                                  className={`text-[10px] font-mono-num mt-0.5 ${
                                    locked
                                      ? 'text-zinc-500'
                                      : canAfford
                                        ? 'text-zinc-400'
                                        : 'text-red-400/90'
                                  }`}
                                >
                                  {missingEra
                                    ? 'Diesel Era'
                                    : missingWorkbench
                                      ? 'Needs Workbench'
                                      : costStr}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Main Compact Action Row */}
                  <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap sm:overflow-visible items-center justify-between gap-2 pb-0.5 sm:pb-0">
                    {/* Weapons & Quick Supplies */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {WEAPON_SLOTS.map((w) => {
                        const owned = (hud.inventory[w.id] || 0) > 0;
                        const active = hud.player.equippedWeapon === w.id;
                        return (
                          <button
                            key={w.id}
                            disabled={!owned}
                            onClick={() => onEquipWeapon(w.id)}
                            className={`touch-manipulation px-2.5 py-1.5 rounded border text-xs flex items-center gap-1.5 transition-colors shrink-0 ${
                              !owned
                                ? 'bg-[#101216] border-zinc-800 text-zinc-600 cursor-not-allowed'
                                : active
                                  ? 'bg-amber-600 border-amber-400 text-zinc-950 font-bold cursor-pointer'
                                  : 'bg-[#1b1f26] border-zinc-700 text-zinc-200 hover:border-zinc-500 cursor-pointer'
                            }`}
                          >
                            {!isMobile && (
                              <span className="text-[10px] font-mono-num opacity-75">[{w.keyLabel}]</span>
                            )}
                            <Crosshair className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">{ITEM_DEFS[w.id].name.split(' ')[0]}</span>
                          </button>
                        );
                      })}

                      <div className="px-2 py-1 rounded bg-[#1b1f26] border border-zinc-800 text-xs font-mono-num text-amber-300 shrink-0">
                        Ammo: {hud.inventory.ammo || 0}
                      </div>

                      {/* Quick Ration, Fresh Crop & Medkit */}
                      <button
                        onClick={() => onUseConsumable('ration')}
                        disabled={(hud.inventory.ration || 0) <= 0}
                        className="px-2 py-1.5 rounded bg-[#1b1f26] border border-zinc-700 hover:border-orange-500 disabled:opacity-40 text-xs text-orange-300 font-mono-num cursor-pointer"
                        title="Eat Ration (+Hunger)"
                      >
                        Ration ({hud.inventory.ration || 0})
                      </button>
                      {(hud.inventory.fresh_crop || 0) > 0 && (
                        <button
                          onClick={() => onUseConsumable('fresh_crop')}
                          className="px-2 py-1.5 rounded bg-[#1b1f26] border border-emerald-700 hover:border-emerald-400 text-xs text-emerald-300 font-mono-num cursor-pointer"
                          title="Eat Fresh Produce"
                        >
                          Produce ({hud.inventory.fresh_crop})
                        </button>
                      )}
                      <button
                        onClick={() => onUseConsumable('bandage')}
                        disabled={(hud.inventory.bandage || 0) <= 0}
                        className={`px-2 py-1.5 rounded border text-xs font-mono-num cursor-pointer disabled:opacity-40 ${
                          hud.player.bleeding
                            ? 'bg-red-900 border-red-400 text-white font-bold'
                            : 'bg-[#1b1f26] border-zinc-700 hover:border-zinc-400 text-zinc-200'
                        }`}
                        title="Apply Bandage (Stop Bleeding +18 HP)"
                      >
                        Bandage ({hud.inventory.bandage || 0})
                      </button>
                      <button
                        onClick={() => onUseConsumable('medkit')}
                        disabled={(hud.inventory.medkit || 0) <= 0}
                        className="px-2 py-1.5 rounded bg-[#1b1f26] border border-zinc-700 hover:border-emerald-500 disabled:opacity-40 text-xs text-emerald-300 font-mono-num cursor-pointer"
                        title="Use Medkit (+50 HP & Cure Bleeding)"
                      >
                        Medkit ({hud.inventory.medkit || 0})
                      </button>
                    </div>

                    {/* Train Throttle Control */}
                    <div className="flex items-center gap-1 bg-[#0f1216] p-1 rounded border border-zinc-800">
                      <span className="text-[10px] uppercase tracking-wider text-zinc-400 px-1.5">
                        Throttle
                      </span>
                      {([0, 1, 2, 3] as ThrottleLevel[]).map((lvl) => {
                        const labels = ['STOP', 'I', 'II', 'FULL'];
                        const active = hud.throttle === lvl;
                        return (
                          <button
                            key={lvl}
                            onClick={() => onSetThrottle(lvl)}
                            className={`px-2 py-1 rounded text-[11px] font-bold font-mono-num cursor-pointer transition-colors ${
                              active
                                ? lvl === 0
                                  ? 'bg-red-600 text-white'
                                  : 'bg-amber-500 text-zinc-950'
                                : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                            }`}
                          >
                            {labels[lvl]}
                          </button>
                        );
                      })}
                      <button
                        onClick={onBlowHorn}
                        className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-bold cursor-pointer"
                        title="Sound Train Horn [H]"
                      >
                        Horn
                      </button>
                    </div>

                    {/* Module Buttons */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {hud.howitzer.hasCar && (
                        <button
                          onClick={onToggleHowitzer}
                          title="Aim 150mm Howitzer (Must be Stopped or Throttle I)"
                          className={`touch-manipulation flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-bold cursor-pointer shrink-0 ${
                            hud.howitzer.aiming
                              ? 'bg-orange-600 border-orange-400 text-zinc-950'
                              : 'bg-[#1b1f26] border-orange-700/80 text-orange-300 hover:border-orange-400'
                          }`}
                        >
                          <Crosshair className="w-3.5 h-3.5" />
                          <span>{isMobile ? '150mm' : '150mm [G]'}</span>
                        </button>
                      )}

                      <button
                        onClick={() => onToggleBuildMode(!hud.buildMode.active)}
                        className={`touch-manipulation flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-bold cursor-pointer shrink-0 ${
                          hud.buildMode.active
                            ? 'bg-amber-600 border-amber-400 text-zinc-950'
                            : 'bg-[#1b1f26] border-zinc-700 text-zinc-200 hover:border-amber-500'
                        }`}
                      >
                        <Hammer className="w-3.5 h-3.5" />
                        <span>{isMobile ? 'Build' : 'Build [B]'}</span>
                      </button>

                      <button
                        onClick={() => onOpenModal(activeModal === 'inventory' ? 'none' : 'inventory')}
                        className="touch-manipulation flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1b1f26] border border-zinc-700 hover:border-amber-500 text-xs font-bold text-zinc-200 cursor-pointer shrink-0"
                      >
                        <Backpack className="w-3.5 h-3.5 text-amber-400" />
                        <span>{isMobile ? 'Bag' : 'Bag [I]'}</span>
                      </button>

                      <button
                        onClick={() => onOpenModal(activeModal === 'map' ? 'none' : 'map')}
                        className="touch-manipulation flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1b1f26] border border-zinc-700 hover:border-amber-500 text-xs font-bold text-zinc-200 cursor-pointer shrink-0"
                      >
                        <MapIcon className="w-3.5 h-3.5 text-amber-400" />
                        <span>{isMobile ? 'Map' : 'Map [M]'}</span>
                      </button>

                      <button
                        onClick={() => onOpenModal(activeModal === 'upgrade' ? 'none' : 'upgrade')}
                        className="touch-manipulation flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1b1f26] border border-zinc-700 hover:border-cyan-500 text-xs font-bold text-zinc-200 cursor-pointer shrink-0"
                      >
                        {hud.era === 'electric' ? (
                          <Zap className="w-3.5 h-3.5 text-cyan-400" />
                        ) : hud.era === 'diesel' ? (
                          <Cpu className="w-3.5 h-3.5 text-yellow-400" />
                        ) : (
                          <Flame className="w-3.5 h-3.5 text-amber-400" />
                        )}
                        <span>Engine</span>
                      </button>

                      <button
                        onClick={onToggleCab}
                        className="touch-manipulation flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1b1f26] border border-amber-500/70 hover:border-amber-400 text-xs font-bold text-amber-300 cursor-pointer shrink-0"
                        title="Open Driver Cab Console & Gauges [K]"
                      >
                        <Gauge className="w-3.5 h-3.5 text-amber-400" />
                        <span>{isMobile ? 'Cab' : 'Cab [K]'}</span>
                      </button>

                      <button
                        onClick={() => onOpenModal(activeModal === 'crew' ? 'none' : 'crew')}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-[#1b1f26] border border-zinc-700 hover:border-blue-500 text-xs font-bold text-zinc-200 cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5 text-blue-400" />
                        <span>Crew ({hud.crew.length})</span>
                      </button>

                      {hud.activeEnemies > 0 && (
                        <div className="flex items-center gap-1 px-2 py-1 rounded bg-red-950 border border-red-600 text-xs font-mono-num text-red-200">
                          <Shield className="w-3.5 h-3.5" />
                          <span>{hud.activeEnemies} Hostiles</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
