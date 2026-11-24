import { availableParallelism } from "node:os";
import { pathToFileURL } from "node:url";

import { stageCensus } from "./census/census";
import { type PipelinePaths, resolvePaths } from "./config";
import { stageDemonisAchievementTexts } from "./data/achievements-i18n";
import { stageDemonisBestiary } from "./data/demonis-bestiary";
import { stageDemonisGladiatrool } from "./data/demonis-gladiatrool";
import { stageDemonisModernSpells } from "./data/demonis-modern-spells";
import { stageDataDemonis } from "./data/demonis-xml";
import { stageDocs } from "./data/docs";
import { stageItemPrices } from "./data/item-prices";
import { stageItemStatsExtra } from "./data/itemstats-extra";
import { stageDataLang } from "./data/lang";
import { stageLangTranslate } from "./data/lang-translate";
import { stageDataMaps } from "./data/maps";
import { stageTutorials } from "./data/tutorials";
import { stageTextosFrances } from "./i18n/inventory";
import { stagePublish } from "./manifest/publish";
import { stageShapesArtworks } from "./shapes/artworks";
import { stageAudioIndex, stageShapesAudio } from "./shapes/audio";
import { stageShapesBackgrounds } from "./shapes/backgrounds";
import { stageDemonisAchievements } from "./shapes/demonis-achievements";
import { stageShapesDemonis } from "./shapes/demonis-images";
import { stageDemonisModernTerrain } from "./shapes/demonis-modern-terrain";
import { stageShapesIcons } from "./shapes/icons";
import { stageShapesItems } from "./shapes/items";
import { stageShapesReview } from "./shapes/review";
import { stageShapesTiles } from "./shapes/tiles";
import { stageTilesComposed } from "./shapes/tiles-composed";
import { stageWorldMapTiles } from "./shapes/worldmap-tiles";
import { stageObjectPrograms } from "./spells/object-programs";
import { stageSpellsReview } from "./spells/review";
import { stageSpells } from "./spells/stage";
import { exportAccessories } from "./sprites/accessories";
import { stageSpritesReview } from "./sprites/review";
import { exportRiders } from "./sprites/riders";
import { stageSprites } from "./sprites/stage";
import { stageUiArt } from "./ui/art";
import { stageUiInventory } from "./ui/inventory";
import { stagePanelsMap } from "./ui/panels-map";
import { stageVendor } from "./vendor/vendor";
import { stageVerify } from "./verify/stage";
import { stageAssetIndexes } from "./web/asset-indexes";
import { stageWebPublish } from "./web/publish-web";

export interface StageOpts {
  rc?: string;
  out?: string;
  /** directorio de la caché (por defecto `.pipeline-cache/`; también `DC_CACHE`) */
  cache?: string;
  jobs: number;
  only?: string;
  /** idiomas de data-lang: lista separada por comas o "all" (por defecto es,fr) */
  langs?: string;
  /** solo los N primeros elementos de cada origen (pruebas de las etapas shapes) */
  limit?: number;
  /** `all` sin la etapa `verify` (la usa la reproducibilidad, que compara solo el manifiesto) */
  skipVerify?: boolean;
  /** opciones de `verify` (ver `verify/stage.ts`) */
  tests?: string;
  repro?: boolean;
  reproDir?: string;
  reproCompare?: string;
  levers?: boolean;
  writeSample?: boolean;
  noE2e?: boolean;
  /** subcomando de `lang-translate` (extract, merge, check, glossary) */
  sub?: string;
  /** `lang-translate check --strict`: falla si falta alguna traducción */
  strict?: boolean;
  /** `lang-translate extract --batch-size N` */
  batchSize?: number;
}

type Stage = (
  paths: PipelinePaths,
  opts: StageOpts,
) => Promise<number | undefined>;

/** Las tres etapas de datos; imprime el resumen final de `data`. */
async function stageData(
  paths: PipelinePaths,
  opts: StageOpts,
): Promise<number> {
  const lang = await stageDataLang(paths, opts);
  const demonis = await stageDataDemonis(paths, opts);
  const maps = await stageDataMaps(paths, opts);
  // después de data-lang: lee `lang/es/items.json` para repartir los objetos por pestaña
  const bestiary = await stageDemonisBestiary(paths);
  // Sprint 63 (T8): textos de los logros en español; lee `lang/` para los nombres.
  const achievements = await stageDemonisAchievementTexts(paths);
  const errores =
    lang.errors.length +
    demonis.errors.length +
    maps.errors.length +
    bestiary.errors.length +
    achievements.errors.length;
  const langs = Object.entries(lang.counts)
    .map(([l, n]) => `${l}=${n}`)
    .join(" ");
  console.log(
    `data: lang ${langs}, maps=${maps.files}, bestiary=${demonis.bestiary}, ${errores} errores`,
  );
  return errores > 0 ? 1 : 0;
}

/** Todas las etapas de formas; imprime el resumen final de `shapes`. */
async function stageShapes(
  paths: PipelinePaths,
  opts: StageOpts,
): Promise<number> {
  const o = shapesOpts(opts);
  const tiles = await stageShapesTiles(paths, o);
  const bgs = await stageShapesBackgrounds(paths, o);
  const items = await stageShapesItems(paths, o);
  const artworks = await stageShapesArtworks(paths, o);
  const icons = await stageShapesIcons(paths, o);
  const audio = await stageShapesAudio(paths);
  const demonis = await stageShapesDemonis(paths, o);
  // Después de shapes-artworks: recorta el arte de los servidores que acaba de exportar.
  const banners = await stageUiArt(paths);
  // Sprint 63 (T7): imagen del continente del mapa del mundo.
  const worldmap = await stageWorldMapTiles(paths);
  const errores =
    tiles.errors.length +
    tiles.unknownWarnings.length +
    bgs.errors.length +
    items.errors.length +
    artworks.errors.length +
    icons.errors.length +
    audio.errors.length +
    demonis.errors.length +
    banners.errors.length +
    worldmap.errors.length;
  console.log(
    `shapes: tiles g=${tiles.ground} o=${tiles.object}, backgrounds=${tiles.backgrounds + bgs.files}, items=${items.itemIcons ?? items.icons}, audio=${audio.effects + audio.musics}, ${errores} errores`,
  );
  const codes = [
    tiles.code,
    bgs.code,
    items.code,
    artworks.code,
    icons.code,
    audio.code,
    demonis.code,
    banners.code,
    worldmap.code,
  ];
  return codes.some((x) => x !== 0) ? 1 : 0;
}

function shapesOpts(opts: StageOpts): {
  jobs: number;
  only?: string;
  limit?: number;
} {
  return {
    jobs: opts.jobs,
    ...(opts.only !== undefined ? { only: opts.only } : {}),
    ...(opts.limit !== undefined ? { limit: opts.limit } : {}),
  };
}

function spritesOpts(opts: StageOpts): {
  jobs: number;
  only?: string;
  limit?: number;
} {
  return shapesOpts(opts);
}

const STAGES: Record<string, Stage> = {
  vendor: stageVendor,
  data: stageData,
  "data-lang": async (paths, opts) => (await stageDataLang(paths, opts)).code,
  "lang-translate": async (paths, opts) =>
    stageLangTranslate(paths, {
      sub: opts.sub,
      ...(opts.strict ? { strict: true } : {}),
      ...(opts.batchSize !== undefined ? { batchSize: opts.batchSize } : {}),
    }),
  "data-maps": async (paths, opts) => (await stageDataMaps(paths, opts)).code,
  "data-demonis": async (paths, opts) =>
    (await stageDataDemonis(paths, opts)).code,
  "demonis-bestiary": async (paths) => (await stageDemonisBestiary(paths)).code,
  "demonis-achievements-texts": async (paths) =>
    (await stageDemonisAchievementTexts(paths)).code,
  "demonis-achievements": async (paths) =>
    (await stageDemonisAchievements(paths)).code,
  "demonis-gladiatrool": async (paths) =>
    (await stageDemonisGladiatrool(paths)).code,
  "demonis-modern-spells": async (paths) =>
    (await stageDemonisModernSpells(paths)).code,
  "demonis-modern-terrain": async (paths, opts) =>
    (await stageDemonisModernTerrain(paths, shapesOpts(opts))).code,
  // Sprint 46: inventario del texto en francés (docs/textos-frances.md).
  "textos-frances": async (paths) => (await stageTextosFrances(paths)).code,
  "item-prices": async (paths) => (await stageItemPrices(paths)).code,
  // Sprint 47 (H16): carteles, libros y pistas de `dCK`.
  docs: async (paths) => (await stageDocs(paths)).code,
  // Sprint 52 (H17): guiones de los minijuegos (TC).
  tutorials: async (paths) => (await stageTutorials(paths)).code,
  // Sprint 52 (H29): cinemáticas del servidor en MP4 (`GA;2`).
  "itemstats-extra": async (paths) => (await stageItemStatsExtra(paths)).code,
  shapes: stageShapes,
  "shapes-tiles": async (paths, opts) =>
    (await stageShapesTiles(paths, shapesOpts(opts))).code,
  "shapes-backgrounds": async (paths, opts) =>
    (await stageShapesBackgrounds(paths, shapesOpts(opts))).code,
  "shapes-items": async (paths, opts) =>
    (await stageShapesItems(paths, shapesOpts(opts))).code,
  "shapes-artworks": async (paths, opts) =>
    (await stageShapesArtworks(paths, shapesOpts(opts))).code,
  "shapes-icons": async (paths, opts) =>
    (await stageShapesIcons(paths, shapesOpts(opts))).code,
  "shapes-review": async (paths) => (await stageShapesReview(paths)).code,
  "ui-art": async (paths) => (await stageUiArt(paths)).code,
  // Sprint 63 (T7): piezas del continente del mapa del mundo (`clips/maps/0.swf`).
  "worldmap-tiles": async (paths) => (await stageWorldMapTiles(paths)).code,
  "ui-inventory": async (paths) => (await stageUiInventory(paths)).code,
  "panels-map": async (paths) => (await stagePanelsMap(paths)).code,
  "shapes-audio": async (paths) => (await stageShapesAudio(paths)).code,
  "audio-index": async (paths) => (await stageAudioIndex(paths)).code,
  "shapes-demonis": async (paths, opts) =>
    (await stageShapesDemonis(paths, shapesOpts(opts))).code,
  sprites: async (paths, opts) =>
    (await stageSprites(paths, spritesOpts(opts))).code,
  spells: async (paths, opts) =>
    (await stageSpells(paths, spritesOpts(opts))).code,
  "spells-review": async (paths) => (await stageSpellsReview(paths)).code,
  "tiles-programs": async (paths) => (await stageObjectPrograms(paths)).code,
  "tiles-composed": async (paths, opts) =>
    (
      await stageTilesComposed(
        paths,
        opts.only !== undefined ? { only: opts.only } : {},
      )
    ).code,
  "sprites-riders": async (paths, opts) => {
    const r = await exportRiders(paths, {
      jobs: opts.jobs,
      ...(opts.only !== undefined ? { only: opts.only } : {}),
    });
    console.log(
      `sprites-riders: ${r.written} jinetes, ${r.errors.length} errores`,
    );
    return r.errors.length > 0 ? 1 : 0;
  },
  "sprites-review": async (paths) => (await stageSpritesReview(paths)).code,
  "sprites-accessories": async (paths, opts) => {
    const r = await exportAccessories(paths, spritesOpts(opts));
    console.log(
      `sprites-accessories: ${r.written} accesorios (${r.outOfChain} fuera de la cadena), ${r.duplicates} repetidos, ${r.errors.length} errores`,
    );
    return r.errors.length > 0 ? 1 : 0;
  },
  census: async (paths, opts) =>
    (await stageCensus(paths, { jobs: opts.jobs, only: opts.only })).code,
  verify: async (paths, opts) =>
    (
      await stageVerify(paths, {
        jobs: opts.jobs,
        ...(opts.tests !== undefined ? { tests: opts.tests } : {}),
        ...(opts.repro ? { repro: true } : {}),
        ...(opts.limit !== undefined ? { limit: opts.limit } : {}),
        ...(opts.reproDir !== undefined ? { reproDir: opts.reproDir } : {}),
        ...(opts.reproCompare !== undefined
          ? { reproCompare: opts.reproCompare }
          : {}),
        ...(opts.levers ? { levers: true } : {}),
        ...(opts.writeSample ? { writeSample: true } : {}),
        ...(opts.noE2e ? { noE2e: true } : {}),
      })
    ).code,
  all: stageAll,
  publish: async (paths) => {
    await stagePublish(paths);
    return 0;
  },
  "asset-indexes": async (paths) => (await stageAssetIndexes(paths)).code,
  // Sprint 37: assets-out publicado para el cliente web (fuera de `all`, como la publicación de escritorio).
  "web-publish": async (paths) => (await stageWebPublish(paths)).code,
};

/**
 * Orden de `all`: censo, datos, formas, sprites, hechizos, objetos procedurales, objetos animados
 * compuestos por piezas (necesitan `tiles.json`), índices pequeños (`asset-indexes`), verify y publish.
 */
const ALL_ORDER = [
  "census",
  "data",
  "shapes",
  "sprites",
  "spells",
  "tiles-programs",
  "tiles-composed",
  "asset-indexes",
  "verify",
  "publish",
];

/**
 * Encadena todas las etapas y termina con `verify` y `publish` (`verify` lee el manifiesto de la
 * pasada anterior solo para el informe; `publish` lo regenera). Una etapa que falla no detiene las
 * siguientes (el código de salida es el peor), salvo el censo, del que dependen todas.
 */
async function stageAll(
  paths: PipelinePaths,
  opts: StageOpts,
): Promise<number> {
  let worst = 0;
  for (const name of ALL_ORDER) {
    if (name === "verify" && opts.skipVerify) continue;
    const fn = STAGES[name] as Stage;
    const t0 = Date.now();
    console.log(`all: ${name} ...`);
    const code = (await fn(paths, opts)) ?? 0;
    console.log(
      `all: ${name} terminó con código ${code} en ${Math.round((Date.now() - t0) / 1000)} s`,
    );
    worst = Math.max(worst, code);
    if (name === "census" && code !== 0) break;
  }
  return worst;
}

function usage(): string {
  return [
    "uso: pnpm pipeline <etapa> [--rc <ruta>] [--out <ruta>] [--cache <ruta>] [--jobs N] [--only <glob>] [--limit N] [--langs es,fr|all] [--skip-verify] [--tests 9.2,9.9] [--repro] [--repro-dir <ruta>] [--repro-compare <A>,<B>] [--levers] [--write-sample] [--no-e2e] [--strict] [--batch-size N]",
    "lang-translate <extract|merge|check|glossary>: ver tools/pipeline/lang-translate/README.md",
    `etapas válidas: ${Object.keys(STAGES).join(", ")}`,
  ].join("\n");
}

function parseArgs(argv: string[]): {
  stage: string | undefined;
  opts: StageOpts;
} {
  const [stage, ...rest] = argv;
  const opts: StageOpts = {
    jobs: Math.max(1, Math.min(3, availableParallelism() - 1)),
  };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i] as string;
    const take = () => {
      const v = rest[++i];
      if (v === undefined) throw new Error(`falta valor para ${a}`);
      return v;
    };
    if (a === "--rc") opts.rc = take();
    else if (a === "--out") opts.out = take();
    else if (a === "--cache") opts.cache = take();
    else if (a === "--jobs") opts.jobs = Math.max(1, Number(take()) || 1);
    else if (a === "--only") opts.only = take();
    else if (a === "--langs") opts.langs = take();
    else if (a === "--limit") opts.limit = Math.max(1, Number(take()) || 1);
    else if (a === "--skip-verify") opts.skipVerify = true;
    else if (a === "--tests") opts.tests = take();
    else if (a === "--repro") opts.repro = true;
    else if (a === "--repro-dir") opts.reproDir = take();
    else if (a === "--repro-compare") opts.reproCompare = take();
    else if (a === "--levers") opts.levers = true;
    else if (a === "--write-sample") opts.writeSample = true;
    else if (a === "--no-e2e") opts.noE2e = true;
    else if (a === "--strict") opts.strict = true;
    else if (a === "--batch-size")
      opts.batchSize = Math.max(1, Number(take()) || 1);
    else if (!a.startsWith("-") && stage === "lang-translate" && !opts.sub)
      opts.sub = a;
    else throw new Error(`opción desconocida: ${a}`);
  }
  return { stage, opts };
}

export async function main(argv: string[]): Promise<number> {
  let parsed: { stage: string | undefined; opts: StageOpts };
  try {
    parsed = parseArgs(argv);
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    console.error(usage());
    return 2;
  }
  const { stage, opts } = parsed;
  const fn = stage === undefined ? undefined : STAGES[stage];
  if (!fn) {
    console.error(usage());
    return 2;
  }
  const paths = resolvePaths(opts);
  const code = await fn(paths, opts);
  return code ?? 0;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((e) => {
      console.error(e instanceof Error ? (e.stack ?? e.message) : String(e));
      process.exit(1);
    });
}
