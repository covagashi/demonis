/**
 * Intenciones de login (sprint 04, tabla «Intenciones»): `login`, `submitNickname`,
 * `selectServer` y `disconnect`. Cada una es una función pura
 * `(state, intent, now) => { result, state, effects }`. Si la validación local falla no se
 * envía nada y el estado no cambia.
 */

import { out } from "@dc/protocol";

import { createAccountState, createInitialState } from "../state/initial";
import type { Language, SessionState } from "../state/types";
import type {
  DisconnectIntent,
  IntentFailure,
  IntentOutcome,
  LoginIntent,
  SelectServerIntent,
  SubmitNicknameIntent,
} from "./types";

/** Resultado de rechazo: nada cambia y nada se envía. */
export function refuse(
  state: SessionState,
  reason: IntentFailure,
): IntentOutcome {
  return { result: { ok: false, reason }, state, effects: [] };
}

// 01-login/src/org/starloco/locos/login/packet/PacketHandler.java:50-63,123-126
const ACCOUNT_RE = /^[a-zA-Z0-9_@.-]{3,40}$/;
const LANGUAGES: readonly Language[] = ["es", "fr", "en"];
const NICKNAME_FORBIDDEN = ["|", "\n", "\r", "\0"] as const;

const isPositiveInt = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n > 0;

/** De 3 a 32 caracteres, todos con código menor que 1024 (docs/research/01-protocolo.md §2.2). */
function isValidPassword(password: unknown): password is string {
  if (typeof password !== "string") return false;
  if (password.length < 3 || password.length > 32) return false;
  for (let i = 0; i < password.length; i++) {
    if (password.charCodeAt(i) >= 1024) return false;
  }
  return true;
}

export function loginIntent(
  state: SessionState,
  intent: LoginIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "idle" && state.phase !== "closed") {
    return refuse(state, "phase");
  }
  const language = intent.language ?? "es";
  if (
    typeof intent.account !== "string" ||
    !ACCOUNT_RE.test(intent.account) ||
    !isValidPassword(intent.password) ||
    (intent.serverId !== undefined && !isPositiveInt(intent.serverId)) ||
    (intent.characterId !== undefined && !isPositiveInt(intent.characterId)) ||
    !LANGUAGES.includes(language)
  ) {
    return refuse(state, "invalid");
  }
  const fresh = createInitialState(state.sessionId);
  return {
    result: { ok: true },
    state: {
      ...fresh,
      phase: "login",
      account: createAccountState(intent.account, language, {
        serverId: intent.serverId ?? null,
        characterId: intent.characterId ?? null,
      }),
      link: { role: "login", status: "connecting", detail: null },
    },
    // La contraseña no sale de aquí: el runtime la guarda aparte (nunca entra en el estado).
    effects: [{ type: "openLogin" }],
  };
}

export function submitNicknameIntent(
  state: SessionState,
  intent: SubmitNicknameIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "login" || !state.account?.needsNickname) {
    return refuse(state, "phase");
  }
  const { nickname } = intent;
  if (
    typeof nickname !== "string" ||
    nickname.length < 3 ||
    nickname.length > 40 ||
    NICKNAME_FORBIDDEN.some((c) => nickname.includes(c))
  ) {
    return refuse(state, "invalid");
  }
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line: out.login.nickname(nickname) }],
  };
}

export function selectServerIntent(
  state: SessionState,
  intent: SelectServerIntent,
  _now: number,
): IntentOutcome {
  if (state.phase !== "serverPick" || state.account === null) {
    return refuse(state, "phase");
  }
  // H35: un segundo clic mientras se espera la respuesta del primero no manda otro `AX`.
  if (
    state.account.selectedServerId !== null &&
    state.account.serverError === null &&
    state.account.gameEndpoint === null &&
    state.account.serverCharacters.length > 0
  ) {
    return refuse(state, "busy");
  }
  const server = state.account.servers.find((s) => s.id === intent.serverId);
  if (server === undefined) return refuse(state, "notFound");
  if (server.state !== 1) return refuse(state, "unavailable");
  return {
    result: { ok: true },
    state: {
      ...state,
      account: {
        ...state.account,
        selectedServerId: server.id,
        serverError: null,
      },
    },
    effects: [{ type: "send", line: out.login.selectServer(server.id) }],
  };
}

export function disconnectIntent(
  state: SessionState,
  _intent: DisconnectIntent,
  _now: number,
): IntentOutcome {
  if (state.phase === "idle" || state.phase === "closed") {
    return refuse(state, "phase");
  }
  return {
    result: { ok: true },
    state: {
      ...state,
      phase: "closed",
      link: { role: state.link.role, status: "closed", detail: "local" },
    },
    effects: [{ type: "closeLink" }],
  };
}
