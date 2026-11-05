/**
 * Captura de errores del navegador (sprint 41, T2): `error` y `unhandledrejection` de la ventana,
 * recursos que no cargan, pérdida del contexto WebGL y los `console.warn`/`console.error` (los
 * avisos del renderer y de `@dc/world` van por ahí). Todo pasa por `createReporter` y sale a
 * `<pasarela>/report`. Se instala antes de cargar el renderer, para ver también sus fallos de carga.
 */

import { systemClock } from "@dc/game-core";

import { createReporter, describeAgent, type Reporter } from "./reporter";

export interface TelemetryInstallOptions {
  /** URL de `POST /report`, o `null` para no instalar nada. */
  endpoint: string | null;
  version: string;
}

/** `ws://h:p` → `http://h:p/report`, `wss://h` → `https://h/report`. */
export function reportEndpoint(gateway: string): string {
  return `${gateway.replace(/^ws(s?):/, "http$1:").replace(/\/+$/, "")}/report`;
}

/**
 * Apagada con `PIPPOP_TELEMETRY=0` al construir y en las pruebas (`?replaySrc=` o `?test=1`), salvo
 * que la consulta lleve `telemetry=1`.
 */
export function telemetryEnabled(configured: boolean, search: string): boolean {
  const q = new URLSearchParams(search);
  if (q.get("telemetry") === "1") return true;
  if (!configured || q.get("telemetry") === "0") return false;
  return !q.has("replaySrc") && q.get("test") !== "1";
}

function randomSid(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return `t${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

function describeArg(a: unknown): string {
  if (typeof a === "string") return a;
  if (a instanceof Error) return `${a.name}: ${a.message}`;
  if (typeof a === "number" || typeof a === "boolean") return String(a);
  return typeof a;
}

export function installTelemetry(
  opts: TelemetryInstallOptions,
): Reporter | null {
  const endpoint = opts.endpoint;
  if (endpoint === null) return null;
  const agent = describeAgent(navigator.userAgent);
  const reporter = createReporter({
    sid: randomSid(),
    version: opts.version,
    browser: agent.browser,
    os: agent.os,
    clock: systemClock,
    path: () => window.location.pathname,
    send(body, final) {
      if (final && typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon(
          endpoint,
          new Blob([body], { type: "text/plain" }),
        );
        return;
      }
      void fetch(endpoint, {
        method: "POST",
        body,
        headers: { "Content-Type": "text/plain" },
        keepalive: true,
        credentials: "omit",
      }).catch(() => {});
    },
  });

  // Un fallo dentro del propio informe no debe volver a informarse.
  let inside = false;
  const safe = (fn: () => void): void => {
    if (inside) return;
    inside = true;
    try {
      fn();
    } catch {
      // nada: la telemetría nunca rompe el juego
    } finally {
      inside = false;
    }
  };

  window.addEventListener(
    "error",
    (e) => {
      safe(() => {
        const target = e.target;
        if (target !== window && target instanceof HTMLElement) {
          const src =
            (target as HTMLImageElement).currentSrc ||
            target.getAttribute("src") ||
            target.getAttribute("href") ||
            "";
          reporter.report({
            kind: "asset.loadError",
            level: "warn",
            msg: `${target.tagName.toLowerCase()} ${src.replace(/\?.*$/, "")}`,
          });
          return;
        }
        const err = (e as ErrorEvent).error as unknown;
        reporter.report({
          kind: "js.error",
          msg: (e as ErrorEvent).message,
          ...(err instanceof Error && err.stack !== undefined
            ? { stack: err.stack }
            : {}),
          data: {
            file: ((e as ErrorEvent).filename ?? "").replace(/^.*\//, ""),
            line: (e as ErrorEvent).lineno,
            col: (e as ErrorEvent).colno,
          },
        });
      });
    },
    true,
  );
  window.addEventListener("unhandledrejection", (e) => {
    safe(() => {
      const r = e.reason as unknown;
      reporter.report({
        kind: "js.unhandledRejection",
        msg: describeArg(r),
        ...(r instanceof Error && r.stack !== undefined
          ? { stack: r.stack }
          : {}),
      });
    });
  });
  window.addEventListener(
    "webglcontextlost",
    () =>
      safe(() =>
        reporter.report({
          kind: "render.contextLost",
          level: "warn",
          msg: "WebGL context lost",
        }),
      ),
    true,
  );
  for (const level of ["warn", "error"] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      original(...args);
      safe(() => {
        const err = args.find((a): a is Error => a instanceof Error);
        reporter.report({
          kind: `console.${level}`,
          level,
          msg: args.map(describeArg).join(" "),
          ...(err?.stack === undefined ? {} : { stack: err.stack }),
        });
      });
    };
  }
  window.addEventListener("pagehide", () => reporter.flush(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") reporter.flush(true);
  });
  return reporter;
}

declare global {
  interface Window {
    /** Contadores de la telemetría (sprint 41), para depurar desde la consola. */
    __dcTelemetry?: Reporter;
  }
}
