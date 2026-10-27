/**
 * Ajustes de pelea que leen el mundo y el HUD (sprint 18, ampliación de C4). Desde el sprint 30
 * (T6a) no se guardan aparte: salen de `settings.combat` del almacén de ajustes
 * (`deriveFightSettings`, `fight/viewSettings.ts`). Aquí solo los tipos. No son estado del juego: el
 * núcleo no los lee.
 */

export type SelfCastKey = "Alt" | "Control" | "Shift";

export interface FightSettings {
  /** Ventana de resultado al llegar `GE` (`UseLightEndFightUI` del Flash). */
  resultMode: "full" | "compact";
  /** Modo Criaturas de Demonis (`DemonisFightCreatures`) para la pelea en curso. */
  creatures: boolean;
  /** Marcar las celdas donde se puede lanzar («AdvancedLineOfSight»). */
  advancedLos: boolean;
  /** Tecla que, pulsada al hacer clic en un hechizo, lo lanza en la celda propia. */
  selfCastKey: SelfCastKey;
  /** Marcar el alcance de movimiento (`OPTION_SPRITEMOVE`). */
  showMoveRange: boolean;
}
