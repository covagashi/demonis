// Separador de miles de espacio fino (U+202F), como «1 176» en la ficha del Flash.
const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Formatea un entero con espacio fino como separador de miles: `1176` → `1 176`. */
export function formatNumber(value: number): string {
  return integer.format(value);
}

/** Opciones de `Intl` que usa `NumberInput` para el mismo formato. */
export const NUMBER_LOCALE = "fr-FR";

const ROMAN: ReadonlyArray<readonly [number, string]> = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

/** Número romano de un entero positivo (rangos de Prestigio); `0` se escribe «0». */
export function toRoman(value: number): string {
  let rest = Math.max(0, Math.trunc(value));
  if (rest === 0) return "0";
  let out = "";
  for (const [n, symbol] of ROMAN) {
    while (rest >= n) {
      out += symbol;
      rest -= n;
    }
  }
  return out;
}
