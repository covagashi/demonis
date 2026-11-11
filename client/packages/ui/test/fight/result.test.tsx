import type { FightResultRow, FightResultView } from "@dc/game-core";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { WindowManager } from "../../src/components/Window";
import { DuelDialog } from "../../src/fight/DuelDialog";
import { FightResultCompact } from "../../src/fight/FightResultCompact";
import { FightResultWindow } from "../../src/fight/FightResultWindow";

const drop = (templateId: number, name: string, quantity: number) => ({
  templateId,
  name,
  quantity,
  rarity: null,
});

function row(over: Partial<FightResultRow> & { id: number }): FightResultRow {
  return {
    name: "Aldebrand",
    level: 87,
    dead: false,
    isMe: false,
    xp: { min: 1000, value: 2240, max: 4000, gained: 1240 },
    guildXp: 0,
    mountXp: 0,
    kamas: 0,
    drops: [],
    honour: null,
    dishonour: null,
    ...over,
  };
}

const own = row({
  id: 1,
  isMe: true,
  kamas: 74,
  drops: [drop(10, "Pan de Amakna", 3), drop(11, "Ortiga", 1)],
});

const view = (over: Partial<FightResultView> = {}): FightResultView => ({
  won: true,
  title: "Victoria · Aldebrand",
  durationMs: 125_000,
  stars: null,
  aggression: false,
  me: {
    xp: 1250,
    kamas: 1_234_567,
    guildXp: 0,
    mountXp: 0,
    drops: [
      drop(10, "Pan de Amakna", 3),
      drop(11, "Ortiga", 1),
      drop(12, "Raíz", 2),
      drop(13, "Seta", 1),
      drop(14, "Quinto", 1),
    ],
  },
  winners: [
    own,
    row({ id: 2, name: "Erasmia", level: 42, kamas: 31, guildXp: 20 }),
  ],
  losers: [
    row({
      id: -5,
      name: "Jalató Real",
      level: 30,
      dead: true,
      xp: { min: 0, value: 0, max: 0, gained: 0 },
    }),
  ],
  xpBar: own.xp,
  energyLost: null,
  challenges: [],
  ...over,
});

const wrap = (el: ReactElement): ReactElement => (
  <WindowManager>{el}</WindowManager>
);

async function hover(el: HTMLElement): Promise<void> {
  fireEvent.pointerEnter(el, { pointerType: "mouse" });
  fireEvent.mouseEnter(el);
  fireEvent.mouseMove(el);
  await act(async () => {
    vi.advanceTimersByTime(200);
  });
}

const CHALLENGES = [
  { type: 2, status: "ok", xpBonus: 15, dropBonus: 15 },
  { type: 7, status: "ko", xpBonus: 50, dropBonus: 50 },
] as const;
const challengeInfo = (type: number) => ({
  name: type === 2 ? "Zombi" : "Pusilánime",
  objective: "",
  icon: null,
});

describe("Bonus de retos (sprint 53, H79)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("the full window lists each challenge with its final state", async () => {
    render(
      wrap(
        <FightResultWindow
          sessionId="h1"
          view={view({ challenges: CHALLENGES })}
          challengeInfo={challengeInfo}
          onCompact={() => {}}
          onClose={() => {}}
        />,
      ),
    );
    const box = document.querySelector('[data-fight="result-challenges"]');
    expect(box).not.toBeNull();
    expect(
      within(box as HTMLElement).getByText("Bonus de retos:"),
    ).toBeTruthy();
    const ok = screen.getByRole("img", { name: "Zombi: Reto cumplido" });
    const ko = screen.getByRole("img", { name: "Pusilánime: Reto fallido" });
    expect(ok.getAttribute("data-status")).toBe("ok");
    expect(ko.getAttribute("data-status")).toBe("ko");
    await hover(ko);
    expect(screen.getAllByText(/\+50 % de experiencia/).length).toBeGreaterThan(
      0,
    );
  });

  it("the compact panel adds a row only when there are challenges", () => {
    const { rerender } = render(
      <FightResultCompact
        sessionId="h1"
        view={view()}
        onExpand={() => {}}
        onClose={() => {}}
      />,
    );
    const panel = () =>
      screen.getByRole("region", { name: "Victoria · Aldebrand" });
    expect(panel().style.height).toBe("calc(82 * var(--u))");
    expect(
      document.querySelector('[data-fight="result-challenges"]'),
    ).toBeNull();
    rerender(
      <FightResultCompact
        sessionId="h1"
        view={view({ challenges: CHALLENGES })}
        challengeInfo={challengeInfo}
        onExpand={() => {}}
        onClose={() => {}}
      />,
    );
    expect(panel().style.height).toBe("calc(110 * var(--u))");
    expect(
      screen.getByRole("img", { name: "Zombi: Reto cumplido" }),
    ).toBeTruthy();
    expect(screen.getByText("Bonus de retos:")).toBeTruthy();
  });

  it("paints no row without challenges in the full window", () => {
    render(
      wrap(
        <FightResultWindow
          sessionId="h1"
          view={view()}
          onCompact={() => {}}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.queryByText("Bonus de retos:")).toBeNull();
  });
});

describe("FightResultCompact", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("FightResultCompact: layout and loot tooltips", async () => {
    render(
      <FightResultCompact
        sessionId="h1"
        view={view()}
        onExpand={() => {}}
        onClose={() => {}}
      />,
    );
    const panel = screen.getByRole("region", { name: "Victoria · Aldebrand" });
    expect(panel.style.width).toBe("calc(392 * var(--u))");
    expect(panel.style.height).toBe("calc(82 * var(--u))");
    expect(panel.style.left).toBe("calc(444 * var(--u))");
    expect(panel.style.top).toBe("calc(280 * var(--u))");
    expect(
      screen.getByRole("heading", { name: "Victoria · Aldebrand" }),
    ).toBeTruthy();
    // Miles con espacio fino (Testing Library lo normaliza a un espacio).
    expect(
      within(
        screen.getByRole("group", { name: "Experiencia ganada" }),
      ).getByText("1 250"),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("group", { name: "Kamas ganadas" })).getByText(
        "1 234 567",
      ),
    ).toBeTruthy();
    // Cuatro huecos como mucho; el quinto objeto no se pinta.
    const slots = screen.getAllByRole("button", { name: /^\d+ x / });
    expect(slots).toHaveLength(4);
    expect(screen.queryByRole("button", { name: /Quinto/ })).toBeNull();
    const first = slots[0];
    if (first === undefined) throw new Error("sin hueco");
    await hover(first.parentElement as HTMLElement);
    expect(screen.getByText("3 x Pan de Amakna")).toBeTruthy();
  });

  it("FightResultCompact: plus opens full", () => {
    const onExpand = vi.fn();
    const onClose = vi.fn();
    render(
      <FightResultCompact
        sessionId="h1"
        view={view()}
        onExpand={onExpand}
        onClose={onClose}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Resultado completo" }));
    expect(onExpand).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("FightResultWindow", () => {
  it("FightResultWindow: winners losers and own row", () => {
    const onCompact = vi.fn();
    const onClose = vi.fn();
    render(
      wrap(
        <FightResultWindow
          sessionId="h1"
          view={view({ stars: 40 })}
          onCompact={onCompact}
          onClose={onClose}
        />,
      ),
    );
    expect(screen.getByRole("heading", { name: "Victoria" })).toBeTruthy();
    expect(screen.getByText(/Combate ganado en 02:05/)).toBeTruthy();
    expect(screen.getByText(/Bonus de estrellas: 40 %/)).toBeTruthy();
    const winners = screen.getByRole("region", { name: "Ganadores" });
    const losers = screen.getByRole("region", { name: "Perdedores" });
    expect(within(winners).getAllByRole("row")).toHaveLength(3);
    expect(within(losers).getAllByRole("row")).toHaveLength(2);
    // Solo la fila del propio lleva la marca.
    const marked = winners.querySelectorAll("tr[data-own]");
    expect(marked).toHaveLength(1);
    expect(
      within(marked[0] as HTMLElement).getByText("Aldebrand"),
    ).toBeTruthy();
    expect(
      within(marked[0] as HTMLElement).getByText("+74 kamas"),
    ).toBeTruthy();
    expect(
      within(marked[0] as HTMLElement).getByText("+1 240 XP"),
    ).toBeTruthy();
    expect(within(winners).getByText("Gremio +20")).toBeTruthy();
    expect(within(losers).getByText(/Nivel 30 · muerto/)).toBeTruthy();
    expect(within(losers).getByText("Sin experiencia")).toBeTruthy();
    // Botín: dos huecos con su cantidad.
    expect(
      within(marked[0] as HTMLElement).getAllByRole("button", {
        name: /^\d+ x /,
      }),
    ).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Resultado compacto" }));
    expect(onCompact).toHaveBeenCalledTimes(1);
    // Sin `onReplay`, «Repetir combate» sale deshabilitado.
    expect(
      screen
        .getByRole("button", { name: "Repetir combate" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
    fireEvent.click(
      screen.getAllByRole("button", { name: "Cerrar" }).at(-1) as HTMLElement,
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("FightResultWindow: states without loot or winners", () => {
    render(
      wrap(
        <FightResultWindow
          sessionId="h1"
          view={view({ won: false, winners: [], me: null })}
          onCompact={() => {}}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.getByRole("heading", { name: "Derrota" })).toBeTruthy();
    expect(screen.getByRole("dialog").getAttribute("data-tone")).toBe("danger");
    expect(screen.queryByRole("region", { name: "Ganadores" })).toBeNull();
    expect(screen.getByRole("region", { name: "Perdedores" })).toBeTruthy();
  });

  it("FightResultWindow: defeat shows the lost energy", () => {
    const { unmount } = render(
      wrap(
        <FightResultWindow
          sessionId="h1"
          view={view({ won: false, winners: [], energyLost: 110 })}
          onCompact={() => {}}
          onClose={() => {}}
        />,
      ),
    );
    expect(
      screen.getByText(
        "Combate perdido en 02:05. Pierdes 110 puntos de energía y vuelves a tu punto de guardado.",
      ),
    ).toBeTruthy();
    unmount();
    // Sin `Im034` (duelo o desafío): el texto genérico.
    render(
      wrap(
        <FightResultWindow
          sessionId="h1"
          view={view({ won: false, winners: [] })}
          onCompact={() => {}}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.getByText(/Tu equipo ha caído/)).toBeTruthy();
  });

  it("FightResultWindow: aggression shows honour", () => {
    const honourRow = row({
      id: 1,
      isMe: true,
      honour: { min: 0, value: 320, max: 500, gained: 120 },
      dishonour: { value: 4, gained: 1 },
    });
    render(
      wrap(
        <FightResultWindow
          sessionId="h1"
          view={view({
            aggression: true,
            winners: [honourRow],
            losers: [],
          })}
          onCompact={() => {}}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.getByText(/Combate de agresión: 02:05/)).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Honor" })).toBeTruthy();
    expect(
      screen.queryByRole("columnheader", { name: "Experiencia" }),
    ).toBeNull();
    expect(screen.getByText("+120 honor")).toBeTruthy();
    expect(screen.getByText("1 deshonor")).toBeTruthy();
    expect(screen.queryByText(/XP$/)).toBeNull();
    const meter = screen.getByRole("meter", { name: "Honor" });
    expect(meter.getAttribute("aria-valuenow")).toBe("320");
  });
});

describe("Result loot parts", () => {
  const rarityDrop = (rarity: number) => ({
    templateId: 20 + rarity,
    name: "Anillo",
    quantity: 1,
    rarity,
  });

  it("LootSlot: maps the raw Java rarity 101, 102 and 103", () => {
    const { container } = render(
      <FightResultCompact
        sessionId="h1"
        view={view({
          me: {
            xp: 1,
            kamas: 1,
            guildXp: 0,
            mountXp: 0,
            drops: [rarityDrop(101), rarityDrop(102), rarityDrop(103)],
          },
        })}
        onExpand={() => {}}
        onClose={() => {}}
      />,
    );
    const rarities = [...container.querySelectorAll("[data-rarity]")].map((e) =>
      e.getAttribute("data-rarity"),
    );
    expect(rarities).toEqual(["rare", "epic", "legendary"]);
  });

  it("LootSlot: 0 to 5 and 100 are common (no rarity)", () => {
    const { container } = render(
      <FightResultCompact
        sessionId="h1"
        view={view({
          me: {
            xp: 1,
            kamas: 1,
            guildXp: 0,
            mountXp: 0,
            drops: [
              rarityDrop(0),
              rarityDrop(1),
              rarityDrop(2),
              rarityDrop(100),
            ],
          },
        })}
        onExpand={() => {}}
        onClose={() => {}}
      />,
    );
    expect(container.querySelectorAll("[data-rarity]")).toHaveLength(0);
  });

  it("loot keys: same templateId twice does not warn about duplicate keys", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const twice = [drop(30, "Anillo", 1), drop(30, "Anillo", 1)];
    const { unmount } = render(
      <FightResultCompact
        sessionId="h1"
        view={view({
          me: { xp: 1, kamas: 1, guildXp: 0, mountXp: 0, drops: twice },
        })}
        onExpand={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.getAllByRole("button", { name: /^1 x Anillo/ })).toHaveLength(
      2,
    );
    unmount();
    render(
      wrap(
        <FightResultWindow
          sessionId="h1"
          view={view({ winners: [row({ id: 1, isMe: true, drops: twice })] })}
          onCompact={() => {}}
          onClose={() => {}}
        />,
      ),
    );
    expect(screen.getAllByRole("button", { name: /^1 x Anillo/ })).toHaveLength(
      2,
    );
    const dup = spy.mock.calls.filter((c) => String(c[0]).includes("same key"));
    spy.mockRestore();
    expect(dup).toHaveLength(0);
  });
});

describe("DuelDialog", () => {
  it("DuelDialog: accept and refuse call intents", () => {
    const onAccept = vi.fn();
    const onRefuse = vi.fn();
    const { unmount } = render(
      <DuelDialog
        sessionId="h1"
        {...{ role: "challenged" as const }}
        otherName="Bellatix"
        onAccept={onAccept}
        onRefuse={onRefuse}
      />,
    );
    expect(screen.getByText("Bellatix te desafía")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onRefuse).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Rechazar" }));
    expect(onRefuse).toHaveBeenCalledTimes(1);
    unmount();

    // El retador solo puede cancelar.
    const cancel = vi.fn();
    render(
      <DuelDialog
        sessionId="h1"
        {...{ role: "challenger" as const }}
        otherName="Bellatix"
        onAccept={onAccept}
        onRefuse={cancel}
      />,
    );
    expect(screen.getByText("Has desafiado a Bellatix")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Aceptar" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(onAccept).toHaveBeenCalledTimes(1);
  });
});
