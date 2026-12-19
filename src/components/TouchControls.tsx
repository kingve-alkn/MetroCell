import React from 'react';
import { Crosshair, Flame, Flashlight, Hand, RotateCw } from 'lucide-react';

interface TouchControlsProps {
  flashlightOn: boolean;
  nearPrompt: string | null;
  buildActive: boolean;
  hasHowitzer: boolean;
  howitzerAiming: boolean;
  vehicleActive?: boolean;
  vehicleCanFire?: boolean;
  onMove: (right: number, forward: number) => void;
  onAim: (sx: number, sy: number, active: boolean) => void;
  onFireChange: (firing: boolean) => void;
  onToggleFlashlight: () => void;
  onToggleHowitzer: () => void;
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

const STICK_RADIUS = 40;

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
  hasHowitzer,
  howitzerAiming,
  vehicleActive,
  vehicleCanFire,
  onMove,
  onAim,
  onFireChange,
  onToggleFlashlight,
  onToggleHowitzer,
  onInteract,
  onRotateCamera,
}) => {
  const [moveStick, setMoveStick] = React.useState<StickState>(INITIAL_STICK);
  const [aimStick, setAimStick] = React.useState<StickState>(INITIAL_STICK);
  const [fireHeld, setFireHeld] = React.useState(false);
  const firePointerIdRef = React.useRef<number | null>(null);

  const onMoveRef = React.useRef(onMove);
  const onAimRef = React.useRef(onAim);
  const onFireRef = React.useRef(onFireChange);
  onMoveRef.current = onMove;
  onAimRef.current = onAim;
  onFireRef.current = onFireChange;

  React.useEffect(() => {
    return () => {
      onMoveRef.current(0, 0);
      onAimRef.current(0, 0, false);
      onFireRef.current(false);
    };
  }, []);

  React.useEffect(() => {
    if (buildActive) {
      setMoveStick(INITIAL_STICK);
      setAimStick(INITIAL_STICK);
      setFireHeld(false);
      firePointerIdRef.current = null;
      onMoveRef.current(0, 0);
      onAimRef.current(0, 0, false);
      onFireRef.current(false);
    }
  }, [buildActive]);

  if (buildActive) return null;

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
    return { knobX, knobY, normX, normY };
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

  // Right Aim-Only Thumbstick Handlers (NO autoshoot!)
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
    onAim(res.normX, -res.normY, true);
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
    onAim(res.normX, -res.normY, true);
  };

  const handleAimUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (aimStick.pointerId !== e.pointerId) return;
    e.stopPropagation();
    setAimStick(INITIAL_STICK);
    onAim(0, 0, false);
  };

  // Dedicated FIRE Button Handlers (supports tap and hold)
  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    firePointerIdRef.current = e.pointerId;
    setFireHeld(true);
    onFireChange(true);
  };

  const handleFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    firePointerIdRef.current = null;
    setFireHeld(false);
    onFireChange(false);
  };

  const moveSprinting = Math.hypot(moveStick.normX, moveStick.normY) > 0.88;
  const aimEngaged = aimStick.pointerId !== null;

  return (
    <div className="fixed inset-x-0 bottom-[104px] sm:bottom-[108px] z-20 pointer-events-none flex items-end justify-between px-3 sm:px-7 select-none">
      {/* Bottom-Left Movement Thumbstick */}
      <div className="flex flex-col items-start gap-2">
        {nearPrompt && (
          <button
            onClick={onInteract}
            onPointerDown={(e) => e.stopPropagation()}
            className="pointer-events-auto touch-manipulation flex items-center gap-1.5 px-3 py-2 rounded-full bg-amber-500/95 active:scale-95 border border-amber-200 text-zinc-950 font-bold text-[11px] shadow-lg"
          >
            <Hand className="w-4 h-4 shrink-0" />
            <span>Action</span>
          </button>
        )}

        <div
          onPointerDown={handleMoveDown}
          onPointerMove={handleMoveMove}
          onPointerUp={handleMoveUp}
          onPointerCancel={handleMoveUp}
          className={`pointer-events-auto touch-none relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 backdrop-blur-sm flex items-center justify-center transition-colors ${
            moveSprinting
              ? 'bg-amber-950/40 border-amber-400/80'
              : 'bg-[#12161c]/50 border-zinc-400/45'
          }`}
        >
          <span className="text-[9px] font-bold uppercase tracking-widest text-zinc-300/70 pointer-events-none">
            {moveSprinting ? 'SPRINT' : 'MOVE'}
          </span>
          <div
            className="absolute w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-zinc-200/85 border border-white/70 shadow-lg pointer-events-none"
            style={{
              transform: `translate(${moveStick.knobX}px, ${moveStick.knobY}px)`,
            }}
          />
        </div>
      </div>

      {/* Bottom-Right Quick Buttons + Aim Stick + Dedicated FIRE Button */}
      <div className="flex flex-col items-end gap-2">
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto flex items-center gap-2"
        >
          {hasHowitzer && (
            <button
              onClick={onToggleHowitzer}
              className={`touch-manipulation h-10 px-2.5 rounded-full border active:scale-95 flex items-center justify-center gap-1 shadow-md text-[11px] font-bold ${
                howitzerAiming
                  ? 'bg-orange-500 border-orange-200 text-zinc-950'
                  : 'bg-[#14171c]/75 border-orange-500/70 text-orange-300'
              }`}
              title="Toggle 150mm Howitzer"
            >
              <Flame className="w-3.5 h-3.5" />
              <span>150</span>
            </button>
          )}
          <button
            onClick={onToggleFlashlight}
            className={`touch-manipulation w-10 h-10 rounded-full border active:scale-95 flex items-center justify-center shadow-md ${
              flashlightOn
                ? 'bg-amber-500/90 border-amber-200 text-zinc-950'
                : 'bg-[#14171c]/75 border-zinc-600/80 text-zinc-300'
            }`}
            title="Toggle Flashlight"
          >
            <Flashlight className="w-4 h-4" />
          </button>
          <button
            onClick={onRotateCamera}
            className="touch-manipulation w-10 h-10 rounded-full bg-[#14171c]/75 active:scale-95 border border-zinc-600/80 text-zinc-200 flex items-center justify-center shadow-md"
            title="Rotate Camera"
          >
            <RotateCw className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-end gap-2.5 sm:gap-3">
          {/* Dedicated Shoot / Fire Button */}
          <button
            type="button"
            onPointerDown={handleFireDown}
            onPointerUp={handleFireUp}
            onPointerCancel={handleFireUp}
            className={`pointer-events-auto touch-none w-20 h-20 sm:w-22 sm:h-22 rounded-full border-2 flex flex-col items-center justify-center gap-0.5 shadow-xl transition-transform active:scale-95 ${
              howitzerAiming
                ? fireHeld
                  ? 'bg-orange-500 border-orange-100 text-zinc-950 scale-95'
                  : 'bg-orange-600/85 border-orange-300 text-white'
                : fireHeld
                  ? 'bg-red-500 border-red-100 text-white scale-95'
                  : 'bg-red-700/80 border-red-400/90 text-red-50'
            }`}
            aria-label={howitzerAiming ? 'Fire 150mm Howitzer' : 'Fire Weapon'}
          >
            <Crosshair className="w-6 h-6 pointer-events-none" />
            <span className="text-[10px] font-bold uppercase tracking-wider pointer-events-none">
              {howitzerAiming
                ? 'FIRE 150'
                : vehicleActive
                  ? vehicleCanFire
                    ? 'FIRE 75'
                    : 'HORN'
                  : 'FIRE'}
            </span>
          </button>

          {/* Aim-Only Thumbstick */}
          <div
            onPointerDown={handleAimDown}
            onPointerMove={handleAimMove}
            onPointerUp={handleAimUp}
            onPointerCancel={handleAimUp}
            className={`pointer-events-auto touch-none relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border-2 backdrop-blur-sm flex items-center justify-center transition-colors ${
              aimEngaged
                ? 'bg-amber-950/40 border-amber-300/80'
                : 'bg-[#12161c]/50 border-zinc-400/45'
            }`}
          >
            <span className="text-[9px] font-bold uppercase tracking-widest text-zinc-300/70 pointer-events-none">
              AIM
            </span>
            <div
              className="absolute w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-amber-200/85 border border-amber-50/80 shadow-lg pointer-events-none"
              style={{
                transform: `translate(${aimStick.knobX}px, ${aimStick.knobY}px)`,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
