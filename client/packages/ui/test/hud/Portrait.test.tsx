import {
  selectApMp,
  selectBannerSheet,
  selectDisplayedHp,
} from "@dc/game-core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DEMO_LANG, demoState } from "../../src/hud/demoData";
import { Portrait, type PortraitXp } from "../../src/hud/Portrait";

afterEach(cleanup);

const XP: PortraitXp = { current: 24, max: 110, progress: 0.22 };

function renderPortrait(
  options: {
    hp?: number;
    fighting?: boolean;
    xp?: PortraitXp | null;
    mpCost?: number | null;
    onOpenSheet?: () => void;
    noCharacter?: boolean;
  } = {},
) {
  const state = demoState({
    ...(options.hp === undefined ? {} : { hp: options.hp }),
    fighting: options.fighting ?? false,
    noCharacter: options.noCharacter ?? false,
  });
  return render(
    <Portrait
      sheet={selectBannerSheet(state, DEMO_LANG)}
      hp={selectDisplayedHp(state, 0)}
      apMp={selectApMp(state)}
      xp={options.xp === undefined ? XP : options.xp}
      fighting={state.fight !== null}
      mpCost={options.mpCost ?? null}
      {...(options.onOpenSheet === undefined
        ? {}
        : { onOpenSheet: options.onOpenSheet })}
    />,
  );
}

describe("Portrait", () => {
  it("Portrait: hp number and heart medal come from the selector", () => {
    const { container } = renderPortrait({ hp: 640 });
    const meter = screen.getByRole("meter", { name: "Vida" });
    expect(meter.getAttribute("aria-valuenow")).toBe("640");
    expect(meter.getAttribute("aria-valuemax")).toBe("1071");
    // Sprint 54 (usuario): sin cifra bajo el retrato; el corazón es el medidor y lleva las cifras.
    expect(meter.getAttribute("aria-valuetext")).toBe("640 / 1 071");
    expect(meter.textContent?.trim()).toBe("60 %");
    expect(meter.getAttribute("data-medal")).toBe("hp");
    expect(container.textContent).not.toContain("640 / 1 071");
  });

  it("Portrait: medals show xp percent, ap, mp and level", () => {
    const { container } = renderPortrait();
    // Sprint 54 (usuario): sin medalla de experiencia; el aro del retrato es la experiencia.
    expect(container.querySelector('[data-medal="xp"]')).toBeNull();
    const ring = container.querySelector('[data-part="xp-bar"]');
    expect(ring?.getAttribute("role")).toBe("img");
    const fill = ring?.querySelectorAll("circle")[1];
    expect(fill?.getAttribute("stroke-dasharray")?.startsWith("70.")).toBe(
      true,
    );
    expect(fill?.getAttribute("style")).toContain("color-mix");
    expect(
      screen.getByRole("status", { name: "Puntos de acción (PA)" }).textContent,
    ).toBe(String(selectApMp(demoState())?.ap));
    expect(
      screen.getByRole("status", { name: "Puntos de movimiento (PM)" })
        .textContent,
    ).toBe(String(selectApMp(demoState())?.mp));
    expect(container.querySelector('[data-medal="level"]')?.textContent).toBe(
      "Nv 87",
    );
    expect(
      container
        .querySelector('[data-hud="portrait"]')
        ?.getAttribute("data-state"),
    ).toBe("world");
  });

  it("Portrait: xp ring uses prestige mode with the rank figures", () => {
    renderPortrait({
      xp: {
        current: 1_851_808_000,
        max: 7_407_232_000,
        progress: 0.25,
        mode: "prestige",
        rank: 2,
      },
    });
    const medal = screen.getByRole("img", {
      name: "Prestigio II: 1 851 808 000 / 7 407 232 000",
    });
    expect(medal.getAttribute("data-mode")).toBe("prestige");
    // Aro dorado fijo en Prestigio, lleno al 25 %.
    const fill = medal.querySelectorAll("circle")[1];
    expect(fill?.getAttribute("style")).toContain("--c-accent-gold");
    expect(fill?.getAttribute("stroke-dasharray")?.startsWith("80.")).toBe(
      true,
    );
    cleanup();
    renderPortrait();
    expect(
      screen
        .getByRole("img", { name: /^Nivel 87: / })
        .getAttribute("data-mode"),
    ).toBe("level");
  });

  it("Portrait: fight highlights ap and mp and shows the path cost", () => {
    const { container } = renderPortrait({ fighting: true, mpCost: 2 });
    const ap = screen.getByRole("status", { name: "Puntos de acción (PA)" });
    expect(ap.getAttribute("data-fight")).toBe("true");
    expect(ap.textContent).toBe("9");
    expect(container.querySelector('[data-part="mp-cost"]')?.textContent).toBe(
      "-2",
    );
    expect(
      container
        .querySelector('[data-hud="portrait"]')
        ?.getAttribute("data-state"),
    ).toBe("fight");
  });

  it("Portrait: quick sheet appears on hover with pods, energy and kamas", () => {
    renderPortrait();
    const exact = { normalizer: (text: string) => text };
    expect(screen.queryByText("Aldebrand")).toBeNull();
    const face = screen.getByRole("button", { name: "Ficha del personaje" });
    fireEvent.pointerEnter(face);
    expect(screen.getByText("Aldebrand")).toBeTruthy();
    expect(screen.getByText("Yopuka · nivel 87")).toBeTruthy();
    // Separador de miles de espacio fino (U+202F): sin normalizar, que Testing Library lo colapsa.
    expect(screen.getByText("2 329 / 3 671", exact)).toBeTruthy();
    expect(screen.getByText("7 466 / 10 000", exact)).toBeTruthy();
    expect(screen.getByText("84 436", exact)).toBeTruthy();
    expect(screen.getByText("Ficha del personaje (C)")).toBeTruthy();
    fireEvent.pointerLeave(face);
    expect(screen.queryByText("Aldebrand")).toBeNull();
  });

  it("Portrait: click opens the character sheet", () => {
    const onOpenSheet = vi.fn();
    renderPortrait({ onOpenSheet });
    const face = screen.getByRole("button", { name: "Ficha del personaje" });
    expect(face.getAttribute("aria-keyshortcuts")).toBe("C");
    fireEvent.click(face);
    expect(onOpenSheet).toHaveBeenCalledOnce();
  });

  it("Portrait: without character draws an empty ring and no sheet", () => {
    const { container } = renderPortrait({ noCharacter: true, xp: null });
    expect(
      container
        .querySelector('[data-hud="portrait"]')
        ?.getAttribute("data-state"),
    ).toBe("empty");
    expect(container.querySelector('[data-medal="level"]')).toBeNull();
    fireEvent.pointerEnter(
      screen.getByRole("button", { name: "Ficha del personaje" }),
    );
    expect(container.querySelector('[data-part="quick-sheet"]')).toBeNull();
  });
});
