/**
 * Ciclo día/noche en la vista del mundo (sprint 30, T8; `docs/daynight.md`). Recalcula la
 * transformación al cambiar de sesión, de mapa, de hora del servidor (`BT`) o de ajuste, y una vez
 * por minuto mientras tanto. Sin `BT` todavía, pide la hora (`requestServerTime`, que manda `BD`
 * como mucho una vez por minuto) si el ciclo está activo, también en un mapa interior (como el Flash,
 * que pide `BD` con cada `As` sin mirar el mapa): así la principal la tiene antes de que un héroe
 * llegue a un mapa exterior. La hora del servidor
 * es la misma para todas las sesiones: si la visible aún no tiene `BT` pero otra ya lo trajo, se usa
 * ese desfase y no se manda nada (sprint 19: cambiar de héroe no envía paquetes).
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
  /** Último desfase `BT` conocido de cualquier sesión mostrada (mismo servidor y mismo reloj). */
  const knownOffset = useRef<number | null>(null);
  /** Sesión del último cálculo: el cambio de héroe nunca pide la hora (sprint 19, I5). */
  const lastSession = useRef<string | null>(null);

  const sessionId = state?.sessionId ?? null;
  const mapId = state?.map?.id ?? null;
  const outdoor = isOutdoor(state);
  const offset = state?.world.serverTime.offsetMs ?? null;
  // `BD` solo sale en `world`: el mapa llega (`GDM`) antes de la fase, así que la entrada en el
  // mundo también vuelve a pedir la hora.
  const inWorld = state?.phase === "world";

  // biome-ignore lint/correctness/useExhaustiveDependencies: sesión, mapa, exterior, `BT`, ajuste y entrada en el mundo son los disparadores
  useEffect(() => {
    if (view === null) return;
    // Recién cambiada la sesión visible, este cálculo no pide `BD`: lo harán el cambio de mapa,
    // la entrada en el mundo o el temporizador del minuto.
    let switched =
      lastSession.current !== null && lastSession.current !== sessionId;
    lastSession.current = sessionId;
    const run = (): void => {
      const { state: current, now, requestServerTime } = live.current;
      const own = current === null ? null : serverNow(current, now());
      const ownOffset = current?.world.serverTime.offsetMs ?? null;
      if (ownOffset !== null) knownOffset.current = ownOffset;
      const shared = knownOffset.current;
      const serverMs = own ?? (shared === null ? null : now() + shared);
      if (enabled && serverMs === null && !switched) requestServerTime();
      switched = false;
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
  }, [view, sessionId, mapId, outdoor, offset, enabled, inWorld]);
}
