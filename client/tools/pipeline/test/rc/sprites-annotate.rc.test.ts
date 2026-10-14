import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import type { Census } from "../../src/census/types";
import { annotateTimeline } from "../../src/sprites/annotate";
import { buildAnim, buildSub, subIds } from "../../src/sprites/build";
import { flattenAnim, listAnimExports } from "../../src/sprites/flatten";
import {
  analyzeTimeline,
  EVENT_KEYS,
  orphanEventSites,
} from "../../src/sprites/reach";
import { ROOT_ANIM } from "../../src/sprites/types";
import { parseSwf } from "../../src/swf/parse";
import { base, readJson, requireRc } from "./helpers";

function load(file: string) {
  requireRc();
  return parseSwf(
    fs.readFileSync(path.join(base.rc, "clips", "sprites", file)),
  );
}

describe("sprites annotate", () => {
  it("10.swf staticR has 7 reachable frames and 14 dead", () => {
    const sw = load("10.swf");
    const fl = flattenAnim(sw, "staticR");
    const an = analyzeTimeline(sw, fl, {
      parentIsExport: fl.parentIsExport,
      file: "clips/sprites/10.swf",
    });
    expect(an.frames).toBe(7);
    expect(an.deadFrames).toBe(14);
    expect(an.loops).toEqual({ static: 6 });
    // el script del frame 0 es condicional (lastAnimation) y el 6 hace stop
    expect(an.events).toMatchObject([
      {
        f: 0,
        type: "anim",
        name: "anim18end",
        cond: [{ k: "lastAnim", eq: "anim18" }],
      },
      {
        f: 0,
        type: "goto",
        frame: 6,
        label: "static",
        play: false,
        cond: [{ k: "lastAnim", eq: "anim18", not: true }],
      },
      { f: 6, type: "stop" },
    ]);
  });

  it("10.swf anim0R events are sound attak_m f9, sound punch f15, end f15, anim static f48", () => {
    const sw = load("10.swf");
    const fl = flattenAnim(sw, "anim0R");
    const an = analyzeTimeline(sw, fl, {
      parentIsExport: fl.parentIsExport,
      file: "clips/sprites/10.swf",
    });
    expect(an.frames).toBe(49);
    expect(an.next).toBe("static");
    expect(
      an.events.map((e) => {
        const { site: _s, ...rest } = e;
        return rest;
      }),
    ).toEqual([
      { f: 9, type: "sound", id: "attak_m" },
      { f: 15, type: "sound", id: "punch" },
      { f: 15, type: "end" },
      { f: 48, type: "anim", name: "static" },
    ]);
  });

  it("10.swf piece 79 is zone 2 and piece 80 has no zone", () => {
    const sw = load("10.swf");
    const fl = flattenAnim(sw, "staticR");
    const ann = annotateTimeline(sw, fl, "clips/sprites/10.swf");
    const at = (d: string) => {
      const p = fl.frames[0]?.find((q) => q.d === d);
      return p ? ann.byInstance.get(`${p.d}#${p.inst}`) : undefined;
    };
    expect(at("5.1")).toEqual({ zone: 2, zoneSource: "self" });
    expect(at("5.3")?.zone).toBeUndefined();
    // los huecos de la capa 2, el sombrero 1, la mascota 3 (fix) y el escudo 4
    expect(at("3")?.hole).toEqual({ accessorySlot: 2, side: "R" });
    expect(at("85")?.hole).toEqual({ accessorySlot: 1, side: "R" });
    expect(at("101")?.hole).toEqual({ accessorySlot: 3, side: "R", fix: true });
    expect(at("99")?.hole).toEqual({ accessorySlot: 4, side: "R" });
  });

  it("10.swf hat slot hides R_Tete only where the instance exists", () => {
    // 10.swf: no hay R_Tete -> sin `hide` y con aviso
    const sw10 = load("10.swf");
    const a10 = buildAnim(sw10, "clips/sprites/10.swf", "staticR", null);
    const hat = [...a10.annotations.byInstance.values()].find(
      (a) => a.hole?.accessorySlot === 1,
    );
    expect(hat?.hole?.hide).toBeUndefined();
    expect(
      a10.annotations.warnings.some((w) => w.code === "hideTargetMissing"),
    ).toBe(true);
    // 80.swf: las cabezas (L_Tete, S_tete...) son subs de 2 frames -> el hueco publica `hide`
    const sw80 = load("80.swf");
    let hidden = 0;
    for (const e of listAnimExports(sw80)) {
      const a = buildAnim(sw80, "clips/sprites/80.swf", e.name, e);
      for (const fr of a.flat.frames) {
        for (const p of fr) {
          const ann = a.annotations.byInstance.get(`${p.d}#${p.inst}`);
          if (ann?.hole?.hide) {
            expect(ann.hole.hide).toMatch(/_tete$/i);
            hidden++;
          }
        }
      }
      if (hidden > 0) break;
    }
    expect(hidden).toBeGreaterThan(0);
    // 100.swf: R_Tete tiene 1 frame -> no es destino de `hide`
    const sw100 = load("100.swf");
    for (const e of listAnimExports(sw100).slice(0, 12)) {
      const a = buildAnim(sw100, "clips/sprites/100.swf", e.name, e);
      for (const ann of a.annotations.byInstance.values()) {
        expect(ann.hole?.hide).toBeUndefined();
      }
    }
  }, 120000);

  it("event totals match census calls", async () => {
    requireRc();
    const census = readJson<Census>(path.join(base.build, "census.json"));
    const files = census.files.filter(
      (f) =>
        (f.category === "sprite" || f.category === "rider") &&
        f.excluded === undefined,
    );
    expect(files.length).toBeGreaterThan(1300);
    const bad: string[] = [];
    for (const f of files) {
      // cede el turno al bucle de eventos: vitest se comunica con su worker por RPC
      await new Promise((r) => setImmediate(r));
      const sw = parseSwf(fs.readFileSync(path.join(base.rc, f.path)));
      const sites = new Set<string>();
      const published = new Set<number>();
      const take = (an: ReturnType<typeof analyzeTimeline>) => {
        for (const e of an.events) {
          if (e.type === "sound" || e.type === "end" || e.type === "anim")
            sites.add(e.site);
        }
        for (const s of an.deadEventSites) sites.add(s);
      };
      const pending: number[] = [];
      const names =
        sw.exports.size === 0
          ? [ROOT_ANIM]
          : listAnimExports(sw).map((e) => e.name);
      const seenNames = new Set<string>();
      for (const n of names) {
        if (seenNames.has(n.toLowerCase())) continue; // caseCollision: no se publica
        seenNames.add(n.toLowerCase());
        const a = buildAnim(sw, f.path, n, null);
        published.add(a.flat.timelineId);
        take(a.analysis);
        for (const id of subIds(a.flat)) pending.push(id);
      }
      const doneSubs = new Set<number>();
      while (pending.length > 0) {
        const id = pending.pop() as number;
        if (doneSubs.has(id)) continue;
        doneSubs.add(id);
        const s = buildSub(sw, f.path, id);
        published.add(id);
        take(s.analysis);
        for (const sid of subIds(s.flat)) pending.push(sid);
      }
      const total = sites.size + orphanEventSites(sw, published).length;
      const expected = [...EVENT_KEYS].reduce(
        (n, k) => n + (f.calls?.[k] ?? 0),
        0,
      );
      if (total !== expected) bad.push(`${f.path}: ${total} != ${expected}`);
    }
    expect(bad.slice(0, 20)).toEqual([]);
  }, 1800000);
});
