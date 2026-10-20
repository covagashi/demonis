import { fireEvent, render, screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { List } from "../src/components/List";

const many = Array.from({ length: 10000 }, (_, i) => ({
  id: i,
  name: `Objeto ${i}`,
}));

// jsdom no maqueta: el virtualizador lee el tamaño del contenedor de offsetWidth/offsetHeight.
const sizes = { offsetHeight: 300, offsetWidth: 400 } as const;
const saved = new Map<string, PropertyDescriptor | undefined>();

describe("List", () => {
  beforeAll(() => {
    for (const [prop, value] of Object.entries(sizes)) {
      saved.set(
        prop,
        Object.getOwnPropertyDescriptor(HTMLElement.prototype, prop),
      );
      Object.defineProperty(HTMLElement.prototype, prop, {
        configurable: true,
        get: () => value,
      });
    }
  });
  afterAll(() => {
    for (const [prop, descriptor] of saved) {
      if (descriptor !== undefined)
        Object.defineProperty(HTMLElement.prototype, prop, descriptor);
    }
  });

  it("List: renders only visible rows for 10000 items", () => {
    render(
      <List
        ariaLabel="Objetos"
        items={many}
        getKey={(it) => it.id}
        rowHeight={30}
        height={300}
        renderRow={(it) => it.name}
      />,
    );
    const rows = screen.getAllByRole("option");
    expect(rows.length).toBeGreaterThan(5);
    expect(rows.length).toBeLessThan(40);
    expect(rows[0]?.textContent).toBe("Objeto 0");
  });

  it("List: keyboard selection with arrows and space", () => {
    const onSelectionChange = vi.fn();
    render(
      <List
        ariaLabel="Objetos"
        items={many.slice(0, 50)}
        getKey={(it) => it.id}
        rowHeight={30}
        height={300}
        selectionMode="multiple"
        onSelectionChange={onSelectionChange}
        renderRow={(it) => it.name}
      />,
    );
    const list = screen.getByRole("listbox");
    list.focus();
    fireEvent.keyDown(list, { key: "ArrowDown" });
    fireEvent.keyDown(list, { key: "ArrowDown" });
    expect(list.getAttribute("aria-activedescendant")).toMatch(/-row-1$/);
    fireEvent.keyDown(list, { key: " " });
    expect([...(onSelectionChange.mock.lastCall?.[0] ?? [])]).toEqual([1]);
    fireEvent.keyDown(list, { key: "ArrowDown" });
    fireEvent.keyDown(list, { key: " " });
    expect([...(onSelectionChange.mock.lastCall?.[0] ?? [])]).toEqual([1, 2]);
    expect(screen.getByText("Objeto 2").getAttribute("aria-selected")).toBe(
      "true",
    );
    fireEvent.keyDown(list, { key: "Home" });
    expect(list.getAttribute("aria-activedescendant")).toMatch(/-row-0$/);
  });

  it("List: single selection follows the arrows and Enter activates", () => {
    const onActivate = vi.fn();
    render(
      <List
        ariaLabel="Servidores"
        items={many.slice(0, 5)}
        getKey={(it) => it.id}
        rowHeight={30}
        height={300}
        onActivate={onActivate}
        renderRow={(it) => it.name}
      />,
    );
    const list = screen.getByRole("listbox");
    fireEvent.keyDown(list, { key: "End" });
    expect(screen.getByText("Objeto 4").getAttribute("aria-selected")).toBe(
      "true",
    );
    fireEvent.keyDown(list, { key: "Enter" });
    expect(onActivate).toHaveBeenCalledWith(many[4], 4);
  });

  it("List: shows empty, loading and error states", () => {
    const onRetry = vi.fn();
    const props = {
      ariaLabel: "Objetos",
      getKey: (it: { id: number }) => it.id,
      rowHeight: 30,
      renderRow: () => null,
    };
    const { rerender } = render(
      <List {...props} items={[]} emptyText="Aún no tienes personajes" />,
    );
    expect(screen.getByText("Aún no tienes personajes")).toBeTruthy();
    rerender(<List {...props} items={[]} status="loading" />);
    expect(screen.getByRole("status").getAttribute("aria-busy")).toBe("true");
    rerender(
      <List
        {...props}
        items={[]}
        status="error"
        errorText="Servidor no disponible"
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "Servidor no disponible",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
