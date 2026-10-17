import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  type Clock,
  createFakeClock,
  createReplayTransport,
  systemClock,
} from "@dc/game-core";
import { lintRecord, parseRecord } from "@dc/protocol";
import { afterEach, describe, expect, it } from "vitest";

import { type CliIo, runCli } from "../src/cli";
import { enterWorld } from "../src/flows/enterWorld";
import { TEST_CHARACTERS } from "../src/flows/setup";
import { createBotHarness } from "../src/harness";
import { createBotSession } from "../src/session";
import {
  createFakeServer,
  type FakeAccount,
  type FakeServer,
} from "./fakeServer";
import { closeRigs, defaultAccounts, drive, rig } from "./rig";

const dirs: string[] = [];
afterEach(async () => {
  await closeRigs();
  for (const dir of dirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

/** E/S de la CLI sobre un Demonis falso (el arnés usa el servidor falso como transporte). */
function makeIo(
  server: FakeServer,
  over: Partial<CliIo> = {},
  clock: Clock = systemClock,
): { io: CliIo; out: string[]; err: string[]; passwords: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  const passwords: string[] = [];
  const io: CliIo = {
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    env: {},
    createHarness: (opts) => {
      passwords.push(opts.password ?? "");
      const h = createBotHarness({
        transport: server,
        clock,
        ...opts,
      });
      return h;
    },
    ...over,
  };
  return { io, out, err, passwords };
}

describe("cli enter", () => {
  it("cli enter prints OK with character, id, map and phase", async () => {
    const { server } = rig();
    const { io, out, err, passwords } = makeIo(server);
    const code = await runCli(["enter", "--account", "dctest1"], io);
    expect(out).toEqual([
      "OK enter dctest1 character=Dcuno(38) map=10298 phase=world",
    ]);
    expect(err).toEqual([]);
    expect(code).toBe(0);
    expect(passwords).toEqual(["dctest"]);
    // Al terminar desconecta: el personaje ya no está en el mundo.
    expect(server.online.size).toBe(0);
  });

  it("cli enter accepts a character by name or id, a server and --stay", async () => {
    const { server } = rig({
      accounts: {
        dctest1: {
          password: "dctest",
          characters: [
            { id: 1, name: "Uno" },
            { id: 2, name: "Dos" },
          ],
        },
      },
    });
    const byName = makeIo(server);
    expect(
      await runCli(
        [
          "enter",
          "--account",
          "dctest1",
          "--character",
          "dos",
          "--server",
          "2",
          "--stay",
          "20",
        ],
        byName.io,
      ),
    ).toBe(0);
    expect(byName.out).toEqual([
      "OK enter dctest1 character=Dos(2) map=10298 phase=world",
    ]);
    const byId = makeIo(server);
    await runCli(
      ["enter", "--account", "dctest1", "--character", "1"],
      byId.io,
    );
    expect(byId.out[0]).toContain("character=Uno(1)");
  });

  it("cli enter exits 2 with usage errors and flow errors without leaking the password", async () => {
    const { server } = rig();
    const noAccount = makeIo(server);
    expect(await runCli(["enter"], noAccount.io)).toBe(2);
    const badStay = makeIo(server);
    expect(
      await runCli(
        ["enter", "--account", "dctest1", "--stay", "-3"],
        badStay.io,
      ),
    ).toBe(2);
    const wrong = makeIo(server);
    const code = await runCli(
      ["enter", "--account", "dctest1", "--password", "malamala"],
      wrong.io,
    );
    expect(code).toBe(2);
    expect(wrong.err.join("\n")).toContain("error: enterWorld: sesión cerrada");
    expect([...wrong.out, ...wrong.err].join("\n")).not.toContain("malamala");
  });

  it("cli enter --record writes a scenario that passes the C9 lint and replays to the world", async () => {
    const { server } = rig();
    const dir = await mkdtemp(join(tmpdir(), "dc-enter-"));
    dirs.push(dir);
    const path = join(dir, "bot-enter.jsonl");
    const { io, out } = makeIo(server);
    expect(
      await runCli(["enter", "--account", "dctest1", "--record", path], io),
    ).toBe(0);
    expect(out[0]).toContain("OK enter dctest1");
    const lines = (await readFile(path, "utf8")).split("\n").filter(Boolean);
    const records = lines.map(parseRecord);
    for (const record of records) expect(lintRecord(record)).toEqual([]);
    const sent = records.filter((r) => r.dir === "out").map((r) => r.line);
    expect(sent.slice(0, 15).map((l) => l.replace(/^(#1).*/, "$1"))).toEqual([
      "1.43.7e|es",
      "dctest1",
      "#1",
      "Af",
      "Ax",
      "AX2",
      "AT1",
      "AV",
      "Ages",
      "AL",
      "AS38",
      "YSS1",
      "GC1",
      "GD",
      "GI",
    ]);
    // Grabar y reproducir: la sesión llega al mundo con ReplayTransport.
    const replay = createReplayTransport(records, {
      clock: systemClock,
      speed: 0,
      gate: true,
      gateTimeoutMs: 3000,
    });
    const h = createBotHarness({ transport: replay });
    try {
      const bs = createBotSession(h, "h1");
      const result = await enterWorld(bs, {
        account: "dctest1",
        password: "xxx",
        timeoutMs: 5000,
      });
      expect(result).toEqual({ characterId: 38, name: "Dcuno", mapId: 10298 });
    } finally {
      await h.close();
    }
  });

  it("cli enter --record replaces an existing file", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dc-enter-"));
    dirs.push(dir);
    const path = join(dir, "bot-enter.jsonl");
    for (let i = 0; i < 2; i++) {
      // Un servidor (y un arnés) nuevo por ejecución, como dos invocaciones de `pnpm bot`.
      const { server } = rig();
      const { io } = makeIo(server);
      await runCli(["enter", "--account", "dctest1", "--record", path], io);
    }
    const records = (await readFile(path, "utf8"))
      .split("\n")
      .filter(Boolean)
      .map(parseRecord);
    expect(records.filter((r) => r.line.startsWith("HC"))).toHaveLength(1);
  });
});

describe("cli admin", () => {
  it("cli admin prints one line per BAT", async () => {
    const { server } = rig();
    const { io, out, err } = makeIo(server);
    const code = await runCli(["admin", "WHO"], io);
    expect(code).toBe(0);
    expect(out).toEqual(["<u>Liste des joueurs en ligne :</u>", "dcuno"]);
    expect(err).toEqual([]);
  });

  it("cli admin exits 1 when the game does not answer", async () => {
    const clock = createFakeClock(0);
    const { server } = rig({ gmActiveInGame: false, clock });
    const { io, out, err } = makeIo(server, {}, clock);
    const code = await drive(clock, runCli(["admin", "WHO"], io));
    expect(code).toBe(1);
    expect(out).toEqual([]);
    expect(err.join("\n")).toContain("pnpm bot setup");
  }, 10_000);

  it("cli admin needs a command", async () => {
    const { server } = rig();
    const { io, err } = makeIo(server);
    expect(await runCli(["admin"], io)).toBe(2);
    expect(err.join("\n")).toContain("uso: bot admin");
  });
});

describe("cli reset", () => {
  it("cli reset prints OK reset and moves the character home", async () => {
    const { server, session } = rig();
    const bs = session("h2");
    await enterWorld(bs, { account: "dctest2", password: "dctest" });
    const { io, out } = makeIo(server);
    const code = await runCli(["reset", "--name", "Dcdos"], io);
    expect(code).toBe(0);
    expect(out).toEqual(["OK reset Dcdos"]);
    const sent = server.received
      .filter((r) => r.sessionId === "h8" && r.line.startsWith("BA"))
      .map((r) => r.line);
    expect(sent.at(-1)).toBe("BATP 10298 314 Dcdos");
  });

  it("cli reset takes a custom home with --map and --cell, both or none", async () => {
    const { server } = rig();
    const ok = makeIo(server);
    expect(
      await runCli(
        ["reset", "--name", "Dcdos", "--map", "7423", "--cell", "233"],
        ok.io,
      ),
    ).toBe(0);
    expect(server.received.some((r) => r.line === "BATP 7423 233 Dcdos")).toBe(
      true,
    );
    const half = makeIo(server);
    expect(
      await runCli(["reset", "--name", "Dcdos", "--map", "7423"], half.io),
    ).toBe(2);
  });
});

describe("cli setup", () => {
  const accounts = (): Record<string, FakeAccount> =>
    Object.fromEntries(
      TEST_CHARACTERS.map(({ account }) => [
        account,
        { password: "dctest", gm: account === "dctest1", characters: [] },
      ]),
    );

  it("cli setup prints the table and OK setup", async () => {
    const server = createFakeServer({ accounts: accounts() });
    let sql = 0;
    const { io, out } = makeIo(server, {
      applySql: async () => {
        sql++;
      },
    });
    const code = await runCli(["setup"], io);
    expect(code).toBe(0);
    expect(sql).toBe(2);
    expect(out[0]).toBe("cuenta | personaje | id | AlK | MJ en game");
    expect(out.at(-1)).toBe("OK setup");
  });

  it("cli setup rejects an unknown restart mode", async () => {
    const server = createFakeServer({ accounts: defaultAccounts() });
    const { io, err } = makeIo(server);
    expect(await runCli(["setup", "--restart-game", "mañana"], io)).toBe(2);
    expect(err.join("\n")).toContain("--restart-game");
  });

  it("cli setup with --restart-game never exits 1 and prints MJ PENDIENTE", async () => {
    const clock = createFakeClock(0);
    const server = createFakeServer({
      accounts: accounts(),
      gmActiveInGame: false,
    });
    const { io, out } = makeIo(
      server,
      { applySql: async () => undefined },
      clock,
    );
    const code = await drive(
      clock,
      runCli(["setup", "--restart-game", "never"], io),
    );
    expect(code).toBe(1);
    expect(out).toContain("MJ PENDIENTE: reinicia demonis-game");
  });
});
