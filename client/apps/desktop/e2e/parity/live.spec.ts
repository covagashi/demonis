/**
 * Sprint 33, T2: capturas en vivo del cliente contra el Docker de `server/` con el mismo estado
 * que las del Flash (`fixtures/visual/flash/panels/`): cuenta `dctest1` (`Dcuno`, Yopuka nivel 200,
 * MJ), el mismo mapa (`TP` por la consola admin) y la misma pantalla abierta. Guarda
 * `fixtures/visual/parity/live/<id>.png` a 1280x800. Es una captura de referencia, sin
 * `toHaveScreenshot`. Proyecto Playwright `parity-live`.
 *
 * Deja el mundo como estaba: `Dcuno` vuelve a su mapa y celda de partida y se comprueba con
 * `worldChanged` (nada de objetos, gremios ni kamas nuevos).
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import {
  changedParts,
  snapshotWorld,
  type WorldSnapshot,
  worldChanged,
} from "../../../../tools/bot/src/flows/worldSnapshot";
import { closeApp, type ElectronLaunched, launchElectron } from "../harness";
import { requireAssets } from "../worldHarness";
import {
  act,
  enterWorld,
  fillLogin,
  info,
  saveShot,
  settle,
  size1280,
  teleport,
  waitPhase,
} from "./liveHarness";

const temps: string[] = [];
test.afterAll(() => {
  for (const dir of temps.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

async function start(): Promise<ElectronLaunched> {
  requireAssets();
  const userData = mkdtempSync(join(tmpdir(), "dc-parity-live-"));
  temps.push(userData);
  const launched = await launchElectron([`--dc-user-data=${userData}`], {
    NODE_ENV: "test",
  });
  await size1280(launched);
  await launched.page.emulateMedia({ reducedMotion: "reduce" });
  await launched.page.evaluate(() => document.fonts.ready);
  return launched;
}

/** Sentencias SQL sobre `demonis_login` por el contenedor de MariaDB del Docker de `server/`. */
function loginSql(statement: string): void {
  execFileSync(
    "docker",
    [
      "exec",
      "demonis-mariadb",
      "mariadb",
      "-uroot",
      "-pdemonis",
      "demonis_login",
      "-e",
      statement,
    ],
    { encoding: "utf8" },
  );
}

let before: WorldSnapshot | undefined;
let socialBefore = "";

/**
 * Estado social sin `lastConnection`: conectar una cuenta actualiza esa columna del miembro del
 * gremio y no se puede evitar, así que `worldChanged` siempre ve `social` distinto tras entrar.
 */
function socialStable(): string {
  return execFileSync(
    "docker",
    [
      "exec",
      "demonis-mariadb",
      "mariadb",
      "-uroot",
      "-pdemonis",
      "-N",
      "-B",
      "-e",
      "SELECT guid,guild,name,level,gfxid,`rank`,xpdone,pxp,rights,align FROM demonis_game.guild_members ORDER BY guid; SELECT * FROM demonis_login.`world.entity.guilds` ORDER BY id; SELECT friends,enemy FROM demonis_login.accounts WHERE guid IN (SELECT account FROM demonis_login.players WHERE name IN ('Dcuno','Dcdos')) ORDER BY guid",
    ],
    { encoding: "utf8" },
  );
}

test("parity-live: pantallas previas al juego", async () => {
  test.setTimeout(180_000);
  before ??= await snapshotWorld(["Dcuno", "Dcdos", "Dctres"]);
  let launched: ElectronLaunched | undefined;
  try {
    launched = await start();
    const { page } = launched;
    await fillLogin(page, "dctest1");
    await settle(page, 800);
    await saveShot(page, "login");
    await page.getByRole("button", { name: "Conectar" }).click();
    await waitPhase(page, "serverPick", 20_000);
    await settle(page, 800);
    await saveShot(page, "servers");
    await page.getByRole("button", { name: "Jugar" }).click();
    await waitPhase(page, "charPick", 20_000);
    await settle(page, 1200);
    await saveShot(page, "characters");
    await page.getByRole("button", { name: "Crear personaje" }).first().click();
    await page.getByRole("heading", { name: "Crea tu personaje" }).waitFor();
    await settle(page, 1200);
    await saveShot(page, "create-character");
  } finally {
    await closeApp(launched);
  }
});

// Estado compartido del mundo: una sola sesión de `dctest1`/`Dcuno` para todas las pantallas del juego.
let world: ElectronLaunched | undefined;
let home: { mapId: number; cell: number } | null = null;

const only = process.env.DC_PARITY_ONLY?.split(",") ?? null;
const wanted = (id: string): boolean => only === null || only.includes(id);

/** Mapa 6, Amakna (4,0): el del HUD, el chat y los paneles de personaje del Flash. */
const AMAKNA_ZAAP = { mapId: 6, cell: 296 } as const;

/** Actor de un PNJ por plantilla en el mapa actual (espera a que el `GM` lo traiga). */
async function npcId(page: Page, templateId: number): Promise<number> {
  let found: number | null = null;
  await expect
    .poll(
      async () => {
        const actors = (await info(page))?.actors ?? [];
        found =
          actors.find((a) => a.kind === "npc" && a.templateId === templateId)
            ?.id ?? null;
        return found;
      },
      { timeout: 20_000 },
    )
    .not.toBeNull();
  return found as unknown as number;
}

/** Clic en el objeto de una celda y entrada del menú contextual (el camino real del jugador). */
async function clickObject(
  page: Page,
  cell: number,
  entry: string | RegExp,
): Promise<void> {
  const at = await page.evaluate(
    (c) => window.__dcTest?.cellToPage(c) ?? null,
    cell,
  );
  expect(at, `celda ${cell} sin posición en pantalla`).not.toBeNull();
  if (at === null) return;
  await page.mouse.click(at.x, at.y);
  await page
    .getByText(entry, { exact: typeof entry === "string" })
    .first()
    .click({ timeout: 10_000 });
}

async function closeAll(page: Page): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
  }
  await page.mouse.move(0, 0);
}

async function openPanel(page: Page, id: string): Promise<void> {
  await page.locator(`[data-panel="${id}"]`).click();
  await expect(page.getByRole("dialog").first()).toBeVisible({
    timeout: 15_000,
  });
}

test("parity-live: apodo (cuenta temporal sin apodo)", async () => {
  test.setTimeout(180_000);
  if (!wanted("nickname")) return;
  // El Flash usó una cuenta sin apodo; las dctest tienen todas. Se crea una cuenta temporal y se
  // borra al terminar (también el contador de ids, para que el mundo quede igual).
  const NEXT = Number(
    execFileSync(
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
        "SELECT AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA='demonis_login' AND TABLE_NAME='accounts'",
      ],
      { encoding: "utf8" },
    ).trim(),
  );
  loginSql(
    "INSERT INTO accounts (account,pass,pseudo) VALUES ('dctestnick','dctest','')",
  );
  let launched: ElectronLaunched | undefined;
  try {
    launched = await start();
    const { page } = launched;
    await fillLogin(page, "dctestnick");
    await page.getByRole("button", { name: "Conectar" }).click();
    await expect(page.getByText("Elige tu apodo").first()).toBeVisible({
      timeout: 20_000,
    });
    await settle(page, 1200);
    await saveShot(page, "nickname");
  } finally {
    await closeApp(launched);
    loginSql("DELETE FROM accounts WHERE account='dctestnick'");
    loginSql(`ALTER TABLE accounts AUTO_INCREMENT=${NEXT}`);
  }
});

test.describe("parity-live: mundo", () => {
  test.beforeAll(async () => {
    test.setTimeout(240_000);
    before ??= await snapshotWorld(["Dcuno", "Dcdos", "Dctres"]);
    socialBefore = socialStable();
    world = await start();
    await enterWorld(world.page, "dctest1", "Dcuno");
    const i = await info(world.page);
    home =
      i?.mapId != null && i.cell != null
        ? { mapId: i.mapId, cell: i.cell }
        : null;
    await world.page.waitForTimeout(2000);
  });

  test.afterAll(async () => {
    test.setTimeout(240_000);
    try {
      if (world !== undefined && home !== null) {
        await closeAll(world.page);
        await teleport(world.page, home.mapId, home.cell);
        await world.page.waitForTimeout(1000);
      }
    } finally {
      await closeApp(world);
      world = undefined;
    }
    // El game guarda al personaje al cerrar la sesión: se espera un poco y se compara la foto.
    await new Promise((r) => setTimeout(r, 3000));
    if (before !== undefined) {
      const parts = (await worldChanged(before))
        ? (await changedParts(before)).filter((p) => p !== "social")
        : [];
      expect(parts, "partes del mundo que cambiaron").toEqual([]);
      expect(socialStable(), "gremios y amigos").toBe(socialBefore);
    }
  });

  const page = (): Page => {
    if (world === undefined) throw new Error("sin app");
    return world.page;
  };

  test("amakna: hud, chat y paneles del personaje", async () => {
    test.setTimeout(240_000);
    const p = page();
    await teleport(p, AMAKNA_ZAAP.mapId, AMAKNA_ZAAP.cell);
    if (wanted("hud")) await saveShot(p, "hud");
    if (wanted("chat")) {
      await act(p, { type: "say", channel: "*", text: "hola" });
      await act(p, { type: "say", channel: "*", text: "holaaa" });
      await p.waitForTimeout(1500);
      await saveShot(p, "chat");
    }
    for (const [id, panel] of [
      ["characteristics", "character"],
      ["spells", "spells"],
      ["jobs", "jobs"],
      ["inventory", "inventory"],
      ["friends", "friends"],
      ["guild", "guild"],
      ["quests", "quests"],
      ["options", "options"],
      ["world-map", "worldMap"],
    ] as const) {
      if (!wanted(id)) continue;
      await openPanel(p, panel);
      await settle(p);
      await saveShot(p, id);
      await closeAll(p);
    }
    if (wanted("quick-sets")) {
      // Inventario con la tira de equipamientos rápidos y el ratón sobre el primero (sin crear uno).
      await openPanel(p, "inventory");
      const strip = p.getByTestId("quickset-strip");
      await strip.getByRole("button").first().hover();
      await settle(p);
      await saveShot(p, "quick-sets");
      await closeAll(p);
    }
  });

  test("PNJ: diálogo, tienda y banco", async () => {
    test.setTimeout(240_000);
    const p = page();
    if (wanted("dialog")) {
      // Gardien du Kanojedo (plantilla 78), mapa 32 (Amakna, 0,0).
      await teleport(p, 32, 313);
      const id = await npcId(p, 78);
      expect(await act(p, { type: "talkTo", actorId: id })).toBe("ok");
      await expect(p.getByRole("dialog").first()).toBeVisible({
        timeout: 15_000,
      });
      await settle(p, 2500);
      await saveShot(p, "dialog");
      await act(p, { type: "leaveDialog" });
      await closeAll(p);
    }
    if (wanted("shop")) {
      // Tek Abir (plantilla 464), taberna de Astrub (5,-17), mapa 7573.
      await teleport(p, 7573, 176);
      const id = await npcId(p, 464);
      expect(await act(p, { type: "openNpcShop", actorId: id })).toBe("ok");
      await expect(p.getByRole("dialog").first()).toBeVisible({
        timeout: 15_000,
      });
      await settle(p, 2500);
      await saveShot(p, "shop");
      await act(p, { type: "leaveExchange" });
      await closeAll(p);
    }
    if (wanted("storage")) {
      // Banquero (plantilla 100), banco de Amakna (2,-2), mapa 1674.
      await teleport(p, 1674, 166);
      const id = await npcId(p, 100);
      expect(await act(p, { type: "talkTo", actorId: id })).toBe("ok");
      await expect(p.getByRole("dialog").first()).toBeVisible({
        timeout: 15_000,
      });
      await settle(p, 1500);
      await p.getByRole("button", { name: /caja fuerte personal/u }).click();
      await expect(p.getByRole("dialog", { name: "Banco" })).toBeVisible({
        timeout: 15_000,
      });
      await settle(p, 2500);
      await saveShot(p, "storage");
      await act(p, { type: "leaveExchange" });
      await closeAll(p);
    }
  });

  test("dos cuentas: grupo, intercambio y derechos del gremio", async () => {
    test.setTimeout(300_000);
    const p = page();
    // Incarnam (0,3), mapa 10295: el de los capturas de grupo y gremio del Flash.
    const MAP = 10295;
    const CELL = 300;
    await teleport(p, MAP, CELL);
    if (wanted("guild-rights")) {
      await openPanel(p, "guild");
      const dialog = p.getByRole("dialog", { name: "Gremio" });
      await dialog
        .getByRole("button", { name: "Acciones sobre Dcdos" })
        .click();
      await p.getByRole("menuitem", { name: "Ver rango y derechos" }).click();
      await settle(p, 1500);
      await saveShot(p, "guild-rights");
      await closeAll(p);
      await closeAll(p);
    }
    if (!wanted("party") && !wanted("trade")) return;
    let second: ElectronLaunched | undefined;
    try {
      second = await start();
      const q = second.page;
      await enterWorld(q, "dctest2", "Dcdos");
      const dcdos = (await info(q))?.characterId ?? null;
      expect(dcdos).not.toBeNull();
      expect(
        await act(p, { type: "adminCommand", command: `TP ${MAP} 330 Dcdos` }),
      ).toBe("ok");
      await expect
        .poll(async () => (await info(q))?.mapId, { timeout: 30_000 })
        .toBe(MAP);
      await settle(q, 1500);
      const until = async (
        page: Page,
        intent: Record<string, unknown>,
      ): Promise<void> => {
        await expect
          .poll(() => act(page, intent), { timeout: 20_000, intervals: [500] })
          .toBe("ok");
      };
      if (wanted("party")) {
        expect(await act(p, { type: "partyInvite", name: "Dcdos" })).toBe("ok");
        await until(q, { type: "acceptParty" });
        await expect(
          p.getByTestId("party-strip").or(p.locator("[data-party]")).first(),
        )
          .toBeVisible({ timeout: 15_000 })
          .catch(() => {});
        await settle(p, 2500);
        await saveShot(p, "party");
        await act(q, { type: "leaveParty" });
        await settle(p, 1000);
      }
      if (wanted("trade")) {
        expect(await act(p, { type: "requestTrade", playerId: dcdos })).toBe(
          "ok",
        );
        await until(q, { type: "acceptTrade" });
        await expect(p.getByRole("dialog").first()).toBeVisible({
          timeout: 15_000,
        });
        await settle(p, 2500);
        await saveShot(p, "trade");
        await act(p, { type: "leaveExchange" });
        await act(q, { type: "leaveExchange" });
        await closeAll(p);
      }
      // Dcdos vuelve a su sitio antes de cerrar su sesión (el game guarda la posición al salir).
      expect(
        await act(p, { type: "adminCommand", command: "TP 10302 32 Dcdos" }),
      ).toBe("ok");
      await expect
        .poll(async () => (await info(q))?.mapId, { timeout: 30_000 })
        .toBe(10302);
      await q.waitForTimeout(1000);
    } finally {
      await closeApp(second);
    }
  });

  test("objetos del mapa: zaap", async () => {
    test.setTimeout(240_000);
    const p = page();
    if (wanted("zaap")) {
      // Zaap de Amakna (-2,0): mapa 951, celda 126, habilidad 114 (`Zaap.java`, `UseZaap`).
      await teleport(p, 951, 140);
      await clickObject(p, 126, "Utilizar");
      await expect(p.getByRole("dialog").first()).toBeVisible({
        timeout: 25_000,
      });
      await settle(p, 2500);
      await saveShot(p, "zaap");
      await act(p, { type: "closeZaap" });
      await closeAll(p);
    }
  });

  test("objetos del mapa: cercado y casa", async () => {
    test.setTimeout(240_000);
    const p = page();
    if (wanted("park")) {
      // Cercado público 8750 (-31,36), el de las capturas `park` y `mount` del Flash.
      await teleport(p, 8750, 506);
      await clickObject(p, 450, "Acceder");
      await expect(p.getByRole("dialog").first()).toBeVisible({
        timeout: 25_000,
      });
      await settle(p, 2500);
      await saveShot(p, "park");
      if (wanted("mount") || wanted("park-mount")) {
        // La montura del Establo, elegida (solo lectura): el detalle que enseña el Flash en «Ta monture».
        await p
          .getByRole("dialog")
          .first()
          .getByRole("button", { name: /Montura|montura|nivel/u })
          .first()
          .click();
        await settle(p, 1500);
        await saveShot(p, "mount");
        // `park-mount` del Flash es esta misma pantalla con la montura elegida.
        if (wanted("park-mount")) await saveShot(p, "park-mount");
      }
      await closeAll(p);
    }
    if (wanted("house")) {
      // Casa pequeña de Astrub en venta por 4 000 000 (casa 662, mapa 7289 (3,-21), puerta en la
      // celda 246): la del Flash está en (6,-18) y ya tiene dueño. Skill 97 «Comprar».
      await teleport(p, 7289, -1);
      expect(await act(p, { type: "useObject", cell: 246, skillId: 97 })).toBe(
        "ok",
      );
      await expect(p.getByTestId("house-dialog")).toBeVisible({
        timeout: 25_000,
      });
      await settle(p, 2500);
      await saveShot(p, "house");
      await act(p, { type: "closeHouseDialog" });
      await closeAll(p);
    }
  });

  test("taller: fabricación", async () => {
    test.setTimeout(300_000);
    const p = page();
    // Mapa 2051: un taller de cada oficio (horno, yunque mágico, banco, ...).
    if (wanted("craft")) {
      await teleport(p, 2051, -1);
      await clickObject(p, 167, "Cocer pan");
      await expect(p.getByRole("dialog").first()).toBeVisible({
        timeout: 25_000,
      });
      await settle(p, 3000);
      await saveShot(p, "craft");
      await act(p, { type: "leaveExchange" });
      await closeAll(p);
    }
  });

  test("otros: gladiatrool, mercadillo, heroes y frigost", async () => {
    test.setTimeout(300_000);
    const p = page();
    if (wanted("gladiatrool")) {
      // Foire du Trool (-9,-41), mapa 6875, junto a Notend Less.
      await teleport(p, 6875, 300);
      expect(await act(p, { type: "gladiaView" })).toBe("ok");
      await expect(p.getByRole("dialog").first()).toBeVisible({
        timeout: 20_000,
      });
      await settle(p, 2500);
      await saveShot(p, "gladiatrool");
      await saveShot(p, "gladiatrool-partie");
      await closeAll(p);
    }
    if (wanted("hdv")) {
      // Mercadillo de alquimistas de Bonta (-33,-55), mapa 4271. El cliente no abre el mercadillo
      // desde el PNJ (acciones 5 y 6 sin intención): se manda `ER11` por el puente, como el Flash.
      await teleport(p, 4271, -1);
      await p.evaluate(() => window.dc.net.send("h1", "ER11"));
      await expect(p.getByRole("dialog").first()).toBeVisible({
        timeout: 20_000,
      });
      await settle(p, 2500);
      await saveShot(p, "hdv");
      await act(p, { type: "leaveExchange" });
      await closeAll(p);
    }
    if (wanted("frigost")) {
      await teleport(p, 20605, -1);
      await settle(p, 2500);
      await saveShot(p, "frigost");
    }
    if (wanted("heroes")) {
      await teleport(p, AMAKNA_ZAAP.mapId, AMAKNA_ZAAP.cell);
      await p.locator('[data-panel="heroes"]').click();
      await settle(p, 2000);
      await saveShot(p, "heroes");
      await closeAll(p);
    }
  });

  test("combate: colocación y turno", async () => {
    test.setTimeout(300_000);
    const p = page();
    if (
      !wanted("fight-placement") &&
      !wanted("fight-turn") &&
      !wanted("fight-result")
    )
      return;
    // Astrub (5,-17), mapa 7429: dos Piou (Bleu 491 y Rose 492) como en el Flash.
    await teleport(p, 7429, -1);
    const before = new Set((await info(p))?.monsterGroups ?? []);
    expect(
      await act(p, { type: "adminCommand", command: "SPAWN 491,1,1;492,1,1" }),
    ).toBe("ok");
    let group: number | undefined;
    await expect
      .poll(
        async () => {
          group = ((await info(p))?.monsterGroups ?? []).find(
            (g) => !before.has(g),
          );
          return group;
        },
        { timeout: 15_000 },
      )
      .toBeDefined();
    expect(
      await act(p, { type: "attackGroup", groupId: group as number }),
    ).toBe("ok");
    await expect
      .poll(async () => (await info(p))?.fight?.phase, { timeout: 20_000 })
      .toBe("placement");
    await settle(p, 2500);
    if (wanted("fight-placement")) await saveShot(p, "fight-placement");
    if (wanted("fight-turn") || wanted("fight-result")) {
      expect(await act(p, { type: "fightReady", ready: true })).toBe("ok");
      await expect
        .poll(async () => (await info(p))?.fight?.myTurn, { timeout: 40_000 })
        .toBe(true);
      await settle(p, 2500);
      if (wanted("fight-turn")) await saveShot(p, "fight-turn");
    }
    // Se sale sin terminar la pelea: ni XP, ni kamas, ni botín. El game cuenta la salida como una
    // derrota (energía y vida bajan): se devuelven con los comandos de `resetCharacter`.
    await act(p, { type: "leaveFight" });
    await expect
      .poll(async () => (await info(p))?.fight ?? null, { timeout: 30_000 })
      .toBeNull();
    await settle(p, 2500);
    // Ventana de resultado (derrota): el Flash enseña la de una victoria, que daría XP y botín.
    if (wanted("fight-result")) await saveShot(p, "fight-result");
    await closeAll(p);
    for (const command of [
      "RES Dcuno",
      "ENERGIE 10000 Dcuno",
      "LIFE 100 Dcuno",
    ]) {
      expect(await act(p, { type: "adminCommand", command })).toBe("ok");
      await p.waitForTimeout(1200);
    }
  });

  test("diálogos: destruir un objeto y cancelar", async () => {
    test.setTimeout(240_000);
    const p = page();
    if (!wanted("dialogs")) return;
    await teleport(p, AMAKNA_ZAAP.mapId, AMAKNA_ZAAP.cell);
    await openPanel(p, "inventory");
    const win = p.getByRole("dialog", { name: "Inventario" });
    await win.getByRole("tab", { name: "Recursos" }).click();
    await win
      .getByRole("button")
      .filter({ has: p.locator("img") })
      .first()
      .click({ button: "right" });
    await p
      .getByText("Destruir", { exact: true })
      .first()
      .click({ timeout: 10_000 });
    await settle(p, 1500);
    await saveShot(p, "dialogs");
    await closeAll(p);
    await closeAll(p);
  });

  test("invitación de gremio (Dctres)", async () => {
    test.setTimeout(300_000);
    const p = page();
    if (!wanted("guild-invite")) return;
    const MAP = 10295;
    await teleport(p, MAP, 300);
    let third: ElectronLaunched | undefined;
    try {
      third = await start();
      const q = third.page;
      await enterWorld(q, "dctest3", "Dctres");
      expect(
        await act(p, { type: "adminCommand", command: `TP ${MAP} 330 Dctres` }),
      ).toBe("ok");
      await expect
        .poll(async () => (await info(q))?.mapId, { timeout: 30_000 })
        .toBe(MAP);
      expect(await act(p, { type: "inviteToGuild", name: "Dctres" })).toBe(
        "ok",
      );
      await expect(q.getByRole("dialog").first()).toBeVisible({
        timeout: 20_000,
      });
      await settle(q, 2000);
      await saveShot(q, "guild-invite");
      await act(q, { type: "refuseGuildInvite" });
      await q.waitForTimeout(1000);
      expect(
        await act(p, { type: "adminCommand", command: "TP 10298 314 Dctres" }),
      ).toBe("ok");
      await expect
        .poll(async () => (await info(q))?.mapId, { timeout: 30_000 })
        .toBe(10298);
      await q.waitForTimeout(1000);
    } finally {
      await closeApp(third);
    }
  });

  test("amakna: menú más, prestigio y héroes", async () => {
    test.setTimeout(240_000);
    const p = page();
    await teleport(p, AMAKNA_ZAAP.mapId, AMAKNA_ZAAP.cell);
    for (const [id, item, dialog] of [
      ["achievements", /Logros/u, /^Logros/u],
      ["encyclopedia", "Enciclopedia", "Enciclopedia"],
      ["dual-class", /clase/iu, /clase/iu],
    ] as const) {
      if (!wanted(id)) continue;
      await p.getByRole("button", { name: "Más funciones" }).click();
      await p.getByRole("menuitem", { name: item }).click();
      await expect(p.getByRole("dialog", { name: dialog })).toBeVisible({
        timeout: 15_000,
      });
      await settle(p, 2500);
      await saveShot(p, id);
      await closeAll(p);
    }
    if (wanted("prestige")) {
      await openPanel(p, "character");
      await p
        .getByRole("button", { name: "Prestigio" })
        .click({ timeout: 20_000 });
      await expect(
        p.getByRole("dialog", { name: /^Prestigio/u }),
      ).toBeVisible();
      await settle(p, 2000);
      await saveShot(p, "prestige");
      await closeAll(p);
      await closeAll(p);
    }
  });
});
