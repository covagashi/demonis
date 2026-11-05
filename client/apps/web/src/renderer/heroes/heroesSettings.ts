/**
 * Modo Héroes encendido o apagado entre arranques (sprint 19, integración del panel): clave
 * `settings.heroes` del almacén (C2), `{ enabled: boolean }`. Mismo patrón que `settings.chat` y
 * `settings.fight`: se mezcla con el resto del blob. Es una opción global de la app (I6); por
 * sesión solo hay cuenta, servidor y personaje. `heroes.roster` y `heroes.preferences` tienen forma
 * cerrada por el sprint y no tienen sitio para este booleano.
 */

export interface HeroesSettingsStore {
  get<T>(key: "settings"): Promise<T | undefined>;
  set<T>(key: "settings", value: T): Promise<void>;
}

/** `settings.heroes.enabled`; `false` si no está, no es booleano o el almacén falla. */
export async function readHeroesEnabled(
  store: HeroesSettingsStore | undefined,
): Promise<boolean> {
  try {
    const blob = await store?.get<Record<string, unknown>>("settings");
    const heroes = blob?.heroes;
    return (
      typeof heroes === "object" &&
      heroes !== null &&
      (heroes as { enabled?: unknown }).enabled === true
    );
  } catch {
    return false;
  }
}

/** Guarda `settings.heroes.enabled`; un fallo del almacén se ignora (vale para esta ejecución). */
export async function writeHeroesEnabled(
  store: HeroesSettingsStore | undefined,
  enabled: boolean,
): Promise<void> {
  if (store === undefined) return;
  try {
    const blob = (await store.get<Record<string, unknown>>("settings")) ?? {};
    await store.set("settings", { ...blob, heroes: { enabled } });
  } catch {
    // Sin almacén escribible, el modo sigue como está en memoria.
  }
}
