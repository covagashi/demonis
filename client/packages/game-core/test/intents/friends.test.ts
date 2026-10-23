import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import type { Intent } from "../../src/intents/types";
import { charPickState, worldState } from "../helpers";

const run = (intent: Intent) => handleIntent(worldState(), intent, 0);

describe("friends intents", () => {
  it("sends the right lines", () => {
    const cases: Array<[Intent, string]> = [
      [{ type: "addFriend", name: "Aeren" }, "FA%Aeren"],
      [{ type: "addFriendByAccount", account: "Vevolan" }, "FA*Vevolan"],
      [{ type: "addEnemy", name: "Mala" }, "iA%Mala"],
      [{ type: "addEnemyByAccount", account: "Cuenta" }, "iA*Cuenta"],
      [{ type: "refreshFriends" }, "FL"],
      [{ type: "refreshEnemies" }, "iL"],
      [{ type: "setFriendNotify", on: true }, "FO+"],
      [{ type: "setFriendNotify", on: false }, "FO-"],
      [{ type: "removeFriend", account: "Vevolan" }, "FD*Vevolan"],
      [{ type: "removeFriend", name: "Aeren" }, "FD%Aeren"],
      [{ type: "removeEnemy", account: "Mala" }, "iD*Mala"],
    ];
    for (const [intent, line] of cases) {
      const out = run(intent);
      expect(out.result, intent.type).toEqual({ ok: true });
      expect(out.effects, intent.type).toEqual([{ type: "send", line }]);
    }
  });

  it("setFriendNotify updates the state", () => {
    expect(
      run({ type: "setFriendNotify", on: true }).state.social.notifyOnConnect,
    ).toBe(true);
  });

  it("validates names and phase", () => {
    const bad: Intent[] = [
      { type: "addFriend", name: "" },
      { type: "addFriend", name: "a|b" },
      { type: "addFriend", name: "x".repeat(41) },
      { type: "addFriend", name: worldState().character?.name ?? "" },
      { type: "addFriendByAccount", account: "a\nb" },
      { type: "addEnemy", name: "" },
      { type: "addEnemyByAccount", account: "a|b" },
      { type: "removeFriend" },
      { type: "removeEnemy", name: "a|b" },
    ];
    for (const intent of bad) {
      const out = run(intent);
      expect(out.result, JSON.stringify(intent)).toEqual({
        ok: false,
        reason: "invalid",
      });
      expect(out.effects).toEqual([]);
    }
    const early = handleIntent(charPickState(), { type: "refreshFriends" }, 0);
    expect(early.result).toEqual({ ok: false, reason: "phase" });
  });
});
