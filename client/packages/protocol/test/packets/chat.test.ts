import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("chat packets", () => {
  it("parses cMK general with empty channel", () => {
    expect(parse("cMK|12345|Dcuno|hola a todos|")).toEqual({
      kind: "chat.message",
      channel: "",
      senderId: 12345,
      senderName: "Dcuno",
      text: "hola a todos",
      itemsData: "",
    });
    // Sin cuarto `|` (el general del servidor no reenvía los objetos).
    expect(parse("cMK|12345|Dcuno|hola")).toMatchObject({
      channel: "",
      text: "hola",
      itemsData: "",
    });
  });

  it("parses cMK whisper from F", () => {
    expect(parse("cMKF|77|Dcdos|psst")).toEqual({
      kind: "chat.message",
      channel: "F",
      senderId: 77,
      senderName: "Dcdos",
      text: "psst",
      itemsData: "",
    });
    expect(parse("cMKT|77|Dcdos|psst")).toMatchObject({ channel: "T" });
    expect(parse("cMK%|5|Ana|a mi gremio|")).toMatchObject({ channel: "%" });
  });

  it("parses cMK with items data", () => {
    expect(
      parse("cMK:|12345|Dcuno|vendo °0 y °1|2411!76#b#0#0#0d0+11!8!."),
    ).toEqual({
      kind: "chat.message",
      channel: ":",
      senderId: 12345,
      senderName: "Dcuno",
      text: "vendo °0 y °1",
      itemsData: "2411!76#b#0#0#0d0+11!8!.",
    });
    // Un `|` sobrante en los datos no desplaza campos: todo tras el cuarto `|` es itemsData.
    expect(parse("cMK|1|A|texto|x!.|y")).toMatchObject({
      text: "texto",
      itemsData: "x!.|y",
    });
  });

  it("flags a malformed cMK", () => {
    expect(parse("cMK|x|Dcuno|hola").kind).toBe("malformed");
    expect(parse("cMK|1|Dcuno").kind).toBe("malformed");
  });

  it("parses cMEf with name", () => {
    expect(parse("cMEfNadie")).toEqual({
      kind: "chat.error",
      code: "f",
      name: "Nadie",
    });
    expect(parse("cMES")).toEqual({
      kind: "chat.error",
      code: "S",
      name: "",
    });
    expect(parse("cME").kind).toBe("malformed");
  });

  it("parses cs html", () => {
    expect(parse("cs<font color='#009900'>Hola</font>")).toEqual({
      kind: "chat.server",
      html: "<font color='#009900'>Hola</font>",
    });
  });

  it("parses cC channels", () => {
    expect(parse("cC+*#%!pi$:?^")).toEqual({
      kind: "chat.channels",
      on: true,
      letters: "*#%!pi$:?^",
    });
    expect(parse("cC-*")).toEqual({
      kind: "chat.channels",
      on: false,
      letters: "*",
    });
    expect(parse("cCx*").kind).toBe("malformed");
  });

  it("parses Im with two entries and params", () => {
    expect(parse("Im0115;30|1117;Pepe~5")).toEqual({
      kind: "info.message",
      entries: [
        { type: 0, id: 115, params: ["30"] },
        { type: 1, id: 117, params: ["Pepe", "5"] },
      ],
    });
    expect(parse("Im06")).toEqual({
      kind: "info.message",
      entries: [{ type: 0, id: 6, params: [] }],
    });
    expect(parse("Im9115").kind).toBe("malformed");
  });

  it("parses M server message", () => {
    expect(parse("M10")).toEqual({ kind: "info.server", raw: "10" });
    expect(parse("M145|Hola\nmundo")).toEqual({
      kind: "info.server",
      raw: "145|Hola\nmundo",
    });
  });

  it("parses IC compass", () => {
    expect(parse("IC-5|12")).toEqual({
      kind: "info.compass",
      x: -5,
      y: 12,
    });
  });

  it("parses IC clear", () => {
    expect(parse("IC|")).toEqual({ kind: "info.compass", clear: true });
    expect(parse("IC3|x").kind).toBe("malformed");
  });

  it("emits BM and cC", () => {
    expect(out.chat.say("*", "hola", "")).toBe("BM*|hola|");
    expect(out.chat.say("Dcdos", "psst", "")).toBe("BMDcdos|psst|");
    expect(out.chat.say(":", "vendo °0", "2411!.")).toBe("BM:|vendo °0|2411!.");
    expect(out.chat.channel("%", true)).toBe("cC+%");
    expect(out.chat.channel("i", false)).toBe("cC-i");
    expect(() => out.chat.channel("", true)).toThrow(RangeError);
    expect(() => out.chat.channel("pi", true)).toThrow(RangeError);
  });
});
