/**
 * Montaje común de los tests de los flujos del sprint 04: un arnés del bot sobre el Demonis
 * falso (`fakeServer.ts`) y un ayudante para avanzar el reloj falso mientras un flujo espera.
 */

import { type Clock, type FakeClock, systemClock } from "@dc/game-core";

import { type BotHarness, createBotHarness } from "../src/harness";
import { type BotSession, createBotSession } from "../src/session";
import {
  createFakeServer,
  type FakeAccount,
  type FakeServer,
  type FakeServerOptions,
} from "./fakeServer";

export const defaultAccounts = (): Record<string, FakeAccount> => ({
  dctest1: {
    password: "dctest",
    gm: true,
    characters: [{ id: 38, name: "Dcuno" }],
  },
  dctest2: {
    password: "dctest",
    characters: [{ id: 39, name: "Dcdos" }],
  },
});

export interface Rig {
  server: FakeServer;
  harness: BotHarness;
  clock: Clock;
  session(id: string): BotSession;
}

const open: BotHarness[] = [];

/** Cierra todos los arnés creados con `rig` (para `afterEach`). */
export async function closeRigs(): Promise<void> {
  for (const h of open.splice(0)) await h.close();
}

export function rig(
  opts: Partial<FakeServerOptions> & { clock?: Clock } = {},
): Rig {
  const { clock = systemClock, ...serverOpts } = opts;
  const server = createFakeServer({
    accounts: defaultAccounts(),
    ...serverOpts,
  });
  const harness = createBotHarness({ transport: server, clock });
  open.push(harness);
  return {
    server,
    harness,
    clock,
    session: (id) => createBotSession(harness, id),
  };
}

/** Cede el turno al bucle de eventos (las promesas del flujo avanzan). */
export const tick = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

/** Avanza el reloj falso a pasos mientras `promise` no se resuelva; devuelve su resultado. */
export async function drive<T>(
  clock: FakeClock,
  promise: Promise<T>,
  stepMs = 100,
): Promise<T> {
  let settled = false;
  const tracked = promise.finally(() => {
    settled = true;
  });
  tracked.catch(() => undefined);
  for (let i = 0; i < 200_000 && !settled; i++) {
    await tick();
    if (!settled) clock.advance(stepMs);
  }
  if (!settled) throw new Error("drive: el flujo no terminó");
  return tracked;
}
