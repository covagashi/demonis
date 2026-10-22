/**
 * Ajustes de pelea del cliente (sprint 18, ampliación de C4): clave `settings.fight` del almacén
 * (C2), junto a `settings.chat` del sprint 16. Aquí solo el tipo, los valores por defecto y la
 * lectura tolerante; el almacén reactivo vive en la app (`apps/desktop`, T5 y T6), como
 * `chatSettings.ts`. No son estado del juego: el núcleo no los lee.
 */

export type SelfCastKey = "Alt" | "Control" | "Shift";

export interface FightSettings {
  /** Ventana de resultado al llegar `GE` (`UseLightEndFightUI` del Flash). */
  resultMode: "full" | "compact";
  /** Modo Criaturas de Demonis (`DemonisFightCreatures`). */
  creatures: boolean;
  /** Marcar las celdas donde se puede lanzar («AdvancedLineOfSight»). */
  advancedLos: boolean;
  /** Tecla que, pulsada al hacer clic en un hechizo, lo lanza en la celda propia. */
  selfCastKey: SelfCastKey;
}

export const DEFAULT_FIGHT_SETTINGS: Readonly<FightSettings> = Object.freeze({
  resultMode: "full",
  creatures: false,
  advancedLos: true,
  selfCastKey: "Alt",
});

const SELF_CAST_KEYS: readonly SelfCastKey[] = ["Alt", "Control", "Shift"];

/**
 * `settings.fight` leído del almacén: cada campo ausente o con un valor no válido toma el valor
 * por defecto. Nunca lanza.
 */
export function readFightSettings(raw: unknown): FightSettings {
  const o =
    typeof raw === "object" && raw !== null
      ? (raw as Record<string, unknown>)
      : {};
  const d = DEFAULT_FIGHT_SETTINGS;
  return {
    resultMode:
      o.resultMode === "full" || o.resultMode === "compact"
        ? o.resultMode
        : d.resultMode,
    creatures: typeof o.creatures === "boolean" ? o.creatures : d.creatures,
    advancedLos:
      typeof o.advancedLos === "boolean" ? o.advancedLos : d.advancedLos,
    selfCastKey: SELF_CAST_KEYS.includes(o.selfCastKey as SelfCastKey)
      ? (o.selfCastKey as SelfCastKey)
      : d.selfCastKey,
  };
}
