/**
 * Tipos del bestiario de Demonis (sprint 27, T5). Reflejan el JSON que escribe la etapa
 * `demonis-bestiary` del pipeline (`assets-out/demonis/bestiary/`); un test del pipeline
 * (`demonis-bestiary: game-core types match pipeline types`) comprueba que coinciden.
 * Los valores vacíos del XML llegan como `null` (62 niveles, 524 estadísticas, 619 tasas).
 */

export type BestiaryType = "boss" | "archi" | "other";

export type BestiaryIndexEntry = {
  id: number;
  name: string;
  min: number;
  max: number;
  type: BestiaryType;
  family: string;
  areas: string;
  zones: string;
  /** nombre+familia+áreas+zonas sin tildes y en minúsculas */
  fold: string;
};

export type BestiaryMonster = {
  id: number;
  name: string;
  gfx: number;
  type: BestiaryType;
  family: string;
  /** "portraits/2630.webp" o null si el monstruo no tiene retrato */
  portrait: string | null;
  locations: { kind: "region" | "zone"; name: string }[];
  context: {
    enabled: boolean;
    multiplier: number;
    prospecting: boolean;
    pity: number;
  } | null;
  grades: {
    index: number;
    level: number | null;
    stats: { icon: string; value: number | null }[];
    resistances: { icon: string; value: number }[];
    drops: {
      id: number;
      name: string;
      source: "classic" | "smartloot";
      rate: number | null;
      pp: number;
      quantity: string;
    }[];
  }[];
};

export type BestiaryIndexFile = {
  schema: 1;
  generated: string;
  count: number;
  monsters: BestiaryIndexEntry[];
};

export type BestiaryFilter = {
  /** texto contra el nombre (plegado) */
  text?: string;
  /** texto contra familia, áreas y zonas (plegado) */
  place?: string;
  /** nivel mínimo del filtro; ausente = sin cota */
  min?: number | null;
  /** nivel máximo del filtro; ausente = sin cota */
  max?: number | null;
  type?: "all" | BestiaryType;
};
