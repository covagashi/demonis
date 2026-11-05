import { describe, expect, it, vi } from "vitest";

import {
  mapServerError,
  type RegisterForm,
  registerBody,
  SERVER_ERROR_CODES,
  submitRegister,
  validateRegister,
} from "../../src/renderer/screens/register";

const GOOD: RegisterForm = {
  account: "Nuevo_1",
  pseudo: "Nuevo",
  password: "claveSegura1",
  password2: "claveSegura1",
  email: "",
  terms: true,
  captcha: null,
};

const validate = (patch: Partial<RegisterForm>, captchaRequired = false) =>
  validateRegister({ ...GOOD, ...patch }, { captchaRequired });

describe("registro: validación del formulario (RegisterValidation.kt)", () => {
  it("acepta un formulario correcto, con o sin correo", () => {
    expect(validate({})).toEqual({});
    expect(validate({ email: "yo@correo.es" })).toEqual({});
  });

  it("cuenta: 3 a 20 caracteres de [a-zA-Z0-9_-]", () => {
    expect(validate({ account: "ab" }).account).toBe(
      "register.error.invalid_account",
    );
    expect(validate({ account: "a".repeat(21) }).account).toBeDefined();
    expect(validate({ account: "con espacio" }).account).toBeDefined();
    expect(validate({ account: "a@b.es" }).account).toBeDefined();
    expect(validate({ account: "abc" }).account).toBeUndefined();
    expect(validate({ account: "a".repeat(20) }).account).toBeUndefined();
  });

  it("apodo: letra inicial, alfanumérico, sin admin ni modo, distinto de la cuenta", () => {
    const err = "register.error.invalid_pseudo";
    expect(validate({ pseudo: "1abc" }).pseudo).toBe(err);
    expect(validate({ pseudo: "ab" }).pseudo).toBe(err);
    expect(validate({ pseudo: "con_guion" }).pseudo).toBe(err);
    expect(validate({ pseudo: "Administrador" }).pseudo).toBe(err);
    expect(validate({ pseudo: "xMODOx" }).pseudo).toBe(err);
    expect(validate({ account: "nuevo", pseudo: "NUEVO" }).pseudo).toBe(err);
    expect(validate({ pseudo: "Abc123" }).pseudo).toBeUndefined();
  });

  it("contraseña: 8 a 32 ASCII visibles, distinta de la cuenta y repetida igual", () => {
    const err = "register.error.invalid_password";
    expect(validate({ password: "corta1", password2: "corta1" }).password).toBe(
      err,
    );
    const largo = "a".repeat(33);
    expect(validate({ password: largo, password2: largo }).password).toBe(err);
    const conEspacio = "con espacio 1";
    expect(
      validate({ password: conEspacio, password2: conEspacio }).password,
    ).toBe(err);
    const conTilde = "contraseñaLarga";
    expect(validate({ password: conTilde, password2: conTilde }).password).toBe(
      err,
    );
    expect(
      validate({
        account: "micuenta1",
        password: "MiCuenta1",
        password2: "MiCuenta1",
      }).password,
    ).toBe(err);
    expect(validate({ password2: "otra cosa" }).password2).toBe(
      "register.error.mismatch",
    );
    const justo = "a".repeat(32);
    expect(validate({ password: justo, password2: justo })).toEqual({});
  });

  it("correo opcional: si se escribe, tiene que parecer un correo", () => {
    expect(validate({ email: "sin-arroba" }).email).toBe(
      "register.error.invalid_email",
    );
    expect(validate({ email: "a@b" }).email).toBeDefined();
    expect(validate({ email: `${"a".repeat(100)}@b.es` }).email).toBeDefined();
    expect(validate({ email: "  yo@correo.es  " }).email).toBeUndefined();
  });

  it("exige aceptar las condiciones y, con Turnstile, el token", () => {
    expect(validate({ terms: false }).terms).toBe("register.error.terms");
    expect(validate({}, true).captcha).toBe("register.error.captchaMissing");
    expect(validate({ captcha: "tok" }, true)).toEqual({});
  });
});

describe("registro: cuerpo y errores del servidor", () => {
  it("el cuerpo omite el correo vacío y lleva el token si lo hay", () => {
    expect(JSON.parse(registerBody(GOOD))).toEqual({
      account: "Nuevo_1",
      password: "claveSegura1",
      pseudo: "Nuevo",
    });
    expect(
      JSON.parse(
        registerBody({ ...GOOD, email: " yo@correo.es ", captcha: "tok" }),
      ),
    ).toMatchObject({ email: "yo@correo.es", turnstileToken: "tok" });
  });

  it("cada código del servidor tiene campo y clave propios", () => {
    expect(mapServerError("account_taken")).toEqual({
      field: "account",
      key: "register.error.account_taken",
    });
    expect(mapServerError("pseudo_taken").field).toBe("pseudo");
    expect(mapServerError("invalid_password").field).toBe("password");
    expect(mapServerError("invalid_email").field).toBe("email");
    expect(mapServerError("captcha").field).toBe("captcha");
    expect(mapServerError("rate_limited")).toEqual({
      field: null,
      key: "register.error.rate_limited",
    });
    expect(mapServerError("server").key).toBe("register.error.server");
    // Un código que no conocemos se trata como fallo del servidor.
    expect(mapServerError("algo_nuevo")).toEqual({
      field: null,
      key: "register.error.server",
    });
    expect(SERVER_ERROR_CODES).toHaveLength(9);
  });
});

const reply = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("registro: submitRegister", () => {
  it("éxito: la cuenta vuelve en minúsculas", async () => {
    const doFetch = reply(200, { ok: true });
    const out = await submitRegister(
      "/register",
      GOOD,
      doFetch as unknown as typeof fetch,
    );
    expect(out).toEqual({ ok: true, account: "nuevo_1" });
    const call = (doFetch.mock.calls as unknown[][])[0] as [
      string,
      RequestInit,
    ];
    expect(call[0]).toBe("/register");
    expect(call[1].method).toBe("POST");
  });

  it("error del servidor: campo y clave", async () => {
    const out = await submitRegister(
      "/register",
      GOOD,
      reply(409, {
        ok: false,
        error: "account_taken",
      }) as unknown as typeof fetch,
    );
    expect(out).toEqual({
      ok: false,
      field: "account",
      key: "register.error.account_taken",
      code: "account_taken",
    });
  });

  it("sin red o con cuerpo ilegible", async () => {
    const down = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    expect(
      await submitRegister("/register", GOOD, down as unknown as typeof fetch),
    ).toMatchObject({ ok: false, key: "register.error.network" });
    const html = vi.fn(
      async () => new Response("<html>502</html>", { status: 502 }),
    );
    expect(
      await submitRegister("/register", GOOD, html as unknown as typeof fetch),
    ).toMatchObject({ ok: false, key: "register.error.server" });
  });
});
