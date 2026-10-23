import { describe, expect, it } from "vitest";

import { extractConnectName } from "../../src/chat/friendConnect";
import { reduce } from "../../src/reduce";
import { deepFreeze, feed, worldState } from "../helpers";

const LINE =
  "Im0143;Vevolan (<b><a href='asfunction:onHref,ShowPlayerPopupMenu,Kirita'>Kirita</a></b>)";

describe("friend connection notice", () => {
  it("extracts name from Im0143 without html", () => {
    expect(
      extractConnectName({
        type: 0,
        id: 143,
        params: [
          "Vevolan (<b><a href='asfunction:onHref,ShowPlayerPopupMenu,Kirita'>Kirita</a></b>)",
        ],
      }),
    ).toEqual({ account: "Vevolan", name: "Kirita" });
    expect(
      extractConnectName({ type: 0, id: 143, params: ["<b>x</b>"] }),
    ).toBeNull();
    expect(
      extractConnectName({ type: 0, id: 144, params: ["a (b)"] }),
    ).toBeNull();
  });

  it("chat: Im0143 becomes an event line on channel e with plain text", () => {
    const s = feed(reduce, deepFreeze(worldState()), [LINE], 700);
    expect(s.chat.lines).toHaveLength(1);
    const line = s.chat.lines[0];
    expect(line).toMatchObject({ channel: "e", kind: "event", at: 700 });
    expect(line?.parts).toEqual([
      { t: "text", v: "Tu amigo Vevolan (Kirita) se ha conectado" },
    ]);
    expect(JSON.stringify(line)).not.toMatch(/[<>]|asfunction/);
  });

  it("chat: a malformed Im0143 never leaks html", () => {
    const s = feed(reduce, deepFreeze(worldState()), ["Im0143;<b>Raro</b>"]);
    expect(JSON.stringify(s.chat.lines[0]?.parts)).not.toMatch(/[<>]/);
    expect(s.chat.lines[0]?.channel).toBe("e");
  });
});
