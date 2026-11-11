/**
 * Vista del resultado de pelea (sprint 18, T2; `GameResult` y `GameResultLight` del Flash).
 * Firma congelada por T1 (`docs/fight-ui.md` §10); la consumen `FightResultWindow` y
 * `FightResultCompact` (T6).
 */

import type { LangData } from "../lang/types";
import type { FightResult } from "../state/fight";
import type { SessionState } from "../state/types";
import { actorLangOf, itemName } from "./fightNames";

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
  /**
   * Energía perdida en la derrota (`Im034`, `FightState.energyLost` o `lastFightEnergyLost` si
   * `result` es el de esa pelea); `null` si no llegó.
   */
  energyLost: number | null;
  /**
   * Retos de la pelea tal como estaban al llegar el `GE` (sprint 53, H79; «Bonus de retos» de
   * `GameResult.as:118-133` y `GameResultLight.as:105-115`); vacío si no hubo.
   */
  challenges: readonly FightResultChallenge[];
}

/** Un reto del resultado: su estado final y los bonus que daba. */
export interface FightResultChallenge {
  type: number;
  status: "running" | "ok" | "ko";
  xpBonus: number;
  dropBonus: number;
}

type ResultLine = Exclude<FightResult["lines"][number], { kind: "chest" }>;

function dropsOf(
  lang: LangData,
  drops: ResultLine["drops"],
): FightResultDrop[] {
  return drops.map((d) => ({
    templateId: d.templateId,
    name: itemName(lang, d.templateId),
    quantity: d.quantity,
    rarity: d.rarity,
  }));
}

/** Nombre de una fila: un monstruo trae el id de plantilla como texto y se busca en el lang. */
function rowName(lang: LangData, line: ResultLine): string {
  if (line.id < 0 && /^\d+$/.test(line.name)) {
    return actorLangOf(lang).monster(Number(line.name))?.name ?? line.name;
  }
  return line.name;
}

function rowOf(
  lang: LangData,
  line: ResultLine,
  ownId: number | undefined,
): FightResultRow {
  const xp = {
    min: line.xpMin,
    value: line.xp,
    max: line.xpMax,
    gained: line.xpWon,
  };
  const common = {
    id: line.id,
    name: rowName(lang, line),
    level: line.level,
    dead: line.dead,
    isMe: line.id === ownId,
    kamas: line.kamas,
    drops: dropsOf(lang, line.drops),
  };
  if (line.kind === "honor") {
    return {
      ...common,
      xp,
      guildXp: 0,
      mountXp: 0,
      honour: {
        min: line.honorMin,
        value: line.honor,
        max: line.honorMax,
        gained: line.honorWon,
      },
      dishonour: { value: line.dishonor, gained: line.dishonorWon },
    };
  }
  return {
    ...common,
    xp,
    guildXp: line.xpGuild,
    mountXp: line.xpMount,
    honour: null,
    dishonour: null,
  };
}

/**
 * Vista del resultado (`GameResult` y `GameResultLight`). Los ganadores son las líneas con
 * `result` 2 (y 5, recaudador, mientras no se confirme con una captura) y los perdedores las de
 * `result` 0; las líneas de cofre no tienen fila. El título usa el nombre del personaje propio.
 */
export function selectFightResultView(
  result: FightResult,
  state: SessionState,
  lang: LangData,
): FightResultView {
  const ownId = state.character?.id;
  const lines = result.lines.filter((l): l is ResultLine => l.kind !== "chest");
  const rows = lines.map((l) => ({ line: l, row: rowOf(lang, l, ownId) }));
  const winners = rows.filter(({ line }) => line.result !== 0);
  const own = rows.find(({ row }) => row.isMe);
  const won = own !== undefined && own.line.result !== 0;
  const name = own?.row.name ?? state.character?.name ?? "";
  return {
    won,
    title: `${won ? "Victoria" : "Fin del combate"} · ${name}`,
    durationMs: result.durationMs,
    stars: result.stars,
    aggression: result.type === 1,
    me:
      own === undefined
        ? null
        : {
            xp: own.line.xpWon,
            kamas: own.line.kamas,
            guildXp: own.row.guildXp,
            mountXp: own.row.mountXp,
            drops: own.row.drops,
          },
    winners: winners.map(({ row }) => row),
    losers: rows.filter(({ line }) => line.result === 0).map(({ row }) => row),
    xpBar: own?.row.xp ?? null,
    energyLost:
      state.fight !== null && result === state.fight.result
        ? state.fight.energyLost
        : result === state.lastFightResult
          ? state.lastFightEnergyLost
          : null,
    challenges: frozenChallenges(result, state),
  };
}

/** Retos congelados del resultado: los de `FightState` si es el de la pelea en curso, o los copiados tras ella. */
function frozenChallenges(
  result: FightResult,
  state: SessionState,
): FightResultChallenge[] {
  const source =
    state.fight !== null && result === state.fight.result
      ? state.fight.resultChallenges
      : result === state.lastFightResult
        ? state.lastFightChallenges
        : [];
  return source.map((c) => ({
    type: c.type,
    status: c.status,
    xpBonus: c.xpBonus,
    dropBonus: c.dropBonus,
  }));
}
