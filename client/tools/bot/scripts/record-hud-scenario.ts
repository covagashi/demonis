/**
 * record-hud-scenario [--out <ruta.jsonl>]  (sprint 16, T6)
 *
 * Graba con el bot contra Demonis REAL (docker) el escenario de réplica del HUD
 * `fixtures/scenarios/hud-world.jsonl`: la entrada al mundo de `dctest1` en el mapa 7411 (Astrub)
 * con `SL` (hechizos), `OrA` (un pan en la barra de objetos), mensajes de chat de `dctest2` (general,
 * emote y privado), un `Im` (`Im0115` por dos mensajes seguidos en Incarnam) y un `cs` (`.edge`).
 * Solo se guarda la sesión de `dctest1`, anonimizada (C9), sin la consola de admin (`BA`/`BAT`) y con
 * los silencios acortados para que la réplica termine en unos segundos.
 *
 * Preparación: `dctest1` queda en el mapa 7411 (celda 255) y con un pan de Amakna en el inventario.
 * Al terminar, ambos personajes vuelven a su casa con `resetCharacter`. Se ejecuta con tsx desde
 * `client/`: `pnpm exec tsx tools/bot/scripts/record-hud-scenario.ts`.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { anonymizeRecord, serializeRecord } from "@dc/protocol";

import { admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import { resetCharacter } from "../src/flows/resetCharacter";
import { type BotHarness, createBotHarness } from "../src/harness";
import type { LogEntry } from "../src/recordingTransport";
import { type BotSession, createBotSession } from "../src/session";
import { waitForLine } from "../src/waitFor";

const MAP = 7411;
const GM_CELL = 255;
const OTHER_CELL = 225;
const BREAD = 468;
/** Silencio máximo entre dos líneas grabadas (ms). */
const MAX_GAP_MS = 120;

type LineEntry = Extract<LogEntry, { kind: "line" }>;

function defaultOut(): string {
  return resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../../../fixtures/scenarios/hud-world.jsonl",
  );
}

function pause(bs: BotSession, ms: number): Promise<void> {
  return new Promise<void>((resolveFn) => bs.clock.setTimeout(resolveFn, ms));
}

/** Guid (hex en el protocolo) del pan en el `ASK` de la entrada, o `null`. */
function breadGuid(ask: string): number | null {
  for (const field of ask.split("|").slice(10).join("|").split(";")) {
    const [guid, template] = field.split("~");
    if (template !== undefined && Number.parseInt(template, 16) === BREAD) {
      return Number.parseInt(guid ?? "", 16);
    }
  }
  return null;
}

async function prepare(): Promise<void> {
  const h = createBotHarness();
  const gm = createBotSession(h, "h1");
  try {
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    const name = gm.state.character?.name ?? "Dcuno";
    await admin(gm, `TP ${MAP} ${GM_CELL}`, { quietMs: 400 });
    await gm.waitForState((s) => s.map?.id === MAP && s.map.loaded, {
      timeoutMs: 10_000,
    });
    const mark = h.log.mark();
    await admin(gm, `ITEM ${BREAD} 1 ${name}`, { quietMs: 300 });
    await waitForLine(h.log, gm.id, /^(OAKO|OQ)/, {
      since: mark,
      timeoutMs: 5000,
    });
  } finally {
    gm.do({ type: "disconnect" });
    await h.close();
  }
}

function lines(h: BotHarness, bs: BotSession): LineEntry[] {
  return h.log.entries.filter(
    (e): e is LineEntry =>
      e.kind === "line" &&
      e.sessionId === bs.id &&
      !(e.dir === "out" && e.line.startsWith("BA")) &&
      !(e.dir === "in" && e.line.startsWith("BAT")),
  );
}

async function record(): Promise<LineEntry[]> {
  const h = createBotHarness();
  const gm = createBotSession(h, "h1");
  const other = createBotSession(h, "h2");
  try {
    await enterWorld(gm, { account: "dctest1", character: "Dcuno" });
    if (gm.state.map?.id !== MAP) {
      throw new Error(
        `dctest1 entró en el mapa ${gm.state.map?.id}, no en ${MAP}`,
      );
    }
    await enterWorld(other, { account: "dctest2", character: "Dcdos" });
    const otherName = other.state.character?.name ?? "Dcdos";
    const otherId = other.state.character?.id ?? -1;
    await admin(gm, `TP ${MAP} ${OTHER_CELL} ${otherName}`, { quietMs: 400 });
    await gm.waitForState((s) => s.actors.has(otherId), { timeoutMs: 8000 });
    await other.waitForState((s) => s.map?.id === MAP && s.map.loaded, {
      timeoutMs: 10_000,
    });

    // OrA: el pan en la primera posición de la barra de objetos.
    const ask = lines(h, gm).find(
      (e) => e.dir === "in" && e.line.startsWith("ASK"),
    );
    const guid = ask === undefined ? null : breadGuid(ask.line);
    if (guid === null)
      throw new Error("dctest1 no tiene pan en el ASK de la entrada");
    const orA = h.log.mark();
    if (!gm.do({ type: "setItemShortcut", position: 1, guid }).ok) {
      throw new Error("setItemShortcut rechazado");
    }
    await waitForLine(h.log, gm.id, /^OrA/, { since: orA, timeoutMs: 5000 });

    // Mensajes de dctest2: general, emote y privado.
    await pause(gm, 700);
    other.do({
      type: "say",
      channel: "*",
      text: "Buenas, ¿vamos a la mazmorra?",
    });
    await pause(gm, 700);
    other.do({ type: "say", channel: "*", text: "*saluda con la mano*" });
    await pause(gm, 700);
    other.do({
      type: "say",
      channel: gm.state.character?.name ?? "Dcuno",
      text: "psst, te espero en el zaap",
    });
    await pause(gm, 700);

    // Im: el segundo mensaje seguido en Incarnam contesta `Im0115` con los segundos.
    const im = h.log.mark();
    gm.do({ type: "say", channel: "^", text: "¿alguien por Incarnam?" });
    gm.do({ type: "say", channel: "^", text: "¿hola?" });
    await waitForLine(h.log, gm.id, /^Im0115/, { since: im, timeoutMs: 5000 });

    // cs: `.edge` contesta un texto del servidor.
    await pause(gm, 700);
    const cs = h.log.mark();
    gm.do({ type: "say", channel: "*", text: ".edge" });
    await waitForLine(h.log, gm.id, /^cs/, { since: cs, timeoutMs: 5000 });
    await pause(gm, 500);
    const recorded = lines(h, gm);
    await resetCharacter(other, { admin: gm });
    await resetCharacter(gm, { admin: gm });
    return recorded;
  } finally {
    await h.close();
  }
}

function write(entries: readonly LineEntry[], out: string): number {
  let t = 0;
  let previous = entries[0]?.t ?? 0;
  const text = entries
    .map((e) => {
      t += Math.min(MAX_GAP_MS, Math.max(0, Math.round(e.t - previous)));
      previous = e.t;
      return serializeRecord(
        anonymizeRecord(
          { t, dir: e.dir, s: "h1", ch: e.role ?? "game", line: e.line },
          ["dctest"],
        ),
      );
    })
    .join("\n");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${text}\n`);
  return entries.length;
}

async function main(): Promise<void> {
  const flag = process.argv.indexOf("--out");
  const out =
    flag === -1 ? defaultOut() : resolve(process.argv[flag + 1] ?? "");
  await prepare();
  const entries = await record();
  console.log(`OK ${write(entries, out)} líneas en ${out}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
