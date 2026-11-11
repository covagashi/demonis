import fs from "node:fs";
import path from "node:path";

import { beforeAll, describe, expect, it } from "vitest";

import type { PipelinePaths } from "../../src/config";
import { stageTutorials, type TutorialScript } from "../../src/data/tutorials";
import { readJson, requireRc, tmpPaths } from "./helpers";

let paths: PipelinePaths;
let result: { entries: number; code: number };
let scripts: Record<string, TutorialScript>;

beforeAll(async () => {
  requireRc();
  paths = tmpPaths("tutorials");
  result = await stageTutorials(paths);
  scripts = readJson(path.join(paths.out, "data", "tutorials.json"));
});

describe("tutorials (sprint 52, H17)", () => {
  it("converts the 114 tutorial scripts with 0 errors", () => {
    expect(result).toEqual({ entries: 114, code: 0 });
    expect(fs.existsSync(path.join(paths.out, "data", "tutorials.json"))).toBe(
      true,
    );
  });

  it("reads the bouftou roulette (30) as the Flash builds it", () => {
    const t = scripts["30_7001010000"] as TutorialScript;
    expect(t.mapId).toBe(3336);
    expect(t.rootBlocId).toBe(10);
    expect(t.rootExitBlocId).toBe(10000);
    expect(t.canCancel).toBe(false);
    expect(t.blocs[0]).toEqual({
      kind: "action",
      id: 10,
      code: "GFX_ADD_SPRITE",
      params: [-2, 9072, 199, 1, "!LOCALIZEDSTRING314!", -1, -1, -1],
      next: 20,
      keepLastWaiting: false,
    });
    expect(t.blocs[4]).toEqual({
      kind: "waiting",
      id: 50,
      timeout: 400,
      cases: [{ code: "TIMEOUT", params: null, next: 60 }],
    });
    expect(t.blocs[t.blocs.length - 1]).toEqual({
      kind: "action",
      id: 1000,
      code: "END",
      params: [0],
      next: null,
      keepLastWaiting: false,
    });
  });

  it("keeps random next lists and IF blocs (tofu smash, 21)", () => {
    const t = scripts["21_7001010000"] as TutorialScript;
    const ifBloc = t.blocs.find((b) => b.id === 6001);
    expect(ifBloc).toEqual({
      kind: "if",
      id: 6001,
      left: "c",
      operator: "<",
      right: "tofcount",
      ifTrue: [
        701, 702, 703, 704, 705, 706, 707, 708, 700, 51, 52, 53, 54, 55, 56, 57,
        58, 59,
      ],
      ifFalse: [51, 52, 53, 54, 55, 56, 57, 58, 59],
    });
    const centerText = t.blocs.find((b) => b.id === 11);
    expect(centerText).toMatchObject({
      code: "UI_OPEN",
      params: [
        "CenterText",
        { background: true, timer: 3000, text: "!LOCALIZEDSTRING158!" },
      ],
    });
  });
});
