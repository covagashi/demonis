/** Tipos de las intenciones del sprint 04 (C4). */

import type { Effect } from "../session/autoReplies";
import type { Language, SessionState } from "../state/types";

export interface LoginIntent {
  type: "login";
  account: string;
  password: string;
  serverId?: number;
  characterId?: number;
  language?: Language;
}
export interface SubmitNicknameIntent {
  type: "submitNickname";
  nickname: string;
}
export interface SelectServerIntent {
  type: "selectServer";
  serverId: number;
}
export interface SelectCharacterIntent {
  type: "selectCharacter";
  characterId: number;
}
export interface CreateCharacterIntent {
  type: "createCharacter";
  name: string;
  classId: number;
  sex: number;
  colors: readonly [number, number, number];
}
/** `AD<id>|<respuesta>`; la respuesta se limpia al emitir (`GameClient.java:1978-1992`). */
export interface DeleteCharacterIntent {
  type: "deleteCharacter";
  characterId: number;
  secretAnswer: string;
}
/** `AP`: pide un nombre aleatorio; llega `APK<nombre>` y el reducer lo deja en `randomName`. */
export interface RequestRandomNameIntent {
  type: "requestRandomName";
}
export interface AdminCommandIntent {
  type: "adminCommand";
  command: string;
}
export interface DisconnectIntent {
  type: "disconnect";
}
/** Vuelve a pedir el mapa completo (`GD`), p. ej. tras un `GDM` que no se pudo decodificar. */
export interface RequestMapIntent {
  type: "requestMap";
}

/** Clic en una celda fuera de pelea (sprint 14, `intents/move.ts`). */
export interface MoveToIntent {
  type: "moveTo";
  cell: number;
}

export type Intent =
  | LoginIntent
  | SubmitNicknameIntent
  | SelectServerIntent
  | SelectCharacterIntent
  | CreateCharacterIntent
  | DeleteCharacterIntent
  | RequestRandomNameIntent
  | AdminCommandIntent
  | RequestMapIntent
  | DisconnectIntent
  | MoveToIntent;

export type IntentFailure =
  | "phase"
  | "invalid"
  | "notFound"
  | "dead"
  | "limit"
  | "notGm"
  | "unavailable"
  // Sprint 14 (movimiento)
  | "fight"
  | "noMap"
  | "busyMapChange"
  | "busy"
  | "unwalkable"
  | "noPath"
  | "tooFast";
/** `moved: false` = el clic cuenta como hecho pero no hubo nada que mover (camino vacío). */
export type IntentResult =
  | { ok: true; moved?: boolean }
  | { ok: false; reason: IntentFailure };

export interface IntentOutcome {
  result: IntentResult;
  state: SessionState;
  effects: Effect[];
}
