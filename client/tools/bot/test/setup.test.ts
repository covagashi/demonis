import { createFakeClock, type FakeClock } from "@dc/game-core";
import { afterEach, describe, expect, it } from "vitest";

import {
  formatSetupTable,
  runSetup,
  type SetupDeps,
  TEST_CHARACTERS,
} from "../src/flows/setup";
import type { FakeAccount } from "./fakeServer";
import { closeRigs, drive, rig } from "./rig";

afterEach(closeRigs);

/** Arnés con reloj falso: los plazos del MJ mudo no consumen tiempo real. */
const clocks = new WeakMap<object, FakeClock>();
function fakeRig(opts: Parameters<typeof rig>[0] = {}) {
  const clock = createFakeClock(0);
  const r = rig({ ...opts, clock });
  clocks.set(r, clock);
  return r;
}
const run = (
  r: ReturnType<typeof rig>,
  mode: Parameters<typeof runSetup>[0],
  d: SetupDeps,
) => drive(clocks.get(r) as FakeClock, runSetup(mode, d));

const emptyAccounts = (): Record<string, FakeAccount> =>
  Object.fromEntries(
    TEST_CHARACTERS.map(({ account }) => [
      account,
      { password: "dctest", gm: account === "dctest1", characters: [] },
    ]),
  );

function deps(
  r: ReturnType<typeof rig>,
  over: Partial<SetupDeps> & { restarts?: { n: number } } = {},
) {
  const out: string[] = [];
  const counters = { sql: 0, restarts: over.restarts ?? { n: 0 } };
  const full: SetupDeps = {
    harness: r.harness,
    applySql: async () => {
      counters.sql++;
    },
    restartGame: async () => {
      counters.restarts.n++;
      r.server.setGmActive(true);
    },
    out: (l) => out.push(l),
    err: (l) => out.push(l),
    ...over,
  };
  return { full, out, counters };
}

const created = (r: ReturnType<typeof rig>) =>
  r.server.received.filter((x) => x.line.startsWith("AA")).map((x) => x.line);

describe("runSetup", () => {
  it("setup creates the missing characters of the 9 accounts and ends with OK setup", async () => {
    const r = fakeRig({ accounts: emptyAccounts() });
    const { full, out, counters } = deps(r);
    const code = await run(r, "auto", full);
    expect(code).toBe(0);
    expect(counters.sql).toBe(2);
    expect(counters.restarts.n).toBe(0);
    expect(created(r)).toEqual(
      TEST_CHARACTERS.map(({ name }) => `AA${name}|8|0|-1|-1|-1`),
    );
    expect(out[0]).toBe("cuenta | personaje | id | AlK | MJ en game");
    expect(out).toHaveLength(11);
    expect(out[1]).toMatch(/^dctest1 \| Dcuno \| \d+ \| 1 \| sí$/);
    expect(out[2]).toMatch(/^dctest2 \| Dcdos \| \d+ \| 0 \| -$/);
    expect(out.at(-1)).toBe("OK setup");
    // Una sola sesión, un login por cuenta más la comprobación del MJ.
    expect(r.server.logins).toBe(10);
  });

  it("setup run twice creates nothing the second time and reports GM as sí", async () => {
    const r = fakeRig({ accounts: emptyAccounts() });
    await run(r, "auto", deps(r).full);
    const before = created(r).length;
    const second = deps(r);
    const code = await run(r, "auto", second.full);
    expect(code).toBe(0);
    expect(created(r)).toHaveLength(before);
    expect(second.out[1]).toMatch(/^dctest1 \| Dcuno \| \d+ \| 1 \| sí$/);
    expect(second.out.at(-1)).toBe("OK setup");
  });

  it("setup with restart never prints MJ PENDIENTE and exits 1 when the game is mute", async () => {
    const r = fakeRig({ accounts: emptyAccounts(), gmActiveInGame: false });
    const { full, out, counters } = deps(r);
    const code = await run(r, "never", full);
    expect(code).toBe(1);
    expect(out).toContain("MJ PENDIENTE: reinicia demonis-game");
    expect(out).not.toContain("OK setup");
    expect(counters.restarts.n).toBe(0);
    expect(out.find((l) => l.startsWith("dctest1"))).toMatch(/\| no$/);
  });

  it("setup with restart auto restarts the game once when the GM is not active", async () => {
    const r = fakeRig({ accounts: emptyAccounts(), gmActiveInGame: false });
    const { full, out, counters } = deps(r);
    const code = await run(r, "auto", full);
    expect(code).toBe(0);
    expect(counters.restarts.n).toBe(1);
    expect(out.at(-1)).toBe("OK setup");
  });

  it("setup with restart auto still fails if the game stays mute after restarting", async () => {
    const r = fakeRig({ accounts: emptyAccounts(), gmActiveInGame: false });
    const { full, out, counters } = deps(r, {
      restartGame: async () => {
        counters.restarts.n++;
      },
    });
    const code = await run(r, "auto", full);
    expect(code).toBe(1);
    expect(counters.restarts.n).toBe(1);
    expect(out.join("\n")).toContain("MJ PENDIENTE");
  });

  it("setup with restart always restarts even when the GM is active", async () => {
    const r = fakeRig({ accounts: emptyAccounts() });
    const { full, counters } = deps(r);
    expect(await run(r, "always", full)).toBe(0);
    expect(counters.restarts.n).toBe(1);
  });

  it("setup fails with the character name when the server answers AAEa", async () => {
    const accounts = emptyAccounts();
    // Otro personaje ya se llama Dcuno: el game contesta AAEa al crearlo.
    (accounts.dctest3 as FakeAccount).characters.push({ id: 5, name: "Dcuno" });
    const r = fakeRig({ accounts });
    const error = await run(r, "auto", deps(r).full).catch((e: unknown) => e);
    expect((error as Error).message).toContain("Dcuno");
    expect((error as Error).message).toContain("AAEa");
  });

  it("setup propagates a failing SQL step", async () => {
    const r = fakeRig({ accounts: emptyAccounts() });
    const error = await runSetup(
      "auto",
      deps(r, {
        applySql: async () => {
          throw new Error("db-apply falló");
        },
      }).full,
    ).catch((e: unknown) => e);
    expect((error as Error).message).toBe("db-apply falló");
    expect(r.server.received).toEqual([]);
  });

  it("formatSetupTable prints sí, no and - for the GM column", () => {
    const lines = formatSetupTable([
      { account: "dctest1", name: "Dcuno", id: 1, alk: 1, gmInGame: true },
      { account: "dctest2", name: "Dcdos", id: 2, alk: 0, gmInGame: null },
      { account: "dctest3", name: "Dctres", id: 3, alk: 0, gmInGame: false },
    ]);
    expect(lines).toEqual([
      "cuenta | personaje | id | AlK | MJ en game",
      "dctest1 | Dcuno | 1 | 1 | sí",
      "dctest2 | Dcdos | 2 | 0 | -",
      "dctest3 | Dctres | 3 | 0 | no",
    ]);
  });
});
