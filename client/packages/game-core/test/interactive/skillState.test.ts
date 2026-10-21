import { describe, expect, it } from "vitest";

import { type SkillFlags, skillState } from "../../src/interactive/skillState";

const LETTERS = ["J", "O", "S", "L", "I", "N"] as const;
const KEY: Record<(typeof LETTERS)[number], keyof SkillFlags> = {
  J: "job",
  O: "owner",
  S: "forSale",
  L: "locked",
  I: "indoor",
  N: "novice",
};

/** Referencia independiente: evalúa el criterio con una función distinta a la real. */
function expected(criterion: string, f: SkillFlags): string {
  const [cond, branches] = criterion.split("?") as [string, string];
  const [yes, no] = branches.split(":") as [string, string];
  const ok = cond.split("&").every((term) => {
    const neg = term.startsWith("!");
    const letter = term.replace("!", "") as (typeof LETTERS)[number];
    return neg ? !f[KEY[letter]] : f[KEY[letter]];
  });
  return ok ? yes : no;
}

const CRITERIA = [
  "J?V:-",
  "N?V:-",
  "O&!L?V:X",
  "!O&S?V:-",
  "O&!S?V:X",
  "O&L?V:X",
  "O&S?V:X",
  "L?V:-",
  "!N&!O&S?V:X",
  "!N&O&!S?V:X",
  "!N&O&S?V:X",
];

it("skillState: real criteria table", () => {
  expect(skillState(undefined, noFlags())).toBe("V");
  expect(skillState("", noFlags())).toBe("V");
  for (const criterion of CRITERIA) {
    for (let mask = 0; mask < 64; mask++) {
      const flags: SkillFlags = {
        job: (mask & 1) !== 0,
        owner: (mask & 2) !== 0,
        forSale: (mask & 4) !== 0,
        locked: (mask & 8) !== 0,
        indoor: (mask & 16) !== 0,
        novice: (mask & 32) !== 0,
      };
      expect(skillState(criterion, flags), `${criterion} ${mask}`).toBe(
        expected(criterion, flags),
      );
    }
  }
  // Letras desconocidas se ignoran.
  expect(skillState("Z&J?V:-", { ...noFlags(), job: true })).toBe("V");
  expect(skillState("J?V:-", noFlags())).toBe("-");
});

function noFlags(): SkillFlags {
  return {
    job: false,
    owner: false,
    forSale: false,
    locked: false,
    indoor: false,
    novice: false,
  };
}
