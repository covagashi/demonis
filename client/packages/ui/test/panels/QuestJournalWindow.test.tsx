import type { QuestJournalView, QuestListItem, QuestView } from "@dc/game-core";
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
import { formatNumber } from "../../src/format";
import {
  QUEST_TIMEOUT_MS,
  QuestJournalWindow,
  type QuestJournalWindowProps,
} from "../../src/panels/quests";

function item(over: Partial<QuestListItem> & { id: number }): QuestListItem {
  return {
    name: `Misión ${over.id}`,
    done: false,
    open: false,
    stepName: null,
    progress: null,
    ...over,
  };
}

const VIEW: QuestView = {
  id: 613,
  name: "La maire de glace",
  step: {
    name: "La alcaldesa me ayuda",
    description: "Habla con {npc::Maire Cantile} para empezar.",
    rewards: { xp: 1200, kamas: 300, items: [] },
  },
  objectives: [
    { text: "Hablar con Maire Cantile", done: true },
    {
      text: "Entrega a Almae Terna: x1 Cerveza",
      done: false,
      position: { x: 3, y: 6 },
    },
  ],
  previousName: "Almae quiere cerveza",
  nextName: null,
};

function journal(over: Partial<QuestJournalView> = {}): QuestJournalView {
  return {
    open: true,
    loading: false,
    stale: false,
    items: [
      item({
        id: 613,
        name: "La maire de glace",
        open: true,
        stepName: "La alcaldesa me ayuda",
        progress: { done: 1, total: 2 },
      }),
      item({ id: 556, name: "Otra misión" }),
      item({ id: 172, name: "Misión vieja", done: true }),
    ],
    selected: VIEW,
    ...over,
  };
}

function mount(
  view: QuestJournalView,
  over: Partial<QuestJournalWindowProps> = {},
) {
  const props: QuestJournalWindowProps = {
    journal: view,
    onSelect: vi.fn(),
    onPosition: vi.fn(),
    onRetry: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  const ui = (p: QuestJournalWindowProps) => (
    <WindowManager store={memoryStore()}>
      <QuestJournalWindow {...p} />
    </WindowManager>
  );
  const utils = render(ui(props));
  return {
    props,
    rerender: (next: Partial<QuestJournalWindowProps>) =>
      utils.rerender(ui({ ...props, ...next })),
  };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("QuestJournalWindow", () => {
  it("QuestJournalWindow splits running and done", () => {
    mount(journal());
    expect(screen.getByTestId("quest-tab-running").textContent).toContain("2");
    expect(screen.getByTestId("quest-tab-done").textContent).toContain("1");
    let rows = screen.getAllByTestId("quest-row");
    expect(
      rows.map((r) => within(r).getByText(/misi|maire/iu).textContent),
    ).toEqual(["La maire de glace", "Otra misión"]);
    fireEvent.click(screen.getByTestId("quest-tab-done"));
    rows = screen.getAllByTestId("quest-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain("Misión vieja");
    expect(rows[0]?.textContent).toContain("Terminada");
  });

  it("QuestJournalWindow position link sets flag", () => {
    const { props } = mount(journal());
    const pin = screen.getByTestId("quest-pin");
    expect(pin.textContent).toBe("3, 6");
    fireEvent.click(pin);
    expect(props.onPosition).toHaveBeenCalledWith(3, 6);
    // Los objetivos hechos no ofrecen enlace: solo hay uno.
    expect(screen.getAllByTestId("quest-objective")).toHaveLength(2);
    expect(screen.getAllByTestId("quest-pin")).toHaveLength(1);
  });

  it("QuestJournalWindow refreshes when stale", () => {
    const { rerender } = mount(journal({ stale: true }));
    expect(screen.getByTestId("quest-refreshing")).toBeTruthy();
    rerender({ journal: journal({ stale: false }) });
    expect(screen.queryByTestId("quest-refreshing")).toBeNull();
  });

  it("shows the detail with progress, steps and plain description", () => {
    mount(journal());
    const detail = screen.getByTestId("quest-detail");
    expect(within(detail).getByText("1 de 2 objetivos")).toBeTruthy();
    expect(within(detail).getByText("Almae quiere cerveza")).toBeTruthy();
    expect(
      within(detail).getByText("Habla con Maire Cantile para empezar."),
    ).toBeTruthy();
    expect(detail.textContent).toContain(`${formatNumber(1200)} XP`);
  });

  it("opens the first quest of the tab when none is open", () => {
    const { props } = mount(
      journal({
        items: [item({ id: 5, name: "Primera" }), item({ id: 6, name: "B" })],
        selected: null,
      }),
    );
    expect(props.onSelect).toHaveBeenCalledWith(5);
  });

  it("shows the empty messages per tab", () => {
    mount(journal({ items: [], selected: null }));
    expect(screen.getByText("No tienes misiones en curso")).toBeTruthy();
    fireEvent.click(screen.getByTestId("quest-tab-done"));
    expect(
      screen.getByText("Aún no has terminado ninguna misión"),
    ).toBeTruthy();
  });

  it("is loading without QL and fails after 5 seconds", () => {
    vi.useFakeTimers();
    const { props } = mount(
      journal({ loading: true, items: [], selected: null }),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(QUEST_TIMEOUT_MS + 10);
    });
    expect(screen.getByText("El servidor no respondió")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(props.onRetry).toHaveBeenCalled();
  });
});
