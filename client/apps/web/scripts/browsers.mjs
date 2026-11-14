// Pase por navegadores (sprint 39, T6): Chromium, Firefox y WebKit (el motor de Safari) contra el
// build web, sin servidor (réplica de `fixtures/scenarios/hud-world.jsonl`). Comprueba lo que cambia
// en el navegador: pantalla de login, mundo dibujado con WebGL, audio tras el primer gesto, clic
// derecho del juego y del navegador, selección del chat, `Alt+←`, pantalla completa y el aviso al
// cerrar con una partida abierta. Escribe una línea JSON por navegador y, con `--shots`, una
// captura del mundo.
//
//   node apps/web/scripts/browsers.mjs --target http://127.0.0.1:5177 [--browsers chromium,firefox,webkit]
//     [--shots <dir>]
//
// El build se sirve sin service worker (`PIPPOP_SW=0`, como en `pnpm test:ui`). En Linux sin las
// bibliotecas de WebKit, la imagen `mcr.microsoft.com/playwright` lo trae todo (ver el informe).
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import * as pw from "@playwright/test";

const { values } = parseArgs({
  options: {
    target: { type: "string", default: "http://127.0.0.1:5177" },
    browsers: { type: "string", default: "chromium,firefox,webkit" },
    shots: { type: "string" },
  },
});

const clientRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const scenario = readFileSync(
  join(clientRoot, "fixtures/scenarios/hud-world.jsonl"),
  "utf8",
);
const REPLAY = "/__dc-replay/scenario.jsonl";
if (values.shots !== undefined) mkdirSync(values.shots, { recursive: true });

/** `defaultPrevented` del último evento de `type` al final de su recorrido. */
async function watchPrevented(page) {
  await page.evaluate(() => {
    window.__seen = {};
    for (const type of ["contextmenu", "keydown"]) {
      window.addEventListener(type, (e) => {
        window.__seen[type] = e.defaultPrevented;
      });
    }
  });
}
const seen = (page, type) =>
  page.evaluate((t) => window.__seen[t] ?? null, type);

async function check(name) {
  const out = { browser: name };
  // Sin ventana, Playwright deja sonar sin gesto: se pide la política de un navegador normal.
  const launch = {
    chromium: {
      args: [
        "--use-angle=vulkan",
        "--enable-features=Vulkan",
        "--ignore-gpu-blocklist",
        "--autoplay-policy=user-gesture-required",
      ],
    },
    firefox: {
      firefoxUserPrefs: {
        "media.autoplay.default": 1,
        "media.autoplay.block-webaudio": true,
      },
    },
    webkit: {},
  }[name];
  const browser = await pw[name].launch(launch);
  out.version = browser.version();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    serviceWorkers: "block",
  });
  await context.route(`${values.target}${REPLAY}`, (route) =>
    route.fulfill({ body: scenario, contentType: "text/plain; charset=utf-8" }),
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const step = async (key, fn) => {
    try {
      out[key] = await fn();
    } catch (e) {
      out[key] = `fallo: ${String(e).split("\n")[0].slice(0, 160)}`;
    }
  };
  try {
    // La pantalla de login en su propia pestaña: la del mundo no debe heredar ningún gesto.
    await step("login", async () => {
      const login = await context.newPage();
      await login.goto(`${values.target}/`);
      await pw
        .expect(login.getByRole("heading", { name: "Conexión" }))
        .toBeVisible({ timeout: 30_000 });
      await login.close();
      return "ok";
    });
    await step("world", async () => {
      await page.goto(`${values.target}/?replaySrc=${REPLAY}&test=1`);
      await pw
        .expect(page.locator('[data-world-status="ready"]'))
        .toBeVisible({ timeout: 60_000 });
      // Sprint 57: con el HUD flotante (54) las coordenadas van bajo el nombre del mapa.
      await pw
        .expect(page.getByText("4, -19", { exact: true }))
        .toBeVisible({ timeout: 30_000 });
      return "ok";
    });
    // Sprint 57: contexto del lienzo del juego. Firefox sin ventana en la Ally no tiene WebGL (el
    // controlador lo rechaza) y Pixi dibuja en un lienzo 2D.
    await step("gameCanvas", () =>
      page.evaluate(() => {
        const canvas = document.querySelector('[data-slot="world"] canvas');
        if (canvas === null) return "sin lienzo";
        for (const type of ["webgl2", "webgl", "webgpu", "2d"]) {
          try {
            if (canvas.getContext(type) !== null) return type;
          } catch {
            // Un lienzo con otro contexto lanza en algunos motores.
          }
        }
        return "otro";
      }),
    );
    await step("webgl", () =>
      page.evaluate(() => {
        const canvas = document.createElement("canvas");
        const gl = canvas.getContext("webgl2");
        if (gl === null) {
          const gl1 = document.createElement("canvas").getContext("webgl");
          return gl1 === null
            ? "sin WebGL"
            : `sin WebGL 2; WebGL 1: ${String(gl1.getParameter(gl1.RENDERER))}`;
        }
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        return ext === null
          ? String(gl.getParameter(gl.RENDERER))
          : String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
      }),
    );
    await watchPrevented(page);
    // El chat flotante empieza cerrado: se abre con su botón, como en las pruebas del HUD.
    await step("chat", async () => {
      await page.getByRole("button", { name: "Chat" }).click();
      await pw.expect(page.getByRole("log")).toBeVisible({ timeout: 10_000 });
      return "ok";
    });
    const chatLine = page.getByRole("log").locator("[data-index]").first();
    await step("audioBefore", () =>
      page.evaluate(() => window.__dcAudio?.stats().context ?? "sin audio"),
    );
    await step("audioAfterClick", async () => {
      await chatLine.click();
      await page.waitForTimeout(500);
      return page.evaluate(
        () => window.__dcAudio?.stats().context ?? "sin audio",
      );
    });
    await step("rightClickHud", async () => {
      // Sprint 57: la capa del HUD flotante no recibe el ratón; se pulsa una casilla vacía de la
      // barra de abajo (1280×800).
      await page.mouse.click(900, 757, { button: "right" });
      return (await seen(page, "contextmenu")) === true
        ? "del juego"
        : "menú del navegador";
    });
    await step("rightClickInput", async () => {
      await page.getByRole("textbox").first().click({ button: "right" });
      return (await seen(page, "contextmenu")) === false
        ? "menú del navegador"
        : "bloqueado";
    });
    await step("chatSelection", async () => {
      await chatLine.click({ clickCount: 3 });
      const text = await page.evaluate(() => getSelection()?.toString() ?? "");
      await chatLine.click({ button: "right" });
      const menu = (await seen(page, "contextmenu")) === false;
      return text.trim() === ""
        ? "sin selección"
        : `seleccionado (${text.trim().length} caracteres), menú ${menu ? "del navegador" : "bloqueado"}`;
    });
    await step("altLeft", async () => {
      await page.evaluate(() => document.activeElement?.blur());
      await page.keyboard.press("Alt+ArrowLeft");
      return (await seen(page, "keydown")) === true
        ? "cancelado"
        : "no cancelado";
    });
    await step("fullscreen", async () => {
      const enabled = await page.evaluate(() => document.fullscreenEnabled);
      if (!enabled) return "no disponible";
      await page.keyboard.press("Control+KeyF");
      await page.waitForTimeout(500);
      const on = await page.evaluate(() => document.fullscreenElement !== null);
      if (on) {
        await page.keyboard.press("Control+KeyF");
        await page.waitForTimeout(300);
      }
      return on ? "Ctrl+F entra y sale" : "Ctrl+F no entra";
    });
    if (values.shots !== undefined) {
      await page.mouse.move(0, 0);
      await page.screenshot({ path: join(values.shots, `${name}.png`) });
    }
    await step("leave", async () => {
      const dialog = new Promise((r) => {
        page.once("dialog", async (d) => {
          r(d.type());
          await d.accept();
        });
        setTimeout(() => r("sin diálogo"), 5000);
      });
      await page.close({ runBeforeUnload: true });
      return dialog;
    });
  } finally {
    out.errors = errors;
    await browser.close();
  }
  return out;
}

for (const name of values.browsers.split(",")) {
  console.log(JSON.stringify(await check(name)));
}
