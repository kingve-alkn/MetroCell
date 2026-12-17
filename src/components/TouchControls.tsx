import React from 'react';
import { Crosshair, Flashlight, Hand, RotateCw } from 'lucide-react';

interface TouchControlsProps {
  flashlightOn: boolean;
  nearPrompt: string | null;
  buildActive: boolean;
  onMove: (right: number, forward: number) => void;
  onAim: (sx: number, sy: number, active: boolean, firing: boolean) => void;
  onToggleFlashlight: () => void;
  onInteract: () => void;
  onRotateCamera: () => void;
}

interface StickState {
  pointerId: number | null;
  centerX: number;
  centerY: number;
  knobX: number;
  knobY: number;
  normX: number;
  normY: number;
}

const STICK_RADIUS = 46;

const INITIAL_STICK: StickState = {
  pointerId: null,
  centerX: 0,
  centerY: 0,
  knobX: 0,
  knobY: 0,
  normX: 0,
  normY: 0,
};

export const TouchControls: React.FC<TouchControlsProps> = ({
  flashlightOn,
  nearPrompt,
  buildActive,
  onMove,
  onAim,
  onToggleFlashlight,
  onInteract,
  onRotateCamera,
}) => {
  const [touchEnabled, setTouchEnabled] = React.useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  });

  const [moveStick, setMoveStick] = React.useState<StickState>(INITIAL_STICK);
  const [aimStick, setAimStick] = React.useState<StickState>(INITIAL_STICK);

  React.useEffect(() => {
    const activate = () => setTouchEnabled(true);
    window.addEventListener('touchstart', activate, { passive: true, once: true });
    return () => window.removeEventListener('touchstart', activate);
  }, []);

  if (!touchEnabled || buildActive) return null;

  const updateStickFromPointer = (
    clientX: number,
    clientY: number,
    centerX: number,
    centerY: number,
  ) => {
    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(STICK_RADIUS, dist);
    const angle = Math.atan2(dy, dx);
    const knobX = dist > 0 ? Math.cos(angle) * clamped : 0;
    const knobY = dist > 0 ? Math.sin(angle) * clamped : 0;
    const normX = knobX / STICK_RADIUS;
    const normY = knobY / STICK_RADIUS;
    return { knobX, knobY, normX, normY, ratio: clamped / STICK_RADIUS };
  };

  // Left Move Thumbstick Handlers
  const handleMoveDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const res = updateStickFromPointer(e.clientX, e.clientY, cx, cy);
    setMoveStick({
      pointerId: e.pointerId,
      centerX: cx,
      centerY: cy,
      knobX: res.knobX,
      knobY: res.knobY,
      normX: res.normX,
      normY: res.normY,
    });
    onMove(res.normX, -res.normY);
  };

  const handleMoveMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (moveStick.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const res = updateStickFromPointer(e.clientX, e.clientY, moveStick.centerX, moveStick.centerY);
    setMoveStick((prev) => ({
      ...prev,
      knobX: res.knobX,
      knobY: res.knobY,
      normX: res.normX,
      normY: res.normY,
    }));
    onMove(res.normX, -res.normY);
  };

  const handleMoveUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (moveStick.pointerId !== e.pointerId) return;
    e.stopPropagation();
    setMoveStick(INITIAL_STICK);
    onMove(0, 0);
  };

  // Right Aim & Fire Thumbstick Handlers
  const handleAimDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const res = updateStickFromPointer(e.clientX, e.clientY, cx, cy);
    setAimStick({
      pointerId: e.pointerId,
      centerX: cx,
      centerY: cy,
      knobX: res.knobX,
      knobY: res.knobY,
      normX: res.normX,
      normY: res.normY,
    });
    onAim(res.normX, -res.normY, true, res.ratio >= 0.56);
  };

  const handleAimMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimStick.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const res = updateStickFromPointer(e.clientX, e.clientY, aimStick.centerX, aimStick.centerY);
    setAimStick((prev) => ({
      ...prev,
      knobX: res.knobX,
      knobY: res.knobY,
      normX: res.normX,
      normY: res.normY,
    }));
    onAim(res.normX, -res.normY, true, res.ratio >= 0.56);
  };

  const handleAimUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimStick.pointerId !== e.pointerId) return;
    e.stopPropagation();
    setAimStick(INITIAL_STICK);
    onAim(0, 0, false, false);
  };

  const aimFiring = Math.hypot(aimStick.normX, aimStick.normY) >= 0.56;
  const moveSprinting = Math.hypot(moveStick.normX, moveStick.normY) > 0.88;

  return (
    <div className="fixed inset-x-0 bottom-24 z-20 pointer-events-none flex items-end justify-between px-4 sm:px-7 select-none">
      {/* Bottom-Left Movement Thumbstick */}
      <div
        onPointerDown={handleMoveDown}
        onPointerMove={handleMoveMove}
        onPointerUp={handleMoveUp}
        onPointerCancel={handleMoveUp}
        className={`pointer-events-auto touch-none relative w-28 h-28 rounded-full border backdrop-blur-sm flex items-center justify-center transition-colors ${
          moveSprinting
            ? 'bg-amber-950/35 border-amber-400/75'
            : 'bg-[#12161c]/45 border-zinc-500/45'
        }`}
      >
        <span className="text-[9px] font-bold uppercase tracking-widest text-zinc-400/70 pointer-events-none">
          {moveSprinting ? 'SPRINT' : 'MOVE'}
        </span>
        <div
          className="absolute w-11 h-11 rounded-full bg-zinc-200/80 border border-white/60 shadow-lg pointer-events-none"
          style={{
            transform: `translate(${moveStick.knobX}px, ${moveStick.knobY}px)`,
          }}
        />
      </div>

      {/* Bottom-Right Quick Buttons + Aim/Fire Thumbstick */}
      <div className="flex flex-col items-end gap-2.5">
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto flex items-center gap-2"
        >
          {nearPrompt && (
            <button
              onClick={onInteract}
              className="w-11 h-11 rounded-full bg-amber-500/90 active:scale-95 border border-amber-300 text-zinc-950 flex items-center justify-center shadow-lg"
              title={nearPrompt}
            >
              <Hand className="w-5 h-5" />
            </button>
          )}
          <button
            onClick={onToggleFlashlight}
            className={`w-10 h-10 rounded-full border active:scale-95 flex items-center justify-center shadow-md ${
              flashlightOn
                ? 'bg-amber-500/85 border-amber-300 text-zinc-950'
                : 'bg-[#14171c]/70 border-zinc-600/70 text-zinc-300'
            }`}
            title="Toggle Flashlight"
          >
            <Flashlight className="w-4 h-4" />
          </button>
          <button
            onClick={onRotateCamera}
            className="w-10 h-10 rounded-full bg-[#14171c]/70 active:scale-95 border border-zinc-600/70 text-zinc-300 flex items-center justify-center shadow-md"
            title="Rotate Camera"
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>

        <div
          onPointerDown={handleAimDown}
          onPointerMove={handleAimMove}
          onPointerUp={handleAimUp}
          onPointerCancel={handleAimUp}
          className={`pointer-events-auto touch-none relative w-28 h-28 rounded-full border backdrop-blur-sm flex items-center justify-center transition-colors ${
            aimFiring
              ? 'bg-red-950/45 border-red-400/85'
              : 'bg-[#12161c]/45 border-zinc-500/45'
          }`}
        >
          <Crosshair
            className={`w-5 h-5 pointer-events-none ${
              aimFiring ? 'text-red-300' : 'text-zinc-400/65'
            }`}
          />
          <div
            className={`absolute w-11 h-11 rounded-full border shadow-lg pointer-events-none ${
              aimFiring
                ? 'bg-red-400/85 border-red-200'
                : 'bg-amber-200/75 border-amber-100/70'
            }`}
            style={{
              transform: `translate(${aimStick.knobX}px, ${aimStick.knobY}px)`,
            }}
          />
        </div>
      </div>
    </div>
  );
};
