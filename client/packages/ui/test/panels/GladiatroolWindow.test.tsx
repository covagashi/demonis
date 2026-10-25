/**
 * Sprint 29 T10: ventana Gladiatrool. La vista sigue la forma real del `YGS` de
 * `fixtures/scenarios/sprint29-gladiatrool.jsonl` (fase SHOP, revisión 7, 5 monedas), recortada.
 */

import type { GladiatroolSelection, Intent, IntentResult } from "@dc/game-core";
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
  GLADIA_AWAIT_LATE_MS,
  GladiatroolWindow,
} from "../../src/panels/gladiatrool";

type View = NonNullable<GladiatroolSelection["view"]>;
type Run = NonNullable<View["run"]>;
type Tonic = Run["shop"][number]["tonic"];

const RUN_ID = "entry-req-shop-1792877541313";

function tonic(family: string, over: Partial<Tonic> = {}): Tonic {
  return {
    family,
    kind: "STAT",
    grade: "SIMPLE",
    tier: 1,
    spell: 0,
    resale: 0,
    stats: {},
    triggers: [],
    ...over,
  };
}

const offer = (n: number, t: Tonic, price = 3) => ({
  id: `${RUN_ID}-1-1-${n}`,
  tonic: t,
  price,
  bought: false,
  available: true,
  unavailableReason: "",
});

function makeView(over: Partial<Run> = {}): View {
  return {
    schema: 1,
    revision: 7,
    owner: 38,
    gladiatons: 0,
    medals: 0,
    valiant: 0,
    karnage: false,
    entries: 0,
    incarnation: 1,
    run: {
      id: RUN_ID,
      incarnation: 1,
      room: 1,
      phase: "SHOP",
      coins: 5,
      unconfirmedGains: 0,
      shop: [
        offer(1, tonic("FORTIS", { stats: { "112": 20 } })),
        offer(2, tonic("TERRA", { stats: { "118": 100 } })),
        offer(3, tonic("EVOLUTIO", { kind: "SPELL", spell: 30033 })),
        offer(5, tonic("XELOR", { kind: "PASSIVE" }), 5),
      ],
      slots: [
        tonic("TENACITAS", { stats: { "210": 15, "211": 15 } }),
        null,
        null,
        null,
      ],
      passive: null,
      spells: { "30024": { tier: 1, bestElement: false } },
      ...over,
    },
    server: 2,
    actions: { reroll: 4, resale: [null, 1, null, null, null] },
    canStart: false,
    quests: [],
    rewards: [],
    legacyRewards: [],
    rewardShop: false,
    bouftea: false,
  };
}

function select(
  view: View | null,
  over: Partial<GladiatroolSelection> = {},
): GladiatroolSelection {
  return {
    view,
    run: view?.run ?? null,
    awaiting: null,
    lastError: null,
    lastCs: null,
    inFight: false,
    level: 95,
    classId: 1,
    levelOk: true,
    classOk: true,
    eligible: true,
    ...over,
  };
}

function mount(gladia: GladiatroolSelection, now: () => number = () => 1000) {
  const onIntent = vi.fn((_: Intent): IntentResult => ({ ok: true }));
  render(
    <WindowManager store={memoryStore()}>
      <GladiatroolWindow
        gladia={gladia}
        now={now}
        onIntent={onIntent}
        onClose={() => {}}
      />
    </WindowManager>,
  );
  return onIntent;
}

const win = () => screen.getByRole("dialog", { name: "Gladiatrool" });

afterEach(() => {
  vi.useRealTimers();
});

describe("GladiatroolWindow", () => {
  it("GladiatroolWindow disables everything while awaiting", () => {
    vi.useFakeTimers();
    const onIntent = mount(
      select(makeView(), {
        awaiting: {
          requestId: "gtest0000000001a",
          action: "buy",
          sentAt: 1000,
        },
      }),
    );
    const w = win();
    expect(within(w).getByText("Confirmando con el servidor…")).toBeTruthy();
    const buttons = within(w).getAllByRole("button");
    const live = buttons.filter(
      (b) =>
        b.getAttribute("aria-label") !== "Cerrar" &&
        b.getAttribute("aria-disabled") !== "true",
    );
    expect(live.map((b) => b.textContent)).toEqual([]);
    for (const tab of within(w).getAllByRole("tab"))
      expect(tab.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(within(w).getByRole("button", { name: "Sala siguiente" }));
    expect(onIntent).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(GLADIA_AWAIT_LATE_MS);
    });
    expect(
      within(w).getByText("Sin confirmación. Puedes consultar de nuevo."),
    ).toBeTruthy();
    fireEvent.click(
      within(w).getByRole("button", { name: "Consultar de nuevo" }),
    );
    expect(onIntent).toHaveBeenCalledWith({ type: "gladiaView" });
  });

  it("GladiatroolWindow buy picks free slot", () => {
    const onIntent = mount(select(makeView()));
    fireEvent.click(screen.getByRole("tab", { name: "Tienda" }));
    const fortis = screen.getByRole("article", { name: "Tónico Fortis" });
    fireEvent.click(within(fortis).getByRole("button", { name: "Comprar" }));
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "gladiaAction",
      action: "buy",
      arg: `${RUN_ID}-1-1-1`,
      slot: 1,
    });
    // Pasivo libre: hueco -1.
    fireEvent.click(screen.getByRole("tab", { name: "Pasivo (1)" }));
    const xelor = screen.getByRole("article", { name: "Pasivo Xelor" });
    fireEvent.click(within(xelor).getByRole("button", { name: "Comprar" }));
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "gladiaAction",
      action: "buy",
      arg: `${RUN_ID}-1-1-5`,
      slot: -1,
    });
  });

  it("GladiatroolWindow buy without a free slot opens replace", () => {
    const full = ["IGNIS", "AQUA", "AER", "VITALE"].map((f) => tonic(f));
    const onIntent = mount(select(makeView({ slots: full })));
    fireEvent.click(screen.getByRole("tab", { name: "Tienda" }));
    const fortis = screen.getByRole("article", { name: "Tónico Fortis" });
    fireEvent.click(within(fortis).getByRole("button", { name: "Comprar" }));
    expect(onIntent).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", { name: "Sustituir un tónico" });
    expect(
      within(dialog).getAllByRole("button", { pressed: false }),
    ).toHaveLength(4);
    fireEvent.click(within(dialog).getByRole("button", { name: /^Hueco 3/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Sustituir" }));
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "gladiaAction",
      action: "replace",
      arg: `${RUN_ID}-1-1-1`,
      slot: 2,
    });
  });

  it("GladiatroolWindow resale from actions", () => {
    const onIntent = mount(select(makeView()));
    const card = screen.getByRole("article", { name: "Hueco 1" });
    // `tonic.resale` vale 0; el precio sale de `actions.resale[1]`.
    expect(card.querySelector('[data-part="resale"]')?.textContent).toBe(
      "Reventa: 1",
    );
    expect(
      screen
        .getByRole("article", { name: "Pasivo" })
        .querySelector('[data-part="resale"]'),
    ).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Tienda" }));
    const sell = screen.getByRole("button", { name: "Vender Hueco 1" });
    expect(sell.textContent).toBe("Vender (1)");
    fireEvent.click(sell);
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "gladiaAction",
      action: "sell",
      arg: "",
      slot: 0,
    });
    expect(
      screen
        .getByRole("button", { name: "Vender Hueco 2" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("GladiatroolWindow hides shop outside SHOP phase", () => {
    mount(select(makeView({ phase: "READY" })));
    const names = screen.getAllByRole("tab").map((x) => x.textContent);
    expect(names).toEqual(["Mi partida", "Misiones"]);
    expect(screen.getByText("Preparada")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sala siguiente" })).toBeNull();
  });

  it("shows skeleton, error band, fight and unavailable states", () => {
    mount(select(null));
    expect(
      document.querySelector('[data-state="loading"][aria-busy="true"]'),
    ).toBeTruthy();
    expect(screen.getByText("Cargando Gladiatrool…")).toBeTruthy();
  });

  it("shows the server error cs in the danger band", () => {
    mount(
      select(makeView(), {
        lastCs: "Gladiatrool : Vista obsoleta : actualiza antes de reintentar",
      }),
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "Gladiatrool : Vista obsoleta : actualiza antes de reintentar",
    );
  });

  it("disables actions in fight but keeps close", () => {
    const onIntent = mount(
      select(makeView({ phase: "FIGHT" }), { inFight: true }),
    );
    expect(
      screen.getByText(
        "En combate: la ventana se reactiva al terminar la pelea.",
      ),
    ).toBeTruthy();
    const abandon = screen.getByRole("button", { name: "Abandonar" });
    expect(abandon.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(abandon);
    expect(onIntent).not.toHaveBeenCalled();
    expect(
      screen
        .getByRole("button", { name: "Cerrar" })
        .getAttribute("aria-disabled"),
    ).toBeNull();
  });

  it("explains why it is unavailable by level", () => {
    mount(select(makeView(), { level: 20, levelOk: false, eligible: false }));
    expect(
      screen.getByText("El Gladiatrool exige nivel 50 (tienes 20)."),
    ).toBeTruthy();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("refuses modern classes but not the class -1 of a running incarnation", () => {
    mount(select(makeView(), { classId: 22, classOk: false, eligible: false }));
    expect(
      screen.getByText(
        "Las clases modernas no pueden entrar en el Gladiatrool.",
      ),
    ).toBeTruthy();
    cleanup();
    mount(select(makeView(), { classId: -1, classOk: false, eligible: false }));
    expect(screen.getAllByRole("tab").length).toBeGreaterThan(0);
  });
});
