/**
 * Ciclo día/noche en la vista del mundo (sprint 30, T8; `docs/daynight.md`). Recalcula la
 * transformación al cambiar de sesión, de mapa, de hora del servidor (`BT`) o de ajuste, y una vez
 * por minuto mientras tanto. Sin `BT` todavía, pide la hora (`requestServerTime`, que manda `BD`
 * como mucho una vez por minuto) si el mapa es exterior y el ciclo está activo.
 */

import { type SessionState, serverNow } from "@dc/game-core";
import {
  type DaylightTint,
  daylightFor,
  sameDaylight,
  type WorldView,
} from "@dc/world";
import { useEffect, useRef } from "react";

/** Recalcular una vez por minuto (el tramo más corto de la tabla dura 30). */
const DAYLIGHT_REFRESH_MS = 60_000;

function isOutdoor(state: SessionState | null): boolean {
  const map = state?.map ?? null;
  return map !== null && "outdoor" in map && map.outdoor === true;
}

export function useDaylight(input: {
  view: WorldView | null;
  state: SessionState | null;
  /** Reloj de la sesión (`Clock.now`). */
  now: () => number;
  /** Ajuste `display.dayNight` (T6); `false` = día siempre. */
  enabled: boolean;
  /** Manda la intención `requestServerTime` por la sesión activa. */
  requestServerTime: () => void;
}): void {
  const { view, state, enabled } = input;
  const live = useRef(input);
  live.current = input;
  const applied = useRef<{ view: WorldView; tint: DaylightTint } | null>(null);

  const sessionId = state?.sessionId ?? null;
  const mapId = state?.map?.id ?? null;
  const outdoor = isOutdoor(state);
  const offset = state?.world.serverTime.offsetMs ?? null;

  // biome-ignore lint/correctness/useExhaustiveDependencies: sesión, mapa, exterior, `BT` y ajuste son los disparadores
  useEffect(() => {
    if (view === null) return;
    const run = (): void => {
      const { state: current, now, requestServerTime } = live.current;
      const serverMs = current === null ? null : serverNow(current, now());
      if (enabled && outdoor && serverMs === null) requestServerTime();
      const tint = daylightFor({ serverMs, outdoor, enabled });
      const last = applied.current;
      if (
        last !== null &&
        last.view === view &&
        sameDaylight(last.tint, tint)
      ) {
        return;
      }
      view.setDaylight(tint);
      applied.current = { view, tint };
    };
    run();
    const timer = setInterval(run, DAYLIGHT_REFRESH_MS);
    return () => clearInterval(timer);
  }, [view, sessionId, mapId, outdoor, offset, enabled]);
}
