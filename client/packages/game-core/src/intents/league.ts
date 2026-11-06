/**
 * Intenciones del Kolizeum con fantasmas y la liga (sprints 44 y 45). Paquetes de
 * `docs/pvp-fantasma.md`, «Protocolo» (cliente a servidor). El servidor es quien manda: aquí solo
 * se evita provocar un rechazo seguro (unirse en combate, en la cola o con un intercambio abierto;
 * un perfil de fantasma con más de 3 hechizos o con hechizos que el personaje no tiene). Rechazos:
 * `phase`, `fight`, `busy`, `invalid`.
 */

import { out } from "@dc/protocol";

import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  IntentOutcome,
  LeagueConfigureIntent,
  LeagueInfoIntent,
  LeagueJoinIntent,
  LeagueLeaveIntent,
  LeagueProfileIntent,
  LeagueRankingIntent,
} from "./types";

/** Hechizos prioritarios como mucho. */
export const LEAGUE_MAX_PRIORITY_SPELLS = 3;
/** Filas por página de la clasificación (`docs/pvp-fantasma.md`). */
export const LEAGUE_PAGE_SIZE = 20;

const PROFILES: readonly string[] = ["a", "d", "r"];
const SCOPES: readonly string[] = ["g", "d", "c"];

function ready(state: SessionState): boolean {
  return state.phase === "world" && state.character !== null;
}

function send(state: SessionState, line: string): IntentOutcome {
  return { result: { ok: true }, state, effects: [{ type: "send", line }] };
}

/** `YKZ|I`: pide el estado. */
export function leagueInfoIntent(
  state: SessionState,
  _intent: LeagueInfoIntent,
  _now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  return send(state, out.league.info());
}

/** `YKZ|J`: entra en la cola. No en combate, ni ya en la cola, ni con un intercambio o diálogo. */
export function leagueJoinIntent(
  state: SessionState,
  _intent: LeagueJoinIntent,
  _now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  if (state.fight !== null) return refuse(state, "fight");
  if (state.demonis.league.queue.status !== "idle") {
    return refuse(state, "busy");
  }
  if (state.exchange !== null || state.dialog !== null) {
    return refuse(state, "busy");
  }
  return send(state, out.league.join());
}

/** `YKZ|Q`: sale de la cola; sin cola no hay nada que enviar. */
export function leagueLeaveIntent(
  state: SessionState,
  _intent: LeagueLeaveIntent,
  _now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  if (state.demonis.league.queue.status === "idle") {
    return refuse(state, "invalid");
  }
  return send(state, out.league.leave());
}

/** `YKZ|C`: perfil `a`, `d` o `r` y hasta 3 hechizos distintos que el personaje tenga. */
export function leagueConfigureIntent(
  state: SessionState,
  intent: LeagueConfigureIntent,
  _now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  if (!PROFILES.includes(intent.profile)) return refuse(state, "invalid");
  const spells = intent.spells ?? [];
  if (spells.length > LEAGUE_MAX_PRIORITY_SPELLS) {
    return refuse(state, "invalid");
  }
  if (new Set(spells).size !== spells.length) return refuse(state, "invalid");
  for (const id of spells) {
    if (!Number.isSafeInteger(id) || !state.spells.byId.has(id)) {
      return refuse(state, "invalid");
    }
  }
  return send(state, out.league.configure(intent.profile, spells));
}

/** `YKZ|T`: pide una página; queda anotada hasta que llegue la respuesta. */
export function leagueRankingIntent(
  state: SessionState,
  intent: LeagueRankingIntent,
  _now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  const page = intent.page ?? 0;
  const filter = intent.scope === "g" ? null : (intent.filter ?? null);
  if (!SCOPES.includes(intent.scope)) return refuse(state, "invalid");
  if (!Number.isSafeInteger(page) || page < 0) return refuse(state, "invalid");
  if ((intent.scope === "g") !== (filter === null)) {
    return refuse(state, "invalid");
  }
  if (filter !== null && (!Number.isSafeInteger(filter) || filter < 0)) {
    return refuse(state, "invalid");
  }
  return {
    result: { ok: true },
    state: {
      ...state,
      demonis: {
        ...state.demonis,
        league: {
          ...state.demonis.league,
          rankingRequest: { scope: intent.scope, filter, page },
        },
      },
    },
    effects: [
      { type: "send", line: out.league.ranking(intent.scope, filter, page) },
    ],
  };
}

/** `YKZ|P`: pide el perfil de un personaje de la clasificación. */
export function leagueProfileIntent(
  state: SessionState,
  intent: LeagueProfileIntent,
  _now: number,
): IntentOutcome {
  if (!ready(state)) return refuse(state, "phase");
  if (!Number.isSafeInteger(intent.playerId) || intent.playerId < 0) {
    return refuse(state, "invalid");
  }
  return {
    result: { ok: true },
    state: {
      ...state,
      demonis: {
        ...state.demonis,
        league: {
          ...state.demonis.league,
          profileRequest: intent.playerId,
        },
      },
    },
    effects: [{ type: "send", line: out.league.profile(intent.playerId) }],
  };
}
