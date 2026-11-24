/**
 * Sprint 63 (T9): «Recuperar todo» del cofre de logros en el navegador contra el Docker de `server/`
 * (`dctest1`, `Dcuno`). El e2e del bot (`tools/bot/e2e/sprint63-claim-all.e2e.ts`) prueba el
 * protocolo; este prueba el camino de la interfaz: con la lista filtrada en «Terminados sin reclamar»
 * se abre el cofre, se recupera uno desde su fila (el cofre tiene que quitarlo), luego «Recuperar
 * todo», y al cerrar el cofre la lista de la ventana tiene que haberse vaciado. Antes del arreglo el
 * cofre conservaba la fila recuperada (`.succes recuperer` contesta con `ZHA|L2`, no con `ZHA|R`) y
 * la lista seguía ofreciendo «Reclamar» tras el lote (`.succes lot` contesta solo con `ZHA|R`).
 *
 * Como el e2e del bot, marca como terminados y sin reclamar los logros de prestigio de recompensa
 * nula (300101, 300102, 300103: 0 XP y 0 kamas) y al acabar borra sus filas, así que ni la
 * experiencia ni las kamas de Dcuno cambian.
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { closeApp, type Launched, launchApp } from "./harness";
import { expectMapDrawn, requireAssets } from "./worldHarness";

const PASSWORD = process.env.DC_TEST_PASSWORD ?? "dctest";
const ZERO_REWARD_IDS = [300101, 300102, 300103] as const;
const temps: string[] = [];

test.afterEach(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function sql(statement: string): string {
  const r = spawnSync(
    "docker",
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
  );
  if (r.status !== 0) throw new Error(`SQL falló: ${r.stderr}`);
  return r.stdout.trim();
}

function cleanup(owner: string): void {
  const ids = ZERO_REWARD_IDS.join(",");
  sql(
    `DELETE FROM demonis_achievement_reward WHERE owner_key='${owner}' AND achievement_id IN (${ids}); DELETE FROM demonis_achievement_completion WHERE owner_key='${owner}' AND achievement_id IN (${ids});`,
  );
}

test("sprint63: recover all empties the rewards chest", async () => {
  test.setTimeout(180_000);
  requireAssets();
  const charId = sql("SELECT id FROM players WHERE name='Dcuno'");
  const owner = `C:${charId}`;
  cleanup(owner);
  sql(
    `INSERT INTO demonis_achievement_completion(owner_key,achievement_id,completed_at) VALUES ${ZERO_REWARD_IDS.map((id) => `('${owner}',${id},CURRENT_TIMESTAMP(3))`).join(",")};`,
  );
  const userData = mkdtempSync(join(tmpdir(), "dc-s63-claim-"));
  temps.push(userData);
  let launched: Launched | undefined;
  try {
    launched = await launchApp([`--dc-user-data=${userData}`], {
      NODE_ENV: "test",
    });
    const { page } = launched;
    const shell = page.locator("[data-active-session]");
    await expect(shell).toHaveAttribute("data-phase", "idle");
    await page.getByRole("textbox", { name: "Cuenta" }).fill("dctest1");
    await page.getByRole("textbox", { name: "Contraseña" }).fill(PASSWORD);
    await page.getByRole("button", { name: "Conectar" }).click();
    await expect(shell).toHaveAttribute("data-phase", "serverPick", {
      timeout: 20000,
    });
    await page.getByRole("button", { name: "Jugar" }).click();
    await expect(shell).toHaveAttribute("data-phase", "charPick", {
      timeout: 20000,
    });
    await page.getByRole("radio", { name: /Dcuno/ }).dblclick();
    await expect(shell).toHaveAttribute("data-phase", "world", {
      timeout: 30000,
    });
    await expectMapDrawn(page);

    await page.getByRole("button", { name: "Más funciones" }).click({
      timeout: 20000,
    });
    await page.getByRole("menuitem", { name: /Logros/u }).click();
    const win = page.getByRole("dialog", { name: "Logros · Dcuno" });
    await expect(win).toBeVisible();
    // La lista de la ventana con el filtro «Terminados sin reclamar»: los tres preparados.
    await win.getByRole("button", { name: "Estado" }).click();
    await win
      .getByRole("menuitemradio", { name: "Terminados sin reclamar" })
      .click();
    await expect(win.getByTestId("ach-row")).toHaveCount(3, { timeout: 15000 });
    await win
      .getByRole("button", { name: "Recompensas por recuperar" })
      .click();
    const rewards = page.getByTestId("ach-rewards");
    await expect(rewards.getByTestId("ach-reward-row")).toHaveCount(3, {
      timeout: 15000,
    });
    // Un logro suelto desde su fila: el cofre tiene que quitarlo de la lista.
    await rewards
      .getByRole("button", { name: /^Recuperar .+/u })
      .first()
      .click();
    await expect(rewards.getByTestId("ach-reward-row")).toHaveCount(2, {
      timeout: 15000,
    });
    await rewards.getByRole("button", { name: "Recuperar todo" }).click();
    await expect(rewards.getByTestId("ach-reward-row")).toHaveCount(0, {
      timeout: 15000,
    });
    await expect(rewards.getByRole("status")).toContainText("2 reclamada", {
      timeout: 15000,
    });
    // Al cerrar el cofre la lista de la ventana ya no ofrece «Reclamar» en ninguno.
    await rewards.getByRole("button", { name: "Cerrar" }).click();
    await expect(win.getByTestId("ach-row")).toHaveCount(0, { timeout: 15000 });
    await expect(win.getByText("Ningún logro coincide")).toBeVisible();
    expect(
      sql(
        `SELECT COUNT(*) FROM demonis_achievement_completion WHERE owner_key='${owner}' AND achievement_id IN (${ZERO_REWARD_IDS.join(",")}) AND claimed_at IS NOT NULL`,
      ),
    ).toBe("3");
  } finally {
    await closeApp(launched);
    cleanup(owner);
  }
});
