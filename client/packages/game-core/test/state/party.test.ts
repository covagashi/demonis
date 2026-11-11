import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const M = (id: number, name: string) =>
  `${id};${name};10;-1;-1;-1;,,,,;100,100;5;100;100;0`;

const sendLines = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

const feedAll = (s: SessionState, lines: readonly string[]) =>
  feed(reduce, s, lines);

/** Estado en el mundo con un grupo de `n` miembros; yo soy el jefe salvo `leaderIsMe = false`. */
function partyOf(n: number, leaderIsMe = true): SessionState {
  const base = worldState();
  const me = base.character;
  if (me === null) throw new Error("sin personaje");
  const others = Array.from({ length: n - 1 }, (_, i) =>
    M(900 + i, `Otro${i}`),
  );
  const mine = M(me.id, me.name);
  return feedAll(base, [
    `PCK${leaderIsMe ? me.name : "Otro0"}`,
    `PL${leaderIsMe ? me.id : 900}`,
    `PM+${[mine, ...others].join("|")}`,
  ]);
}

describe("party reducers", () => {
  it("reduces invite accept sequence", () => {
    const base = worldState();
    const me = base.character;
    if (me === null) throw new Error("sin personaje");
    // Yo soy el invitado: PIK crea la invitación.
    let s = feedAll(base, [`PIKJefe|${me.name}`]);
    expect(s.party?.invite).toEqual({ from: "Jefe", to: me.name });
    expect(s.party?.leaderId).toBeNull();
    expect(s.party?.members.size).toBe(0);
    // Acepto: PCK, PL y PM+ de todos; la invitación se consume.
    s = feedAll(s, [
      "PCKJefe",
      "PL101",
      `PM+${M(101, "Jefe")}|${M(me.id, me.name)}`,
    ]);
    expect(s.party?.invite).toBeNull();
    expect(s.party?.leaderId).toBe(101);
    expect(s.party?.leaderName).toBe("Jefe");
    expect([...(s.party?.members.keys() ?? [])]).toEqual([101, me.id]);
    expect(s.party?.following).toBeNull();
    expect(s.party?.locations).toEqual([]);
    // PR llega también al que invitó cuando el otro acepta: el grupo no desaparece.
    s = feedAll(s, ["PR"]);
    expect(s.party?.members.size).toBe(2);
  });

  it("ignores PIK for other players when there is no party", () => {
    expect(feedAll(worldState(), ["PIKA|B"]).party).toBeNull();
  });

  it("drops an invite-only party on PR", () => {
    const me = worldState().character?.name ?? "";
    expect(feedAll(worldState(), [`PIKA|${me}`, "PR"]).party).toBeNull();
  });

  it("clears party on PV", () => {
    expect(feedAll(partyOf(3), ["PV"]).party).toBeNull();
    expect(feedAll(partyOf(3), ["PV101"]).party).toBeNull();
  });

  it("tracks PF follow and clears it on PF-", () => {
    let s = feedAll(partyOf(3), ["PF+900"]);
    expect(s.party?.following).toBe(900);
    s = feedAll(s, ["PF-"]);
    expect(s.party?.following).toBeNull();
  });

  it("clears following when the followed member leaves", () => {
    let s = feedAll(partyOf(3), ["PF+900"]);
    s = feedAll(s, ["PM-900"]);
    expect(s.party?.following).toBeNull();
    expect(s.party?.members.has(900)).toBe(false);
  });

  it("ignores PF and IH without a party", () => {
    const s = feedAll(worldState(), ["PF+900", "IH1;2;3;2;4;X"]);
    expect(s.party).toBeNull();
  });

  it("stores IH locations and clears them on empty IH", () => {
    let s = feedAll(partyOf(2), ["IH5;-3;7411;2;900;Otro0|1;1;100;2;77;Yo"]);
    expect(s.party?.locations).toEqual([
      { x: 5, y: -3, mapId: 7411, id: 900, name: "Otro0" },
      { x: 1, y: 1, mapId: 100, id: 77, name: "Yo" },
    ]);
    s = feedAll(s, ["IH"]);
    expect(s.party?.locations).toEqual([]);
  });

  it("stores the ghost phoenix flags without a party and clears them on empty IH", () => {
    // Player.java:6311 y :6328: IH con ALL_PHOENIX al morir, IH vacío al revivir.
    let s = feedAll(worldState(), ["IH-11;-54|2;-12"]);
    expect(s.party).toBeNull();
    expect(s.highlights).toEqual([
      { kind: "phoenix", x: -11, y: -54 },
      { kind: "phoenix", x: 2, y: -12 },
    ]);
    s = feedAll(s, ["IH"]);
    expect(s.highlights).toEqual([]);
  });

  it("replaces the flag list on every IH, as Basics.aks_infos_highlightCoords", () => {
    let s = feedAll(partyOf(2), ["IH5;-3;7411;2;900;Otro0"]);
    expect(s.highlights).toEqual([
      { kind: "group", x: 5, y: -3, label: "Otro0" },
    ]);
    s = feedAll(s, ["IH1;1"]);
    expect(s.highlights).toEqual([{ kind: "phoenix", x: 1, y: 1 }]);
  });

  it("keeps the compass in ChatState, not in PartyState", () => {
    const s = feedAll(partyOf(2), ["IC5|-3"]);
    expect(s.chat.compass).toEqual({ x: 5, y: -3 });
    expect(s.party).not.toHaveProperty("compass");
  });
});

describe("party intents", () => {
  it("blocks invite when party full", () => {
    const out = handleIntent(
      partyOf(8),
      { type: "partyInvite", name: "Nuevo" },
      0,
    );
    expect(out.result).toEqual({ ok: false, reason: "limit" });
    expect(out.effects).toEqual([]);
    const ok = handleIntent(
      partyOf(7),
      { type: "partyInvite", name: "Nuevo" },
      0,
    );
    expect(sendLines(ok.effects)).toEqual(["PINuevo"]);
  });

  it("accepts and refuses only with a pending invite for me", () => {
    const me = worldState().character?.name ?? "";
    const invited = feedAll(worldState(), [`PIKJefe|${me}`]);
    expect(
      sendLines(handleIntent(invited, { type: "acceptParty" }, 0).effects),
    ).toEqual(["PA"]);
    expect(
      sendLines(handleIntent(invited, { type: "refuseParty" }, 0).effects),
    ).toEqual(["PR"]);
    expect(
      handleIntent(worldState(), { type: "acceptParty" }, 0).result,
    ).toEqual({ ok: false, reason: "notFound" });
    // Soy el invitador (con grupo): no puedo aceptar mi propia invitación.
    const inviter = feedAll(partyOf(2), [`PIK${me}|Otro`]);
    expect(handleIntent(inviter, { type: "acceptParty" }, 0).result).toEqual({
      ok: false,
      reason: "notFound",
    });
  });

  it("refuse clears local invite", () => {
    const me = worldState().character?.name ?? "";
    const invited = feedAll(worldState(), [`PIKJefe|${me}`]);
    const out = handleIntent(invited, { type: "refuseParty" }, 0);
    expect(sendLines(out.effects)).toEqual(["PR"]);
    // El servidor no contesta al que rechaza: sin borrarla, la tarjeta se quedaría puesta.
    expect(out.state.party).toBeNull();
    expect(handleIntent(out.state, { type: "acceptParty" }, 0).result).toEqual({
      ok: false,
      reason: "notFound",
    });
  });

  it("leaves the party and locates it", () => {
    const s = partyOf(2);
    expect(
      sendLines(handleIntent(s, { type: "leaveParty" }, 0).effects),
    ).toEqual(["PV"]);
    expect(
      sendLines(handleIntent(s, { type: "locateParty" }, 0).effects),
    ).toEqual(["PW"]);
    expect(
      handleIntent(worldState(), { type: "leaveParty" }, 0).result,
    ).toEqual({ ok: false, reason: "notFound" });
    expect(
      handleIntent(worldState(), { type: "locateParty" }, 0).result,
    ).toEqual({ ok: false, reason: "notFound" });
  });

  it("lets only the leader kick and make everyone follow", () => {
    const leader = partyOf(3);
    expect(
      sendLines(
        handleIntent(leader, { type: "kickFromParty", id: 900 }, 0).effects,
      ),
    ).toEqual(["PV900"]);
    expect(
      sendLines(
        handleIntent(leader, { type: "allFollow", id: 900, on: true }, 0)
          .effects,
      ),
    ).toEqual(["PG+900"]);
    expect(
      sendLines(
        handleIntent(leader, { type: "allFollow", id: 900, on: false }, 0)
          .effects,
      ),
    ).toEqual(["PG-900"]);
    const member = partyOf(3, false);
    expect(
      handleIntent(member, { type: "kickFromParty", id: 900 }, 0).result,
    ).toEqual({ ok: false, reason: "unavailable" });
    expect(
      handleIntent(member, { type: "allFollow", id: 900, on: true }, 0).result,
    ).toEqual({ ok: false, reason: "unavailable" });
    expect(
      handleIntent(leader, { type: "kickFromParty", id: 9999 }, 0).result,
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("follows and unfollows a member", () => {
    const s = partyOf(3, false);
    expect(
      sendLines(
        handleIntent(s, { type: "followMember", id: 900, on: true }, 0).effects,
      ),
    ).toEqual(["PF+900"]);
    expect(
      sendLines(
        handleIntent(s, { type: "followMember", id: 900, on: false }, 0)
          .effects,
      ),
    ).toEqual(["PF-900"]);
    expect(
      handleIntent(s, { type: "followMember", id: 12345, on: true }, 0).result,
    ).toEqual({ ok: false, reason: "invalid" });
    expect(
      handleIntent(worldState(), { type: "followMember", id: 1, on: true }, 0)
        .result,
    ).toEqual({ ok: false, reason: "notFound" });
  });
});
