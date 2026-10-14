/**
 * PENDIENTE-USUARIO: usan las capturas del sprint 01 (`fixtures/golden/login/ok.jsonl` y
 * `fixtures/golden/account/ticket-and-list.jsonl`); fallan mientras no existan. Proyecto
 * Vitest `transport-golden` (`pnpm test:golden`); `pnpm check` los excluye. La misma lógica la
 * cubren con un C9 sintético `rawLogin.test.ts` y `cli.test.ts`.
 *
 * El segundo test asume que ambas capturas son de la misma sesión y que juntas cubren el flujo
 * completo; si el contenido real difiere, ajustarlo al recibir los goldens.
 */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createReplayTransport, systemClock } from "@dc/game-core";
import { type FixtureRecord, parseRecord } from "@dc/protocol";
import { afterEach, describe, expect, it } from "vitest";

import { runCli } from "../src/cli";
import { rawLogin } from "../src/flows/rawLogin";
import { createBotHarness } from "../src/harness";

const raw = import.meta.glob("../../../fixtures/golden/**/*.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

function golden(suffix: string): string {
  const entry = Object.entries(raw).find(([path]) => path.endsWith(suffix));
  expect(
    entry,
    `falta fixtures/golden/${suffix} (captura del sprint 01)`,
  ).toBeDefined();
  return String((entry as [string, unknown])[1]);
}

function records(text: string): FixtureRecord[] {
  return text
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map(parseRecord);
}

const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

describe("bot over golden captures", () => {
  it("bot replay of fixtures/golden/login/ok.jsonl ends with malformed=0", async () => {
    const text = golden("login/ok.jsonl");
    const dir = await mkdtemp(join(tmpdir(), "dc-golden-"));
    dirs.push(dir);
    const path = join(dir, "ok.jsonl");
    await writeFile(path, text, "utf8");
    const firstSession = records(text)[0]?.s ?? "h1";
    const out: string[] = [];
    const code = await runCli(["replay", path, "--session", firstSession], {
      out: (l) => out.push(l),
      err: (l) => out.push(l),
      env: {},
    });
    expect(out.at(-1)).toMatch(/^OK \d+ lines unknown=\d+ malformed=0$/);
    expect(code).toBe(0);
  });

  it("rawLogin walks the golden login and ticket captures", async () => {
    const all = [
      ...records(golden("login/ok.jsonl")),
      ...records(golden("account/ticket-and-list.jsonl")),
    ];
    const sessionId = all[0]?.s ?? "h1";
    const replay = createReplayTransport(all, {
      clock: systemClock,
      speed: 0,
      gate: true,
      gateTimeoutMs: 3000,
    });
    const h = createBotHarness({ transport: replay });
    try {
      const result = await rawLogin(h, sessionId, {
        account: "dctest1",
        password: "dctest",
        timeoutMs: 3000,
      });
      expect(result.ticket).not.toBe("");
      expect(Array.isArray(result.characters)).toBe(true);
    } finally {
      await h.close();
    }
  });
});
