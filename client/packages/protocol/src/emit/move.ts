import { wireInt } from "./numbers";

/**
 * Emisores de movimiento e interacción con el mapa. Fuentes relativas a `02-game/src/`.
 * Tabla exacta: sprints/sprint-14-movimiento-interaccion.md, "Paquetes" y T1.
 */
export interface MoveOut {
  /**
   * `GA001<bloques>`: camino del sprint 11 sin celda de origen
   * (`game/GameClient.java:6486-6490,6513,6942-6945`; el servidor lee el camino con
   * `substring(5)`).
   */
  request(path: string): string;
  /** `GKK<gaId>` (`game/GameClient.java:6435-6437,7368-7393`). */
  ack(gaId: number): string;
  /**
   * `GKE<gaId>|<celda>`; `celda` entero >= 0, si no `RangeError`
   * (`game/GameClient.java:6435-6437,7368-7393`).
   */
  cancel(gaId: number, cell: number): string;
  /** `GA500<celda>;<habilidad>` (`game/GameClient.java:6542-6544,6942-6950`). */
  useObject(cell: number, skill: number): string;
}

// game/GameClient.java:6486-6490,6513,6942-6945
function request(path: string): string {
  return `GA001${path}`;
}

// game/GameClient.java:6435-6437,7368-7393 (`isOk = packet.charAt(2) == 'K'`)
function ack(gaId: number): string {
  return `GKK${wireInt(gaId, "GKK.gaId")}`;
}

// game/GameClient.java:6435-6437,7368-7393 (el id va antes del primer `|`)
function cancel(gaId: number, cell: number): string {
  if (!Number.isSafeInteger(cell) || cell < 0) {
    throw new RangeError(`GKE.cell: se esperaba un entero >= 0, llego ${cell}`);
  }
  return `GKE${wireInt(gaId, "GKE.gaId")}|${cell}`;
}

// game/GameClient.java:6542-6544,6942-6950 (celda;habilidad tras `GA500`)
function useObject(cell: number, skill: number): string {
  return `GA500${wireInt(cell, "GA500.cell")};${wireInt(skill, "GA500.skill")}`;
}

export const move: MoveOut = Object.freeze({
  request,
  ack,
  cancel,
  useObject,
});
