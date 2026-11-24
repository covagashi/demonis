import {
  type AchievementList,
  type AchievementsState,
  createAchievementsState,
  type Intent,
} from "@dc/game-core";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import {
  AchievementsWindow,
  type AchievementsWindowProps,
  PinnedAchievements,
} from "../../src/panels/achievements";

const CATEGORIES = [
  { name: "Síntesis", done: 11, total: 184, points: 31 },
  { name: "Progression", done: 6, total: 11, points: 6 },
  { name: "Monstres", done: 0, total: 39, points: 0 },
];

function entry(id: number, state: 0 | 1 | 2 | 3, name = `Logro ${id}`) {
  return {
    id,
    name,
    state,
    done: state === 0 ? 0 : 1,
    total: 1,
    level: 10,
    points: 1,
    sourceId: id,
    description: "Atteindre le niveau 10.",
    percent: state === 0 ? 0 : 100,
  };
}

function list(over: Partial<AchievementList> = {}): AchievementList {
  return {
    page: 0,
    pages: 3,
    category: 1,
    filter: 0,
    categories: CATEGORIES,
    summary: "11 / 184 terminados",
    points: 31,
    query: "",
    entries: [entry(1, 0), entry(2, 1), entry(3, 2), entry(4, 3)],
    ...over,
  } as AchievementList;
}

function stateOf(over: Partial<AchievementsState> = {}): AchievementsState {
  return { ...createAchievementsState(), claimable: 1, ...over };
}

function props(
  achievements: AchievementsState,
  over: Partial<AchievementsWindowProps> = {},
): AchievementsWindowProps {
  const l = achievements.list;
  return {
    characterName: "Dcuno",
    achievements,
    categories:
      l === null
        ? []
        : l.categories.map((c, index) => ({
            index,
            ...c,
            percent: c.total > 0 ? Math.floor((100 * c.done) / c.total) : 0,
          })),
    page: l === null ? null : { ...l },
    claimable: { count: 1, label: "1" },
    fighting: false,
    pinnedIds: [],
    pinnedVisible: true,
    onTogglePin: vi.fn(),
    onTogglePinnedVisible: vi.fn(),
    onIntent: () => ({ ok: true }),
    onClose: vi.fn(),
    ...over,
  };
}

function mount(achievements: AchievementsState, over = {}) {
  const onIntent = vi.fn((_: Intent) => ({ ok: true }) as const);
  const p = props(achievements, { onIntent, ...over });
  const view = (next: AchievementsWindowProps) => (
    <WindowManager store={memoryStore()}>
      <AchievementsWindow {...next} />
    </WindowManager>
  );
  const utils = render(view(p));
  const intents = (): Intent[] =>
    (onIntent.mock.calls as unknown as [Intent][]).map(([i]) => i);
  return {
    onIntent,
    intents,
    rerender: (next: Partial<AchievementsWindowProps>) =>
      utils.rerender(view({ ...p, ...next })),
    /** Llega un paquete nuevo: estado con listas nuevas. */
    answer: (next: AchievementsState) =>
      utils.rerender(view(props(next, { onIntent }))),
  };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("AchievementsWindow", () => {
  it("AchievementsWindow renders categories with percent", () => {
    mount(stateOf({ list: list({ category: 0 }) }));
    const rows = screen.getAllByTestId("ach-category");
    expect(rows.map((r) => r.textContent)).toEqual([
      "Síntesis5%",
      "Progression54%",
      "Monstres0%",
    ]);
    // La activa (Síntesis) lleva aria-current; los puntos van en la insignia.
    expect(rows[0]?.getAttribute("aria-current")).toBe("true");
    expect(screen.getByTestId("ach-points").textContent).toBe("31");
    // Síntesis sin filtro: una tarjeta por categoría que no es Síntesis.
    expect(screen.getAllByTestId("ach-card")).toHaveLength(2);
    expect(
      screen.getByText("11 / 184 terminados", { exact: false }),
    ).toBeTruthy();
  });

  it("AchievementsWindow claim button only for completed", () => {
    const { intents } = mount(stateOf({ list: list() }));
    const claims = screen.getAllByRole("button", { name: "Reclamar" });
    expect(claims).toHaveLength(1);
    const row = claims[0]?.closest("li") as HTMLElement;
    expect(within(row).getByText("Logro 3")).toBeTruthy();
    expect(within(row).getByText("Terminado")).toBeTruthy();
    fireEvent.click(claims[0] as HTMLElement);
    expect(intents()).toContainEqual({ type: "achievementClaim", id: 3 });
  });

  it("AchievementsWindow disables claim in a fight", () => {
    const { intents } = mount(stateOf({ list: list() }), { fighting: true });
    const claim = screen.getByRole("button", { name: "Reclamar" });
    expect(claim.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(claim);
    expect(intents().some((i) => i.type === "achievementClaim")).toBe(false);
  });

  it("AchievementsWindow search sends query", () => {
    const { intents } = mount(stateOf({ list: list({ category: 0 }) }));
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "  niveau " },
    });
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(intents()).toContainEqual({
      type: "achievementsList",
      page: 0,
      category: 0,
      filter: 0,
      query: "niveau",
    });
  });

  it("AchievementsWindow sends category, filter and page", () => {
    const { intents, answer } = mount(stateOf({ list: list() }));
    fireEvent.click(screen.getAllByTestId("ach-category")[2] as HTMLElement);
    expect(intents().at(-1)).toEqual({
      type: "achievementsList",
      page: 0,
      category: 2,
      filter: 0,
      query: "",
    });
    answer(stateOf({ list: list({ category: 2 }) }));
    fireEvent.click(screen.getByRole("button", { name: "Estado" }));
    const items = screen.getAllByRole("menuitemradio");
    expect(items.map((i) => i.textContent)).toEqual([
      "Todos",
      "No empezados",
      "En curso",
      "Terminados sin reclamar",
      "Reclamados",
      "Terminados o reclamados",
      "Próximos (75 % o más)",
      "De misión",
    ]);
    fireEvent.click(items[3] as HTMLElement);
    expect(intents().at(-1)).toEqual({
      type: "achievementsList",
      page: 0,
      category: 2,
      filter: 3,
      query: "",
    });
  });

  it("AchievementsWindow opens on mount and pages", () => {
    const { intents } = mount(stateOf({ list: list({ page: 1 }) }));
    expect(intents()[0]).toEqual({ type: "achievementsOpen" });
    expect(screen.getByText("2 / 3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Página siguiente" }));
    expect(intents().at(-1)).toMatchObject({
      type: "achievementsList",
      page: 2,
    });
  });

  it("AchievementsWindow pin star toggles and caps at three", () => {
    const onTogglePin = vi.fn();
    mount(stateOf({ list: list() }), { onTogglePin, pinnedIds: [8, 9, 10] });
    const stars = screen.getAllByRole("button", { name: /^Seguir:/ });
    fireEvent.click(stars[0] as HTMLElement);
    expect(onTogglePin).not.toHaveBeenCalled();
    cleanup();
    const second = vi.fn();
    mount(stateOf({ list: list() }), { onTogglePin: second, pinnedIds: [1] });
    fireEvent.click(
      screen.getByRole("button", { name: "Dejar de seguir: Logro 1" }),
    );
    expect(second).toHaveBeenCalledWith(1);
  });

  it("AchievementsWindow shows detail and rewards dialogs", () => {
    const { intents } = mount(
      stateOf({
        list: list(),
        detail: {
          id: 3,
          name: "Débutant",
          state: 2,
          description: "Atteindre le niveau 10.",
          objectives: [
            { label: "Atteindre le niveau 10.", value: 10, count: 10 },
          ],
          reward: "500 XP",
          scope: "Vinculado al personaje",
          conditions: ["Validado"],
        },
        rewards: {
          summary: "",
          entries: [
            { id: 3, name: "Débutant", reward: "500 XP" },
            { id: 4, name: "Novice", reward: "2000 XP" },
          ],
        },
        lastSummary: "1 récupérée(s)",
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Ver el detalle de Logro 3" }),
    );
    expect(intents().at(-1)).toEqual({ type: "achievementDetail", id: 3 });
    const detail = screen.getByTestId("ach-detail");
    expect(within(detail).getByText("Débutant")).toBeTruthy();
    expect(within(detail).getByText("10 / 10")).toBeTruthy();
    expect(within(detail).getByText("500 XP")).toBeTruthy();
    fireEvent.click(within(detail).getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByTestId("ach-detail")).toBeNull();

    fireEvent.click(
      screen.getByRole("button", { name: "Recompensas por recuperar" }),
    );
    expect(intents().at(-1)).toEqual({ type: "achievementRewards" });
    const rewards = screen.getByTestId("ach-rewards");
    expect(within(rewards).getAllByTestId("ach-reward-row")).toHaveLength(2);
    expect(
      within(rewards).getByText("Último lote: 1 récupérée(s)"),
    ).toBeTruthy();
    fireEvent.click(
      within(rewards).getByRole("button", { name: "Recuperar Novice" }),
    );
    // Sprint 63, T9: tras reclamar desde el cofre se vuelve a pedir el cofre.
    expect(intents().slice(-2)).toEqual([
      { type: "achievementClaim", id: 4 },
      { type: "achievementRewards" },
    ]);
    fireEvent.click(within(rewards).getByRole("checkbox", { name: /Novice/ }));
    fireEvent.click(
      within(rewards).getByRole("button", { name: "Recuperar todo" }),
    );
    expect(intents().at(-1)).toEqual({
      type: "achievementClaimAll",
      ids: [3],
    });
  });

  it("AchievementsWindow shows skeleton, then error after 5 s with retry", () => {
    vi.useFakeTimers();
    const { intents } = mount(stateOf());
    expect(
      screen.getByTestId("ach-body").querySelector("[aria-busy]"),
    ).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "El servidor no respondió.",
    );
    const before = intents().length;
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(intents().length).toBe(before + 1);
    expect(intents().at(-1)).toEqual({ type: "achievementsOpen" });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("AchievementsWindow shows empty and disabled states", () => {
    mount(stateOf({ list: list({ entries: [], filter: 4 }) }));
    expect(screen.getByText("Ningún logro coincide")).toBeTruthy();
    cleanup();
    mount(stateOf({ disabled: true }));
    expect(
      screen.getByText("Los logros no están activados en este servidor"),
    ).toBeTruthy();
  });
});

describe("PinnedAchievements", () => {
  const pinned = {
    entries: [
      {
        id: 12,
        name: "Explorateur",
        state: 1 as const,
        lines: [{ label: "Visiter Astrub", value: 1, count: 3 }],
      },
      { id: 13, name: "Otro", state: 1 as const, lines: [] },
    ],
  };

  it("PinnedAchievements hides in fight", () => {
    const { container, rerender } = render(
      <PinnedAchievements pinned={pinned} ids={[12]} />,
    );
    expect(screen.getByText("Explorateur")).toBeTruthy();
    expect(screen.getByText("1 / 3")).toBeTruthy();
    // Solo los ids seguidos ahora.
    expect(screen.queryByText("Otro")).toBeNull();
    rerender(<PinnedAchievements pinned={pinned} ids={[12]} fighting />);
    expect(container.firstChild).toBeNull();
    rerender(<PinnedAchievements pinned={pinned} ids={[12]} />);
    expect(screen.getByText("Explorateur")).toBeTruthy();
    rerender(<PinnedAchievements pinned={pinned} ids={[12]} visible={false} />);
    expect(container.firstChild).toBeNull();
    rerender(<PinnedAchievements pinned={null} ids={[12]} />);
    expect(container.firstChild).toBeNull();
  });
});
