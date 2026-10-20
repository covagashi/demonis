import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Checkbox } from "../src/components/Checkbox";

describe("Checkbox", () => {
  it("Checkbox: clicking the label toggles it", () => {
    const onCheckedChange = vi.fn();
    render(
      <Checkbox label="Recordar la cuenta" onCheckedChange={onCheckedChange} />,
    );
    const box = screen.getByRole("checkbox", { name: "Recordar la cuenta" });
    expect(box.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(screen.getByText("Recordar la cuenta"));
    expect(box.getAttribute("aria-checked")).toBe("true");
    expect(onCheckedChange).toHaveBeenLastCalledWith(true);
  });
});
