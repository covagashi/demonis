import fs from "node:fs";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import { allActions, callKey, calls } from "../../src/avm1/calls";
import { iterOps, type Pushed } from "../../src/avm1/iter";
import type { Census, CensusFile } from "../../src/census/types";
import { spellCoverage } from "../../src/spells/coverage";
import { validateSpellMeta } from "../../src/spells/schema";
import {
  isAlias,
  SPELL_META_FILE,
  type SpellMeta,
  type SpellSymbol,
} from "../../src/spells/types";
import { parseSwf } from "../../src/swf/parse";
import { base, readJson } from "./helpers";

/** Cede el turno: vitest se comunica con su worker por RPC y los recorridos largos lo bloquean. */
const tick = (): Promise<void> => new Promise((r) => setImmediate(r));

let census: Census;
let spells: CensusFile[];

const dirOf = (f: CensusFile): string =>
  path.join(base.out, "spells", path.basename(f.path, ".swf"));
const clsOf = (f: CensusFile): string => (f.spell as { cls: string }).cls;
const metaOf = (f: CensusFile): SpellMeta =>
  readJson<SpellMeta>(path.join(dirOf(f), SPELL_META_FILE));

beforeAll(() => {
  if (!fs.existsSync(path.join(base.out, "spells"))) {
    throw new Error("falta assets-out/spells: ejecuta `pnpm pipeline spells`");
  }
  census = readJson<Census>(path.join(base.build, "census.json"));
  spells = census.files.filter(
    (f) => f.category === "spell" && f.spell !== undefined,
  );
});

describe("spells bake", () => {
  it("309 timeline, 33 parametric and 2 noAs effects have a meta", async () => {
    const want: Record<string, number> = {
      timeline: 309,
      parametric: 33,
      noAs: 2,
    };
    const got: Record<string, number> = {};
    const bad: string[] = [];
    for (const f of spells) {
      const cls = clsOf(f);
      if (cls === "procedural") continue;
      await tick();
      const dir = dirOf(f);
      const p = path.join(dir, SPELL_META_FILE);
      if (!fs.existsSync(p)) {
        bad.push(`${f.path}: falta ${SPELL_META_FILE}`);
        continue;
      }
      const meta = readJson<SpellMeta>(p);
      // las texturas citadas existen en los atlas
      const frames = new Set<string>();
      for (const a of meta.atlases) {
        const sheet = readJson<{ frames: Record<string, unknown> }>(
          path.join(dir, a),
        );
        for (const n of Object.keys(sheet.frames)) frames.add(n);
      }
      const v = validateSpellMeta(meta, frames);
      if (!v.ok) {
        bad.push(`${f.path}: ${v.errors.slice(0, 2).join("; ")}`);
        continue;
      }
      if (meta.cls !== cls) bad.push(`${f.path}: cls ${meta.cls} != ${cls}`);
      if (meta.sourceSha1 !== f.sha1)
        bad.push(`${f.path}: sourceSha1 distinto del censo`);
      // T5: también llevan programa los horneados aproximados (`special` o `randomized`)
      if (
        meta.needsProgram &&
        cls !== "parametric" &&
        !meta.special &&
        !meta.randomized
      )
        bad.push(`${f.path}: needsProgram en un ${cls} no aproximado`);
      got[cls] = (got[cls] ?? 0) + 1;
    }
    expect(bad).toEqual([]);
    expect(got).toEqual(want);
    const index = readJson<Record<string, { cls: string; symbols: string[] }>>(
      path.join(base.out, "spells", "index.json"),
    );
    for (const f of spells) {
      if (clsOf(f) === "procedural") continue;
      const e = index[path.basename(f.path, ".swf")];
      expect(e?.cls, f.path).toBe(clsOf(f));
    }
  });

  it("1009.swf is parametric anchored at cellFrom with sound poupee_vodoo2 at f84 and f120, end at f207 and remove at f309", () => {
    const meta = readJson<SpellMeta>(
      path.join(base.out, "spells", "1009", SPELL_META_FILE),
    );
    expect(meta.cls).toBe("parametric");
    expect(meta.params).toEqual(["cellFrom"]);
    expect(meta.anchor).toBe("cellFrom");
    expect(meta.needsProgram).toBeUndefined();
    const root = meta.symbols.root as SpellSymbol;
    expect(isAlias(root)).toBe(false);
    const sounds = root.events.filter((e) => e.type === "sound");
    expect(
      sounds
        .filter((e) => e.type === "sound" && e.id === "poupee_vodoo2")
        .map((e) => e.f),
    ).toEqual([84, 120]);
    expect(root.events.filter((e) => e.type === "end").map((e) => e.f)).toEqual(
      [207],
    );
    expect(
      root.events.filter((e) => e.type === "remove").map((e) => e.f),
    ).toEqual([309]);
    // el clip ancla se coloca en (0,6; 0) respecto del origen del símbolo
    expect(root.anchorOffset).toEqual([0.6, 0]);
    // la grabación acaba en el borrado del efecto
    expect(root.frames).toBe(310);
    expect(root.loopFrom).toBeNull();
    expect(root.bakedFrames).toHaveLength(root.frames);
  });

  it("207 timeline effects export exactly shoot, move, duplicate and effect", async () => {
    const want = ["duplicate", "effect", "move", "shoot"];
    let n = 0;
    const odd: string[] = [];
    for (const f of spells) {
      if (clsOf(f) !== "timeline") continue;
      await tick();
      const sw = parseSwf(fs.readFileSync(path.join(base.rc, f.path)));
      const exp = [...sw.exports.keys()].sort();
      if (exp.length === want.length && exp.every((e, i) => e === want[i])) {
        n += 1;
        // la meta lleva la raíz y los cuatro símbolos (como alias si repiten contenido)
        const meta = metaOf(f);
        expect(Object.keys(meta.symbols).sort(), f.path).toEqual([
          "duplicate",
          "effect",
          "move",
          "root",
          "shoot",
        ]);
      } else if (exp.length > 0) {
        odd.push(`${f.path}: ${exp.join(",")}`);
      }
    }
    expect(n).toBe(207);
    // el resto de los timeline con exports son casos sueltos que no entran en la cuenta
    expect(odd.length).toBeLessThan(40);
  });

  it("end events total 138 and remove events total 406 across all effects", async () => {
    // Recuentos de sitios de llamada de todos los efectos (los procedurales por sus llamadas, el
    // resto por la cobertura del análisis: publicados, en frames muertos o huérfanos).
    const total: Record<string, number> = {};
    const accounted: Record<string, number> = {};
    const lost: string[] = [];
    let endStrings = 0;
    let endStringFiles = 0;
    let endFiles = 0;
    let removeFiles = 0;
    for (const f of spells) {
      await tick();
      const sw = parseSwf(fs.readFileSync(path.join(base.rc, f.path)));
      // cadenas `end` en las acciones (el 138 del sprint y de A §6.2 son estas: 131 llamadas
      // `this.end()` y 7 usos de una variable `end` en 202, 302 y 507)
      let strs = 0;
      let hasEnd = false;
      let hasRemove = false;
      for (const { body } of allActions(sw)) {
        for (const { name, args } of iterOps(body)) {
          if (name !== "Push") continue;
          for (const a of args as Pushed[]) {
            if (a.t === "str" && a.v === "end") strs += 1;
          }
        }
        for (const rec of calls(body)) {
          const k = callKey(rec);
          if (k === "this.end") hasEnd = true;
          if (k !== null && /(^|\.)removeMovieClip$/.test(k)) hasRemove = true;
        }
      }
      endStrings += strs;
      if (strs > 0) endStringFiles += 1;
      if (hasEnd) endFiles += 1;
      if (hasRemove) removeFiles += 1;

      if (clsOf(f) === "procedural") {
        for (const [k, n] of Object.entries(f.calls ?? {})) {
          const kind =
            k === "this.end"
              ? "end"
              : /(^|\.)removeMovieClip$/.test(k)
                ? "remove"
                : null;
          if (kind) {
            total[kind] = (total[kind] ?? 0) + n;
            accounted[kind] = (accounted[kind] ?? 0) + n;
          }
        }
        continue;
      }
      const cov = spellCoverage(sw, f.path);
      for (const kind of ["end", "remove"] as const) {
        total[kind] = (total[kind] ?? 0) + (cov.total[kind] ?? 0);
        accounted[kind] = (accounted[kind] ?? 0) + (cov.accounted[kind] ?? 0);
      }
      for (const kind of Object.keys(cov.total)) {
        if ((cov.total[kind] ?? 0) !== (cov.accounted[kind] ?? 0)) {
          lost.push(
            `${f.path} ${kind}: ${cov.accounted[kind] ?? 0}/${cov.total[kind]}`,
          );
        }
      }
    }
    expect(lost).toEqual([]);
    expect(endStrings).toBe(138);
    expect(endStringFiles).toBe(116);
    // 131 llamadas `this.end()` (más una `this._end()` mal escrita que no es un evento)
    expect(total.end).toBe(131);
    expect(accounted.end).toBe(131);
    expect(endFiles).toBe(115);
    expect(total.remove).toBe(406);
    expect(accounted.remove).toBe(406);
    expect(removeFiles).toBe(274);
  });
});
