'use client';

import React, { useEffect, useRef, useState } from 'react';
import { HUDState } from '@/lib/game/types';

interface MobileControlsProps {
  hud: HUDState;
  onMove: (x: number, y: number) => void;
  onLook: (dx: number, dy: number) => void;
  onFireDown: () => void;
  onFireUp: () => void;
  onToggleAim: () => void;
  onReload: () => void;
  onJump: () => void;
  onToggleCrouch: () => void;
  onInteract: () => void;
  onCycleGear: (dir: 1 | -1) => void;
  onToggleZoom: () => void;
  onBikeMapZoom: (delta: 1 | -1) => void;
  onOpenMenu: () => void;
}

interface StickProps {
  label: string;
  sizeClass: string;
  knobClass: string;
  radius: number;
  onChange: (x: number, y: number) => void;
}

/**
 * Reliable multi-touch virtual thumbstick using native TouchEvents (locks each finger
 * automatically without setPointerCapture) plus MouseEvents fallback for desktop testing.
 */
function VirtualStick({ label, sizeClass, knobClass, radius, onChange }: StickProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const baseRef = useRef<HTMLDivElement | null>(null);
  const touchIdRef = useRef<number | null>(null);
  const mouseActiveRef = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) {
      dx = (dx / dist) * radius;
      dy = (dy / dist) * radius;
    }
    const nx = Math.abs(dx / radius) < 0.08 ? 0 : dx / radius;
    const ny = Math.abs(dy / radius) < 0.08 ? 0 : dy / radius;
    setKnob({ x: dx, y: dy });
    onChangeRef.current(nx, ny);
  };

  const reset = () => {
    touchIdRef.current = null;
    mouseActiveRef.current = false;
    setKnob({ x: 0, y: 0 });
    onChangeRef.current(0, 0);
  };

  useEffect(() => {
    const onWinMouseMove = (e: MouseEvent) => {
      if (!mouseActiveRef.current) return;
      updateFromClient(e.clientX, e.clientY);
    };
    const onWinMouseUp = () => {
      if (!mouseActiveRef.current) return;
      reset();
    };
    window.addEventListener('mousemove', onWinMouseMove);
    window.addEventListener('mouseup', onWinMouseUp);
    return () => {
      window.removeEventListener('mousemove', onWinMouseMove);
      window.removeEventListener('mouseup', onWinMouseUp);
      onChangeRef.current(0, 0);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [radius]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const t = e.changedTouches[0];
    if (!t || touchIdRef.current !== null) return;
    touchIdRef.current = t.identifier;
    updateFromClient(t.clientX, t.clientY);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (touchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === touchIdRef.current) {
        updateFromClient(t.clientX, t.clientY);
        return;
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (touchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === touchIdRef.current) {
        reset();
        return;
      }
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    mouseActiveRef.current = true;
    updateFromClient(e.clientX, e.clientY);
  };

  return (
    <div
      ref={baseRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      onMouseDown={handleMouseDown}
      className={`pointer-events-auto relative flex items-center justify-center rounded-full border border-cyan-400/40 bg-[#040d18]/45 backdrop-blur-xs select-none touch-none ${sizeClass}`}
    >
      <span className="pointer-events-none absolute top-1.5 font-mono text-[8px] font-bold uppercase tracking-widest text-cyan-200/55">
        {label}
      </span>
      <div
        className={`pointer-events-none rounded-full border-2 shadow-[0_0_16px_rgba(34,211,238,0.35)] ${knobClass}`}
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  );
}

export function MobileControls({
  hud,
  onMove,
  onLook,
  onFireDown,
  onFireUp,
  onToggleAim,
  onReload,
  onJump,
  onToggleCrouch,
  onInteract,
  onCycleGear,
  onToggleZoom,
  onBikeMapZoom,
  onOpenMenu,
}: MobileControlsProps) {
  const lookVecRef = useRef({ x: 0, y: 0 });
  const onLookRef = useRef(onLook);
  onLookRef.current = onLook;

  // Smooth frame-rate-independent camera pan loop driven by the Right LOOK stick
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const { x, y } = lookVecRef.current;
      if (x !== 0 || y !== 0) {
        // Gentle acceleration curve for fine aiming near center & brisk turning at rim
        const mag = Math.min(1, Math.hypot(x, y));
        const curve = 0.45 + 0.55 * mag;
        onLookRef.current(x * curve * 360 * dt, y * curve * 270 * dt);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const hasInteractPrompt = Boolean(
    hud.harvestPrompt ||
      hud.trackPrompt ||
      hud.zonePrompt ||
      hud.treePrompt ||
      hud.tentPrompt ||
      hud.chairPrompt ||
      hud.bikePrompt ||
      hud.shopPrompt ||
      hud.nearOutpost
  );
  const interactLabel = hud.shopPrompt
    ? 'Shop [E]'
    : hud.harvestPrompt
      ? 'Harvest'
      : hud.bikePrompt === 'mount'
        ? 'Ride [E]'
        : hud.bikePrompt === 'dismount'
          ? 'Exit [E]'
          : hud.tentPrompt
            ? 'Flap [E]'
            : hud.chairPrompt
              ? 'Chair [E]'
              : 'Use [E]';
  const canToggleZoom = Boolean(
    hud.isAiming && (hud.hasScopeOverlay || hud.activeWeaponId === 'binoculars')
  );

  const btnBase =
    'pointer-events-auto flex items-center justify-center rounded-full border font-mono font-bold uppercase tracking-wide backdrop-blur-sm select-none touch-none active:scale-95 transition';

  const lastTouchMsRef = useRef(0);
  const makeTap = (fn: () => void) => ({
    onTouchStart: (e: React.TouchEvent) => {
      lastTouchMsRef.current = Date.now();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      fn();
    },
    onMouseDown: (e: React.MouseEvent) => {
      if (Date.now() - lastTouchMsRef.current < 500) return;
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      e.preventDefault();
      fn();
    },
  });

  return (
    <div
      data-mobile-controls="true"
      className="pointer-events-none fixed inset-0 z-40 select-none overflow-hidden"
    >
      {/* Top-Center Compact Menu & Contextual Chips */}
      <div className="pointer-events-none absolute top-9 left-1/2 flex -translate-x-1/2 items-center gap-1.5">
        <button
          type="button"
          {...makeTap(onOpenMenu)}
          className="pointer-events-auto rounded-full border border-cyan-400/45 bg-[#040d18]/75 px-3 py-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-cyan-100 backdrop-blur-sm active:scale-95 touch-none"
        >
          Menu
        </button>
        {canToggleZoom && (
          <button
            type="button"
            {...makeTap(onToggleZoom)}
            className="pointer-events-auto rounded-full border border-amber-300/60 bg-[#181203]/75 px-3 py-1 font-mono text-[9.5px] font-bold uppercase tracking-wider text-amber-200 backdrop-blur-sm active:scale-95 touch-none"
          >
            Zoom
          </button>
        )}
        {hud.isRidingBike && (
          <div className="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              {...makeTap(() => onBikeMapZoom(-1))}
              className="rounded-full border border-cyan-400/50 bg-[#040d18]/75 px-2.5 py-1 font-mono text-[10px] font-bold text-cyan-100 active:scale-95 touch-none"
            >
              Map +
            </button>
            <button
              type="button"
              {...makeTap(() => onBikeMapZoom(1))}
              className="rounded-full border border-cyan-400/50 bg-[#040d18]/75 px-2.5 py-1 font-mono text-[10px] font-bold text-cyan-100 active:scale-95 touch-none"
            >
              Map −
            </button>
          </div>
        )}
      </div>

      {/* Bottom-Left: Movement Stick (sized cleanly for small landscape phones above Bio-Stealth bars) */}
      <div className="pointer-events-none absolute bottom-11 left-3.5 sm:bottom-12 sm:left-4">
        <VirtualStick
          label="Move"
          sizeClass="h-24 w-24 sm:h-28 sm:w-28"
          knobClass="h-10 w-10 border-cyan-300/85 bg-cyan-400/25 sm:h-11 sm:w-11"
          radius={36}
          onChange={onMove}
        />
      </div>

      {/* Bottom-Right: Camera Pan Stick + Action Cluster (sits cleanly above tappable weapon/inventory bar) */}
      <div className="pointer-events-none absolute right-3 bottom-11 flex items-end gap-2.5 sm:right-4 sm:bottom-12 sm:gap-3.5">
        {/* Compact Utility Buttons beside Camera Stick */}
        <div className="flex flex-col items-end gap-1.5 sm:gap-2">
          {hasInteractPrompt && (
            <button
              type="button"
              {...makeTap(onInteract)}
              className={`${btnBase} h-8 px-3 text-[9px] shadow-[0_0_16px_rgba(16,185,129,0.35)] sm:h-9 sm:px-3.5 sm:text-[9.5px] ${
                hud.shopPrompt
                  ? 'border-amber-300/85 bg-amber-500/35 text-amber-50'
                  : 'border-emerald-300/80 bg-emerald-500/30 text-emerald-100'
              }`}
            >
              {interactLabel}
            </button>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              {...makeTap(() => onCycleGear(1))}
              className={`${btnBase} h-8.5 w-8.5 border-cyan-400/45 bg-[#040d18]/65 text-[10px] text-cyan-100 sm:h-9 sm:w-9 sm:text-[11px]`}
            >
              ⇄
            </button>
            <button
              type="button"
              {...makeTap(onReload)}
              className={`${btnBase} h-8.5 w-8.5 border-cyan-400/45 bg-[#040d18]/65 text-[9.5px] text-cyan-100 sm:h-9 sm:w-9 sm:text-[10px]`}
            >
              R
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              {...makeTap(onToggleCrouch)}
              className={`${btnBase} h-9 w-9 text-[9px] sm:h-10 sm:w-10 sm:text-[9.5px] ${
                hud.stance === 'crouching'
                  ? 'border-cyan-200 bg-cyan-500/35 text-white'
                  : 'border-cyan-400/45 bg-[#040d18]/65 text-cyan-100'
              }`}
            >
              C
            </button>
            <button
              type="button"
              {...makeTap(onJump)}
              className={`${btnBase} h-9 w-9 border-cyan-400/45 bg-[#040d18]/65 text-xs text-cyan-100 sm:h-10 sm:w-10 sm:text-sm`}
            >
              ↑
            </button>
          </div>
        </div>

        {/* Right Stick (Camera Pan) + ADS / FIRE stacked above it */}
        <div className="flex flex-col items-center gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              {...makeTap(onToggleAim)}
              className={`${btnBase} h-10 w-10 text-[9px] sm:h-11 sm:w-11 sm:text-[9.5px] ${
                hud.isAiming
                  ? 'border-amber-200 bg-amber-500/40 text-white shadow-[0_0_14px_rgba(251,191,36,0.4)]'
                  : 'border-cyan-300/55 bg-[#040d18]/70 text-cyan-100'
              }`}
            >
              ADS
            </button>
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                e.nativeEvent.stopPropagation();
                onFireDown();
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                e.nativeEvent.stopPropagation();
                onFireUp();
              }}
              onTouchCancel={(e) => {
                e.stopPropagation();
                e.nativeEvent.stopPropagation();
                onFireUp();
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
                e.nativeEvent.stopPropagation();
                e.preventDefault();
                onFireDown();
              }}
              onMouseUp={(e) => {
                e.stopPropagation();
                e.nativeEvent.stopPropagation();
                onFireUp();
              }}
              className={`${btnBase} h-12 w-12 border-2 border-cyan-200/85 bg-cyan-500/30 text-[9.5px] text-white shadow-[0_0_20px_rgba(34,211,238,0.35)] active:bg-cyan-400/55 sm:h-14 sm:w-14 sm:text-[10.5px]`}
            >
              {hud.isRidingBike ? '•' : 'FIRE'}
            </button>
          </div>
          <VirtualStick
            label="Look"
            sizeClass="h-22 w-22 sm:h-24 sm:w-24"
            knobClass="h-9 w-9 border-amber-300/80 bg-amber-400/20 sm:h-10 sm:w-10"
            radius={32}
            onChange={(x, y) => {
              lookVecRef.current = { x, y };
            }}
          />
        </div>
      </div>
    </div>
  );
}
