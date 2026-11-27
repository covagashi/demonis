import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Switch } from "../../src/components/Switch";

describe("Switch", () => {
  it("toggles aria-checked and calls onCheckedChange", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(
      <Switch
        label="Modo táctico"
        defaultChecked={false}
        onCheckedChange={onCheckedChange}
      />,
    );

    const sw = screen.getByRole("switch", { name: "Modo táctico" });
    expect(sw.getAttribute("aria-checked")).toBe("false");

    await user.click(sw);
    expect(sw.getAttribute("aria-checked")).toBe("true");
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it("does not toggle when disabled", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(
      <Switch
        label="Bloqueado"
        checked={false}
        disabled
        onCheckedChange={onCheckedChange}
      />,
    );

    await user.click(screen.getByRole("switch", { name: "Bloqueado" }));
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});
