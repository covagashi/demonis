/**
 * Libro de artesanos (sprint 48, H39; AS2 `CrafterList.as`, `CrafterCard.as`, `datacenter/Crafter.as`):
 * el desplegable de oficios con su nombre y las filas con la zona y las coordenadas del mapa del
 * artesano. Mapa 0 o desconocido: sin zona ni coordenadas («No es posible en un taller» y sin
 * «Localizar» en la ficha, como el Flash).
 */

import type { LangData } from "../lang/types";
import type { CrafterEntry } from "../state/crafters";
import type { SessionState } from "../state/types";
import { mapInfoOf, mapZoneTitle } from "./hud";

export interface CrafterRow extends CrafterEntry {
  jobName: string;
  /** «Área (Subárea)» del mapa (`Crafter.subarea`); `null` sin mapa conocido. */
  zone: string | null;
  coords: { x: number; y: number } | null;
}

export interface CrafterBookView {
  jobs: readonly { id: number; name: string }[];
  jobId: number | null;
  rows: readonly CrafterRow[];
}

type Rec = Readonly<Record<string, unknown>>;
const rec = (v: unknown): Rec | null =>
  typeof v === "object" && v !== null ? (v as Rec) : null;

/** Nombre del oficio (`lang.jobs.J[id].n`), o `Oficio <id>`. */
export function jobNameOf(lang: LangData, jobId: number): string {
  const n = rec(rec(rec(lang.jobs)?.J)?.[String(jobId)])?.n;
  return typeof n === "string" && n !== "" ? n : `Oficio ${jobId}`;
}

export function selectCrafterBook(
  state: SessionState,
  lang: LangData,
): CrafterBookView | null {
  const book = state.world.crafterBook;
  if (book === null) return null;
  return {
    jobs: book.jobs.map((id) => ({ id, name: jobNameOf(lang, id) })),
    jobId: book.jobId,
    rows: book.crafters.map((c) => {
      const info = c.mapId === 0 ? null : mapInfoOf(lang, c.mapId);
      return {
        ...c,
        jobName: jobNameOf(lang, c.jobId),
        zone: info === null ? null : mapZoneTitle(info),
        coords: info === null ? null : { x: info.x, y: info.y },
      };
    }),
  };
}
