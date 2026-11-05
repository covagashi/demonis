/**
 * Sprint 43 en el navegador, sin servidor: formulario de registro (`POST /register` simulado con
 * `page.route`), aviso de versión nueva (`/version.json` simulado), pie del login con versión y
 * enlaces legales, y las páginas estáticas `/privacidad/` y `/donaciones/`. El registro contra el
 * login real está en `../sprint43-register-live.spec.ts`.
 */

import { expect, type Page, test } from "@playwright/test";

import { closeApp, type Launched, launchApp, WEB_ORIGIN } from "../harness";
import { requireAssets } from "../worldHarness";

const shot = {
  maxDiffPixelRatio: 0.002,
  animations: "disabled",
  caret: "hide",
} as const;

async function openLogin(): Promise<Launched> {
  requireAssets();
  const launched = await launchApp();
  const { page } = launched;
  await expect(async () => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const size = await page.evaluate(() => [innerWidth, innerHeight]);
    expect(size).toEqual([1280, 800]);
  }).toPass({ timeout: 10000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator('[data-screen="login"]').waitFor();
  await page.evaluate(() => document.fonts.ready);
  return launched;
}

async function still(page: Page): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
}

async function fillRegister(page: Page): Promise<void> {
  await page.getByRole("textbox", { name: "Cuenta" }).fill("Nuevo_1");
  await page.getByRole("textbox", { name: "Apodo" }).fill("Nuevo");
  await page.getByLabel("Contraseña", { exact: true }).fill("claveSegura1");
  await page.getByLabel("Repite la contraseña").fill("claveSegura1");
  await page.getByRole("checkbox").click();
}

test("sprint43: login footer shows version and legal links", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await openLogin();
    const { page } = launched;
    await expect(page.getByText("Versión 1.0.0")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Privacidad" }),
    ).toHaveAttribute("href", "/privacidad/");
    await expect(
      page.getByRole("link", { name: "Donaciones" }),
    ).toHaveAttribute("href", "/donaciones/");
    await still(page);
    await expect(page).toHaveScreenshot("sprint43-login.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint43: register form validates, maps server errors and returns to login", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await openLogin();
    const { page } = launched;
    const bodies: unknown[] = [];
    let reply: { status: number; body: unknown } = {
      status: 409,
      body: { ok: false, error: "account_taken" },
    };
    await page.route("**/register", async (route) => {
      bodies.push(route.request().postDataJSON());
      await route.fulfill({
        status: reply.status,
        contentType: "application/json",
        body: JSON.stringify(reply.body),
      });
    });

    await page.getByRole("button", { name: "Crear una cuenta" }).click();
    await expect(
      page.getByRole("form", { name: "Crear una cuenta" }),
    ).toBeVisible();

    // Sin rellenar: avisa en cada campo y no envía nada.
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(
      page.getByText(/La cuenta debe tener de 3 a 20 caracteres/),
    ).toBeVisible();
    await expect(
      page.getByText("Tienes que aceptar la privacidad"),
    ).toBeVisible();
    expect(bodies).toEqual([]);
    await still(page);
    await expect(page).toHaveScreenshot("sprint43-register-errors.png", shot);

    // Formulario válido: el servidor dice que la cuenta existe.
    await fillRegister(page);
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(
      page.getByText("Esa cuenta ya existe. Prueba con otra."),
    ).toBeVisible();
    expect(bodies).toEqual([
      { account: "Nuevo_1", pseudo: "Nuevo", password: "claveSegura1" },
    ]);

    // Otra cuenta: se crea y vuelve al login con la cuenta escrita.
    reply = { status: 200, body: { ok: true } };
    await page.getByRole("textbox", { name: "Cuenta" }).fill("Otro_2");
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByText("Cuenta creada")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Cuenta" })).toHaveValue(
      "otro_2",
    );
    await expect(page.getByRole("button", { name: "Conectar" })).toBeVisible();
    await still(page);
    await expect(page).toHaveScreenshot("sprint43-register-done.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint43: register form with the filled fields", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await openLogin();
    const { page } = launched;
    await page.getByRole("button", { name: "Crear una cuenta" }).click();
    await fillRegister(page);
    await page
      .getByRole("textbox", { name: "Correo (opcional)" })
      .fill("yo@correo.es");
    await still(page);
    await expect(page).toHaveScreenshot("sprint43-register-filled.png", shot);
  } finally {
    await closeApp(launched);
  }
});

test("sprint43: new version notice appears when version.json changes and only reloads on click", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await openLogin();
    const { page } = launched;
    // El build de pruebas sirve su propio version.json (`PIPPOP_BUILD_ID=ui-test`): sin aviso.
    await page.evaluate(() => {
      (window as unknown as { __marker: string }).__marker = "same-page";
    });
    await expect(page.locator('[data-notice="update"]')).toHaveCount(0);
    let served = "ui-test";
    await page.route("**/version.json", (route) =>
      route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          version: "1.0.1",
          build: served,
          commit: "abc1234",
        }),
      }),
    );
    // Misma versión al volver a la pestaña: nada.
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await page.waitForTimeout(300);
    await expect(page.locator('[data-notice="update"]')).toHaveCount(0);
    // El servidor publica otra: el aviso sale y la página no se recarga sola.
    served = "otra-version";
    await page.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    const notice = page.locator('[data-notice="update"]');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText(
      "Hay una versión nueva de Pippop. Recarga la página para usarla.",
    );
    await page.waitForTimeout(500);
    expect(
      await page.evaluate(
        () => (window as unknown as { __marker?: string }).__marker,
      ),
    ).toBe("same-page");
    await still(page);
    await expect(page).toHaveScreenshot("sprint43-update-notice.png", shot);
    // «Recargar» sí recarga: el marcador de la página desaparece.
    await Promise.all([
      page.waitForEvent("load"),
      notice.getByRole("button", { name: "Recargar" }).click(),
    ]);
    expect(
      await page.evaluate(
        () => (window as unknown as { __marker?: string }).__marker,
      ),
    ).toBeUndefined();
  } finally {
    await closeApp(launched);
  }
});

test("sprint43: legal pages are static, linked together and readable on mobile", async () => {
  test.setTimeout(120_000);
  let launched: Launched | undefined;
  try {
    launched = await launchApp();
    const { page } = launched;
    for (const slug of ["privacidad", "donaciones"] as const) {
      // Con barra final (sin ella, Caddy redirige; `vite preview` serviría el index del juego).
      const res = await page.goto(`${WEB_ORIGIN}/${slug}/`);
      expect(res?.status()).toBe(200);
      await expect(page.locator("h1")).toBeVisible();
      // Sin JS: la página no lleva ningún script.
      expect(await page.locator("script").count()).toBe(0);
    }
    await page.goto(`${WEB_ORIGIN}/privacidad/`);
    await expect(page.locator("h1")).toHaveText("Privacidad");
    await expect(
      page.getByText("Última actualización: 5 de noviembre de 2026."),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "https://discord.gg/3XDhuAxR9V" }).first(),
    ).toHaveAttribute("href", "https://discord.gg/3XDhuAxR9V");
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page).toHaveScreenshot("sprint43-privacidad.png", {
      ...shot,
      fullPage: true,
    });
    await page
      .getByRole("navigation")
      .getByRole("link", { name: "Donaciones" })
      .click();
    await expect(page.locator("h1")).toHaveText(
      "Condiciones de las donaciones",
    );
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(page).toHaveScreenshot("sprint43-donaciones-movil.png", {
      ...shot,
      fullPage: true,
    });
  } finally {
    await closeApp(launched);
  }
});
