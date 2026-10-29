/**
 * parity-pairs (sprint 33, T1): rellena `fixtures/visual/parity/pairs.json` con las capturas del Flash de
 * `fixtures/visual/flash/panels/<id>.png` y compone el par Flash (izquierda) y propia (derecha), las dos a 720 px de
 * alto, en `fixtures/visual/parity/<id>.jpg` (JPEG calidad 82, el mismo `magick` del sprint 32).
 *
 * La propia es la captura en vivo de T2 (`fixtures/visual/parity/live/<id>.png`) si existe; si no, la primera de `ours`
 * (modo réplica). Es idempotente y no toca las pantallas que no tienen fichero en `panels/` (los pares del sprint 32
 * con captura de `Demonis/docs/screenshots/`), salvo `dual-class`, cuya referencia pasa a ser la del juego.
 *
 * Uso: `pnpm parity-pairs`. Sin captura propia (`nickname`, `conquest`) no hay par: se avisa y el código de salida sigue en 0. Falla (1) solo si `magick` falla.
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export interface PairScreen {
  id: string;
  flashClasses: string[];
  ours: string[];
  flash: string | null;
  flashPending: string | null;
  pair: string | null;
  live?: string | null;
  note?: string;
  [key: string]: unknown;
}

export interface PairsFile {
  schema: number;
  note: string;
  screens: PairScreen[];
  [key: string]: unknown;
}

/** Pantalla extra de T1: reutiliza las capturas propias de `oursFrom` (o ninguna). */
export interface ExtraScreen {
  id: string;
  flashClasses: string[];
  oursFrom: string | null;
  note: string;
}

export const EXTRA_SCREENS: readonly ExtraScreen[] = [
  {
    id: "conquest",
    flashClasses: ["Conquest"],
    oursFrom: null,
    note: "Sin pantalla propia: la conquista queda fuera (`noAplica` en panels-map.json).",
  },
  {
    id: "guild-invite",
    flashClasses: [],
    oursFrom: "guild",
    note: "La propia es la del gremio, no la invitación.",
  },
  {
    id: "guild-rights",
    flashClasses: [],
    oursFrom: "guild",
    note: "La propia es la del gremio, no la de derechos.",
  },
  {
    id: "gladiatrool-partie",
    flashClasses: [],
    oursFrom: "gladiatrool",
    note: "La propia es la ventana de Gladiatrool, no la de partida.",
  },
  {
    id: "mount-certificate",
    flashClasses: [],
    oursFrom: "mount",
    note: "La propia es la de la montura, no la del certificado.",
  },
  {
    id: "park-mount",
    flashClasses: [],
    oursFrom: "park",
    note: "La propia es la del cercado, no la de la montura en el cercado.",
  },
];

export const PAIR_HEIGHT = 720;
export const PAIR_QUALITY = 82;

/** Compone `flash` y `ours` a 720 px de alto con `+append` en `out` (JPEG). */
export type ComposeFn = (flash: string, ours: string, out: string) => void;

export const magickCompose: ComposeFn = (flash, ours, out) => {
  const tmp = `${out}.tmp.jpg`;
  const r = spawnSync(
    "magick",
    [
      "(",
      flash,
      "-resize",
      `x${PAIR_HEIGHT}`,
      ")",
      "(",
      ours,
      "-resize",
      `x${PAIR_HEIGHT}`,
      ")",
      "+append",
      "-quality",
      String(PAIR_QUALITY),
      tmp,
    ],
    { encoding: "utf8" },
  );
  if (r.status !== 0) {
    throw new Error(`magick falló (${r.status}): ${r.stderr || r.error}`);
  }
  renameSync(tmp, out);
};

export function readPairs(path: string): PairsFile {
  return JSON.parse(readFileSync(path, "utf8")) as PairsFile;
}

export function writePairs(path: string, data: PairsFile): void {
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);
}

export interface PairsResult {
  /** Pantallas cuyo par se regeneró. */
  generated: string[];
  /** Pantallas sin tocar (sin fichero del Flash en `panels/`). */
  untouched: string[];
  /** Pantallas con Flash pero sin captura propia ni en vivo. */
  missingOurs: string[];
}

const panelPath = (id: string) => `fixtures/visual/flash/panels/${id}.png`;
const pairPath = (id: string) => `fixtures/visual/parity/${id}.jpg`;
const livePath = (id: string) => `fixtures/visual/parity/live/${id}.png`;

/**
 * Añade las extras que faltan (sin duplicar) y rellena `flash`, `live` y `pair`. Devuelve el resultado; no escribe
 * `pairs.json` (lo hace `main`). Los campos de entradas existentes se conservan.
 */
export function updatePairs(
  root: string,
  data: PairsFile,
  compose: ComposeFn,
): PairsResult {
  const exists = (rel: string) => existsSync(join(root, rel));
  const byId = new Map(data.screens.map((s) => [s.id, s]));
  for (const extra of EXTRA_SCREENS) {
    if (byId.has(extra.id) || !exists(panelPath(extra.id))) continue;
    const from = extra.oursFrom ? byId.get(extra.oursFrom) : undefined;
    const screen: PairScreen = {
      id: extra.id,
      flashClasses: extra.flashClasses,
      ours: from ? [...from.ours] : [],
      flash: null,
      flashPending: null,
      pair: null,
      note: extra.note,
    };
    data.screens.push(screen);
    byId.set(screen.id, screen);
  }
  const result: PairsResult = { generated: [], untouched: [], missingOurs: [] };
  for (const screen of data.screens) {
    const hasLive = exists(livePath(screen.id));
    if (!screen.live || !exists(screen.live)) {
      screen.live = hasLive ? livePath(screen.id) : null;
    }
    if (!exists(panelPath(screen.id))) {
      result.untouched.push(screen.id);
      continue;
    }
    screen.flash = panelPath(screen.id);
    screen.flashPending = null;
    const ours = screen.live ?? screen.ours.find((p) => exists(p)) ?? null;
    if (!ours) {
      screen.pair = null;
      result.missingOurs.push(screen.id);
      continue;
    }
    mkdirSync(join(root, "fixtures/visual/parity"), { recursive: true });
    compose(
      join(root, screen.flash),
      join(root, ours),
      join(root, pairPath(screen.id)),
    );
    screen.pair = pairPath(screen.id);
    result.generated.push(screen.id);
  }
  return result;
}

const CLIENT_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "..",
);

export function main(
  root: string = CLIENT_ROOT,
  compose = magickCompose,
): number {
  const file = join(root, "fixtures/visual/parity/pairs.json");
  const data = readPairs(file);
  const r = updatePairs(root, data, compose);
  writePairs(file, data);
  console.log(
    `parity-pairs: ${r.generated.length} pares; ${r.untouched.length} sin tocar; ${r.missingOurs.length} sin captura propia`,
  );
  for (const id of r.missingOurs) {
    console.log(
      `aviso: ${id} tiene referencia del Flash pero no captura propia; sin par`,
    );
  }
  return 0;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exit(main());
}
