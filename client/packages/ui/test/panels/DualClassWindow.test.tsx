import type { DualClassState, Intent } from "@dc/game-core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import {
  type DualClassInfo,
  type DualClassSpell,
  DualClassWindow,
  type DualClassWindowProps,
} from "../../src/panels/dual-class";

const CLASSES: DualClassInfo[] = [
  ...[
    [8, "Yopuka"],
    [9, "Ocra"],
    [10, "Sadida"],
  ].map(([id, name]) => ({
    id: id as number,
    name: name as string,
    specialty: `Especialidad de ${name}`,
    description: "Presentación.",
    modern: false,
    portrait: null,
  })),
  {
    id: 22,
    name: "Zobal",
    specialty: "Masques - boucliers",
    description: "Guerrero enmascarado.",
    modern: true,
    portrait: null,
  },
];

function spellsOf(classId: number): DualClassSpell[] {
  const total = classId === 22 ? 22 : 21;
  return Array.from({ length: total }, (_, i) => ({
    id: classId * 100 + i,
    name: `Hechizo ${i + 1}`,
    description: `Descripción ${i + 1}`,
    rank: 1,
    minLevel: 1,
    icon: null,
  }));
}

function dual(over: Partial<DualClassState> = {}): DualClassState {
  return {
    primary: 8,
    secondary: 0,
    allowed: [9, 22],
    pending: null,
    error: null,
    ...over,
  };
}

function mount(over: Partial<DualClassWindowProps> = {}) {
  const onIntent = vi.fn((_: Intent) => ({ ok: true }) as const);
  const props: DualClassWindowProps = {
    dualClass: dual(),
    classes: CLASSES,
    spellsOf,
    fighting: false,
    onIntent,
    onClose: vi.fn(),
    ...over,
  };
  const view = (p: DualClassWindowProps) => (
    <WindowManager store={memoryStore()}>
      <DualClassWindow {...p} />
    </WindowManager>
  );
  const utils = render(view(props));
  return {
    onIntent,
    intents: () =>
      (onIntent.mock.calls as unknown as [Intent][]).map(([i]) => i),
    rerender: (next: Partial<DualClassWindowProps>) =>
      utils.rerender(view({ ...props, ...next })),
  };
}

const row = (id: number) =>
  screen
    .getAllByTestId("dual-row")
    .find((r) => r.getAttribute("data-class") === String(id)) as HTMLElement;

afterEach(cleanup);

describe("DualClassWindow", () => {
  it("DualClassWindow shows lock for not allowed class", () => {
    mount();
    // Yopuka es la principal, Ocra está permitida y Sadida no.
    expect(row(8).textContent).toBe("YopukaPrincipal");
    expect(row(9).textContent).toBe("Ocra-");
    expect(row(9).querySelector('[data-part="lock"]')).toBeNull();
    const lock = row(10).querySelector('[data-part="lock"]');
    expect(lock).not.toBeNull();
    expect(lock?.getAttribute("aria-label")).toBe(
      "No disponible como clase secundaria",
    );
    // Elegir una clase bloqueada no se puede.
    fireEvent.click(row(10));
    const choose = screen.getByRole("button", {
      name: "Elegir como secundaria",
    });
    expect(choose.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(row(9));
    expect(
      screen
        .getByRole("button", { name: "Elegir como secundaria" })
        .getAttribute("aria-disabled"),
    ).toBeNull();
  });

  it("DualClassWindow confirms before remove", () => {
    const { intents } = mount({ dualClass: dual({ secondary: 9 }) });
    expect(screen.getByText("Secundaria actual: Ocra")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: "Quitar la clase secundaria" }),
    );
    // Sin confirmar no se manda nada.
    expect(intents()).toEqual([]);
    expect(
      screen.getByText(
        "Se quitarán sus hechizos y se devolverán los puntos invertidos.",
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(intents()).toEqual([]);

    fireEvent.click(
      screen.getByRole("button", { name: "Quitar la clase secundaria" }),
    );
    const buttons = screen.getAllByRole("button", {
      name: "Quitar la clase secundaria",
    });
    fireEvent.click(buttons[buttons.length - 1] as HTMLElement);
    expect(intents()).toEqual([{ type: "dualClassRemove" }]);
  });

  it("DualClassWindow confirms before choose", () => {
    const { intents } = mount();
    fireEvent.click(row(9));
    fireEvent.click(
      screen.getByRole("button", { name: "Elegir como secundaria" }),
    );
    expect(
      screen.getByText("¿Elegir Ocra como clase secundaria?"),
    ).toBeTruthy();
    expect(intents()).toEqual([]);
    const buttons = screen.getAllByRole("button", {
      name: "Elegir como secundaria",
    });
    fireEvent.click(buttons[buttons.length - 1] as HTMLElement);
    expect(intents()).toEqual([{ type: "dualClassChoose", classId: 9 }]);
  });

  it("DualClassWindow paginates spells by three", () => {
    mount();
    fireEvent.click(screen.getByRole("tab", { name: "Modernas" }));
    fireEvent.click(screen.getByRole("tab", { name: "Hechizos" }));
    expect(screen.getByTestId("dual-pager").textContent).toBe("1-3 / 22");
    expect(screen.getAllByTestId("dual-spell")).toHaveLength(3);
    expect(screen.getByText("Hechizo 1")).toBeTruthy();
    const prev = screen.getByRole("button", { name: "Hechizos anteriores" });
    const next = screen.getByRole("button", { name: "Hechizos siguientes" });
    expect(prev.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(next);
    expect(screen.getByTestId("dual-pager").textContent).toBe("4-6 / 22");
    expect(screen.getByText("Hechizo 4")).toBeTruthy();
    // Última página: el hechizo 22 va solo.
    for (let i = 0; i < 6; i++) fireEvent.click(next);
    expect(screen.getByTestId("dual-pager").textContent).toBe("22-22 / 22");
    expect(screen.getAllByTestId("dual-spell")).toHaveLength(1);
    expect(next.getAttribute("aria-disabled")).toBe("true");
  });

  it("DualClassWindow disables actions in fight and on empty allowed list", () => {
    const { rerender } = mount({ fighting: true });
    fireEvent.click(row(9));
    expect(
      screen
        .getByRole("button", { name: "Elegir como secundaria" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
    expect(screen.queryByTestId("dual-off")).toBeNull();
    rerender({ fighting: false, dualClass: dual({ allowed: [] }) });
    expect(screen.getByTestId("dual-off").textContent).toBe(
      "La doble clase está desactivada en este servidor",
    );
  });

  it("DualClassWindow shows loading, pending and error states", () => {
    const { rerender } = mount({ dualClass: null });
    expect(screen.queryAllByTestId("dual-row")).toHaveLength(0);
    expect(screen.getByText("Principal: ...")).toBeTruthy();
    rerender({ dualClass: dual({ pending: "choose" }) });
    const choose = screen.getByRole("button", {
      name: /Elegir como secundaria/,
    });
    expect(choose.getAttribute("aria-busy") ?? "").not.toBe("false");
    rerender({
      dualClass: dual({ error: "Doble clase : par prohibido." }),
    });
    expect(screen.getByTestId("dual-error").textContent).toBe(
      "Doble clase : par prohibido.",
    );
  });
});
