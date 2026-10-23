import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import { deepFreeze, feed, worldState } from "../helpers";

const world = () => deepFreeze(worldState());

describe("chat reducer", () => {
  it("chat: general, emote and think lines", () => {
    const s = feed(
      reduce,
      world(),
      [
        "cMK|12|Dcdos|hola|",
        "cMK|12|Dcdos|*se ríe*|",
        "cMK|12|Dcdos|!THINK!mmm|",
        "cMK|12|Dcdos|*|",
      ],
      500,
    );
    expect(s.chat.lines.map((l) => [l.kind, l.channel, l.parts])).toEqual([
      ["message", "*", [{ t: "text", v: "hola" }]],
      ["emote", "*", [{ t: "emote", v: "se ríe" }]],
      ["think", "*", [{ t: "think", v: "mmm" }]],
      ["message", "*", [{ t: "text", v: "*" }]],
    ]);
    expect(s.chat.lines[0]).toMatchObject({
      id: 0,
      at: 500,
      senderId: 12,
      senderName: "Dcdos",
    });
    expect(s.chat.lines.map((l) => l.id)).toEqual([0, 1, 2, 3]);
  });

  it("chat: whispers and group channels keep their letter", () => {
    const s = feed(reduce, world(), [
      "cMKF|12|Dcdos|psst",
      "cMKT|12|Dcdos|psst",
      "cMK%|12|Dcdos|gremio|",
    ]);
    expect(s.chat.lines.map((l) => [l.kind, l.channel])).toEqual([
      ["whisperFrom", "F"],
      ["whisperTo", "T"],
      ["message", "%"],
    ]);
  });

  it("chat: error and server lines carry plain text, never html", () => {
    const s = feed(reduce, world(), [
      "cMEfNadie",
      "cs<font color='#FF0000'>Aviso <b>importante</b></font>",
    ]);
    expect(s.chat.lines.map((l) => l.kind)).toEqual(["error", "server"]);
    expect(s.chat.lines[0]?.senderName).toBe("Nadie");
    expect(s.chat.lines[1]?.parts).toEqual([
      { t: "text", v: "Aviso ", color: "#FF0000" },
      { t: "text", v: "importante", color: "#FF0000", bold: true },
    ]);
  });

  it("chat: keeps at most 1000 lines, oldest dropped", () => {
    let s = world();
    for (let i = 0; i < 1003; i++) {
      s = feed(reduce, s, [`cMK|1|A|m${i}|`], i);
    }
    expect(s.chat.lines).toHaveLength(1000);
    expect(s.chat.lines[0]?.parts).toEqual([{ t: "text", v: "m3" }]);
    expect(s.chat.lines[999]?.id).toBe(1002);
  });

  it("chat: cC adds and removes channel letters", () => {
    let s = feed(reduce, world(), ["cC+*#%!pi$:?^"]);
    expect(s.chat.channels).toBe("*#%!pi$:?^");
    s = feed(reduce, s, ["cC-%", "cC+%", "cC+*"]);
    expect(s.chat.channels).toBe("*#!pi$:?^%");
    // Sin cambios: mismo objeto de estado.
    expect(feed(reduce, s, ["cC+*"])).toBe(s);
  });

  it("chat: cME, M and IC become lines or compass state", () => {
    const s = feed(reduce, world(), ["cMEfNadie", "cMEx", "M10", "M17"]);
    expect(s.chat.lines.map((l) => [l.kind, l.parts])).toEqual([
      ["error", [{ t: "text", v: "Nadie no está conectado" }]],
      ["error", [{ t: "text", v: "No se pudo enviar el mensaje a " }]],
      [
        "info",
        [{ t: "text", v: "Espera un momento antes de volver a escribir" }],
      ],
      ["info", [{ t: "text", v: "Mensaje del servidor (M17)" }]],
    ]);
    const c = feed(reduce, s, ["IC12|-3"]);
    expect(c.chat.compass).toEqual({ x: 12, y: -3 });
    const cleared = feed(reduce, c, ["IC|"]);
    expect("compass" in cleared.chat).toBe(false);
  });
});
