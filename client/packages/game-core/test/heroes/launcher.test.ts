import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { createHeroLauncher } from "../../src/heroes/launcher";
import { createHeroesManager } from "../../src/heroes/manager";
import type {
  HeroesManager,
  HeroesRoster,
  HeroLauncher,
  HeroSessionPort,
} from "../../src/heroes/types";
import type { Intent } from "../../src/intents/index";
import type { Session } from "../../src/session/createSession";
import {
  createAccountState,
  createInitialState,
} from "../../src/state/initial";
import type {
  AccountState,
  CharacterState,
  SessionState,
} from "../../src/state/types";
import type { SessionId } from "../../src/transport";

async function flush(): Promise<void> {
  for (let i = 0; i < 12; i++) await Promise.resolve();
}

interface FakeSession extends Session {
  readonly intents: Intent[];
  set(next: SessionState): void;
}

function fakeSession(id: SessionId): FakeSession {
  let state = createInitialState(id);
  const listeners = new Set<(s: SessionState) => void>();
  const intents: Intent[] = [];
  return {
    id,
    intents,
    getState: () => state,
    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    do(intent) {
      intents.push(intent);
      if (intent.type === "login") {
        state = {
          ...state,
          phase: "login",
          account: createAccountState(intent.account, "es", {
            serverId: intent.serverId ?? null,
            characterId: intent.characterId ?? null,
          }),
        };
        for (const l of [...listeners]) l(state);
      }
      return { ok: true };
    },
    dispose() {
      listeners.clear();
    },
    set(next) {
      state = next;
      for (const l of [...listeners]) l(state);
    },
  };
}

function withAccount(
  state: SessionState,
  patch: Partial<AccountState>,
): SessionState {
  if (state.account === null) throw new Error("no account");
  return { ...state, account: { ...state.account, ...patch } };
}

const CHARACTER = { id: 7, name: "Heroe" } as unknown as CharacterState;

interface Setup {
  manager: HeroesManager;
  launcher: HeroLauncher;
  sessions: Map<SessionId, FakeSession>;
  created: Array<{ id: SessionId; epoch: number }>;
  released: SessionId[];
}

function setup(
  secrets: Record<string, string | undefined>,
  roster: HeroesRoster = {
    version: 1,
    schemaRevision: 2,
    slots: [],
    compositions: [],
  },
  language?: () => "es" | "fr",
): Setup {
  const clock = createFakeClock(0);
  const sessions = new Map<SessionId, FakeSession>();
  const created: Setup["created"] = [];
  const released: SessionId[] = [];
  const port: HeroSessionPort = {
    create(id, epoch) {
      const s = fakeSession(id);
      sessions.set(id, s);
      created.push({ id, epoch });
      return s;
    },
    get: (id) => sessions.get(id),
    release(id) {
      sessions.get(id)?.dispose();
      sessions.delete(id);
      released.push(id);
    },
  };
  let launcher: HeroLauncher | null = null;
  const manager = createHeroesManager({
    clock,
    opener: (a) => (launcher as HeroLauncher).opener(a),
    closer: (id, epoch) => (launcher as HeroLauncher).closer(id, epoch),
  });
  // Principal presente pero desconectada: todos los tests parten de filas sin enlace.
  manager.attachPrimary();
  manager.disconnect("h1");
  launcher = createHeroLauncher({
    manager,
    sessions: port,
    secrets: { get: async (key) => secrets[key] },
    roster: () => roster,
    clock,
    ...(language === undefined ? {} : { language }),
  });
  return { manager, launcher, sessions, created, released };
}

const secret = (account: string): string =>
  JSON.stringify({ v: 1, account, password: "clave123" });

function row(m: HeroesManager, id: SessionId) {
  const found = m.snapshot().sessions.find((r) => r.id === id);
  if (!found) throw new Error(`no row ${id}`);
  return found;
}

function sent(s: Setup, id: SessionId): Intent[] {
  return s.sessions.get(id)?.intents ?? [];
}

function sessionOf(s: Setup, id: SessionId): FakeSession {
  const found = s.sessions.get(id);
  if (!found) throw new Error(`no session ${id}`);
  return found;
}

const TWO_CHARACTERS = [
  { id: 1, name: "A", dead: false },
  { id: 2, name: "B", dead: false },
] as never;

describe("launcher", () => {
  it("launcher: hero login uses the language setting of each new connection", async () => {
    let language: "es" | "fr" = "fr";
    const s = setup(
      { "secondary-2": secret("dctest2") },
      undefined,
      () => language,
    );
    s.manager.enable();
    const id = s.manager.add("b");
    void s.manager.connect(id, { background: true });
    await flush();
    expect(sent(s, id)[0]).toMatchObject({ type: "login", language: "fr" });
    language = "es";
    expect(sent(s, id)[0]).toMatchObject({ language: "fr" });
  });

  it("launcher: picks only server with characters", async () => {
    const s = setup({ "secondary-2": secret("dctest2") });
    s.manager.enable();
    const id = s.manager.add("b");
    const p = s.manager.connect(id, { background: true });
    await flush();
    expect(s.created).toEqual([{ id, epoch: 1 }]);
    expect(sent(s, id)[0]).toMatchObject({
      type: "login",
      account: "dctest2",
      password: "clave123",
    });
    const session = sessionOf(s, id);
    session.set(
      withAccount(
        { ...session.getState(), phase: "serverPick" },
        {
          servers: [
            { id: 1, state: 1, completion: 0, canLog: true },
            { id: 2, state: 1, completion: 0, canLog: true },
          ],
          serverCharacters: [
            { id: 1, characters: 0 },
            { id: 2, characters: 1 },
          ],
        },
      ),
    );
    expect(sent(s, id)[1]).toEqual({ type: "selectServer", serverId: 2 });
    // Aún no ha entrado al mundo: el opener sigue pendiente.
    expect(row(s.manager, id).status).toBe("connecting");
    session.set({
      ...session.getState(),
      phase: "world",
      character: CHARACTER,
    });
    await p;
    expect(row(s.manager, id)).toMatchObject({ attached: true });
  });

  it("launcher: waits on charPick when ambiguous", async () => {
    const s = setup({ "secondary-2": secret("dctest2") });
    s.manager.enable();
    const id = s.manager.add("b");
    const p = s.manager.connect(id, { background: true });
    await flush();
    const session = sessionOf(s, id);
    session.set(
      withAccount(
        { ...session.getState(), phase: "charPick" },
        { characters: TWO_CHARACTERS },
      ),
    );
    // Resuelve al pararse esperando al usuario; no elige ningún personaje.
    await p;
    expect(sent(s, id).map((i) => i.type)).toEqual(["login"]);
    expect(row(s.manager, id)).toMatchObject({ attached: true });

    // Con el personaje esperado en la lista, lo elige.
    const t = setup({ "secondary-2": secret("dctest2") });
    t.manager.enable();
    const id2 = t.manager.add("b");
    const q = t.manager.connect(id2, {
      background: true,
      expectedCharacter: "2",
    });
    await flush();
    const other = sessionOf(t, id2);
    other.set(
      withAccount(
        { ...other.getState(), phase: "charPick" },
        { characters: TWO_CHARACTERS },
      ),
    );
    expect(sent(t, id2)[1]).toEqual({
      type: "selectCharacter",
      characterId: 2,
    });
    other.set({ ...other.getState(), phase: "world", character: CHARACTER });
    await q;
  });

  it("launcher: sends YHQE1 once after ASK", async () => {
    const s = setup({ "secondary-2": secret("dctest2") });
    s.manager.enable();
    const id = s.manager.add("b");
    const p = s.manager.connect(id, { background: true });
    await flush();
    const session = sessionOf(s, id);
    const enables = () => sent(s, id).filter((i) => i.type === "heroesEnable");
    // Antes de `ASK` (sin personaje) no se manda.
    session.set({ ...session.getState(), phase: "entering" });
    expect(enables()).toHaveLength(0);
    session.set({
      ...session.getState(),
      phase: "entering",
      character: CHARACTER,
    });
    expect(enables()).toHaveLength(1);
    session.set({
      ...session.getState(),
      phase: "world",
      character: CHARACTER,
    });
    session.set({
      ...session.getState(),
      phase: "world",
      character: { ...CHARACTER },
    });
    await p;
    s.launcher.enableAll();
    expect(enables()).toHaveLength(1);

    // Con el modo apagado no se manda; al activarlo, `enableAll` lo manda una sola vez.
    const t = setup({ "primary-1": secret("dctest1") });
    const q = t.manager.connect("h1");
    await flush();
    const primary = sessionOf(t, "h1");
    primary.set({
      ...primary.getState(),
      phase: "world",
      character: CHARACTER,
    });
    await q;
    const primaryEnables = () =>
      sent(t, "h1").filter((i) => i.type === "heroesEnable");
    expect(primaryEnables()).toHaveLength(0);
    t.manager.enable();
    t.launcher.enableAll();
    t.launcher.enableAll();
    expect(primaryEnables()).toHaveLength(1);
  });

  it("launcher: login error rejects without retry", async () => {
    const s = setup({ "secondary-2": secret("dctest2") });
    s.manager.enable();
    const id = s.manager.add("b");
    const details: Array<string | undefined> = [];
    s.manager.on("notice", (n) => details.push(n.detail));
    const p = s.manager.connect(id, { background: true });
    await flush();
    const session = sessionOf(s, id);
    session.set(withAccount(session.getState(), { lastError: { code: "f" } }));
    await p;
    expect(details).toEqual(["AlEf"]);
    expect(row(s.manager, id)).toMatchObject({
      status: "disconnected",
      lastError: "AlEf",
    });
    // Una sola sesión creada y un solo `login`: nada de reintentos.
    expect(s.created).toHaveLength(1);
    expect(s.released).toEqual([id]);
    await flush();
    expect(s.created).toHaveLength(1);
  });

  it("launcher: refuses an account already connected in another session", async () => {
    const s = setup({
      "primary-1": secret("dctest1"),
      "secondary-2": secret("dctest1"),
    });
    s.manager.enable();
    const id = s.manager.add("b");
    void s.manager.connect("h1");
    await flush();
    const p2 = s.manager.connect(id, { background: true });
    await flush();
    await p2;
    expect(row(s.manager, id).lastError).toBe("AlEd");
    expect(s.created.map((c) => c.id)).toEqual(["h1"]);
  });

  it("launcher: closer ignores an older epoch than the live connection", async () => {
    const s = setup({ "secondary-2": secret("dctest2") });
    s.manager.enable();
    const id = s.manager.add("b");
    void s.manager.connect(id, { background: true });
    await flush();
    // La conexión viva es la de epoch 1: un cierre de un epoch menor no la toca.
    await s.launcher.closer(id, 0);
    expect(s.released).toEqual([]);
    await s.launcher.closer(id, 1);
    expect(s.released).toEqual([id]);
  });

  it("launcher: connectTeam connects in order with background after the first", async () => {
    const s = setup({
      "secondary-2": secret("dctest2"),
      "secondary-3": secret("dctest3"),
    });
    s.manager.enable();
    s.manager.add("b");
    s.manager.add("c");
    void s.launcher.connectTeam(["secondary-2", "secondary-3", "nada"]);
    await flush();
    expect(s.created.map((c) => c.id)).toEqual(["h2", "h3"]);
    expect(s.manager.snapshot().sessions.map((r) => r.status)).toEqual([
      "disconnected",
      "connecting",
      "connecting",
    ]);
  });
  it("launcher: connectTeam passes the composition character over the saved slot", async () => {
    const s = setup(
      { "secondary-2": secret("dctest2") },
      {
        version: 1,
        schemaRevision: 2,
        slots: [{ profileKey: "secondary-2", label: "b", characterId: "1" }],
        compositions: [],
      },
    );
    s.manager.enable();
    s.manager.add("b");
    void s.launcher.connectTeam(
      ["secondary-2"],
      new Map([["secondary-2", "2"]]),
    );
    await flush();
    const login = sent(s, "h2").find((x) => x.type === "login");
    expect(login).toMatchObject({ type: "login", characterId: 2 });
  });
});
