/**
 * PENDIENTE-USUARIO: máquina de fases sobre las capturas reales del sprint 01
 * (`fixtures/golden/{login/ok,login/bad-password,account/ticket-and-list,char/select-and-enter}.jsonl`).
 * Fallan con un mensaje claro mientras no existan. Proyecto Vitest `transport-golden`
 * (`pnpm test:golden`); `pnpm check` los excluye. Los mismos comportamientos los cubre
 * `reduce.test.ts` con sesiones sintéticas.
 */

import {
  DEFAULT_PARSE_CONTEXT,
  type FixtureRecord,
  parseRecord,
  parseServer,
} from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { feed, loginState } from "../helpers";

const raw = import.meta.glob("../../../../fixtures/golden/**/*.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** Líneas `in` de una captura, en orden. */
function inLines(suffix: string): string[] {
  const entry = Object.entries(raw).find(([path]) => path.endsWith(suffix));
  expect(
    entry,
    `falta fixtures/golden/${suffix} (captura del sprint 01)`,
  ).toBeDefined();
  return String((entry as [string, unknown])[1])
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l): FixtureRecord => parseRecord(l))
    .filter((r) => r.dir === "in")
    .map((r) => r.line);
}

const run = (state: SessionState, lines: readonly string[]) =>
  feed(reduce, state, lines);

describe("reduce over golden captures", () => {
  it("reduce: login/ok golden ends in serverPick with servers and isGm", () => {
    const lines = inLines("login/ok.jsonl");
    const ok = lines
      .map((l) => parseServer(l, DEFAULT_PARSE_CONTEXT))
      .find((p) => p.kind === "login.ok");
    expect(ok?.kind).toBe("login.ok");
    const state = run(loginState(), lines);
    expect(state.phase).toBe("serverPick");
    expect(state.account?.servers.length).toBeGreaterThan(0);
    expect(state.account?.isGm).toBe(ok?.kind === "login.ok" && ok.isGm);
  });

  it("reduce: login/bad-password golden stores AlEf", () => {
    const state = run(loginState(), inLines("login/bad-password.jsonl"));
    expect(state.account?.lastError?.code).toBe("f");
  });

  it("reduce: account/ticket-and-list golden ends in charPick", () => {
    const picking = run(loginState(), inLines("login/ok.jsonl"));
    const state = run(picking, inLines("account/ticket-and-list.jsonl"));
    expect(state.phase).toBe("charPick");
    expect(state.account?.characters).not.toBeNull();
  });

  it("reduce: char/select-and-enter golden ends in world with map loaded", () => {
    const picking = run(loginState(), inLines("login/ok.jsonl"));
    const charPick = run(picking, inLines("account/ticket-and-list.jsonl"));
    const state = run(charPick, inLines("char/select-and-enter.jsonl"));
    expect(state.phase).toBe("world");
    expect(state.map?.loaded).toBe(true);
    expect(state.character).not.toBeNull();
  });
});
