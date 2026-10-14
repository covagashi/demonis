/**
 * Número entero seguro como texto decimal para un emisor (regla 3 de `emit/index.ts`).
 * `RangeError` si no es un entero seguro de JS.
 */
export function wireInt(value: number, what: string): string {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(
      `${what}: se esperaba un entero seguro, llego ${value}`,
    );
  }
  return String(value);
}
