import { useRef } from 'react';
import type { MobileInputState } from './WorldCanvas';

interface MobileControlsProps {
  visible: boolean;
  mobileInputRef: React.MutableRefObject<MobileInputState>;
  accentHex: string;
}

const MAX_RADIUS = 40;

export function MobileControls({ visible, mobileInputRef, accentHex }: MobileControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const jumpPointerIdRef = useRef<number | null>(null);

  if (!visible) return null;

  const updateJoystickFromEvent = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    const knob = knobRef.current;
    if (!pad || !knob) return;

    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > MAX_RADIUS) {
      dx = (dx / dist) * MAX_RADIUS;
      dy = (dy / dist) * MAX_RADIUS;
    }

    knob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;

    const normX = dx / MAX_RADIUS;
    const normZ = dy / MAX_RADIUS;
    // Small deadzone to prevent drift
    mobileInputRef.current.moveX = Math.abs(normX) < 0.1 ? 0 : normX;
    mobileInputRef.current.moveZ = Math.abs(normZ) < 0.1 ? 0 : normZ;
  };

  const resetJoystick = () => {
    joyPointerIdRef.current = null;
    mobileInputRef.current.moveX = 0;
    mobileInputRef.current.moveZ = 0;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0)';
    }
  };

  return (
    <div
      dir="ltr"
      data-testid="mobile-controls"
      className="fixed inset-x-0 bottom-0 z-20 pointer-events-none flex items-end justify-between px-5 pb-5 sm:px-8 sm:pb-7"
    >
      {/* Left Thumb: Virtual Analog Joystick */}
      <div
        ref={padRef}
        role="application"
        aria-label="عصا التحكم بالحركة"
        data-testid="mobile-joystick"
        onPointerDown={(e) => {
          e.stopPropagation();
          joyPointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateJoystickFromEvent(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (joyPointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateJoystickFromEvent(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (joyPointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          resetJoystick();
        }}
        onPointerCancel={(e) => {
          if (joyPointerIdRef.current !== e.pointerId) return;
          resetJoystick();
        }}
        className="pointer-events-auto relative w-[116px] h-[116px] rounded-full border-2 border-white/80 shadow-lg flex items-center justify-center touch-none"
        style={{ backgroundColor: 'rgba(15, 23, 42, 0.36)' }}
      >
        {/* Subtle cardinal ticks */}
        <span className="absolute top-2.5 w-1.5 h-1.5 rounded-full bg-white/60" aria-hidden="true" />
        <span className="absolute bottom-2.5 w-1.5 h-1.5 rounded-full bg-white/60" aria-hidden="true" />
        <span className="absolute left-2.5 w-1.5 h-1.5 rounded-full bg-white/60" aria-hidden="true" />
        <span className="absolute right-2.5 w-1.5 h-1.5 rounded-full bg-white/60" aria-hidden="true" />

        {/* Draggable Thumb Knob */}
        <div
          ref={knobRef}
          className="w-12 h-12 rounded-full border-2 border-white shadow-md will-change-transform"
          style={{ backgroundColor: accentHex }}
        />
      </div>

      {/* Right Thumb: Tactile Jump Button */}
      <button
        type="button"
        tabIndex={-1}
        aria-label="قفز"
        data-testid="mobile-jump-btn"
        onPointerDown={(e) => {
          e.stopPropagation();
          jumpPointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          mobileInputRef.current.jumpHeld = true;
          mobileInputRef.current.jumpQueued = true;
        }}
        onPointerUp={(e) => {
          if (jumpPointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          jumpPointerIdRef.current = null;
          mobileInputRef.current.jumpHeld = false;
        }}
        onPointerCancel={() => {
          jumpPointerIdRef.current = null;
          mobileInputRef.current.jumpHeld = false;
        }}
        className="pointer-events-auto w-[74px] h-[74px] rounded-full border-2 border-white shadow-lg flex flex-col items-center justify-center gap-0.5 text-white font-display font-bold text-sm active:scale-95 transition-transform touch-none cursor-pointer"
        style={{ backgroundColor: accentHex }}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 19V5M12 5L6 11M12 5L18 11"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="leading-none text-xs">قفز</span>
      </button>
    </div>
  );
}
