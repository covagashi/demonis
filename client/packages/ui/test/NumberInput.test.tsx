import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { NumberInput } from "../src/components/NumberInput";

describe("NumberInput", () => {
  it("NumberInput: clamps to max on blur", () => {
    const onValueChange = vi.fn();
    render(
      <NumberInput
        label="Cantidad"
        defaultValue={5}
        min={1}
        max={100}
        onValueChange={onValueChange}
      />,
    );
    const input = screen.getByRole("textbox") as HTMLInputElement;
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "999" } });
    fireEvent.blur(input);
    expect(input.value).toBe("100");
    expect(onValueChange).toHaveBeenLastCalledWith(100);
  });

  it("NumberInput: shift+arrow steps by 10", () => {
    render(
      <NumberInput label="Cantidad" defaultValue={5} min={0} max={1000} />,
    );
    const input = screen.getByRole("textbox") as HTMLInputElement;
    fireEvent.keyDown(input, { key: "ArrowUp", shiftKey: true });
    expect(input.value).toBe("15");
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input.value).toBe("16");
  });

  it("NumberInput: formats thousands with a thin space", () => {
    render(<NumberInput label="Kamas" defaultValue={1176} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe(
      "1 176",
    );
  });
});
