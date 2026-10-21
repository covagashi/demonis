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
import { partyInviteIntent } from "./party";
import {
  moveItemShortcutIntent,
  moveSpellShortcutIntent,
  removeItemShortcutIntent,
  removeSpellShortcutIntent,
  setItemShortcutIntent,
} from "./shortcuts";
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
  MoveItemShortcutIntent,
  MoveSpellShortcutIntent,
  MoveToIntent,
  PartyInviteIntent,
  RemoveItemShortcutIntent,
  RemoveSpellShortcutIntent,
  RequestMapIntent,
  RequestRandomNameIntent,
  SayIntent,
  SelectCharacterIntent,
  SelectServerIntent,
  SetChannelIntent,
  SetItemShortcutIntent,
  ShowTriggersIntent,
  SubmitNicknameIntent,
  UseObjectIntent,
} from "./types";

/**
 * Registro de intenciones: una clave por cada `type` de `Intent` (el compilador exige que estén
 * todas). `AVAILABLE_INTENTS` es lo que usa `buildActorMenu` para saber qué entradas pueden
 * llevar una intención y cuáles quedan deshabilitadas hasta que otro sprint la añada.
 */
const INTENT_REGISTRY: Record<Intent["type"], true> = {
  login: true,
  submitNickname: true,
  selectServer: true,
  selectCharacter: true,
  createCharacter: true,
  deleteCharacter: true,
  requestRandomName: true,
  adminCommand: true,
  requestMap: true,
  disconnect: true,
  moveTo: true,
  useObject: true,
  attackGroup: true,
  showTriggers: true,
  moveSpellShortcut: true,
  removeSpellShortcut: true,
  setItemShortcut: true,
  moveItemShortcut: true,
  removeItemShortcut: true,
  partyInvite: true,
  say: true,
  setChannel: true,
};

export const AVAILABLE_INTENTS: ReadonlySet<string> = new Set(
  Object.keys(INTENT_REGISTRY),
);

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
    case "moveSpellShortcut":
      return moveSpellShortcutIntent(state, intent, now);
    case "removeSpellShortcut":
      return removeSpellShortcutIntent(state, intent, now);
    case "setItemShortcut":
      return setItemShortcutIntent(state, intent, now);
    case "moveItemShortcut":
      return moveItemShortcutIntent(state, intent, now);
    case "removeItemShortcut":
      return removeItemShortcutIntent(state, intent, now);
    case "partyInvite":
      return partyInviteIntent(state, intent, now);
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
