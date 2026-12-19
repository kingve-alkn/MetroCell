import React from 'react';
import { ERA_SPECS, OBSTACLE_INFO } from '../game/data';
import { GameHudSnapshot, ThrottleLevel } from '../game/types';
import {
  Droplets,
  Flame,
  Gauge,
  Lightbulb,
  OctagonAlert,
  Radio,
  Sun,
  Volume2,
  X,
  Zap,
} from 'lucide-react';

interface DriverCabConsoleProps {
  hud: GameHudSnapshot;
  onSetThrottlePct: (pct: number) => void;
  onSetThrottleNotch: (level: ThrottleLevel) => void;
  onToggleBrake: () => void;
  onToggleHeadlight: () => void;
  onToggleFloodlights: () => void;
  onBlowHorn: () => void;
  onRefuel: () => void;
  onRefillWater: () => void;
  onClose: () => void;
}

interface AnalogDialProps {
  label: string;
  value: number;
  max: number;
  unit: string;
  accentColor: string;
  dangerThreshold?: number;
  subLabel?: string;
}

const AnalogDial: React.FC<AnalogDialProps> = ({
  label,
  value,
  max,
  unit,
  accentColor,
  dangerThreshold,
  subLabel,
}) => {
  const ratio = Math.max(0, Math.min(1, value / Math.max(1, max)));
  const angleDeg = -130 + ratio * 260;
  const isDanger = dangerThreshold !== undefined && value >= dangerThreshold;
  const needleColor = isDanger ? '#ef4444' : accentColor;

  return (
    <div className="bg-[#0b0e12] border border-zinc-700/90 rounded p-1.5 sm:p-2 flex flex-col items-center min-w-[78px] sm:min-w-[104px] shadow-inner">
      <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-zinc-400 font-bold mb-0.5 text-center">
        {label}
      </div>
      <div className="relative w-[68px] h-[54px] sm:w-[84px] sm:h-[68px]">
        <svg viewBox="0 0 100 84" className="w-full h-full overflow-visible">
          <path
            d="M 16 68 A 40 40 0 1 1 84 68"
            fill="none"
            stroke="#27272a"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M 16 68 A 40 40 0 1 1 84 68"
            fill="none"
            stroke={needleColor}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${Math.round(ratio * 182)} 200`}
            opacity="0.85"
          />
          {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
            const rad = ((-130 + t * 260 - 90) * Math.PI) / 180;
            const x1 = 50 + Math.cos(rad) * 32;
            const y1 = 48 + Math.sin(rad) * 32;
            const x2 = 50 + Math.cos(rad) * 39;
            const y2 = 48 + Math.sin(rad) * 39;
            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#71717a"
                strokeWidth="1.6"
              />
            );
          })}
          <g transform={`translate(50, 48) rotate(${angleDeg})`}>
            <polygon points="-2,4 0,-32 2,4" fill={needleColor} />
            <circle cx="0" cy="0" r="4.5" fill="#d4d4d8" stroke="#18181b" strokeWidth="1.5" />
          </g>
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center leading-none">
          <span className="text-xs font-bold font-mono-num text-zinc-100">{value}</span>
          <span className="text-[10px] text-zinc-400 ml-0.5">{unit}</span>
        </div>
      </div>
      {subLabel && (
        <div className="text-[10px] font-mono-num text-zinc-400 mt-0.5">{subLabel}</div>
      )}
    </div>
  );
};

export const DriverCabConsole: React.FC<DriverCabConsoleProps> = ({
  hud,
  onSetThrottlePct,
  onSetThrottleNotch,
  onToggleBrake,
  onToggleHeadlight,
  onToggleFloodlights,
  onBlowHorn,
  onRefuel,
  onRefillWater,
  onClose,
}) => {
  const spec = ERA_SPECS[hud.era];
  const { cab } = hud;
  const maxVoltage = hud.era === 'electric' ? 850 : hud.era === 'diesel' ? 130 : 30;
  const pressureLabel =
    hud.era === 'steam'
      ? 'Boiler Pressure'
      : hud.era === 'diesel'
        ? 'Turbo Boost'
        : 'Power Flux';

  const brakePipePct = Math.min(100, Math.round((cab.brakePipeBar / 5.5) * 100));
  const tempPct = Math.min(100, Math.round(((cab.engineTempC - 20) / 100) * 100));
  const waterPct = Math.min(100, Math.round((hud.water / Math.max(1, hud.maxWater)) * 100));

  return (
    <div className="pointer-events-auto w-full max-w-[960px] max-h-[54vh] overflow-y-auto bg-[#13171d] border-2 border-zinc-600 rounded shadow-2xl p-2 sm:p-3 text-zinc-100">
      {/* Header Bar */}
      <div className="flex items-center justify-between border-b border-zinc-700 pb-2 mb-2">
        <div className="flex items-center gap-2">
          <Gauge className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Driver Cab Console · {spec.name}
          </span>
          <span className="text-[11px] font-mono-num text-zinc-300">
            · {cab.brakeEngaged ? 'BRAKE LOCKED' : `THROTTLE ${cab.throttlePct}%`}
          </span>
        </div>

        <button
          onClick={onClose}
          className="flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-xs font-semibold text-zinc-200 cursor-pointer whitespace-nowrap"
        >
          <span>Close Cab [K]</span>
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Live Radio Feed Bar */}
      <div className="flex items-center justify-between gap-2 bg-[#0b0e12] border border-zinc-700/80 rounded px-2.5 py-1.5 mb-2 text-[11px]">
        <div className="flex items-center gap-2 text-sky-300 truncate">
          <Radio className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="font-semibold text-zinc-400 shrink-0">RAIL RADIO:</span>
          <span className="truncate text-zinc-200">{hud.radioFeed}</span>
        </div>
        {hud.obstacleAlert && (
          <span className="px-2 py-0.5 rounded bg-red-900 border border-red-500 text-red-100 font-bold font-mono-num shrink-0">
            {OBSTACLE_INFO[hud.obstacleAlert.kind].name} · {hud.obstacleAlert.distanceM}m
          </span>
        )}
      </div>

      {/* Physical Consist Telemetry Strip */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-[#0d1117] border border-zinc-800 rounded px-2.5 py-1.5 mb-2.5 text-[11px] font-mono-num">
        <span className="text-zinc-300">
          <span className="text-zinc-500">CONSIST:</span>{' '}
          <strong className="text-amber-300">{cab.trainMassTons}t</strong>
        </span>
        <span className="text-zinc-300">
          <span className="text-zinc-500">GRADE:</span>{' '}
          <strong
            className={
              cab.gradePct > 0.8
                ? 'text-orange-400'
                : cab.gradePct < -0.8
                  ? 'text-sky-400'
                  : 'text-emerald-400'
            }
          >
            {cab.gradePct > 0 ? `+${cab.gradePct.toFixed(1)}% ↑` : cab.gradePct < 0 ? `${cab.gradePct.toFixed(1)}% ↓` : '0.0% —'}
          </strong>
        </span>
        <span className="text-zinc-300">
          <span className="text-zinc-500">STOP DIST:</span>{' '}
          <strong className={cab.brakingDistM > 55 ? 'text-red-400' : 'text-zinc-100'}>
            {cab.brakingDistM}m
          </strong>
        </span>
        {cab.wheelSlip && (
          <span className="px-1.5 py-0.5 rounded bg-red-600/90 text-white font-bold text-[10px] tracking-wide">
            WHEEL SLIP
          </span>
        )}
        <span className="ml-auto text-zinc-400 text-[10px]">
          CREW: {hud.crewStaffing.mechanics}M · {hud.crewStaffing.stokers}S · {hud.crewStaffing.gunners}G
        </span>
      </div>

      {/* Main Console Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        {/* Left: Analog Gauges + Bar Telemetry (7 cols) */}
        <div className="md:col-span-7 flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-2">
            <AnalogDial
              label="Speed"
              value={hud.speedKmh}
              max={100}
              unit="km/h"
              accentColor="#f59e0b"
              subLabel={`Max ${Math.round(spec.maxSpeed * 3.8)} km/h`}
            />
            <AnalogDial
              label={pressureLabel}
              value={cab.boilerPressureBar}
              max={20}
              unit="bar"
              accentColor={spec.accentColor}
              dangerThreshold={17}
              subLabel={hud.fuel > 0 ? 'Pressure Stable' : 'Low Pressure'}
            />
            <AnalogDial
              label="Voltage"
              value={cab.voltageV}
              max={maxVoltage}
              unit="V"
              accentColor="#38bdf8"
              subLabel={`Load ${cab.electricalLoadPct}% (${hud.powerUsed}/${hud.powerCapacity})`}
            />
          </div>

          {/* Brake Pipe, Engine Temp & Steam Water Secondary Gauges */}
          <div
            className={`grid ${hud.era === 'steam' ? 'grid-cols-3' : 'grid-cols-2'} gap-2 bg-[#0b0e12] border border-zinc-700/80 rounded p-2`}
          >
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-zinc-400 font-semibold">Brake Pipe</span>
                <span
                  className={`font-mono-num font-bold ${
                    cab.brakeEngaged ? 'text-red-400' : 'text-emerald-400'
                  }`}
                >
                  {cab.brakePipeBar.toFixed(1)} bar
                </span>
              </div>
              <div className="h-2 bg-zinc-800 rounded-sm overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    cab.brakeEngaged ? 'bg-red-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${brakePipePct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-zinc-400 font-semibold">Engine Temp</span>
                <span
                  className={`font-mono-num font-bold ${
                    cab.engineTempC >= 95 ? 'text-orange-400' : 'text-sky-300'
                  }`}
                >
                  {cab.engineTempC}°C
                </span>
              </div>
              <div className="h-2 bg-zinc-800 rounded-sm overflow-hidden">
                <div
                  className="h-full transition-all duration-150 bg-orange-500"
                  style={{ width: `${tempPct}%` }}
                />
              </div>
            </div>

            {hud.era === 'steam' && (
              <div>
                <div className="flex justify-between items-center text-[11px] mb-1">
                  <span className="text-zinc-400 font-semibold flex items-center gap-1">
                    <Droplets className="w-3 h-3 text-sky-400" />
                    Boiler Water
                  </span>
                  <button
                    onClick={onRefillWater}
                    className="font-mono-num font-bold text-sky-300 hover:text-white cursor-pointer"
                    title="Melt snow/wood (+24 Water) or pump free at Station Fort"
                  >
                    {hud.water.toFixed(0)}/{hud.maxWater} +
                  </button>
                </div>
                <div className="h-2 bg-zinc-800 rounded-sm overflow-hidden">
                  <div
                    className="h-full transition-all duration-150 bg-sky-500"
                    style={{ width: `${waterPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Manual Levers & Industrial Switches (5 cols) */}
        <div className="md:col-span-5 flex flex-col gap-2.5 bg-[#0e1116] border border-zinc-700/80 rounded p-2.5">
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-bold text-zinc-200">Manual Throttle</span>
              <span className="font-mono-num font-bold text-amber-400">{cab.throttlePct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={cab.throttlePct}
              onChange={(e) => onSetThrottlePct(Number(e.target.value))}
              className="w-full accent-amber-500 cursor-pointer h-2 bg-zinc-800 rounded-lg"
            />
            <div className="grid grid-cols-4 gap-1 mt-1.5">
              {([0, 1, 2, 3] as ThrottleLevel[]).map((lvl) => {
                const labels = ['STOP', 'I (33%)', 'II (66%)', 'FULL'];
                const active = hud.throttle === lvl && !cab.brakeEngaged;
                return (
                  <button
                    key={lvl}
                    onClick={() => onSetThrottleNotch(lvl)}
                    className={`py-1 rounded text-[11px] font-bold font-mono-num border cursor-pointer transition-colors ${
                      lvl === 0 && cab.brakeEngaged
                        ? 'bg-red-700 border-red-500 text-white'
                        : active
                          ? 'bg-amber-500 border-amber-300 text-zinc-950'
                          : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700'
                    }`}
                  >
                    {labels[lvl]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={onToggleBrake}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded border text-xs font-bold cursor-pointer transition-colors ${
                cab.brakeEngaged
                  ? 'bg-red-700 border-red-400 text-white'
                  : 'bg-zinc-800 border-zinc-600 text-zinc-200 hover:border-red-500'
              }`}
            >
              <OctagonAlert className="w-3.5 h-3.5" />
              <span>{cab.brakeEngaged ? 'Brake Active' : 'Engage Brake'}</span>
            </button>

            <button
              onClick={onRefuel}
              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded border bg-zinc-800 border-zinc-600 hover:border-amber-500 text-amber-300 text-xs font-bold cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5" />
              <span>+Add {spec.fuelName.split(' ')[0]}</span>
            </button>

            <button
              onClick={onToggleHeadlight}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded border text-xs font-semibold cursor-pointer ${
                cab.headlightOn
                  ? 'bg-amber-600/25 border-amber-500 text-amber-200'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>Headlight: {cab.headlightOn ? 'ON' : 'OFF'}</span>
            </button>

            <button
              onClick={onToggleFloodlights}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded border text-xs font-semibold cursor-pointer ${
                cab.floodlightsOn
                  ? 'bg-sky-600/25 border-sky-500 text-sky-200'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
              }`}
            >
              {hud.era === 'electric' ? (
                <Zap className="w-3.5 h-3.5" />
              ) : (
                <Sun className="w-3.5 h-3.5" />
              )}
              <span>Floodlights: {cab.floodlightsOn ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <button
            onClick={onBlowHorn}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded border bg-zinc-800 hover:bg-zinc-700 border-zinc-600 text-xs font-bold text-zinc-200 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Blow Locomotive Horn [H]</span>
          </button>
        </div>
      </div>
    </div>
  );
};
