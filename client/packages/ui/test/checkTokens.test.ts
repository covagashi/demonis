import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  checkCssText,
  checkFiles,
  findModuleCss,
} from "../scripts/check-tokens";

const fixtures = join(import.meta.dirname, "fixtures/check-tokens");

describe("check-tokens", () => {
  it("check-tokens: rejects literal colors", () => {
    const violations = checkFiles(findModuleCss([join(fixtures, "bad")]));
    expect(violations.map((v) => [v.line, v.rule, v.match])).toEqual([
      [3, "color", "#fff"],
      [4, "unit", "4px"],
      [8, "color", "rgb("],
      [9, "unit", "1.5rem"],
    ]);
  });

  it("check-tokens: accepts token usage", () => {
    const files = findModuleCss([join(fixtures, "good")]);
    expect(files).toHaveLength(1);
    expect(checkFiles(files)).toEqual([]);
  });

  it("check-tokens: ignores id selectors and url() but not multi-line values", () => {
    const css =
      ".a {\n  background: url(#mask);\n  box-shadow:\n    0 0 0 2px #000;\n}\n";
    expect(
      checkCssText(css, "x.module.css").map((v) => [v.line, v.match]),
    ).toEqual([
      [4, "2px"],
      [4, "#000"],
    ]);
  });
});
