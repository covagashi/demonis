import { wireInt } from "./numbers";

/** Emisores de oficios (sprint 21 T5) y de artesanía (sprint 24 T3). Fuentes relativas a `02-game/src/`. */
export interface JobOut {
  /**
   * `JO<indiceCliente>|<bits>|<casillasPublicas>` (`game/GameClient.java:8462-8476`);
   * bits 1 barato, 2 gratis si falla, 4 sin recursos.
   */
  options(clientIndex: number, bits: number, publicSlots: number): string;
  /** `EMR<n>`: repetir la fabricación `n` veces (`game/GameClient.java:4870-4876`). */
  craftRepeat(times: number): string;
  /** `EMr`: interrumpir la serie (`game/GameClient.java:4877-4882`). */
  stopRepeat(): string;
  /** `EL`: volver a poner los ingredientes de la última receta (`game/GameClient.java:4006-4010`). */
  replay(): string;
}

export const job: JobOut = Object.freeze({
  options: (clientIndex: number, bits: number, publicSlots: number) =>
    `JO${wireInt(clientIndex, "JO.index")}|${wireInt(bits, "JO.bits")}|${wireInt(publicSlots, "JO.slots")}`,
  craftRepeat: (times: number) => `EMR${wireInt(times, "EMR.times")}`,
  stopRepeat: () => "EMr",
  replay: () => "EL",
});
