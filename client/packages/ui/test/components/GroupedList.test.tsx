import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { GroupedList, GroupedListRow } from "../../src/components/GroupedList";

describe("GroupedList", () => {
  it("renders header, inset rows and footer", () => {
    render(
      <GroupedList header="Pantalla" footer="Se aplica al instante">
        <GroupedListRow selected>Calidad gráfica</GroupedListRow>
        <GroupedListRow>Coordenadas</GroupedListRow>
      </GroupedList>,
    );

    expect(screen.getByText("Pantalla")).toBeDefined();
    expect(
      screen.getByText("Calidad gráfica").getAttribute("data-selected"),
    ).toBe("true");
    expect(screen.getByText("Coordenadas")).toBeDefined();
    expect(screen.getByText("Se aplica al instante")).toBeDefined();
  });
});
