import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AccountDialog, type AccountDialogProps } from "../../src/heroes";

const SERVERS = [
  { id: 1, name: "Jiva" },
  { id: 2, name: "Pandore" },
];

function setup(extra: Partial<AccountDialogProps> = {}) {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  render(
    <AccountDialog
      open
      secretsAvailable
      servers={SERVERS}
      onSubmit={onSubmit}
      onCancel={onCancel}
      {...extra}
    />,
  );
  return { onSubmit, onCancel };
}

function field(name: string): HTMLInputElement {
  return screen.getByLabelText(name) as HTMLInputElement;
}

describe("AccountDialog", { timeout: 20000 }, () => {
  it("AccountDialog: remember disabled when secrets unavailable", () => {
    const { onSubmit } = setup({ secretsAvailable: false });
    const box = screen.getByRole("checkbox", {
      name: "Recordar la contraseña en este equipo",
    });
    expect(box.getAttribute("aria-disabled")).toBe("true");
    expect(box.getAttribute("aria-checked")).toBe("false");
    expect(
      screen.getByText(/Este equipo no permite recordar contraseñas/),
    ).toBeTruthy();
    // Sin recordar, la contraseña no es obligatoria y no se guarda.
    fireEvent.change(field("Cuenta"), { target: { value: "panda" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));
    expect(onSubmit).toHaveBeenCalledWith({
      label: "panda",
      account: "panda",
      password: null,
      remember: false,
      serverId: null,
      characterId: null,
    });
  });

  it("AccountDialog: empty password keeps stored secret on edit", () => {
    const { onSubmit } = setup({
      initial: {
        label: "Loot-Un",
        account: "panda",
        remember: true,
        serverId: 2,
        characterId: "102",
      },
    });
    expect(field("Cuenta").value).toBe("panda");
    expect(field("Contraseña").value).toBe("");
    fireEvent.change(field("Nombre visible"), {
      target: { value: "Loot Uno" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      label: "Loot Uno",
      account: "panda",
      password: null,
      remember: true,
      serverId: 2,
      characterId: "102",
    });
  });

  it("AccountDialog: new account with remember needs a password", () => {
    const { onSubmit } = setup();
    fireEvent.change(field("Cuenta"), { target: { value: "panda" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/Escribe la contraseña/)).toBeTruthy();
    fireEvent.change(field("Contraseña"), { target: { value: "secreto" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      password: "secreto",
      remember: true,
    });
  });
});
