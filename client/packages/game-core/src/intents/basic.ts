/**
 * Intención `adminCommand` (sprint 04): comandos `BA<comando>` de una cuenta MJ en el mundo
 * (02-game/src/game/GameClient.java:2193-2194,2224-2237).
 */

import { out } from "@dc/protocol";

import { serverTimeRequestDue, withServerTime } from "../state/serverTime";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  AcceptDocumentQuestIntent,
  AdminCommandIntent,
  CloseDocumentIntent,
  IgnorePlayerIntent,
  IntentOutcome,
  RequestMapIntent,
  RequestServerTimeIntent,
  SpouseIntent,
  SwitchCharacterIntent,
  UseEmoteIntent,
  UseSmileyIntent,
} from "./types";

export function adminCommandIntent(
  state: SessionState,
  intent: AdminCommandIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "world" || state.account === null) {
    return refuse(state, "phase");
  }
  if (!state.account.isGm) return refuse(state, "notGm");
  const { command } = intent;
  if (
    typeof command !== "string" ||
    command.length < 1 ||
    command.length > 200 ||
    /[\n\r\0]/.test(command)
  ) {
    return refuse(state, "invalid");
  }
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line: out.basic.adminCommand(command) }],
  };
}

/**
 * Intención `requestMap` (sprint 12, T7): reenvía `GD` (`02-game/src/game/GameClient.java:6343-6345`)
 * cuando el `GDM` completo no se pudo decodificar. Quita el `error` de la cabecera para que la
 * pantalla vuelva a "cargando" hasta que llegue la respuesta.
 */
export function requestMapIntent(
  state: SessionState,
  _intent: RequestMapIntent,
  _now: number,
): IntentOutcome {
  const map = state.map;
  if ((state.phase !== "entering" && state.phase !== "world") || map === null) {
    return refuse(state, "phase");
  }
  const effects = [{ type: "send" as const, line: out.game.mapFull() }];
  if (!("error" in map) || map.error === undefined) {
    return { result: { ok: true }, state, effects };
  }
  const { error: _error, ...header } = map;
  return {
    result: { ok: true },
    state: { ...state, map: header },
    effects,
  };
}

/**
 * Intención `requestServerTime` (sprint 30, T8): manda `BD` (`02-game/src/game/GameClient.java:2255-2261`,
 * contesta `BD` y `BT`) si todavía no hay `BT` y no hay otra petición de menos de 60 s
 * (`state/serverTime.ts`).
 */
export function requestServerTimeIntent(
  state: SessionState,
  _intent: RequestServerTimeIntent,
  now: number,
): IntentOutcome {
  if (state.phase !== "world") return refuse(state, "phase");
  if (!serverTimeRequestDue(state, now)) return refuse(state, "busy");
  return {
    result: { ok: true },
    state: withServerTime(state, {
      ...state.world.serverTime,
      requestedAt: now,
    }),
    effects: [{ type: "send", line: out.basic.date() }],
  };
}

/** Intención `useEmote`: manda `eU<id>` si el gesto está en `eL` y no hay pelea. */
export function useEmoteIntent(
  state: SessionState,
  intent: UseEmoteIntent,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  if (!state.worldEntry.emotes.includes(intent.emote)) {
    return refuse(state, "invalid");
  }
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line: out.basic.emote(intent.emote) }],
  };
}

/** Caritas del selector del chat (`Smileys.as:45-56`: de la 1 a la 15). */
export const SMILEY_COUNT = 15;

/** Intención `useSmiley`: manda `BS<id>` en el mundo, también en pelea (`Chat.as:133-141`). */
export function useSmileyIntent(
  state: SessionState,
  intent: UseSmileyIntent,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (
    !Number.isInteger(intent.smiley) ||
    intent.smiley < 1 ||
    intent.smiley > SMILEY_COUNT
  ) {
    return refuse(state, "invalid");
  }
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line: out.chat.smiley(intent.smiley) }],
  };
}

/** Intención `switchCharacter`: manda `HS` en el mundo y fuera de pelea (`GameClient.java:312-318`). */
export function switchCharacterIntent(
  state: SessionState,
  _intent: SwitchCharacterIntent,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line: out.basic.switchCharacter() }],
  };
}

/** Intención `closeDocument`: manda `dV` y cierra ya el documento (el eco `dV` no cambia nada). */
export function closeDocumentIntent(
  state: SessionState,
  _intent: CloseDocumentIntent,
): IntentOutcome {
  if (state.world.document === null) return refuse(state, "phase");
  return {
    result: { ok: true },
    state: { ...state, world: { ...state.world, document: null } },
    effects: [{ type: "send", line: out.basic.closeDocument() }],
  };
}

/** Intención `acceptDocumentQuest` (sprint 53, H73): `GA034<misión>` y `dV`, como `DocumentParchment.onHref`. */
export function acceptDocumentQuestIntent(
  state: SessionState,
  intent: AcceptDocumentQuestIntent,
): IntentOutcome {
  if (state.world.document === null) return refuse(state, "phase");
  if (!Number.isSafeInteger(intent.questId) || intent.questId <= 0) {
    return refuse(state, "invalid");
  }
  return {
    result: { ok: true },
    state: { ...state, world: { ...state.world, document: null } },
    effects: [
      { type: "send", line: out.basic.signQuest(intent.questId) },
      { type: "send", line: out.basic.closeDocument() },
    ],
  };
}

/** Intención `ignorePlayer` (sprint 47, H36): solo estado local, como la lista negra del Flash. */
export function ignorePlayerIntent(
  state: SessionState,
  intent: IgnorePlayerIntent,
): IntentOutcome {
  const name = intent.name.trim().toLowerCase();
  if (name === "") return refuse(state, "invalid");
  if (state.social.ignored.includes(name)) {
    return { result: { ok: true }, state, effects: [] };
  }
  return {
    result: { ok: true },
    state: {
      ...state,
      social: { ...state.social, ignored: [...state.social.ignored, name] },
    },
    effects: [],
  };
}

/** Intención `spouse` (sprint 47, H50): con pareja conectada y fuera de pelea. */
export function spouseIntent(
  state: SessionState,
  intent: SpouseIntent,
): IntentOutcome {
  if (state.phase !== "world" || state.character === null) {
    return refuse(state, "phase");
  }
  if (state.fight !== null) return refuse(state, "fight");
  if (state.social.spouse?.location == null) return refuse(state, "notFound");
  const line =
    intent.action === "join"
      ? out.friends.joinSpouse()
      : out.friends.followSpouse(intent.action === "follow");
  return { result: { ok: true }, state, effects: [{ type: "send", line }] };
}
