import { wireInt } from "./numbers";

/** Emisores de oficios (sprint 21 T5). Fuentes relativas a `02-game/src/`. */
export interface JobOut {
  /**
   * `JO<indiceCliente>|<bits>|<casillasPublicas>` (`game/GameClient.java:8462-8476`);
   * bits 1 barato, 2 gratis si falla, 4 sin recursos.
   */
  options(clientIndex: number, bits: number, publicSlots: number): string;
}

export const job: JobOut = Object.freeze({
  options: (clientIndex: number, bits: number, publicSlots: number) =>
    `JO${wireInt(clientIndex, "JO.index")}|${wireInt(bits, "JO.bits")}|${wireInt(publicSlots, "JO.slots")}`,
});
