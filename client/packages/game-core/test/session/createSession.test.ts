import { decryptPassword } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { EMPTY_LANG } from "../../src/lang/types";
import { createSession } from "../../src/session/createSession";
import type { SessionState } from "../../src/state/types";
import { createReplayTransport } from "../../src/transport/replay";
import { KEY, LOGIN_OK, SELECT_AND_ENTER, TICKET_AND_LIST } from "../helpers";
import { syntheticEnterRecords } from "../scenarios/enterRecords";
import { createFakeTransport } from "./fakeTransport";

const PASSWORD = "s3cretPW";

function setup(id = "h1") {
  const fake = createFakeTransport();
  const clock = createFakeClock(1000);
  const session = createSession({
    id,
    transport: fake,
    lang: EMPTY_LANG,
    clock,
  });
  const states: SessionState[] = [];
  session.subscribe((s) => states.push(s));
  const login = (over: Record<string, unknown> = {}) =>
    session.do({
      type: "login",
      account: "dctest1",
      password: PASSWORD,
      ...over,
    });
  return { fake, clock, session, states, login };
}

/** Baja a mano un login completo hasta `serverPick` (`LOGIN_OK` entero). */
function emitAll(
  fake: ReturnType<typeof createFakeTransport>,
  lines: readonly string[],
) {
  for (const line of lines) fake.emitLine("h1", line);
}

describe("createSession", () => {
  it("session: password never appears in state, effects or errors", () => {
    const { fake, session, states, login } = setup();
    expect(login({ serverId: 2, characterId: 38 })).toEqual({ ok: true });
    emitAll(fake, LOGIN_OK);
    emitAll(fake, TICKET_AND_LIST);
    emitAll(fake, SELECT_AND_ENTER);
    expect(session.getState().phase).toBe("world");
    // Un segundo intento que falla deja un error sin contraseña.
    session.do({ type: "disconnect" });
    login();
    fake.emitLine("h1", `HC${KEY}`);
    fake.emitLine("h1", "AlEf");
    expect(session.getState().account?.lastError).toEqual({ code: "f" });

    expect(states.length).toBeGreaterThan(10);
    for (const state of states) {
      expect(JSON.stringify(state)).not.toContain(PASSWORD);
    }
    for (const sent of fake.sent) expect(sent.line).not.toContain(PASSWORD);
    for (const open of fake.opens) {
      expect(JSON.stringify(open)).not.toContain(PASSWORD);
    }
  });

  it("session: credentials are wiped after HC", () => {
    const { fake, session, login } = setup();
    login();
    fake.emitLine("h1", `HC${KEY}`);
    const first = fake.linesOf("h1");
    expect(first).toHaveLength(4);
    expect(first[0]).toBe("1.43.7e|es");
    expect(first[1]).toBe("dctest1");
    expect(decryptPassword(first[2] as string, KEY)).toBe(PASSWORD);
    expect(first[3]).toBe("Af");

    // Un segundo HC ya no tiene contraseña: cierra el enlace y lo deja anotado.
    fake.emitLine("h1", `HC${KEY}`);
    const credentialLines = fake
      .linesOf("h1")
      .filter((line) => line.startsWith("#1"));
    expect(credentialLines).toHaveLength(1);
    expect(session.getState().account?.lastError).toEqual({
      code: "noCredentials",
    });
    expect(fake.closes).toEqual(["h1"]);
    // Sin credenciales la sesión no puede seguir: cierra el enlace y termina (no se queda en
    // `login` sin enlace).
    expect(session.getState().phase).toBe("closed");
    expect(session.getState().link).toMatchObject({
      role: "login",
      status: "closed",
      detail: "local",
    });
  });

  it("session: ignores lines of other sessions", () => {
    const { fake, session, states, login } = setup("h1");
    login();
    const before = session.getState();
    const count = states.length;
    fake.emitLine("h2", `HC${KEY}`);
    fake.emitLine("h2", "AlEf");
    fake.emitStatus("h2", "closed", "remote");
    expect(session.getState()).toBe(before);
    expect(states).toHaveLength(count);
    expect(fake.sent).toEqual([]);
    // Y la sesión h2 es independiente sobre el mismo transporte.
    const other = createSession({
      id: "h2",
      transport: fake,
      lang: EMPTY_LANG,
      clock: createFakeClock(),
    });
    other.do({
      type: "login",
      account: "dctest2",
      password: PASSWORD,
    });
    fake.emitLine("h2", `HC${KEY}`);
    expect(fake.linesOf("h2")[1]).toBe("dctest2");
    expect(fake.linesOf("h1")).toEqual([]);
    expect(session.getState()).toBe(before);
  });

  it("session: processes the synchronous closed of its own close in order", () => {
    const { fake, session, states, login } = setup();
    login({ serverId: 2 });
    emitAll(fake, LOGIN_OK);
    expect(fake.opens.map((o) => o.endpoint.role)).toEqual(["login"]);
    const before = states.length;
    // `AYK` pide cerrar el login (el transporte emite `closed` dentro de `close`) y abrir el
    // game, cuyos `connecting` y `open` también se emiten dentro de `open`.
    fake.emitLine("h1", "AYK127.0.0.1:15555;17");
    expect(fake.closes).toEqual(["h1"]);
    expect(fake.opens.map((o) => o.endpoint)).toEqual([
      { host: "127.0.0.1", port: 1135, role: "login" },
      { host: "127.0.0.1", port: 15555, role: "game" },
    ]);
    const links = states
      .slice(before)
      .map((s) => `${s.link.role}:${s.link.status}`);
    expect(links).toEqual([
      "login:open", // el estado tras procesar AYK
      "login:closed",
      "game:connecting",
      "game:open",
    ]);
    // El cierre del login tras AYK es normal: la fase no cambia.
    expect(session.getState().phase).toBe("serverPick");
    expect(session.getState().link).toEqual({
      role: "game",
      status: "open",
      detail: null,
    });
    // Y el game cierra de verdad después: es un cierre no esperado.
    fake.emitStatus("h1", "closed", "remote");
    expect(session.getState().phase).toBe("closed");
  });

  it("session: notifies only when the state changes", () => {
    const { fake, session, states, login } = setup();
    login();
    const count = states.length;
    fake.emitLine("h1", "ZZZ-nada");
    fake.emitLine("h1", "fC0");
    fake.emitLine("h1", "HG");
    fake.emitLine("h1", "Af0|0|0|1|-1"); // login.queue: sí cambia
    expect(states).toHaveLength(count + 1);
    expect(session.getState().account?.queuePosition).toBe(0);
    const stable = session.getState();
    fake.emitLine("h1", "ALKmal"); // malformed
    expect(session.getState()).toBe(stable);
    expect(states).toHaveLength(count + 1);
  });

  it("session: sends nothing after dispose", () => {
    const { fake, session, states, login } = setup();
    login();
    fake.emitLine("h1", `HC${KEY}`);
    const sent = fake.sent.length;
    const count = states.length;
    session.dispose();
    expect(fake.closes).toEqual(["h1"]);
    fake.emitLine("h1", "AlK1");
    fake.emitLine("h1", "Af0|0|0|1|-1");
    fake.emitStatus("h1", "closed", "remote");
    expect(fake.sent).toHaveLength(sent);
    expect(states).toHaveLength(count);
    expect(session.do({ type: "disconnect" })).toEqual({
      ok: false,
      reason: "phase",
    });
    expect(fake.sent).toHaveLength(sent);
    // dispose es idempotente.
    session.dispose();
    expect(fake.closes).toEqual(["h1"]);
  });
});

describe("createSession (flujos)", () => {
  it("session: an unexpected close keeps lastError and ends the session", () => {
    const { fake, session, login } = setup();
    login();
    fake.emitLine("h1", `HC${KEY}`);
    fake.emitLine("h1", "AlEd");
    fake.emitStatus("h1", "closed", "remote");
    const state = session.getState();
    expect(state.phase).toBe("closed");
    expect(state.account?.lastError).toEqual({ code: "d" });
    expect(state.link).toEqual({
      role: "login",
      status: "closed",
      detail: "remote",
    });
    // Se puede volver a entrar desde `closed`.
    expect(
      session.do({ type: "login", account: "dctest1", password: PASSWORD }),
    ).toEqual({ ok: true });
    expect(fake.opens).toHaveLength(2);
    expect(session.getState().phase).toBe("login");
  });

  it("session: an open rejected without states closes the session", async () => {
    const { fake, session, login } = setup();
    fake.rejectNextOpen = "busy";
    login();
    await Promise.resolve();
    await Promise.resolve();
    expect(session.getState().phase).toBe("closed");
    expect(session.getState().link).toMatchObject({
      role: "login",
      status: "closed",
      detail: "error",
    });
  });

  it("session: a refused open is handled through the states of the transport", async () => {
    const { fake, session, login } = setup();
    fake.rejectNextOpen = "refused";
    login();
    await Promise.resolve();
    await Promise.resolve();
    // El transporte real emite `error` y `closed` antes de rechazar; aquí no los emite: la
    // sesión no inventa nada para `refused`.
    expect(session.getState().phase).toBe("login");
    fake.emitStatus("h1", "connecting");
    fake.emitStatus("h1", "error", "ECONNREFUSED");
    fake.emitStatus("h1", "closed", "error");
    expect(session.getState().phase).toBe("closed");
    expect(session.getState().link.detail).toBe("error");
  });

  it("session: an encrypted ticket closes the game link and ends the session", () => {
    const { fake, session, login } = setup();
    login({ serverId: 2 });
    emitAll(fake, LOGIN_OK);
    emitAll(fake, ["AYK127.0.0.1:15555;17", "HG"]);
    expect(fake.linesOf("h1").at(-1)).toBe("AT17");
    fake.emitLine("h1", "ATK1abcdef");
    // Cierre pedido por la propia sesión que no es el traspaso login -> game: la sesión acaba
    // con `lastError`, como un cierre remoto (antes se quedaba en `serverPick` sin enlace).
    expect(session.getState().phase).toBe("closed");
    expect(session.getState().account?.lastError).toEqual({
      code: "encrypted",
    });
    expect(session.getState().link).toMatchObject({
      role: "game",
      status: "closed",
      detail: "local",
    });
    expect(session.do({ type: "selectServer", serverId: 2 })).toEqual({
      ok: false,
      reason: "phase",
    });
  });

  it("session: user intents drive the pick screens", () => {
    const { fake, session, login } = setup();
    login();
    fake.emitLine("h1", `HC${KEY}`);
    emitAll(fake, LOGIN_OK.slice(1));
    expect(session.getState().phase).toBe("serverPick");
    expect(session.do({ type: "selectServer", serverId: 1 })).toEqual({
      ok: false,
      reason: "unavailable",
    });
    expect(session.do({ type: "selectServer", serverId: 2 })).toEqual({
      ok: true,
    });
    expect(fake.linesOf("h1").at(-1)).toBe("AX2");
    emitAll(fake, TICKET_AND_LIST);
    expect(session.getState().phase).toBe("charPick");
    expect(fake.linesOf("h1").slice(-3)).toEqual(["AV", "Ages", "AL"]);
    expect(session.do({ type: "selectCharacter", characterId: 38 })).toEqual({
      ok: true,
    });
    expect(session.getState().phase).toBe("entering");
    expect(fake.linesOf("h1").at(-1)).toBe("AS38");
    emitAll(fake, SELECT_AND_ENTER);
    expect(session.getState().phase).toBe("world");
    expect(fake.linesOf("h1").slice(-5)).toEqual([
      "YSS1",
      "GC1",
      "GD",
      "GI",
      "YEQ",
    ]);
    expect(session.do({ type: "adminCommand", command: "WHO" })).toEqual({
      ok: true,
    });
    expect(fake.linesOf("h1").at(-1)).toBe("BAWHO");
  });

  it("session: replays a synthetic login to world with the fake clock", async () => {
    const clock = createFakeClock();
    const replay = createReplayTransport(syntheticEnterRecords(), {
      clock,
      speed: 0,
      gate: true,
    });
    const session = createSession({
      id: "h1",
      transport: replay,
      lang: EMPTY_LANG,
      clock,
    });
    const phases: string[] = [];
    session.subscribe((s) => {
      if (phases.at(-1) !== s.phase) phases.push(s.phase);
    });
    expect(
      session.do({
        type: "login",
        account: "dctest1",
        password: "xxx",
        serverId: 2,
        characterId: 38,
      }),
    ).toEqual({ ok: true });
    await clock.runUntilIdle();
    const state = session.getState();
    expect(phases).toEqual(["login", "serverPick", "entering", "world"]);
    expect(state.phase).toBe("world");
    expect(state.map).toMatchObject({ id: 10298, loaded: true });
    expect(state.character?.name).toBe("Dcuno");
    expect(replay.finished("h1")).toBe(true);
    session.dispose();
  });
});

describe("createSession (cierre asíncrono y cola antiflood)", () => {
  function setupWith(options: Parameters<typeof createFakeTransport>[0]) {
    const fake = createFakeTransport(options);
    const session = createSession({
      id: "h1",
      transport: fake,
      lang: EMPTY_LANG,
      clock: createFakeClock(1000),
    });
    return { fake, session };
  }

  it("session: with an IPC close, a quick relogin is not closed by the old link", () => {
    // Con un `close` asíncrono (como el antiguo `ElectronTransport`): el `closed` del enlace viejo llega después, en el
    // mismo lote que el `connecting` del nuevo (S9 garantiza ese orden, no que sea síncrono).
    const { fake, session } = setupWith({ deferStatuses: true });
    session.do({ type: "login", account: "dctest1", password: PASSWORD });
    fake.flush();
    fake.emitLine("h1", `HC${KEY}`);
    expect(session.do({ type: "disconnect" })).toEqual({ ok: true });
    expect(
      session.do({ type: "login", account: "dctest2", password: PASSWORD }),
    ).toEqual({ ok: true });
    const sent = fake.sent.length;
    // Una línea del enlace viejo que ya venía de camino no cuenta para el nuevo intento.
    fake.emitLine("h1", "AlEf");
    fake.flush(); // closed(local) del viejo, connecting y open del nuevo
    const state = session.getState();
    expect(state.phase).toBe("login");
    expect(state.account?.name).toBe("dctest2");
    expect(state.account?.lastError).toBeNull();
    expect(state.link).toEqual({ role: "login", status: "open", detail: null });
    expect(fake.sent).toHaveLength(sent);
    fake.emitLine("h1", `HC${KEY}`);
    expect(fake.linesOf("h1").slice(-4, -2)).toEqual(["1.43.7e|es", "dctest2"]);
  });

  it("session: with an IPC close, lines of the login link after AYK are ignored", () => {
    const { fake, session } = setupWith({ deferStatuses: true });
    session.do({
      type: "login",
      account: "dctest1",
      password: PASSWORD,
      serverId: 2,
    });
    fake.flush();
    emitAll(fake, LOGIN_OK);
    expect(fake.linesOf("h1").at(-1)).toBe("AX2");
    // El login ya había mandado un segundo `AYK` (doble `AX`) antes de que llegue su `closed`.
    fake.emitLine("h1", "AYK127.0.0.1:15555;17");
    fake.emitLine("h1", "AYK127.0.0.1:15555;18");
    expect(fake.closes).toEqual(["h1"]);
    expect(fake.opens.map((o) => o.endpoint.role)).toEqual(["login", "game"]);
    expect(session.getState().account?.ticket).toBe("17");
    fake.flush();
    fake.emitLine("h1", "HG");
    expect(fake.linesOf("h1").at(-1)).toBe("AT17");
    expect(session.getState().phase).toBe("serverPick");
    expect(session.getState().link).toEqual({
      role: "game",
      status: "open",
      detail: null,
    });
  });

  it("session: dispose during the handoff closes the game link still in the antiflood queue", async () => {
    const { fake, session } = setupWith({ holdOpens: true });
    session.do({
      type: "login",
      account: "dctest1",
      password: PASSWORD,
      serverId: 2,
    });
    fake.releaseOpens();
    await Promise.resolve();
    emitAll(fake, LOGIN_OK);
    fake.emitLine("h1", "AYK127.0.0.1:15555;17");
    // El login ya está cerrado y el game espera turno en la cola: aún no hay `connecting`.
    expect(session.getState().link).toMatchObject({
      role: "login",
      status: "closed",
    });
    session.dispose();
    expect(fake.closes).toEqual(["h1", "h1"]);
    fake.releaseOpens();
    await Promise.resolve();
    // Ningún enlace queda vivo (el servidor no ve la cuenta conectada).
    expect(fake.live.size).toBe(0);
  });
});

describe("createSession (cambio de personaje, sprint 47)", () => {
  it("session: HS goes back to the character list with the ticket and no password", () => {
    const { fake, session, login } = setup();
    login();
    fake.emitLine("h1", `HC${KEY}`);
    emitAll(fake, LOGIN_OK.slice(1));
    session.do({ type: "selectServer", serverId: 2 });
    emitAll(fake, TICKET_AND_LIST);
    session.do({ type: "selectCharacter", characterId: 38 });
    emitAll(fake, SELECT_AND_ENTER);
    expect(session.getState().phase).toBe("world");

    expect(session.do({ type: "switchCharacter" })).toEqual({ ok: true });
    expect(fake.linesOf("h1").at(-1)).toBe("HS");
    const opensBefore = fake.opens.length;
    fake.emitLine("h1", "HSSW17_1700000000000_abc123");
    const back = session.getState();
    expect(back.phase).toBe("login");
    expect(back.character).toBeNull();
    expect(back.account?.name).toBe("dctest1");
    expect(fake.opens.length).toBe(opensBefore + 1);

    const sent = fake.linesOf("h1").length;
    fake.emitLine("h1", `HC${KEY}`);
    expect(fake.linesOf("h1").slice(sent)).toEqual([
      "1.43.7e|es",
      "#S",
      "SW17_1700000000000_abc123",
      "Af",
    ]);
    expect(session.getState().account?.switchTicket).toBeNull();
    emitAll(fake, LOGIN_OK.slice(1));
    // Mismo servidor que antes: se pide solo y se llega a la lista de personajes.
    expect(fake.linesOf("h1")).toContain("AX2");
    emitAll(fake, TICKET_AND_LIST);
    expect(session.getState().phase).toBe("charPick");
  });
});
