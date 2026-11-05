// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { UpdatesApi } from "../../../src/contract/api";
import { RegisterForm } from "../../../src/renderer/screens/RegisterForm";
import { UpdateNotice } from "../../../src/renderer/shell/UpdateNotice";
import { fakeServices, fakeSource, renderShell, stateWith } from "./harness";

afterEach(cleanup);

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function fillValid() {
  type("Cuenta", "Nuevo_1");
  type("Apodo", "Nuevo");
  type("Contraseña", "claveSegura1");
  type("Repite la contraseña", "claveSegura1");
  fireEvent.click(screen.getByRole("checkbox"));
}

const reply = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("RegisterForm", () => {
  it("no envía un formulario inválido y avisa en español", async () => {
    const doFetch = reply(200, { ok: true });
    render(
      <RegisterForm
        config={{ url: "/register" }}
        onCancel={vi.fn()}
        onDone={vi.fn()}
        doFetch={doFetch as unknown as typeof fetch}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    await act(async () => {});
    expect(doFetch).not.toHaveBeenCalled();
    expect(
      screen.getByText(/La cuenta debe tener de 3 a 20 caracteres/),
    ).toBeTruthy();
    expect(screen.getByText(/Tienes que aceptar la privacidad/)).toBeTruthy();
  });

  it("envía el formulario y devuelve la cuenta en minúsculas", async () => {
    const doFetch = reply(200, { ok: true });
    const onDone = vi.fn();
    render(
      <RegisterForm
        config={{ url: "/register" }}
        onCancel={vi.fn()}
        onDone={onDone}
        doFetch={doFetch as unknown as typeof fetch}
      />,
    );
    fillValid();
    fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    await act(async () => {});
    expect(onDone).toHaveBeenCalledWith("nuevo_1");
    const init = (doFetch.mock.calls as unknown[][])[0]?.[1] as RequestInit;
    expect(JSON.parse(String(init.body))).toEqual({
      account: "Nuevo_1",
      pseudo: "Nuevo",
      password: "claveSegura1",
    });
  });

  it("enseña el error del servidor en su campo", async () => {
    render(
      <RegisterForm
        config={{ url: "/register" }}
        onCancel={vi.fn()}
        onDone={vi.fn()}
        doFetch={
          reply(409, {
            ok: false,
            error: "account_taken",
          }) as unknown as typeof fetch
        }
      />,
    );
    fillValid();
    fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
    await act(async () => {});
    expect(
      screen.getByText("Esa cuenta ya existe. Prueba con otra."),
    ).toBeTruthy();
    // Al editar el campo, el error del servidor desaparece.
    type("Cuenta", "Otro_2");
    expect(
      screen.queryByText("Esa cuenta ya existe. Prueba con otra."),
    ).toBeNull();
  });

  it("los enlaces legales apuntan a las páginas estáticas", () => {
    render(
      <RegisterForm
        config={{ url: "/register" }}
        onCancel={vi.fn()}
        onDone={vi.fn()}
      />,
    );
    const hrefs = screen
      .getAllByRole("link")
      .map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["/privacidad/", "/donaciones/"]);
  });
});

describe("LoginScreen: Crear una cuenta", () => {
  it("abre el formulario y, al terminar, vuelve con la cuenta escrita", async () => {
    const services = fakeServices({ register: { url: "/register" } });
    const realFetch = globalThis.fetch;
    globalThis.fetch = reply(200, { ok: true }) as unknown as typeof fetch;
    try {
      await renderShell(fakeSource(stateWith("idle", null)), services);
      fireEvent.click(screen.getByRole("button", { name: "Crear una cuenta" }));
      fillValid();
      fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
      await act(async () => {});
      expect(screen.getByText("Cuenta creada")).toBeTruthy();
      expect((screen.getByLabelText("Cuenta") as HTMLInputElement).value).toBe(
        "nuevo_1",
      );
      expect(screen.getByRole("button", { name: "Conectar" })).toBeTruthy();
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("sin registro configurado conserva el aviso de antes", async () => {
    await renderShell(fakeSource(stateWith("idle", null)));
    fireEvent.click(screen.getByRole("button", { name: "Crear una cuenta" }));
    expect(screen.getByText(/aún no está configurada/)).toBeTruthy();
  });

  it("el pie lleva privacidad y donaciones", async () => {
    await renderShell(fakeSource(stateWith("idle", null)));
    expect(
      screen.getByRole("link", { name: "Privacidad" }).getAttribute("href"),
    ).toBe("/privacidad/");
    expect(
      screen.getByRole("link", { name: "Donaciones" }).getAttribute("href"),
    ).toBe("/donaciones/");
  });
});

describe("UpdateNotice", () => {
  it("enseña el aviso al llegar la versión nueva y recarga solo al pulsar", async () => {
    let listener: (v: boolean) => void = () => {};
    const reload = vi.fn();
    const updates: UpdatesApi = {
      available: () => false,
      subscribe: (cb) => {
        listener = cb;
        return () => {};
      },
      reload,
    };
    render(<UpdateNotice updates={updates} />);
    expect(screen.queryByRole("status")).toBeNull();
    act(() => listener(true));
    expect(
      screen.getByText(
        "Hay una versión nueva de Pippop. Recarga la página para usarla.",
      ),
    ).toBeTruthy();
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Recargar" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("sin updates no pinta nada", () => {
    const { container } = render(<UpdateNotice updates={undefined} />);
    expect(container.textContent).toBe("");
  });
});
