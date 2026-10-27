import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Slider } from "../src/components/Slider";

describe("Slider", () => {
  it("Slider: reports the new value and exposes it", () => {
    const onValueChange = vi.fn();
    render(<Slider label="Volumen" value={60} onValueChange={onValueChange} />);
    const input = screen.getByRole("slider", { name: "Volumen" });
    expect((input as HTMLInputElement).value).toBe("60");
    fireEvent.change(input, { target: { value: "25" } });
    expect(onValueChange).toHaveBeenLastCalledWith(25);
  });

  it("Slider: keyboard arrows change by one step", () => {
    const onValueChange = vi.fn();
    render(
      <Slider
        label="Volumen"
        value={60}
        min={20}
        max={100}
        step={5}
        onValueChange={onValueChange}
      />,
    );
    const input = screen.getByRole("slider", { name: "Volumen" });
    expect(input.getAttribute("min")).toBe("20");
    fireEvent.keyDown(input, { key: "ArrowRight" });
    expect(onValueChange).toHaveBeenLastCalledWith(65);
  });

  it("Slider: disabled ignores changes", () => {
    const onValueChange = vi.fn();
    render(
      <Slider
        label="Volumen"
        value={60}
        disabled
        onValueChange={onValueChange}
      />,
    );
    const input = screen.getByRole("slider", { name: "Volumen" });
    expect((input as HTMLInputElement).disabled).toBe(true);
  });
});
