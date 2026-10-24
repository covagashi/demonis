import type { BestiaryFilter, BestiaryIndexEntry } from "./types";

/** Sin tildes y en minúsculas, igual que el `fold` del índice del pipeline. */
export function foldBestiaryText(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Filtra el índice del bestiario (sprint 27, T5) y lo ordena por nombre plegado (desempate por id).
 * - `text`: subcadena del nombre plegado.
 * - `place`: subcadena de familia, áreas y zonas plegadas.
 * - `min` / `max`: un monstruo pasa si su rango `[min, max]` corta `[filtroMin, filtroMax]`, es
 *   decir `entry.max >= filtroMin` y `entry.min <= filtroMax` (los extremos compartidos cuentan).
 *   Una cota ausente o `null` no limita.
 * - `type`: `all` (o ausente) no filtra.
 */
export function filterBestiary(
  index: readonly BestiaryIndexEntry[],
  filter: BestiaryFilter,
): BestiaryIndexEntry[] {
  const text = foldBestiaryText((filter.text ?? "").trim());
  const place = foldBestiaryText((filter.place ?? "").trim());
  const lo = filter.min ?? Number.NEGATIVE_INFINITY;
  const hi = filter.max ?? Number.POSITIVE_INFINITY;
  const type = filter.type ?? "all";
  const keyed: { e: BestiaryIndexEntry; name: string }[] = [];
  for (const e of index) {
    if (type !== "all" && e.type !== type) continue;
    if (e.max < lo || e.min > hi) continue;
    const name = foldBestiaryText(e.name);
    if (text !== "" && !name.includes(text)) continue;
    if (
      place !== "" &&
      !foldBestiaryText(`${e.family} ${e.areas} ${e.zones}`).includes(place)
    ) {
      continue;
    }
    keyed.push({ e, name });
  }
  keyed.sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : a.e.id - b.e.id,
  );
  return keyed.map((k) => k.e);
}

/** Página `page` (desde 0) de `perPage` elementos (9 por defecto); fuera de rango da `[]`. */
export function paginate<T>(
  list: readonly T[],
  page: number,
  perPage = 9,
): T[] {
  if (page < 0 || perPage <= 0) return [];
  return list.slice(page * perPage, (page + 1) * perPage);
}
