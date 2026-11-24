import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { ROOT } from "../../src/config";
import {
  AchievementLocalizer,
  defaultCatalogFile,
  readCatalog,
  readLangNames,
} from "../../src/data/achievements-i18n";
import { detectFrench } from "../../src/i18n/french";
import { buildDictionary, loadExceptions } from "../../src/i18n/inventory";
import { base } from "./helpers";

/**
 * Sprint 63, T8: todos los textos del catálogo de logros de Demonis (1.14.8, `02-game/achievements`)
 * y del que sirve el game (`server/game/achievements`) tienen traducción, y ninguna traducción lleva
 * francés. Si falla, `pnpm pipeline demonis-achievements-texts` deja lo pendiente en
 * `assets-out/_build/i18n-missing/demonis-achievements.json`.
 */
describe("logros en español (sprint 63, T8)", () => {
  const langRoot = path.join(base.out, "lang");
  const catalog = readCatalog(defaultCatalogFile());
  const loc = new AchievementLocalizer(catalog, readLangNames(langRoot));
  const out = loc.build();

  it("every text of the 1.14.8 catalog is translated", () => {
    expect(catalog.length).toBeGreaterThanOrEqual(327);
    expect(
      Object.fromEntries([...loc.missing].map(([k, v]) => [k, [...v]])),
    ).toEqual({});
  });

  it("no translation is French", () => {
    const dictionary = buildDictionary(langRoot);
    const exceptions = loadExceptions();
    const french = [
      ...Object.values(out.categories),
      ...Object.values(out.texts),
    ].flatMap((es) =>
      es
        .split("\n")
        .filter((line) => detectFrench(line, dictionary, exceptions) !== null),
    );
    expect(french).toEqual([]);
  });

  it("the catalog the game serves is covered", () => {
    const served = path.resolve(
      ROOT,
      "../server/game/achievements/catalog.json",
    );
    if (!fs.existsSync(served)) return;
    const pending: string[] = [];
    for (const e of readCatalog(served)) {
      if (out.categories[e.category] === undefined) pending.push(e.category);
      for (const s of [
        e.name,
        e.description,
        ...e.objectives.map((o) => o.label),
      ]) {
        if (out.texts[s.trim()] === undefined) pending.push(s);
      }
    }
    expect(pending).toEqual([]);
  });
});
