"use client";

import { useRef, type PointerEvent } from "react";

type Mode = "hour" | "minute";

const OUTER = 41;
const INNER = 27;

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function angleOf(mode: Mode, value: number) {
  return mode === "hour" ? (value % 12) * 30 : value * 6;
}

function radiusOf(mode: Mode, value: number) {
  if (mode === "minute") return OUTER;
  return value >= 1 && value <= 12 ? OUTER : INNER;
}

function point(angle: number, radius: number) {
  const rad = (angle * Math.PI) / 180;
  return { left: `${50 + radius * Math.sin(rad)}%`, top: `${50 - radius * Math.cos(rad)}%` };
}

export function TourClockDial({
  mode,
  value,
  isDisabled,
  onPick,
  onRelease,
}: {
  mode: Mode;
  value: number;
  isDisabled: (value: number) => boolean;
  onPick: (value: number) => void;
  onRelease: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const picked = useRef(false);
  const handled = useRef(false);

  const marks =
    mode === "hour"
      ? [...Array.from({ length: 12 }, (_, i) => i + 1), 0, ...Array.from({ length: 11 }, (_, i) => i + 13)]
      : Array.from({ length: 12 }, (_, i) => i * 5);

  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const x = event.clientX - (box.left + box.width / 2);
    const y = event.clientY - (box.top + box.height / 2);
    const angle = (Math.atan2(x, -y) * 180) / Math.PI;
    const step = (Math.round(((angle + 360) % 360) / 30) % 12 + 12) % 12;
    let next: number;
    if (mode === "minute") next = step * 5;
    else {
      const distance = (Math.hypot(x, y) / box.width) * 100;
      const inner = distance < (OUTER + INNER) / 2;
      next = inner ? (step === 0 ? 0 : step + 12) : step === 0 ? 12 : step;
    }
    if (isDisabled(next)) return;
    picked.current = true;
    if (next !== value) onPick(next);
  };

  const angle = angleOf(mode, value);
  const radius = radiusOf(mode, value);

  return (
    <div
      ref={ref}
      dir="ltr"
      className="relative mx-auto aspect-square w-full max-w-[17.5rem] touch-none rounded-full bg-slate-100 select-none"
      onPointerDown={(event) => {
        dragging.current = true;
        picked.current = false;
        handled.current = true;
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Capture is optional; the tap itself still selects.
        }
        fromPointer(event);
      }}
      onPointerMove={(event) => {
        if (dragging.current) fromPointer(event);
      }}
      onPointerUp={() => {
        if (!dragging.current) return;
        dragging.current = false;
        window.setTimeout(() => {
          handled.current = false;
        }, 400);
        if (picked.current) onRelease();
      }}
      onPointerCancel={() => {
        dragging.current = false;
        handled.current = false;
      }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-1/2 left-1/2 w-0.5 origin-bottom bg-[#1d6fe8]"
        style={{ height: `${radius}%`, transform: `translateX(-50%) rotate(${angle}deg)` }}
      >
        <span className="absolute top-0 left-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1d6fe8]" />
      </div>
      <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1d6fe8]" />
      {marks.map((mark) => {
        const active = mark === value;
        const inner = mode === "hour" && radiusOf(mode, mark) === INNER;
        return (
          <button
            key={`${mode}-${mark}`}
            type="button"
            aria-pressed={active}
            disabled={isDisabled(mark)}
            onClick={(event) => {
              // Pointer input is handled by the dial; this covers keyboard and assistive clicks.
              if (event.detail !== 0 && handled.current) return;
              onPick(mark);
              onRelease();
            }}
            style={point(angleOf(mode, mark), radiusOf(mode, mark))}
            className={`absolute inline-flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-bold tabular-nums disabled:opacity-25 ${
              inner ? "text-xs" : "text-sm"
            } ${active ? "text-white" : inner ? "text-slate-600" : "text-[#0b1f4b]"}`}
          >
            <span className={inner && !active ? "rounded bg-slate-100 px-0.5" : undefined}>{pad2(mark)}</span>
          </button>
        );
      })}
    </div>
  );
}
