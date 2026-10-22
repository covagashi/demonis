/**
 * Vista del resultado de pelea (sprint 18, T2; `GameResult` y `GameResultLight` del Flash).
 * Firma congelada por T1 (`docs/fight-ui.md` §10); la consumen `FightResultWindow` y
 * `FightResultCompact` (T6).
 */

import type { LangData } from "../lang/types";
import type { FightResult } from "../state/fight";
import type { SessionState } from "../state/types";

/** Objeto ganado, con el nombre del lang `items`. */
export interface FightResultDrop {
  templateId: number;
  name: string;
  quantity: number;
  /** Rareza del objeto (`ItemSlot`); `null` si no viene. */
  rarity: number | null;
}

/** Barra de experiencia u honor: de `min` a `max`, valor final `value` y lo ganado `gained`. */
export interface FightResultBar {
  min: number;
  value: number;
  max: number;
  gained: number;
}

/** Fila de las tablas Ganadores y Perdedores. */
export interface FightResultRow {
  id: number;
  /** Nombre del personaje o del monstruo (lang `monsters`). */
  name: string;
  level: number;
  dead: boolean;
  isMe: boolean;
  /** Experiencia (líneas `xp`, y la parte de XP de las de honor). */
  xp: FightResultBar | null;
  guildXp: number;
  mountXp: number;
  kamas: number;
  drops: readonly FightResultDrop[];
  /** Solo en agresión (`type 1`). */
  honour: FightResultBar | null;
  dishonour: { value: number; gained: number } | null;
}

export interface FightResultView {
  /** El propio está entre los ganadores. */
  won: boolean;
  /** «Victoria · <nombre>» o «Fin del combate · <nombre>». */
  title: string;
  durationMs: number;
  stars: number | null;
  /** `FightResult.type === 1`: columnas de honor en lugar de XP. */
  aggression: boolean;
  /** Lo del propio (ventana compacta); `null` si no está en el resultado. */
  me: {
    xp: number;
    kamas: number;
    guildXp: number;
    mountXp: number;
    drops: readonly FightResultDrop[];
  } | null;
  winners: readonly FightResultRow[];
  losers: readonly FightResultRow[];
  /** Barra de XP del propio; `null` si no está. */
  xpBar: FightResultBar | null;
}

export function selectFightResultView(
  _result: FightResult,
  _state: SessionState,
  _lang: LangData,
): FightResultView {
  throw new Error("sprint 18 T2: sin implementar");
}
