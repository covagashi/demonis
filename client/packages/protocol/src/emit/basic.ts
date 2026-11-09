/**
 * Emisores básicos del game. Fuentes relativas a `02-game/src/`.
 * Tabla exacta: sprints/sprint-02-protocolo-base.md, T5.
 */
export interface BasicOut {
  /** `ping` (`game/GameClient.java:178-181`). */
  ping(): string;
  /** `qping` (`game/GameClient.java:182-185`). */
  qping(): string;
  /** `rpong<payload>` (`game/GameClient.java:186-188`). */
  rpong(payload: string): string;
  /** `BA<cmd>`, sin validar el comando (`game/GameClient.java:2193-2194,2224-2237`). */
  adminCommand(cmd: string): string;
  /** `BD`: pide la fecha; el servidor contesta `BD...` y `BT...` (`game/GameClient.java:2255-2261`). */
  date(): string;
  /** `eU<id>`: gesto (sentarse es el 1); el servidor lo difunde con `eUK` (`game/GameClient.java:6106-6130`). */
  emote(id: number): string;
  /** `HS`: pide cambiar de personaje; el game contesta `HS<ticket>` y cierra (`game/GameClient.java:312-318`). */
  switchCharacter(): string;
  /** `dV`: cierra un documento; el servidor contesta `dV` (`game/GameClient.java:3212-3218`). */
  closeDocument(): string;
}

// game/GameClient.java:178-181
function ping(): string {
  return "ping";
}

// game/GameClient.java:182-185
function qping(): string {
  return "qping";
}

// game/GameClient.java:186-188
function rpong(payload: string): string {
  return `rpong${payload}`;
}

// game/GameClient.java:2193-2194,2224-2237
function adminCommand(cmd: string): string {
  return `BA${cmd}`;
}

// game/GameClient.java:2255-2261
function date(): string {
  return "BD";
}

// game/GameClient.java:6081-6130
function emote(id: number): string {
  if (!Number.isSafeInteger(id)) throw new RangeError(`emote: ${id}`);
  return `eU${String(id)}`;
}

// game/GameClient.java:312-318
function switchCharacter(): string {
  return "HS";
}

// game/GameClient.java:3212-3218
function closeDocument(): string {
  return "dV";
}

export const basic: BasicOut = Object.freeze({
  ping,
  qping,
  rpong,
  adminCommand,
  date,
  emote,
  switchCharacter,
  closeDocument,
});
