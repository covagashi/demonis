import { describe, expect, it } from "vitest";

import { createFakeClock, type FakeClock } from "../../src/clock";
import { createTeamPlanner } from "../../src/heroes/plans";
import type {
  ActionStatus,
  HeroesManager,
  HeroesPreferences,
  HeroRef,
  HeroSessionView,
  HeroTeamAction,
  HeroTeamReply,
  HeroTeamRequestKind,
  TeamClient,
  TeamDashboard,
} from "../../src/heroes/types";
import { HERO_TEAM_LIMITS } from "../../src/state/heroTeam";
import type { SessionId } from "../../src/transport";

// Reglas de `team-actions.cjs` (clase `TeamActions`) y de «Autorización grant» del sprint 20.
// Cada sesión tiene su `TeamClient` falso que responde a demanda (o no responde) y el reloj es
// simulado: nunca se duerme.

interface Call {
  readonly session: SessionId;
  readonly kind: HeroTeamRequestKind;
  readonly action: HeroTeamAction | undefined;
  readonly args: readonly string[];
}

/** Respuesta a una llamada; `null` = el servidor no contesta nunca. */
type Policy = (call: Call) => Partial<HeroTeamReply> | null;

function reply(
  uuid: string,
  at: number,
  part: Partial<HeroTeamReply>,
): HeroTeamReply {
  return {
    uuid,
    at,
    raw: "{}",
    json: {},
    character: null,
    status: null,
    message: null,
    error: null,
    grant: null,
    snapshot: null,
    sets: null,
    items: null,
    local: null,
    ...part,
  };
}

const confirmed = (message = "OK"): Partial<HeroTeamReply> => ({
  status: "confirmed",
  message,
});

/** Política por defecto: el maestro concede `grant-<n>` y cada héroe confirma. */
function defaultPolicy(): Policy {
  let grants = 0;
  return (call) =>
    call.action === "grant"
      ? { ...confirmed(), grant: `grant-${++grants}` }
      : confirmed();
}

interface Row {
  id: SessionId;
  profileKey: string;
  label: string;
  epoch: number;
  status: "connected" | "disconnected" | "connecting";
  character: { id: string; name: string } | null;
}

function setup(count = 3) {
  const clock: FakeClock = createFakeClock(5000);
  const calls: Call[] = [];
  let policy: Policy = defaultPolicy();
  const rows: Row[] = [];
  for (let i = 1; i <= count; i++) {
    rows.push({
      id: `h${i}`,
      profileKey: `p${i}`,
      label: `Cuenta ${i}`,
      epoch: 1,
      status: "connected",
      character: { id: String(100 + i), name: `Heroe${i}` },
    });
  }
  let snap = { sessions: rows.map((r) => ({ ...r })) };
  const manager = {
    snapshot: () => snap,
    on: () => () => {},
  } as unknown as HeroesManager;
  const touch = (): void => {
    snap = {
      sessions: rows.map((r) => ({ ...r }) as unknown as HeroSessionView),
    } as never;
  };

  let uuidN = 0;
  const clientOf = (session: SessionId): TeamClient => ({
    sessionId: session,
    request(kind, action, args = []) {
      const call: Call = { session, kind, action, args: [...args] };
      calls.push(call);
      const uuid = `u-${++uuidN}`;
      const row = rows.find((r) => r.id === session);
      const part = policy(call);
      if (part === null) return new Promise<HeroTeamReply>(() => {});
      return Promise.resolve(
        reply(uuid, clock.now(), {
          character: row?.character?.id ?? null,
          ...part,
        }),
      );
    },
    pending: () => 0,
    close() {},
  });
  const clients = new Map<SessionId, TeamClient>(
    rows.map((r) => [r.id, clientOf(r.id)]),
  );

  let invalidated = 0;
  const dashboard = {
    invalidate: () => {
      invalidated++;
    },
  } as unknown as TeamDashboard;

  const ref = (i: number): HeroRef => ({
    profile: `p${i}`,
    character: String(100 + i),
  });
  let prefs: HeroesPreferences = {
    version: 1,
    selected: rows.map((_, i) => ref(i + 1)),
    master: ref(1),
    groups: [],
    loot: true,
    follow: {
      enabled: false,
      resume: false,
      formation: "compact",
      graphics: "complete",
      members: [],
    },
  };

  let tokens = 0;
  const planner = createTeamPlanner({
    manager,
    clients: { get: (id) => clients.get(id) },
    dashboard,
    prefs: () => prefs,
    clock,
    uuid: () => `plan-${++tokens}`,
  });

  return {
    clock,
    calls,
    planner,
    row(i: number): Row {
      const found = rows[i];
      if (found === undefined) throw new Error(`sin fila ${i}`);
      return found;
    },
    ref,
    touch,
    setPolicy(p: Policy) {
      policy = p;
    },
    setPrefs(p: Partial<HeroesPreferences>) {
      prefs = { ...prefs, ...p };
    },
    invalidated: () => invalidated,
    actions: () =>
      calls
        .filter((c) => c.kind === "action")
        .map((c) => `${c.session}:${c.action}`),
  };
}

/** Deja correr las microtareas; solo avanza el reloj cuando nada más progresa (nadie responde). */
async function drive<T>(clock: FakeClock, promise: Promise<T>): Promise<T> {
  let done = false;
  void promise.then(() => {
    done = true;
  });
  for (let i = 0; i < 100 && !done; i++) {
    for (let k = 0; k < 50 && !done; k++) await Promise.resolve();
    if (!done) clock.advance(HERO_TEAM_LIMITS.timeoutMs);
  }
  return promise;
}

function prepared(
  t: ReturnType<typeof setup>,
  kind: "prepare" | "follow" | "group" | "travel" = "prepare",
) {
  const result = t.planner.plan(kind);
  if (!result.ok) throw new Error(result.error);
  return result.plan;
}

function statuses(
  results: readonly { id: string; action: string; status: ActionStatus }[],
) {
  return results.map((r) => `${r.id}:${r.action}:${r.status}`);
}

describe("TeamPlanner", () => {
  it("plan: requires master in selection", () => {
    const t = setup();
    t.setPrefs({ master: t.ref(3), selected: [t.ref(1), t.ref(2)] });
    const out = t.planner.plan("prepare");
    expect(out.ok).toBe(false);

    t.setPrefs({ selected: [] });
    expect(t.planner.plan("group").ok).toBe(false);

    t.setPrefs({ master: null, selected: [t.ref(1)] });
    expect(t.planner.plan("travel").ok).toBe(false);

    t.setPrefs({ master: t.ref(2), selected: [t.ref(1), t.ref(2)] });
    const ok = t.planner.plan("follow");
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.plan.master).toEqual({
        sessionId: "h2",
        epoch: 1,
        characterId: "102",
        name: "Heroe2",
      });
      expect(ok.plan.stages).toEqual(["unfollow", "follow"]);
      expect(
        ok.plan.entries.map((e) => [e.id, e.name, e.label, e.problem]),
      ).toEqual([
        ["h1", "Heroe1", "Cuenta 1", null],
        ["h2", "Heroe2", "Cuenta 2", null],
      ]);
      expect(t.planner.snapshot().plan?.token).toBe(ok.plan.token);
    }
    expect(t.calls).toEqual([]);
  });

  it("plan: expires after 60s", async () => {
    const t = setup();
    const plan = prepared(t);
    expect(plan.expiresAt).toBe(5000 + 60_000);
    t.clock.advance(60_001);
    const out = await t.planner.run(plan.token);
    expect(out.ok).toBe(false);
    expect(t.calls).toEqual([]);

    // Dentro de plazo sí corre.
    const again = prepared(t);
    t.clock.advance(59_000);
    expect((await t.planner.run(again.token)).ok).toBe(true);
  });

  it("run: aborts when selection changed", async () => {
    const t = setup();
    const plan = prepared(t);
    t.setPrefs({ selected: [t.ref(1), t.ref(2)] });
    const out = await t.planner.run(plan.token);
    expect(out.ok).toBe(false);
    expect(t.calls).toEqual([]);

    // Cambiar el maestro previsto también aborta.
    t.setPrefs({ selected: [t.ref(1), t.ref(2), t.ref(3)] });
    const second = prepared(t);
    t.setPrefs({ master: t.ref(2) });
    expect((await t.planner.run(second.token)).ok).toBe(false);
    expect(t.calls).toEqual([]);
  });

  it("run: aborts when hero epoch changed", async () => {
    const t = setup();
    const plan = prepared(t);
    t.row(1).epoch = 2;
    t.touch();
    expect((await t.planner.run(plan.token)).ok).toBe(false);
    expect(t.calls).toEqual([]);

    // Otro personaje en la misma conexión también.
    t.row(1).epoch = 1;
    t.touch();
    const second = prepared(t);
    t.row(2).character = { id: "999", name: "Otro" };
    t.touch();
    expect((await t.planner.run(second.token)).ok).toBe(false);
    expect(t.calls).toEqual([]);
  });

  it("run: grant refusal blocks all and stops", async () => {
    const t = setup();
    const base = defaultPolicy();
    t.setPolicy((call) =>
      call.action === "grant" && call.args[0] === "travel"
        ? { status: "refused", message: "Maître : Personnage en combat" }
        : base(call),
    );
    const plan = prepared(t);
    const out = await t.planner.run(plan.token);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(t.actions()).toEqual([
      "h1:grant",
      "h1:group",
      "h2:group",
      "h3:group",
      "h1:grant",
    ]);
    expect(statuses(out.results)).toEqual([
      "h1:group:confirmed",
      "h2:group:confirmed",
      "h3:group:confirmed",
      "h1:travel:refused",
      "h2:travel:refused",
      "h3:travel:refused",
    ]);
    for (const r of out.results.slice(3)) {
      expect(r.message.startsWith("Plan no autorizado: ")).toBe(true);
    }
    expect(t.planner.snapshot().last).toEqual(out.results);
    expect(t.planner.snapshot().running).toBe(false);
    expect(t.invalidated()).toBe(1);
  });

  it("run: refused hero skips later stages", async () => {
    const t = setup();
    const base = defaultPolicy();
    t.setPolicy((call) =>
      call.session === "h2" && call.action === "travel"
        ? { status: "refused", message: "Même groupe requis" }
        : base(call),
    );
    const plan = prepared(t);
    const out = await t.planner.run(plan.token);
    if (!out.ok) throw new Error(out.error);
    const h2 = out.results.filter((r) => r.id === "h2");
    expect(statuses(h2)).toEqual(["h2:group:confirmed", "h2:travel:refused"]);
    expect(t.actions().filter((a) => a.startsWith("h2:"))).toEqual([
      "h2:group",
      "h2:travel",
    ]);
    // Los demás siguen hasta el final.
    expect(out.results.filter((r) => r.id === "h3")).toHaveLength(5);
    expect(h2[1]?.message).not.toBe("");
  });

  it("run: uncertain blocks without resend", async () => {
    const t = setup();
    const base = defaultPolicy();
    t.setPolicy((call) =>
      call.session === "h3" && call.action === "group" ? null : base(call),
    );
    const plan = prepared(t);
    const running = t.planner.run(plan.token);
    const out = await drive(t.clock, running);
    if (!out.ok) throw new Error(out.error);
    const h3 = out.results.filter((r) => r.id === "h3");
    expect(statuses(h3)).toEqual(["h3:group:uncertain"]);
    expect(t.actions().filter((a) => a === "h3:group")).toHaveLength(1);
    expect(t.actions().filter((a) => a.startsWith("h3:"))).toEqual([
      "h3:group",
    ]);
    expect(out.results.filter((r) => r.id === "h2")).toHaveLength(5);

    // Un `uncertain` del propio servidor (o local del TeamClient) también bloquea.
    const u = setup();
    const b2 = defaultPolicy();
    u.setPolicy((call) =>
      call.session === "h2" && call.action === "unfollow"
        ? {
            status: "uncertain",
            message: "Sin confirmación del servidor; no se repite",
            local: "timeout",
            raw: null,
          }
        : b2(call),
    );
    const out2 = await u.planner.run(prepared(u).token);
    if (!out2.ok) throw new Error(out2.error);
    expect(u.actions().filter((a) => a.startsWith("h2:"))).toEqual([
      "h2:group",
      "h2:travel",
      "h2:unfollow",
    ]);
  });

  it("run: already counts as success", async () => {
    const t = setup();
    const base = defaultPolicy();
    t.setPolicy((call) =>
      call.action !== "grant" &&
      call.action !== "unfollow" &&
      call.session === "h1"
        ? { status: "already", message: "Maître du plan" }
        : call.session === "h2" && call.action === "group"
          ? { status: "already", message: "Déjà dans le groupe du maître" }
          : base(call),
    );
    const out = await t.planner.run(prepared(t).token);
    if (!out.ok) throw new Error(out.error);
    expect(out.results.filter((r) => r.id === "h2")).toHaveLength(5);
    expect(out.results.filter((r) => r.id === "h1")).toHaveLength(5);
    expect(out.results.find((r) => r.id === "h2")?.status).toBe("already");
  });

  it("run: prepare sends five stages in order", async () => {
    const t = setup();
    t.setPrefs({ loot: false });
    const plan = prepared(t);
    expect(plan.stages).toEqual([
      "group",
      "travel",
      "unfollow",
      "follow",
      "loot-off",
    ]);
    const progress: string[] = [];
    t.planner.on("change", (s) => {
      if (s.stage !== null)
        progress.push(`${s.stage.index}/${s.stage.total}:${s.stage.action}`);
    });
    const out = await t.planner.run(plan.token);
    if (!out.ok) throw new Error(out.error);
    const expected: string[] = [];
    let g = 0;
    for (const stage of plan.stages) {
      expected.push("h1:grant", `h1:${stage}`, `h2:${stage}`, `h3:${stage}`);
    }
    expect(t.actions()).toEqual(expected);
    // Cada destinatario manda su acción con el grant de esa etapa, por su propio cliente (I8).
    for (const c of t.calls.filter((c) => c.action !== "grant")) {
      expect(c.args).toHaveLength(1);
      expect(c.args[0]).toMatch(/^grant-\d+$/);
    }
    const grants = t.calls.filter((c) => c.action === "grant");
    expect(grants.map((c) => c.args[0])).toEqual([...plan.stages]);
    for (const c of t.calls.filter((c) => c.action !== "grant")) {
      const before = t.calls
        .slice(0, t.calls.indexOf(c))
        .filter((x) => x.action === "grant");
      g = before.length;
      expect(c.args[0]).toBe(`grant-${g}`);
    }
    expect(out.results).toHaveLength(15);
    expect(progress[0]).toBe("1/5:group");
    expect(progress.at(-1)).toBe("5/5:loot-off");
    expect(t.planner.snapshot().stage).toBeNull();
    expect(t.planner.snapshot().plan).toBeNull();

    // Con botín al maestro, la última etapa es `loot-on`.
    const u = setup();
    expect(prepared(u).stages.at(-1)).toBe("loot-on");
    expect(
      u.planner.plan("prepare", { loot: false }).ok &&
        u.planner.snapshot().plan?.stages.at(-1),
    ).toBe("loot-off");
  });

  it("run: only one plan at a time", async () => {
    const t = setup();
    const base = defaultPolicy();
    t.setPolicy((call) =>
      call.session === "h2" && call.action === "group" ? null : base(call),
    );
    const first = prepared(t);
    const running = t.planner.run(first.token);
    await Promise.resolve();
    expect(t.planner.snapshot().running).toBe(true);
    // Ni se prepara otro ni se ejecuta el mismo o uno nuevo mientras corre.
    expect(t.planner.plan("group").ok).toBe(false);
    const again = await t.planner.run(first.token);
    expect(again.ok).toBe(false);
    await drive(t.clock, running);

    // Preparar otro sustituye al guardado: el token anterior ya no vale.
    const a = prepared(t, "group");
    const b = prepared(t, "travel");
    expect((await t.planner.run(a.token)).ok).toBe(false);
    expect((await t.planner.run(b.token)).ok).toBe(true);

    // Cancelar lo borra.
    const c = prepared(t, "group");
    t.planner.cancel(c.token);
    expect(t.planner.snapshot().plan).toBeNull();
    expect((await t.planner.run(c.token)).ok).toBe(false);
  });

  it("run: stop sends nothing more and keeps results", async () => {
    const t = setup();
    let stop = false;
    const base = defaultPolicy();
    t.setPolicy((call) => {
      if (call.session === "h2" && call.action === "travel") stop = true;
      return base(call);
    });
    const out = await t.planner.run(prepared(t).token, {
      shouldStop: () => stop,
    });
    expect(out.ok).toBe(false);
    expect(t.actions()).toEqual([
      "h1:grant",
      "h1:group",
      "h2:group",
      "h3:group",
      "h1:grant",
      "h1:travel",
      "h2:travel",
    ]);
    expect(statuses(t.planner.snapshot().last)).toEqual([
      "h1:group:confirmed",
      "h2:group:confirmed",
      "h3:group:confirmed",
      "h1:travel:confirmed",
      "h2:travel:confirmed",
    ]);
    expect(t.planner.snapshot().running).toBe(false);
  });

  it("run: target identity change mid-run refuses that hero only", async () => {
    const t = setup();
    const base = defaultPolicy();
    t.setPolicy((call) => {
      if (call.session === "h1" && call.action === "travel") {
        t.row(2).epoch = 2;
        t.touch();
      }
      return base(call);
    });
    const out = await t.planner.run(prepared(t).token);
    if (!out.ok) throw new Error(out.error);
    expect(t.actions().filter((a) => a.startsWith("h3:"))).toEqual([
      "h3:group",
    ]);
    expect(statuses(out.results.filter((r) => r.id === "h3"))).toEqual([
      "h3:group:confirmed",
      "h3:travel:refused",
    ]);
    expect(out.results.filter((r) => r.id === "h2")).toHaveLength(5);
  });

  it("run: grant lists every target character", async () => {
    const t = setup(4);
    t.row(3).status = "disconnected";
    t.row(3).character = null;
    t.touch();
    t.setPrefs({ selected: [t.ref(2), t.ref(1), t.ref(4), t.ref(3)] });
    const plan = prepared(t, "group");
    expect(plan.entries.map((e) => e.id)).toEqual(["h2", "h1", "h4", "h3"]);
    expect(plan.entries.find((e) => e.id === "h4")?.problem).toEqual(
      expect.any(String),
    );
    const out = await t.planner.run(plan.token);
    if (!out.ok) throw new Error(out.error);
    const grant = t.calls.find((c) => c.action === "grant");
    expect(grant?.session).toBe("h1");
    expect(grant?.args).toEqual(["group", "102,101,104,103"]);
    // En orden de selección; el desconectado no envía nada y queda rechazado.
    expect(t.actions()).toEqual([
      "h1:grant",
      "h2:group",
      "h1:group",
      "h3:group",
    ]);
    expect(statuses(out.results)).toEqual([
      "h2:group:confirmed",
      "h1:group:confirmed",
      "h4:group:refused",
      "h3:group:confirmed",
    ]);
  });
});
