import { allActions } from "../avm1/calls";
import { pushVals } from "../avm1/iter";
import { parseSwf } from "../swf/parse";

/**
 * Catálogo de los mapas modernos que el Flash dibuja con decorado propio (sprint 29, T13), leído
 * de `loader.swf` del pack 1.8.102. Fuentes (desensamblado de `tools/pipeline/src/avm1/disasm.ts`):
 *
 * - Bloque de `_global.DemonisModernTerrain` (el 3616 de los 4.297 del loader, offset `0x18ad`):
 *   `root = "clips/gfx/modern-native/"` y `maps[<id>] = { floors, graphics, suns, roleplay, fight }`
 *   en código en línea recta, más `maps[<id>].floors[<celda>] = <floor>` sueltos. Termina en el
 *   `If` del candidato (`0x31a8a7`).
 * - `DemonisModernTerrain.admit(map)` (`0x31a8ff`): hay `maps[id]`, `width == 15`, `height == 21`,
 *   `data.length == 595` y en cada celda `layerGroundNum == graphics[i][0]`,
 *   `layerObject1Num == 0`, `layerObject2Num == graphics[i][1]`.
 * - `MapHandler.prototype.build` sustituido (`0x31ad33`): `groundLevel = 7 + floors[i] * 27 / 860`
 *   en las celdas de `floors` (`0x01e5`), `backgroundNum = 0`, suelos de `root + id + "/g/"` y
 *   objetos de `root + id + "/o/"` (`0x0380` a `0x03d4`), un `attachMovie("1030")` por celda de
 *   `suns` en `Object2` a profundidad `100000 + i` (`0x05a0`) y `root + id + "/foreground.swf"`
 *   en `Object2` a profundidad `1000000`, en `(0, 0)` y oculto en modo táctico (`0x069b`, `0x085b`).
 * - `_global.DemonisModernContext1887` (bloque 3619): entre los datos del decorado de los márgenes
 *   (`modern-context`, fuera de esta etapa) vuelve a fijar `DemonisModernTerrain.maps[id].suns`
 *   de los 152 mapas (para 20605, offset `0x956ad`).
 * - `_global.DemonisFrigostRecette131026` (bloque 3620): `patch.suns[<id>]` sustituye a
 *   `maps[id].suns` en los mapas admitidos al construir (su `build`, offset `0x0035`), así que
 *   gana a los dos anteriores.
 */

export interface ModernLoaderMap {
  mapId: number;
  /** `[layerGroundNum, layerObject2Num]` de las 595 celdas */
  graphics: [number, number][];
  /** `floor` por celda (solo las que lo declaran) */
  floors: Record<string, number>;
  /** celdas con sol, ya con la sustitución de `DemonisFrigostRecette` */
  suns: number[];
}

export interface ModernLoaderCatalog {
  root: string;
  maps: Map<number, ModernLoaderMap>;
  /** mapas cuyos soles vienen de `DemonisFrigostRecette` */
  recetteSuns: number;
  /** mapas cuyos soles sustituye el bloque de `DemonisModernContext1887` */
  contextSuns: number;
}

type Val =
  | null
  | undefined
  | boolean
  | number
  | string
  | Val[]
  | { [k: string]: Val };

type Obj = { [k: string]: Val };

const isObj = (v: Val): v is Obj =>
  v !== null && typeof v === "object" && !Array.isArray(v);

interface Op {
  code: number;
  pos: number;
  payload: Uint8Array;
}

const u16 = (d: Uint8Array, p: number): number =>
  (d[p] ?? 0) | ((d[p + 1] ?? 0) << 8);

/** Acciones de primer nivel del bloque (los cuerpos de función y de `With` se saltan). */
function topLevelOps(buf: Uint8Array): Op[] {
  const ops: Op[] = [];
  let pos = 0;
  while (pos < buf.length) {
    const code = buf[pos] as number;
    const at = pos;
    pos += 1;
    if (code === 0) break;
    let payload: Uint8Array = new Uint8Array(0);
    if (code >= 0x80) {
      const l = u16(buf, pos);
      payload = buf.subarray(pos + 2, pos + 2 + l);
      pos += 2 + l;
      // DefineFunction, DefineFunction2 y With: el cuerpo va detrás de la acción
      if (code === 0x9b || code === 0x8e)
        pos += u16(payload, payload.length - 2);
      else if (code === 0x94) pos += u16(payload, 0);
    }
    ops.push({ code, pos: at, payload });
  }
  return ops;
}

function constantPool(p: Uint8Array): string[] {
  const n = u16(p, 0);
  const out: string[] = [];
  let q = 2;
  while (out.length < n && q <= p.length) {
    const e = p.indexOf(0, q);
    const stop = e < 0 ? p.length : e;
    out.push(
      Buffer.from(p.buffer, p.byteOffset + q, stop - q).toString("utf8"),
    );
    q = stop + 1;
  }
  return out;
}

const key = (v: Val): string =>
  typeof v === "number" && Number.isInteger(v) ? String(v) : String(v);

/**
 * Ejecuta en línea recta desde la acción `start` hasta la primera que no sea de datos (`If`,
 * llamadas, funciones). Solo modela lo que usan estos bloques: pila, `_global`, variables
 * locales, miembros, `InitArray` e `InitObject`.
 */
function runStraight(
  ops: Op[],
  start: number,
  global: Obj,
): { locals: Obj; stoppedAt: number } {
  let pool: string[] = [];
  for (let i = 0; i < start; i++) {
    const op = ops[i] as Op;
    if (op.code === 0x88) pool = constantPool(op.payload);
  }
  const st: Val[] = [];
  const locals: Obj = Object.create(null) as Obj;
  const pop = (): Val => (st.length > 0 ? st.pop() : undefined);
  for (let i = start; i < ops.length; i++) {
    const op = ops[i] as Op;
    switch (op.code) {
      case 0x88:
        pool = constantPool(op.payload);
        break;
      case 0x96:
        for (const v of pushVals(op.payload, pool, "utf8")) {
          if (v.t === "str" || v.t === "num" || v.t === "bool") st.push(v.v);
          else if (v.t === "null") st.push(null);
          else if (v.t === "undef") st.push(undefined);
          else return { locals, stoppedAt: op.pos };
        }
        break;
      case 0x1c: {
        const name = key(pop());
        st.push(name === "_global" ? global : locals[name]);
        break;
      }
      case 0x1d:
      case 0x3c: {
        const v = pop();
        locals[key(pop())] = v;
        break;
      }
      case 0x4e: {
        const m = pop();
        const o = pop();
        if (Array.isArray(o)) st.push(o[Number(m)]);
        else if (isObj(o)) st.push(o[key(m)]);
        else throw new Error(`modern-loader: GetMember sobre ${String(o)}`);
        break;
      }
      case 0x4f: {
        const v = pop();
        const m = pop();
        const o = pop();
        if (Array.isArray(o)) o[Number(m)] = v;
        else if (isObj(o)) o[key(m)] = v;
        else throw new Error(`modern-loader: SetMember sobre ${String(o)}`);
        break;
      }
      case 0x42: {
        const n = Number(pop());
        const a: Val[] = [];
        for (let k = 0; k < n; k++) a.push(pop());
        st.push(a);
        break;
      }
      case 0x43: {
        const n = Number(pop());
        const o = Object.create(null) as Obj;
        for (let k = 0; k < n; k++) {
          const v = pop();
          o[key(pop())] = v;
        }
        st.push(o);
        break;
      }
      case 0x17:
        pop();
        break;
      case 0x4c:
        st.push(st[st.length - 1]);
        break;
      default:
        return { locals, stoppedAt: op.pos };
    }
  }
  return { locals, stoppedAt: -1 };
}

const strOf = (op: Op | undefined, pool: string[]): string | undefined => {
  if (op?.code !== 0x96) return undefined;
  const vals = pushVals(op.payload, pool, "utf8");
  const v = vals.length === 1 ? vals[0] : undefined;
  return v?.t === "str" ? v.v : undefined;
};

/**
 * Índice de la primera secuencia de acciones que encaja con `pattern` (con el pool vigente): una
 * cadena es un `Push` de esa cadena y un número, el código de la acción.
 */
function findSequence(ops: Op[], pattern: (string | number)[]): number {
  let pool: string[] = [];
  for (let i = 0; i + pattern.length <= ops.length; i++) {
    const op = ops[i] as Op;
    if (op.code === 0x88) pool = constantPool(op.payload);
    const ok = pattern.every((p, k) =>
      typeof p === "string"
        ? strOf(ops[i + k], pool) === p
        : ops[i + k]?.code === p,
    );
    if (ok) return i;
  }
  return -1;
}

const GET_VARIABLE = 0x1c;
const GET_MEMBER = 0x4e;

function blockWith(blocks: Uint8Array[], marker: string): Uint8Array | null {
  let best: Uint8Array | null = null;
  for (const b of blocks) {
    if (!Buffer.from(b.buffer, b.byteOffset, b.length).includes(marker))
      continue;
    if (best === null || b.length > best.length) best = b;
  }
  return best;
}

const asInt = (v: Val, what: string): number => {
  if (typeof v !== "number" || !Number.isInteger(v))
    throw new Error(`modern-loader: ${what} no es un entero (${String(v)})`);
  return v;
};

/** Lee el catálogo de `loader.swf` (bytes del fichero). */
export function readModernLoader(loader: Buffer): ModernLoaderCatalog {
  const sw = parseSwf(loader);
  return readModernLoaderBlocks([...allActions(sw)].map((b) => b.body));
}

/**
 * Lo mismo sobre los bloques de acciones ya extraídos. El de `DemonisModernTerrain` es
 * obligatorio; los de contexto y `DemonisFrigostRecette`, opcionales (tests).
 */
export function readModernLoaderBlocks(
  blocks: Uint8Array[],
): ModernLoaderCatalog {
  const terrainBlock = blockWith(blocks, "clips/gfx/modern-native/");
  if (terrainBlock === null) {
    throw new Error("loader.swf: no aparece clips/gfx/modern-native/");
  }
  const terrain = topLevelOps(terrainBlock);
  const at = findSequence(terrain, [
    "_global",
    GET_VARIABLE,
    "DemonisModernTerrain",
    "root",
  ]);
  if (at < 0) throw new Error("loader.swf: sin `_global.DemonisModernTerrain`");
  const global = Object.create(null) as Obj;
  runStraight(terrain, at, global);
  const mt = global.DemonisModernTerrain;
  if (!isObj(mt) || !isObj(mt.maps) || typeof mt.root !== "string") {
    throw new Error("loader.swf: `DemonisModernTerrain` sin `maps` ni `root`");
  }
  const terrainSuns = new Map<string, Val>();
  for (const [id, raw] of Object.entries(mt.maps)) {
    if (isObj(raw)) terrainSuns.set(id, raw.suns);
  }

  // `_global.DemonisModernContext1887` (bloque 3619): sus datos de contexto sustituyen también
  // `DemonisModernTerrain.maps[id].suns` de los 152 mapas. Se ejecutan sobre el mismo `_global`.
  const contextBlock = blockWith(blocks, "DemonisModernContext1887");
  const context = contextBlock === null ? [] : topLevelOps(contextBlock);
  const ctxAt = findSequence(context, [
    "_global",
    GET_VARIABLE,
    "DemonisModernContext",
    GET_MEMBER,
    "maps",
  ]);
  let contextSuns = 0;
  if (ctxAt >= 0) {
    global.DemonisModernContext = { maps: Object.create(null) as Obj };
    global.DemonisModernRecette = { metadata: Object.create(null) as Obj };
    runStraight(context, ctxAt, global);
    for (const [id, raw] of Object.entries(mt.maps)) {
      if (isObj(raw) && raw.suns !== terrainSuns.get(id)) contextSuns++;
    }
  }

  // Soles de `DemonisFrigostRecette131026` (su bloque empieza tras el `If` de instalación).
  const recetteBlock = blockWith(blocks, "DemonisFrigostRecette131026");
  let recette: Obj = {};
  if (recetteBlock !== null) {
    const recetteOps = topLevelOps(recetteBlock);
    const firstIf = recetteOps.findIndex((o) => o.code === 0x9d);
    const recetteGlobal = Object.create(null) as Obj;
    const { locals } = runStraight(recetteOps, firstIf + 1, recetteGlobal);
    const patch = recetteGlobal.DemonisFrigostRecette ?? locals.patch;
    if (isObj(patch) && isObj(patch.suns)) recette = patch.suns;
  }

  const maps = new Map<number, ModernLoaderMap>();
  let recetteSuns = 0;
  for (const [id, raw] of Object.entries(mt.maps)) {
    if (!isObj(raw)) throw new Error(`modern-loader: mapa ${id} sin objeto`);
    const mapId = Number(id);
    const g = raw.graphics;
    if (!Array.isArray(g) || g.length !== 595) {
      throw new Error(`modern-loader: mapa ${id} sin 595 celdas en graphics`);
    }
    const graphics = g.map((c, i): [number, number] => {
      if (!Array.isArray(c) || c.length !== 2)
        throw new Error(`modern-loader: mapa ${id} celda ${i}`);
      return [asInt(c[0], "suelo"), asInt(c[1], "objeto")];
    });
    const floors: Record<string, number> = {};
    if (isObj(raw.floors)) {
      for (const [cell, f] of Object.entries(raw.floors)) {
        floors[cell] = asInt(f, `floor ${id}/${cell}`);
      }
    }
    const own = recette[id];
    if (own !== undefined) recetteSuns++;
    const sunsRaw = own ?? raw.suns;
    const suns = Array.isArray(sunsRaw)
      ? sunsRaw.map((s) => asInt(s, `sol ${id}`))
      : [];
    maps.set(mapId, { mapId, graphics, floors, suns });
  }
  return { root: mt.root, maps, recetteSuns, contextSuns };
}
