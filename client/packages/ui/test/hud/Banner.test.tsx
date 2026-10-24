import {
  type SessionState,
  selectApMp,
  selectBannerSheet,
  selectDisplayedHp,
  selectMinimap,
  selectQuickBar,
  selectXpBar,
  selectXpProgress,
} from "@dc/game-core";
import { cleanup, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Banner } from "../../src/hud/Banner";
import { DEMO_LANG, demoState } from "../../src/hud/demoData";

function renderBanner(state: SessionState, now = 0, prestige = false) {
  const xp = state.stats?.xp;
  const bar = selectXpBar(state);
  return render(
    <Banner
      sessionId={state.sessionId}
      sheet={selectBannerSheet(state, DEMO_LANG)}
      hp={selectDisplayedHp(state, now)}
      apMp={selectApMp(state)}
      xp={
        xp === undefined
          ? null
          : prestige
            ? {
                current: state.demonis.prestige?.xp ?? 0,
                max: state.demonis.prestige?.needed ?? 0,
                progress: bar.progress,
                mode: bar.mode,
                rank: bar.mode === "prestige" ? bar.rank : null,
              }
            : {
                current: xp.current,
                max: xp.max,
                progress: selectXpProgress(state),
              }
      }
      fighting={state.fight !== null}
      minimap={{ cells: selectMinimap(state, DEMO_LANG, []) }}
      menu={{ onOpenPanel: vi.fn() }}
      quickBar={{
        tab: "spells",
        page: 1,
        slots: selectQuickBar(state, "spells", 1),
        onTabChange: vi.fn(),
        onPageChange: vi.fn(),
        onIntent: vi.fn(),
      }}
    />,
  );
}

describe("XpBar", () => {
  it("XpBar uses prestige mode at level 200", () => {
    const base = demoState();
    const none = {
      vitality: 0,
      attributes: 0,
      damage: 0,
      percentDamage: 0,
      resistancePercent: 0,
      range: 0,
    };
    const state: SessionState = {
      ...base,
      character:
        base.character === null ? null : { ...base.character, level: 200 },
      demonis: {
        ...base.demonis,
        prestige: {
          rank: 2,
          max: 10,
          xp: 1_851_808_000,
          needed: 7_407_232_000,
          remaining: 5_555_424_000,
          percent: 2500,
          enabled: true,
          bonus: none,
          next: none,
          tiers: null,
        },
      },
    };
    expect(selectXpBar(state)).toEqual({
      mode: "prestige",
      rank: 2,
      progress: 0.25,
    });
    renderBanner(state, 0, true);
    const bar = screen.getByRole("img", {
      name: "Prestigio II: 1\u202F851\u202F808\u202F000 / 7\u202F407\u202F232\u202F000",
    });
    expect(bar.getAttribute("data-mode")).toBe("prestige");
    // Con nivel 200 pero sin Prestigio, la barra es la de nivel.
    cleanup();
    renderBanner({ ...state, demonis: { ...state.demonis, prestige: null } });
    expect(
      screen
        .getByRole("img", { name: /^Nivel 200: / })
        .getAttribute("data-mode"),
    ).toBe("level");
  });
});

describe("Banner", () => {
  it("Banner: renders hp from selector", () => {
    const state = demoState({ hp: 640 });
    expect(selectDisplayedHp(state, 0)).toEqual({ current: 640, max: 1071 });
    renderBanner(state);
    const heart = screen.getByRole("meter", { name: "Vida" });
    expect(heart.getAttribute("aria-valuenow")).toBe("640");
    expect(heart.getAttribute("aria-valuemax")).toBe("1071");
    expect(heart.textContent).toBe("640" + "1\u202F071");
  });

  it("Banner: shows pods energy and kamas", () => {
    renderBanner(demoState());
    expect(screen.getByText("Aldebrand")).toBeTruthy();
    expect(screen.getByText("Yopuka · nivel 87")).toBeTruthy();
    // Separador de miles de espacio fino (U+202F): sin normalizar, que Testing Library lo colapsa.
    const exact = { normalizer: (text: string) => text };
    expect(screen.getByText("2\u202F329 / 3\u202F671", exact)).toBeTruthy();
    expect(screen.getByText("7\u202F466 / 10\u202F000", exact)).toBeTruthy();
    expect(screen.getByText("84\u202F436", exact)).toBeTruthy();
  });

  it("Banner: fight highlights ap and mp from GTM", () => {
    renderBanner(demoState({ fighting: true }));
    const ap = screen.getByRole("status", { name: "Puntos de acción (PA)" });
    expect(ap.getAttribute("data-fight")).toBe("true");
    expect(ap.textContent).toBe("9");
    expect(screen.getByRole("region").getAttribute("data-state")).toBe("fight");
  });

  it("Banner: without character shows skeletons", () => {
    renderBanner(demoState({ noCharacter: true }));
    expect(screen.getByRole("region").getAttribute("data-state")).toBe("empty");
    expect(screen.queryByText("Aldebrand")).toBeNull();
  });
});
