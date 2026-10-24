/**
 * Fechas y porcentajes del mercadillo (sprint 25, T7). Las horas de Demonis llegan en ms desde
 * 1970 (UTC) y se muestran en la hora local del jugador (salvo las cubetas diarias, en UTC).
 */

const two = (n: number): string => String(n).padStart(2, "0");

/** `dd/mm/aaaa hh:mm` en hora local («Mis ventas»). */
export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** `dd/mm/aaaa` en hora local. */
export function formatDate(ms: number): string {
  const d = new Date(ms);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** `dd/mm` en UTC: las cubetas diarias de «Estadísticas» empiezan a medianoche UTC. */
export function formatDayMonth(ms: number): string {
  const d = new Date(ms);
  return `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}`;
}

/** Hora local en punto (eje de horas de «Estadísticas»). */
export function formatHour(ms: number): number {
  return new Date(ms).getHours();
}

/** Tasa del `ECK10` con coma decimal: `1` → «1», `2.5` → «2,5». */
export function formatTax(tax: number): string {
  return String(Math.round(tax * 100) / 100).replace(".", ",");
}
