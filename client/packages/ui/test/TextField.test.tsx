import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TextField } from "../src/components/TextField";

describe("TextField", () => {
  it("TextField: shows error text with aria-invalid", () => {
    render(
      <TextField label="Cuenta" error="Cuenta o contraseña incorrectas" />,
    );
    const input = screen.getByLabelText("Cuenta");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const note = screen.getByText("Cuenta o contraseña incorrectas");
    expect(input.getAttribute("aria-describedby")).toBe(note.id);
  });

  it("TextField: password reveal toggles the input type", () => {
    render(
      <TextField
        label="Contraseña"
        type="password"
        maxLength={32}
        showCounter
      />,
    );
    const input = screen.getByLabelText("Contraseña") as HTMLInputElement;
    expect(input.type).toBe("password");
    fireEvent.click(
      screen.getByRole("button", { name: "Mostrar la contraseña" }),
    );
    expect(input.type).toBe("text");
    expect(
      screen.getByRole("button", { name: "Ocultar la contraseña" }),
    ).toBeTruthy();
    fireEvent.change(input, { target: { value: "secreto" } });
    expect(screen.getByText("7 / 32")).toBeTruthy();
  });
});
