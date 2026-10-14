/**
 * Tests 9.5 y 9.6 (sprint 10, T2): frames muertos y eventos de los sprites.
 *
 * - 9.5 (informativo): suma de `deadFrames` de todas las animaciones publicadas y lista de las que
 *   tienen más del 50 % de frames muertos.
 * - 9.6 (igualdad exacta): cada llamada `playSound`, `applyEnd` o `applyAnim` del código de un
 *   fichero es un evento publicado, un sitio de un frame muerto o un sitio huérfano (código fuera
 *   de las líneas de tiempo publicadas). La suma por fichero y en total debe igualar el recuento del
 *   censo. Es el mismo cálculo que el test RC del sprint 08, aplicado ahora a las salidas del censo
 *   publicado y con un desglose por tipo de los eventos publicados.
 */
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";

import type { Census } from "../census/types";
import type { PipelinePaths } from "../config";
import { loadCensus } from "../shapes/icon-common";
import { buildAnim, buildSub, subIds } from "../sprites/build";
import { listAnimExports } from "../sprites/flatten";
import {
  type analyzeTimeline,
  EVENT_KEYS,
  orphanEventSites,
} from "../sprites/reach";
import { ROOT_ANIM } from "../sprites/types";
import { parseSwf } from "../swf/parse";

interface TimelineLite {
  frames: number;
  deadFrames: number;
  events?: { type: string }[];
}

interface MetaLite {
  mode: "parts" | "baked";
  anims: Record<string, TimelineLite>;
  subs?: Record<string, TimelineLite>;
}

export interface DeadFramesReport {
  files: number;
  animations: number;
  frames: number;
  deadFrames: number;
  /** animaciones con más del 50 % de frames muertos, `<carpeta>/<anim>` */
  mostlyDead: { anim: string; frames: number; deadFrames: number }[];
  mostlyDeadCount: number;
  /** eventos publicados por tipo, sumados en animaciones y sublíneas */
  publishedEvents: Record<string, number>;
}

const KINDS = ["sprites", "riders", "creatures", "auras"] as const;

/** Recorre las `meta.json.gz` publicadas (sin expandir las pistas). */
export function scanMetas(paths: PipelinePaths): DeadFramesReport {
  const out: DeadFramesReport = {
    files: 0,
    animations: 0,
    frames: 0,
    deadFrames: 0,
    mostlyDead: [],
    mostlyDeadCount: 0,
    publishedEvents: {},
  };
  for (const kind of KINDS) {
    const root = path.join(paths.out, kind);
    if (!fs.existsSync(root)) continue;
    for (const d of fs.readdirSync(root).sort()) {
      const p = path.join(root, d, "meta.json.gz");
      if (!fs.existsSync(p)) continue;
      const meta = JSON.parse(
        gunzipSync(fs.readFileSync(p)).toString("utf8"),
      ) as MetaLite;
      out.files++;
      for (const [name, a] of Object.entries(meta.anims)) {
        out.animations++;
        out.frames += a.frames;
        out.deadFrames += a.deadFrames ?? 0;
        const total = a.frames + (a.deadFrames ?? 0);
        if (total > 0 && (a.deadFrames ?? 0) / total > 0.5) {
          out.mostlyDeadCount++;
          if (out.mostlyDead.length < 50) {
            out.mostlyDead.push({
              anim: `${kind}/${d}/${name}`,
              frames: a.frames,
              deadFrames: a.deadFrames ?? 0,
            });
          }
        }
        for (const e of a.events ?? []) {
          out.publishedEvents[e.type] = (out.publishedEvents[e.type] ?? 0) + 1;
        }
      }
      for (const s of Object.values(meta.subs ?? {})) {
        for (const e of s.events ?? []) {
          out.publishedEvents[e.type] = (out.publishedEvents[e.type] ?? 0) + 1;
        }
      }
    }
  }
  return out;
}

export interface EventAccounting {
  files: number;
  /** llamadas del censo (`playSound`, `applyEnd`, `applyAnim`, también `_global.GAC.*`) */
  census: number;
  /** sitios de eventos publicados, de frames muertos y huérfanos */
  published: number;
  dead: number;
  orphan: number;
  /** ficheros cuya suma no coincide con el censo */
  mismatches: string[];
  seconds: number;
}

/** Cuenta los sitios de eventos de un fichero como el test 9.6 del sprint 08. */
function accountFile(
  paths: PipelinePaths,
  rel: string,
): { published: number; dead: number; orphan: number } {
  const sw = parseSwf(fs.readFileSync(path.join(paths.rc, rel)));
  const publishedSites = new Set<string>();
  const deadSites = new Set<string>();
  const publishedTimelines = new Set<number>();
  const take = (an: ReturnType<typeof analyzeTimeline>): void => {
    for (const e of an.events) {
      if (e.type === "sound" || e.type === "end" || e.type === "anim") {
        publishedSites.add(e.site);
      }
    }
    for (const s of an.deadEventSites) deadSites.add(s);
  };
  const pending: number[] = [];
  const names =
    sw.exports.size === 0
      ? [ROOT_ANIM]
      : listAnimExports(sw).map((e) => e.name);
  const seen = new Set<string>();
  for (const n of names) {
    // `caseCollision`: dos exports que solo se distinguen por mayúsculas no se publican
    if (seen.has(n.toLowerCase())) continue;
    seen.add(n.toLowerCase());
    const a = buildAnim(sw, rel, n, null);
    publishedTimelines.add(a.flat.timelineId);
    take(a.analysis);
    for (const id of subIds(a.flat)) pending.push(id);
  }
  const done = new Set<number>();
  while (pending.length > 0) {
    const id = pending.pop() as number;
    if (done.has(id)) continue;
    done.add(id);
    const s = buildSub(sw, rel, id);
    publishedTimelines.add(id);
    take(s.analysis);
    for (const sid of subIds(s.flat)) pending.push(sid);
  }
  // un sitio publicado en un frame alcanzable no se cuenta otra vez como muerto
  const dead = [...deadSites].filter((s) => !publishedSites.has(s)).length;
  return {
    published: publishedSites.size,
    dead,
    orphan: orphanEventSites(sw, publishedTimelines).length,
  };
}

/** Test 9.6: igualdad exacta con los totales del censo, fichero a fichero. */
export async function eventAccounting(
  paths: PipelinePaths,
  census: Census = loadCensus(paths),
  opts: { limit?: number; log?: (m: string) => void } = {},
): Promise<EventAccounting> {
  const t0 = Date.now();
  let files = census.files.filter(
    (f) =>
      (f.category === "sprite" || f.category === "rider") &&
      f.excluded === undefined,
  );
  if (opts.limit !== undefined) files = files.slice(0, opts.limit);
  const out: EventAccounting = {
    files: files.length,
    census: 0,
    published: 0,
    dead: 0,
    orphan: 0,
    mismatches: [],
    seconds: 0,
  };
  let i = 0;
  for (const f of files) {
    // cede el turno al bucle de eventos (vitest habla con su worker por RPC)
    await new Promise((r) => setImmediate(r));
    const expected = [...EVENT_KEYS].reduce(
      (n, k) => n + (f.calls?.[k] ?? 0),
      0,
    );
    const r = accountFile(paths, f.path);
    out.census += expected;
    out.published += r.published;
    out.dead += r.dead;
    out.orphan += r.orphan;
    const total = r.published + r.dead + r.orphan;
    if (total !== expected) {
      out.mismatches.push(`${f.path}: ${total} != ${expected}`);
    }
    i++;
    if (i % 200 === 0) opts.log?.(`events: ${i}/${files.length} ficheros`);
  }
  out.seconds = Math.round((Date.now() - t0) / 1000);
  return out;
}
