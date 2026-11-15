/**
 * Primera medida de fps (sprint 38, T2): con `display.quality` en `auto` y el mapa dibujado, cuenta
 * fotogramas durante `QUALITY_PROBE_MS` y aplica el nivel que toque (`tierForFps`). Si la pestaña
 * se oculta a mitad, se descarta y se repite al volver: `requestAnimationFrame` no corre oculta y
 * daría un nivel bajo falso.
 *
 * Sprint 60: con WebGL por software (`software`, SwiftShader o llvmpipe) se aplica el nivel bajo sin
 * medir: en la Ally por software el alto da unos 10 fps y el bajo unos 40, y la medida pasaba esos
 * 5 s a 10 fps para acabar en el mismo sitio.
 */

import { QUALITY_PROBE_MS, tierForFps } from "@dc/game-core";
import { applyGraphicsTier, useSetting } from "@dc/ui";
import { useEffect, useState } from "react";

export function useQualityProbe(
  ready: boolean,
  enabled: boolean,
  software = false,
): void {
  const quality = useSetting("display.quality");
  const [visible, setVisible] = useState(
    () => typeof document === "undefined" || !document.hidden,
  );
  useEffect(() => {
    const update = (): void => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  useEffect(() => {
    if (!enabled || !ready || !visible || quality !== "auto") return;
    if (software) {
      applyGraphicsTier("low");
      return;
    }
    let alive = true;
    let frames = 0;
    let start = -1;
    let raf = 0;
    const step = (t: number): void => {
      if (!alive) return;
      if (start < 0) start = t;
      else frames++;
      if (t - start < QUALITY_PROBE_MS) {
        raf = requestAnimationFrame(step);
        return;
      }
      applyGraphicsTier(tierForFps((frames * 1000) / (t - start)));
    };
    raf = requestAnimationFrame(step);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [enabled, ready, visible, quality, software]);
}
