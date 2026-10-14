import { XMLParser } from "fast-xml-parser";

/**
 * Conversión de los XML propios de Demonis (bestiario y enciclopedia) a JSON tipado.
 * El esquema (`SCHEMA`) sale del censo de etiquetas y atributos de los 1.442 ficheros
 * (`BUILD/demonis-xml-schema.json`); cualquier etiqueta o atributo fuera del censo
 * hace fallar la conversión con un mensaje que nombra el fichero.
 */

// --- árbol XML --------------------------------------------------------------------

export interface XNode {
  tag: string;
  attrs: Record<string, string>;
  children: XNode[];
  /** texto propio concatenado (los espacios entre etiquetas se descartan al comprobar) */
  text: string;
}

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  parseAttributeValue: false,
  parseTagValue: false,
  trimValues: false,
  ignoreDeclaration: true,
  processEntities: true,
});

type RawNode = Record<string, unknown>;

function toNodes(raw: RawNode[]): XNode[] {
  const out: XNode[] = [];
  for (const n of raw) {
    const keys = Object.keys(n).filter((k) => k !== ":@");
    const tag = keys[0];
    if (tag === undefined || tag === "#text") continue;
    const rawAttrs = (n[":@"] ?? {}) as Record<string, string>;
    const attrs: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawAttrs)) {
      attrs[k.slice(2)] = String(v);
    }
    const kids = (n[tag] ?? []) as RawNode[];
    let text = "";
    for (const k of kids) {
      const t = k["#text"];
      if (typeof t === "string") text += t;
    }
    out.push({ tag, attrs, children: toNodes(kids), text });
  }
  return out;
}

/** Parsea un XML y devuelve su elemento raíz. */
export function parseXml(text: string, file: string): XNode {
  const roots = toNodes(parser.parse(text) as RawNode[]);
  if (roots.length !== 1 || roots[0] === undefined) {
    throw new Error(`${file}: se esperaba un único elemento raíz`);
  }
  return roots[0];
}

// --- censo --------------------------------------------------------------------------

/** Tipo observado de un valor de atributo. */
export type ObservedType = "int" | "number" | "bool" | "string" | "empty";

export function observedType(v: string): ObservedType {
  if (v === "") return "empty";
  if (v === "true" || v === "false") return "bool";
  if (/^-?\d+$/.test(v)) return "int";
  if (/^-?\d+\.\d+$/.test(v)) return "number";
  return "string";
}

export interface TagCensus {
  count: number;
  attributes: Record<string, Partial<Record<ObservedType, number>>>;
}

export type XmlCensus = Record<string, TagCensus>;

function tagSlot(acc: XmlCensus, path: string): TagCensus {
  let t = acc[path];
  if (t === undefined) {
    t = { count: 0, attributes: {} };
    acc[path] = t;
  }
  return t;
}

function attrSlot(
  t: TagCensus,
  attr: string,
): Partial<Record<ObservedType, number>> {
  let slot = t.attributes[attr];
  if (slot === undefined) {
    slot = {};
    t.attributes[attr] = slot;
  }
  return slot;
}

/** Suma el censo de un árbol (ruta de etiqueta -> recuento y tipos de atributo). */
export function censusTree(root: XNode, acc: XmlCensus = {}): XmlCensus {
  const visit = (n: XNode, parent: string) => {
    const p = `${parent}/${n.tag}`;
    const t = tagSlot(acc, p);
    t.count += 1;
    for (const [a, v] of Object.entries(n.attrs)) {
      const slot = attrSlot(t, a);
      const ty = observedType(v);
      slot[ty] = (slot[ty] ?? 0) + 1;
    }
    for (const c of n.children) visit(c, p);
  };
  visit(root, "");
  return acc;
}

export function mergeCensus(into: XmlCensus, from: XmlCensus): void {
  for (const [p, t] of Object.entries(from)) {
    const dst = tagSlot(into, p);
    dst.count += t.count;
    for (const [a, types] of Object.entries(t.attributes)) {
      const slot = attrSlot(dst, a);
      for (const [ty, n] of Object.entries(types) as [ObservedType, number][]) {
        slot[ty] = (slot[ty] ?? 0) + n;
      }
    }
  }
}

// --- esquema ------------------------------------------------------------------------

/**
 * `int`: entero. `intOrNull` / `numOrNull`: entero o decimal, y el texto vacío es `null`
 * (el censo muestra `level`, `value` y `rate` vacíos en algunos grados). `bool`: true/false.
 * `string`: tal cual (incluida la cadena vacía).
 */
export type Kind = "int" | "intOrNull" | "numOrNull" | "bool" | "string";

export const SCHEMA: Record<string, Record<string, Kind>> = {
  "/bestiary": { schema: "int", generated: "string", count: "int" },
  "/bestiary/monster": {
    id: "int",
    name: "string",
    min: "int",
    max: "int",
    type: "string",
    family: "string",
    areas: "string",
    zones: "string",
  },
  "/drops": {},
  "/drops/item": { id: "int" },
  "/monster": {
    id: "int",
    name: "string",
    gfx: "int",
    type: "string",
    family: "string",
    portrait: "string",
  },
  "/monster/locations": {},
  "/monster/locations/location": { kind: "string", name: "string" },
  "/monster/context": {
    enabled: "bool",
    multiplier: "int",
    prospecting: "bool",
    pity: "int",
  },
  "/monster/grade": { index: "int", level: "intOrNull" },
  "/monster/grade/stat": { name: "string", value: "intOrNull", icon: "string" },
  "/monster/grade/resistance": { name: "string", value: "int", icon: "string" },
  "/monster/grade/drop": {
    id: "int",
    name: "string",
    source: "string",
    rate: "numOrNull",
    pp: "int",
    quantity: "string",
  },
};

/** Tipos observados que admite cada clase de atributo. */
export const KIND_ACCEPTS: Record<Kind, ObservedType[]> = {
  int: ["int"],
  intOrNull: ["int", "empty"],
  numOrNull: ["int", "number", "empty"],
  bool: ["bool"],
  string: ["string", "empty", "int", "number", "bool"],
};

type Scalar = string | number | boolean | null;

function convertValue(v: string, kind: Kind, where: string): Scalar {
  const bad = (): never => {
    throw new Error(`${where}: valor "${v}" no es ${kind}`);
  };
  switch (kind) {
    case "string":
      return v;
    case "bool":
      return v === "true" ? true : v === "false" ? false : bad();
    case "int":
      return /^-?\d+$/.test(v) ? Number(v) : bad();
    case "intOrNull":
      return v === "" ? null : /^-?\d+$/.test(v) ? Number(v) : bad();
    case "numOrNull":
      return v === "" ? null : /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : bad();
  }
}

/** Valida etiqueta, atributos y texto contra `SCHEMA` y tipa los atributos. */
function typed(
  n: XNode,
  parent: string,
  file: string,
): { path: string; v: Record<string, Scalar> } {
  const p = `${parent}/${n.tag}`;
  const spec = SCHEMA[p];
  if (!spec) throw new Error(`${file}: etiqueta no censada ${p}`);
  if (n.text.trim() !== "") {
    throw new Error(`${file}: texto inesperado dentro de ${p}`);
  }
  for (const a of Object.keys(n.attrs)) {
    if (!(a in spec)) throw new Error(`${file}: atributo no censado ${p}@${a}`);
  }
  const v: Record<string, Scalar> = {};
  for (const [a, kind] of Object.entries(spec)) {
    const raw = n.attrs[a];
    if (raw === undefined)
      throw new Error(`${file}: falta el atributo ${p}@${a}`);
    v[a] = convertValue(raw, kind, `${file}: ${p}@${a}`);
  }
  return { path: p, v };
}

function only(n: XNode, parent: string, file: string, tags: string[]): void {
  for (const c of n.children) {
    if (!tags.includes(c.tag)) {
      throw new Error(
        `${file}: etiqueta no censada ${parent}/${n.tag}/${c.tag}`,
      );
    }
  }
}

// --- salidas ------------------------------------------------------------------------

export interface MonsterIndexEntry {
  id: number;
  name: string;
  min: number;
  max: number;
  type: string;
  family: string;
  areas: string;
  zones: string;
}

export interface MonsterStat {
  name: string;
  value: number | null;
  icon: string;
}

export interface MonsterDrop {
  id: number;
  name: string;
  source: string;
  rate: number | null;
  pp: number;
  quantity: string;
}

export interface MonsterGrade {
  index: number;
  level: number | null;
  stats: MonsterStat[];
  resistances: { name: string; value: number; icon: string }[];
  drops: MonsterDrop[];
}

export interface Monster {
  id: number;
  name: string;
  gfx: number;
  type: string;
  family: string;
  portrait: string;
  locations: { kind: string; name: string }[];
  context: {
    enabled: boolean;
    multiplier: number;
    prospecting: boolean;
    pity: number;
  };
  grades: MonsterGrade[];
}

const one = (n: XNode, tag: string, file: string): XNode => {
  const l = n.children.filter((c) => c.tag === tag);
  if (l.length !== 1 || l[0] === undefined) {
    throw new Error(
      `${file}: se esperaba exactamente un <${tag}> y hay ${l.length}`,
    );
  }
  return l[0];
};

/** `monsters/<id>.xml` -> Monster. */
export function convertMonster(root: XNode, file: string): Monster {
  if (root.tag !== "monster")
    throw new Error(`${file}: la raíz no es <monster>`);
  const m = typed(root, "", file).v;
  only(root, "", file, ["locations", "context", "grade"]);
  const locNode = one(root, "locations", file);
  only(locNode, "/monster", file, ["location"]);
  const locations = locNode.children.map((c) => {
    const t = typed(c, "/monster/locations", file).v;
    only(c, "/monster/locations", file, []);
    return { kind: t.kind as string, name: t.name as string };
  });
  typed(locNode, "/monster", file);
  const ctxNode = one(root, "context", file);
  only(ctxNode, "/monster", file, []);
  const c = typed(ctxNode, "/monster", file).v;
  const grades: MonsterGrade[] = [];
  for (const g of root.children.filter((x) => x.tag === "grade")) {
    const gv = typed(g, "/monster", file).v;
    only(g, "/monster", file, ["stat", "resistance", "drop"]);
    const grade: MonsterGrade = {
      index: gv.index as number,
      level: gv.level as number | null,
      stats: [],
      resistances: [],
      drops: [],
    };
    for (const k of g.children) {
      const t = typed(k, "/monster/grade", file).v;
      only(k, "/monster/grade", file, []);
      if (k.tag === "stat") {
        grade.stats.push({
          name: t.name as string,
          value: t.value as number | null,
          icon: t.icon as string,
        });
      } else if (k.tag === "resistance") {
        grade.resistances.push({
          name: t.name as string,
          value: t.value as number,
          icon: t.icon as string,
        });
      } else {
        grade.drops.push({
          id: t.id as number,
          name: t.name as string,
          source: t.source as string,
          rate: t.rate as number | null,
          pp: t.pp as number,
          quantity: t.quantity as string,
        });
      }
    }
    grades.push(grade);
  }
  return {
    id: m.id as number,
    name: m.name as string,
    gfx: m.gfx as number,
    type: m.type as string,
    family: m.family as string,
    portrait: m.portrait as string,
    locations,
    context: {
      enabled: c.enabled as boolean,
      multiplier: c.multiplier as number,
      prospecting: c.prospecting as boolean,
      pity: c.pity as number,
    },
    grades,
  };
}

/** `bestiary/index.xml` -> lista ordenada por id. */
export function convertBestiaryIndex(
  root: XNode,
  file: string,
): MonsterIndexEntry[] {
  if (root.tag !== "bestiary")
    throw new Error(`${file}: la raíz no es <bestiary>`);
  const b = typed(root, "", file).v;
  only(root, "", file, ["monster"]);
  const list = root.children.map((n) => {
    const v = typed(n, "/bestiary", file).v;
    only(n, "/bestiary", file, []);
    return {
      id: v.id as number,
      name: v.name as string,
      min: v.min as number,
      max: v.max as number,
      type: v.type as string,
      family: v.family as string,
      areas: v.areas as string,
      zones: v.zones as string,
    };
  });
  if (list.length !== b.count) {
    throw new Error(
      `${file}: count=${String(b.count)} pero hay ${list.length} monstruos`,
    );
  }
  list.sort((x, y) => x.id - y.id);
  for (let i = 1; i < list.length; i++) {
    if (
      (list[i] as MonsterIndexEntry).id ===
      (list[i - 1] as MonsterIndexEntry).id
    ) {
      throw new Error(
        `${file}: id repetido ${(list[i] as MonsterIndexEntry).id}`,
      );
    }
  }
  return list;
}

/** `encyclopedia/drops.xml` -> lista de ids de objeto ordenada. */
export function convertDrops(root: XNode, file: string): number[] {
  if (root.tag !== "drops") throw new Error(`${file}: la raíz no es <drops>`);
  typed(root, "", file);
  only(root, "", file, ["item"]);
  const ids = root.children.map((n) => {
    const v = typed(n, "/drops", file).v;
    only(n, "/drops", file, []);
    return v.id as number;
  });
  ids.sort((a, b) => a - b);
  return ids;
}
