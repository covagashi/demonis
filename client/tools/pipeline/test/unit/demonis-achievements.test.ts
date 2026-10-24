import { describe, expect, expectTypeOf, it } from "vitest";

import type {
  BestiaryIndexEntry as GameIndexEntry,
  BestiaryMonster as GameMonster,
} from "../../../../packages/game-core/src/bestiary/types";
import type {
  BestiaryIndexEntry,
  BestiaryMonster,
} from "../../src/data/demonis-bestiary";
import { planAchievements } from "../../src/shapes/demonis-achievements";

describe("demonis-achievements", () => {
  it("demonis-achievements: plans outputs like shapes-demonis", () => {
    const plan = planAchievements([
      "achievements/12.swf",
      "achievements/monsters/40.swf",
      "achievements/categories/1.png",
      "achievements/categories/1.swf",
      "achievements/categories/-1.swf",
      "achievements/artworks/2.png",
      "commands/success/succes_progression.png",
      "commands/success/coffre_recompenses.png",
      "bestiary/index.xml",
    ]);
    expect(plan.swfs.map((s) => s.out)).toEqual([
      "achievements/12.webp",
      "achievements/categories/-1.webp",
      "achievements/categories/1-icon.webp",
      "achievements/monsters/40.webp",
    ]);
    expect(plan.pngs.map((s) => s.out)).toEqual([
      "achievements/artworks/2.webp",
      "achievements/categories/1.webp",
      "commands/success/coffre_recompenses.webp",
      "commands/success/succes_progression.webp",
    ]);
    expect(plan.categories).toEqual([
      {
        rel: "commands/success/succes_progression.png",
        out: "achievements/category-icons/progression.webp",
      },
    ]);
  });

  it("demonis-bestiary: game-core types match pipeline types", () => {
    expectTypeOf<GameIndexEntry>().toEqualTypeOf<BestiaryIndexEntry>();
    expectTypeOf<GameMonster>().toEqualTypeOf<BestiaryMonster>();
  });
});
