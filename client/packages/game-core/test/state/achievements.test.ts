/**
 * Sprint 27 T3: estado de logros, intenciones, seguidos locales y selectores. Los paquetes son los
 * de `fixtures/golden/demonis/achievements-*` (charId 38, el personaje de `worldState`).
 */

import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import type { Intent, IntentOutcome } from "../../src/intents/types";
import { reduce } from "../../src/reduce";
import {
  selectAchievementCategories,
  selectAchievementPage,
  selectClaimableBadge,
} from "../../src/selectors/achievements";
import {
  type AchievementsStoreBackend,
  pinnedStore,
  togglePinned,
} from "../../src/state/achievements";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const CATS =
  "S%C3%ADntesis%7E11%7E184%7E31%0AProgression%7E6%7E11%7E6%0ADonjons%20%2F%20Boss%7E0%7E14%7E0%0AM%C3%A9tiers%7E3%7E99%7E15";
const ENTRY = "3;D%C3%A9butant;2;1/1;10;1;3;Atteindre%20le%20niveau%2010.;100";
const L2 = (char: number, page = 0, category = 0, filter = 0, query = "") =>
  `ZHA|L2|${char}|${page}|27|${category}|${filter}|${CATS}|11%20%2F%20184%20terminados|31|${query}|${ENTRY}`;

const general = (): SessionState => {
  const w = worldState();
  return { ...w, chat: { ...w.chat, channels: "*#" } };
};

const run = (state: SessionState, intent: Intent): IntentOutcome =>
  handleIntent(state, intent, 5000);

const commandsOf = (o: IntentOutcome) =>
  o.effects.flatMap((e) =>
    e.type === "command" ? [{ text: e.text, key: e.key }] : [],
  );

describe("achievements reducer", () => {
  it("stores count, list, detail, rewards and pinned", () => {
    const s = feed(reduce, general(), [
      "ZHA|N|38|11",
      L2(38),
      "ZHA|D|38|3|D%C3%A9butant|2|d|Atteindre%20le%20niveau%2010.%20%3A%2010%20%2F%2010|r|Vinculado%20al%20personaje|c",
      "ZHA|R|38|1%20r%C3%A9cup%C3%A9r%C3%A9e(s)|3;D%C3%A9butant;500%20XP",
      "ZHA|P|38|3;D%C3%A9butant;2;a%20%3A%201%20%2F%201",
    ]);
    const a = s.demonis.achievements;
    expect(a.claimable).toBe(11);
    expect(a.list?.entries).toHaveLength(1);
    expect(a.list?.categories).toHaveLength(4);
    expect(a.detail?.objectives).toEqual([
      { label: "Atteindre le niveau 10.", value: 10, count: 10 },
    ]);
    expect(a.rewards?.entries[0]?.id).toBe(3);
    expect(a.lastSummary).toBe("1 récupérée(s)");
    expect(a.pinned?.entries[0]?.lines[0]).toEqual({
      label: "a",
      value: 1,
      count: 1,
    });
    // `ZHA|R` con resumen vacío borra el resumen anterior.
    const empty = feed(reduce, s, ["ZHA|R|38|"]);
    expect(empty.demonis.achievements.lastSummary).toBeNull();
  });

  it("ignores ZHA for another character", () => {
    const base = general();
    const s = feed(reduce, base, [
      "ZHA|N|99|5",
      L2(99),
      "ZHA|P|99|3;X;1;a%20%3A%201%20%2F%202",
    ]);
    expect(s.demonis.achievements).toEqual(base.demonis.achievements);
  });

  it("marks achievements disabled from the system notice and clears it on ZHA", () => {
    const kotlin = feed(reduce, general(), [
      "cs<font color='#B9121B'>El sistema de logros no está activado.</font>",
    ]);
    expect(kotlin.demonis.achievements.disabled).toBe(true);
    const java = feed(reduce, general(), [
      "cs<font color='#B9121B'>Le système de succès n'est pas activé.</font>",
    ]);
    expect(java.demonis.achievements.disabled).toBe(true);
    const other = feed(reduce, general(), [
      "cs<font color='#B9121B'>Otra cosa</font>",
    ]);
    expect(other.demonis.achievements.disabled).toBe(false);
    expect(
      feed(reduce, kotlin, ["ZHA|N|38|1"]).demonis.achievements.disabled,
    ).toBe(false);
  });
});

describe("achievement intents", () => {
  it("opens and lists with keys and records the request", () => {
    const open = run(general(), { type: "achievementsOpen" });
    expect(open.result).toEqual({ ok: true });
    expect(commandsOf(open)).toEqual([{ text: ".succes", key: "ach.list" }]);
    expect(open.state.demonis.achievements.requested).toEqual({
      page: 0,
      category: 0,
      filter: 0,
      query: "",
    });
    const list = run(general(), {
      type: "achievementsList",
      page: 2,
      category: 0,
      filter: 7,
      query: "ni veau",
    });
    expect(commandsOf(list)).toEqual([
      { text: ".succes 2 0 7 ni%20veau", key: "ach.list" },
    ]);
    expect(list.state.demonis.achievements.requested?.query).toBe("ni veau");
    expect(
      commandsOf(run(general(), { type: "achievementDetail", id: 300010 })),
    ).toEqual([{ text: ".succes voir 300010", key: "ach.detail" }]);
    expect(commandsOf(run(general(), { type: "achievementRewards" }))).toEqual([
      { text: ".succes recompenses", key: "ach.rewards" },
    ]);
    expect(
      commandsOf(
        run(general(), { type: "achievementPinnedRefresh", ids: [3, 12] }),
      ),
    ).toEqual([{ text: ".succes suivis 3,12", key: "ach.pinned" }]);
  });

  it("validates ranges and the category against the current list", () => {
    const bad = (
      i: Omit<Extract<Intent, { type: "achievementsList" }>, "type">,
    ) => run(general(), { type: "achievementsList", ...i }).result;
    expect(bad({ page: 1000, category: 0, filter: 0 })).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(bad({ page: 0, category: 0, filter: 8 })).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(bad({ page: -1, category: 0, filter: 0 }).ok).toBe(false);
    const withList = feed(reduce, general(), [L2(38)]); // 4 categorías
    const inList = (category: number) =>
      run(withList, { type: "achievementsList", page: 0, category, filter: 0 })
        .result.ok;
    expect(inList(3)).toBe(true);
    expect(inList(4)).toBe(false);
    expect(
      run(general(), { type: "achievementPinnedRefresh", ids: [1, 2, 3, 4] })
        .result,
    ).toEqual({ ok: false, reason: "invalid" });
    expect(run(worldState(), { type: "achievementsOpen" }).result).toEqual({
      ok: false,
      reason: "channelOff",
    });
  });

  it("claim requeues current list", () => {
    const viewing = run(general(), {
      type: "achievementsList",
      page: 1,
      category: 3,
      filter: 3,
      query: "do",
    }).state;
    const claim = run(viewing, { type: "achievementClaim", id: 3 });
    expect(claim.result).toEqual({ ok: true });
    expect(commandsOf(claim)).toEqual([
      { text: ".succes recuperer 3", key: undefined },
      { text: ".succes 1 3 3 do", key: "ach.list" },
    ]);
    // Sin vista previa solo se manda la reclamación.
    expect(
      commandsOf(run(general(), { type: "achievementClaim", id: 3 })),
    ).toEqual([{ text: ".succes recuperer 3", key: undefined }]);
  });

  it("claim all requeues current list", () => {
    // Sprint 63, T9: `.succes lot` solo contesta con `ZHA|N` y `ZHA|R`; sin relista la ventana
    // seguía ofreciendo «Reclamar» en lo ya recuperado.
    const viewing = run(general(), {
      type: "achievementsList",
      page: 0,
      category: 0,
      filter: 3,
    }).state;
    const o = run(viewing, { type: "achievementClaimAll", ids: [3, 4] });
    expect(o.result).toEqual({ ok: true });
    expect(commandsOf(o)).toEqual([
      { text: ".succes lot 3,4", key: undefined },
      { text: ".succes 0 0 3", key: "ach.list" },
    ]);
  });

  it("refuses to claim while busy", () => {
    const fighting = { ...general(), fight: {} } as unknown as SessionState;
    expect(run(fighting, { type: "achievementClaim", id: 3 }).result).toEqual({
      ok: false,
      reason: "busy",
    });
    const trading = {
      ...general(),
      exchange: {},
    } as unknown as SessionState;
    expect(
      run(trading, { type: "achievementClaimAll", ids: [3] }).result,
    ).toEqual({ ok: false, reason: "busy" });
    // Pedir listas no se bloquea.
    expect(run(fighting, { type: "achievementsOpen" }).result.ok).toBe(true);
  });

  it("claim all splits into 200 char commands", () => {
    const ids = Array.from({ length: 60 }, (_, i) => 100_000 + i * 7);
    const o = run(general(), { type: "achievementClaimAll", ids });
    expect(o.result).toEqual({ ok: true });
    const cmds = commandsOf(o);
    expect(cmds.length).toBeGreaterThan(1);
    for (const c of cmds) {
      expect(c.text.length).toBeLessThanOrEqual(200);
      expect(c.text.startsWith(".succes lot ")).toBe(true);
      expect(c.key).toBeUndefined();
    }
    const sent = cmds.flatMap((c) =>
      c.text.slice(".succes lot ".length).split(","),
    );
    expect(sent).toEqual(ids.map(String));
    expect(
      run(general(), {
        type: "achievementClaimAll",
        ids: Array.from({ length: 257 }, (_, i) => i + 1),
      }).result,
    ).toEqual({ ok: false, reason: "limit" });
    expect(
      run(general(), { type: "achievementClaimAll", ids: [] }).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("clears pinned locally when there is nothing to follow", () => {
    const s = feed(reduce, general(), ["ZHA|P|38|3;X;1;a%20%3A%201%20%2F%202"]);
    const o = run(s, { type: "achievementPinnedRefresh", ids: [] });
    expect(o.effects).toEqual([]);
    expect(o.state.demonis.achievements.pinned).toEqual({ entries: [] });
  });
});

describe("pinned achievements", () => {
  it("togglePinned caps at three", () => {
    expect(togglePinned([], 5)).toEqual([5]);
    expect(togglePinned([5], 7)).toEqual([5, 7]);
    expect(togglePinned([5, 7], 5)).toEqual([7]);
    const full = [1, 2, 3];
    expect(togglePinned(full, 4)).toEqual([1, 2, 3]);
    expect(togglePinned(full, 4)).not.toBe(full);
    expect(togglePinned(full, 2)).toEqual([1, 3]);
  });

  function memory(initial?: unknown): AchievementsStoreBackend & {
    value: unknown;
  } {
    const box = { value: initial };
    return {
      get value() {
        return box.value;
      },
      get: async () => box.value,
      set: async (_key, value) => {
        box.value = value;
      },
    };
  }

  it("pinnedStore saves per server and character without touching the rest", async () => {
    const backend = memory({ "1": { "7": [4] } });
    const store = pinnedStore(backend);
    await store.save(1, 38, [3, 12]);
    await store.save(2, 38, [9]);
    expect(backend.value).toEqual({
      "1": { "7": [4], "38": [3, 12] },
      "2": { "38": [9] },
    });
    expect(await store.load(1, 38)).toEqual([3, 12]);
    expect(await store.load(3, 1)).toEqual([]);
  });

  it("pinnedStore sanitizes stored and saved ids", async () => {
    const backend = memory({ "1": { "38": [3, 3, "x", -1, 4, 5, 6] }, "2": 4 });
    const store = pinnedStore(backend);
    expect(await store.load(1, 38)).toEqual([3, 4, 5]);
    expect(await store.load(2, 1)).toEqual([]);
    await store.save(1, 38, [1, 1, 2, 3, 4]);
    expect(await store.load(1, 38)).toEqual([1, 2, 3]);
    const broken = pinnedStore(memory("no es un objeto"));
    expect(await broken.load(1, 1)).toEqual([]);
  });

  it("pinnedStore keeps concurrent saves", async () => {
    const backend = memory(undefined);
    const store = pinnedStore(backend);
    await Promise.all([store.save(1, 1, [1]), store.save(1, 2, [2])]);
    expect(backend.value).toEqual({ "1": { "1": [1], "2": [2] } });
  });
});

describe("achievement selectors", () => {
  it("computes category percent, page and badge", () => {
    const empty = general();
    expect(selectAchievementCategories(empty)).toEqual([]);
    expect(selectAchievementPage(empty)).toBeNull();
    expect(selectClaimableBadge(empty)).toBeNull();
    const s = feed(reduce, empty, ["ZHA|N|38|11", L2(38, 0, 1, 2, "ab")]);
    const cats = selectAchievementCategories(s);
    expect(cats.map((c) => c.percent)).toEqual([5, 54, 0, 3]);
    expect(cats[2]).toMatchObject({
      index: 2,
      name: "Donjons / Boss",
      total: 14,
    });
    expect(selectAchievementPage(s)).toMatchObject({
      page: 0,
      pages: 27,
      category: 1,
      filter: 2,
      query: "ab",
      points: 31,
    });
    expect(selectClaimableBadge(s)).toEqual({ count: 11, label: "11" });
    expect(selectClaimableBadge(feed(reduce, s, ["ZHA|N|38|120"]))?.label).toBe(
      "99+",
    );
    expect(selectClaimableBadge(feed(reduce, s, ["ZHA|N|38|0"]))).toBeNull();
    const zero = feed(reduce, empty, [`ZHA|L2|38|0|1|0|0|X%7E0%7E0%7E0|r|0|`]);
    expect(selectAchievementCategories(zero)[0]?.percent).toBe(0);
  });
});
