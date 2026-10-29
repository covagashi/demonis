import { describe, expect, it } from "vitest";

import { parseChatInput } from "../../src/chat/commands";
import { resolveInfo, splitMessage } from "../../src/chat/inline";
import { linePrefix, selectChatLines } from "../../src/chat/model";
import { sanitizeServerHtml } from "../../src/chat/sanitize";
import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { deepFreeze, feed, worldState } from "../helpers";

/** Claves reales de `assets-out/lang/es` (lang plano e `items.I.u`). */
const LANG: LangData = {
  lang: {
    INFOS_115:
      "Este canal está restringido para mejorar su visibilidad. Podrás enviar un nuevo mensaje dentro de %1 segundos. \nNo por eso estás autorizado a saturar este canal.",
    INFOS_21: "Has conseguido %1 '%2'.",
    INFOS_22: "Has perdido %1 '%2'.",
  },
  items: {
    I: { u: { "2411": { n: "Sombrero del jalató ", l: 10 } } },
  },
};

describe("parseChatInput", () => {
  it("parseChatInput: /w needs a name", () => {
    expect(parseChatInput("/w", "*")).toEqual({
      kind: "error",
      reason: "missingName",
    });
    expect(parseChatInput("/w Dcdos hola que tal", "*")).toEqual({
      kind: "send",
      dest: "Dcdos",
      text: "hola que tal",
    });
  });

  it("parseChatInput: /p alone sets default party", () => {
    expect(parseChatInput("/p", "*")).toEqual({
      kind: "setDefault",
      dest: "$",
    });
    expect(parseChatInput("/P hola", "*")).toEqual({
      kind: "send",
      dest: "$",
      text: "hola",
    });
  });

  it("parseChatInput: /me wraps with asterisks", () => {
    expect(parseChatInput("/me baila", "%")).toEqual({
      kind: "send",
      dest: "*",
      text: "*baila*",
    });
  });

  it("parseChatInput: /think prefixes THINK", () => {
    expect(parseChatInput("/think qué calor", "%")).toEqual({
      kind: "send",
      dest: "*",
      text: "!THINK!qué calor",
    });
  });

  it("parseChatInput: /m is unknown", () => {
    expect(parseChatInput("/m hola", "*")).toMatchObject({
      kind: "error",
      reason: "unknownCommand",
    });
  });

  it("parseChatInput: plain, dot and empty", () => {
    expect(parseChatInput("hola", "%")).toEqual({
      kind: "send",
      dest: "%",
      text: "hola",
    });
    expect(parseChatInput(".edge", "%")).toEqual({
      kind: "send",
      dest: "*",
      text: ".edge",
    });
    expect(parseChatInput("   ", "*")).toEqual({
      kind: "error",
      reason: "empty",
    });
  });
});

describe("splitMessage", () => {
  it("splitMessage: replaces degree index by item part", () => {
    expect(splitMessage("vendo °0", "2411!76#b#0#0#0d0+11", LANG)).toEqual([
      { t: "text", v: "vendo " },
      {
        t: "item",
        templateId: 2411,
        effects: "76#b#0#0#0d0+11",
        name: "Sombrero del jalató",
        level: 10,
      },
    ]);
  });

  it("splitMessage: keeps dangling degree as text", () => {
    expect(splitMessage("a °1 b", "2411!.", LANG)).toEqual([
      { t: "text", v: "a °1 b" },
    ]);
  });

  it("splitMessage: parses [6,-24] and [6, -24]", () => {
    expect(splitMessage("ven [6,-24] o [6, -24]", "", LANG)).toEqual([
      { t: "text", v: "ven " },
      { t: "pos", x: 6, y: -24 },
      { t: "text", v: " o " },
      { t: "pos", x: 6, y: -24 },
    ]);
  });

  it("splitMessage: emote, think and position limit", () => {
    expect(splitMessage("*baila*", "", LANG)).toEqual([
      { t: "emote", v: "baila" },
    ]);
    expect(splitMessage("!THINK!mmm", "", LANG)).toEqual([
      { t: "think", v: "mmm" },
    ]);
    const many = Array.from({ length: 11 }, () => "[1,2]").join("");
    const parts = splitMessage(many, "", LANG);
    expect(parts.filter((p) => p.t === "pos")).toHaveLength(10);
    expect(parts[parts.length - 1]).toEqual({ t: "text", v: "[1,2]" });
  });
});

describe("resolveInfo", () => {
  it("resolveInfo: substitutes %1 and %2", () => {
    const lang: LangData = { lang: { INFOS_9: "a %1 y %2 y %1" } };
    expect(resolveInfo({ type: 0, id: 9, params: ["x", "y"] }, lang)).toEqual([
      { t: "text", v: "a x y y y x" },
    ]);
    expect(resolveInfo({ type: 0, id: 115, params: ["30"] }, LANG)).toEqual([
      {
        t: "text",
        v: "Este canal está restringido para mejorar su visibilidad. Podrás enviar un nuevo mensaje dentro de 30 segundos. \nNo por eso estás autorizado a saturar este canal.",
      },
    ]);
  });

  it("resolveInfo: Im022 shows item name", () => {
    expect(
      resolveInfo({ type: 0, id: 22, params: ["3", "2411"] }, LANG),
    ).toEqual([{ t: "text", v: "Has perdido 3 'Sombrero del jalató'." }]);
  });

  it("Im034 renders bold instead of raw tags", () => {
    const lang: LangData = {
      lang: { INFOS_34: "Has perdido <b>%1</b> puntos de energía." },
    };
    expect(resolveInfo({ type: 0, id: 34, params: ["1000"] }, lang)).toEqual([
      { t: "text", v: "Has perdido " },
      { t: "text", v: "1000", bold: true },
      { t: "text", v: " puntos de energía." },
    ]);
  });

  it("resolveInfo: unknown key falls back", () => {
    expect(resolveInfo({ type: 1, id: 999, params: ["a", "b"] }, LANG)).toEqual(
      [{ t: "text", v: "Mensaje ERROR_999 (a, b)" }],
    );
    expect(resolveInfo({ type: 2, id: 1, params: [] }, {})).toEqual([
      { t: "text", v: "Mensaje PVP_1" },
    ]);
  });
});

describe("sanitizeServerHtml", () => {
  it("sanitizeServerHtml: drops script tag keeps text", () => {
    expect(
      sanitizeServerHtml("hola <script>alert(1)</script>&lt;x&gt; &amp;"),
    ).toEqual([{ t: "text", v: "hola alert(1)<x> &" }]);
  });

  it("sanitizeServerHtml: keeps font color as data", () => {
    expect(
      sanitizeServerHtml(
        "<font color='#B9121B'><b>Navigation :</b> utilisez .edge gauche|droite.</font>",
      ),
    ).toEqual([
      { t: "text", v: "Navigation :", color: "#B9121B", bold: true },
      { t: "text", v: " utilisez .edge gauche|droite.", color: "#B9121B" },
    ]);
  });

  it("sanitizeServerHtml: br and bad color", () => {
    expect(sanitizeServerHtml("a<br>b<font color='red'>c</font>")).toEqual([
      { t: "text", v: "a\nbc" },
    ]);
  });
});

describe("linePrefix", () => {
  it("linePrefix: channel texts", () => {
    expect(linePrefix("F", "Dcuno")).toBe("de Dcuno:");
    expect(linePrefix("T", "Dcdos")).toBe("a Dcdos:");
    expect(linePrefix("#", "x")).toBe("(Equipo)");
    expect(linePrefix("$", "x")).toBe("(Grupo)");
    expect(linePrefix("%", "x")).toBe("(Gremio)");
    expect(linePrefix("!", "x")).toBe("(Alineación)");
    expect(linePrefix("?", "x")).toBe("(Reclutamiento)");
    expect(linePrefix(":", "x")).toBe("(Comercio)");
    expect(linePrefix("^", "x")).toBe("(Incarnam)");
    expect(linePrefix("@", "x")).toBe("(Canal privado)");
    expect(linePrefix("*", "x")).toBe("");
  });
});

describe("chat model in the reducer", () => {
  const world = () => deepFreeze(worldState());

  it("cMK keeps item data and the selector resolves names with the lang", () => {
    const s = feed(reduce, world(), [
      "cMKF|38|Dcuno|vendo °0 en [6,-24]|2411!76#b#0#0#0d0+11",
    ]);
    const line = s.chat.lines[0];
    expect(line?.itemsData).toBe("2411!76#b#0#0#0d0+11");
    const [resolved] = selectChatLines(s, LANG);
    expect(resolved?.parts).toEqual([
      { t: "text", v: "vendo " },
      {
        t: "item",
        templateId: 2411,
        effects: "76#b#0#0#0d0+11",
        name: "Sombrero del jalató",
        level: 10,
      },
      { t: "text", v: " en " },
      { t: "pos", x: 6, y: -24 },
    ]);
  });

  it("cs recovers the color and Im makes lines by type", () => {
    const s = feed(reduce, world(), [
      "cs<font color='#B9121B'>Aviso|ok</font>",
      "Im0115;31|1999",
    ]);
    expect(s.chat.lines[0]?.parts).toEqual([
      { t: "text", v: "Aviso|ok", color: "#B9121B" },
    ]);
    expect(s.chat.lines.map((l) => l.kind)).toEqual([
      "server",
      "info",
      "error",
    ]);
    const resolved = selectChatLines(s, LANG);
    expect(resolved[1]?.parts[0]).toMatchObject({
      t: "text",
      v: expect.stringContaining("dentro de 31 segundos"),
    });
    expect(resolved[2]?.parts).toEqual([{ t: "text", v: "Mensaje ERROR_999" }]);
  });
});
