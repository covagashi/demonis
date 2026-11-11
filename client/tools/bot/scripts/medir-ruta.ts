/**
 * medir-ruta <mapa> <celda> <x> <y> [veces]  (sprint S08 del servidor, T2)
 *
 * Mide con el bot contra Demonis REAL (docker) cuánto tarda el Autopilot en calcular una ruta: lleva
 * a `dctest1`/Dcuno (MJ) al mapa y la celda dados, envía `YAP|x|y` y cronometra hasta el mensaje
 * «Autopilot activo : N cambio(s)» o «ninguna ruta segura». Cancela la ruta con `YAC` tras cada
 * medida. El límite del servidor es de 5 s (`COORDINATE_ROUTE_SEARCH_TIMEOUT_MS`).
 *
 * Se ejecuta desde `client/`: `pnpm exec tsx tools/bot/scripts/medir-ruta.ts 10297 300 -58 -48 3`.
 */

import { closeTeam, openTeam, send, sleep, tp, waitLine } from "./sprint20-lib";

const [mapa, celda, x, y, veces = 3] = process.argv.slice(2).map(Number);
if ([mapa, celda, x, y].some((n) => n === undefined || Number.isNaN(n))) {
  console.error("uso: medir-ruta <mapa> <celda> <x> <y> [veces]");
  process.exit(2);
}

const t = await openTeam({ accounts: 1 });
try {
  const a = t.a;
  for (let i = 1; i <= veces; i++) {
    await tp(t, a, mapa as number, celda as number);
    await sleep(t.h, 500);
    const m = a.mark();
    const t0 = performance.now();
    send(t, a, `YAP|${x}|${y}`);
    const e = await waitLine(
      a,
      /Autopilot activo|ninguna ruta segura|no disponible|ningún/,
      m,
      "in",
      15_000,
    );
    const ms = Math.round(performance.now() - t0);
    const pasos = /(\d+) cambio/.exec(e.line)?.[1] ?? "sin ruta";
    console.log(`medida ${i}: ${ms} ms, ${pasos} mapas`);
    send(t, a, "YAC");
    await sleep(t.h, 800);
  }
} finally {
  await closeTeam(t);
}
