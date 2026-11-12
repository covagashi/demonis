/**
 * Datos de presentación de la pelea que arma la app desde el estado inmediato (sprint 18, T5):
 * ficha del luchador (`FighterTooltip`), chips y contadores de efectos y los textos de los retos.
 * Lee el lang (`spells`, `states`, `fightChallenge`) como `hud/langLookup.ts`; nunca lanza.
 */

import {
  type LangData,
  type SessionState,
  selectPlayedFighter,
  selectPlayedTeam,
  selectTimeline,
  type TimelineRow,
} from "@dc/game-core";
import type {
  FightChallengeInfo,
  FighterEffectChip,
  FighterTooltipData,
} from "@dc/ui";

import { spellName } from "../hud/langLookup";

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

/** Nombre de un estado de pelea: lang `states` (`ST[id].n`) o «estado <id>». */
function stateName(lang: LangData, stateId: number): string {
  const n = rec(rec(rec(lang.states)?.ST)?.[String(stateId)])?.n;
  return typeof n === "string" && n !== "" ? n : `estado ${stateId}`;
}

/**
 * Reto del lang `fightChallenge` (`FC[tipo]`: `n` nombre, `d` objetivo con `%1` = objetivo, `g`
 * icono). `targetName` va ya con su nivel («Nombre (Niv. 12)», `FightChallengeData.as`). Con
 * `assetsBaseUrl`, el icono es `icons/challenges/<g>.svg` (sprint 50, H43).
 */
export function challengeInfo(
  lang: LangData,
  type: number,
  targetName: string | null,
  assetsBaseUrl?: string,
): FightChallengeInfo | undefined {
  const entry = rec(rec(rec(lang.fightChallenge)?.FC)?.[String(type)]);
  if (entry === null) return undefined;
  const name = typeof entry.n === "string" ? entry.n : `#${type}`;
  const objective = typeof entry.d === "string" ? entry.d : "";
  return {
    name,
    objective: objective.replace(/%1/g, targetName ?? "?"),
    icon:
      assetsBaseUrl === undefined || typeof entry.g !== "number"
        ? null
        : `${assetsBaseUrl}icons/challenges/${entry.g}.svg`,
  };
}

/**
 * Chips de los efectos activos (`GIE`) sobre `targetId`: el nombre del hechizo que los puso, los
 * turnos que quedan y bonus si el lanzador es del mismo equipo que el objetivo (malus si no).
 */
export function effectChips(
  state: SessionState,
  lang: LangData,
  targetId: number,
): FighterEffectChip[] {
  const fight = state.fight;
  if (fight === null) return [];
  const target = fight.fighters.get(targetId);
  if (target === undefined) return [];
  const chips: FighterEffectChip[] = [];
  const seen = new Set<string>();
  for (const effect of fight.effects) {
    if (effect.targetId !== targetId) continue;
    // Un hechizo con varios efectos da un solo chip (el de más turnos).
    const key = `${effect.spellId}:${effect.casterId}`;
    const caster =
      effect.casterId === null
        ? undefined
        : fight.fighters.get(effect.casterId);
    const positive = caster === undefined || caster.team === target.team;
    const label = spellName(lang, effect.spellId) ?? `#${effect.spellId}`;
    if (seen.has(key)) {
      const prev = chips.find((c) => c.label === label);
      if (prev !== undefined && prev.turns < effect.turns) {
        prev.turns = effect.turns;
      }
      continue;
    }
    seen.add(key);
    chips.push({ label, turns: effect.turns, positive });
  }
  return chips;
}

/** Contadores de bonus y malus por luchador (maqueta v10, sobre cada retrato de la línea). */
export function buffCounts(
  state: SessionState,
  lang: LangData,
): Map<number, { bonus: number; malus: number }> {
  const out = new Map<number, { bonus: number; malus: number }>();
  const fight = state.fight;
  if (fight === null) return out;
  const targets = new Set(fight.effects.map((e) => e.targetId));
  for (const id of targets) {
    const chips = effectChips(state, lang, id);
    const bonus = chips.filter((c) => c.positive).length;
    out.set(id, { bonus, malus: chips.length - bonus });
  }
  return out;
}

/** Ficha del luchador `id`; `null` si no está en la línea de turnos (muerto o sin pelea). */
export function fighterTooltipData(
  state: SessionState,
  lang: LangData,
  id: number,
  rows: readonly TimelineRow[],
): FighterTooltipData | null {
  const fight = state.fight;
  const fighter = fight?.fighters.get(id);
  const row = rows.find((r) => r.id === id);
  if (fight == null || fighter === undefined || row === undefined) return null;
  const wire = state.actors.get(id)?.wire;
  const resists =
    !row.hidden && wire !== undefined && "resistances" in wire
      ? wire.resistances.slice(0, 5)
      : [];
  // H71: los campos 6 y 7 de las resistencias del `GM` son la esquiva de PA y de PM.
  const dodge =
    !row.hidden && wire !== undefined && "resistances" in wire
      ? {
          ap: wire.resistances[5] ?? 0,
          mp: wire.resistances[6] ?? 0,
        }
      : null;
  const playedTeam = selectPlayedFighter(state)?.team ?? fight.myTeam;
  return {
    name: row.name,
    level: row.level,
    hp: row.hp,
    hpMax: row.hpMax,
    ap: row.hidden ? null : fighter.ap,
    mp: row.hidden ? null : fighter.mp,
    resists,
    ...(dodge === null ? {} : { dodge }),
    states: [...fighter.states].map((s) => stateName(lang, s)),
    effects: effectChips(state, lang, id),
    team: fighter.team,
    ...(playedTeam === null ? {} : { ally: fighter.team === playedTeam }),
  };
}

/**
 * Retrato de la línea de turnos: la ruta que decide `selectTimeline` (cabeza de clase clásica,
 * retrato de Demonis de las clases modernas, retrato del bestiario del monstruo) sobre la base de
 * assets.
 */
export function portraitUrl(
  assetsBaseUrl: string,
  row: TimelineRow,
): string | null {
  return row.portraitPath === null
    ? null
    : `${assetsBaseUrl}${row.portraitPath}`;
}

/**
 * Retratos de la línea de turnos del HUD flotante (sprint 54, T7), por orden de preferencia: la cara
 * del gfx (`artworks/faces/<gfx>.webp`, la del retrato del jugador), la ruta de `selectTimeline`
 * (cabeza de clase, retrato de Demonis o del bestiario) y el artwork grande. La línea pasa a la
 * siguiente si una falla.
 */
export function timelinePortraits(
  assetsBaseUrl: string,
  row: TimelineRow,
): string[] {
  const out: string[] = [];
  if (row.gfxId !== null)
    out.push(`${assetsBaseUrl}artworks/faces/${row.gfxId}.webp`);
  const path = portraitUrl(assetsBaseUrl, row);
  if (path !== null) out.push(path);
  if (row.gfxId !== null)
    out.push(`${assetsBaseUrl}artworks/big/${row.gfxId}.webp`);
  return [...new Set(out)];
}

/**
 * Filas de la línea de turnos (sprint 54, T7): las de `selectTimeline` y, en la colocación (antes de
 * `GTL`, con `turnOrder` vacío), los luchadores por equipos, el del jugado primero, para que la línea
 * diga quién hay en la pelea como en la maqueta v16b. Solo cambia el orden que se le pasa al selector.
 */
export function timelineRows(
  state: SessionState,
  lang: LangData,
): TimelineRow[] {
  const fight = state.fight;
  if (fight == null) return [];
  if (fight.phase !== "placement" || fight.turnOrder.length > 0) {
    return selectTimeline(state, lang);
  }
  const own = selectPlayedTeam(state) ?? fight.myTeam ?? 0;
  const ids = [...fight.fighters.values()]
    .filter((f) => !f.dead)
    .sort((a, b) => Number(a.team !== own) - Number(b.team !== own))
    .map((f) => f.id);
  return selectTimeline(
    { ...state, fight: { ...fight, turnOrder: ids } },
    lang,
  );
}
