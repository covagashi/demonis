import { describe, expect, it } from "vitest";

import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { craftXp, jobLevelForSlots } from "../../src/rules/jobCraft";
import { harvestXp } from "../../src/rules/jobHarvest";
import {
  selectJobDetail,
  selectJobsOverview,
} from "../../src/selectors/jobSheet";
import { feed, worldState } from "../helpers";

const lang: LangData = {
  jobs: {
    J: {
      "11": { g: 10, n: "Forjador de Espadas", s: 0 },
      "24": { g: 13, n: "Minero", s: 0 },
      "44": { g: 24, n: "Forjamago de Espadas", s: 11 },
    },
  },
  skills: {
    SK: {
      "17": { d: "Recolectar", i: 312, io: 17, j: 24 },
      "18": { d: "Recolectar", i: 441, io: 18, j: 24 },
      "20": { d: "Forjar una espada", io: 12, j: 11, cl: [44, 46, 999] },
    },
  },
  interactiveobjects: {
    IO: {
      d: {
        "12": { n: "Yunque" },
        "17": { n: "Hierro" },
        "18": { n: "Piedra de cobre" },
      },
    },
  },
  items: {
    I: {
      u: {
        "312": { n: "Hierro", l: 1, t: 39, g: 24 },
        "441": { n: "Cobre", l: 10, t: 39, g: 108 },
        "303": { n: "Madera de fresno", l: 1 },
        "473": { n: "Madera de castaño", l: 10 },
        "44": { n: "Potente Espada de Maderucha", l: 7 },
        "46": { n: "Espadita de Hierrucho", l: 13 },
      },
    },
  },
  crafts: {
    CR: {
      "44": [
        [473, 5],
        [303, 2],
      ],
      "46": [
        [312, 5],
        [473, 5],
        [441, 3],
      ],
    },
  },
};

function state() {
  return feed(reduce, worldState(), [
    "JS|24;17~1~15~0~5600,18~1~13~0~5600|11;20~5~0~0~74|44;20~3~0~0~1",
    "JX|24;64;100;150;300;|11;58;100;200;300;|44;12;0;10;100;",
    "JO0|0|0",
    "JO1|0|0",
    "JO2|0|0",
    "JO1|3|2",
  ]);
}

describe("job sheet selectors", () => {
  it("splits jobs and specializations with progress", () => {
    const view = selectJobsOverview(state(), lang);
    expect(view.crafts.map((c) => c.name)).toEqual([
      "Minero",
      "Forjador de Espadas",
    ]);
    expect(view.specs.map((c) => c.name)).toEqual(["Forjamago de Espadas"]);
    expect(view.crafts[0]).toMatchObject({ gfx: 13, level: 64, progress: 25 });
  });

  it("derives harvest rows from JS and the lang", () => {
    const detail = selectJobDetail(state(), lang, 24);
    expect(detail?.slots).toBe(6);
    expect(detail?.harvest).toEqual([
      {
        skillId: 17,
        objectName: "Hierro",
        resourceName: "Hierro",
        resourceId: 312,
        level: 1,
        min: 1,
        max: 15,
        seconds: 5.6,
        xp: null,
      },
      {
        skillId: 18,
        objectName: "Piedra de cobre",
        resourceName: "Cobre",
        resourceId: 441,
        level: 10,
        min: 1,
        max: 13,
        seconds: 5.6,
        xp: null,
      },
    ]);
    expect(detail?.recipeSkills).toEqual([]);
  });

  it("shows harvest XP from the server table times the job rate", () => {
    // `job/JobConstant.java:437`: «Miner Fer» (skill 24) da 10 de XP base; Pippop, x3.
    expect(harvestXp(24)).toBe(30);
    expect(harvestXp(25)).toBe(45);
    expect(harvestXp(32)).toBeNull();
  });

  it("lists recipes ordered by cases, with XP and slot fit", () => {
    const detail = selectJobDetail(state(), lang, 11);
    expect(detail?.slots).toBe(5);
    const [skill] = detail?.recipeSkills ?? [];
    expect(skill?.chance).toBe(74);
    expect(skill?.workshop).toBe("Yunque");
    // 999 no tiene receta en `crafts`: se omite.
    expect(skill?.recipes.map((r) => r.itemId)).toEqual([44, 46]);
    expect(skill?.recipes[0]).toMatchObject({
      cases: 2,
      fits: true,
      xp: 30,
      craftable: false,
    });
    expect(skill?.recipes[1]).toMatchObject({ cases: 3, xp: 75 });
  });

  it("reads the options and the specialization base", () => {
    const detail = selectJobDetail(state(), lang, 44);
    expect(detail?.specOf).toBe("Forjador de Espadas");
    expect(selectJobDetail(state(), lang, 999)).toBeNull();
    // `JO1` es el índice de cliente del segundo oficio de `JS` (el 11).
    const swords = selectJobDetail(state(), lang, 11);
    expect(swords?.options).toEqual({
      cheap: true,
      freeOnFail: true,
      noResource: false,
    });
    expect(swords?.publicSlots).toBe(2);
  });

  it("matches craftXp and inverse slots with Formulas.kt", () => {
    expect([2, 3, 4, 5, 6, 7, 8].map((n) => craftXp(60, n))).toEqual([
      0, 25, 50, 100, 250, 0, 0,
    ]);
    expect(craftXp(100, 8)).toBe(0);
    expect([2, 3, 4, 5, 6, 7, 8, 9].map(jobLevelForSlots)).toEqual([
      1, 10, 20, 40, 60, 80, 100, 100,
    ]);
  });
});
