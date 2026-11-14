// Medida de rendimiento en el navegador (sprint 38, T1): fps, memoria de texturas y memoria de JS
// en Astrub (mapa 7411), en un mapa cargado (10000 con seis grupos de cuatro monstruos) y en un combate,
// con la CPU ralentizada (Chromium, `Emulation.setCPUThrottlingRate`) y el nivel gráfico elegido.
//
//   node apps/web/scripts/perf.mjs --target http://127.0.0.1:8099 --quality low|medium|high
//     [--cpu 4] [--gpu hardware|software] [--seconds 10] [--account dctest1] [--shots <dir>]
//     [--device "iPhone 14 landscape"] [--full] [--profile combate.cpuprofile] [--react]
//     [--trace combate.json] [--at astrub|cargado|combate] [--set fpsCap=60 ...]
//
// `--gpu hardware` pide a Chromium sin ventana la GPU por Vulkan; `software` deja SwiftShader
// (lo que ve un equipo sin aceleración). Necesita el servidor de `server/` y el build web servido
// (ver `docs/assets-web.md`). La cuenta debe ser MJ (usa `TP` y `SPAWN`).
//
// `--device` (sprint 55, T8) emula un móvil con su descriptor de Playwright (pantalla, táctil, escala
// de píxeles y agente de usuario) en Chromium; `--full` le da el lienzo entero del iPhone a pantalla
// completa (844×390) en lugar del de Safari con sus barras.
//
// Sprint 56 (T1): `--profile` guarda el perfil de CPU del combate (`Profiler` de CDP; se abre en las
// DevTools de Chromium) y `--react` cuenta los commits de React del combate y los componentes que
// se renderizan en ellos, por el gancho de DevTools (sin extensión). `--trace` guarda la traza de la
// línea de tiempo del combate (estilos, maquetación, pintado), que se abre en el panel Performance.
// `--at` elige el escenario de `--profile`, `--react` y `--trace` (el combate si no se da).
import { mkdirSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

import * as pw from "@playwright/test";

const { values } = parseArgs({
  options: {
    target: { type: "string", default: "http://127.0.0.1:8099" },
    quality: { type: "string", default: "high" },
    cpu: { type: "string", default: "4" },
    gpu: { type: "string", default: "hardware" },
    seconds: { type: "string", default: "10" },
    account: { type: "string", default: "dctest1" },
    password: { type: "string", default: "dctest" },
    shots: { type: "string" },
    device: { type: "string" },
    full: { type: "boolean", default: false },
    profile: { type: "string" },
    react: { type: "boolean", default: false },
    trace: { type: "string" },
    at: { type: "string", default: "combate" },
    set: { type: "string", multiple: true, default: [] },
  },
});

/** Descriptor de Playwright sin su navegador por defecto: se mide siempre en Chromium (CDP). */
function deviceOptions(name, full) {
  if (name === undefined) return { viewport: { width: 1280, height: 800 } };
  const descriptor = pw.devices[name];
  if (descriptor === undefined) throw new Error(`sin descriptor ${name}`);
  const { defaultBrowserType: _browser, ...options } = descriptor;
  return full ? { ...options, viewport: { width: 844, height: 390 } } : options;
}

const PRESETS = {
  low: {
    fpsCap: 30,
    renderScale: 0.5,
    decorAnimations: false,
    dayNight: false,
    textureMemory: 128,
    spellEffects: false,
  },
  medium: {
    fpsCap: 60,
    renderScale: 0.75,
    decorAnimations: true,
    dayNight: true,
    textureMemory: 256,
    spellEffects: true,
  },
  high: {
    fpsCap: 60,
    renderScale: 1,
    decorAnimations: true,
    dayNight: true,
    textureMemory: 512,
    spellEffects: true,
  },
};
const base = PRESETS[values.quality];
if (base === undefined) throw new Error(`--quality ${values.quality}`);
/** `--set clave=valor` cambia un ajuste del nivel (para medir cada uno por separado). */
const preset = { ...base };
for (const kv of values.set) {
  const [k, v] = kv.split("=");
  if (!(k in preset)) throw new Error(`--set ${kv}`);
  preset[k] = typeof preset[k] === "boolean" ? v === "true" : Number(v);
}
const seconds = Number(values.seconds);
const log = (...a) =>
  console.error(
    `[${values.quality}/${values.gpu}/${values.device ?? "desktop"}]`,
    ...a,
  );

const browser = await pw.chromium.launch({
  args:
    values.gpu === "hardware"
      ? [
          "--use-angle=vulkan",
          "--enable-features=Vulkan",
          "--ignore-gpu-blocklist",
        ]
      : [],
});
const context = await browser.newContext(
  deviceOptions(values.device, values.full),
);
// Ajustes del nivel antes de que arranque la página (`localStorage`, clave `pippop:settings`).
await context.addInitScript((p) => {
  const { spellEffects, ...display } = p;
  localStorage.setItem(
    "pippop:settings",
    JSON.stringify({
      version: 1,
      display: { ...display, quality: "custom", softwareWarned: true },
      combat: { spellEffects },
    }),
  );
}, preset);
if (values.react) {
  // Gancho mínimo de DevTools: React avisa de cada commit. Un fiber se renderizó en este commit si
  // tiene la marca `PerformedWork` (1) y no es el mismo objeto del commit anterior (los subárboles
  // que React se salta conservan la marca de su último render).
  await context.addInitScript(() => {
    const rc = { on: false, commits: 0, by: {} };
    window.__perfReact = rc;
    let prev = new WeakSet();
    const walk = (fiber, seen) => {
      for (let n = fiber; n !== null; n = n.sibling) {
        seen.add(n);
        if (
          rc.on &&
          (n.flags & 1) !== 0 &&
          !prev.has(n) &&
          typeof n.type === "function"
        ) {
          const name = n.type.displayName || n.type.name || "?";
          rc.by[name] = (rc.by[name] ?? 0) + 1;
        }
        if (n.child !== null) walk(n.child, seen);
      }
    };
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      renderers: new Map(),
      inject: () => 1,
      onCommitFiberRoot: (_id, root) => {
        const seen = new WeakSet();
        if (rc.on) rc.commits += 1;
        walk(root.current.child, seen);
        prev = seen;
      },
      onCommitFiberUnmount: () => {},
      onPostCommitFiberRoot: () => {},
      checkDCE: () => {},
    };
  });
}
const page = await context.newPage();
/** Peticiones de la página: si sube durante la medida, el caché está descargando y recargando. */
let requests = 0;
page.on("request", () => {
  requests++;
});
const cdp = await context.newCDPSession(page);

const phase = (p, timeout = 60_000) =>
  pw
    .expect(page.locator("[data-active-session]"))
    .toHaveAttribute("data-phase", p, { timeout });
const act = (intent) =>
  page.evaluate(
    (i) => window.__dcHeroes?.act("h1", i) ?? "sin ganchos",
    intent,
  );
const info = () =>
  page.evaluate(() => window.__dcHeroes?.sessionInfo("h1") ?? null);
async function poll(fn, ms, what) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error(`timeout: ${what}`);
    await page.waitForTimeout(250);
  }
}
const ready = () =>
  pw
    .expect(page.locator('[data-world-status="ready"]'))
    .toBeVisible({ timeout: 60_000 });

/** Perfil de CPU, commits de React y traza del escenario de `--at`. */
async function startProbes() {
  if (values.profile !== undefined) {
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.start");
  }
  if (values.react)
    await page.evaluate(() => {
      window.__perfReact.on = true;
    });
  if (values.trace !== undefined)
    await browser.startTracing(page, {
      path: values.trace,
      screenshots: false,
    });
}

async function stopProbes() {
  if (values.react) {
    const rc = await page.evaluate(() => {
      const r = window.__perfReact;
      r.on = false;
      return {
        commits: r.commits,
        by: Object.entries(r.by)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 25),
      };
    });
    log("react", JSON.stringify(rc));
  }
  if (values.trace !== undefined) {
    await browser.stopTracing();
    log("traza", values.trace);
  }
  if (values.profile !== undefined) {
    const { profile } = await cdp.send("Profiler.stop");
    writeFileSync(values.profile, JSON.stringify(profile));
    log("perfil", values.profile);
  }
}

/** Fotogramas durante `seconds` (rAF, como `perfHarness.ts` de escritorio) y memoria. */
async function measure(name, during) {
  const probe = name === values.at;
  if (probe) await startProbes();
  const renders0 = await page.evaluate(() => window.__dcTest.renders());
  const requests0 = requests;
  const t0 = Date.now();
  await page.evaluate(() => {
    window.__perfDeltas = [];
    let last = performance.now();
    const step = (t) => {
      window.__perfDeltas.push(t - last);
      last = t;
      if (window.__perfDeltas !== null) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  const stop = Date.now() + seconds * 1000;
  while (Date.now() < stop) {
    await during?.();
    await page.waitForTimeout(300);
  }
  const renderFps =
    (((await page.evaluate(() => window.__dcTest.renders())) - renders0) *
      1000) /
    (Date.now() - t0);
  const deltas = await page.evaluate(() => {
    const d = window.__perfDeltas.slice(1);
    window.__perfDeltas = null;
    return d;
  });
  const sorted = [...deltas].sort((a, b) => a - b);
  const pct = (q) =>
    sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  const sum = deltas.reduce((a, b) => a + b, 0);
  const stats = await page.evaluate(
    () => window.__dcTest?.sceneStats() ?? null,
  );
  const metrics = (await cdp.send("Performance.getMetrics")).metrics;
  const heap = metrics.find((m) => m.name === "JSHeapUsedSize")?.value ?? 0;
  const row = {
    scenario: name,
    quality: values.quality,
    gpu: values.gpu,
    cpu: Number(values.cpu),
    device: values.device ?? "desktop",
    /** Fotogramas del mundo que dibuja Pixi (con el tope de fps). */
    renderFps: +renderFps.toFixed(1),
    /** Fotogramas del navegador (`requestAnimationFrame`): lo que responde el hilo principal. */
    fps: +((deltas.length * 1000) / sum).toFixed(1),
    p50Ms: +pct(0.5).toFixed(1),
    p95Ms: +pct(0.95).toFixed(1),
    longFrames: deltas.filter((d) => d > 33.4).length,
    textureMB:
      stats === null
        ? null
        : +((stats.textureBytes + stats.spriteBytes) / 2 ** 20).toFixed(1),
    /** La parte de `textureMB` que retiene la escena visible (el techo no la descarga). */
    pinnedMB:
      stats === null
        ? null
        : +(
            (stats.pinnedBytes + (stats.spritePinnedBytes ?? 0)) /
            2 ** 20
          ).toFixed(1),
    jsHeapMB: +(heap / 2 ** 20).toFixed(1),
    requests: requests - requests0,
  };
  console.log(JSON.stringify(row));
  if (probe) await stopProbes();
  if (values.shots !== undefined) {
    mkdirSync(values.shots, { recursive: true });
    await page.screenshot({
      path: `${values.shots}/${values.quality}-${values.gpu}-${name}.png`,
    });
  }
}

try {
  await cdp.send("Performance.enable");
  await page.goto(`${values.target}/?test=1`);
  await phase("idle");
  await page.getByRole("textbox", { name: "Cuenta" }).fill(values.account);
  await page.getByRole("textbox", { name: "Contraseña" }).fill(values.password);
  await page.getByRole("button", { name: "Conectar" }).click();
  await phase("serverPick");
  await page.getByRole("button", { name: "Jugar" }).click();
  await pw.expect
    .poll(
      () => page.locator("[data-active-session]").getAttribute("data-phase"),
      { timeout: 30_000 },
    )
    .toMatch(/charPick|entering|world/);
  if (
    (await page.locator("[data-active-session]").getAttribute("data-phase")) ===
    "charPick"
  ) {
    await page.getByRole("radio").first().dblclick();
  }
  await phase("world");
  await page.waitForFunction(() => window.__dcTest !== undefined, undefined, {
    timeout: 40_000,
  });
  const render = await page.evaluate(() => window.__dcTest.renderInfo());
  log("renderer", render?.renderer);
  await cdp.send("Emulation.setCPUThrottlingRate", {
    rate: Number(values.cpu),
  });

  // Astrub.
  if ((await act({ type: "adminCommand", command: "TP 7411 311" })) !== "ok")
    throw new Error("TP 7411");
  await poll(async () => (await info())?.mapId === 7411, 30_000, "mapa 7411");
  await ready();
  await page.waitForTimeout(4000);
  await measure("astrub");

  // Mapa cargado: 10000 con seis grupos de monstruos.
  await act({ type: "adminCommand", command: "TP 10000 400" });
  await poll(async () => (await info())?.mapId === 10000, 30_000, "mapa 10000");
  await ready();
  // Los grupos siguen en el mapa hasta reiniciar el servidor: solo se crean los que falten.
  const existing = (await info())?.monsterGroups.length ?? 0;
  for (let i = existing; i < 6; i++) {
    await act({
      type: "adminCommand",
      command: `SPAWN 31,1,10;31,1,10;31,1,10;31,1,10`,
    });
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(4000);
  await measure("cargado");

  // Combate contra un grupo débil recién creado (como `soak.long.ts`): los de antes pueden quedar
  // lejos o tras un obstáculo.
  const before = (await info())?.monsterGroups ?? [];
  await act({ type: "adminCommand", command: "SPAWN 31,2,2" });
  const group = await poll(
    async () =>
      ((await info())?.monsterGroups ?? []).find((g) => !before.includes(g)),
    8000,
    "grupo nuevo",
  );
  const attacked = await act({ type: "attackGroup", groupId: group });
  if (attacked !== "ok")
    throw new Error(`attackGroup: ${JSON.stringify(attacked)}`);
  await poll(
    async () => (await info())?.fight?.phase === "placement",
    15_000,
    "colocación",
  );
  await act({ type: "fightReady", ready: true });
  await poll(
    async () => (await info())?.fight?.phase === "active",
    15_000,
    "pelea",
  );
  // Durante la medida solo pasa turno, para que la pelea dure; después la acaba con el arma.
  // No se abandona: abandonar una pelea PvM deja al personaje muerto (fantasma) y ya no puede
  // pelear hasta resucitarlo.
  let serial = -1;
  const turn = async (attack) => {
    const f = (await info())?.fight;
    if (f?.myTurn && f.turnSerial !== serial) {
      serial = f.turnSerial;
      if (attack && f.adjacentEnemy !== null)
        await act({ type: "weaponAttack", cell: f.adjacentEnemy });
      await act({ type: "passTurn" });
    }
  };
  await measure("combate", () => turn(false));
  await poll(
    async () => {
      await turn(true);
      return (await info())?.fight == null;
    },
    180_000,
    "fin de la pelea",
  );
} catch (e) {
  log("FALLO", e.message);
  if (values.shots !== undefined) {
    await page
      .screenshot({
        path: `${values.shots}/${values.quality}-${values.gpu}-fallo.png`,
      })
      .catch(() => {});
  }
  process.exitCode = 1;
} finally {
  await browser.close();
}
