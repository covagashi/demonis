import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ItemLink } from "../../src/hud/Chat/ItemLink";

describe("ItemLink", () => {
  it("ItemLink: hover shows tooltip with level", async () => {
    render(
      <ItemLink
        sessionId="s1"
        typeName="Pan"
        item={{
          templateId: 468,
          name: "Pan de Amakna",
          effects: "f186#65#0#0#0d0+0",
          level: 7,
        }}
      />,
    );
    const link = screen.getByText("[Pan de Amakna]");
    expect(link.getAttribute("data-rarity")).toBe("rare");
    fireEvent.pointerEnter(link);
    fireEvent.mouseEnter(link);
    fireEvent.mouseMove(link);
    expect(await screen.findByText("Nivel 7 · Pan")).toBeTruthy();
  });

  it("ItemLink colored by f186 tier", () => {
    const expected = ["common", "rare", "epic", "legendary"];
    expected.forEach((name, i) => {
      const { unmount } = render(
        <ItemLink
          sessionId="s1"
          item={{
            templateId: 1,
            name: `Objeto ${i}`,
            effects: `f186#${(0x64 + i).toString(16)}#0#0#0d0+0`,
            level: 1,
          }}
        />,
      );
      expect(
        screen.getByText(`[Objeto ${i}]`).getAttribute("data-rarity"),
      ).toBe(name);
      unmount();
    });
  });
});
