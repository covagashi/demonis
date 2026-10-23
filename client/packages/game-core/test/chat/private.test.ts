import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import { feed, worldState } from "../helpers";

describe("private conversations", () => {
  it("routes F and T to private conversations", () => {
    const state = feed(reduce, worldState(), [
      "cMKF|5|Vevolan|hola|",
      "cMKT|6|Vevolan|vale|",
    ]);
    const conv = state.chat.privates.get("Vevolan");
    expect(conv?.map((l) => l.text)).toEqual(["hola", "vale"]);
    expect(state.chat.unread.get("private:Vevolan")).toBe(1);
    // Los privados siguen en el registro general.
    expect(state.chat.lines.map((l) => l.kind)).toEqual([
      "whisperFrom",
      "whisperTo",
    ]);
  });

  it("keeps cs html out of any private conversation", () => {
    const state = feed(reduce, worldState(), ["cs<script>x</script>"]);
    expect(state.chat.privates.size).toBe(0);
  });

  it("closePrivateChat removes the conversation and its unread count", () => {
    const state = feed(reduce, worldState(), ["cMKF|5|Vevolan|hola|"]);
    const out = handleIntent(
      state,
      { type: "closePrivateChat", name: "vevolan" },
      0,
    );
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([]);
    expect(out.state.chat.privates.has("Vevolan")).toBe(false);
    expect(out.state.chat.unread.has("private:Vevolan")).toBe(false);
    // El registro general conserva los mensajes.
    expect(out.state.chat.lines).toHaveLength(1);
    const again = handleIntent(
      out.state,
      { type: "closePrivateChat", name: "Vevolan" },
      0,
    );
    expect(again.result.ok).toBe(false);
  });
});
