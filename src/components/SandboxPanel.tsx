import React from 'react';
import {
  BiomeType,
  CarType,
  GameHudSnapshot,
  SandboxSpawnKind,
  TrainEra,
  WeatherType,
} from '../game/types';
import {
  CloudRain,
  Compass,
  Crosshair,
  Flame,
  HeartPulse,
  Infinity as InfinityIcon,
  Package,
  ShieldCheck,
  Skull,
  Snowflake,
  Sparkles,
  Sun,
  TrainFront,
  Trash2,
  X,
} from 'lucide-react';

interface SandboxPanelProps {
  hud: GameHudSnapshot;
  onClose: () => void;
  onToggleSandboxMode: () => void;
  onSetGodMode: (enabled: boolean) => void;
  onSetInfiniteResources: (enabled: boolean) => void;
  onToggleTimeFreeze: () => void;
  onSetTimePreset: (timeOfDay: number) => void;
  onSetWeather: (weather: WeatherType) => void;
  onSetEra: (era: TrainEra) => void;
  onSetBiome: (biome: BiomeType) => void;
  onAttachCar: (carType: CarType) => void;
  onSpawn: (kind: SandboxSpawnKind) => void;
}

const CAR_BUTTONS: Array<{ type: CarType; label: string; highlight?: boolean }> = [
  { type: 'battle_50mm', label: 'WW1 50mm', highlight: true },
  { type: 'battle_75mm', label: 'WW2 75mm', highlight: true },
  { type: 'howitzer', label: '150mm Howitzer', highlight: true },
  { type: 'garage_civilian', label: 'Civ Carrier', highlight: true },
  { type: 'garage_military', label: 'Tank Carrier', highlight: true },
  { type: 'railway_crane', label: 'Railway Crane', highlight: true },
  { type: 'enclosed', label: 'Enclosed' },
  { type: 'flatcar', label: 'Flatcar' },
  { type: 'tank', label: 'Tank' },
  { type: 'greenhouse', label: 'Greenhouse' },
];

const TIME_PRESETS: Array<{ label: string; value: number }> = [
  { label: 'Dawn', value: 0.04 },
  { label: 'Noon', value: 0.25 },
  { label: 'Dusk', value: 0.48 },
  { label: 'Night', value: 0.75 },
];

const WEATHER_BUTTONS: Array<{ id: WeatherType; label: string }> = [
  { id: 'clear', label: 'Clear' },
  { id: 'rain', label: 'Rain' },
  { id: 'fog', label: 'Fog' },
  { id: 'blizzard', label: 'Blizzard' },
];

const ERA_BUTTONS: Array<{ id: TrainEra; label: string }> = [
  { id: 'steam', label: 'Big Boy' },
  { id: 'diesel', label: 'Diesel' },
  { id: 'electric', label: 'Breitspurbahn' },
];

const BIOME_BUTTONS: Array<{ id: BiomeType; label: string }> = [
  { id: 'plains', label: 'Steppe' },
  { id: 'city', label: 'City' },
  { id: 'yard', label: 'Rail Yard' },
  { id: 'station_fort', label: 'Fortress' },
];

export const SandboxPanel: React.FC<SandboxPanelProps> = ({
  hud,
  onClose,
  onToggleSandboxMode,
  onSetGodMode,
  onSetInfiniteResources,
  onToggleTimeFreeze,
  onSetTimePreset,
  onSetWeather,
  onSetEra,
  onSetBiome,
  onAttachCar,
  onSpawn,
}) => {
  return (
    <div className="fixed right-2 sm:right-4 top-20 sm:top-24 z-30 w-[300px] sm:w-[340px] max-h-[calc(100vh-140px)] flex flex-col bg-[#12151a]/95 border border-amber-500/70 rounded shadow-2xl pointer-events-auto overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 bg-[#1e1a12] border-b border-amber-600/50">
        <div className="flex items-center gap-1.5 text-amber-300 font-bold text-xs uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Creative Sandbox</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleSandboxMode}
            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase cursor-pointer border ${
              hud.sandboxMode
                ? 'bg-amber-500 border-amber-300 text-zinc-950'
                : 'bg-zinc-800 border-zinc-600 text-zinc-300'
            }`}
          >
            {hud.sandboxMode ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-0.5 rounded hover:bg-zinc-700 text-zinc-400 hover:text-white cursor-pointer"
            title="Close Creative Drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="p-2.5 overflow-y-auto space-y-3 text-[11px]">
        {/* Cheats / Toggles */}
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onSetGodMode(!hud.sandboxGodMode)}
            className={`flex flex-col items-center gap-0.5 px-2 py-1.5 rounded border font-bold cursor-pointer ${
              hud.sandboxGodMode
                ? 'bg-emerald-950 border-emerald-500 text-emerald-200'
                : 'bg-[#1b1f26] border-zinc-700 text-zinc-400'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="text-[10px]">God Mode</span>
          </button>
          <button
            type="button"
            onClick={() => onSetInfiniteResources(!hud.sandboxInfiniteResources)}
            className={`flex flex-col items-center gap-0.5 px-2 py-1.5 rounded border font-bold cursor-pointer ${
              hud.sandboxInfiniteResources
                ? 'bg-sky-950 border-sky-500 text-sky-200'
                : 'bg-[#1b1f26] border-zinc-700 text-zinc-400'
            }`}
          >
            <InfinityIcon className="w-3.5 h-3.5" />
            <span className="text-[10px]">Free Craft</span>
          </button>
          <button
            type="button"
            onClick={onToggleTimeFreeze}
            className={`flex flex-col items-center gap-0.5 px-2 py-1.5 rounded border font-bold cursor-pointer ${
              hud.sandboxTimeFrozen
                ? 'bg-indigo-950 border-indigo-400 text-indigo-200'
                : 'bg-[#1b1f26] border-zinc-700 text-zinc-400'
            }`}
          >
            <Snowflake className="w-3.5 h-3.5" />
            <span className="text-[10px]">Freeze Time</span>
          </button>
        </div>

        {/* Instant Car Coupler */}
        <div>
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1">
            <span className="flex items-center gap-1">
              <TrainFront className="w-3 h-3 text-amber-400" />
              Couple Train Cars
            </span>
            <span className="font-mono-num text-amber-300">{hud.carCount}/10</span>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {CAR_BUTTONS.map((c) => (
              <button
                key={c.type}
                type="button"
                disabled={hud.carCount >= 10}
                onClick={() => onAttachCar(c.type)}
                className={`px-2 py-1 rounded border text-[10px] font-bold cursor-pointer disabled:opacity-40 ${
                  c.highlight
                    ? 'bg-[#251d14] border-amber-600/80 text-amber-200 hover:bg-amber-600 hover:text-zinc-950'
                    : 'bg-[#1b1f26] border-zinc-700 text-zinc-200 hover:border-zinc-500'
                }`}
              >
                + {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Quick Supplies */}
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1 flex items-center gap-1">
            <Package className="w-3 h-3 text-sky-400" />
            Supplies &amp; Restore
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => onSpawn('give_all_items')}
              className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-sky-900/70 hover:bg-sky-700 border border-sky-500/70 text-sky-100 font-bold text-[10px] cursor-pointer"
            >
              <Package className="w-3 h-3" />
              <span>Give All Items</span>
            </button>
            <button
              type="button"
              onClick={() => onSpawn('heal_refill')}
              className="flex items-center justify-center gap-1 px-2 py-1.5 rounded bg-emerald-900/70 hover:bg-emerald-700 border border-emerald-500/70 text-emerald-100 font-bold text-[10px] cursor-pointer"
            >
              <HeartPulse className="w-3 h-3" />
              <span>Heal &amp; Refill</span>
            </button>
          </div>
        </div>

        {/* Spawn World Events & Enemies */}
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1 flex items-center gap-1">
            <Crosshair className="w-3 h-3 text-red-400" />
            Spawner
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => onSpawn('zombie_wave')}
              className="px-2 py-1 rounded bg-[#1f1719] hover:bg-red-900/70 border border-zinc-700 hover:border-red-500 text-zinc-200 font-semibold text-[10px] cursor-pointer"
            >
              Zombie Wave (6)
            </button>
            <button
              type="button"
              onClick={() => onSpawn('brute')}
              className="px-2 py-1 rounded bg-[#1f1719] hover:bg-red-900/70 border border-zinc-700 hover:border-red-500 text-zinc-200 font-semibold text-[10px] cursor-pointer"
            >
              Spawn Brute
            </button>
            <button
              type="button"
              onClick={() => onSpawn('sprinter')}
              className="px-2 py-1 rounded bg-[#1f1719] hover:bg-red-900/70 border border-zinc-700 hover:border-red-500 text-zinc-200 font-semibold text-[10px] cursor-pointer"
            >
              Spawn Sprinter
            </button>
            <button
              type="button"
              onClick={() => onSpawn('enemy_fort')}
              className="px-2 py-1 rounded bg-[#211a14] hover:bg-orange-900/70 border border-zinc-700 hover:border-orange-500 text-orange-200 font-semibold text-[10px] cursor-pointer"
            >
              Enemy Fort
            </button>
            <button
              type="button"
              onClick={() => onSpawn('bandit_train')}
              className="px-2 py-1 rounded bg-[#251517] hover:bg-red-800/80 border border-red-800/80 text-red-200 font-bold text-[10px] cursor-pointer"
            >
              Raider Train
            </button>
            <button
              type="button"
              onClick={() => onSpawn('dreadnought')}
              className="flex items-center justify-center gap-1 px-2 py-1 rounded bg-[#331418] hover:bg-red-700 border border-red-500/80 text-red-100 font-bold text-[10px] cursor-pointer"
            >
              <Skull className="w-3 h-3" />
              <span>Dreadnought</span>
            </button>
            <button
              type="button"
              onClick={() => onSpawn('market_train')}
              className="px-2 py-1 rounded bg-[#13221c] hover:bg-emerald-800 border border-emerald-700/80 text-emerald-200 font-semibold text-[10px] cursor-pointer"
            >
              Merchant Train
            </button>
            <button
              type="button"
              onClick={() => onSpawn('military_base')}
              className="px-2 py-1 rounded bg-[#182216] hover:bg-lime-900/80 border border-lime-700/80 text-lime-200 font-bold text-[10px] cursor-pointer"
            >
              Military Base
            </button>
            <button
              type="button"
              onClick={() => onSpawn('derelict_car')}
              className="px-2 py-1 rounded bg-[#231d12] hover:bg-amber-900/80 border border-amber-700/80 text-amber-200 font-bold text-[10px] cursor-pointer"
            >
              Derelict Car
            </button>
            <button
              type="button"
              onClick={() => onSpawn('trackside_event')}
              className="px-2 py-1 rounded bg-[#211d13] hover:bg-amber-800 border border-amber-700/80 text-amber-200 font-semibold text-[10px] cursor-pointer"
            >
              Flare Event
            </button>
          </div>
          <button
            type="button"
            onClick={() => onSpawn('clear_enemies')}
            className="mt-1 w-full flex items-center justify-center gap-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-200 font-bold text-[10px] cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Clear All Enemies</span>
          </button>
        </div>

        {/* Locomotive Era */}
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1 flex items-center gap-1">
            <Flame className="w-3 h-3 text-amber-400" />
            Locomotive Era
          </div>
          <div className="grid grid-cols-3 gap-1">
            {ERA_BUTTONS.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => onSetEra(e.id)}
                className={`px-2 py-1 rounded border font-bold text-[10px] cursor-pointer ${
                  hud.era === e.id
                    ? 'bg-amber-600 border-amber-400 text-zinc-950'
                    : 'bg-[#1b1f26] border-zinc-700 text-zinc-300 hover:border-zinc-500'
                }`}
              >
                {e.label}
              </button>
            ))}
          </div>
        </div>

        {/* Time & Weather */}
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1 flex items-center gap-1">
            <Sun className="w-3 h-3 text-yellow-400" />
            Time of Day
          </div>
          <div className="grid grid-cols-4 gap-1">
            {TIME_PRESETS.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => onSetTimePreset(t.value)}
                className="px-1.5 py-1 rounded bg-[#1b1f26] hover:bg-zinc-700 border border-zinc-700 text-zinc-200 font-semibold text-[10px] cursor-pointer"
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1 flex items-center gap-1">
            <CloudRain className="w-3 h-3 text-sky-400" />
            Weather
          </div>
          <div className="grid grid-cols-4 gap-1">
            {WEATHER_BUTTONS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onSetWeather(w.id)}
                className={`px-1.5 py-1 rounded border font-semibold text-[10px] cursor-pointer ${
                  hud.weather === w.id
                    ? 'bg-sky-600 border-sky-400 text-zinc-950 font-bold'
                    : 'bg-[#1b1f26] border-zinc-700 text-zinc-300 hover:border-zinc-500'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
        </div>

        {/* Biome Warp */}
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1 flex items-center gap-1">
            <Compass className="w-3 h-3 text-emerald-400" />
            Warp Biome
          </div>
          <div className="grid grid-cols-4 gap-1">
            {BIOME_BUTTONS.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => onSetBiome(b.id)}
                className={`px-1.5 py-1 rounded border font-semibold text-[10px] cursor-pointer ${
                  hud.biome === b.id
                    ? 'bg-emerald-600 border-emerald-400 text-zinc-950 font-bold'
                    : 'bg-[#1b1f26] border-zinc-700 text-zinc-300 hover:border-zinc-500'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        <div className="text-[9px] text-zinc-500 text-center font-mono-num pt-1 border-t border-zinc-800">
          Shortcut: ` / F9 · Type &ldquo;sandbox&rdquo; · 5x Title Logo
        </div>
      </div>
    </div>
  );
};
