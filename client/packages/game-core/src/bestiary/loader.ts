import type {
  BestiaryIndexEntry,
  BestiaryIndexFile,
  BestiaryMonster,
} from "./types";

/**
 * Carga bajo demanda del bestiario (sprint 27, T5). game-core no importa `@dc/assets-runtime`
 * (capas), así que quien sabe pedir ficheros (el renderer, con `fetch`) inyecta `loadJson`: recibe
 * una ruta relativa a `assets-out/demonis/` (`bestiary/index.json`, `bestiary/monsters/4159.json`)
 * y devuelve el JSON. El bestiario son 71 MB de XML: solo se cargan el índice y la ficha abierta.
 */
export type BestiaryJsonLoader = (path: string) => Promise<unknown>;

export const BESTIARY_CACHE_SIZE = 64;

export type BestiaryLoader = {
  /** El índice (1440 entradas); se carga una vez y se reutiliza. */
  loadBestiaryIndex(): Promise<BestiaryIndexEntry[]>;
  /** Una ficha; caché LRU de `BESTIARY_CACHE_SIZE` fichas. */
  loadMonster(id: number): Promise<BestiaryMonster>;
};

export function createBestiaryLoader(
  loadJson: BestiaryJsonLoader,
  cacheSize: number = BESTIARY_CACHE_SIZE,
): BestiaryLoader {
  let index: Promise<BestiaryIndexEntry[]> | null = null;
  // Map conserva el orden de inserción: la primera clave es la menos usada.
  const cache = new Map<number, Promise<BestiaryMonster>>();

  return {
    loadBestiaryIndex() {
      if (index === null) {
        const p = loadJson("bestiary/index.json").then((raw) => {
          const file = raw as BestiaryIndexFile;
          if (!Array.isArray(file?.monsters)) {
            throw new Error("bestiary/index.json: formato inesperado");
          }
          return file.monsters;
        });
        // un fallo no se queda en caché: el siguiente intento vuelve a pedir
        p.catch(() => {
          if (index === p) index = null;
        });
        index = p;
      }
      return index;
    },
    loadMonster(id) {
      const hit = cache.get(id);
      if (hit !== undefined) {
        cache.delete(id);
        cache.set(id, hit);
        return hit;
      }
      const p = loadJson(`bestiary/monsters/${id}.json`).then(
        (raw) => raw as BestiaryMonster,
      );
      p.catch(() => {
        if (cache.get(id) === p) cache.delete(id);
      });
      cache.set(id, p);
      while (cache.size > cacheSize) {
        const oldest = cache.keys().next();
        if (oldest.done) break;
        cache.delete(oldest.value);
      }
      return p;
    },
  };
}

/**
 * Slug del icono de categoría de `commands/success/succes_<slug>.png`, por índice de categoría
 * (el de `ZHA|L2`: 0 Synthèse, 1 Progression, 2 Donjons / Boss, 3 Monstres, 4 Méta-succès,
 * 5 Métiers, 6 Exploration, 7 Demonis).
 */
export const ACHIEVEMENT_CATEGORY_SLUGS = [
  "tous",
  "progression",
  "donjonsboss",
  "montres",
  "meta-succes",
  "metiers",
  "exploration",
  "demonis",
] as const;

/**
 * Lista de iconos existentes a partir de `manifest.json` (`{ files: { "demonis/...": sha1 } }`):
 * rutas relativas a `demonis/` (`achievements/12.webp`). La regla de elección consulta esta lista y
 * nunca hace una petición que pueda fallar.
 */
export function achievementIconFiles(manifest: {
  files: Readonly<Record<string, string>>;
}): Set<string> {
  const out = new Set<string>();
  for (const key of Object.keys(manifest.files)) {
    if (key.startsWith("demonis/achievements/")) {
      out.add(key.slice("demonis/".length));
    }
  }
  return out;
}

/**
 * Ruta (relativa a `assets-out/demonis/`) del icono de un logro, o `null` si no hay ninguno.
 * Regla provisional (sprint 27, pregunta abierta 2): `achievements/<sourceId>.webp`, luego
 * `achievements/monsters/<sourceId>.webp`, luego el icono de su categoría
 * `achievements/category-icons/<slug>.webp`.
 *
 * `ZHA|L2` no trae la categoría de cada entrada, solo la de la petición (`category`): quien llama
 * pasa `categoryIndex` (la categoría de la lista que muestra, o la que conozca para esa entrada).
 * En la vista Síntesis (0, todas) las entradas se mezclan y no hay categoría: pasar `null` y
 * recibir `null` si tampoco hay icono propio.
 */
export function achievementIconPath(
  entry: { sourceId: number },
  categoryIndex: number | null,
  files: ReadonlySet<string>,
): string | null {
  const own = `achievements/${entry.sourceId}.webp`;
  if (files.has(own)) return own;
  const monster = `achievements/monsters/${entry.sourceId}.webp`;
  if (files.has(monster)) return monster;
  if (categoryIndex === null) return null;
  const slug = ACHIEVEMENT_CATEGORY_SLUGS[categoryIndex];
  if (slug === undefined) return null;
  const category = `achievements/category-icons/${slug}.webp`;
  return files.has(category) ? category : null;
}
