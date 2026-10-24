import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ITEM_DRAG_TYPE, ItemSlot } from "../src/components/ItemSlot";

describe("ItemSlot", () => {
  it("ItemSlot: shows quantity only above 1", () => {
    const { rerender } = render(
      <ItemSlot item={{ icon: "a.webp", name: "Pan", quantity: 1 }} />,
    );
    expect(screen.getByRole("button", { name: "Pan" }).textContent).toBe("");
    rerender(
      <ItemSlot item={{ icon: "a.webp", name: "Pan", quantity: 1176 }} />,
    );
    expect(screen.getByRole("button", { name: "Pan" }).textContent).toBe(
      "1 176",
    );
  });

  it("ItemSlot rarity frame per tier", () => {
    const { unmount: unmountCommon } = render(
      <ItemSlot item={{ icon: "a.webp", name: "Comun", rarity: "common" }} />,
    );
    expect(
      screen
        .getByRole("button", { name: "Comun" })
        .style.getPropertyValue("--slot-rarity"),
    ).toBe("");
    unmountCommon();
    for (const rarity of ["rare", "epic", "legendary"] as const) {
      const { unmount } = render(
        <ItemSlot item={{ icon: "a.webp", name: "Botas", rarity }} />,
      );
      const slot = screen.getByRole("button", { name: "Botas" });
      expect(slot.style.getPropertyValue("--slot-rarity")).toBe(
        `var(--c-rarity-${rarity})`,
      );
      unmount();
    }
    render(<ItemSlot item={{ icon: "a.webp", name: "Pan" }} />);
    expect(
      screen
        .getByRole("button", { name: "Pan" })
        .style.getPropertyValue("--slot-rarity"),
    ).toBe("");
  });

  it("ItemSlot: drop hands over application/x-dc-item data", () => {
    const onDrop = vi.fn();
    render(<ItemSlot ariaLabel="Casco" onDrop={onDrop} />);
    const data = new Map([[ITEM_DRAG_TYPE, "item:42"]]);
    const dataTransfer = {
      types: [ITEM_DRAG_TYPE],
      getData: (k: string) => data.get(k) ?? "",
    };
    fireEvent.dragOver(screen.getByRole("button", { name: "Casco" }), {
      dataTransfer,
    });
    fireEvent.drop(screen.getByRole("button", { name: "Casco" }), {
      dataTransfer,
    });
    expect(onDrop.mock.calls[0]?.[0]).toBe("item:42");
  });
});
