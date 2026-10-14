/**
 * Efectos paramétricos "anclados" (sprint 09 T2): el único uso que hacen de `cellFrom` o `cellTo`
 * es mover un clip a esa celda con `_x = _parent.cellFrom.x; _y = _parent.cellFrom.y` en un
 * script de frame. Se hornea tal cual y el runtime coloca el origen del clip ancla en la celda
 * (`anchor` + `anchorOffset` en el meta). Cualquier otro uso de los parámetros (rotación por
 * `angle`, escala por `level`, dos celdas, desplazamientos, acciones de clip...) no se puede
 * hornear y el efecto pasa a la lista de procedurales (`needsProgram`).
 */
import { allActions } from "../avm1/calls";
import { iterOps, type Pushed } from "../avm1/iter";
import { PARAM_STR } from "../census/classify-spell";
import type { AnimModel } from "../sprites/build";
import { decodeOps, findAnchors, poolsFor } from "../sprites/script";
import type { PlaceRecord, SwfFile } from "../swf/types";

export interface AnchorScan {
  /** `cellFrom`/`cellTo` si el uso de los parámetros es exactamente un ancla */
  anchor?: "cellFrom" | "cellTo";
  /** sprites cuyo script de frame mueve el clip (todos del mismo parámetro) */
  holders: number[];
  /** por qué no es un ancla puro (solo si lee algún parámetro y no lo es) */
  reason?: string;
}

/** Cuántas veces aparece cada cadena de `PARAM_STR` en las acciones del SWF (como el censo). */
export function countParamStrings(swf: SwfFile): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { body } of allActions(swf)) {
    try {
      for (const { name, args } of iterOps(body)) {
        if (name !== "Push") continue;
        for (const a of args as Pushed[]) {
          if (a.t === "str" && PARAM_STR.has(a.v)) {
            counts.set(a.v, (counts.get(a.v) ?? 0) + 1);
          }
        }
      }
    } catch {
      // el censo ignora los cuerpos que no decodifica
    }
  }
  return counts;
}

interface Site {
  holder: number | null;
  param: "cellFrom" | "cellTo";
  axis: "x" | "y";
  inFrameAction: boolean;
}

function scanSites(swf: SwfFile): Site[] {
  const sites: Site[] = [];
  for (const blk of allActions(swf)) {
    let ops: ReturnType<typeof decodeOps>;
    try {
      ops = decodeOps(blk.body);
    } catch {
      continue;
    }
    const found = findAnchors(ops, poolsFor(ops));
    if (found.length === 0) continue;
    const m = /^sprite(\d+)\/f\d+$/.exec(blk.where);
    for (const a of found) {
      sites.push({
        holder: m ? Number(m[1]) : null,
        param: a.param,
        axis: a.axis,
        inFrameAction: m !== null,
      });
    }
  }
  return sites;
}

/** Decide si el uso de los parámetros de un efecto es un ancla puro. */
export function scanAnchors(swf: SwfFile): AnchorScan {
  const counts = countParamStrings(swf);
  if (counts.size === 0) return { holders: [] };
  const sites = scanSites(swf);
  const consumed = new Map<string, number>();
  for (const s of sites)
    consumed.set(s.param, (consumed.get(s.param) ?? 0) + 1);

  const leftover = [...counts]
    .filter(([k, n]) => n > (consumed.get(k) ?? 0))
    .map(([k]) => k)
    .sort();
  if (leftover.length > 0) {
    return {
      holders: [],
      reason: `lee ${leftover.join(", ")} más allá de mover un clip a la celda`,
    };
  }
  const params = new Set(sites.map((s) => s.param));
  if (params.size !== 1) {
    return { holders: [], reason: "ancla a cellFrom y a cellTo a la vez" };
  }
  if (sites.some((s) => !s.inFrameAction || s.holder === null)) {
    return { holders: [], reason: "la asignación está en una acción de clip" };
  }
  const holders = [...new Set(sites.map((s) => s.holder as number))].sort(
    (a, b) => a - b,
  );
  if (holders.length !== 1) {
    return { holders, reason: "mueve más de un clip a la celda" };
  }
  const xs = sites.filter((s) => s.axis === "x").length;
  const ys = sites.filter((s) => s.axis === "y").length;
  if (xs === 0 || xs !== ys) {
    return { holders, reason: "solo asigna uno de los dos ejes" };
  }
  return { anchor: [...params][0] as "cellFrom" | "cellTo", holders };
}

/** Ids de carácter alcanzables desde una línea de tiempo (todos los frames, sin alcanzabilidad). */
export function reachableCharacters(
  swf: SwfFile,
  timelineId: number,
): Set<number> {
  const seen = new Set<number>();
  const visit = (id: number): void => {
    const sprite =
      id === 0
        ? swf.root
        : swf.characters.get(id)?.kind === "sprite"
          ? (swf.characters.get(id) as { sprite: SwfFile["root"] }).sprite
          : undefined;
    if (!sprite) return;
    for (const fr of sprite.frames) {
      for (const rec of fr.values() as IterableIterator<PlaceRecord>) {
        const c = rec.characterId;
        if (c === undefined || seen.has(c)) continue;
        seen.add(c);
        visit(c);
      }
    }
  };
  visit(timelineId);
  return seen;
}

export type AnchorOffset =
  | { kind: "none" }
  | { kind: "ok"; offset: [number, number] }
  | { kind: "bad"; why: string };

const r3 = (v: number): number => Math.round(v * 1000) / 1000;

/**
 * Dónde queda, en las coordenadas del símbolo horneado, el origen del clip ancla `holder`.
 * `none` si el símbolo no lo contiene.
 */
export function anchorOffsetIn(
  swf: SwfFile,
  model: AnimModel,
  holder: number,
): AnchorOffset {
  if (model.flat.timelineId === holder) {
    return {
      kind: "ok",
      offset: [r3(model.root.m[4]), r3(model.root.m[5])],
    };
  }
  const found: [number, number][] = [];
  for (const fr of model.flat.frames) {
    for (const p of fr) {
      if (p.charId !== holder) continue;
      if (p.d.includes(".")) {
        return { kind: "bad", why: `el clip ancla está anidado (${p.d})` };
      }
      found.push([r3(p.m[4]), r3(p.m[5])]);
    }
  }
  if (found.length === 0) {
    const reach = reachableCharacters(swf, model.flat.timelineId);
    return reach.has(holder)
      ? { kind: "bad", why: "el clip ancla solo aparece anidado" }
      : { kind: "none" };
  }
  const first = found[0] as [number, number];
  if (found.some((o) => o[0] !== first[0] || o[1] !== first[1])) {
    return { kind: "bad", why: "el clip ancla cambia de posición" };
  }
  return { kind: "ok", offset: first };
}
