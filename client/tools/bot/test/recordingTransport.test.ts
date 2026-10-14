import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  createFakeClock,
  createReplayTransport,
  type Endpoint,
  systemClock,
} from "@dc/game-core";
import { type FixtureRecord, lintRecord, parseRecord } from "@dc/protocol";
import { afterEach, describe, expect, it } from "vitest";

import { createBotHarness } from "../src/harness";
import { createRecordingTransport } from "../src/recordingTransport";
import { KEY, syntheticLogin } from "./synthetic";

const login: Endpoint = { host: "127.0.0.1", port: 1135, role: "login" };
const dirs: string[] = [];

afterEach(async () => {
  for (const dir of dirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

describe("recording transport", () => {
  it("recording splits credentials into two out records", async () => {
    const clock = createFakeClock(1_000);
    const inner = createReplayTransport(syntheticLogin(), {
      clock,
      speed: 0,
    });
    const sunk: FixtureRecord[] = [];
    const rec = createRecordingTransport(inner, {
      clock,
      sink: (r) => sunk.push(r),
    });
    const opened = rec.open("h1", login);
    clock.advance(0);
    await opened;
    clock.advance(25);
    rec.send("h1", "dctest1\n#1abcdef");
    rec.send("h1", "Af");

    const outs = rec.log.entries.filter(
      (e) => e.kind === "line" && e.dir === "out",
    );
    expect(outs.map((e) => (e.kind === "line" ? e.line : ""))).toEqual([
      "dctest1",
      "#1abcdef",
      "Af",
    ]);
    // `t` relativo al inicio del registro, `seq` creciente, rol del último `open`.
    expect(outs.every((e) => e.t === 25 && e.sessionId === "h1")).toBe(true);
    expect(outs.every((e) => e.role === "login")).toBe(true);
    const seqs = rec.log.entries.map((e) => e.seq);
    expect(seqs).toEqual(seqs.map((_, i) => i));
    expect(rec.log.mark()).toBe(rec.log.entries.length);

    // El sink recibe solo líneas (no estados), ya como FixtureRecord con ch = rol.
    expect(sunk.filter((r) => r.dir === "out")).toEqual([
      { t: 25, dir: "out", s: "h1", ch: "login", line: "dctest1" },
      { t: 25, dir: "out", s: "h1", ch: "login", line: "#1abcdef" },
      { t: 25, dir: "out", s: "h1", ch: "login", line: "Af" },
    ]);
    expect(sunk.some((r) => r.line === `HC${KEY}`)).toBe(true);
    const statuses = rec.log.entries.filter((e) => e.kind === "status");
    expect(statuses.map((e) => (e.kind === "status" ? e.status : ""))).toEqual([
      "connecting",
      "open",
    ]);
  });

  it("recording rejects an invalid line without logging it", async () => {
    const clock = createFakeClock(0);
    const rec = createRecordingTransport(
      createReplayTransport(syntheticLogin(), { clock, speed: 0 }),
      { clock },
    );
    expect(() => rec.send("h1", "a\0b")).toThrow(RangeError);
    expect(() => rec.send("h1", "")).toThrow(RangeError);
    expect(rec.log.entries).toEqual([]);
  });

  it("recording notifies subscribers before caller listeners", async () => {
    const clock = createFakeClock(0);
    const rec = createRecordingTransport(
      createReplayTransport(syntheticLogin(), { clock, speed: 0 }),
      { clock },
    );
    const order: string[] = [];
    rec.log.subscribe(() => order.push("log"));
    rec.onLine(() => order.push("listener"));
    const opened = rec.open("h1", login);
    clock.advance(0);
    await opened;
    expect(order.indexOf("log")).toBeLessThan(order.indexOf("listener"));
    const off = rec.log.subscribe(() => order.push("never"));
    off();
    rec.close("h1");
    expect(order).not.toContain("never");
  });

  it("harness records an anonymized C9 file that passes the lint", async () => {
    const dir = await mkdtemp(join(tmpdir(), "dc-bot-"));
    dirs.push(dir);
    const path = join(dir, "session.jsonl");
    const h = createBotHarness({
      transport: createReplayTransport(syntheticLogin(), {
        clock: systemClock,
        speed: 0,
      }),
      recordPath: path,
      password: "secreta1",
    });
    await h.transport.open("h1", login);
    await new Promise((r) => setTimeout(r, 20));
    h.transport.send("h1", "dctest1\n#1cifradodesecreta1");
    h.transport.send("h1", "otra secreta1 linea");
    await h.close();

    const lines = (await readFile(path, "utf8")).split("\n").filter(Boolean);
    expect(lines.length).toBeGreaterThan(3);
    for (const line of lines) {
      expect(lintRecord(parseRecord(line)), line).toEqual([]);
    }
    const text = lines.join("\n");
    expect(text).not.toContain("cifradodesecreta1");
    expect(text).not.toContain("secreta1");
    expect(text).toContain("#1<REDACTED>");
    // `close` deja las sesiones cerradas.
    expect(h.log.entries.at(-1)).toMatchObject({
      kind: "status",
      status: "closed",
    });
  });
});
