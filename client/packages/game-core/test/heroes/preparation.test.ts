import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { createTeamPreparation } from "../../src/heroes/preparation";
import type { HeroesManager } from "../../src/heroes/types";
import { handleIntent } from "../../src/intents";
import type { Intent } from "../../src/intents/types";
import type { Session } from "../../src/session/createSession";
import { createInitialState } from "../../src/state/initial";
import type { SessionState } from "../../src/state/types";

// `team-preparation.cjs`: `.groupe`, `.tp`, `.maitre` con 1 s entre ellos por la sesión activa,
// como chat nativo `BM*|<comando>|` (`fixtures/golden/heroes/commands.jsonl`).

interface Row {
  id: string;
  epoch: number;
  status: "connected";
  character: { id: string; name: string };
  fight: boolean;
}

function setup(enabled = true) {
  const clock = createFakeClock(0);
  const rows: Row[] = ["h1", "h2"].map((id, i) => ({
    id,
    epoch: 1,
    status: "connected",
    character: { id: String(38 + i), name: `Dc${i}` },
    fight: false,
  }));
  const sent: { at: number; session: string; intent: Intent }[] = [];
  const sessions = new Map<string, Session>(
    rows.map((r) => [
      r.id,
      {
        id: r.id,
        getState: () => ({ fight: null }) as unknown as SessionState,
        subscribe: () => () => {},
        do(intent: Intent) {
          sent.push({ at: clock.now(), session: r.id, intent });
          return { ok: true };
        },
        dispose() {},
      } as unknown as Session,
    ]),
  );
  const manager = {
    snapshot: () => ({
      enabled,
      activeId: "h1",
      sessions: rows.map((r) => ({ ...r })),
    }),
    on: () => () => {},
  } as unknown as HeroesManager;
  const prep = createTeamPreparation({
    manager,
    sessions: { get: (id) => sessions.get(id) },
    clock,
  });
  const row = (index: number): Row => {
    const found = rows[index];
    if (found === undefined) throw new Error("fixture");
    return found;
  };
  return { clock, row, sent, prep };
}

describe("preparation", () => {
  it("preparation: sends groupe tp maitre with 1s gap", async () => {
    const { clock, sent, prep } = setup();
    const done = prep.run(false);
    expect(sent.map((s) => s.intent)).toEqual([
      { type: "teamCommand", command: ".groupe" },
    ]);
    clock.advance(999);
    expect(sent).toHaveLength(1);
    clock.advance(1);
    expect(sent).toHaveLength(2);
    clock.advance(1000);
    await expect(done).resolves.toEqual({
      ok: true,
      sent: [".groupe", ".tp", ".maitre"],
    });
    expect(sent.map((s) => [s.at, s.session])).toEqual([
      [0, "h1"],
      [1000, "h1"],
      [2000, "h1"],
    ]);
    expect(prep.snapshot().running).toBe(false);
    // Con `.ipdrop`, cuatro comandos.
    const again = prep.run(true);
    clock.advance(3000);
    await expect(again).resolves.toMatchObject({
      sent: [".groupe", ".tp", ".maitre", ".ipdrop"],
    });
  });

  it("preparation: stops when a session enters fight", async () => {
    const { clock, row, sent, prep } = setup();
    const done = prep.run(false);
    clock.advance(1000);
    expect(sent).toHaveLength(2);
    row(1).fight = true;
    clock.advance(1000);
    const result = await done;
    expect(result.ok).toBe(false);
    expect(result.sent).toEqual([".groupe", ".tp"]);
    expect(sent).toHaveLength(2);
    expect(clock.pending()).toBe(0);
  });

  it("preparation: refuses when hero mode is off or a fight is open", async () => {
    const off = setup(false);
    await expect(off.prep.run(false)).resolves.toMatchObject({ ok: false });
    expect(off.sent).toEqual([]);
    const busy = setup();
    busy.row(0).fight = true;
    await expect(busy.prep.run(false)).resolves.toMatchObject({ ok: false });
    expect(busy.sent).toEqual([]);
  });
});

describe("teamCommand", () => {
  const world = (): SessionState => ({
    ...createInitialState("h1"),
    chat: {
      lines: [],
      channels: "*",
      lastSendAt: {},
      privates: new Map(),
      unread: new Map(),
    },
    phase: "world",
    character: { name: "Dc0" } as never,
  });

  it("teamCommand: refuses command outside whitelist", () => {
    for (const command of [".kamas", "x", ".groupe ", "/groupe", ""]) {
      const out = handleIntent(world(), { type: "teamCommand", command }, 0);
      expect(out.result.ok).toBe(false);
      expect(out.effects).toEqual([]);
    }
  });

  it("teamCommand: sends BM* for each whitelisted command", () => {
    for (const command of [
      ".groupe",
      ".tp",
      ".maitre",
      ".ipdrop",
      ".resetmaitre",
    ]) {
      const out = handleIntent(world(), { type: "teamCommand", command }, 0);
      expect(out.result.ok).toBe(true);
      expect(out.effects).toEqual([{ type: "send", line: `BM*|${command}|` }]);
    }
  });
});
