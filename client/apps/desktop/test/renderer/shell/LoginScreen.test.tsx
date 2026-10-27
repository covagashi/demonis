// @vitest-environment jsdom

import { createFakeClock } from "@dc/game-core";
import { createSettingsStore, installSettingsStore } from "@dc/ui";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { fakeServices, fakeSource, renderShell, stateWith } from "./harness";

afterEach(cleanup);

const submit = () => screen.getByRole("button", { name: "Conectar" });
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("LoginScreen", () => {
  it("LoginScreen: disables submit under 3 chars", async () => {
    const source = fakeSource(stateWith("idle", null));
    await renderShell(source);
    expect(submit().getAttribute("aria-disabled")).toBe("true");
    type("Cuenta", "dc");
    type("Contraseña", "secreto");
    expect(submit().getAttribute("aria-disabled")).toBe("true");
    type("Cuenta", "dctest1");
    type("Contraseña", "ab");
    expect(submit().getAttribute("aria-disabled")).toBe("true");
    type("Contraseña", "abc");
    expect(submit().getAttribute("aria-disabled")).toBeNull();
    // Caracteres que el login no admite: aviso y botón inactivo.
    type("Cuenta", "dc test");
    expect(screen.getByText("Solo letras, números y _ @ . -")).toBeTruthy();
    expect(submit().getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(submit());
    expect(source.intents).toEqual([]);
  });

  it("general.language goes to the login intent for new connections", async () => {
    const store = createSettingsStore(undefined, createFakeClock());
    installSettingsStore(store);
    store.set("general.language", "fr");
    const source = fakeSource(stateWith("idle", null));
    await renderShell(source);
    type("Cuenta", "dctest1");
    type("Contraseña", "secreto");
    fireEvent.submit(
      screen.getByLabelText("Contraseña").closest("form") as HTMLFormElement,
    );
    expect(source.intents).toEqual([
      {
        type: "login",
        account: "dctest1",
        password: "secreto",
        language: "fr",
      },
    ]);
    installSettingsStore(undefined);
  });

  it("LoginScreen: Enter submits", async () => {
    const services = fakeServices();
    const source = fakeSource(stateWith("idle", null));
    await renderShell(source, services);
    type("Cuenta", "dctest1");
    type("Contraseña", "secreto");
    fireEvent.submit(
      screen.getByLabelText("Contraseña").closest("form") as HTMLFormElement,
    );
    expect(source.intents).toEqual([
      {
        type: "login",
        account: "dctest1",
        password: "secreto",
        language: "es",
      },
    ]);
    expect(services.saveLoginSettings).toHaveBeenCalledWith({
      rememberedAccount: "dctest1",
    });
  });

  it("LoginScreen: shows AlEf message and focuses password", async () => {
    const source = fakeSource(stateWith("login"));
    await renderShell(source);
    expect(
      screen
        .getByRole("button", { name: /Conectando/ })
        .getAttribute("aria-busy"),
    ).toBe("true");
    await act(async () =>
      source.set(stateWith("closed", { lastError: { code: "f" } })),
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "Cuenta o contraseña incorrectas.",
    );
    expect(document.activeElement).toBe(screen.getByLabelText("Contraseña"));
    // Baneo temporal con días, horas y minutos.
    await act(async () =>
      source.set(
        stateWith("closed", {
          lastError: { code: "k", ban: { days: 2, hours: 3, minutes: 4 } },
        }),
      ),
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "Esta cuenta está baneada durante 2 d, 3 h y 4 min.",
    );
  });

  it("LoginScreen: queue state shows position and cancel", async () => {
    const source = fakeSource(stateWith("queue", { queuePosition: 3 }));
    await renderShell(source);
    expect(screen.getByText("En la cola")).toBeTruthy();
    expect(screen.getByTestId("queue-position").textContent).toBe("3");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(source.intents).toEqual([{ type: "disconnect" }]);
  });

  it("LoginScreen: server down offers Reintentar", async () => {
    const source = fakeSource(
      stateWith(
        "closed",
        {},
        { link: { role: "login", status: "closed", detail: "error" } },
      ),
    );
    await renderShell(source);
    expect(screen.getByRole("alert").textContent).toBe(
      "No se puede conectar con el servidor de login (127.0.0.1:1135).",
    );
    expect(screen.getByText("Servidor de login sin respuesta")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });
});
