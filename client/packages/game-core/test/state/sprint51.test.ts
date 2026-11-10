import { DEFAULT_PARSE_CONTEXT, parseServer } from "@dc/protocol";
import { describe, expect, it } from "vitest";
import { createActorLang } from "../../src/actors/lang";
import { autoCompleteName, selectChatNames } from "../../src/chat/autocomplete";
import { censorDictionary, censorText } from "../../src/chat/censor";
import {
  bubbleDurationMs,
  emoteBubbleText,
  lastOverheadSeq,
  MAX_CHAT_OVERHEADS,
  SMILEY_DURATION_MS,
  selectOverheads,
} from "../../src/chat/overheads";
import { handleIntent } from "../../src/intents/index";
import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { selectMovableBar } from "../../src/selectors/hud";
import { selectWorldActors } from "../../src/selectors/world";
import type { SessionState } from "../../src/state/types";
import { add, gm, player } from "../actors/wires";
import { makeFight, worldState } from "../helpers";

const feedLines = (state: SessionState, ...lines: string[]): SessionState =>
  lines.reduce(
    (s, line) => reduce(s, parseServer(line, DEFAULT_PARSE_CONTEXT), 0),
    state,
  );

const withActors = (...actors: Parameters<typeof add>[0][]) =>
  reduce(worldState(), gm(...actors.map(add)), 0);

const ACTOR_LANG = createActorLang({});

describe("sprint 51: bocadillos del canal del mapa (T5, H57)", () => {
  it("a general cMK from an actor on the map queues a say bubble; whispers and channels do not", () => {
    // `Chat.as:378-384` (mensaje), `:364-370` (pensar) y `:348-356` (emote).
    const s = feedLines(
      withActors(player({ id: 38 })),
      "cMK|38|Pj38|Hola",
      "cMK|38|Pj38|!THINK!Tengo hambre",
      "cMK|38|Pj38|*sonríe.*",
      "cMKF|38|Pj38|secreto",
      "cMK:|38|Pj38|vendo",
      "cMK|99|Lejos|no está en el mapa",
    );
    expect(s.chat.overheads).toEqual([
      { seq: 1, actorId: 38, kind: "say", text: "Hola", itemsData: "" },
      {
        seq: 2,
        actorId: 38,
        kind: "think",
        text: "Tengo hambre",
        itemsData: "",
      },
      { seq: 3, actorId: 38, kind: "say", text: "*Sonríe*", itemsData: "" },
    ]);
    expect(lastOverheadSeq(s)).toBe(3);
  });

  it("no bubble while a fight is running, but placement still shows them", () => {
    const base = withActors(player({ id: 38 }));
    const active = { ...base, fight: makeFight({ phase: "active" }) };
    expect(
      feedLines(active, "cMK|38|Pj38|Hola").chat.overheads,
    ).toBeUndefined();
    const placement = { ...base, fight: makeFight({ phase: "placement" }) };
    expect(
      feedLines(placement, "cMK|38|Pj38|Hola").chat.overheads,
    ).toHaveLength(1);
  });

  it("the queue keeps the last MAX_CHAT_OVERHEADS and selectOverheads resolves items and durations", () => {
    let s = withActors(player({ id: 38 }));
    for (let i = 0; i < MAX_CHAT_OVERHEADS + 5; i++) {
      s = feedLines(s, `cMK|38|Pj38|m${i}`);
    }
    expect(s.chat.overheads).toHaveLength(MAX_CHAT_OVERHEADS);
    expect(s.chat.overheads?.[0]?.seq).toBe(6);
    const lang = {
      items: { I: { u: { "286": { n: "Poción" } } } },
    } as unknown as LangData;
    const item = feedLines(
      withActors(player({ id: 38 })),
      "cMK|38|Pj38|Mira °0 en [3, -5]|286!",
    );
    const [view] = selectOverheads(item, lang, 0, (t) => t.toUpperCase());
    expect(view).toMatchObject({ kind: "say", actorId: 38 });
    expect(view?.kind === "say" ? view.text : "").toMatch(
      /^MIRA \[.*\] EN \[3, -5\]$/,
    );
    expect(selectOverheads(item, lang, 1)).toEqual([]);
    expect(bubbleDurationMs("Hola")).toBe(4200);
  });

  it("emoteBubbleText drops a single final dot and capitalizes", () => {
    expect(emoteBubbleText("*sonríe.*")).toBe("*Sonríe*");
    expect(emoteBubbleText("*duda...*")).toBe("*Duda...*");
  });
});

describe("sprint 51: caritas (T4, H34)", () => {
  it("cS queues a smiley over the actor, also in fight; an ignored player's is dropped out of fight", () => {
    const base = withActors(player({ id: 38 }));
    const s = feedLines(base, "cS38|7");
    expect(s.chat.overheads).toEqual([
      { seq: 1, actorId: 38, kind: "smiley", smiley: 7 },
    ]);
    expect(selectOverheads(s, {}, 0)[0]?.durationMs).toBe(SMILEY_DURATION_MS);
    const ignored = {
      ...base,
      social: { ...base.social, ignored: ["pj38"] },
    };
    expect(feedLines(ignored, "cS38|7").chat.overheads).toBeUndefined();
    const fight = { ...ignored, fight: makeFight({ phase: "active" }) };
    expect(feedLines(fight, "cS38|7").chat.overheads).toHaveLength(1);
  });

  it("useSmiley sends BS<id> for the 15 smileys of the picker", () => {
    const s = worldState();
    const ok = handleIntent(s, { type: "useSmiley", smiley: 15 }, 0);
    expect(ok.result).toEqual({ ok: true });
    expect(ok.effects).toEqual([{ type: "send", line: "BS15" }]);
    expect(
      handleIntent(s, { type: "useSmiley", smiley: 16 }, 0).result,
    ).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});

describe("sprint 51: gestos (T6, H27)", () => {
  it("eUK plays emote<n>; 0 stops it and also hides the emote of the GM; walking ends it", () => {
    const base = withActors(player({ id: 38, emote: "1" }));
    expect(selectWorldActors(base, ACTOR_LANG).get(38)?.anim).toEqual({
      name: "emoteStatic1",
      loop: true,
      until: null,
    });
    const waving = feedLines(base, "eUK38|3");
    expect(selectWorldActors(waving, ACTOR_LANG).get(38)?.anim).toEqual({
      name: "emote3",
      loop: false,
      until: null,
    });
    const stopped = feedLines(waving, "eUK38|0");
    expect(selectWorldActors(stopped, ACTOR_LANG).get(38)?.anim).toBeNull();
    const moved = feedLines(waving, "GA0;1;38;abcfdc");
    expect(moved.actors.get(38)).not.toHaveProperty("emote");
    expect(selectWorldActors(moved, ACTOR_LANG).get(38)?.anim).toBeNull();
  });
});

describe("sprint 51: chat (T3, H33)", () => {
  it("autoCompleteName completes one name, stops at the common prefix of several", () => {
    const names = ["Dcuno", "Dcdos", "Pippop"];
    expect(autoCompleteName("/w pi", names)).toEqual({
      text: "/w Pippop ",
      full: true,
      candidates: [],
    });
    expect(autoCompleteName("hola d", names)).toEqual({
      text: "hola Dc",
      full: false,
      candidates: ["Dcdos", "Dcuno"],
    });
    expect(autoCompleteName("hola x", names)).toEqual({
      text: "hola x",
      full: false,
      candidates: [],
    });
  });

  it("selectChatNames takes party, online friends, guild and players on the map, not oneself", () => {
    const base = withActors(player({ id: 38, name: "Vecino" }));
    const s: SessionState = {
      ...base,
      social: {
        ...base.social,
        friends: new Map([
          ["a", { account: "a", online: true, name: "Amigo" }],
          ["b", { account: "b", online: false, name: "Dormido" }],
        ]),
      },
    };
    const names = selectChatNames(s);
    expect(names).toContain("Vecino");
    expect(names).toContain("Amigo");
    expect(names).not.toContain("Dormido");
    expect(names).not.toContain(s.character?.name);
  });
});

describe("sprint 51: censura (T8, H46)", () => {
  const lang = {
    lang: {
      C: { CENSORSHIP_ENABLE_INPUT: true },
      CSR: {
        "1": { c: "tonto", l: 1 },
        "2": { c: "MALO", l: 1, d: true },
        "3": null,
      },
    },
  } as unknown as LangData;

  it("censorText hides dictionary words and, with d, words that contain them", () => {
    const dict = censorDictionary(lang);
    expect(dict).not.toBeNull();
    if (dict === null) return;
    const out = censorText("eres TONTO y malísimo, requetemalo", dict);
    const words = out.split(" ");
    expect(words[0]).toBe("eres");
    expect(words[1]).toMatch(/^[%&§#+?]{5}$/);
    expect(words[2]).toBe("y");
    // «MALÍSIMO» pierde la tilde al quitar la puntuación (`avoidPonctuation`) y no contiene MALO.
    expect(words[3]).toBe("malísimo,");
    expect(words[4]).toMatch(/^[%&§#+?]{11}$/);
    // Determinista: la misma palabra da los mismos símbolos.
    expect(censorText("TONTO", dict)).toBe(censorText("tonto", dict));
    expect(censorDictionary({})).toBeNull();
    // El lang español no activa el filtro (`CENSORSHIP_ENABLE_INPUT` sin valor): no hay diccionario.
    const es = {
      lang: {
        C: { CENSORSHIP_ENABLE_INPUT: null },
        CSR: { "1": { c: "con", l: 1 } },
      },
    } as unknown as LangData;
    expect(censorDictionary(es)).toBeNull();
  });
});

describe("sprint 51: barra móvil (T2, H31)", () => {
  it("selectMovableBar returns `size` slots from position 15 of the tab", () => {
    const base = worldState();
    const s: SessionState = {
      ...base,
      spells: {
        ...base.spells,
        shortcuts: new Map([
          [15, 161],
          [17, 3],
        ]),
      },
    };
    const slots = selectMovableBar(s, "spells", 3);
    expect(slots.map((x) => x.position)).toEqual([15, 16, 17]);
    expect(slots[0]?.content).toMatchObject({ kind: "spell", spellId: 161 });
    expect(slots[1]?.content).toBeNull();
    expect(selectMovableBar(s, "items", 99)).toHaveLength(16);
    expect(selectMovableBar(s, "items", 16).at(-1)).toMatchObject({
      position: 30,
      enabled: true,
    });
  });
});
