import type { SceneStats } from "@dc/world";
import { type ReactElement, useEffect, useRef, useState } from "react";

const mib = (bytes: number): string => (bytes / 1048576).toFixed(0);

export interface PerfBadgeProps {
  stats: SceneStats | null;
}

/**
 * Insignia técnica de depuración (sin traducir: los textos son abreviaturas de medida).
 * Contador de fotogramas por segundo y tiempos de la última escena. Solo en desarrollo o con
 * `DC_PERF=1` (sprint 12, T7). Cuenta los `requestAnimationFrame` de la página, que son los
 * fotogramas que de verdad llegan a la pantalla.
 */
export function PerfBadge({ stats }: PerfBadgeProps): ReactElement {
  const [fps, setFps] = useState(0);
  const frames = useRef(0);

  useEffect(() => {
    let raf = 0;
    let windowStart = performance.now();
    const step = (now: number): void => {
      frames.current += 1;
      if (now - windowStart >= 1000) {
        setFps((frames.current * 1000) / (now - windowStart));
        frames.current = 0;
        windowStart = now;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="world-perf" data-testid="perf">
      <span data-testid="perf-fps">{`${fps.toFixed(1)} fps`}</span>
      {stats === null ? null : (
        <span data-testid="perf-scene">
          {` · mapa ${stats.mapId} · carga ${stats.loadMs.toFixed(0)} ms · construcción ${stats.buildMs.toFixed(1)} ms · ${stats.animated} animados · vídeo ${mib(stats.textureBytes)} MB (${mib(stats.pinnedBytes)} en uso)`}
          {stats.actors === undefined
            ? null
            : ` · ${stats.actors} actores · sprites ${mib(stats.spriteBytes ?? 0)} MB (${mib(stats.spritePinnedBytes ?? 0)} en uso)`}
        </span>
      )}
    </div>
  );
}
