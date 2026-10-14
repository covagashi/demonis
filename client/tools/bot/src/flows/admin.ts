/**
 * `admin`: manda un comando `BA<comando>` desde una sesión MJ en el mundo y recoge los
 * `BAT0|0||<texto>` que contesta el servidor (02-game/src/command/administration/AdminUser.java:81-96).
 * Sin grupo MJ activo en el game el servidor no contesta nada (GameClient.java:2210-2223): el
 * plazo vence con `[]` (sin `expect`) o con `AdminTimeoutError` (con `expect`).
 */

import { DEFAULT_PARSE_CONTEXT, parseServer } from "@dc/protocol";

import type { BotSession } from "../session";

export interface AdminOptions {
  /** Resuelve en cuanto un texto la cumple; rechaza al vencer con los textos recogidos. */
  expect?: RegExp;
  /** Plazo total (3000 ms por defecto). */
  timeoutMs?: number;
  /** Sin `expect`: silencio tras el último `BAT` que da por terminada la respuesta (300 ms). */
  quietMs?: number;
}

/** El comando no recibió la respuesta esperada; `texts` lleva lo que sí llegó. */
export class AdminTimeoutError extends Error {
  readonly texts: readonly string[];
  constructor(command: string, timeoutMs: number, texts: readonly string[]) {
    super(
      `admin(${command}): timeout (${timeoutMs} ms); textos recibidos: ${JSON.stringify(texts)}`,
    );
    this.name = "AdminTimeoutError";
    this.texts = texts;
  }
}

export function admin(
  bs: BotSession,
  command: string,
  opts: AdminOptions = {},
): Promise<string[]> {
  const timeoutMs = opts.timeoutMs ?? 3000;
  const quietMs = opts.quietMs ?? 300;
  const since = bs.mark();
  const sent = bs.do({ type: "adminCommand", command });
  if (!sent.ok) {
    return Promise.reject(
      new Error(`admin(${command}): rechazado (${sent.reason})`),
    );
  }
  return new Promise<string[]>((resolve, reject) => {
    const texts: string[] = [];
    let settled = false;
    let quiet: ReturnType<typeof bs.clock.setTimeout> | null = null;
    let overall: ReturnType<typeof bs.clock.setTimeout> | null = null;
    const finish = (action: () => void): void => {
      if (settled) return;
      settled = true;
      off();
      if (quiet !== null) bs.clock.clearTimeout(quiet);
      if (overall !== null) bs.clock.clearTimeout(overall);
      action();
    };
    const onEntry = (entry: (typeof bs.log.entries)[number]): void => {
      if (entry.sessionId !== bs.id || entry.seq < since) return;
      if (entry.kind === "status") {
        if (entry.status === "closed") {
          finish(() =>
            reject(
              new Error(
                `admin(${command}): el enlace se cerró (${entry.detail ?? "?"}); textos: ${JSON.stringify(texts)}`,
              ),
            ),
          );
        }
        return;
      }
      if (entry.dir !== "in") return;
      const packet = parseServer(entry.line, DEFAULT_PARSE_CONTEXT);
      if (packet.kind !== "basic.console") return;
      texts.push(packet.text);
      if (opts.expect !== undefined) {
        opts.expect.lastIndex = 0;
        if (opts.expect.test(packet.text)) finish(() => resolve([...texts]));
        return;
      }
      if (quiet !== null) bs.clock.clearTimeout(quiet);
      quiet = bs.clock.setTimeout(() => {
        finish(() => resolve([...texts]));
      }, quietMs);
    };
    const off = bs.log.subscribe(onEntry);
    overall = bs.clock.setTimeout(() => {
      finish(() => {
        if (opts.expect === undefined) resolve([...texts]);
        else reject(new AdminTimeoutError(command, timeoutMs, [...texts]));
      });
    }, timeoutMs);
    // Lo que ya llegó entre la marca y la suscripción.
    for (const entry of bs.log.entries) {
      if (settled) break;
      if (entry.seq >= since) onEntry(entry);
    }
  });
}
