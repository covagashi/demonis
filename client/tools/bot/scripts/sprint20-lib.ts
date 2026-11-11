/**
 * Utilidades de las capturas del sprint 20 (T2): tres sesiones del bot (`dctest1`..`dctest3`) con
 * `YHQE1`, envío de líneas crudas, peticiones `YHT` con espera de la respuesta y volcado C9
 * anonimizado de un tramo del log. No hay parsers de YHT, intercambio, grupo ni objetos aquí:
 * se guardan y se leen las líneas tal cual (los parsers son de T3 y T4).
 */

import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { LangData } from "@dc/game-core";
import { anonymizeRecord, serializeRecord } from "@dc/protocol";

import { admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import { resetCharacter } from "../src/flows/resetCharacter";
import { type BotHarness, createBotHarness } from "../src/harness";
import type { LogEntry } from "../src/recordingTransport";
import { type BotSession, createBotSession } from "../src/session";

export type LineEntry = Extract<LogEntry, { kind: "line" }>;

export const CLIENT_ROOT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
export const FIXTURES = resolve(CLIENT_ROOT, "fixtures");

export const HOME = { mapId: 10298, cellId: 314 } as const;

export const ACCOUNTS = [
  { id: "h1", account: "dctest1", character: "Dcuno" },
  { id: "h2", account: "dctest2", character: "Dcdos" },
  { id: "h3", account: "dctest3", character: "Dctres" },
] as const;

export interface Team {
  h: BotHarness;
  /** Principal y GM (`dctest1`, `Dcuno`). */
  a: BotSession;
  b: BotSession;
  c: BotSession;
  all: BotSession[];
  /** Último `seq` usado por conexión (el contador vive en el servidor por socket). */
  seq: Map<string, number>;
}

export function sleep(h: BotHarness, ms: number): Promise<void> {
  return new Promise((r) => {
    h.clock.setTimeout(r, ms);
  });
}

export const ownId = (bs: BotSession): number => bs.state.character?.id ?? -1;

/** Entra las tres cuentas (en serie, por el antiflood) y manda `YHQE1` después de `ASK`. */
export async function openTeam(
  opts: { heroes?: boolean; accounts?: number; lang?: LangData } = {},
): Promise<Team> {
  const h = createBotHarness();
  const list = ACCOUNTS.slice(0, opts.accounts ?? 3);
  const bots: BotSession[] = [];
  try {
    for (const acc of list) {
      // Problema conocido: un login justo tras otro uso de la misma cuenta puede cerrarse; se
      // espera unos segundos y se repite (hasta 3 intentos).
      let bs: BotSession | null = null;
      for (let attempt = 1; bs === null; attempt++) {
        const candidate = createBotSession(
          h,
          acc.id,
          opts.lang === undefined ? {} : { lang: opts.lang },
        );
        try {
          await enterWorld(candidate, {
            account: acc.account,
            character: acc.character,
          });
          bs = candidate;
        } catch (err) {
          candidate.dispose();
          if (attempt >= 3) throw err;
          console.error(
            `login de ${acc.account} falló (${(err as Error).message.split("\n")[0]}); reintento en 6 s`,
          );
          await sleep(h, 6000);
        }
      }
      bots.push(bs);
      if (opts.heroes !== false) h.transport.send(acc.id, "YHQE1");
    }
  } catch (err) {
    await h.close();
    throw err;
  }
  const [a, b, c] = bots as [BotSession, BotSession, BotSession];
  return { h, a, b, c, all: bots, seq: new Map() };
}

/** Deja el mundo como estaba y cierra. Nunca lanza (se llama desde `finally`). */
export async function closeTeam(t: Team): Promise<void> {
  for (const bs of t.all) {
    try {
      t.h.transport.send(bs.id, "PV");
    } catch {
      // sin enlace
    }
  }
  try {
    sendBM(t.a, ".resetmaitre");
    await sleep(t.h, 400);
  } catch {
    // ya cerrada
  }
  for (const bs of t.all) {
    try {
      await resetCharacter(bs, { admin: t.a });
    } catch (err) {
      console.error(`resetCharacter ${bs.id}: ${(err as Error).message}`);
    }
  }
  for (const bs of t.all) bs.do({ type: "disconnect" });
  await t.h.close();
}

export function send(t: Team, bs: BotSession, line: string): void {
  t.h.transport.send(bs.id, line);
}

/** Chat nativo `BM*|<texto>|` (comandos `.xxx`). */
export function sendBM(bs: BotSession, text: string): void {
  bs.harness.transport.send(bs.id, `BM*|${text}|`);
}

export function entries(
  t: Team | BotHarness,
  since: number,
  sessions?: readonly BotSession[],
  dir?: "in" | "out",
): LineEntry[] {
  const h = "h" in t ? t.h : t;
  const ids =
    sessions === undefined ? null : new Set(sessions.map((s) => s.id));
  return h.log.entries.filter(
    (e): e is LineEntry =>
      e.seq >= since &&
      e.kind === "line" &&
      (ids === null || ids.has(e.sessionId)) &&
      (dir === undefined || e.dir === dir),
  );
}

/** Espera una línea (entrada o salida) de `bs` que cumpla `re` desde `since`. */
export function waitLine(
  bs: BotSession,
  re: RegExp,
  since: number,
  dir: "in" | "out" = "in",
  timeoutMs = 5000,
): Promise<LineEntry> {
  const ok = (e: LogEntry): e is LineEntry =>
    e.kind === "line" &&
    e.sessionId === bs.id &&
    e.dir === dir &&
    e.seq >= since &&
    re.test(e.line);
  return new Promise((res, rej) => {
    const hit = bs.log.entries.find(ok);
    if (hit !== undefined) return res(hit);
    const timer = bs.clock.setTimeout(() => {
      off();
      rej(new Error(`waitLine(${re}) timeout en ${bs.id}`));
    }, timeoutMs);
    const off = bs.log.subscribe((e) => {
      if (!ok(e)) return;
      bs.clock.clearTimeout(timer);
      off();
      res(e);
    });
  });
}

export interface YhtReply {
  raw: string;
  json: Record<string, unknown>;
  /** Milisegundos hasta la respuesta. */
  ms: number;
}

/**
 * Manda `YHT|<uuid>|<rest>` y espera `YHT|<uuid>|{json}`. `null` si no responde en `timeoutMs`
 * (por ejemplo `read` a menos de 400 ms de la anterior).
 */
export async function yht(
  t: Team,
  bs: BotSession,
  rest: string,
  opts: { uuid?: string; timeoutMs?: number } = {},
): Promise<YhtReply | null> {
  const uuid = opts.uuid ?? randomUUID();
  const since = bs.mark();
  const t0 = t.h.clock.now();
  send(t, bs, `YHT|${uuid}|${rest}`);
  try {
    const e = await waitLine(
      bs,
      new RegExp(`^YHT\\|${uuid}\\|`),
      since,
      "in",
      opts.timeoutMs ?? 3000,
    );
    const body = e.line.slice(4 + 36 + 1);
    return {
      raw: e.line,
      json: JSON.parse(body) as Record<string, unknown>,
      ms: t.h.clock.now() - t0,
    };
  } catch {
    return null;
  }
}

/** Siguiente `seq` de acción por conexión. */
export function nextSeq(t: Team, bs: BotSession): number {
  const n = (t.seq.get(bs.id) ?? 0) + 1;
  t.seq.set(bs.id, n);
  return n;
}

/** Acción `YHT` con `seq` creciente por conexión y cada argumento con `encodeURIComponent`. */
export function yhtAction(
  t: Team,
  bs: BotSession,
  action: string,
  args: readonly string[],
  opts: { seq?: number; uuid?: string; timeoutMs?: number } = {},
): Promise<YhtReply | null> {
  const seq = opts.seq ?? nextSeq(t, bs);
  const tail = args.map((a) => `|${encodeURIComponent(a)}`).join("");
  return yht(t, bs, `${action}|${seq}${tail}`, opts);
}

/** Lectura espaciada (el servidor ignora la segunda a menos de 400 ms). */
export async function read(t: Team, bs: BotSession): Promise<YhtReply | null> {
  await sleep(t.h, 450);
  return yht(t, bs, "read");
}

/** `TP` por la consola de la principal y espera al mapa y a la celda del objetivo. */
export async function tp(
  t: Team,
  target: BotSession,
  mapId: number,
  cellId: number,
): Promise<void> {
  const name = target.state.character?.name ?? "";
  const sameMap = target.state.map?.id === mapId;
  await admin(t.a, `TP ${mapId} ${cellId} ${name}`, { quietMs: 300 });
  if (!sameMap) {
    await target.waitForState((s) => s.map?.id === mapId && s.map.loaded, {
      timeoutMs: 10_000,
    });
  }
  // Con `cellId < 0` el servidor elige una celda libre al azar.
  await target.waitForState(
    (s) => {
      const cell = s.actors.get(ownId(target))?.cell;
      return cellId >= 0 ? cell === cellId : cell !== undefined;
    },
    { timeoutMs: 10_000 },
  );
}

/** Vuelca un tramo del log (sesiones dadas) a C9 anonimizado, sin la consola de admin. */
export function dump(
  t: Team | BotHarness,
  since: number,
  sessions: readonly BotSession[] | undefined,
  rel: string,
  opts: { filter?: (e: LineEntry) => boolean; keepAdmin?: boolean } = {},
): { file: string; lines: number; inLines: number } {
  const sel = entries(t, since, sessions).filter(
    (e) =>
      (opts.keepAdmin === true ||
        !(
          (e.dir === "out" && e.line.startsWith("BA")) ||
          (e.dir === "in" && e.line.startsWith("BAT"))
        )) &&
      (opts.filter === undefined || opts.filter(e)),
  );
  const t0 = sel[0]?.t ?? 0;
  const text = sel
    .map((e) =>
      serializeRecord(
        anonymizeRecord(
          {
            t: Math.max(0, Math.round(e.t - t0)),
            dir: e.dir,
            s: e.sessionId,
            ch: e.role ?? "game",
            line: e.line,
          },
          ["dctest"],
        ),
      ),
    )
    .join("\n");
  const file = resolve(FIXTURES, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${text}\n`);
  return {
    file: rel,
    lines: sel.length,
    inLines: sel.filter((e) => e.dir === "in").length,
  };
}
