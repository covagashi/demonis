import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { selectBag } from "../../src/selectors/inventory";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

/** Extracto de `lang.items.I`: tipo 3 = anillo (supertipo 3, posiciones 2 y 4), 9 = recurso. */
const LANG: LangData = {
  items: {
    I: {
      u: {
        "16": { t: 3, l: 1, n: "Anillo pequeño" },
        "17": { t: 3, l: 99, n: "Anillo enorme" },
        "18": { t: 9, l: 1, n: "Trigo" },
        "19": { t: 9, l: 3, n: "Cebada" },
      },
      t: { "3": { n: "Anillo", t: 3 }, "9": { n: "Recurso", t: 9 } },
      ss: { "3": [2, 4], "9": [] },
    },
  },
};

const sent = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

// Guids hex: 1 = anillo pequeño, 2 = anillo enorme, 3 = trigo x7 (rareza común), 4 = cebada x2 épica.
function inventory(): SessionState {
  return feed(reduce, worldState(), [
    "OAKO1~10~1~~~100;",
    "OAKO2~11~1~~~100;",
    "OAKO3~12~7~~~100;",
    "OAKO4~13~2~~~102;",
  ]);
}

describe("item intents", () => {
  it("rejects equip to wrong slot locally", () => {
    const state = inventory();
    const wrong = handleIntent(
      state,
      { type: "equipItem", guid: 1, position: 1 },
      0,
      LANG,
    );
    expect(wrong.result).toEqual({ ok: false, reason: "slot" });
    expect(wrong.effects).toEqual([]);
    const resource = handleIntent(
      state,
      { type: "equipItem", guid: 3, position: 2 },
      0,
      LANG,
    );
    expect(resource.result).toEqual({ ok: false, reason: "slot" });
    const tooHigh = handleIntent(
      state,
      { type: "equipItem", guid: 2, position: 2 },
      0,
      LANG,
    );
    expect(tooHigh.result).toEqual({ ok: false, reason: "level" });
    const ok = handleIntent(
      state,
      { type: "equipItem", guid: 1, position: 4 },
      0,
      LANG,
    );
    expect(ok.result).toEqual({ ok: true });
    expect(sent(ok.effects)).toEqual(["OM1|4"]);
    expect(
      handleIntent(state, { type: "equipItem", guid: 9, position: 2 }, 0, LANG)
        .result,
    ).toEqual({ ok: false, reason: "notFound" });
  });

  it("emits OM with quantity only when given", () => {
    const state = inventory();
    expect(
      sent(
        handleIntent(
          state,
          { type: "moveItem", guid: 3, position: -1 },
          0,
          LANG,
        ).effects,
      ),
    ).toEqual(["OM3|-1"]);
    expect(
      sent(
        handleIntent(
          state,
          { type: "moveItem", guid: 3, position: -1, quantity: 5 },
          0,
          LANG,
        ).effects,
      ),
    ).toEqual(["OM3|-1|5"]);
    expect(
      handleIntent(
        state,
        { type: "moveItem", guid: 3, position: -1, quantity: 8 },
        0,
        LANG,
      ).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("unequips, destroys, drops and uses with decimal guids", () => {
    const state = feed(reduce, inventory(), ["OM1|2"]);
    expect(
      sent(
        handleIntent(state, { type: "unequipItem", guid: 1 }, 0, LANG).effects,
      ),
    ).toEqual(["OM1|-1"]);
    expect(
      handleIntent(state, { type: "unequipItem", guid: 3 }, 0, LANG).result,
    ).toEqual({ ok: false, reason: "invalid" });
    expect(
      sent(
        handleIntent(state, { type: "destroyItem", guid: 3, quantity: 2 }, 0)
          .effects,
      ),
    ).toEqual(["Od3|2"]);
    expect(
      sent(
        handleIntent(state, { type: "dropItem", guid: 3, quantity: 7 }, 0)
          .effects,
      ),
    ).toEqual(["OD3|7"]);
    expect(
      handleIntent(state, { type: "dropItem", guid: 3, quantity: 0 }, 0).result,
    ).toEqual({ ok: false, reason: "invalid" });
    expect(
      sent(
        handleIntent(state, { type: "useItem", guid: 3, quantity: 1 }, 0)
          .effects,
      ),
    ).toEqual(["OU3|||1"]);
    expect(
      sent(
        handleIntent(
          state,
          { type: "useItem", guid: 3, targetId: 38, cell: 120, quantity: 2 },
          0,
        ).effects,
      ),
    ).toEqual(["OU3|38|120|2"]);
  });

  it("blocks everything but useItem during a fight", () => {
    const base = inventory();
    const state = { ...base, fight: {} as NonNullable<SessionState["fight"]> };
    expect(
      handleIntent(state, { type: "equipItem", guid: 1, position: 2 }, 0, LANG)
        .result,
    ).toEqual({ ok: false, reason: "fight" });
    expect(
      handleIntent(state, { type: "destroyItem", guid: 3, quantity: 1 }, 0)
        .result,
    ).toEqual({ ok: false, reason: "fight" });
    expect(
      handleIntent(state, { type: "useItem", guid: 3, quantity: 1 }, 0).result,
    ).toEqual({ ok: true });
  });
});

describe("bag selector", () => {
  it("filters by category and sorts", () => {
    const state = inventory();
    expect(selectBag(state, { category: 9 }, LANG).map((i) => i.guid)).toEqual([
      3, 4,
    ]);
    expect(
      selectBag(state, { sort: { key: "quantity", dir: "desc" } }, LANG).map(
        (i) => i.guid,
      ),
    ).toEqual([3, 4, 1, 2]);
    expect(
      selectBag(state, { sort: { key: "name", dir: "asc" } }, LANG).map(
        (i) => i.guid,
      ),
    ).toEqual([2, 1, 4, 3]);
    expect(
      selectBag(state, { sort: { key: "rarity", dir: "desc" } }, LANG)[0]?.guid,
    ).toBe(4);
    expect(
      selectBag(state, { sort: { key: "level", dir: "desc" } }, LANG)[0]?.guid,
    ).toBe(2);
  });
});
