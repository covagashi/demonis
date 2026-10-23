import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  DEMO_INVENTORY_HEROES,
  DEMO_INVENTORY_PROGRESS,
  InventoriesTab,
} from "../../src/heroes";

const sendButton = (): HTMLElement =>
  screen.getByRole("button", { name: "Enviar lo marcado" });

describe("InventoriesTab", () => {
  it("InventoriesTab: hides equipped items", () => {
    render(<InventoriesTab heroes={DEMO_INVENTORY_HEROES} onSend={vi.fn()} />);
    expect(screen.getByRole("button", { name: /^Trigo,/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Capa equipada/ })).toBeNull();
  });

  it("InventoriesTab: send disabled on different maps", () => {
    const apart = DEMO_INVENTORY_HEROES.map((h, i) =>
      i === 1 ? { ...h, mapId: 9999 } : h,
    );
    const onSend = vi.fn();
    render(<InventoriesTab heroes={apart} onSend={onSend} />);
    fireEvent.click(screen.getByRole("button", { name: /^Trigo,/ }));
    expect(sendButton().getAttribute("aria-disabled")).toBe("true");
    expect(
      screen.getByText("Los dos héroes deben estar en el mismo mapa"),
    ).toBeTruthy();
    fireEvent.click(sendButton());
    expect(onSend).not.toHaveBeenCalled();
  });

  it("InventoriesTab: shift click asks quantity", () => {
    const onSend = vi.fn();
    render(<InventoriesTab heroes={DEMO_INVENTORY_HEROES} onSend={onSend} />);
    fireEvent.click(screen.getByRole("button", { name: /^Trigo,/ }), {
      shiftKey: true,
    });
    const ask = document.querySelector(
      '[data-heroes="inventories-quantity"]',
    ) as HTMLElement | null;
    expect(ask).not.toBeNull();
    if (ask === null) return;
    const input = within(ask).getByRole("textbox");
    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.blur(input);
    fireEvent.click(within(ask).getByRole("button", { name: "Marcar" }));
    expect(screen.getByText("1 pila marcada")).toBeTruthy();
    fireEvent.click(sendButton());
    expect(onSend).toHaveBeenCalledTimes(1);
    const request = onSend.mock.calls[0]?.[0];
    expect(request.from).toBe("h2");
    expect(request.to).toBe("h1");
    expect(request.items).toEqual([{ guid: expect.any(Number), quantity: 5 }]);
  });

  it("InventoriesTab: locks grid while transferring", () => {
    render(
      <InventoriesTab
        heroes={DEMO_INVENTORY_HEROES}
        transfer={DEMO_INVENTORY_PROGRESS}
        onSend={vi.fn()}
      />,
    );
    expect(
      screen
        .getByRole("button", { name: /^Trigo,/ })
        .getAttribute("aria-disabled"),
    ).toBe("true");
    expect(screen.getByText("3 de 5 pilas")).toBeTruthy();
    expect(sendButton().getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe(
      "3",
    );
  });
});
