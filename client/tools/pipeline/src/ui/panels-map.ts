/**
 * Etapa `panels-map` (sprint 32, T2): correspondencia entre las pantallas del Flash
 * (`assets-out/_build/ui-inventory.json`, etapa `ui-inventory`) y las del cliente nuevo.
 * Escribe `docs/parity/panels-map.json` (una fila por clase del Flash) y `docs/parity/panels.md`
 * (generado desde el mapa, no se edita a mano).
 *
 * Primera pasada automática por coincidencia de nombre; toda coincidencia sale como `parcial`
 * (T3 la revisa con capturas y la sube a `hecho`) y lo que no coincide como `falta` con `ours: null`.
 * Al volver a ejecutar, las filas que ya existen se conservan (las ediciones de T3 no se pisan);
 * solo se añaden las clases nuevas, se quitan las que ya no están y una fila `falta` sin editar
 * puede mejorar si ahora hay coincidencia.
 */

import fs from "node:fs";
import path from "node:path";
import type { PipelinePaths } from "../config";
import { ROOT } from "../config";
import { ensureDir, walk } from "../util/fs";
import { stableStringifyPretty } from "../util/json";
import type { UiInventory } from "./inventory";

export const PANEL_STATUSES = [
  "hecho",
  "parcial",
  "falta",
  "noAplica",
] as const;
export type PanelStatus = (typeof PANEL_STATUSES)[number];

export interface PanelRow {
  class: string;
  ours: string | null;
  sprint: number | null;
  screenshot: string | null;
  status: PanelStatus;
  note: string;
}

/** Pantalla o ventana del cliente nuevo: id con carpeta (`panels/hdv`) y claves de nombre. */
export interface OurPanel {
  id: string;
  keys: string[];
  sprint: number | null;
}

/** Equivalencias de nombre que no coinciden letra por letra (clase del Flash → clave nuestra). */
export const SYNONYMS: Readonly<Record<string, string>> = {
  BigStoreBuy: "hdv",
  BigStoreSearch: "hdv",
  BigStoreSell: "hdv",
  ChooseCharacter: "characterselect",
  ChooseNickName: "nickname",
  ChooseServer: "serverselect",
  CreateCharacter: "charactercreate",
  Exchange: "trade",
  ForgemagusCraft: "fm",
  GameResult: "fightresult",
  GameResultLight: "fightresultcompact",
  HouseIndoor: "house",
  HouseSale: "house",
  KnownledgeBase: "encyclopedia",
  MapExplorer: "worldmap",
  NpcShop: "shop",
  PlayerInfos: "characteristics",
  Waypoints: "zaap",
};

/** Capturas de referencia del Flash que sirven de prueba de cada clase (`Demonis/docs/screenshots`). */
export const SCREENSHOTS: Readonly<Record<string, string>> = {
  BigStoreBuy: "Demonis/docs/screenshots/hdv-moderne.png",
  CreateCharacter: "Demonis/docs/screenshots/classes-modernes.png",
  ForgemagusCraft: "Demonis/docs/screenshots/forgemagie-moderne.png",
  KnownledgeBase: "Demonis/docs/screenshots/encyclopedie.png",
};

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const SUFFIX = /(window|panel|screen|dialog|host|view)$/;

function firstSprint(text: string): number | null {
  const m = /sprint[ -](\d{1,2})\b/i.exec(
    text.split("\n").slice(0, 60).join("\n"),
  );
  return m === null ? null : Number(m[1]);
}

/** Pantallas y ventanas del cliente nuevo: carpetas de `@dc/ui` y pantallas previas al juego. */
export function listOurPanels(root: string = ROOT): OurPanel[] {
  const out: OurPanel[] = [];
  const ui = path.join(root, "packages", "ui", "src");
  for (const group of ["panels", "hud", "fight", "heroes"]) {
    const dir = path.join(ui, group);
    if (!fs.existsSync(dir)) continue;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      const base = path.join(dir, e.name);
      const keys = new Set<string>([norm(e.name)]);
      let sprint: number | null = null;
      for (const f of walk(base)) {
        if (!f.endsWith(".tsx") || f.endsWith(".stories.tsx")) continue;
        const stem = path.basename(f, ".tsx");
        keys.add(norm(stem));
        keys.add(norm(stem).replace(SUFFIX, ""));
        sprint ??= firstSprint(fs.readFileSync(f, "utf8"));
      }
      keys.delete("");
      out.push({ id: `${group}/${e.name}`, keys: [...keys].sort(cmp), sprint });
    }
  }
  const screens = path.join(
    root,
    "apps",
    "desktop",
    "src",
    "renderer",
    "screens",
  );
  if (fs.existsSync(screens)) {
    for (const name of fs.readdirSync(screens).sort(cmp)) {
      if (!/(Screen|Dialog)\.tsx$/.test(name)) continue;
      const stem = name.replace(/\.tsx$/, "");
      const keys = new Set([norm(stem), norm(stem).replace(SUFFIX, "")]);
      keys.delete("");
      out.push({
        id: `screens/${stem}`,
        keys: [...keys].sort(cmp),
        sprint: firstSprint(fs.readFileSync(path.join(screens, name), "utf8")),
      });
    }
  }
  return out.sort((a, b) => cmp(a.id, b.id));
}

function findOurs(simple: string, ours: OurPanel[]): OurPanel | undefined {
  const keys = [norm(simple), SYNONYMS[simple]].filter(
    (k): k is string => k !== undefined,
  );
  // la clave sinónima manda sobre el nombre literal; entre ellas, la primera por id
  for (const k of keys.reverse()) {
    const hit = ours.find((o) => o.keys.includes(k));
    if (hit !== undefined) return hit;
  }
  return undefined;
}

function autoRow(
  cls: string,
  ours: OurPanel[],
  parents: Map<string, PanelRow>,
): PanelRow {
  const screenshot = SCREENSHOTS[cls] ?? null;
  const dot = cls.lastIndexOf(".");
  if (dot >= 0) {
    // subcomponente (`inventory.ContainerBackground`): hereda la fila de la pantalla de su carpeta
    const folder = cls.slice(0, cls.indexOf("."));
    const parent = [...parents.values()].find(
      (p) => norm(p.class) === norm(folder),
    );
    if (parent !== undefined) {
      return {
        class: cls,
        ours: parent.ours,
        sprint: parent.sprint,
        screenshot,
        status: parent.status,
        note: `subcomponente de ${parent.class}`,
      };
    }
  }
  const simple = dot >= 0 ? cls.slice(dot + 1) : cls;
  const hit = findOurs(simple, ours);
  if (hit === undefined) {
    return {
      class: cls,
      ours: null,
      sprint: null,
      screenshot,
      status: "falta",
      note: "",
    };
  }
  return {
    class: cls,
    ours: hit.id,
    sprint: hit.sprint,
    screenshot,
    status: "parcial",
    note: "coincidencia por nombre, pendiente de revisión (T3)",
  };
}

/**
 * Una fila por clase del inventario, ordenadas por clase. Con `previous` conserva las filas
 * existentes (salvo una `falta` sin editar que ahora tenga coincidencia).
 */
export function buildPanelsMap(
  inv: UiInventory,
  ours: OurPanel[],
  previous: PanelRow[] = [],
): PanelRow[] {
  const prev = new Map(previous.map((r) => [r.class, r]));
  const done = new Map<string, PanelRow>();
  const names = inv.classes.map((c) => c.class);
  // primero las de primer nivel, para que los subcomponentes puedan heredar
  const ordered = [
    ...names.filter((n) => !n.includes(".")),
    ...names.filter((n) => n.includes(".")),
  ];
  for (const cls of ordered) {
    const old = prev.get(cls);
    const fresh = autoRow(cls, ours, done);
    const untouched =
      old !== undefined &&
      old.status === "falta" &&
      old.ours === null &&
      old.note === "";
    done.set(cls, old !== undefined && !untouched ? old : fresh);
  }
  return names
    .map((n) => done.get(n) as PanelRow)
    .sort((a, b) => cmp(a.class, b.class));
}

export function panelTotals(rows: PanelRow[]): Record<PanelStatus, number> {
  const t: Record<PanelStatus, number> = {
    hecho: 0,
    parcial: 0,
    falta: 0,
    noAplica: 0,
  };
  for (const r of rows) t[r.status]++;
  return t;
}

const cell = (s: string | number | null): string =>
  s === null || s === "" ? "-" : String(s).replace(/\|/g, "\\|");

/** `docs/parity/panels.md`: totales por estado y una fila por clase. */
export function renderPanelsMd(rows: PanelRow[]): string {
  const t = panelTotals(rows);
  const lines = [
    "# Paridad de pantallas con el Flash",
    "",
    "Generado por `pnpm pipeline panels-map` desde `docs/parity/panels-map.json`; no se edita a mano",
    "(las correcciones van en el JSON, que la etapa conserva al regenerar).",
    "",
    "## Totales",
    "",
    "| Estado | Clases |",
    "|---|---|",
    ...PANEL_STATUSES.map((s) => `| ${s} | ${t[s]} |`),
    `| total | ${rows.length} |`,
    "",
    "## Clases",
    "",
    "| Clase del Flash | Nuestro | Sprint | Estado | Captura | Nota |",
    "|---|---|---|---|---|---|",
    ...rows.map(
      (r) =>
        `| ${cell(r.class)} | ${cell(r.ours)} | ${cell(r.sprint)} | ${r.status} | ${cell(r.screenshot)} | ${cell(r.note)} |`,
    ),
    "",
  ];
  return lines.join("\n");
}

export interface PanelsMapResult {
  code: number;
  rows: number;
  totals: Record<PanelStatus, number>;
}

export async function stagePanelsMap(
  paths: PipelinePaths,
  opts: { root?: string; docs?: string } = {},
): Promise<PanelsMapResult> {
  const invPath = path.join(paths.build, "ui-inventory.json");
  if (!fs.existsSync(invPath)) {
    throw new Error(
      `panels-map: falta ${invPath}; ejecuta antes \`pnpm pipeline ui-inventory\``,
    );
  }
  const inv = JSON.parse(fs.readFileSync(invPath, "utf8")) as UiInventory;
  const docs = opts.docs ?? path.join(opts.root ?? ROOT, "docs", "parity");
  const mapPath = path.join(docs, "panels-map.json");
  const previous = fs.existsSync(mapPath)
    ? (JSON.parse(fs.readFileSync(mapPath, "utf8")) as PanelRow[])
    : [];
  const rows = buildPanelsMap(inv, listOurPanels(opts.root ?? ROOT), previous);
  ensureDir(docs);
  fs.writeFileSync(mapPath, stableStringifyPretty(rows));
  fs.writeFileSync(path.join(docs, "panels.md"), renderPanelsMd(rows));
  const totals = panelTotals(rows);
  console.log(
    `panels-map: ${rows.length} filas (hecho ${totals.hecho}, parcial ${totals.parcial}, falta ${totals.falta}, noAplica ${totals.noAplica})`,
  );
  return { code: 0, rows: rows.length, totals };
}
