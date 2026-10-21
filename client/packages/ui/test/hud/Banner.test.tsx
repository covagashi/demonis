import {
  type SessionState,
  selectApMp,
  selectBannerSheet,
  selectDisplayedHp,
  selectMinimap,
  selectQuickBar,
  selectXpProgress,
} from "@dc/game-core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { formatNumber } from "../../src/format";
import { Banner } from "../../src/hud/Banner";
import { DEMO_LANG, demoState } from "../../src/hud/demoData";

function renderBanner(state: SessionState, now = 0) {
  const xp = state.stats?.xp;
  return render(
    <Banner
      sessionId={state.sessionId}
      sheet={selectBannerSheet(state, DEMO_LANG)}
      hp={selectDisplayedHp(state, now)}
      apMp={selectApMp(state)}
      xp={
        xp === undefined
          ? null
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

describe("Banner", () => {
  it("Banner: renders hp from selector", () => {
    const state = demoState({ hp: 640 });
    expect(selectDisplayedHp(state, 0)).toEqual({ current: 640, max: 1071 });
    renderBanner(state);
    const heart = screen.getByRole("meter", { name: "Vida" });
    expect(heart.getAttribute("aria-valuenow")).toBe("640");
    expect(heart.getAttribute("aria-valuemax")).toBe("1071");
    expect(heart.textContent).toBe(`640${formatNumber(1071)}`);
  });

  it("Banner: shows pods energy and kamas", () => {
    renderBanner(demoState());
    expect(screen.getByText("Aldebrand")).toBeTruthy();
    expect(screen.getByText("Yopuka · nivel 87")).toBeTruthy();
    // Separador de miles de espacio fino (U+202F): sin normalizar, que Testing Library lo colapsa.
    const exact = { normalizer: (text: string) => text };
    const n = formatNumber;
    expect(screen.getByText(`${n(2329)} / ${n(3671)}`, exact)).toBeTruthy();
    expect(screen.getByText(`${n(7466)} / ${n(10000)}`, exact)).toBeTruthy();
    expect(screen.getByText(n(84436), exact)).toBeTruthy();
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
