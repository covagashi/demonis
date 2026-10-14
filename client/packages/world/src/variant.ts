/**
 * Variante determinista de los símbolos `random_variant` y `random_child` (sprint 12). Firma
 * congelada por T1; el cuerpo lo implementa T3 con test primero
 * (`sprints/sprint-12-renderer-mundo.md`, T3, y `packages/world/README.md`, «Variantes»).
 */

/** Capa de la pieza dentro de la cadena que se resume. */
export type VariantLayer = "ground" | "object1" | "object2";

/**
 * `(fnv1a32(utf8("<mapId>:<cellId>:<layer>")) >>> 0) % n + 1`: valor en `1..n`. FNV-1a de 32
 * bits: base `0x811c9dc5`, primo `0x01000193`, `Math.imul`. Prohibido `Math.random`. Lanza
 * `RangeError` si `n` no es un entero >= 1.
 */
export function variantIndex(
  mapId: number,
  cellId: number,
  layer: VariantLayer,
  n: number,
): number {
  if (!Number.isInteger(n) || n < 1) {
    throw new RangeError(
      `variantIndex: n debe ser un entero >= 1 (recibido ${n})`,
    );
  }
  return (fnv1a32(`${mapId}:${cellId}:${layer}`) % n) + 1;
}

/** FNV-1a de 32 bits sobre los bytes UTF-8 (base `0x811c9dc5`, primo `0x01000193`). */
function fnv1a32(text: string): number {
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    h ^= byte;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
