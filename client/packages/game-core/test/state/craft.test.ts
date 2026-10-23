import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { selectCraftView } from "../../src/selectors/craft";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

/**
 * Lang con valores reales de `assets-out/lang/es` (VERIFICADO el 23-oct-2026): habilidad 27 «Cocer pan»
 * del oficio 25 «Panadero», receta 468 = harina 285 + agua 311. El personaje de `worldState` es el 38.
 */
const LANG: LangData = {
  skills: {
    SK: { "27": { c: "J?V:-", cl: [468, 520], d: "Cocer pan", io: 22, j: 25 } },
  },
  crafts: {
    CR: {
      "468": [
        [285, 1],
        [311, 1],
      ],
      "520": [
        [285, 2],
        [311, 1],
        [289, 1],
      ],
    },
  },
  jobs: { J: { "25": { g: 3, n: "Panadero", s: 0 } } },
};

const FLOUR = 557368; // 0x88138
const WATER = 557369;
const BREAD = 517694;

const hex = (n: number) => n.toString(16);
const item = (guid: number, tpl: number, qty: number) =>
  `OAKO${hex(guid)}~${hex(tpl)}~${hex(qty)}~~~100;`;

/** Taller abierto en el horno de la captura (2 casillas, habilidad 27) con harina y agua en la bolsa. */
function bakery(): SessionState {
  return feed(reduce, worldState(), [
    item(FLOUR, 285, 12),
    item(WATER, 311, 12),
    "JS|25;27~2~0~0~50,109~3~0~0~100",
    "JX|25;1;0;0;50;",
    "ECK3|2;27",
    "GDF|205;2;1",
  ]);
}

const TABLE = ["EMKO+557368|1|100", "EMKO+557369|1|100"];

const sends = (effects: readonly { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

describe("craft state", () => {
  it("reduces craft once golden", () => {
    const opened = bakery();
    expect(opened.world.craft).toMatchObject({
      skillId: 27,
      slots: 2,
      result: null,
      repeat: null,
      lastRecipe: null,
    });
    const table = feed(reduce, opened, TABLE);
    expect([...(table.world.craft?.ingredients ?? [])]).toEqual([
      [FLOUR, 1],
      [WATER, 1],
    ]);
    expect(selectCraftView(table, LANG)?.detected).toBe(468);
    // Respuesta al `EK` de `fixtures/golden/job/craft-once.jsonl`.
    const done = feed(reduce, table, [
      "Ow335|10099",
      "OQ557368|11",
      "OQ557369|11",
      "EmKO+517694|1|468|6e#a#0#0#0d0+10",
      "JX|25;1;0;30;50;",
      "EcK;468",
      "IO38|+468",
    ]);
    expect(done.world.craft?.crafted).toBe(1);
    expect(done.world.craft?.result).toEqual({ templateId: 468, guid: BREAD });
    // La mesa queda vacía y la receta se guarda para `EL`.
    expect(done.world.craft?.ingredients.size).toBe(0);
    expect([...(done.world.craft?.lastRecipe ?? [])]).toEqual([
      [285, 1],
      [311, 1],
    ]);
    expect(done.jobs.list[0]?.level).toBe(1);
    // `EV` cierra el taller (y el segundo `EV` no rompe nada).
    const closed = feed(reduce, done, ["EV", "EV"]);
    expect(closed.world.craft).toBeNull();
  });

  it("reduces craft fail EcEI", () => {
    // Mesa con receta válida (harina + agua = 468): el `EI` no vacía la mesa.
    const table = feed(reduce, bakery(), [
      "EMKO+557368|3|100",
      "EMKO+557368|1|100",
      "EMKO+557369|1|100",
    ]);
    const sent = handleIntent(table, { type: "craft" }, 0, LANG);
    expect(sent.state.world.craft?.noRecipe).toBe(false);
    const failed = feed(reduce, sent.state, ["Ow333|10099", "EcEI", "IO38|-"]);
    expect(failed.world.craft?.result).toEqual({
      failed: true,
      reason: "invalid",
    });
    expect(failed.world.craft?.ingredients.get(FLOUR)).toBe(1);
    expect(failed.world.craft?.lastRecipe).toBeNull();
    // Quitar el último ingrediente vacía la pila.
    const removed = feed(reduce, failed, ["EMKO-557368", "EMKO-557369"]);
    expect(removed.world.craft?.ingredients.size).toBe(0);
    expect(removed.world.craft?.result).toBeNull();
  });

  it("empties the table on EcEI when no recipe matches", () => {
    // `JobAction.java:364-368`: receta inexistente, el servidor vacía la mesa.
    const table = feed(reduce, bakery(), ["EMKO+557368|1|100"]);
    const sent = handleIntent(table, { type: "craft" }, 0, LANG);
    expect(sent.state.world.craft?.noRecipe).toBe(true);
    const failed = feed(reduce, sent.state, ["EcEI", "IO38|-"]);
    expect(failed.world.craft?.ingredients.size).toBe(0);
    expect(failed.world.craft?.templates.size).toBe(0);
    expect(failed.world.craft?.result).toMatchObject({ failed: true });
    // Sin lang tampoco se sabe: se vacía.
    const blind = feed(
      reduce,
      handleIntent(table, { type: "craft" }, 0).state,
      ["EcEI"],
    );
    expect(blind.world.craft?.ingredients.size).toBe(0);
  });

  it("releases pendingRepeat when the series does not start", () => {
    const table = feed(reduce, bakery(), TABLE);
    const sent = handleIntent(
      table,
      { type: "craftRepeat", times: 3 },
      0,
      LANG,
    );
    expect(sent.state.world.craft?.pendingRepeat).toBe(3);
    const failed = feed(reduce, sent.state, ["EcEI"]);
    expect(failed.world.craft?.pendingRepeat).toBeNull();
  });

  it("keeps interrupted when Ea1 follows Ea2", () => {
    const table = feed(reduce, bakery(), TABLE);
    const sent = handleIntent(
      table,
      { type: "craftRepeat", times: 3 },
      0,
      LANG,
    );
    const stopped = feed(reduce, sent.state, ["EA0", "Ea2", "Ea1"]);
    expect(stopped.world.craft?.repeatEnd).toBe("interrupted");
  });

  it("tracks repeat progress", () => {
    const table = feed(reduce, bakery(), TABLE);
    const sent = handleIntent(table, { type: "craftRepeat", times: 3 }, 0);
    expect(sends(sent.effects)).toEqual(["EMR3"]);
    expect(sent.state.world.craft?.pendingRepeat).toBe(3);
    const started = feed(reduce, sent.state, ["EA0", "OQ557368|9"]);
    expect(started.world.craft?.repeat).toEqual({ total: 3, done: 0 });
    const mid = feed(reduce, started, [
      "EmKO+517694|1|468|6e#a#0#0#0d0+10",
      "EmKO+517694|1|468|6e#a#0#0#0d0+10",
    ]);
    expect(mid.world.craft?.repeat).toEqual({ total: 3, done: 2 });
    const end = feed(reduce, mid, [
      "EmKO+517694|1|468|6e#a#0#0#0d0+10",
      "EcK;468",
      "Ea1",
    ]);
    expect(end.world.craft).toMatchObject({
      repeat: null,
      pendingRepeat: null,
      repeatEnd: "done",
      crafted: 3,
    });
    // `EMr` da `Ea2` y `Ea1`.
    const stopped = feed(reduce, started, ["Ea2", "Ea1"]);
    expect(stopped.world.craft?.repeat).toBeNull();
    expect(stopped.world.craft?.crafted).toBe(0);
  });

  it("applies the intents with local rules", () => {
    const opened = bakery();
    const run = (s: SessionState, i: Parameters<typeof handleIntent>[1]) =>
      handleIntent(s, i, 0);
    expect(run(opened, { type: "craft" }).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(run(opened, { type: "replayLastCraft" }).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(run(opened, { type: "stopRepeat" }).result).toEqual({
      ok: false,
      reason: "invalid",
    });
    // El guid va en decimal aunque el inventario lo reciba en hexadecimal.
    expect(
      sends(
        run(opened, { type: "addIngredient", guid: FLOUR, quantity: 2 })
          .effects,
      ),
    ).toEqual(["EMO+557368|2"]);
    expect(
      run(opened, { type: "addIngredient", guid: FLOUR, quantity: 13 }).result,
    ).toEqual({ ok: false, reason: "invalid" });
    expect(
      run(opened, { type: "addIngredient", guid: 1, quantity: 1 }).result,
    ).toEqual({ ok: false, reason: "notFound" });
    const table = feed(reduce, opened, TABLE);
    expect(sends(run(table, { type: "craft" }).effects)).toEqual(["EK"]);
    expect(
      sends(
        run(table, { type: "removeIngredient", guid: WATER, quantity: 1 })
          .effects,
      ),
    ).toEqual(["EMO-557369|1"]);
    expect(
      run(table, { type: "removeIngredient", guid: WATER, quantity: 2 }).result,
    ).toEqual({ ok: false, reason: "invalid" });
    for (const times of [0, 1000, 1.5]) {
      expect(run(table, { type: "craftRepeat", times }).result.ok).toBe(false);
    }
    // `EL` solo tras una fabricación correcta.
    const crafted = feed(reduce, table, ["EmKO+517694|1|468|", "EcK;468"]);
    expect(sends(run(crafted, { type: "replayLastCraft" }).effects)).toEqual([
      "EL",
    ]);
    // Sin taller abierto todo se rechaza.
    expect(run(worldState(), { type: "craft" }).result).toEqual({
      ok: false,
      reason: "notFound",
    });
  });
});

describe("harvest state", () => {
  it("harvest ends on IQ", () => {
    const base = worldState();
    const started = feed(
      reduce,
      base,
      ["GA0;501;38;336,5950", "GDF|336;2;0"],
      1000,
    );
    expect(started.world.harvest).toEqual({
      cell: 336,
      startedAt: 1000,
      durationMs: 5950,
      endedAt: null,
      lastGain: null,
    });
    // Otro jugador recolectando no cuenta.
    expect(
      feed(reduce, base, ["GA0;501;77;336,5950"], 1000).world.harvest,
    ).toBeNull();
    const ended = feed(
      reduce,
      started,
      [
        "GDF|336;3;0",
        "OAKO88137~121~2~~~100;",
        "IQ38|2",
        "Ow299|10099",
        "YHQ|10304|336|0",
        "JX|28;1;0;30;50;",
      ],
      7000,
    );
    expect(ended.world.harvest).toMatchObject({
      endedAt: 7000,
      lastGain: 2,
    });
    // Un cambio de mapa lo borra.
    expect(
      feed(reduce, ended, ["GDM|10298|0802221745|3a045c1f"]).world.harvest,
    ).toBeNull();
  });

  it("ends a harvest cut by another own action", () => {
    const started = feed(reduce, worldState(), ["GA0;501;38;336,5950"], 10);
    const cut = feed(reduce, started, ["GA0;0;38"], 50);
    expect(cut.world.harvest?.endedAt).toBe(50);
    // Cualquier acción propia que no sea la recolección la corta (p. ej. un hechizo, tipo 300).
    const spell = feed(reduce, started, ["GA0;300;38;1"], 60);
    expect(spell.world.harvest?.endedAt).toBe(60);
    // Y empezar una pelea también.
    const fight = feed(reduce, started, ["GJK2|1|1|0|0|0"], 70);
    expect(fight.world.harvest?.endedAt).toBe(70);
  });
});

describe("selectCraftView", () => {
  it("selectCraftView: highlights matching recipe", () => {
    expect(selectCraftView(worldState(), LANG)).toBeNull();
    const empty = selectCraftView(bakery(), LANG);
    expect(empty).toMatchObject({
      skillName: "Cocer pan",
      jobId: 25,
      jobName: "Panadero",
      jobLevel: 1,
      slots: 2,
      detected: null,
      xpPerItem: null,
    });
    // La receta de 3 ingredientes no cabe en 2 casillas.
    expect(empty?.recipes.map((r) => r.resultId)).toEqual([468]);
    const view = selectCraftView(feed(reduce, bakery(), TABLE), LANG);
    expect(view?.detected).toBe(468);
    expect(view?.recipes).toEqual([
      {
        resultId: 468,
        ingredients: [
          { templateId: 285, quantity: 1 },
          { templateId: 311, quantity: 1 },
        ],
        craftable: 12,
        matches: true,
      },
    ]);
    // 10 XP base de 2 casillas a nivel 1, por `rate.job` 3 (la captura dio 30 XP).
    expect(view?.xpPerItem).toBe(30);
    expect(view?.ingredients).toEqual([
      { guid: FLOUR, templateId: 285, quantity: 1 },
      { guid: WATER, templateId: 311, quantity: 1 },
    ]);
    // Combinación desconocida: nada resaltado.
    const odd = selectCraftView(
      feed(reduce, bakery(), ["EMKO+557368|2|100"]),
      LANG,
    );
    expect(odd?.detected).toBeNull();
    expect(odd?.recipes.some((r) => r.matches)).toBe(false);
    // Sin lang: campos a null.
    expect(selectCraftView(bakery(), {})).toMatchObject({
      skillName: null,
      jobId: null,
      jobName: null,
      jobLevel: null,
      recipes: [],
    });
  });
});
