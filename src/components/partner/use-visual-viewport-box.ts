"use client";

import { useEffect, useState, type CSSProperties } from "react";

/**
 * Keeps a fixed overlay inside the part of the page the phone actually shows,
 * even when the page behind it is wider than the screen or pinch-zoomed.
 */
export function useVisualViewportBox(active: boolean): CSSProperties | undefined {
  const [box, setBox] = useState<CSSProperties | undefined>(undefined);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!active || !vv) return;
    const update = () => {
      const shifted = vv.scale > 1.01 || vv.offsetLeft > 1 || vv.offsetTop > 1 || vv.width < window.innerWidth - 1;
      setBox(
        shifted
          ? { left: vv.offsetLeft, top: vv.offsetTop, width: vv.width, height: vv.height, right: "auto", bottom: "auto" }
          : undefined,
      );
    };
    const frame = requestAnimationFrame(update);
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      cancelAnimationFrame(frame);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [active]);

  return active ? box : undefined;
}
