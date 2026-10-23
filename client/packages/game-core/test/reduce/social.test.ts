import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import { deepFreeze, feed, worldState } from "../helpers";

const world = () => deepFreeze(worldState());

const FL = "FL|Aeren;?;Aerenjo;42;1;3;0;31|Vevolan|Kira;?;Kirita;?;-1;7;1;71";

describe("social reducer", () => {
  it("starts empty and not loaded", () => {
    const s = world().social;
    expect(s.friends.size).toBe(0);
    expect(s.enemies.size).toBe(0);
    expect(s.loaded).toEqual({ friends: false, enemies: false });
    expect(s.guild).toBeNull();
    expect(s.spouse).toBeNull();
  });

  it("FL replaces the friend map and marks it loaded", () => {
    const s = feed(reduce, world(), [FL]);
    expect([...s.social.friends.keys()]).toEqual(["Aeren", "Vevolan", "Kira"]);
    expect(s.social.friends.get("Vevolan")).toEqual({
      account: "Vevolan",
      online: false,
    });
    expect(s.social.loaded).toEqual({ friends: true, enemies: false });
    const s2 = feed(reduce, s, ["FL|Solo"]);
    expect([...s2.social.friends.keys()]).toEqual(["Solo"]);
  });

  it("FAK adds a friend and FDE records the error", () => {
    const s = feed(reduce, world(), ["FAKAeren;?;Aerenjo;42;1;3;0;31"]);
    expect(s.social.friends.get("Aeren")?.name).toBe("Aerenjo");
    const e = feed(reduce, s, ["FAEa"]);
    expect(e.social.lastError).toEqual({
      op: "add",
      side: "friend",
      code: "a",
    });
  });

  it("FDK removes the friend named by the pending removal", () => {
    let s = feed(reduce, world(), [FL]);
    const out = handleIntent(s, { type: "removeFriend", name: "Kirita" }, 0);
    expect(out.result).toEqual({ ok: true });
    expect(out.effects).toEqual([{ type: "send", line: "FD*Kira" }]);
    s = feed(reduce, out.state, ["FDK"]);
    expect([...s.social.friends.keys()]).toEqual(["Aeren", "Vevolan"]);
    expect(s.social.pendingRemoval.friend).toBeNull();
    // Sin pendiente, FDK no quita nada.
    const same = feed(reduce, s, ["FDK"]);
    expect(same.social.friends.size).toBe(2);
  });

  it("iL, iAK and iDK keep enemies", () => {
    let s = feed(reduce, world(), ["iL|Mala;?;Malota;?;-1;4;0;40"]);
    expect(s.social.loaded.enemies).toBe(true);
    s = feed(reduce, s, ["iAKlogin9;2;Malota;36;10;0;100.FL."]);
    // Mismo nombre de personaje: sustituye a la entrada de iL.
    expect([...s.social.enemies.keys()]).toEqual(["login9"]);
    const out = handleIntent(s, { type: "removeEnemy", account: "login9" }, 0);
    s = feed(reduce, out.state, ["iDK"]);
    expect(s.social.enemies.size).toBe(0);
  });

  it("FO and FS update notify and spouse", () => {
    let s = feed(reduce, world(), ["FO+"]);
    expect(s.social.notifyOnConnect).toBe(true);
    s = feed(reduce, s, ["FO-", "FSEsposa|10|-1|-1|-1|7411|120|0|"]);
    expect(s.social.notifyOnConnect).toBe(false);
    expect(s.social.spouse?.location).toEqual({
      mapId: 7411,
      level: 120,
      inFight: false,
    });
  });

  it("Im0143 marks a known friend as online", () => {
    let s = feed(reduce, world(), [FL]);
    s = feed(reduce, s, [
      "Im0143;Vevolan (<b><a href='asfunction:onHref,ShowPlayerPopupMenu,Vevo'>Vevo</a></b>)",
    ]);
    expect(s.social.friends.get("Vevolan")).toEqual({
      account: "Vevolan",
      online: true,
      name: "Vevo",
    });
  });
});
