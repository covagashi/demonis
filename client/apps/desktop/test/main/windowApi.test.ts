import { describe, expect, it } from "vitest";

import {
  createWindowApi,
  sanitizeTitle,
  type WindowLike,
} from "../../src/main/windowApi";
import { MAX_TITLE_LENGTH } from "../../src/shared/ipc";

function fakeWindow() {
  const calls: Array<[string, unknown]> = [];
  const win: WindowLike & { destroyed: boolean } = {
    destroyed: false,
    setTitle: (t) => calls.push(["setTitle", t]),
    flashFrame: (on) => calls.push(["flashFrame", on]),
    isDestroyed() {
      return this.destroyed;
    },
  };
  return { win, calls };
}

describe("window api", () => {
  it("window title is trimmed and stripped", () => {
    expect(
      sanitizeTitle("  Demonis \u0000\u0007\u001b[31m héroe\u007f\u0085  "),
    ).toBe("Demonis [31m héroe");
    expect(sanitizeTitle("a\nb\tc")).toBe("abc");
    const long = sanitizeTitle("x".repeat(MAX_TITLE_LENGTH + 50));
    expect(long).toHaveLength(MAX_TITLE_LENGTH);
    // El recorte no deja un espacio final.
    expect(sanitizeTitle(`${"x".repeat(MAX_TITLE_LENGTH - 1)}   y`)).toBe(
      "x".repeat(MAX_TITLE_LENGTH - 1),
    );
    const { win, calls } = fakeWindow();
    const api = createWindowApi(win);
    api.setTitle("  Aeren \u0000(h1)  ");
    api.setTitle(42);
    api.flashFrame(true);
    api.flashFrame("yes");
    expect(calls).toEqual([
      ["setTitle", "Aeren (h1)"],
      ["flashFrame", true],
    ]);
  });

  it("window api ignores calls once the window is destroyed", () => {
    const { win, calls } = fakeWindow();
    win.destroyed = true;
    const api = createWindowApi(win);
    api.setTitle("x");
    api.flashFrame(true);
    expect(calls).toEqual([]);
  });
});
