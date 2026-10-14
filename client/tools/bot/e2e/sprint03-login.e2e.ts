/**
 * E2E del sprint 03 contra Demonis REAL en docker. PENDIENTE-SERVIDOR: necesitan el servidor
 * levantado (`cd ../Demonis && docker compose up -d`) y las cuentas `dctest1`..`dctest8`
 * (`pnpm db:test-accounts`, sprint 01). Proyecto Vitest `e2e` (`pnpm test:e2e -- sprint03`);
 * `pnpm check` no los ejecuta. Sin `sleep` fijos: todo con `waitFor*`.
 *
 * Ejecutar uno solo cada vez y no a la vez que Flash, un proxy u otro bot: comparten IP y la
 * cola antiflood es por proceso.
 */

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { lintRecord, parseRecord } from "@dc/protocol";
import { afterEach, describe, expect, it } from "vitest";

import { RawLoginError, rawLogin } from "../src/flows/rawLogin";
import { type BotHarness, createBotHarness } from "../src/harness";
import { waitForStatus } from "../src/waitFor";

const PASSWORD = "dctest";
const harnesses: BotHarness[] = [];
const dirs: string[] = [];

afterEach(async () => {
  for (const h of harnesses.splice(0)) await h.close();
  for (const dir of dirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

function newHarness(
  opts: Parameters<typeof createBotHarness>[0] = {},
): BotHarness {
  const h = createBotHarness(opts);
  harnesses.push(h);
  return h;
}

describe("sprint03", () => {
  it("sprint03: raw login reaches the character list", async () => {
    const h = newHarness();
    const result = await rawLogin(h, "h1", {
      account: "dctest1",
      password: PASSWORD,
    });
    // `char.list` (characters, quizá vacía) o `char.selected` (rejoin).
    expect(Array.isArray(result.characters)).toBe(true);
    if (result.rejoin) expect(result.characters).toEqual([]);
    expect(result.serverId).toBeGreaterThan(0);
    expect(result.game.port).toBeGreaterThan(0);
  });

  it("sprint03: two parallel logins are spaced by the connect queue", async () => {
    const h = newHarness();
    await Promise.all([
      rawLogin(h, "h1", { account: "dctest1", password: PASSWORD }),
      rawLogin(h, "h2", { account: "dctest2", password: PASSWORD }),
    ]);
    const starts = (role: "login" | "game"): number[] =>
      h.log.entries
        .filter(
          (e) =>
            e.kind === "status" && e.status === "connecting" && e.role === role,
        )
        .map((e) => e.t)
        .sort((a, b) => a - b);
    for (const role of ["login", "game"] as const) {
      const t = starts(role);
      expect(t, role).toHaveLength(2);
      // 750 ms de la cola, con 5 ms de redondeo de `Date.now()`.
      expect((t[1] as number) - (t[0] as number), role).toBeGreaterThanOrEqual(
        745,
      );
    }
  });

  it("sprint03: wrong password ends with AlEf", async () => {
    const h = newHarness();
    const error = await rawLogin(h, "h3", {
      account: "dctest3",
      password: "malamala",
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RawLoginError);
    expect((error as RawLoginError).code).toBe("f");
    await waitForStatus(h.log, "h3", "closed", { since: 0 });
  });

  it("sprint03: recorded session passes C9 lint", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dc-e2e-"));
    dirs.push(dir);
    const recordPath = join(dir, "login.jsonl");
    const h = newHarness({ recordPath, password: PASSWORD });
    await rawLogin(h, "h1", { account: "dctest1", password: PASSWORD });
    await h.close();
    const lines = (await readFile(recordPath, "utf8"))
      .split("\n")
      .filter(Boolean);
    expect(lines.length).toBeGreaterThan(10);
    for (const line of lines) {
      expect(lintRecord(parseRecord(line)), line).toEqual([]);
    }
    const records = lines.map((l) => parseRecord(l));
    // La contraseña no aparece en claro ni como `dctest` suelto en ninguna línea enviada.
    expect(records.some((r) => r.dir === "out" && r.line === PASSWORD)).toBe(
      false,
    );
    expect(lines.join("\n")).not.toContain(`"${PASSWORD}"`);
    expect(records.some((r) => r.line.startsWith("#1<REDACTED>"))).toBe(true);
  });
});
