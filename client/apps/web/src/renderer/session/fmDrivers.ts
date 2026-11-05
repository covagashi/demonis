/**
 * Conductores de la serie de forjamagia (sprint 26, T6): uno por sesión registrada
 * (`attachFmSeriesDriver`), que lanza el siguiente intento tras cada `confirmed`, reenvía y da por
 * incierto un intento sin respuesta. Cuando cambia la sesión activa (Héroes), avisa con
 * `setActive`: la serie de una sesión que deja de verse se detiene con `session` (pregunta 2).
 */

import {
  attachFmSeriesDriver,
  type Clock,
  type FmSeriesDriver,
} from "@dc/game-core";

import type { SessionRegistry } from "./registry";

export function attachFmDrivers(
  registry: SessionRegistry,
  clock: Clock,
): () => void {
  const drivers = new Map<
    string,
    { driver: FmSeriesDriver; active: boolean; session: unknown }
  >();

  const sync = (): void => {
    const activeId = registry.active()?.id ?? null;
    const ids = new Set(registry.ids());
    for (const [id, entry] of drivers) {
      if (!ids.has(id) || registry.get(id) !== entry.session) {
        entry.driver.detach();
        drivers.delete(id);
      }
    }
    for (const id of ids) {
      const session = registry.get(id);
      if (session === undefined) continue;
      const active = id === activeId;
      const entry = drivers.get(id);
      if (entry === undefined) {
        drivers.set(id, {
          driver: attachFmSeriesDriver(session, clock, { active }),
          active,
          session,
        });
      } else if (entry.active !== active) {
        entry.active = active;
        entry.driver.setActive(active);
      }
    }
  };

  const off = registry.subscribe(sync);
  sync();
  return () => {
    off();
    for (const entry of drivers.values()) entry.driver.detach();
    drivers.clear();
  };
}
