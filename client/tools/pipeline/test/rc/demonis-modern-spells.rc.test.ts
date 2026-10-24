import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import type { AsObject } from "../../src/avm1/interp";
import {
  type LoaderCatalog,
  MODERN_CLASS_IDS,
  readLoaderCatalog,
} from "../../src/data/demonis-modern-spells";
import { base, readJson } from "./helpers";

/**
 * Paridad del catálogo moderno de `loader.swf` con la BD del servidor (sprint 28, T4). La BD no se
 * consulta aquí: `test/fixtures/modern-spell-ids.json` la exporta
 * `tools/bot/scripts/export-modern-spell-ids.ts`. Sin RC (o sin el lang de `data-lang`) se salta.
 */

const LOADER = path.join(base.rc, "loader.swf");
const EFFECTS = path.join(base.out, "lang", "es", "effects.json");
const FIXTURE = path.join(
  import.meta.dirname,
  "..",
  "fixtures",
  "modern-spell-ids.json",
);

interface FixtureRow {
  demonisSpellId: number;
  classId: number;
  name: string;
  legacySpellId: number | null;
  position: number | null;
}

const fixture = readJson<{ spells: FixtureRow[] }>(FIXTURE).spells;

let cached: LoaderCatalog | null = null;
function loaderCatalog(): LoaderCatalog {
  if (cached === null) {
    const effects = readJson<{ E: AsObject }>(EFFECTS).E;
    cached = readLoaderCatalog(fs.readFileSync(LOADER), effects);
  }
  return cached;
}

describe.skipIf(!fs.existsSync(LOADER) || !fs.existsSync(EFFECTS))(
  "demonis modern spells",
  () => {
    it("covers the 154 spell ids of the database", () => {
      const { catalog, errors } = loaderCatalog();
      expect(errors).toEqual([]);
      expect(fixture).toHaveLength(154);
      // el catálogo usa el id del cliente (`legacy_spell_id`, el de `SL`)
      const ids = fixture.map((r) => r.legacySpellId);
      expect(ids.every((id) => id !== null)).toBe(true);
      expect(Object.keys(catalog.spells).map(Number).sort()).toEqual(
        (ids as number[]).sort(),
      );
      expect(new Set(fixture.map((r) => r.demonisSpellId)).size).toBe(154);
    });

    it("every modern class has 22 spells", () => {
      const { catalog } = loaderCatalog();
      expect(Object.keys(catalog.classes).map(Number)).toEqual([
        ...MODERN_CLASS_IDS,
      ]);
      for (const classId of MODERN_CLASS_IDS) {
        const cls = catalog.classes[String(classId)];
        expect(cls?.spells).toHaveLength(22);
        for (const id of cls?.spells ?? []) {
          const spell = catalog.spells[String(id)];
          expect(spell?.classId).toBe(classId);
          expect(spell?.ranks.length).toBeGreaterThan(0);
        }
        const fromDb = fixture
          .filter((r) => r.classId === classId)
          .map((r) => r.legacySpellId);
        expect([...(cls?.spells ?? [])].sort()).toEqual(
          (fromDb as number[]).sort(),
        );
      }
    });

    it("names match the database", () => {
      const { catalog } = loaderCatalog();
      const mismatches = fixture
        .map((r) => ({
          id: r.legacySpellId,
          db: r.name,
          loader: catalog.spells[String(r.legacySpellId)]?.name,
        }))
        .filter((m) => m.db !== m.loader);
      expect(mismatches).toEqual([]);
    });
  },
);
