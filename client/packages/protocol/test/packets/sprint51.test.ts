import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer } from "../../src/registry";

describe("sprint 51: caritas", () => {
  it("emits BS<id> and refuses ids that are not positive integers", () => {
    // `GameClient.java:2227-2228` lee `packet.substring(2)`.
    expect(out.chat.smiley(7)).toBe("BS7");
    expect(() => out.chat.smiley(0)).toThrow(RangeError);
    expect(() => out.chat.smiley(1.5)).toThrow(RangeError);
  });

  it("parses cS<id>|<smiley> (SocketManager.java:1155-1159)", () => {
    expect(parseServer("cS38|7", DEFAULT_PARSE_CONTEXT)).toEqual({
      kind: "chat.smiley",
      actorId: 38,
      smiley: 7,
    });
    // `cs` (texto del servidor) sigue siendo otro paquete.
    expect(parseServer("cs<b>hola</b>", DEFAULT_PARSE_CONTEXT).kind).toBe(
      "chat.server",
    );
  });
});
