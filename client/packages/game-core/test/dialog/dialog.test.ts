import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { selectDialogView } from "../../src/selectors/dialog";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

// Capturas reales en `fixtures/golden/heroes/quest-sync.jsonl`: `DC-2`, `DCK-2`,
// `DQ3772|3400`, `DR3772|3400`, `DV`; PNJ plantilla 876 (id -2) en el mapa 10305.
const NPC =
  "GM|+277;1;0;-2;876;-4;9059^100;0;bfd284;603425;6ca347;0,0,0,0,0;-1;0";

const LANG: LangData = {
  npc: { N: { d: { "876": { n: "Kelog" } } } },
  dialog: {
    D: {
      q: {
        "3254": "Hola, #1. ¿Qué buscas#2?",
        "3772": "Buenas.",
        "12": "Fin.",
      },
      a: { "2945": "Ver el mapa", "2946": "Nada de #1", "3400": "Adiós" },
    },
  },
};

const sent = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

const world = (): SessionState => feed(reduce, worldState(), [NPC]);
const opened = (q = "DQ3254;Aeren|2945;2946"): SessionState =>
  feed(reduce, world(), ["DCK-2", q]);

describe("dialog", () => {
  it("opens with DCK, updates with DQ and closes with DV", () => {
    const open = feed(reduce, world(), ["DCK-2"]);
    expect(open.dialog).toEqual({
      npcActorId: -2,
      npcTemplateId: 876,
      questionId: null,
      args: [],
      answers: [],
      pending: true,
    });
    const asked = feed(reduce, open, ["DQ3254;Aeren|2945;2946"]);
    expect(asked.dialog).toMatchObject({
      questionId: 3254,
      args: ["Aeren"],
      answers: [2945, 2946],
      pending: false,
    });
    expect(feed(reduce, asked, ["DV"]).dialog).toBeNull();
  });

  it("closes the dialog when an exchange is created", () => {
    expect(feed(reduce, opened(), ["ECK5"]).dialog).toBeNull();
  });

  it("dialog shows local text for answer 53000", () => {
    const state = opened("DQ3254;Aeren|53000;2945");
    const local = { 53000: "Ver Gladiatrool" };
    // sin textos locales, el id desconocido sigue saliendo como «Respuesta <id>»
    expect(selectDialogView(state, LANG)?.answers[0]).toEqual({
      id: 53000,
      text: "Respuesta 53000",
    });
    // con textos locales sale el local; el lang manda cuando conoce el id
    expect(selectDialogView(state, LANG, local)?.answers).toEqual([
      { id: 53000, text: "Ver Gladiatrool" },
      { id: 2945, text: "Ver el mapa" },
    ]);
  });

  it("selects the view with lang and #n arguments", () => {
    const view = selectDialogView(opened(), LANG);
    expect(view).toEqual({
      npcName: "Kelog",
      question: "Hola, Aeren. ¿Qué buscas?",
      answers: [
        { id: 2945, text: "Ver el mapa" },
        { id: 2946, text: "Nada de Aeren" },
      ],
    });
    expect(selectDialogView(world(), LANG)).toBeNull();
    const unknown = selectDialogView(opened("DQ99|7"), LANG);
    expect(unknown?.question).toBe("Pregunta 99");
    expect(unknown?.answers).toEqual([{ id: 7, text: "Respuesta 7" }]);
  });

  it("talks to an npc and rejects talking when busy", () => {
    const talk = handleIntent(
      world(),
      { type: "talkTo", actorId: -2 },
      0,
      LANG,
    );
    expect(talk.result).toEqual({ ok: true });
    expect(sent(talk.effects)).toEqual(["DC-2"]);
    expect(
      handleIntent(world(), { type: "talkTo", actorId: -9 }, 0, LANG).result,
    ).toEqual({ ok: false, reason: "notFound" });
    const trading = feed(reduce, world(), ["ECK1"]);
    expect(
      handleIntent(trading, { type: "talkTo", actorId: -2 }, 0, LANG).result,
    ).toEqual({ ok: false, reason: "busy" });
    const fighting = { ...world(), fight: {} } as unknown as SessionState;
    expect(
      handleIntent(fighting, { type: "talkTo", actorId: -2 }, 0, LANG).result,
    ).toEqual({ ok: false, reason: "fight" });
  });

  it("answers an offered answer and sets pending", () => {
    const res = handleIntent(
      opened(),
      { type: "answer", answerId: 2946 },
      0,
      LANG,
    );
    expect(res.result).toEqual({ ok: true });
    expect(sent(res.effects)).toEqual(["DR3254|2946"]);
    expect(res.state.dialog?.pending).toBe(true);
    const again = handleIntent(
      res.state,
      { type: "answer", answerId: 2945 },
      0,
      LANG,
    );
    expect(again.result).toEqual({ ok: false, reason: "busy" });
  });

  it("rejects answer not offered", () => {
    const res = handleIntent(
      opened(),
      { type: "answer", answerId: 9999 },
      0,
      LANG,
    );
    expect(res.result).toEqual({ ok: false, reason: "invalid" });
    expect(res.effects).toEqual([]);
    expect(
      handleIntent(world(), { type: "answer", answerId: 1 }, 0, LANG).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("leaves the dialog with DV", () => {
    const res = handleIntent(opened(), { type: "leaveDialog" }, 0, LANG);
    expect(sent(res.effects)).toEqual(["DV"]);
    expect(
      handleIntent(world(), { type: "leaveDialog" }, 0, LANG).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("replays the quest-sync golden", () => {
    const mid = feed(reduce, world(), ["DCK-2", "DQ3772|3400"]);
    expect(mid.dialog).toMatchObject({ questionId: 3772, answers: [3400] });
    expect(
      handleIntent(mid, { type: "answer", answerId: 3400 }, 0, LANG).effects,
    ).toEqual([{ type: "send", line: "DR3772|3400" }]);
    expect(feed(reduce, mid, ["DV"]).dialog).toBeNull();
  });
});
