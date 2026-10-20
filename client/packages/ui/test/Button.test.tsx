import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Button } from "../src/components/Button";

describe("Button", () => {
  it("Button: does not fire onClick when disabled or loading", () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button disabled onClick={onClick}>
        Conectar
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Conectar" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(button);
    rerender(
      <Button loading onClick={onClick}>
        Conectar
      </Button>,
    );
    expect(button.getAttribute("aria-busy")).toBe("true");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    rerender(<Button onClick={onClick}>Conectar</Button>);
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
