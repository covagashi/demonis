import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  buildDictionary,
  loadExceptions,
  scanJsonTree,
  scanLang,
} from "../../src/i18n/inventory";
import { base } from "./helpers";

/**
 * Sprint 46, T5: ninguna salida de `OUT/demonis` (lo que se publica en `assets-web/demonis`) ni del
 * lang `es` lleva texto que el detector de la T1 marque como francés, salvo las excepciones de
 * `tools/pipeline/i18n/french-exceptions.json`. Si falla, `pnpm pipeline textos-frances` da la lista.
 */
describe("guardia de francés (sprint 46, T5)", () => {
  const exceptions = loadExceptions();
  const show = (f: { file: string; where: string; text: string }[]) =>
    f.slice(0, 20).map((x) => `${x.file} ${x.where}: ${x.text.slice(0, 100)}`);

  it("OUT/demonis sin francés", () => {
    const found = scanJsonTree(
      path.join(base.out, "demonis"),
      base.out,
      buildDictionary(path.join(base.out, "lang")),
      exceptions,
      "demonis",
    );
    expect(show(found)).toEqual([]);
  });

  it("lang es sin francés", () => {
    const found = scanLang(
      path.join(base.out, "lang", "es"),
      base.out,
      exceptions,
    );
    expect(show(found)).toEqual([]);
  });
});
