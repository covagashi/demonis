import { describe, expect, it } from "vitest";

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
});
