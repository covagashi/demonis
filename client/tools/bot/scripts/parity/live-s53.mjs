/**
 * live-s53 (sprint 53, T1b): capturas en vivo del cliente web contra el Docker de `server/` para las pantallas
 * nuevas desde el sprint 33, con el mismo estado que las del Flash (`fixtures/visual/flash/panels/<id>.png`).
 * Guarda `fixtures/visual/parity/live/<id>.png` (1280x800). Como el servidor de pruebas no produce algunos estados
 * (documentos `dCK`, bienvenida `TB`, objetos de bonificación...), la página se conecta a la pasarela por un
 * `routeWebSocket` de Playwright que reenvía todo y deja INYECTAR líneas del servidor, igual que el Flash con
 * `flash-mitm.mjs`. No es una prueba de regresión.
 *
 *   node tools/bot/scripts/parity/live-s53.mjs [id,id,...]        (desde `client/`)
 *
 * Requiere el Docker de `server/` y el build web servido en `PIPPOP_LIVE_ORIGIN` (por defecto `http://127.0.0.1:5190`,
 * `vite preview` de un `vite build --outDir` con `PIPPOP_SW=0`).
 */
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const CLIENT = resolve(here, "../../../..");
const require = createRequire(join(CLIENT, "apps/web/package.json"));
const { chromium } = require("@playwright/test");

export const ORIGIN = process.env.PIPPOP_LIVE_ORIGIN ?? "http://127.0.0.1:5190";
export const LIVE_DIR = join(CLIENT, "fixtures/visual/parity/live");
mkdirSync(LIVE_DIR, { recursive: true });

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Abre Chromium a 1280x800 con la pasarela interceptada. Devuelve `{ browser, page, inject, lines }`. */
export async function openApp() {
  const browser = await chromium.launch({
    args: [
      "--use-angle=vulkan",
      "--enable-features=Vulkan",
      "--ignore-gpu-blocklist",
    ],
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  /** Conexión de la página al game (la última abierta). */
  const state = { sockets: [], log: [] };
  await page.routeWebSocket(/:8090/u, (ws) => {
    const server = ws.connectToServer();
    state.sockets.push(ws);
    ws.onMessage((m) => {
      state.log.push(`> ${String(m).slice(0, 200)}`);
      server.send(m);
    });
    server.onMessage((m) => {
      state.log.push(`< ${String(m).slice(0, 200)}`);
      ws.send(m);
    });
    ws.onClose(() => server.close());
    server.onClose(() => ws.close());
  });
  await page.goto(`${ORIGIN}/?test=1`, { waitUntil: "domcontentloaded" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  return {
    browser,
    page,
    log: state.log,
    /** Inyecta líneas del servidor en el último socket (el del game). */
    inject: async (...lines) => {
      const ws = state.sockets[state.sockets.length - 1];
      for (const l of lines) ws.send(l);
      await sleep(250);
    },
  };
}

export async function waitPhase(page, phase, timeout = 40_000) {
  await page
    .locator("[data-active-session]")
    .and(page.locator(`[data-phase="${phase}"]`))
    .waitFor({ timeout });
}

export async function enterWorld(page, account, character) {
  await waitPhase(page, "idle", 30_000);
  await page.getByRole("textbox", { name: "Cuenta" }).fill(account);
  await page.getByRole("textbox", { name: "Contraseña" }).fill("dctest");
  await page.getByRole("button", { name: "Conectar" }).click();
  await waitPhase(page, "serverPick", 30_000);
  await page.getByRole("button", { name: "Jugar" }).click();
  await waitPhase(page, "charPick", 30_000);
  await page.getByRole("radio", { name: new RegExp(character) }).dblclick();
  await waitPhase(page, "world", 60_000);
  await page.waitForFunction(() => window.__dcTest !== undefined, undefined, {
    timeout: 60_000,
  });
}

export const act = (page, intent, id = "h1") =>
  page.evaluate(
    ({ id, intent }) => window.__dcHeroes?.act(id, intent) ?? "sin ganchos",
    { id, intent },
  );
export const info = (page, id = "h1") =>
  page.evaluate((i) => window.__dcHeroes?.sessionInfo(i) ?? null, id);

export async function settle(page, ms = 1500) {
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle").catch(() => {});
  await sleep(ms);
}

export async function teleport(page, mapId, cell) {
  const r = await act(page, {
    type: "adminCommand",
    command: `TP ${mapId} ${cell}`,
  });
  if (r !== "ok") throw new Error(`TP: ${r}`);
  for (let i = 0; i < 60; i++) {
    if ((await info(page))?.mapId === mapId) break;
    await sleep(500);
  }
  await settle(page, 2000);
}

export async function shot(page, id) {
  await page.screenshot({ path: join(LIVE_DIR, `${id}.png`) });
  console.log(`captura ${id}`);
}

export async function closeAll(page) {
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Escape");
    await sleep(200);
  }
  await page.mouse.move(0, 0);
}

// ------------------------------------------------------------------ pantallas

/** Línea `OAKO` de un objeto: guid, plantilla, cantidad y posición en hexadecimal. */
const oako = (guid, tpl, qty, pos, fx = "") =>
  `OAKO${guid.toString(16)}~${tpl.toString(16)}~${qty.toString(16)}~${pos < 0 ? "" : pos.toString(16)}~${fx}~0;`;

const ASTRUB = { map: 7411, cell: 295 };
const ECK14 =
  "ECK14|2;11;13;14;15;16;17;18;19;20;24;25;26;27;28;31;33;36;41;43;44;45;46;47;48;49;50;56;58;62;63;64;65";
const dialogs = (page) => page.getByRole("dialog");

async function panel(page, id) {
  await page.locator(`[data-panel="${id}"]`).click();
  await dialogs(page).first().waitFor({ timeout: 15_000 });
  await settle(page, 1200);
}

/** @type {Record<string, (c: any) => Promise<void>>} */
export const STEPS = {
  async "document-parchment"({ page, inject }) {
    await inject("dCK61_0802081743");
    await sleep(2500);
    await shot(page, "document-parchment");
    await closeAll(page);
  },
  async "document-sign"({ page, inject }) {
    await inject("dCK139_0612131303");
    await sleep(2500);
    await shot(page, "document-sign");
    await closeAll(page);
  },
  async "document-book"({ page, inject }) {
    await inject("dCK102_0604261732");
    await sleep(2500);
    await shot(page, "document-book");
    await closeAll(page);
  },
  async "buff-bar"({ page, inject }) {
    await inject(oako(0xfff001, 0x91d, 1, 25), oako(0xfff002, 0x1e7a, 1, 23));
    await sleep(1500);
    await shot(page, "buff-bar");
  },
  async "buff-infos"({ page }) {
    await page.locator('[data-hud="buff-bar"] button').first().click();
    await sleep(1500);
    await shot(page, "buff-infos");
    await closeAll(page);
  },
  async "level-up"({ page, inject }) {
    await inject("AN201");
    await sleep(2500);
    await shot(page, "level-up");
    await closeAll(page);
  },
  async "spell-forget"({ page, inject }) {
    await inject("SUK141~2", "SF+");
    await sleep(2500);
    await shot(page, "spell-forget");
    await closeAll(page);
    await inject("SUK141~1");
  },
  async "collector-loot"({ page, inject }) {
    await inject("ECK8|-10000", "ELOb58a6~137~7~~~0;;Ob58a5~121~c~~~0;;G7500");
    await sleep(2500);
    await shot(page, "collector-loot");
    await inject("EV");
    await closeAll(page);
  },
  async "secure-craft"({ page, inject }) {
    await inject("ECK13|2;27");
    await sleep(2500);
    await shot(page, "secure-craft");
    await inject("EV");
    await closeAll(page);
  },
  async "crafter-book"({ page, inject }) {
    await inject(ECK14);
    await sleep(1500);
    for (const j of [
      2, 11, 13, 14, 15, 16, 17, 18, 19, 20, 24, 25, 26, 27, 28, 31, 33, 36, 41,
      43, 44, 45, 46, 47, 48, 49, 50, 56, 58, 62, 63, 64, 65,
    ]) {
      await inject(
        `EJ+${j};38;Dcuno;3;7411;0;8;0;-1,-1,-1;,9aa,9a9,,;0,0`,
        `EJ+${j};39;Dcdos;1;10298;1;8;1;-1,-1,-1;,,,,;0,0`,
      );
    }
    await sleep(1500);
    await shot(page, "crafter-book");
  },
  async "crafter-card"({ page }) {
    await dialogs(page).first().getByText("Dcuno").first().click();
    await sleep(1500);
    await shot(page, "crafter-card");
    await closeAll(page);
  },
  async decraft({ page, inject }) {
    await inject("ECK3|8;181");
    await sleep(2500);
    await shot(page, "decraft");
    await inject("EV");
    await closeAll(page);
  },
  async "bank-craft"({ page, inject }) {
    await inject("ECK3|2;27");
    await sleep(1500);
    await inject(
      (await import("node:fs"))
        .readFileSync(join(process.env.HOME, ".cache/s53tmp/ycf.txt"), "utf8")
        .trim(),
    );
    await sleep(2500);
    await shot(page, "bank-craft");
    await inject("EV");
    await closeAll(page);
  },
  async "merchant-buy"({ page, inject }) {
    await inject("ECK4|38", "EL525196;1;6544;;7;100|525197;3;311;;250;100");
    await sleep(2500);
    await shot(page, "merchant-buy");
    await inject("EV");
    await closeAll(page);
  },

  async "game-begin"({ page, inject }) {
    await inject("TB");
    await sleep(5000);
    await shot(page, "game-begin-cinematic");
    await page.getByRole("button", { name: "Pasar la animación" }).click();
    await sleep(600);
    await dialogs(page)
      .getByRole("button", { name: "Pasar la animación" })
      .click();
    await page
      .getByRole("dialog")
      .filter({ hasText: /ienvenid/u })
      .waitFor({ timeout: 30_000 });
    await sleep(1500);
    await shot(page, "game-begin");
    await closeAll(page);
  },
  async "chat-bubbles"({ page }) {
    await act(page, { type: "say", channel: "*", text: "Hola a todos" });
    await sleep(600);
    await act(page, { type: "say", channel: "*", text: "Hola a todos :)" });
    await sleep(900);
    await shot(page, "chat-bubbles");
  },
  async "movable-bar"({ page }) {
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press("Shift+Digit4");
    await sleep(1500);
    await shot(page, "movable-bar");
    await page.keyboard.press("Shift+Digit4");
  },
  async "main-menu"({ page }) {
    await panel(page, "options");
    await shot(page, "main-menu");
    await closeAll(page);
  },
  async "gm-tools"({ page }) {
    await page.keyboard.press("Control+Backquote");
    await sleep(1200);
    await act(page, { type: "adminCommand", command: "INFOS" });
    await sleep(1800);
    await shot(page, "gm-tools");
    await page.keyboard.press("Control+Backquote");
    await closeAll(page);
  },
  async direction({ page }) {
    const at = await page.evaluate(() => window.__dcTest.actorToPage(38));
    await page.mouse.click(at.x, at.y - 20, { button: "right" });
    await sleep(800);
    await shot(page, "actor-menu-own");
    await page.getByText("Cambiar su orientación").click();
    await sleep(1200);
    await shot(page, "direction");
    await closeAll(page);
  },
  async "merchant-own"({ page }) {
    const at = await page.evaluate(() => window.__dcTest.actorToPage(38));
    await page.mouse.click(at.x, at.y - 20, { button: "right" });
    await sleep(800);
    await page.getByText("Mi tienda").click();
    await dialogs(page).first().waitFor({ timeout: 10000 });
    await sleep(1500);
    await shot(page, "merchant-own");
    await act(page, { type: "leaveExchange" });
    await closeAll(page);
  },
  async "item-sheet"({ page }) {
    await panel(page, "inventory");
    await page
      .getByRole("button", { name: "Sandalias del pío rosa" })
      .first()
      .click({ button: "right" });
    await sleep(800);
    await shot(page, "_item-menu");
    const names = await page.evaluate(() =>
      [...document.querySelectorAll("[role=menuitem]")].map(
        (e) => e.textContent,
      ),
    );
    console.log("menú objeto", JSON.stringify(names));
    await page
      .getByRole("menuitem", { name: /Ver la ficha/u })
      .first()
      .click();
    await sleep(1800);
    await shot(page, "item-sheet");
    await closeAll(page);
  },
  async "living-feed"({ page, inject }) {
    await inject(
      "OAKOb58a7~27~1~~64#1#7#0#1d7+0,3ca#0#0#2427,3cb#0#0#1,3cc#0#0#1,3cd#0#0#1,3ce#0#0#1,f186#64#0#0#0d0+0~100;",
    );
    await panel(page, "inventory");
    await page
      .getByRole("button", { name: /Amuleto del moskito|Amuleto/u })
      .last()
      .click({ button: "right" });
    await sleep(800);
    const names = await page.evaluate(() =>
      [...document.querySelectorAll("[role=menuitem]")].map(
        (e) => e.textContent,
      ),
    );
    console.log("menú vivo", JSON.stringify(names));
    await page
      .getByRole("menuitem", { name: /Alimentar/u })
      .first()
      .click();
    await sleep(1500);
    await shot(page, "living-feed");
    await closeAll(page);
  },
  async "living-skin"({ page, inject }) {
    await inject(
      "OAKOb58a7~27~1~~64#1#7#0#1d7+0,3ca#0#0#2427,3cb#0#0#1,3cc#0#0#1,3cd#0#0#1,3ce#0#0#1,f186#64#0#0#0d0+0~100;",
    );
    await panel(page, "inventory");
    await page
      .getByRole("button", { name: /Amuleto del moskito|Amuleto/u })
      .last()
      .click({ button: "right" });
    await sleep(800);
    await page
      .getByRole("menuitem", { name: /apariencia/u })
      .first()
      .click();
    await sleep(1500);
    await shot(page, "living-skin");
    await closeAll(page);
    await closeAll(page);
    await closeAll(page);
  },
  async "guild-tabs"({ page }) {
    await panel(page, "guild");
    for (const [tab, id] of [
      ["Casas", "guild-houses"],
      ["Cercados", "guild-farms"],
      ["Recaudadores", "guild-collectors"],
      ["Mejoras", "guild-boosts"],
    ]) {
      await dialogs(page)
        .first()
        .getByRole("tab", { name: new RegExp(tab, "u") })
        .or(
          dialogs(page)
            .first()
            .getByRole("button", { name: new RegExp(tab, "u") }),
        )
        .first()
        .click();
      await sleep(1200);
      await shot(page, id);
    }
    await dialogs(page)
      .first()
      .getByRole("tab", { name: /Miembros/u })
      .or(
        dialogs(page)
          .first()
          .getByRole("button", { name: /Miembros/u }),
      )
      .first()
      .click();
    await sleep(800);
    await dialogs(page)
      .first()
      .getByRole("button", { name: "Acciones sobre Dcuno" })
      .click();
    await page
      .getByRole("menuitem", { name: /rango y derechos|Ver/u })
      .first()
      .click();
    await sleep(1500);
    await shot(page, "guild-member");
    await closeAll(page);
    await closeAll(page);
  },
  async "world-map-places"({ page }) {
    await panel(page, "worldMap");
    await sleep(1500);
    await shot(page, "world-map-places");
    await closeAll(page);
  },
  async "mount-ancestors"({ page }) {
    await page.locator('[data-panel="mount"]').click();
    await sleep(2000);
    await shot(page, "_mount");
    const names = await page.evaluate(() =>
      [...document.querySelectorAll("[role=dialog] button")].map(
        (e) => e.getAttribute("aria-label") || e.textContent,
      ),
    );
    console.log("montura", JSON.stringify(names));
    await page
      .getByRole("button", { name: /Antepasados|Árbol|árbol|genealog/u })
      .first()
      .click();
    await sleep(1800);
    await shot(page, "mount-ancestors");
    await closeAll(page);
    await closeAll(page);
  },
  async "options-comfort"({ page }) {
    await panel(page, "options");
    await page
      .getByRole("tab", { name: /Confort|Comodidad|Juego/u })
      .first()
      .click()
      .catch(() => {});
    await sleep(800);
    await shot(page, "options-comfort");
    await closeAll(page);
  },

  async "fight-suite"({ page }) {
    const before = new Set((await info(page)).monsterGroups);
    await act(page, {
      type: "adminCommand",
      command: "SPAWN 31,2,2;31,2,2;31,2,2",
    });
    let g;
    for (let i = 0; i < 30 && g === undefined; i++) {
      g = (await info(page)).monsterGroups.find((x) => !before.has(x));
      await sleep(500);
    }
    await act(page, { type: "attackGroup", groupId: g });
    for (let i = 0; i < 40; i++) {
      if ((await info(page)).fight?.phase === "placement") break;
      await sleep(500);
    }
    await sleep(2000);
    await shot(page, "fight-placement-s53");
    await act(page, { type: "fightReady", ready: true });
    for (let i = 0; i < 160; i++) {
      if ((await info(page)).fight?.myTurn) break;
      await sleep(150);
    }
    await sleep(400);
    await shot(page, "turn-illustration");
    await sleep(3500);
    await page
      .getByRole("button", { name: /Intocable|reto/iu })
      .first()
      .click({ timeout: 8000 })
      .then(async () => {
        await sleep(1200);
        await shot(page, "challenge");
        await closeAll(page);
      })
      .catch(() => console.log("sin reto pulsable"));
    await page.getByRole("button", { name: "Opciones del combate" }).click();
    await sleep(1000);
    await shot(page, "fight-options-turn");
    await closeAll(page);
    await page
      .getByRole("button", { name: /^Larva Azul/u })
      .first()
      .click();
    await sleep(1500);
    await shot(page, "fighter-info");
    await closeAll(page);
    await act(page, { type: "adminCommand", command: "ENDFIGHT 1" });
    for (let i = 0; i < 40; i++) {
      if ((await info(page)).fight === null) break;
      await sleep(500);
    }
    await sleep(3000);
    await shot(page, "fight-result-challenges");
    await closeAll(page);
  },

  async fights({ page }) {
    const other = await openApp();
    try {
      await enterWorld(other.page, "dctest2", "Dcdos");
      await act(page, { type: "adminCommand", command: "TP 7411 295 Dcdos" });
      for (let i = 0; i < 40; i++) {
        if ((await info(other.page))?.mapId === 7411) break;
        await sleep(500);
      }
      await sleep(2500);
      const before = new Set((await info(other.page)).monsterGroups);
      await act(page, {
        type: "adminCommand",
        command: "SPAWN 31,2,2;31,2,2;31,2,2",
      });
      let g;
      for (let i = 0; i < 30 && g === undefined; i++) {
        g = (await info(other.page)).monsterGroups.find((x) => !before.has(x));
        await sleep(500);
      }
      await act(other.page, { type: "attackGroup", groupId: g });
      await sleep(2500);
      const names = await page.evaluate(() =>
        [...document.querySelectorAll("button")]
          .map((b) => b.getAttribute("aria-label") || b.title || "")
          .filter((x) => /pelea|espect|combate/iu.test(x)),
      );
      console.log("botones pelea", JSON.stringify(names));
      await page
        .getByRole("button", {
          name: /Peleas|pelea del mapa|Ver las peleas|Espectar/iu,
        })
        .first()
        .click({ timeout: 8000 });
      await sleep(1500);
      await page
        .getByRole("button", { name: "Ver luchadores" })
        .first()
        .click()
        .catch(() => {});
      await sleep(1500);
      await shot(page, "fights");
      await closeAll(page);
      await act(other.page, { type: "adminCommand", command: "ENDFIGHT 1" });
      await sleep(3000);
      await act(page, { type: "adminCommand", command: "TP 10298 314 Dcdos" });
      await sleep(3000);
    } finally {
      await other.browser.close();
    }
  },

  async pregame({ page }) {
    await act(page, { type: "adminCommand", command: "GIFTS Dcuno 311 5 0" });
    await sleep(800);
    await act(page, { type: "adminCommand", command: "GIFTS Dcuno 289 2 0" });
    await sleep(800);
    await panel(page, "options");
    await page.getByRole("button", { name: "Cambiar de personaje" }).click();
    await sleep(800);
    const confirm = page.getByRole("dialog").getByRole("button", {
      name: /Cambiar de personaje|Aceptar|Sí|Confirmar/u,
    });
    if (await confirm.count()) await confirm.first().click();
    await waitPhase(page, "charPick", 40_000);
    await settle(page, 2500);
    const names = await page.evaluate(() =>
      [...document.querySelectorAll("button")]
        .map((b) => b.getAttribute("aria-label") || b.textContent.trim())
        .filter(Boolean),
    );
    console.log("charPick", JSON.stringify(names));
    await shot(page, "_charpick");
    await shot(page, "gifts");
    await page
      .getByRole("button", { name: /Crear personaje/u })
      .first()
      .click();
    await sleep(2500);
    await shot(page, "_create");
    console.log(
      "crear",
      JSON.stringify(
        await page.evaluate(() =>
          [...document.querySelectorAll("button,summary,[role=button]")]
            .map((b) => b.getAttribute("aria-label") || b.textContent.trim())
            .filter(Boolean),
        ),
      ),
    );
    await page
      .locator("summary")
      .first()
      .click()
      .catch(() => {});
    await sleep(1200);
    await shot(page, "create-spells");
  },
  async "guild-create"({ page, inject }) {
    await inject("gn");
    await sleep(2500);
    await shot(page, "guild-create");
    await closeAll(page);
  },
};

export async function run(ids) {
  const app = await openApp();
  const ctx = { ...app, ctx: null };
  try {
    for (let attempt = 1; ; attempt++) {
      try {
        await enterWorld(app.page, "dctest1", "Dcuno");
        break;
      } catch (err) {
        if (attempt >= 4) throw err;
        console.log(`entrada fallida (${attempt}); reintento`);
        await sleep(10_000);
        await app.page.goto(`${ORIGIN}/?test=1`, {
          waitUntil: "domcontentloaded",
        });
      }
    }
    await teleport(app.page, ASTRUB.map, ASTRUB.cell);
    for (const id of ids) {
      const step = STEPS[id];
      if (step === undefined) {
        console.log(`sin paso para ${id}`);
        continue;
      }
      try {
        await step(ctx);
      } catch (err) {
        console.log(`FALLO ${id}: ${String(err).split("\n")[0]}`);
        await shot(app.page, `_fallo-${id}`).catch(() => {});
        await closeAll(app.page);
      }
    }
  } finally {
    try {
      await teleport(app.page, 10298, 314);
    } catch {
      // ya cerrado
    }
    await sleep(1500);
    await app.browser.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ids = (process.argv[2] ?? Object.keys(STEPS).join(",")).split(",");
  await run(ids);
}
