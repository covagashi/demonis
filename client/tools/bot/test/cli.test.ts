import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createReplayTransport, systemClock } from "@dc/game-core";
import { type FixtureRecord, serializeRecord } from "@dc/protocol";
import { afterEach, describe, expect, it } from "vitest";

import { type CliIo, resolvePassword, runCli } from "../src/cli";
import { type BotHarness, createBotHarness } from "../src/harness";
import { type SyntheticOptions, syntheticLogin } from "./synthetic";

const dirs: string[] = [];
const harnesses: BotHarness[] = [];

afterEach(async () => {
  for (const dir of dirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
  for (const h of harnesses.splice(0)) await h.close();
});

async function writeFixture(records: FixtureRecord[]): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "dc-cli-"));
  dirs.push(dir);
  const path = join(dir, "session.jsonl");
  await writeFile(path, `${records.map(serializeRecord).join("\n")}\n`, "utf8");
  return path;
}

function makeIo(
  env: Record<string, string> = {},
  synthetic: SyntheticOptions | null = {},
  captured: { passwords: string[] } = { passwords: [] },
) {
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = {
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    env,
    createHarness: (opts) => {
      captured.passwords.push(opts.password ?? "");
      const replay = createReplayTransport(
        synthetic === null ? [] : syntheticLogin(synthetic),
        { clock: systemClock, speed: 0, gate: true, gateTimeoutMs: 3000 },
      );
      const h = createBotHarness({ transport: replay });
      harnesses.push(h);
      return h;
    },
  };
  return { io, out, err, captured };
}

describe("cli login", () => {
  it("cli login prints OK with gm, server and character count", async () => {
    const { io, out, err, captured } = makeIo();
    const code = await runCli(["login", "--account", "dctest1"], io);
    expect(out).toEqual(["OK login dctest1 gm=1 server=2 characters=1"]);
    expect(err).toEqual([]);
    expect(code).toBe(0);
    // Contraseña por defecto de las cuentas de test, y nunca impresa.
    expect(captured.passwords).toEqual(["dctest"]);
    expect([...out, ...err].join("\n")).not.toContain("dctest\n");
  });

  it("cli login prints ERROR with the server code and exits 1", async () => {
    const { io, out, err } = makeIo({}, { verdict: "AlEf" });
    const code = await runCli(
      ["login", "--account", "dctest3", "--password", "malamala"],
      io,
    );
    expect(out).toEqual(["ERROR f"]);
    expect(err).toEqual([]);
    expect(code).toBe(1);
  });

  it("cli login exits 2 on usage and network errors without leaking the password", async () => {
    const usage = makeIo();
    expect(await runCli(["login"], usage.io)).toBe(2);
    expect(usage.err.join("\n")).toContain("falta --account");
    expect(await runCli(["login", "--account", "otra"], usage.io)).toBe(2);
    expect(usage.err.join("\n")).toContain("falta la contraseña");
    expect(
      await runCli(
        ["login", "--account", "x", "--password", "p", "--server", "dos"],
        usage.io,
      ),
    ).toBe(2);
    expect(
      await runCli(["login", "--account", "x", "--bogus", "1"], usage.io),
    ).toBe(2);
    expect(
      await runCli(
        ["login", "--account", "x", "--login", "sinpuerto"],
        usage.io,
      ),
    ).toBe(2);
    expect(await runCli(["nada"], usage.io)).toBe(2);
    expect(await runCli([], usage.io)).toBe(2);

    // Red: la sesión no existe en la réplica, `open` rechaza `refused`.
    const net = makeIo({}, null);
    const code = await runCli(
      ["login", "--account", "x", "--password", "pwsecreta"],
      net.io,
    );
    expect(code).toBe(2);
    expect(net.err.join("\n")).toContain("error: refused");
    expect([...net.out, ...net.err].join("\n")).not.toContain("pwsecreta");
  });

  it("cli password resolution: flag, env, then the dctest default", () => {
    expect(
      resolvePassword("dctest2", "flag", { DC_TEST_PASSWORD: "env" }),
    ).toBe("flag");
    expect(
      resolvePassword("dctest2", undefined, { DC_TEST_PASSWORD: "env" }),
    ).toBe("env");
    expect(resolvePassword("dctest2", undefined, {})).toBe("dctest");
    expect(() => resolvePassword("dctest10", undefined, {})).toThrow();
    expect(() => resolvePassword("alguien", undefined, {})).toThrow();
  });
});

describe("cli replay", () => {
  it("cli replay reproduces both channels and ends with OK malformed=0", async () => {
    const path = await writeFixture(syntheticLogin());
    const { io, out, err } = makeIo();
    const code = await runCli(["replay", path], io);
    expect(err).toEqual([]);
    expect(code).toBe(0);
    expect(out.at(-1)).toBe("OK 13 lines unknown=0 malformed=0");
    expect(out).toHaveLength(14);
    expect(out[0]).toBe("10 login.hello HCa");
    expect(out).toContain("60 login.queue Af0");
    // Trozo del game tras el cambio de canal.
    expect(out.some((l) => /^\d+ game\.hello HG$/.test(l))).toBe(true);
    expect(out.some((l) => /^\d+ char\.list ALK$/.test(l))).toBe(true);
  });

  it("cli replay counts unknown packets and exits 1 on malformed ones", async () => {
    const records = syntheticLogin();
    records.push(
      { t: 900, dir: "in", s: "h1", ch: "game", line: "ZZZnadie" },
      { t: 910, dir: "in", s: "h1", ch: "game", line: "HC" },
    );
    const path = await writeFixture(records);
    const { io, out } = makeIo();
    const code = await runCli(["replay", path], io);
    expect(out.at(-1)).toBe("OK 15 lines unknown=1 malformed=1");
    expect(code).toBe(1);
  });

  it("cli replay selects the session and rejects bad input", async () => {
    const path = await writeFixture(syntheticLogin({ session: "h2" }));
    const ok = makeIo();
    expect(await runCli(["replay", path, "--session", "h2"], ok.io)).toBe(0);
    const missing = makeIo();
    expect(await runCli(["replay", path], missing.io)).toBe(2); // h1 no tiene registros
    expect(missing.err.join("\n")).toContain("sesión h1");
    expect(await runCli(["replay", path, "--session", "x"], missing.io)).toBe(
      2,
    );
    expect(await runCli(["replay"], missing.io)).toBe(2);
    expect(
      await runCli(["replay", join(tmpdir(), "no-existe.jsonl")], missing.io),
    ).toBe(2);
    const bad = join(await writeFixtureDir(), "bad.jsonl");
    await writeFile(bad, '{"t":1}\n', "utf8");
    expect(await runCli(["replay", bad], missing.io)).toBe(2);
    expect(missing.err.join("\n")).toContain("línea 1");
  });
});

async function writeFixtureDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "dc-cli-"));
  dirs.push(dir);
  return dir;
}
