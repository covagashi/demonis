import { describe, expect, it } from "vitest";

import { createQuestSync } from "../../src/heroes/quest-sync";
import type { HeroesManager } from "../../src/heroes/types";
import type { HeroQuestReplayIntent, Intent } from "../../src/intents/types";
import type { Session } from "../../src/session/createSession";
import type { SessionState } from "../../src/state/types";
import type { SessionId } from "../../src/transport";

// `HeroQuestSync.java` y `quest-sync.cjs`: el ticket llega a la principal y se reenvía a cada
// secundaria conectada y libre. Capturas en `fixtures/golden/heroes/quest-sync.jsonl`.

const TICKET = "901fc14e-9de7-4587-b577-114bbb1b68ca";
const OTHER_TICKET = "b0a3b13f-d929-4eb0-9c31-fb051087e202";

interface Row {
  id: SessionId;
  primary: boolean;
  status: "connected" | "disconnected" | "connecting";
  character: { id: string; name: string } | null;
  fight: boolean;
}

function fakeSession(id: SessionId) {
  const listeners = new Set<(s: SessionState) => void>();
  const sent: Intent[] = [];
  let state = {
    fight: null,
    demonis: { heroTeam: { replies: new Map(), questTickets: [] } },
  } as unknown as SessionState;
  const session = {
    id,
    getState: () => state,
    subscribe(cb: (s: SessionState) => void) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    do(intent: Intent) {
      sent.push(intent);
      return { ok: true };
    },
    dispose() {},
  } as unknown as Session;
  return {
    session,
    sent,
    ticket(characterId: string, ticket: string, at = 100): void {
      const prev = state.demonis.heroTeam.questTickets;
      state = {
        ...state,
        demonis: {
          ...state.demonis,
          heroTeam: {
            ...state.demonis.heroTeam,
            questTickets: [...prev, { characterId, ticket, at }],
          },
        },
      } as SessionState;
      for (const cb of [...listeners]) cb(state);
    },
  };
}

function setup() {
  const rows: Row[] = [1, 2, 3].map((n) => ({
    id: `h${n}`,
    primary: n === 1,
    status: "connected",
    character: { id: String(37 + n), name: `Dc${n}` },
    fight: false,
  }));
  const fakes = new Map(rows.map((r) => [r.id, fakeSession(r.id)]));
  const manager = {
    snapshot: () => ({ sessions: rows.map((r) => ({ ...r })) }),
    on: () => () => {},
  } as unknown as HeroesManager;
  const sync = createQuestSync({
    manager,
    sessions: { get: (id) => fakes.get(id)?.session },
  });
  const replays = (id: SessionId): Intent[] =>
    (fakes.get(id)?.sent ?? []).filter((i) => i.type === "heroQuestReplay");
  const row = (index: number): Row => {
    const found = rows[index];
    if (found === undefined) throw new Error("fixture");
    return found;
  };
  return { rows, row, fakes, sync, replays };
}

describe("questSync", () => {
  it("questSync: relays only from primary", () => {
    const { fakes, sync, replays } = setup();
    // Un ticket que llega a una secundaria no se reenvía a nadie.
    fakes.get("h2")?.ticket("39", TICKET);
    expect(replays("h1")).toEqual([]);
    expect(replays("h3")).toEqual([]);
    // El de la principal sí, a las dos secundarias, y avisa.
    fakes.get("h1")?.ticket("38", TICKET);
    expect(replays("h2")).toEqual([
      { type: "heroQuestReplay", characterId: "38", ticket: TICKET },
    ]);
    expect(replays("h3")).toHaveLength(1);
    expect(replays("h1")).toEqual([]);
    expect(sync.snapshot().notices.map((n) => n.text)).toEqual([
      "Misión sincronizada en 2 héroes",
    ]);
    // El ticket de un personaje que no es el de la principal no vale.
    fakes.get("h1")?.ticket("99", OTHER_TICKET);
    expect(replays("h2")).toHaveLength(1);
  });

  it("questSync: skips fighting secondaries", () => {
    const { row, fakes, sync, replays } = setup();
    row(2).fight = true;
    fakes.get("h1")?.ticket("38", TICKET);
    expect(replays("h2")).toHaveLength(1);
    expect(replays("h3")).toEqual([]);
    expect(sync.snapshot().notices[0]?.count).toBe(1);
    expect(sync.snapshot().notices[0]?.text).toBe(
      "Misión sincronizada en 1 héroe",
    );
    // Con la principal en pelea no se reenvía nada.
    row(0).fight = true;
    fakes.get("h1")?.ticket("38", OTHER_TICKET);
    expect(replays("h2")).toHaveLength(1);
  });

  it("questSync: relays a ticket once", () => {
    const { fakes, replays } = setup();
    fakes.get("h1")?.ticket("38", TICKET);
    // Cada cambio de estado de la principal vuelve a ver la lista entera de tickets.
    fakes.get("h1")?.ticket("38", OTHER_TICKET);
    fakes.get("h1")?.ticket("38", TICKET);
    expect(
      replays("h2").map((i) => (i as HeroQuestReplayIntent).ticket),
    ).toEqual([TICKET, OTHER_TICKET]);
    expect(replays("h3")).toHaveLength(2);
  });
});
