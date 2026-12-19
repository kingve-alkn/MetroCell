import React from 'react';
import { ERA_SPECS } from '../game/data';
import { SaveSlotId } from '../game/saveSystem';
import { ControlMode, SaveSlotSummary } from '../game/types';
import { Play, RotateCcw, FolderOpen, Volume2, VolumeX, Monitor, Smartphone } from 'lucide-react';

interface TitleScreenProps {
  hasLatestSave: boolean;
  latestSummary: SaveSlotSummary | null;
  slots: SaveSlotSummary[];
  muted: boolean;
  controlMode: ControlMode;
  onChangeControlMode: (mode: ControlMode) => void;
  onStartNew: () => void;
  onContinueLatest: () => void;
  onLoadSlot: (slotId: SaveSlotId) => void;
  onToggleMute: () => void;
  onUnlockSandbox: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasLatestSave,
  latestSummary,
  slots,
  muted,
  controlMode,
  onChangeControlMode,
  onStartNew,
  onContinueLatest,
  onLoadSlot,
  onToggleMute,
  onUnlockSandbox,
}) => {
  const [showSlots, setShowSlots] = React.useState(false);
  const tapCountRef = React.useRef(0);
  const tapTimerRef = React.useRef<number | null>(null);

  const handleLogoTap = React.useCallback(() => {
    tapCountRef.current += 1;
    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
    }
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      onUnlockSandbox();
      return;
    }
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 3000);
  }, [onUnlockSandbox]);

  React.useEffect(() => {
    return () => {
      if (tapTimerRef.current !== null) window.clearTimeout(tapTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (hasLatestSave) onContinueLatest();
        else onStartNew();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasLatestSave, onContinueLatest, onStartNew]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none bg-gradient-to-r from-[#0d0f11]/90 via-[#0d0f11]/45 to-transparent">
      {/* Top Bar */}
      <div className="flex items-center justify-end pointer-events-auto">
        <button
          onClick={onToggleMute}
          className="flex items-center gap-2 px-3 py-1.5 rounded bg-[#181b20] border border-zinc-700 text-zinc-300 hover:border-amber-500/70 hover:text-white transition-colors text-xs cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          <span>{muted ? 'Muted' : 'Audio On'}</span>
        </button>
      </div>

      {/* Left Hero Lockup leaving center-right 3D train showcase clean */}
      <div className="max-w-lg my-auto pointer-events-auto">
        <svg
          viewBox="0 0 430 82"
          onClick={handleLogoTap}
          className="w-full max-w-[400px] h-auto mb-6 drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)] select-none"
          aria-label="MetroCell"
        >
          <defs>
            <linearGradient id="ironGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef3c7" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <rect x="2" y="8" width="44" height="4" fill="#d97706" />
          <rect x="2" y="16" width="26" height="2" fill="#78716c" />
          <text
            x="6"
            y="64"
            fill="#2b1206"
            fontFamily="MetroCell, monospace"
            fontWeight="700"
            fontSize="54"
            letterSpacing="3"
          >
            METROCELL
          </text>
          <text
            x="2"
            y="60"
            fill="url(#ironGrad)"
            fontFamily="MetroCell, monospace"
            fontWeight="700"
            fontSize="54"
            letterSpacing="3"
          >
            METROCELL
          </text>
          <rect x="2" y="74" width="362" height="2" fill="#f59e0b" fillOpacity="0.55" />
        </svg>

        {/* Control Mode Choice Menu: PC vs Mobile */}
        <div className="mb-4 flex items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mr-1">
            Controls
          </span>
          <button
            type="button"
            onClick={() => onChangeControlMode('pc')}
            className={`touch-manipulation flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-bold transition-colors cursor-pointer ${
              controlMode === 'pc'
                ? 'bg-amber-600/25 border-amber-500 text-amber-300'
                : 'bg-[#15181c]/90 border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>PC</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeControlMode('mobile')}
            className={`touch-manipulation flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs font-bold transition-colors cursor-pointer ${
              controlMode === 'mobile'
                ? 'bg-amber-600/25 border-amber-500 text-amber-300'
                : 'bg-[#15181c]/90 border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Mobile / Touch</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap gap-3">
          {hasLatestSave && latestSummary && (
            <button
              onClick={onContinueLatest}
              className="flex items-center justify-center gap-2.5 px-6 py-3 rounded bg-amber-600 hover:bg-amber-500 text-zinc-950 font-bold tracking-wider uppercase text-sm transition-colors cursor-pointer shadow-lg whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>
                Continue (Day {latestSummary.day} ·{' '}
                {latestSummary.era ? ERA_SPECS[latestSummary.era].name.split(':')[0] : 'Steam'})
              </span>
            </button>
          )}

          <button
            onClick={onStartNew}
            className={`flex items-center justify-center gap-2.5 px-6 py-3 rounded font-bold tracking-wider uppercase text-sm transition-colors cursor-pointer whitespace-nowrap ${
              hasLatestSave
                ? 'bg-[#1c2026] hover:bg-[#252a32] text-zinc-100 border border-zinc-600'
                : 'bg-amber-600 hover:bg-amber-500 text-zinc-950 shadow-lg'
            }`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Start New Game</span>
          </button>

          <button
            onClick={() => setShowSlots((v) => !v)}
            className="flex items-center justify-center gap-2 px-4 py-3 rounded bg-[#15181c] hover:bg-[#1e2329] border border-zinc-700 text-zinc-200 text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            <FolderOpen className="w-4 h-4 text-amber-400" />
            <span>Load Save</span>
          </button>
        </div>

        {showSlots && (
          <div className="mt-4 p-3 rounded bg-[#14171b] border border-zinc-700/90 space-y-2 max-w-md">
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Select Saved Data
            </div>
            {slots.map((s) => (
              <div
                key={s.slotId}
                className="flex items-center justify-between px-3 py-2 rounded bg-[#1c2026] border border-zinc-800 text-xs"
              >
                <div>
                  <div className="font-semibold text-zinc-200 flex items-center gap-1.5">
                    <span>{s.label}</span>
                    {s.sandboxMode && (
                      <span className="px-1 py-0.5 rounded bg-amber-950 border border-amber-500/80 text-[9px] font-bold uppercase text-amber-300">
                        Creative
                      </span>
                    )}
                  </div>
                  {s.exists ? (
                    <div className="text-zinc-400 font-mono-num">
                      Day {s.day} · {s.distanceKm?.toFixed(1)} km ·{' '}
                      {s.era ? ERA_SPECS[s.era].name : ''}
                    </div>
                  ) : (
                    <div className="text-zinc-500">Empty</div>
                  )}
                </div>
                {s.exists && (
                  <button
                    onClick={() => onLoadSlot(s.slotId as SaveSlotId)}
                    className="px-3 py-1 rounded bg-amber-600 hover:bg-amber-500 text-zinc-950 font-bold cursor-pointer"
                  >
                    Load
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom single flat control-hint line */}
      <div className="text-xs text-zinc-400 font-mono-num tracking-wide">
        {controlMode === 'mobile'
          ? 'Touch Mode: Left Stick Move (push full to sprint) · Right Stick Aim · FIRE Button Shoot · Tap Dock to Build / Throttle / Bag'
          : 'WASD Move · Shift Sprint · Left Click / Space Attack · E Interact & Loot · B Build · I Bag & Craft · R/F Throttle · Q Orbit Cam · Esc Pause'}
      </div>
    </div>
  );
};
