import { describe, expect, it } from "vitest";
import { AVAILABLE_INTENTS, handleIntent } from "../../src/intents/index";
import { EMPTY_LANG } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { buildActorMenu } from "../../src/selectors/actorMenu";
import { selectBankCraftView } from "../../src/selectors/bankCraft";
import { selectCrafterBook } from "../../src/selectors/crafters";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const BANK_CRAFT = String(
  Object.values(
    import.meta.glob("../../../../fixtures/golden/job/bank-craft.jsonl", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  )[0] ?? "",
);

const lines = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

// Líneas reales de fixtures/golden/job/crafter-book.jsonl y public-mode.jsonl.
const BOOK_OPEN =
  "ECK14|2;11;13;14;15;16;17;18;19;20;24;25;26;27;28;31;33;36;41;43;44;45;46;47;48;49;50;56;58;62;63;64;65";
const DCDOS =
  "GM|+193;1;0;39;Dcdos;8;80^100;0;0,0,0,69;-1;-1;-1;,,,,;0;;;Jajajaja;7,8w33x,b,0;0;;0;";

describe("sprint 48: libro de artesanos (H39)", () => {
  it("opens with ECK14, asks for a job and fills the rows", () => {
    let s = feed(reduce, worldState(), [BOOK_OPEN]);
    expect(s.world.crafterBook?.jobs).toHaveLength(33);
    const out = handleIntent(s, { type: "findCrafters", jobId: 25 }, 0);
    expect(lines(out.effects)).toEqual(["EJF25"]);
    s = feed(reduce, out.state, [
      "EJ+25;38;Dcuno;3;900;0;8;0;-1,-1,-1;,9aa,9a9,,;0,0",
      "EJ+25;39;Dcdos;1;10298;0;8;0;-1,-1,-1;,,,,;0,0",
      // Respuesta tardía de otro oficio: se descarta.
      "EJ+27;39;Dcdos;1;10298;0;8;0;-1,-1,-1;,,,,;0,0",
    ]);
    const view = selectCrafterBook(s, EMPTY_LANG);
    expect(view?.jobId).toBe(25);
    expect(view?.rows.map((r) => [r.name, r.level, r.minSlots])).toEqual([
      ["Dcuno", 3, 2],
      ["Dcdos", 1, 2],
    ]);
    // Otro oficio vacía la lista; un oficio que no está en el libro se rechaza.
    const again = handleIntent(s, { type: "findCrafters", jobId: 27 }, 0);
    expect(again.state.world.crafterBook?.crafters).toEqual([]);
    expect(
      handleIntent(s, { type: "findCrafters", jobId: 999 }, 0).result,
    ).toEqual({
      ok: false,
      reason: "invalid",
    });
    s = feed(reduce, s, ["EV"]);
    expect(s.world.crafterBook).toBeNull();
  });

  it("findCrafters needs the book open", () => {
    expect(
      handleIntent(worldState(), { type: "findCrafters", jobId: 25 }, 0).result,
    ).toEqual({ ok: false, reason: "notFound" });
  });

  it("tracks the own public mode with one chat line per change", () => {
    const base = worldState();
    expect(
      lines(
        handleIntent(base, { type: "setPublicMode", enabled: true }, 0).effects,
      ),
    ).toEqual(["EW+"]);
    const before = base.chat.lines.length;
    let s = feed(reduce, base, ["Ej+2", "Ej+25", "EW+", "EW+38|;;;;27;109"]);
    expect(s.world.publicMode).toBe(true);
    expect(s.chat.lines.length).toBe(before + 1);
    s = feed(reduce, s, ["Ej-2", "EW-", "EW-38"]);
    expect(s.world.publicMode).toBe(false);
    expect(s.worldEntry.publicCrafts.has(38)).toBe(false);
  });
});

describe("sprint 48: menú del actor con artesanos del mapa (H28)", () => {
  const menuIds = (s: SessionState, id: number): string[] => {
    const actor = s.actors.get(id);
    if (actor === undefined) throw new Error("sin actor");
    return buildActorMenu(actor, {
      selfId: 38,
      lang: EMPTY_LANG,
      availableIntents: AVAILABLE_INTENTS,
      inFight: false,
      publicCrafts: s.worldEntry.publicCrafts,
    }).map((i) => i.id);
  };

  it("offers «Preguntar a» for a crafter and «Invitar a» when I am one", () => {
    const s = feed(reduce, worldState(), [DCDOS, "EW+39|27;109"]);
    expect(menuIds(s, 39)).toEqual(
      expect.arrayContaining(["craft.ask.27", "craft.ask.109"]),
    );
    const mine = feed(reduce, worldState(), [DCDOS, "EW+38|27"]);
    expect(menuIds(mine, 39)).toEqual(
      expect.arrayContaining(["craft.invite.27"]),
    );
    const none = feed(reduce, worldState(), [DCDOS]);
    expect(menuIds(none, 39).some((id) => id.startsWith("craft."))).toBe(false);
  });

  it("requestCraft sends ER12 or ER13", () => {
    const s = feed(reduce, worldState(), [DCDOS]);
    expect(
      lines(
        handleIntent(
          s,
          { type: "requestCraft", mode: "invite", playerId: 39, skillId: 27 },
          0,
        ).effects,
      ),
    ).toEqual(["ER12|39|27"]);
    expect(
      lines(
        handleIntent(
          s,
          { type: "requestCraft", mode: "ask", playerId: 39, skillId: 27 },
          0,
        ).effects,
      ),
    ).toEqual(["ER13|39|27"]);
    expect(
      handleIntent(
        s,
        { type: "requestCraft", mode: "ask", playerId: 77, skillId: 27 },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "notFound" });
  });
});

// Lado del cliente y del artesano de fixtures/golden/exchange/secure-craft.jsonl.
describe("sprint 48: taller con cliente (H23)", () => {
  it("client side: ingredients, pay, result and reset", () => {
    let s = feed(reduce, worldState(), [
      "OAKOb2342~11d~5~~~100;",
      "OAKOb2343~137~5~~~100;",
      "OAKOb2344~121~5~~~100;",
      "ERK39|38|13",
      "ECK13|2;27",
    ]);
    expect(s.exchange?.secureCraft).toMatchObject({
      role: "client",
      slots: 2,
      skillId: 27,
    });
    s = { ...s, inventory: { ...s.inventory, kamas: 993 } };
    const pay = handleIntent(s, { type: "payKamas", bar: 1, kamas: 100 }, 0);
    expect(lines(pay.effects)).toEqual(["EP1G100"]);
    expect(
      handleIntent(s, { type: "payKamas", bar: 1, kamas: 994 }, 0).result,
    ).toEqual({ ok: false, reason: "invalid" });
    s = feed(reduce, s, [
      "EK038",
      "EK039",
      "EMKO+729922|1|100",
      "Ep1;G100",
      "Ep2;G50",
      "Ep1;O+729924|2",
      "Ep1;O+729924|1",
    ]);
    const secure = s.exchange?.secureCraft;
    expect(secure?.pay.kamas).toBe(100);
    expect(secure?.payIfSuccess.kamas).toBe(50);
    expect(secure?.pay.items.get(729924)?.qty).toBe(1);
    expect(s.exchange?.local.items.get(729922)?.qty).toBe(1);
    expect(
      lines(
        handleIntent(
          s,
          { type: "payItem", bar: 1, add: false, guid: 729924, quantity: 1 },
          0,
        ).effects,
      ),
    ).toEqual(["EP1O-729924|1"]);
    s = feed(reduce, s, [
      "EK138",
      "EK139",
      "ErKO+729933|1|468|6e#a#0#0#0d0+10",
      "EcK;468;BDcuno;6e#a#0#0#0d0+10",
      "EK038",
      "EK039",
    ]);
    const done = s.exchange?.secureCraft;
    expect(done?.result).toEqual({
      ok: true,
      templateId: 468,
      peer: "Dcuno",
      reason: null,
    });
    expect(done?.coop?.templateId).toBe(468);
    expect(done?.pay.kamas).toBe(0);
    expect(done?.pay.items.size).toBe(0);
    expect(s.exchange?.local.items.size).toBe(0);
    s = feed(reduce, s, ["EV", "BN"]);
    expect(s.exchange).toBeNull();
  });

  it("artisan side: sees the pay with templates and cannot pay", () => {
    const s = feed(reduce, worldState(), [
      "ERK38|39|12",
      "ECK12|2;27",
      "EmKO+729930|1|285||100",
      "Ep1;G100",
      "Ep1;O+729932|2|289|",
    ]);
    const secure = s.exchange?.secureCraft;
    expect(secure?.role).toBe("artisan");
    expect(secure?.pay.items.get(729932)).toEqual({
      qty: 2,
      templateId: 289,
      effects: [],
    });
    expect(s.exchange?.distant.items.get(729930)?.templateId).toBe(285);
    expect(
      handleIntent(s, { type: "payKamas", bar: 1, kamas: 1 }, 0).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("a refused craft clears the table too", () => {
    const s = feed(reduce, worldState(), [
      "ERK38|39|12",
      "ECK12|2;27",
      "EmKO+729930|1|285||100",
      "EcEI",
    ]);
    expect(s.exchange?.secureCraft?.result?.reason).toBe("invalid");
    expect(s.exchange?.distant.items.size).toBe(0);
  });
});

// fixtures/golden/job/bank-craft.jsonl (Dcuno, id 38, horno del mapa 900).
describe("sprint 48: fabricación con bolsa y banco (H58)", () => {
  const ycf = (): string[] =>
    BANK_CRAFT.split("\n")
      .filter(Boolean)
      .map((row) => JSON.parse(row) as { dir: string; line: string })
      .filter((r) => r.dir === "in" && r.line.startsWith("YCF|"))
      .map((r) => r.line);

  it("marks the mode unavailable after a refused without session", () => {
    const [off] = ycf();
    const s = feed(reduce, worldState(), ["ECK3|2;27", off ?? ""]);
    expect(s.world.craft?.bank?.available).toBe(false);
    expect(
      handleIntent(
        s,
        { type: "bankCraftMake", template: 468, count: 1, signed: false },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("reads, crafts with seq + 1, confirms and closes with YCF|X before EV", () => {
    const [, ready, confirmed, refused] = ycf();
    let s = feed(reduce, worldState(), ["ECK3|2;27"]);
    expect(
      lines(handleIntent(s, { type: "bankCraftRead" }, 0).effects),
    ).toEqual(["YCF|S"]);
    s = feed(reduce, s, [ready ?? ""]);
    const bank = s.world.craft?.bank;
    expect(bank?.available).toBe(true);
    expect(bank?.session).toBe("e86d41de-4bed-4606-b4c5-9a279646c1be");
    expect(bank?.stock.get(285)?.bag).toBe(23);
    // Sin existencias suficientes o más de 100: rechazo local.
    expect(
      handleIntent(
        s,
        { type: "bankCraftMake", template: 468, count: 100, signed: false },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "invalid" });
    const made = handleIntent(
      s,
      { type: "bankCraftMake", template: 468, count: 2, signed: false },
      0,
    );
    expect(lines(made.effects)).toEqual([
      "YCF|C|e86d41de-4bed-4606-b4c5-9a279646c1be|1|468|2|0",
    ]);
    expect(made.state.world.craft?.bank?.pending).toBe(true);
    s = feed(reduce, made.state, [confirmed ?? ""]);
    expect(s.world.craft?.bank).toMatchObject({
      pending: false,
      seq: 1,
      notice: "Fabrication réussie.",
      result: { success: true, count: 2, template: 468, xp: 60 },
    });
    expect(s.world.craft?.bank?.stock.get(285)?.bag).toBe(21);
    // Una respuesta con otro seq no cambia nada.
    expect(feed(reduce, s, [refused ?? ""]).world.craft?.bank).toEqual(
      s.world.craft?.bank,
    );
    expect(
      lines(handleIntent(s, { type: "leaveExchange" }, 0).effects),
    ).toEqual(["YCF|X|e86d41de-4bed-4606-b4c5-9a279646c1be", "EV"]);
  });

  it("E7: solo lista las recetas que caben en las casillas del taller", () => {
    const [, ready] = ycf();
    // ECK3 con 2 casillas y oficio 27, nivel 3: el Flash filtra `cases <= casillas`.
    const s = feed(reduce, worldState(), ["ECK3|2;27", ready ?? ""]);
    const all = s.world.craft?.bank?.recipes ?? [];
    expect(all.some((r) => r.cases > 2)).toBe(true);
    const view = selectBankCraftView(s, EMPTY_LANG);
    expect(view?.recipes.length).toBe(all.filter((r) => r.cases <= 2).length);
    expect(view?.recipes.every((r) => r.cases <= (view?.slots ?? 0))).toBe(
      true,
    );
  });

  it("FM workshops and the crusher have no bank mode", () => {
    expect(
      feed(reduce, worldState(), ["ECK3|8;181"]).world.craft?.bank,
    ).toBeNull();
    expect(
      feed(reduce, worldState(), ["ECK3|3;163"]).world.craft?.bank,
    ).toBeNull();
  });
});

// fixtures/golden/job/decraft.jsonl (Triturador del mapa 2051, amuleta 39).
describe("sprint 48: Triturador (H48)", () => {
  it("sends every EMO+ and EK at once and receives the fragment", () => {
    let s = feed(reduce, worldState(), ["OAKOb23b2~27~2~~~100;", "ECK3|8;181"]);
    expect(s.world.craft?.skillId).toBe(181);
    const out = handleIntent(
      s,
      { type: "decraft", items: [{ guid: 730034, quantity: 1 }] },
      0,
    );
    expect(lines(out.effects)).toEqual(["EMO+730034|1", "EK"]);
    expect(
      handleIntent(
        s,
        { type: "decraft", items: [{ guid: 730034, quantity: 3 }] },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "invalid" });
    s = feed(reduce, out.state, [
      "EMKO+730034|1",
      "OQ730034|1",
      "OAKOb23b3~20ba~1~~~0;",
      "EcK;8378",
    ]);
    expect(s.world.craft?.result).toEqual({ templateId: 8378 });
    expect(s.inventory.items.get(0xb23b3)?.templateId).toBe(8378);
  });

  it("refuses the crusher intent in a normal workshop", () => {
    const s = feed(reduce, worldState(), [
      "OAKOb23b2~27~2~~~100;",
      "ECK3|2;27",
    ]);
    expect(
      handleIntent(
        s,
        { type: "decraft", items: [{ guid: 730034, quantity: 1 }] },
        0,
      ).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });
});
