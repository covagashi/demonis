/**
 * Sprint 30 (T8): hora del servidor. Demonis solo manda `BT` como respuesta a `BD`
 * (`02-game/src/game/GameClient.java:2241-2247`); el Flash repite `BD` como mucho una vez por minuto
 * (`dofus/aks/Account.as:1146-1149`). Regla completa en `docs/daynight.md`.
 */

import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents";
import { reduce } from "../../src/reduce";
import { serverNow } from "../../src/state/serverTime";
import type { SessionState } from "../../src/state/types";
import { charPickState, packet, worldState } from "../helpers";

const BT = 1_702_092_600_000;

function ask(state: SessionState, now: number) {
  return handleIntent(state, { type: "requestServerTime" }, now);
}

describe("server time", () => {
  it("serverNow adds the clock time elapsed since BT", () => {
    const start = worldState();
    expect(serverNow(start, 5_000)).toBeNull();
    const next = reduce(start, packet(`BT${BT}`), 1_000);
    expect(next.world.serverTime.offsetMs).toBe(BT - 1_000);
    expect(serverNow(next, 1_000)).toBe(BT);
    expect(serverNow(next, 61_000)).toBe(BT + 60_000);
    // Un `BT` nuevo sustituye al anterior; `BD` no cambia la hora.
    const again = reduce(next, packet(`BT${BT + 10}`), 2_000);
    expect(serverNow(again, 2_000)).toBe(BT + 10);
    expect(
      reduce(again, packet("BD2026|9|27"), 3_000).world.serverTime,
    ).toEqual(again.world.serverTime);
  });

  it("requestServerTime sends BD once a minute until BT arrives", () => {
    expect(ask(charPickState(), 0).result).toEqual({
      ok: false,
      reason: "phase",
    });
    let state = worldState();
    let r = ask(state, 10_000);
    expect(r.result).toEqual({ ok: true });
    expect(r.effects).toEqual([{ type: "send", line: "BD" }]);
    state = r.state;
    // Petición de menos de 60 s sin respuesta: no se repite.
    r = ask(state, 70_000);
    expect(r.result).toEqual({ ok: false, reason: "busy" });
    expect(r.effects).toEqual([]);
    r = ask(state, 70_001);
    expect(r.effects).toEqual([{ type: "send", line: "BD" }]);
    // Con `BT` ya no hace falta.
    state = reduce(r.state, packet(`BT${BT}`), 71_000);
    expect(ask(state, 500_000).result).toEqual({ ok: false, reason: "busy" });
  });
});
