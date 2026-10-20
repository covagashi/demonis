import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Tabs } from "../src/components/Tabs";

const items = [
  { value: "effects", label: "Efectos", content: "Lista de efectos" },
  {
    value: "conditions",
    label: "Condiciones",
    content: "Lista de condiciones",
  },
  { value: "set", label: "Panoplia", content: "Bonus de panoplia" },
];

describe("Tabs", () => {
  it("Tabs: arrow keys move selection", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Tabs items={items} onValueChange={onValueChange} />);
    const tab = (name: string) => screen.getByRole("tab", { name });
    expect(tab("Efectos").getAttribute("aria-selected")).toBe("true");
    await user.click(tab("Efectos"));
    await user.keyboard("{ArrowRight}");
    expect(tab("Condiciones").getAttribute("aria-selected")).toBe("true");
    expect(onValueChange).toHaveBeenLastCalledWith("conditions");
    expect(screen.getByText("Lista de condiciones")).toBeTruthy();
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(tab("Panoplia").getAttribute("aria-selected")).toBe("true");
  });
});
