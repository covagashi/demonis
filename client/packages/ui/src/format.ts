export { formatNumber, NUMBER_LOCALE } from "./i18n/format";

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
