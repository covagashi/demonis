import fs from "node:fs";
import path from "node:path";

import { evaluateData } from "../avm1/eval";
import type { PipelinePaths } from "../config";
import { parseSwf } from "../swf/parse";
import { ensureDir } from "../util/fs";
import { stableStringify } from "../util/json";

/**
 * Etapa `tutorials` (sprint 52, H17): guiones que abre `TC<id>|<versión>`
 * (`server/game/src/other/Action.kt:1299-1338`, `dofus/aks/Tutorial.as:39-46`). Cada
 * `data/tutorials/<id>_<versión>.swf` es un SWF de datos que asigna sobre `this` `mapID`,
 * `rootBlocID`, `rootExitBlocID`, `canCancel` y `actions`, una lista de bloques que lee
 * `dofus/datacenter/Tutorial.as:28-80`:
 *
 * - `[0, id, código, parámetros, siguiente, conservarEspera]`: acción (`TutorialAction.as`).
 * - `[1, id, timeout, [[caso, parámetros, siguiente], ...]]`: espera (`TutorialWaiting.as`).
 * - `[2, id, izquierda, operador, derecha, siVerdad, siFalso]`: condición (`TutorialIf.as`).
 *
 * `siguiente` es un id o una lista de ids (el Flash elige uno al azar, `TutorialManager.as:493-505`).
 * Salida: `assets-out/data/tutorials.json`, `{ "<id>_<versión>": TutorialScript }`. Los textos
 * `!LOCALIZEDSTRING<n>!` se quedan tal cual: los resuelve el cliente con el lang `scripts` (`SCR`).
 */

export type TutorialNext = number | number[] | null;

export type TutorialBloc =
  | {
      kind: "action";
      id: number;
      code: string;
      params: unknown[];
      next: TutorialNext;
      keepLastWaiting: boolean;
    }
  | {
      kind: "waiting";
      id: number;
      timeout: number;
      cases: { code: string; params: unknown[] | null; next: TutorialNext }[];
    }
  | {
      kind: "if";
      id: number;
      left: unknown;
      operator: string;
      right: unknown;
      ifTrue: TutorialNext;
      ifFalse: TutorialNext;
    };

export interface TutorialScript {
  mapId: number | null;
  rootBlocId: number;
  rootExitBlocId: number | null;
  canCancel: boolean;
  blocs: TutorialBloc[];
}

/** `new Array()` sale del evaluador como diccionario `{ "0": ..., "1": ... }`. */
function list(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (v === null || typeof v !== "object") return [];
  return Object.entries(v as Record<string, unknown>)
    .filter(([k]) => /^\d+$/u.test(k))
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([, x]) => x);
}

function num(v: unknown, what: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new Error(
      `${what}: se esperaba un número, llegó ${JSON.stringify(v)}`,
    );
  }
  return v;
}

function next(v: unknown): TutorialNext {
  if (typeof v === "number") return v;
  if (v === null || v === undefined) return null;
  const items = list(v);
  return items.length === 0 ? null : items.map((x) => num(x, "siguiente"));
}

/** Parámetros con las listas anidadas normalizadas (los objetos se quedan como diccionario). */
function params(v: unknown): unknown[] {
  return list(v).map(deep);
}

function deep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(deep);
  if (v !== null && typeof v === "object") {
    const o = v as Record<string, unknown>;
    const keys = Object.keys(o);
    if (keys.length > 0 && keys.every((k) => /^\d+$/u.test(k))) {
      return list(o).map(deep);
    }
    return Object.fromEntries(keys.map((k) => [k, deep(o[k])]));
  }
  return v;
}

function readBloc(raw: unknown): TutorialBloc {
  const b = list(raw);
  const type = num(b[0], "tipo de bloque");
  const id = num(b[1], "id de bloque");
  switch (type) {
    case 0:
      return {
        kind: "action",
        id,
        code: String(b[2]),
        params: params(b[3]),
        next: next(b[4]),
        keepLastWaiting: b[5] === true,
      };
    case 1:
      return {
        kind: "waiting",
        id,
        timeout: typeof b[2] === "number" ? b[2] : 0,
        cases: list(b[3]).map((c) => {
          const cs = list(c);
          return {
            code: String(cs[0]),
            params:
              cs[1] === null || cs[1] === undefined ? null : params(cs[1]),
            next: next(cs[2]),
          };
        }),
      };
    case 2:
      return {
        kind: "if",
        id,
        left: b[2],
        operator: String(b[3]),
        right: b[4],
        ifTrue: next(b[5]),
        ifFalse: next(b[6]),
      };
    default:
      throw new Error(`bloque ${id}: tipo ${type} desconocido`);
  }
}

export function readTutorial(raw: Buffer): TutorialScript {
  const { globals } = evaluateData(parseSwf(raw), { thisIsGlobals: true });
  const g = globals as Record<string, unknown>;
  return {
    mapId: typeof g.mapID === "number" ? g.mapID : null,
    rootBlocId: num(g.rootBlocID, "rootBlocID"),
    rootExitBlocId:
      typeof g.rootExitBlocID === "number" ? g.rootExitBlocID : null,
    // `Tutorial.as:16`: sin `canCancel` se puede cancelar.
    canCancel: g.canCancel !== false,
    blocs: list(g.actions).map(readBloc),
  };
}

export async function stageTutorials(
  paths: PipelinePaths,
): Promise<{ entries: number; code: number }> {
  const dir = path.join(paths.rc, "data", "tutorials");
  if (!fs.existsSync(dir)) {
    console.error(`tutorials: no existe ${dir}`);
    return { entries: 0, code: 1 };
  }
  const out: Record<string, TutorialScript> = {};
  const errors: string[] = [];
  for (const name of fs.readdirSync(dir).sort()) {
    if (!name.endsWith(".swf")) continue;
    const key = name.slice(0, -".swf".length);
    try {
      out[key] = readTutorial(fs.readFileSync(path.join(dir, name)));
    } catch (e) {
      errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  for (const e of errors) console.error(`tutorials: ${e}`);
  const target = path.join(paths.out, "data");
  ensureDir(target);
  fs.writeFileSync(path.join(target, "tutorials.json"), stableStringify(out));
  console.log(
    `tutorials: ${Object.keys(out).length} guiones, ${errors.length} errores`,
  );
  return { entries: Object.keys(out).length, code: errors.length > 0 ? 1 : 0 };
}
