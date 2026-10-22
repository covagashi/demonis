/**
 * Ajustes de pelea (sprint 18, ampliación de C4): clave `settings.fight` del almacén (C2), con el
 * tipo, los valores por defecto y la lectura de `@dc/game-core` (`readFightSettings`). Mismo patrón
 * que `chatSettings.ts`: se mezclan con el resto del blob y, sin almacén, viven en memoria. Los
 * leen el mundo (modo Criaturas), la barra de hechizos (`selfCastKey`, T5) y el resultado
 * (`resultMode`, T6); los cambia el botón de opciones de pelea (T6) y el sprint 30.
 */

import {
  DEFAULT_FIGHT_SETTINGS,
  type FightSettings,
  readFightSettings,
} from "@dc/game-core";
import { useSyncExternalStore } from "react";

interface Store {
  get<T>(key: "settings"): Promise<T | undefined>;
  set<T>(key: "settings", value: T): Promise<void>;
}

let current: FightSettings = DEFAULT_FIGHT_SETTINGS;
let store: Store | undefined;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

/** Lee `settings.fight` del almacén y avisa a los suscriptores. Seguro si el almacén falla. */
export async function hydrateFightSettings(
  source: Store | undefined,
): Promise<void> {
  store = source;
  try {
    const blob = await source?.get<Record<string, unknown>>("settings");
    current = readFightSettings(blob?.fight);
    emit();
  } catch {
    // Sin almacén legible se queda con los valores por defecto.
  }
}

export function setFightSettings(patch: Partial<FightSettings>): void {
  current = { ...current, ...patch };
  emit();
  const target = store;
  if (target === undefined) return;
  void (async () => {
    try {
      const blob =
        (await target.get<Record<string, unknown>>("settings")) ?? {};
      await target.set("settings", { ...blob, fight: current });
    } catch {
      // No se persiste; el ajuste sigue vivo en memoria.
    }
  })();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFightSettings(): FightSettings {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => current,
  );
}

/** Solo para pruebas: vuelve a los valores por defecto y suelta el almacén. */
export function resetFightSettings(): void {
  current = DEFAULT_FIGHT_SETTINGS;
  store = undefined;
  emit();
}
