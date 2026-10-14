import { createFakeClock } from "@dc/game-core";
import { afterEach, describe, expect, it } from "vitest";

import { AdminTimeoutError, admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import { closeRigs, drive, rig } from "./rig";

afterEach(closeRigs);

async function gmSession(opts: Parameters<typeof rig>[0] = {}) {
  const r = rig(opts);
  const bs = r.session("h1");
  await enterWorld(bs, { account: "dctest1", password: "dctest" });
  return { ...r, bs };
}

describe("admin", () => {
  it("admin resolves on the expected text", async () => {
    const { bs } = await gmSession();
    const texts = await admin(bs, "RES Dcdos", {
      expect: /ramene e la vie/,
    });
    expect(texts).toEqual(["Vous avez ramene e la vie Dcdos."]);
  });

  it("admin rejects with collected texts on timeout", async () => {
    const clock = createFakeClock(0);
    const { bs } = await gmSession({ clock });
    const error = await drive(
      clock,
      admin(bs, "RES Dcdos", { expect: /nunca/, timeoutMs: 1000 }),
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AdminTimeoutError);
    expect((error as AdminTimeoutError).texts).toEqual([
      "Vous avez ramene e la vie Dcdos.",
    ]);
    expect((error as Error).message).toContain("RES Dcdos");
  });

  it("admin without expect resolves after the quiet period with every text", async () => {
    const clock = createFakeClock(0);
    const { bs, server } = await gmSession({ clock });
    server.setGmActive(true);
    const texts = await drive(clock, admin(bs, "WHO"));
    expect(texts[0]).toBe("<u>Liste des joueurs en ligne :</u>");
    expect(texts).toContain("dcuno");
  });

  it("admin without expect resolves with [] when the game does not answer", async () => {
    const clock = createFakeClock(0);
    const { bs, server } = await gmSession({ clock });
    server.setGmActive(false);
    const texts = await drive(clock, admin(bs, "WHO", { timeoutMs: 3000 }));
    expect(texts).toEqual([]);
  });

  it("admin with expect and no answer rejects with an empty list", async () => {
    const clock = createFakeClock(0);
    const { bs, server } = await gmSession({ clock });
    server.setGmActive(false);
    const error = await drive(
      clock,
      admin(bs, "WHO", { expect: /./, timeoutMs: 500 }),
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AdminTimeoutError);
    expect((error as AdminTimeoutError).texts).toEqual([]);
  });

  it("admin rejects with the intent failure when the account is not GM", async () => {
    const r = rig();
    const bs = r.session("h2");
    await enterWorld(bs, { account: "dctest2", password: "dctest" });
    const error = await admin(bs, "WHO").catch((e: unknown) => e);
    expect((error as Error).message).toBe("admin(WHO): rechazado (notGm)");
    expect(r.server.received.some((x) => x.line.startsWith("BA"))).toBe(false);
  });

  it("admin rejects when the link closes while waiting", async () => {
    const clock = createFakeClock(0);
    const { bs, server } = await gmSession({ clock });
    server.setGmActive(false);
    const pending = admin(bs, "WHO", { expect: /./, timeoutMs: 5000 });
    server.close("h1");
    const error = await pending.catch((e: unknown) => e);
    expect((error as Error).message).toContain("el enlace se cerró");
  });
});
