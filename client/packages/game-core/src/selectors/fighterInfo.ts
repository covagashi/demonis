/**
 * Ficha del luchador (sprint 50, H42): lo que enseñan `PlayerInfos.as` (efectos con su hechizo y
 * los turnos que quedan) y `BannerSpriteInfos.as` (nivel, PV, PA, PM, resistencias, esquivas y
 * estados) del Flash. Puro: lee la pelea, los actores y el lang; nunca lanza.
 */

import { formatEffect } from "../items/effectText";
import { langSlot } from "../lang/slot";
import type { LangData } from "../lang/types";
import type { FightBuffEffect } from "../state/fight";
import type { SessionState } from "../state/types";
import { fighterLevel, fighterName, spellName, stateName } from "./fightNames";

/** Turnos de un efecto como los cuenta el Flash (`Effect.getTurnCountStr`). */
export type EffectTurns =
  | { kind: "turns"; turns: number }
  | { kind: "last" }
  | { kind: "infinite" }
  | { kind: "none" };

export interface FighterEffectRow {
  spellId: number;
  spellName: string;
  /** Descripción del lang `effects.E[id].d` con los parámetros del `GIE`. */
  text: string;
  turns: EffectTurns;
  /** `effects.E[id].c`: icono `icons/effects/<c>.svg`; `null` sin característica. */
  characteristic: number | null;
  /** `effects.E[id].o` (`+`, `-`, `/`); el Flash colorea el icono con él. */
  operator: string;
}

export interface FighterStateRow {
  id: number;
  name: string;
  /** Texto corto del lang (`ST[id].s`) o el nombre. */
  short: string;
}

export interface FighterInfo {
  id: number;
  name: string;
  level: number;
  team: 0 | 1;
  hp: number | null;
  hpMax: number | null;
  ap: number | null;
  mp: number | null;
  /** Neutra, tierra, fuego, agua y aire; vacío si no se conocen (invisible o sin `GM`). */
  resists: readonly number[];
  dodge: { ap: number; mp: number } | null;
  /** Estados con `ST[id].d` (`getStateIsDisplayedBanner`), en orden de id. */
  states: readonly FighterStateRow[];
  effects: readonly FighterEffectRow[];
}

/** `Effect.initialize`: turnos negativos o desde 63 son infinitos. */
export function effectTurns(turns: number): EffectTurns {
  if (turns < 0 || turns >= 63) return { kind: "infinite" };
  if (turns === 0) return { kind: "none" };
  if (turns === 1) return { kind: "last" };
  return { kind: "turns", turns };
}

/** Efectos cuyo tercer parámetro es un estado (`Effect.getDescription`, `case 950`...). */
const STATE_PARAM3 = new Set([950, 951, 2128, 2129, 2137]);

function param(value: string | undefined): number | string | undefined {
  if (value === undefined || value === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : value;
}

function effectRow(lang: LangData, effect: FightBuffEffect): FighterEffectRow {
  const id = String(effect.effectId);
  const template = langSlot(lang, "effects", "E", id, "d");
  const c = langSlot(lang, "effects", "E", id, "c");
  const o = langSlot(lang, "effects", "E", id, "o");
  const params = effect.values.map(param);
  if (STATE_PARAM3.has(effect.effectId) && typeof params[2] === "number") {
    params[2] = stateName(lang, params[2]) || String(params[2]);
  }
  const text =
    typeof template === "string" && template !== "null"
      ? formatEffect(template, params).trim()
      : `#${effect.effectId}`;
  return {
    spellId: effect.spellId,
    spellName: spellName(lang, effect.spellId),
    text,
    turns: effectTurns(effect.turns),
    characteristic: typeof c === "number" ? c : null,
    operator: typeof o === "string" ? o : "",
  };
}

function stateRows(lang: LangData, ids: Iterable<number>): FighterStateRow[] {
  const out: FighterStateRow[] = [];
  for (const id of [...ids].sort((a, b) => a - b)) {
    const shown = langSlot(lang, "states", "ST", String(id), "d");
    if (shown === false) continue;
    const name = stateName(lang, id) || `estado ${id}`;
    const short = langSlot(lang, "states", "ST", String(id), "s");
    out.push({
      id,
      name,
      short: typeof short === "string" && short !== "" ? short : name,
    });
  }
  return out;
}

/** Ficha del luchador `id` de la pelea; `null` sin pelea o si no está. */
export function selectFighterInfo(
  state: SessionState,
  lang: LangData,
  id: number,
): FighterInfo | null {
  const fight = state.fight;
  const fighter = fight?.fighters.get(id);
  if (fight == null || fighter === undefined) return null;
  const actor = state.actors.get(id);
  const wire = actor?.wire;
  const known = !fighter.hidden && wire !== undefined && "resistances" in wire;
  const resistances = known ? wire.resistances : [];
  return {
    id,
    name: fighterName(state, lang, id),
    level: fighterLevel(state, lang, id),
    team: fighter.team,
    hp: fighter.hidden ? null : fighter.hp,
    hpMax: fighter.hidden ? null : fighter.hpMax,
    ap: fighter.hidden ? null : fighter.ap,
    mp: fighter.hidden ? null : fighter.mp,
    resists: resistances.slice(0, 5),
    dodge: known ? { ap: resistances[5] ?? 0, mp: resistances[6] ?? 0 } : null,
    states: stateRows(lang, fighter.states),
    effects: fight.effects
      .filter((e) => e.targetId === id)
      .map((e) => effectRow(lang, e)),
  };
}
