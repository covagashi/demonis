import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ForgetSpellDialog } from "../../src/panels/spells";

describe("ForgetSpellDialog", () => {
  it("ForgetSpellDialog lists level 2+ spells and forgets the chosen one", () => {
    const onForget = vi.fn();
    const onCancel = vi.fn();
    render(
      <ForgetSpellDialog
        spells={[
          { id: 141, name: "Presión", level: 4 },
          { id: 142, name: "Salto", level: 1 },
        ]}
        onForget={onForget}
        onCancel={onCancel}
      />,
    );
    expect(screen.queryByText("Salto")).toBeNull();
    const confirm = screen.getByRole("button", { name: "Olvidar" });
    fireEvent.click(confirm);
    expect(onForget).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("radio"));
    fireEvent.click(confirm);
    expect(onForget).toHaveBeenCalledWith(141);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalled();
  });
});
