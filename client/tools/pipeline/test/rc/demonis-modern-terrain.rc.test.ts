import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { mapResources } from "../../src/shapes/demonis-modern-terrain";
import { loadDmp, readDmpEntry, readDmpIndex } from "../../src/shapes/dmp";
import {
  type ModernLoaderCatalog,
  readModernLoader,
} from "../../src/shapes/modern-loader";
import { base } from "./helpers";

/**
 * Catálogo de `loader.swf` y bancos reales de Demonis (sprint 29, T13). Sin RC se salta.
 */

const LOADER = path.join(base.rc, "loader.swf");
const PACKS = path.join(base.rc, "clips", "gfx", "modern-packs");

let cached: ModernLoaderCatalog | null = null;
const catalog = (): ModernLoaderCatalog => {
  cached ??= readModernLoader(fs.readFileSync(LOADER));
  return cached;
};

describe.skipIf(!fs.existsSync(LOADER) || !fs.existsSync(PACKS))(
  "demonis modern terrain (real loader and banks)",
  () => {
    it("the loader draws 152 maps with their own decor; INDEX.json lists 1.685 banks", () => {
      const cat = catalog();
      expect(cat.root).toBe("clips/gfx/modern-native/");
      expect(cat.maps.size).toBe(152);
      expect(cat.contextSuns).toBe(152);
      expect(cat.recetteSuns).toBe(81);
      expect(Object.keys(readDmpIndex(PACKS).maps)).toHaveLength(1685);
      for (const id of cat.maps.keys()) {
        expect(readDmpIndex(PACKS).maps[String(id)]).toBeDefined();
      }
    });

    it("20605: suns of DemonisFrigostRecette and every graphics number in its bank", () => {
      const m = catalog().maps.get(20605);
      expect(m?.suns).toEqual([7, 289, 348, 570]);
      expect(m?.graphics[0]).toEqual([1, 1000]);
      const bank = loadDmp(PACKS, readDmpIndex(PACKS), 20605);
      expect(bank.entries.size).toBe(272);
      const res = m ? mapResources(m) : { ground: [], object: [] };
      expect(res.ground).toHaveLength(211);
      expect(res.object).toHaveLength(59);
      for (const n of res.ground)
        expect(bank.entries.has(`g/${n}.swf`)).toBe(true);
      for (const n of res.object)
        expect(bank.entries.has(`o/${n}.swf`)).toBe(true);
      const fg = readDmpEntry(bank, "foreground.swf");
      expect(fg?.subarray(0, 3).toString("ascii")).toBe("FWS");
    });
  },
);
