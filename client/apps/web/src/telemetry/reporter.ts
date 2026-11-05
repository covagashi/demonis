/**
 * Informes del cliente web a la pasarela (sprint 41, T2). Junta los eventos en lotes, les pone el
 * contexto (versión, navegador, sistema, mapa, cuenta y personaje) y el rastro de lo último que
 * pasó, y los manda a `POST /report` (`../../../../docs/telemetria.md`).
 *
 * Límites por pestaña: `maxEvents` en total y `maxPerFingerprint` por huella (tipo más mensaje sin
 * números). Las repeticiones de una huella ya agotada se cuentan y viajan en `count` con la
 * siguiente que se mande, si cabe. Nunca se manda el contenido de un paquete saliente ni texto del
 * chat: los eventos los construye el propio cliente.
 */

import type { Clock } from "@dc/game-core";

import type {
  TelemetryApi,
  TelemetryContext,
  TelemetryEvent,
} from "../../../desktop/src/preload/api";

export interface ReporterOptions {
  /** Manda un lote ya serializado; `final` en `pagehide` (usar `sendBeacon`). */
  send(body: string, final: boolean): void;
  clock: Clock;
  version: string;
  browser: string;
  os: string;
  /** Id de la pestaña (`[a-zA-Z0-9_-]{4,64}`). */
  sid: string;
  maxEvents?: number;
  maxPerFingerprint?: number;
  /** Espera antes de mandar un lote (ms). Un `error` sale antes, a los 1000 ms. */
  flushMs?: number;
  maxBreadcrumbs?: number;
  /** Ruta de la página sin consulta ni fragmento. */
  path?: () => string;
}

export interface Reporter extends TelemetryApi {
  flush(final?: boolean): void;
  /** Eventos mandados y descartados (pruebas y `window.__dcTelemetry`). */
  stats(): { sent: number; suppressed: number; pending: number };
}

const DEFAULTS = {
  maxEvents: 100,
  maxPerFingerprint: 5,
  flushMs: 5000,
  maxBreadcrumbs: 20,
};
const ERROR_FLUSH_MS = 1000;
const MAX_TEXT = 2000;

/** Huella: tipo y mensaje sin números, ids ni rutas de assets con hash. */
export function fingerprint(e: TelemetryEvent): string {
  const msg = (e.msg ?? "")
    .replace(/[0-9a-f]{8,}/gi, "#")
    .replace(/\d+/g, "#")
    .slice(0, 200);
  return `${e.kind}|${msg}`;
}

export function createReporter(opts: ReporterOptions): Reporter {
  const maxEvents = opts.maxEvents ?? DEFAULTS.maxEvents;
  const maxPerFp = opts.maxPerFingerprint ?? DEFAULTS.maxPerFingerprint;
  const flushMs = opts.flushMs ?? DEFAULTS.flushMs;
  const maxCrumbs = opts.maxBreadcrumbs ?? DEFAULTS.maxBreadcrumbs;
  let context: TelemetryContext = {};
  const crumbs: string[] = [];
  const queue: Record<string, unknown>[] = [];
  const perFp = new Map<string, { sent: number; extra: number }>();
  let sent = 0;
  let suppressed = 0;
  let timer: ReturnType<Clock["setTimeout"]> | null = null;
  let timerAt = Number.POSITIVE_INFINITY;

  function schedule(delay: number): void {
    const at = opts.clock.now() + delay;
    if (timer !== null && timerAt <= at) return;
    if (timer !== null) opts.clock.clearTimeout(timer);
    timerAt = at;
    timer = opts.clock.setTimeout(() => {
      timer = null;
      timerAt = Number.POSITIVE_INFINITY;
      flush(false);
    }, delay);
  }

  function flush(final = false): void {
    if (queue.length === 0) return;
    const events = queue.splice(0, queue.length);
    opts.send(JSON.stringify({ sid: opts.sid, events }), final);
  }

  function report(e: TelemetryEvent): void {
    const fp = fingerprint(e);
    const seen = perFp.get(fp) ?? { sent: 0, extra: 0 };
    perFp.set(fp, seen);
    if (sent >= maxEvents || seen.sent >= maxPerFp) {
      seen.extra += 1;
      suppressed += 1;
      return;
    }
    seen.sent += 1;
    sent += 1;
    const count = 1 + seen.extra;
    seen.extra = 0;
    const level = e.level ?? "error";
    queue.push(
      compact({
        kind: e.kind,
        level,
        msg: e.msg?.slice(0, MAX_TEXT),
        stack: e.stack?.slice(0, MAX_TEXT * 2),
        count: count > 1 ? count : undefined,
        at: new Date(opts.clock.now()).toISOString(),
        version: opts.version,
        browser: opts.browser,
        os: opts.os,
        url: opts.path?.(),
        ...context,
        breadcrumbs: crumbs.length === 0 ? undefined : [...crumbs],
        data: e.data,
      }),
    );
    schedule(level === "error" ? ERROR_FLUSH_MS : flushMs);
  }

  return {
    report,
    breadcrumb(text) {
      const at = new Date(opts.clock.now()).toISOString().slice(11, 23);
      crumbs.push(`${at} ${text.slice(0, 120)}`);
      if (crumbs.length > maxCrumbs) crumbs.shift();
    },
    setContext(ctx) {
      context = { ...context, ...ctx };
    },
    flush,
    stats: () => ({ sent, suppressed, pending: queue.length }),
  };
}

function compact(o: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (v !== undefined && v !== null) out[k] = v;
  }
  return out;
}

/** Familia y versión mayor del navegador, y el sistema, a partir del `userAgent`. */
export function describeAgent(ua: string): { browser: string; os: string } {
  const pick = (re: RegExp): string | null => re.exec(ua)?.[1] ?? null;
  let browser = "otro";
  const edge = pick(/Edg\/(\d+)/);
  const firefox = pick(/Firefox\/(\d+)/);
  const chrome = pick(/Chrome\/(\d+)/);
  const safari = pick(/Version\/(\d+)[.\d]* .*Safari\//);
  if (edge !== null) browser = `Edge ${edge}`;
  else if (firefox !== null) browser = `Firefox ${firefox}`;
  else if (chrome !== null) browser = `Chrome ${chrome}`;
  else if (safari !== null) browser = `Safari ${safari}`;
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad/.test(ua)
        ? "iOS"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /CrOS/.test(ua)
            ? "ChromeOS"
            : /Linux/.test(ua)
              ? "Linux"
              : "otro";
  return { browser, os };
}
