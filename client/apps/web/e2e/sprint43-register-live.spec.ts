/**
 * Sprint 43, T2: registro de cuentas de punta a punta contra el Docker de `server/`. El formulario
 * del navegador envía `POST /register` (el `vite preview` de las pruebas lo reenvía al login HTTP en
 * `127.0.0.1:9105`), el login crea la cuenta con hash y la misma cuenta entra después por la
 * pasarela hasta la pantalla de servidores. La cuenta de prueba se borra de la base al terminar.
 *
 * El login limita las altas a `register.perIpPerDay` (3) por IP y día: tras unas cuantas pasadas
 * seguidas, `docker compose restart login` pone el contador a cero, o sube el límite en
 * `server/login/config.properties`.
 */

import { execFileSync } from "node:child_process";

import { expect, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "./harness";

const DOCKER = process.env.DOCKER ?? "docker";

function sql(statement: string): string {
  return execFileSync(
    DOCKER,
    [
      "exec",
      "demonis-mariadb",
      "mariadb",
      "-uroot",
      "-pdemonis",
      "-N",
      "-B",
      "demonis_login",
      "-e",
      statement,
    ],
    { encoding: "utf8" },
  ).trim();
}

test("sprint43 register a real account and log in with it", async () => {
  test.setTimeout(120_000);
  const suffix = Date.now().toString(36).slice(-6);
  const account = `s43_${suffix}`;
  const pseudo = `Prueba${suffix.replace(/[^a-z0-9]/gi, "")}`;
  const password = "claveSegura43";
  let launched: Launched | undefined;
  try {
    launched = await launchApp();
    const { page } = launched;
    await page.getByRole("button", { name: "Crear una cuenta" }).click();
    await page.getByRole("textbox", { name: "Cuenta" }).fill(account);
    await page.getByRole("textbox", { name: "Apodo" }).fill(pseudo);
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByLabel("Repite la contraseña").fill(password);
    await page.getByRole("checkbox").click();
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByText("Cuenta creada")).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByRole("textbox", { name: "Cuenta" })).toHaveValue(
      account,
    );
    // La contraseña está guardada con hash (bcrypt), no en claro.
    expect(
      sql(`SELECT LEFT(pass, 4) FROM accounts WHERE account='${account}'`),
    ).toBe("$2a$");

    // Un segundo registro con la misma cuenta lo rechaza el servidor.
    await page.getByRole("button", { name: "Crear una cuenta" }).click();
    await page.getByRole("textbox", { name: "Cuenta" }).fill(account);
    await page.getByRole("textbox", { name: "Apodo" }).fill(`${pseudo}x`);
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByLabel("Repite la contraseña").fill(password);
    await page.getByRole("checkbox").click();
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(
      page.getByText("Esa cuenta ya existe. Prueba con otra."),
    ).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: "Volver" }).click();

    // Entra con la cuenta nueva hasta la pantalla de servidores.
    await page.getByRole("textbox", { name: "Cuenta" }).fill(account);
    await page.getByRole("textbox", { name: "Contraseña" }).fill(password);
    await page.getByRole("button", { name: "Conectar" }).click();
    await expect(page.locator("[data-phase]")).toHaveAttribute(
      "data-phase",
      "serverPick",
      { timeout: 20000 },
    );
  } finally {
    await closeApp(launched);
    sql(`DELETE FROM accounts WHERE account LIKE 's43\\_%'`);
  }
});
