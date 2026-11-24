// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  initialServer,
  populationOf,
  toServerCards,
} from "../../../src/renderer/screens/servers";
import { fakeServices, fakeSource, renderShell, stateWith } from "./harness";

afterEach(cleanup);

const servers = stateWith("serverPick", {
  name: "dctest1",
  servers: [
    { id: 2, state: 1, completion: 110, canLog: true },
    { id: 601, state: 0, completion: 110, canLog: true },
  ],
  serverCharacters: [{ id: 2, characters: 3 }],
});

describe("ServerSelectScreen", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("ServerSelectScreen: disabled card shows reason tooltip", async () => {
    const source = fakeSource(servers);
    await renderShell(source);
    const off = screen.getByRole("radio", { name: /Eratz/ });
    expect(off.getAttribute("aria-disabled")).toBe("true");
    expect(off.dataset.lock).toBe("offline");
    fireEvent.pointerEnter(off, { pointerType: "mouse" });
    fireEvent.mouseEnter(off);
    fireEvent.mouseMove(off);
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(
      screen.getByText("El servidor está apagado.", {
        selector: "[role=tooltip], div",
      }),
    ).toBeTruthy();
    // No se puede entrar en él, ni con doble clic.
    fireEvent.doubleClick(off);
    expect(source.intents).toEqual([]);
  });

  it("ServerSelectScreen: a double click on an online card enters it, once", async () => {
    const source = fakeSource(servers);
    await renderShell(source);
    const pippop = screen.getByRole("radio", { name: /Pippop/ });
    // El navegador manda click (detail 1), click (detail 2) y dblclick; el segundo clic puede perder
    // el dblclick si la tarjeta se mueve bajo el puntero: se entra con el segundo clic.
    fireEvent.click(pippop, { detail: 1 });
    expect(source.intents).toEqual([]);
    fireEvent.click(pippop, { detail: 2 });
    expect(source.intents).toEqual([{ type: "selectServer", serverId: 2 }]);
  });

  it("ServerSelectScreen: no empty portraits and no double click hint", async () => {
    await renderShell(fakeSource(servers));
    expect(screen.queryByText(/Doble clic/)).toBeNull();
    expect(document.querySelector("[data-part=portraits]")).toBeNull();
    expect(screen.getByText(/Tienes 3 personajes en Pippop/)).toBeTruthy();
  });

  it("ServerSelectScreen: Apoyar opens the Ko-fi page only when it is configured", async () => {
    await renderShell(fakeSource(servers));
    expect(
      screen.queryByRole("button", { name: "Apoyar a Pippop" }),
    ).toBeNull();
    cleanup();

    const openExternal = vi.fn();
    const services = fakeServices({
      web: {
        register: null,
        recover: null,
        support: "https://ko-fi.com/pippop",
      },
      openExternal,
    });
    await renderShell(fakeSource(servers), services);
    fireEvent.click(screen.getByRole("button", { name: "Apoyar a Pippop" }));
    expect(openExternal).toHaveBeenCalledWith("https://ko-fi.com/pippop");
    expect(
      screen.getByText(/código de apoyo lo verás dentro del juego/),
    ).toBeTruthy();
  });

  it("ServerSelectScreen: preselects Pippop and enters with Jugar", async () => {
    const source = fakeSource(servers);
    await renderShell(source);
    const pippop = screen.getByRole("radio", { name: /Pippop/ });
    expect(pippop.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("Cuenta").textContent).toContain("dctest1");
    fireEvent.click(screen.getByRole("button", { name: "Jugar" }));
    expect(source.intents).toEqual([{ type: "selectServer", serverId: 2 }]);
  });

  it("servers: population and initial choice", () => {
    expect(populationOf(110)).toBe(0);
    expect(populationOf(4)).toBe(4);
    const cards = toServerCards(
      [
        {
          id: 601,
          name: "Eratz",
          state: "online",
          canEnter: true,
          characters: 1,
        },
        {
          id: 2,
          name: "Demonis",
          state: "online",
          canEnter: true,
          characters: 0,
        },
      ],
      new Map(),
      {},
      { 2: { name: "Pippop" } },
    );
    expect(cards.map((c) => c.name)).toEqual(["Eratz", "Pippop"]);
    // Un único servidor en línea con personajes se preselecciona.
    expect(initialServer(cards)).toBe(601);
  });
});
