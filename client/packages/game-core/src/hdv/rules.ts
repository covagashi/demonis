import type { HdvLot } from "@dc/protocol";

/**
 * Reglas aritméticas del mercadillo (sprint 25 T5; las usa T7 para la vista previa de la tasa).
 */

/**
 * Tasa que cobra el HDV al poner a la venta un lote: `(int)(precioDelLote * (tasa / 100))` con
 * `tasa` un `float` de Java y truncada hacia cero (`GameClient.java:4774`, `Hdv.java:29`). La
 * cuenta se hace en `float` (`Math.fround` en cada paso: el precio entero se convierte a `float`,
 * `tasa / 100` se redondea a `float` y el producto también), no en `double`: para precios por
 * encima de 16 millones difiere en 1 de la división exacta. `tax` es el porcentaje que llega en
 * `ECK10` (`1.0` = 1 %). Se cobra aunque el lote no se pueda poner a la venta
 * (`GameClient.java:4793,4798`).
 */
export function hdvTax(price: number, tax: number): number {
  if (!Number.isFinite(price) || !Number.isFinite(tax) || price <= 0) return 0;
  const rate = Math.fround(Math.fround(tax) / 100);
  return Math.trunc(Math.fround(Math.fround(price) * rate));
}

/** Posición de un lote en `HdvLine.prices` (x1, x10, x100). */
export function hdvLotIndex(lot: HdvLot): 0 | 1 | 2 {
  return lot === 1 ? 0 : lot === 10 ? 1 : 2;
}

export function isHdvLot(value: unknown): value is HdvLot {
  return value === 1 || value === 10 || value === 100;
}
