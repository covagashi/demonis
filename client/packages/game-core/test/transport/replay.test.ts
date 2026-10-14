import type { FixtureRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import type { Endpoint, LinkStatus } from "../../src/transport";
import { TransportOpenError } from "../../src/transport";
import { createReplayTransport } from "../../src/transport/replay";

const POLICY =
  '<?xml version="1.0"?><cross-domain-policy></cross-domain-policy>';
const HC = "HCabcdefghijklmnopqrstuvwxyzabcdef";

const login: Endpoint = { host: "127.0.0.1", port: 1135, role: "login" };
const game: Endpoint = { host: "127.0.0.1", port: 15555, role: "game" };

const rec = (
  t: number,
  dir: "in" | "out",
  line: string,
  ch: "login" | "game" | undefined = "login",
  s = "h1",
): FixtureRecord => {
  const r: FixtureRecord = { t, dir, s, line };
  if (ch !== undefined) r.ch = ch;
  return r;
};

function harness(
  records: FixtureRecord[],
  opts: { speed?: number; gate?: boolean; gateTimeoutMs?: number } = {},
) {
  const clock = createFakeClock(0);
  const replay = createReplayTransport(records, { clock, ...opts });
  const lines: Array<[string, string, number]> = [];
  const statuses: Array<[string, LinkStatus, string | undefined, number]> = [];
  replay.onLine((s, l) => lines.push([s, l, clock.now()]));
  replay.onStatus((s, st, d) => statuses.push([s, st, d, clock.now()]));
  return { clock, replay, lines, statuses };
}

describe("replay", () => {
  it("replay emits in lines with recorded timing at speed 1", async () => {
    const { clock, replay, lines, statuses } = harness([
      rec(100, "in", HC),
      rec(100, "out", "1.43.7e|es"),
      rec(350, "in", "Af0|0|0|1|-1"),
      rec(1000, "in", "AlK1"),
    ]);
    const opened = replay.open("h1", login);
    clock.advance(0);
    await opened;
    expect(statuses.map(([, s]) => s)).toEqual(["connecting", "open"]);
    expect(lines).toEqual([]);
    clock.advance(99);
    expect(lines).toEqual([]);
    clock.advance(1);
    expect(lines).toEqual([["h1", HC, 100]]);
    clock.advance(249);
    expect(lines).toHaveLength(1);
    clock.advance(1);
    expect(lines.at(-1)).toEqual(["h1", "Af0|0|0|1|-1", 350]);
    clock.advance(650);
    expect(lines.at(-1)).toEqual(["h1", "AlK1", 1000]);
    expect(replay.finished("h1")).toBe(true);
    // Al acabar no se cierra el enlace.
    expect(statuses.map(([, s]) => s)).toEqual(["connecting", "open"]);
  });

  it("replay at speed 2 halves the waits", () => {
    const { clock, replay, lines } = harness(
      [rec(100, "in", HC), rec(300, "in", "AlK1")],
      { speed: 2 },
    );
    void replay.open("h1", login);
    clock.advance(0);
    clock.advance(50);
    expect(lines.map(([, l]) => l)).toEqual([HC]);
    clock.advance(100);
    expect(lines.map(([, l, t]) => [l, t])).toEqual([
      [HC, 50],
      ["AlK1", 150],
    ]);
  });

  it("replay at speed 0 emits everything without waiting except at gates", () => {
    const records = [
      rec(100, "in", HC),
      rec(900, "out", "1.43.7e|es"),
      rec(5000, "in", "Af0|0|0|1|-1"),
      rec(9000, "in", "AlK1"),
    ];
    // Sin puerta: todo de golpe al abrir.
    const free = harness(records, { speed: 0 });
    void free.replay.open("h1", login);
    free.clock.advance(0);
    expect(free.lines.map(([, l]) => l)).toEqual([HC, "Af0|0|0|1|-1", "AlK1"]);
    expect(free.clock.now()).toBe(0);
    expect(free.replay.finished("h1")).toBe(true);

    // Con puerta: se detiene tras el `out` hasta que el cliente envía.
    const gated = harness(records, { speed: 0, gate: true });
    void gated.replay.open("h1", login);
    gated.clock.advance(0);
    expect(gated.lines.map(([, l]) => l)).toEqual([HC]);
    expect(gated.replay.finished("h1")).toBe(false);
    gated.replay.send("h1", "1.43.7e|es");
    // `send` no entrega nada antes de volver.
    expect(gated.lines).toHaveLength(1);
    gated.clock.advance(0);
    expect(gated.lines.map(([, l]) => l)).toEqual([HC, "Af0|0|0|1|-1", "AlK1"]);
    expect(gated.clock.now()).toBe(0);
  });

  it("replay gate waits for client lines and counts inner newlines", () => {
    const { clock, replay, lines } = harness(
      [
        rec(0, "in", HC),
        rec(10, "out", "1.43.7e|es"),
        rec(11, "out", "cuenta"),
        rec(12, "out", "#1<REDACTED>"),
        rec(13, "out", "Af"),
        rec(20, "in", "AlK1"),
      ],
      { speed: 0, gate: true },
    );
    void replay.open("h1", login);
    clock.advance(0);
    expect(lines.map(([, l]) => l)).toEqual([HC]);
    replay.send("h1", "1.43.7e|es");
    clock.advance(0);
    expect(lines).toHaveLength(1);
    replay.send("h1", "cuenta\n#1abc"); // dos trozos
    clock.advance(0);
    expect(lines).toHaveLength(1);
    replay.send("h1", "Af");
    clock.advance(0);
    expect(lines.map(([, l]) => l)).toEqual([HC, "AlK1"]);
    expect(replay.sent).toEqual([
      { sessionId: "h1", line: "1.43.7e|es" },
      { sessionId: "h1", line: "cuenta\n#1abc" },
      { sessionId: "h1", line: "Af" },
    ]);
  });

  it("replay gate times out after gateTimeoutMs", () => {
    const { clock, replay, lines } = harness(
      [rec(0, "in", HC), rec(10, "out", "x"), rec(20, "in", "AlK1")],
      { speed: 0, gate: true, gateTimeoutMs: 5000 },
    );
    void replay.open("h1", login);
    clock.advance(0);
    expect(lines).toHaveLength(1);
    clock.advance(4999);
    expect(lines).toHaveLength(1);
    clock.advance(1);
    expect(lines.map(([, l, t]) => [l, t])).toEqual([
      [HC, 0],
      ["AlK1", 5000],
    ]);
  });

  it("replay pauses at a channel change and resumes on open with the other role", async () => {
    const { clock, replay, lines, statuses } = harness(
      [
        rec(0, "in", HC, "login"),
        rec(10, "in", "AYK127.0.0.1:15555;17", "login"),
        rec(50, "in", "HG", "game"),
        rec(60, "in", "ATK0", "game"),
      ],
      { speed: 0 },
    );
    const first = replay.open("h1", login);
    clock.advance(0);
    await first;
    expect(lines.map(([, l]) => l)).toEqual([HC, "AYK127.0.0.1:15555;17"]);
    expect(replay.finished("h1")).toBe(false);
    clock.advance(10_000);
    expect(lines).toHaveLength(2); // pausado
    replay.close("h1");
    expect(statuses.at(-1)?.slice(0, 3)).toEqual(["h1", "closed", "local"]);
    const second = replay.open("h1", game);
    clock.advance(0);
    await second;
    expect(lines.map(([, l]) => l)).toEqual([
      HC,
      "AYK127.0.0.1:15555;17",
      "HG",
      "ATK0",
    ]);
    expect(replay.finished("h1")).toBe(true);
  });

  it("replay skips policy lines", () => {
    const { clock, replay, lines } = harness(
      [rec(0, "in", POLICY), rec(5, "in", HC)],
      { speed: 0 },
    );
    void replay.open("h1", login);
    clock.advance(0);
    expect(lines.map(([, l]) => l)).toEqual([HC]);
  });

  it("replay open for an unknown session rejects refused", async () => {
    const { replay, statuses } = harness([rec(0, "in", HC)]);
    await expect(replay.open("h2", login)).rejects.toThrow(TransportOpenError);
    await expect(replay.open("h2", login)).rejects.toMatchObject({
      code: "refused",
    });
    await expect(replay.open("zz", login)).rejects.toMatchObject({
      code: "invalid",
    });
    expect(statuses).toEqual([]);
  });

  it("replay rejects busy while a link is live and keeps the cursor on close", async () => {
    const { clock, replay, lines } = harness(
      [rec(0, "in", "A"), rec(100, "in", "B"), rec(200, "in", "C")],
      { speed: 1 },
    );
    const opened = replay.open("h1", login);
    clock.advance(0);
    await opened;
    await expect(replay.open("h1", login)).rejects.toMatchObject({
      code: "busy",
    });
    clock.advance(100);
    expect(lines.map(([, l]) => l)).toEqual(["A", "B"]);
    replay.close("h1");
    clock.advance(1000);
    expect(lines).toHaveLength(2); // pausado: nada tras close
    void replay.open("h1", login);
    clock.advance(0);
    clock.advance(100); // C vence 100 ms después de B
    expect(lines.map(([, l]) => l)).toEqual(["A", "B", "C"]);
  });

  it("replay close while connecting rejects closed", async () => {
    const { clock, replay, statuses } = harness([rec(0, "in", "A")]);
    const outcome = replay.open("h1", login).then(
      () => "ok",
      (e: TransportOpenError) => e.code,
    );
    replay.close("h1");
    expect(statuses.map(([, s, d]) => `${s}:${d ?? ""}`)).toEqual([
      "closed:local",
    ]);
    expect(await outcome).toBe("closed");
    clock.advance(1000);
    expect(statuses).toHaveLength(1);
  });

  it("replay send throws RangeError on an invalid line", () => {
    const { replay } = harness([rec(0, "in", "A")]);
    expect(() => replay.send("h1", "")).toThrow(RangeError);
    expect(() => replay.send("h1", "a\0")).toThrow(RangeError);
  });

  it("replay keeps sessions independent", () => {
    const { clock, replay, lines } = harness(
      [
        rec(0, "in", "A1", "login", "h1"),
        rec(0, "in", "B1", "login", "h2"),
        rec(10, "in", "A2", "login", "h1"),
        rec(30, "in", "B2", "login", "h2"),
      ],
      { speed: 1 },
    );
    void replay.open("h1", login);
    void replay.open("h2", login);
    clock.advance(0);
    clock.advance(30);
    expect(lines.map(([s, l, t]) => `${s}:${l}@${t}`)).toEqual([
      "h1:A1@0",
      "h2:B1@0",
      "h1:A2@10",
      "h2:B2@30",
    ]);
  });
});
