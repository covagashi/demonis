import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactElement, useEffect } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  ContextMenuProvider,
  type MenuEntry,
  useContextMenu,
} from "../src/components/ContextMenu";

function OpenOnMount({ items }: { items: readonly MenuEntry[] }): ReactElement {
  const { openAt } = useContextMenu();
  useEffect(() => {
    openAt(300, 200, items, "Aeren");
  }, [openAt, items]);
  return <div>mundo</div>;
}

const flush = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

describe("ContextMenu", () => {
  it("ContextMenu: openAt renders items at position", async () => {
    const items: MenuEntry[] = [
      { id: "talk", label: "Hablar" },
      { type: "separator", id: "s1" },
      { id: "trade", label: "Intercambiar" },
    ];
    render(
      <ContextMenuProvider>
        <OpenOnMount items={items} />
      </ContextMenuProvider>,
    );
    await flush();
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual([
      "Hablar",
      "Intercambiar",
    ]);
    expect(screen.getByText("Aeren")).toBeTruthy();
    const positioner = screen.getByRole("menu").parentElement as HTMLElement;
    // Floating UI coloca el menú con un translate desde la esquina del lienzo.
    expect(positioner.style.transform).toBe("translate(300px, 200px)");
  });

  it("ContextMenu: disabled item does not fire", async () => {
    const user = userEvent.setup();
    const onTrade = vi.fn();
    const onTalk = vi.fn();
    const items: MenuEntry[] = [
      {
        id: "trade",
        label: "Intercambiar",
        disabled: true,
        reason: "Está en combate",
        onSelect: onTrade,
      },
      { id: "talk", label: "Hablar", onSelect: onTalk },
    ];
    render(
      <ContextMenuProvider>
        <OpenOnMount items={items} />
      </ContextMenuProvider>,
    );
    await flush();
    expect(screen.getByText("Está en combate")).toBeTruthy();
    await user.click(screen.getByText("Intercambiar"));
    expect(onTrade).not.toHaveBeenCalled();
    expect(screen.getByRole("menu")).toBeTruthy();
    await user.click(screen.getByText("Hablar"));
    expect(onTalk).toHaveBeenCalledTimes(1);
    await flush();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("sprint 53 (E9): the popup never grows past the viewport and scrolls", () => {
    const css = readFileSync(
      join(__dirname, "../src/components/ContextMenu/ContextMenu.module.css"),
      "utf8",
    );
    const popup = /\.popup\s*\{([^}]*)\}/u.exec(css)?.[1] ?? "";
    expect(popup).toMatch(/max-height:\s*var\(--available-height/u);
    expect(popup).toMatch(/overflow-y:\s*auto/u);
  });
});
