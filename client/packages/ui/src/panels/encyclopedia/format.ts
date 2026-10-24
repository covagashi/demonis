import { formatNumber } from "../../format";

/** Entero con espacio fino de miles; `null` (vacío del XML) se muestra «?», nunca 0. */
export function fmtValue(value: number | null | undefined): string {
  return value === null || value === undefined ? "?" : formatNumber(value);
}

/** Tasa de drop en %: hasta 4 decimales, coma decimal; `null` se muestra «-». */
export function fmtRate(rate: number | null | undefined): string {
  if (rate === null || rate === undefined) return "-";
  return `${String(Number(rate.toFixed(4))).replace(".", ",")} %`;
}
