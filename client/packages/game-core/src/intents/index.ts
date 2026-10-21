/**
 * Intenciones del núcleo de sesión: la única puerta de salida de paquetes (C4). Este sprint
 * cubre login, personaje y comandos admin; cada sprint posterior añade su familia aquí.
 */

import type { SessionState } from "../state/types";
import {
  createCharacterIntent,
  deleteCharacterIntent,
  requestRandomNameIntent,
  selectCharacterIntent,
} from "./account";
import { adminCommandIntent, requestMapIntent } from "./basic";
import { sayIntent, setChannelIntent } from "./chat";
import {
  disconnectIntent,
  loginIntent,
  selectServerIntent,
  submitNicknameIntent,
} from "./login";
import {
  attackGroupIntent,
  moveToIntent,
  showTriggersIntent,
  useObjectIntent,
} from "./move";
import type { Intent, IntentOutcome } from "./types";

export type {
  AdminCommandIntent,
  AttackGroupIntent,
  CreateCharacterIntent,
  DeleteCharacterIntent,
  DisconnectIntent,
  Intent,
  IntentFailure,
  IntentOutcome,
  IntentResult,
  LoginIntent,
  MoveToIntent,
  RequestMapIntent,
  RequestRandomNameIntent,
  SayIntent,
  SelectCharacterIntent,
  SelectServerIntent,
  SetChannelIntent,
  ShowTriggersIntent,
  SubmitNicknameIntent,
  UseObjectIntent,
} from "./types";

export function handleIntent(
  state: SessionState,
  intent: Intent,
  now: number,
): IntentOutcome {
  switch (intent.type) {
    case "login":
      return loginIntent(state, intent, now);
    case "submitNickname":
      return submitNicknameIntent(state, intent, now);
    case "selectServer":
      return selectServerIntent(state, intent, now);
    case "selectCharacter":
      return selectCharacterIntent(state, intent, now);
    case "createCharacter":
      return createCharacterIntent(state, intent, now);
    case "deleteCharacter":
      return deleteCharacterIntent(state, intent, now);
    case "requestRandomName":
      return requestRandomNameIntent(state, intent, now);
    case "adminCommand":
      return adminCommandIntent(state, intent, now);
    case "requestMap":
      return requestMapIntent(state, intent, now);
    case "disconnect":
      return disconnectIntent(state, intent, now);
    case "moveTo":
      return moveToIntent(state, intent, now);
    case "useObject":
      return useObjectIntent(state, intent, now);
    case "attackGroup":
      return attackGroupIntent(state, intent, now);
    case "showTriggers":
      return showTriggersIntent(state, intent, now);
    case "say":
      return sayIntent(state, intent, now);
    case "setChannel":
      return setChannelIntent(state, intent, now);
    default:
      // Intención desconocida (un llamador sin tipos): nada que hacer.
      return {
        result: { ok: false, reason: "invalid" },
        state,
        effects: [],
      };
  }
}
