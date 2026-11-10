import { wireInt } from "./numbers";

/**
 * Emisores de monturas, establo y cercado (sprint 24 T4). Fuentes relativas a `02-game/src/`
 * (`game/GameClient.java:9729-9882` para `R*`, `:5179+` para `Er*` y `:5326+` para `Ef*`). La
 * validación de rangos es de las intenciones de game-core.
 */

/**
 * Movimientos del establo (`Er<c><id>`): `fromCertificate` (`C`, guid del certificado -> establo),
 * `toCertificate` (`c`, establo -> certificado), `equip` (`g`, establo -> montura equipada) y
 * `unequip` (`p`, equipada -> establo).
 */
export type StableMoveOp =
  | "fromCertificate"
  | "toCertificate"
  | "equip"
  | "unequip";

export interface MountOut {
  /** `Rr`: montar o desmontar. */
  ride(): string;
  /** `Rx<porcentaje>`: XP donada a la montura. */
  xpShare(percent: number): string;
  /** `Rn<nombre>`. */
  rename(name: string): string;
  /** `Rc`: castrar. */
  castrate(): string;
  /** `Rf`: liberar. */
  free(): string;
  /** `Rd<id sin signo>|<tiempo>`: monturas propias (equipada o en el establo). `id` es el de la montura (negativo). */
  describe(mountId: number, time: number): string;
  /** `Rp<id con signo>`: montura del cercado. */
  describePark(mountId: number): string;
  /** `Er<c><id>`: movimientos del establo. */
  stableMove(op: StableMoveOp, id: number): string;
  /** `Efp<id>` (establo -> cercado) o `Efg<id>` (cercado -> establo). */
  parkMove(op: "toPark" | "toStable", id: number): string;
  /** `Rb`: comprar el cercado. */
  buyPark(): string;
  /** `Rs<precio>`: poner el cercado en venta. */
  sellPark(price: number): string;
  /** `Rv`: cerrar el diálogo de compra o venta. */
  closePark(): string;
  /**
   * `Ro<celda>`: quitar un objeto de crianza del cercado (`game/GameClient.java:9955-9988`, derecho
   * de gremio 8192 `AMENCLOS`; `Mount.as:32-35`).
   */
  removeParkObject(cell: number): string;
}

const STABLE_CODES: Readonly<Record<StableMoveOp, string>> = {
  fromCertificate: "C",
  toCertificate: "c",
  equip: "g",
  unequip: "p",
};

export const mount: MountOut = Object.freeze({
  ride: () => "Rr",
  xpShare: (percent: number) => `Rx${wireInt(percent, "Rx.percent")}`,
  rename: (name: string) => `Rn${name}`,
  castrate: () => "Rc",
  free: () => "Rf",
  describe: (mountId: number, time: number) =>
    `Rd${wireInt(0 - mountId, "Rd.id")}|${wireInt(time, "Rd.time")}`,
  describePark: (mountId: number) => `Rp${wireInt(mountId, "Rp.id")}`,
  stableMove: (op: StableMoveOp, id: number) =>
    `Er${STABLE_CODES[op]}${wireInt(id, "Er.id")}`,
  parkMove: (op: "toPark" | "toStable", id: number) =>
    `Ef${op === "toPark" ? "p" : "g"}${wireInt(id, "Ef.id")}`,
  buyPark: () => "Rb",
  sellPark: (price: number) => `Rs${wireInt(price, "Rs.price")}`,
  closePark: () => "Rv",
  removeParkObject: (cell: number) => `Ro${wireInt(cell, "Ro.cell")}`,
});
