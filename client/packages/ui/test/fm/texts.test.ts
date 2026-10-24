import { FM_TEXTS } from "@dc/game-core";
import { describe, expect, it } from "vitest";

import es from "../../src/i18n/es.json";

describe("fm texts", () => {
  it("fm texts: FM_TEXTS of game-core matches the fm.* keys of es.json", () => {
    const dictionary = es as Record<string, string>;
    const fmKeys = Object.keys(dictionary)
      .filter((k) => k.startsWith("fm."))
      .sort();
    expect(Object.keys(FM_TEXTS).sort()).toEqual(fmKeys);
    for (const key of fmKeys) expect(FM_TEXTS[key]).toBe(dictionary[key]);
  });
});
