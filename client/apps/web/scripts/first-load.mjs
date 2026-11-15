// Medida de la primera partida en el navegador (sprint 37, T5): de abrir la página a ver el mundo
// dibujado con el personaje, a través de un proxy TCP que limita la bajada a 10 Mbit/s (y la subida
// a 5) con 20 ms de latencia, para la página, el service worker y el WebSocket por igual.
//
//   node apps/web/scripts/first-load.mjs --target 127.0.0.1:8099 --profile <dir> [--runs 2]
//     [--account dctest2] [--browser chromium] [--mbit 10] [--latency 20]
//     [--device "Pixel 7 landscape"] [--cpu 4]
//
// `--target` es el Caddy local (`docker run ... caddy` con `PIPPOP_DOMAIN=":8099"`, ver
// `docs/assets-web.md`). Con el mismo `--profile` la segunda pasada es la visita en caliente.
//
// Sprint 55 (T8): `--device` emula un móvil con su descriptor de Playwright (en Chromium) y `--cpu`
// ralentiza la CPU (`Emulation.setCPUThrottlingRate`, solo Chromium). Para una red 4G, `--mbit 9
// --latency 85`.
//
// Sprint 57 (T3): cada pasada da también las tareas largas del hilo principal (más de 50 ms, API
// `longtask`, solo Chromium) entre el clic en «Conectar» y el mapa asentado: número, suma y máxima.
// `--cpu-profile <fichero>` guarda el perfil de CPU de ese tramo en la última pasada (Chromium).
//
// Sprint 59: `--gpu hardware` pide a Chromium la GPU por Vulkan, como `perf.mjs`. Por defecto sigue
// en `software` (SwiftShader), como en las medidas de los sprints 37 a 58: ahí compilar los shaders y
// pintar el primer fotograma por software alarga la tarea más larga de la entrada al mundo.
import { mkdirSync, writeFileSync } from "node:fs";
import net from "node:net";
import { parseArgs } from "node:util";

import * as pw from "@playwright/test";

const { values } = parseArgs({
  options: {
    target: { type: "string", default: "127.0.0.1:8099" },
    profile: { type: "string" },
    runs: { type: "string", default: "2" },
    account: { type: "string", default: "dctest2" },
    password: { type: "string", default: "dctest" },
    browser: { type: "string", default: "chromium" },
    mbit: { type: "string", default: "10" },
    latency: { type: "string", default: "20" },
    list: { type: "boolean", default: false },
    port: { type: "string", default: "0" },
    shots: { type: "string" },
    caches: { type: "boolean", default: false },
    device: { type: "string" },
    cpu: { type: "string", default: "1" },
    "cpu-profile": { type: "string" },
    gpu: { type: "string", default: "software" },
  },
});

/** Descriptor de Playwright sin su navegador por defecto (`--browser` manda). */
function deviceOptions(name) {
  if (name === undefined) return { viewport: { width: 1280, height: 800 } };
  const descriptor = pw.devices[name];
  if (descriptor === undefined) throw new Error(`sin descriptor ${name}`);
  const { defaultBrowserType: _browser, ...options } = descriptor;
  return options;
}
if (values.profile === undefined) throw new Error("falta --profile <dir>");
mkdirSync(values.profile, { recursive: true });
const [targetHost, targetPort] = values.target.split(":");
const downRate = (Number(values.mbit) * 1e6) / 8; // bytes por segundo
const upRate = downRate / 2;
const latency = Number(values.latency);

/** Cola compartida por sentido: el ancho de banda es del enlace, no de cada conexión. */
function link(rate) {
  let free = 0;
  return (bytes) => {
    const now = performance.now();
    free = Math.max(now, free) + (bytes / rate) * 1000;
    return free - now + latency;
  };
}

const stats = { down: 0, up: 0, requests: [], lastActivity: 0 };
const down = link(downRate);
const up = link(upRate);
const conns = new Set();
const proxy = net.createServer((client) => {
  const server = net.connect(Number(targetPort), targetHost);
  const info = { id: conns.size, queued: [], in: 0, out: 0, ended: false };
  conns.add(info);
  client.on("close", () => conns.delete(info));
  // Cola por sentido de cada conexión: los trozos salen en orden cuando les toca.
  const pipe = (from, to, delay, count, delivered = () => {}) => {
    const queue = [];
    let timer = null;
    let ended = false;
    const drain = () => {
      timer = null;
      const now = performance.now();
      while (queue.length > 0 && queue[0].at <= now) {
        const { chunk } = queue.shift();
        if (to.writable) to.write(chunk);
        delivered(chunk);
      }
      if (queue.length > 0) timer = setTimeout(drain, queue[0].at - now);
      else if (ended) to.end();
    };
    const state = {
      queue,
      get timer() {
        return timer !== null;
      },
      get ended() {
        return ended;
      },
    };
    from.on("data", (chunk) => {
      count(chunk);
      const last = queue.at(-1)?.at ?? 0;
      queue.push({
        at: Math.max(last, performance.now() + delay(chunk.length)),
        chunk,
      });
      timer ??= setTimeout(drain, queue[0].at - performance.now());
    });
    from.on("end", () => {
      ended = true;
      timer ??= setTimeout(drain, 0);
    });
    from.on("error", () => to.destroy());
    to.on("error", () => from.destroy());
    return state;
  };
  // Se cuenta al entregar: el Caddy manda todo enseguida y el proxy lo dosifica.
  info.queued = pipe(
    server,
    client,
    down,
    (c) => {
      info.in += c.length;
    },
    (c) => {
      stats.down += c.length;
      stats.lastActivity = performance.now();
    },
  );
  pipe(client, server, up, (c) => {
    stats.up += c.length;
    for (const m of c
      .toString("latin1")
      .matchAll(/(?:^|\r\n)GET (\S+) HTTP\/1\.1/g)) {
      stats.requests.push(m[1]);
    }
  });
});
await new Promise((r) => proxy.listen(Number(values.port), "127.0.0.1", r));
const base = `http://127.0.0.1:${proxy.address().port}`;

const summary = (reqs) => {
  const by = {};
  for (const p of reqs) {
    const k = p.startsWith("/assets/_o/")
      ? "objetos"
      : p.startsWith("/assets/_shards/")
        ? "trozos"
        : p.startsWith("/assets/")
          ? "árbol"
          : p.startsWith("/app/")
            ? "código"
            : "página";
    by[k] = (by[k] ?? 0) + 1;
  }
  return by;
};

for (let run = 1; run <= Number(values.runs); run++) {
  stats.down = 0;
  stats.up = 0;
  stats.requests = [];
  const gpuArgs =
    values.gpu === "hardware" && values.browser === "chromium"
      ? [
          "--use-angle=vulkan",
          "--enable-features=Vulkan",
          "--ignore-gpu-blocklist",
        ]
      : [];
  const context = await pw[values.browser].launchPersistentContext(
    values.profile,
    { ...deviceOptions(values.device), args: gpuArgs },
  );
  const page = context.pages()[0] ?? (await context.newPage());
  await page.addInitScript(() => {
    window.__longTasks = [];
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          window.__longTasks.push([e.startTime, e.duration]);
        }
      }).observe({ type: "longtask", buffered: true });
    } catch {
      // Firefox y WebKit no tienen `longtask`.
    }
  });
  const profiling =
    values["cpu-profile"] !== undefined && run === Number(values.runs);
  const cdp =
    Number(values.cpu) > 1 || profiling
      ? await context.newCDPSession(page)
      : null;
  if (Number(values.cpu) > 1) {
    await cdp.send("Emulation.setCPUThrottlingRate", {
      rate: Number(values.cpu),
    });
  }
  const pending = new Set();
  context.on("request", (r) => pending.add(r));
  context.on("requestfinished", (r) => pending.delete(r));
  context.on("requestfailed", (r) => pending.delete(r));
  const phase = (p, timeout = 120_000) =>
    pw
      .expect(page.locator("[data-active-session]"))
      .toHaveAttribute("data-phase", p, { timeout });
  const t0 = performance.now();
  await page.goto(`${base}/`);
  await phase("idle");
  const tLogin = performance.now() - t0;
  const loginBytes = stats.down;
  await page.getByRole("textbox", { name: "Cuenta" }).fill(values.account);
  await page.getByRole("textbox", { name: "Contraseña" }).fill(values.password);
  const t1 = performance.now();
  const pageT1 = await page.evaluate(() => performance.now());
  if (profiling) {
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.start");
  }
  await page.getByRole("button", { name: "Conectar" }).click();
  await phase("serverPick");
  await page.getByRole("button", { name: "Jugar" }).click();
  await phase("charPick");
  await page.getByRole("radio").first().dblclick();
  await phase("world");
  await pw
    .expect(page.locator('[data-world-status="ready"]'))
    .toBeVisible({ timeout: 120_000 });
  const tWorld = performance.now() - t1;
  const worldMB = stats.down / 1e6;
  // Lo que el mapa sigue pidiendo tras dibujarse (sprites, sonidos): hasta 2 s sin tráfico.
  const quietFrom = performance.now();
  while (performance.now() - Math.max(stats.lastActivity, quietFrom) < 2000) {
    await page.waitForTimeout(250);
    if (performance.now() - quietFrom > 120_000) break;
  }
  const tSettled = performance.now() - t1 - 2000;
  if (profiling) {
    const { profile } = await cdp.send("Profiler.stop");
    writeFileSync(values["cpu-profile"], JSON.stringify(profile));
  }
  const sw = await page.evaluate(
    () => navigator.serviceWorker?.controller !== null,
  );
  const tasks = (await page.evaluate(() => window.__longTasks ?? [])).filter(
    ([start]) => start >= pageT1,
  );
  const longTasks = {
    count: tasks.length,
    totalMs: Math.round(tasks.reduce((sum, [, d]) => sum + d, 0)),
    maxMs: Math.round(Math.max(0, ...tasks.map(([, d]) => d))),
  };
  console.log(
    JSON.stringify({
      run,
      browser: values.browser,
      mbit: Number(values.mbit),
      latencyMs: latency,
      device: values.device ?? "desktop",
      cpu: Number(values.cpu),
      serviceWorker: sw,
      loginScreenMs: Math.round(tLogin),
      loginScreenMB: +(loginBytes / 1e6).toFixed(2),
      loginToWorldMs: Math.round(tWorld),
      worldMB: +worldMB.toFixed(2),
      settledMs: Math.round(Math.max(tWorld, tSettled)),
      totalMB: +(stats.down / 1e6).toFixed(2),
      requests: stats.requests.length,
      byKind: summary(stats.requests),
      longTasks,
    }),
  );
  if (values.list) {
    for (const p of stats.requests) console.log(`  ${p}`);
    for (const r of pending) console.log(`  sin terminar: ${r.url()}`);
    for (const c of conns) {
      console.log(
        `  conexión ${c.id}: ${c.in} bytes, cola ${c.queued.queue.length}, temporizador ${c.queued.timer}, fin ${c.queued.ended}`,
      );
    }
  }
  if (values.caches) {
    const names = await page.evaluate(async () =>
      (await (await caches.open("pippop-objects-v1")).keys()).map((r) =>
        r.url.slice(r.url.lastIndexOf("/") + 1),
      ),
    );
    console.log(`  objetos en caché: ${names.length}`);
    for (const n of names) console.log(`  objeto: ${n}`);
  }
  if (values.shots !== undefined) {
    mkdirSync(values.shots, { recursive: true });
    await page.screenshot({ path: `${values.shots}/run-${run}.png` });
  }
  await context.close();
  await new Promise((r) => setTimeout(r, 1500));
}
proxy.close();
