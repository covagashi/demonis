import { createFakeClock } from "@dc/game-core";
import { afterEach, describe, expect, it } from "vitest";

import { admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import { HOME, ResetError, resetCharacter } from "../src/flows/resetCharacter";
import { closeRigs, drive, rig } from "./rig";

afterEach(closeRigs);

const COMMANDS = (name: string) => [
  `KICKFIGHT ${name}`,
  `RES ${name}`,
  `ENERGIE 10000 ${name}`,
  `LIFE 100 ${name}`,
  `TP ${HOME.mapId} ${HOME.cellId} ${name}`,
];

/** `dctest1` (MJ) y `dctest2` en el mundo, cada uno en su sesión. */
async function twoSessions(opts: Parameters<typeof rig>[0] = {}) {
  const r = rig(opts);
  const gm = r.session("h1");
  const player = r.session("h2");
  await enterWorld(gm, { account: "dctest1", password: "dctest" });
  await enterWorld(player, { account: "dctest2", password: "dctest" });
  return { ...r, gm, player };
}

describe("resetCharacter", () => {
  it("resetCharacter sends KICKFIGHT, RES, ENERGIE, LIFE and TP in order", async () => {
    const { gm, player, server } = await twoSessions();
    const result = await resetCharacter(player, { admin: gm });
    expect(result.name).toBe("Dcdos");
    expect(result.steps.map((s) => s.command)).toEqual(COMMANDS("Dcdos"));
    expect(result.steps.every((s) => s.replies !== null)).toBe(true);
    const sent = server.received
      .filter((r) => r.sessionId === "h1" && r.line.startsWith("BA"))
      .map((r) => r.line.slice(2));
    expect(sent).toEqual(COMMANDS("Dcdos"));
    // Ya estaba en casa: no hay GDM y la sesión sigue en el mundo.
    expect(player.state.phase).toBe("world");
    expect(player.state.map?.id).toBe(HOME.mapId);
  });

  it("resetCharacter accepts no answer to ENERGIE", async () => {
    const clock = createFakeClock(0);
    const { gm, player } = await twoSessions({ clock, energyReplies: false });
    const result = await drive(clock, resetCharacter(player, { admin: gm }));
    expect(result.steps.map((s) => s.command)).toEqual(COMMANDS("Dcdos"));
    expect(result.steps[2]?.replies).toBeNull();
    expect(result.steps[3]?.replies).not.toBeNull();
  });

  it("resetCharacter brings a session home from another map", async () => {
    const { gm, player } = await twoSessions();
    await admin(gm, "TP 7423 233 Dcdos", {
      expect: /a ete teleporte|ha sido teletransportado/,
    });
    expect(player.state.map).toMatchObject({ id: 7423, loaded: true });
    await resetCharacter(player, { admin: gm });
    expect(player.state.phase).toBe("world");
    expect(player.state.map).toMatchObject({ id: HOME.mapId, loaded: true });
  });

  it("resetCharacter uses the target itself when it is a GM session", async () => {
    const { gm, server } = await twoSessions();
    const result = await resetCharacter(gm);
    expect(result.name).toBe("Dcuno");
    expect(
      server.received.filter((r) => r.line.startsWith("BAKICKFIGHT")),
    ).toHaveLength(1);
  });

  it("resetCharacter opens a temporary GM session for a name", async () => {
    const r = rig();
    const player = r.session("h2");
    await enterWorld(player, { account: "dctest2", password: "dctest" });
    const result = await resetCharacter("Dcdos", { harness: r.harness });
    expect(result.steps.map((s) => s.command)).toEqual(COMMANDS("Dcdos"));
    // Con una cadena basta la respuesta de TP y la sesión temporal (h8) se cierra.
    expect(r.server.received.some((x) => x.sessionId === "h8")).toBe(true);
    expect(r.server.online.has("dcuno")).toBe(false);
    expect(r.server.online.has("dcdos")).toBe(true);
  });

  it("resetCharacter needs a harness or an admin for a bare name", async () => {
    const error = await resetCharacter("Dcdos").catch((e: unknown) => e);
    expect((error as Error).message).toContain("opts.harness");
  });

  it("resetCharacter fails with the steps done when the game does not answer", async () => {
    const clock = createFakeClock(0);
    const { gm, player, server } = await twoSessions({ clock });
    server.setGmActive(false);
    const error = await drive(
      clock,
      resetCharacter(player, { admin: gm }),
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ResetError);
    expect((error as ResetError).steps).toEqual([
      { command: "KICKFIGHT Dcdos", replies: [] },
    ]);
    expect((error as Error).message).toContain("KICKFIGHT Dcdos");
  });
});
