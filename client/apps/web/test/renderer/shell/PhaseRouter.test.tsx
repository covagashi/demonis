// @vitest-environment jsdom
import type { SessionState } from "@dc/game-core";
import { act, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { screenFor } from "../../../src/renderer/shell/PhaseRouter";
import { fakeSource, renderShell, stateWith } from "./harness";

afterEach(cleanup);

const cases: [SessionState["phase"], boolean, string][] = [
  ["idle", false, "login"],
  ["login", false, "login"],
  ["login", true, "nickname"],
  ["queue", false, "queue"],
  ["serverPick", false, "servers"],
  ["charPick", false, "characters"],
  ["entering", false, "loading"],
  ["world", false, "game"],
  ["closed", false, "login"],
];

describe("PhaseRouter", () => {
  it("PhaseRouter: renders screen for each phase", async () => {
    expect(screenFor(null)).toBe("login");
    // Con el mapa ya recibido, `entering` enseña el mundo (cargando o error de `WorldHost`).
    const withMap = stateWith(
      "entering",
      {},
      {
        map: {
          id: 7411,
          date: "",
          keyHex: "",
          loaded: false,
        } as SessionState["map"],
      },
    );
    expect(screenFor(withMap)).toBe("game");
    const source = fakeSource(stateWith("idle"));
    const { container, getByTestId } = await renderShell(source);
    for (const [phase, needsNickname, screen] of cases) {
      const state = stateWith(phase, { needsNickname });
      expect(screenFor(state)).toBe(screen);
      await act(async () => source.set(state));
      expect(
        container.querySelector("[data-screen]")?.getAttribute("data-screen"),
      ).toBe(screen);
      if (screen === "game") {
        // En el mundo, el hueco del mundo lleva lo que pasa el shell, con las zonas del HUD.
        expect(getByTestId("world")).toBeTruthy();
        for (const slot of ["hud-left", "hud-right", "hud-bottom"]) {
          expect(
            container.querySelector(`[data-slot="${slot}"]`),
          ).not.toBeNull();
        }
      }
    }
  });
});
