/**
 * Intención `heroesEnable` (sprint 19): `YHQE1`, una vez por conexión y solo después de `ASK`.
 * El servidor ignora los `Y…` mientras no hay personaje (`game/GameClient.java:385-387`, en
 * `02-game/src`) y marca la conexión como cliente Héroes con `YHQE1` (`:406`); sin esa marca
 * ignora `YHT|` y `YHQ|` (`:407-408`) y replica los diálogos de PNJ del maestro a sus esclavos
 * (`:2841`). Invariante I7 de `docs/heroes.md`.
 */

import { out } from "@dc/protocol";
import { GENERAL_ANTIFLOOD_MS } from "../chat/rules";
import { TEAM_COMMANDS } from "../heroes/types";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  HeroesEnableIntent,
  HeroQuestReplayIntent,
  HeroTeamActionIntent,
  HeroTeamQueryIntent,
  HeroTeamQuestsIntent,
  HeroTeamReadIntent,
  IntentOutcome,
  TeamCommandIntent,
} from "./types";

/** Marca en `SessionState.demonis`; `login` crea un estado nuevo, así que dura una conexión. */
export const HEROES_ENABLED_FLAG = "heroesEnabled";

export function heroesEnableIntent(
  state: SessionState,
  _intent: HeroesEnableIntent,
  _now: number,
): IntentOutcome {
  if (
    state.character === null ||
    (state.phase !== "entering" && state.phase !== "world")
  ) {
    return refuse(state, "phase");
  }
  // Ya enviado en esta conexión: aceptada sin reenviar (I7).
  if (state.demonis[HEROES_ENABLED_FLAG] === true) {
    return { result: { ok: true }, state, effects: [] };
  }
  return {
    result: { ok: true },
    state: {
      ...state,
      demonis: { ...state.demonis, [HEROES_ENABLED_FLAG]: true },
    },
    effects: [{ type: "send", line: out.demonis.heroesEnable() }],
  };
}

// ---------------------------------------------------------------------------------------------
// Equipo `YHT` (sprint 20, T3)
// ---------------------------------------------------------------------------------------------

/**
 * Las intenciones de equipo salen por la sesión del héroe al que afectan (I8). Exigen
 * personaje y fase de entrada o mundo; la regla de pelea (salvo `world-follow`) la aplica el
 * `TeamClient`. El servidor ignora la línea sin responder si la conexión no mandó `YHQE1`
 * (`game/GameClient.java:412`) o si pasa de 2048 caracteres
 * (`feature/heroes/HeroTeamProtocol.java:20`); un emisor que lanza `RangeError` vuelve como
 * `invalid`.
 */
function sendTeamLine(state: SessionState, build: () => string): IntentOutcome {
  if (
    state.character === null ||
    (state.phase !== "entering" && state.phase !== "world")
  ) {
    return refuse(state, "phase");
  }
  let line: string;
  try {
    line = build();
  } catch (error) {
    if (error instanceof RangeError) return refuse(state, "invalid");
    throw error;
  }
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line }],
  };
}

export function heroTeamReadIntent(
  state: SessionState,
  intent: HeroTeamReadIntent,
  _now: number,
): IntentOutcome {
  return sendTeamLine(state, () => out.heroes.teamRead(intent.uuid));
}

export function heroTeamQueryIntent(
  state: SessionState,
  intent: HeroTeamQueryIntent,
  _now: number,
): IntentOutcome {
  return sendTeamLine(state, () => {
    if (intent.what === "sets") return out.heroes.teamSets(intent.uuid);
    if (intent.what === "consumables") {
      return out.heroes.teamConsumables(intent.uuid);
    }
    throw new RangeError("heroTeamQuery.what");
  });
}

export function heroTeamQuestsIntent(
  state: SessionState,
  intent: HeroTeamQuestsIntent,
  _now: number,
): IntentOutcome {
  return sendTeamLine(state, () =>
    out.heroes.teamQuests(intent.uuid, intent.token, intent.page),
  );
}

export function heroTeamActionIntent(
  state: SessionState,
  intent: HeroTeamActionIntent,
  _now: number,
): IntentOutcome {
  return sendTeamLine(state, () =>
    out.heroes.teamAction(intent.uuid, intent.action, intent.seq, intent.args),
  );
}

/** `YHQ|<idPersonajeOrigen>|<ticket>` desde una secundaria (`GameClient.java:412-413`). */
export function heroQuestReplayIntent(
  state: SessionState,
  intent: HeroQuestReplayIntent,
  _now: number,
): IntentOutcome {
  return sendTeamLine(state, () =>
    out.heroes.questReplay(intent.characterId, intent.ticket),
  );
}

/**
 * Respaldo por comandos (sprint 20, T10): `BM*|<comando>|` con lista blanca. El servidor solo
 * analiza el comando si el canal `*` está activo y respeta el antiflood de 500 ms
 * (`game/GameClient.java:2290-2304`); aquí se evita provocar ambos rechazos silenciosos.
 */
export function teamCommandIntent(
  state: SessionState,
  intent: TeamCommandIntent,
  now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (
    typeof intent.command !== "string" ||
    !(TEAM_COMMANDS as readonly string[]).includes(intent.command)
  ) {
    return refuse(state, "invalid");
  }
  if (!state.chat.channels.includes("*")) return refuse(state, "channelOff");
  const last = state.chat.lastSendAt["*"];
  if (last !== undefined && now - last < GENERAL_ANTIFLOOD_MS) {
    return refuse(state, "tooFast");
  }
  return {
    result: { ok: true },
    state: {
      ...state,
      chat: {
        ...state.chat,
        lastSendAt: { ...state.chat.lastSendAt, "*": now },
      },
    },
    effects: [{ type: "send", line: out.chat.say("*", intent.command, "") }],
  };
}
