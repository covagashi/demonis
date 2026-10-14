/**
 * Cobertura de los sitios de llamada de los hechizos (sprint 09 T2, equivalente al test 9.6 de
 * los sprites): cada `this.end()`, `x.removeMovieClip()` y `SOMA.playSound()` de un SWF debe
 * acabar en un evento publicado, en un sitio de un frame que no se alcanza o en un sitio
 * huérfano (sprites que no cuelgan de ningún símbolo y acciones de clip). El horneado repite los
 * eventos de cada sitio en cada ciclo, así que los recuentos se hacen sobre sitios, no eventos.
 */
import { allActions } from "../avm1/calls";
import { buildAnim, buildSub, subIds } from "../sprites/build";
import { linearEventSites } from "../sprites/reach";
import type { SwfFile } from "../swf/types";
import { listSpellSymbols } from "./symbols";
import type { SpellWarning } from "./types";

/** Clase de un sitio por su `callKey`. */
export function siteKind(key: string): string {
  if (key === "this.end") return "end";
  if (/(^|\.)removeMovieClip$/.test(key)) return "remove";
  if (key === "SOMA.playSound") return "sound";
  return key;
}

export interface SpellCoverage {
  /** sitios por clase en todo el SWF */
  total: Record<string, number>;
  /** sitios contabilizados (publicados, en frames muertos o huérfanos) por clase */
  accounted: Record<string, number>;
}

function bump(m: Record<string, number>, k: string): void {
  m[k] = (m[k] ?? 0) + 1;
}

export function spellCoverage(swf: SwfFile, rel: string): SpellCoverage {
  const warnings: SpellWarning[] = [];
  const defs = listSpellSymbols(swf, rel, warnings);
  const published = new Set<number>();
  const ids = new Set<string>();
  const subs = new Set<number>();
  const pending: number[] = [];
  const takeModel = (m: {
    analysis: {
      events: readonly { site: string }[];
      deadEventSites: readonly string[];
    };
  }): void => {
    for (const e of m.analysis.events) ids.add(e.site);
    for (const s of m.analysis.deadEventSites) ids.add(s);
  };
  for (const def of defs) {
    const model = buildAnim(swf, rel, def.anim, null, { spell: true });
    published.add(model.flat.timelineId);
    takeModel(model);
    for (const id of subIds(model.flat)) pending.push(id);
  }
  while (pending.length > 0) {
    const id = pending.pop() as number;
    if (subs.has(id)) continue;
    subs.add(id);
    const s = buildSub(swf, rel, id, { spell: true });
    published.add(id);
    takeModel(s);
    for (const sid of subIds(s.flat)) pending.push(sid);
  }

  const total: Record<string, number> = {};
  const accounted: Record<string, number> = {};
  const keyOf = new Map<string, string>();
  // sitios de los frames de sprites y de la raíz (`<id>:<frame>:<cuerpo>:<offset>`)
  const frameSites = (id: number, byFrame: Map<number, Uint8Array[]>): void => {
    for (const [f, bodies] of byFrame) {
      bodies.forEach((body, bi) => {
        for (const c of linearEventSites(body, true)) {
          keyOf.set(`${id}:${f}:${bi}:${c.off}`, siteKind(c.key as string));
        }
      });
    }
  };
  frameSites(0, swf.root.frameActions);
  for (const [id, ch] of swf.characters) {
    if (ch.kind === "sprite") frameSites(id, ch.sprite.frameActions);
  }
  // sitios huérfanos (mismo recorrido que `orphanEventSites`, con la clase de cada uno)
  const orphans = new Map<string, string>();
  const nth = new Map<string, number>();
  for (const blk of allActions(swf)) {
    const w0 = blk.where;
    const k = nth.get(w0) ?? 0;
    nth.set(w0, k + 1);
    const w = k === 0 ? w0 : `${w0}#${k}`;
    const m = /^sprite(\d+)\/f\d+$/.exec(w0);
    if (m && published.has(Number(m[1]))) continue;
    if (/^root\/f\d+$/.test(w0) && published.has(0)) continue;
    for (const c of linearEventSites(blk.body, true)) {
      orphans.set(`${w}:${c.off}`, siteKind(c.key as string));
    }
  }

  // totales: todo sitio de un frame de un sprite publicado, más los huérfanos
  for (const [id, kind] of keyOf) {
    const sid = Number(id.slice(0, id.indexOf(":")));
    if (published.has(sid)) {
      bump(total, kind);
      if (ids.has(id)) bump(accounted, kind);
    }
  }
  for (const kind of orphans.values()) {
    bump(total, kind);
    bump(accounted, kind);
  }
  return { total, accounted };
}
