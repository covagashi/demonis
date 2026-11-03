import { wireInt } from "./numbers";

/**
 * Emisores de movimiento e interacción con el mapa. Fuentes relativas a `02-game/src/`.
 * Tabla exacta: sprints/sprint-14-movimiento-interaccion.md, "Paquetes" y T1.
 */
export interface MoveOut {
  /**
   * `GA001<bloques>`: camino del sprint 11 sin celda de origen
   * (`game/GameClient.java:6503-6507,6530,6959-6962`; el servidor lee el camino con
   * `substring(5)`).
   */
  request(path: string): string;
  /** `GKK<gaId>` (`game/GameClient.java:6452-6454,7388-7413`). */
  ack(gaId: number): string;
  /**
   * `GKE<gaId>|<celda>`; `celda` entero >= 0, si no `RangeError`
   * (`game/GameClient.java:6452-6454,7388-7413`).
   */
  cancel(gaId: number, cell: number): string;
  /** `GA500<celda>;<habilidad>` (`game/GameClient.java:6559-6561,6959-6967`). */
  useObject(cell: number, skill: number): string;
}

// game/GameClient.java:6503-6507,6530,6959-6962
function request(path: string): string {
  return `GA001${path}`;
}

// game/GameClient.java:6452-6454,7388-7413 (`isOk = packet.charAt(2) == 'K'`)
function ack(gaId: number): string {
  return `GKK${wireInt(gaId, "GKK.gaId")}`;
}

// game/GameClient.java:6452-6454,7388-7413 (el id va antes del primer `|`)
function cancel(gaId: number, cell: number): string {
  if (!Number.isSafeInteger(cell) || cell < 0) {
    throw new RangeError(`GKE.cell: se esperaba un entero >= 0, llego ${cell}`);
  }
  return `GKE${wireInt(gaId, "GKE.gaId")}|${cell}`;
}

// game/GameClient.java:6559-6561,6959-6967 (celda;habilidad tras `GA500`)
function useObject(cell: number, skill: number): string {
  return `GA500${wireInt(cell, "GA500.cell")};${wireInt(skill, "GA500.skill")}`;
}

export const move: MoveOut = Object.freeze({
  request,
  ack,
  cancel,
  useObject,
});
