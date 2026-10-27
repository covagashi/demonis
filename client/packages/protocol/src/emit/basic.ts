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
  /** `BA<cmd>`, sin validar el comando (`game/GameClient.java:2180-2181,2210-2223`). */
  adminCommand(cmd: string): string;
  /** `BD`: pide la fecha; el servidor contesta `BD...` y `BT...` (`game/GameClient.java:2241-2247`). */
  date(): string;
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

// game/GameClient.java:2180-2181,2210-2223
function adminCommand(cmd: string): string {
  return `BA${cmd}`;
}

// game/GameClient.java:2241-2247
function date(): string {
  return "BD";
}

export const basic: BasicOut = Object.freeze({
  ping,
  qping,
  rpong,
  adminCommand,
  date,
});
