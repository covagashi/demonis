import { wireInt } from "./numbers";

/** Emisores de oficios (sprint 21 T5) y de artesanía (sprint 24 T3). Fuentes relativas a `02-game/src/`. */
export interface JobOut {
  /**
   * `JO<indiceCliente>|<bits>|<casillasPublicas>` (`game/GameClient.java:8482-8496`);
   * bits 1 barato, 2 gratis si falla, 4 sin recursos.
   */
  options(clientIndex: number, bits: number, publicSlots: number): string;
  /** `EMR<n>`: repetir la fabricación `n` veces (`game/GameClient.java:4887-4893`). */
  craftRepeat(times: number): string;
  /** `EMr`: interrumpir la serie (`game/GameClient.java:4894-4899`). */
  stopRepeat(): string;
  /** `EJF<oficio>`: artesanos conectados de ese oficio (sprint 48, H39; `game/GameClient.java:5887-5923`). */
  findCrafters(jobId: number): string;
  /** `EW+`/`EW-`: activa o desactiva el modo público (`game/GameClient.java:5925-5957`). */
  publicMode(enabled: boolean): string;
  /** `EL`: volver a poner los ingredientes de la última receta (`game/GameClient.java:4023-4027`). */
  replay(): string;
}

export const job: JobOut = Object.freeze({
  options: (clientIndex: number, bits: number, publicSlots: number) =>
    `JO${wireInt(clientIndex, "JO.index")}|${wireInt(bits, "JO.bits")}|${wireInt(publicSlots, "JO.slots")}`,
  craftRepeat: (times: number) => `EMR${wireInt(times, "EMR.times")}`,
  stopRepeat: () => "EMr",
  replay: () => "EL",
  findCrafters: (jobId: number) => `EJF${wireInt(jobId, "EJF.jobId")}`,
  publicMode: (enabled: boolean) => (enabled ? "EW+" : "EW-"),
});
