/**
 * Intenciones de ficha y grimorio (sprint 21 T4). Fuentes en `02-game/src`: boost de
 * características `game/GameClient.java:1990-2003` y `client/Player.java:boostStats2`; hechizos
 * `game/GameClient.java:10035-10067` y `client/Player.java:2004-2050`.
 */

import { out } from "@dc/protocol";

import type { LangData } from "../lang/types";
import {
  BOOST_EFFECT_OF_STAT,
  boostTiersOf,
  previewBoost,
} from "../rules/boostCost";
import { spellGrade } from "../rules/spellCast";
import { canUpgrade } from "../rules/spellUpgrade";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  BoostStatIntent,
  DowngradeSpellIntent,
  ForgetSpellIntent,
  IntentOutcome,
  ResetStatsIntent,
  UpgradeSpellIntent,
} from "./types";

const inWorld = (state: SessionState): boolean =>
  state.phase === "world" && state.character !== null;

function send(state: SessionState, line: string): IntentOutcome {
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line }],
  };
}

const isId = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0;

/**
 * `AB<stat>|<puntos>`. Con tramos de lang (clases 1 a 12) comprueba que el capital alcance para el
 * primer punto; para las clases 21 a 27, que no están en `lang.classes`, solo exige capital
 * positivo y el `As` de respuesta dice lo que pasó (pregunta abierta 2 del sprint).
 */
export function boostStatIntent(
  state: SessionState,
  intent: BoostStatIntent,
  _now: number,
  lang: LangData,
): IntentOutcome {
  if (!inWorld(state) || state.character === null)
    return refuse(state, "phase");
  const effectId = BOOST_EFFECT_OF_STAT[intent.statId];
  if (
    effectId === undefined ||
    !Number.isSafeInteger(intent.points) ||
    intent.points < 1
  ) {
    return refuse(state, "invalid");
  }
  const capital = state.stats?.capital ?? 0;
  if (capital <= 0) return refuse(state, "noCapital");
  const tiers = boostTiersOf(lang, state.character.classId, intent.statId);
  if (tiers !== null) {
    const base = state.stats?.effects[effectId]?.base ?? 0;
    if (previewBoost(tiers, base, 1, capital).pointsGained < 1) {
      return refuse(state, "noCapital");
    }
  }
  return send(state, out.hud.boostStat(intent.statId, intent.points));
}

/** `SB<id>`: sube un nivel si hay puntos y el personaje tiene el nivel del grado siguiente. */
export function upgradeSpellIntent(
  state: SessionState,
  intent: UpgradeSpellIntent,
  _now: number,
  lang: LangData,
): IntentOutcome {
  if (!inWorld(state) || state.character === null)
    return refuse(state, "phase");
  if (!isId(intent.spellId)) return refuse(state, "invalid");
  const spell = state.spells.byId.get(intent.spellId);
  if (spell === undefined) return refuse(state, "notFound");
  const check = canUpgrade(
    spell.level,
    state.stats?.spellPoints ?? 0,
    state.character.level,
    // Sin dato en el lang decide el servidor: no se bloquea por nivel.
    (level) => spellGrade(lang, intent.spellId, level)?.minLevel ?? 0,
  );
  if (!check.ok) {
    return refuse(
      state,
      check.reason === "maxLevel"
        ? "maxLevel"
        : check.reason === "points"
          ? "noSpellPoints"
          : "spellLevel",
    );
  }
  return send(state, out.hud.upgradeSpell(intent.spellId));
}

/** `SD<id>`: baja un nivel; el servidor lo rechaza en pelea y en el nivel 1. */
export function downgradeSpellIntent(
  state: SessionState,
  intent: DowngradeSpellIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (state.fight !== null) return refuse(state, "fight");
  if (!isId(intent.spellId)) return refuse(state, "invalid");
  const spell = state.spells.byId.get(intent.spellId);
  if (spell === undefined) return refuse(state, "notFound");
  if (spell.level <= 1) return refuse(state, "invalid");
  return send(state, out.hud.downgradeSpell(intent.spellId));
}

/**
 * `SF<id>` (sprint 47, H04): solo con la ventana abierta por `SF+`; un hechizo de nivel 2 o más
 * vuelve al 1 y devuelve sus puntos (`client/Player.java` `forgetSpell`). `-1` cierra la ventana:
 * el servidor suelta la acción (`game/GameClient.java:10069-10085`).
 */
export function forgetSpellIntent(
  state: SessionState,
  intent: ForgetSpellIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!state.spells.forgetOpen) return refuse(state, "phase");
  if (intent.spellId === -1) {
    const next = send(state, out.hud.forgetSpell(-1));
    return {
      ...next,
      state: {
        ...next.state,
        spells: { ...next.state.spells, forgetOpen: false },
      },
    };
  }
  if (!isId(intent.spellId)) return refuse(state, "invalid");
  const spell = state.spells.byId.get(intent.spellId);
  if (spell === undefined) return refuse(state, "notFound");
  if (spell.level <= 1) return refuse(state, "invalid");
  return send(state, out.hud.forgetSpell(intent.spellId));
}

/** `Apk`/`Apc` (sprint 47, H47): en el mundo y fuera de pelea (`game/GameClient.java:1836-1866`). */
export function resetStatsIntent(
  state: SessionState,
  intent: ResetStatsIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (state.fight !== null) return refuse(state, "fight");
  return send(state, out.game.resetStats(intent.keepScrolls));
}
