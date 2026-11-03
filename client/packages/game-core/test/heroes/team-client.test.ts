import { describe, expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { createTeamDashboard } from "../../src/heroes/dashboard";
import { createHeroesManager } from "../../src/heroes/manager";
import { translateServerMessage } from "../../src/heroes/messages";
import { createTeamClient } from "../../src/heroes/team-client";
import type { HeroEvent, TeamClient } from "../../src/heroes/types";
import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import type { Session } from "../../src/session/createSession";
import type { SessionState } from "../../src/state/types";
import type { SessionId } from "../../src/transport";
import { makeFight, packet, worldState } from "../helpers";

// Ejemplos literales del Java (`HeroTeamActions.java`, `HeroTeamProtocol.java`) y del sprint 20
// (regla 9); el orquestador conecta los goldens de `fixtures/golden/heroes/` después.

function uuidFactory(): () => string {
  let n = 0;
  return () => `00000000-0000-0000-0000-${String(++n).padStart(12, "0")}`;
}

/** Sesión sintética: intenciones reales (`handleIntent`) y paquetes reales (`reduce`). */
function fakeSession(id: SessionId, clock: ReturnType<typeof createFakeClock>) {
  let state: SessionState = worldState();
  const sent: string[] = [];
  const listeners = new Set<(s: SessionState) => void>();
  const emit = (): void => {
    for (const listener of [...listeners]) listener(state);
  };
  const session: Session = {
    id,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    do(intent) {
      const outcome = handleIntent(state, intent, clock.now());
      for (const effect of outcome.effects) {
        if (effect.type === "send") sent.push(effect.line);
      }
      state = outcome.state;
      return outcome.result;
    },
    dispose() {},
  };
  const characterId = (): string => String(state.character?.id);
  return {
    session,
    sent,
    characterId,
    setState(next: SessionState) {
      state = next;
      emit();
    },
    receive(line: string) {
      state = reduce(state, packet(line), clock.now());
      emit();
    },
    /** Responde a la petición `uuid` con un resultado de acción. */
    answer(uuid: string, body: Record<string, unknown>) {
      this.receive(
        `YHT|${uuid}|${JSON.stringify({ character: characterId(), ...body })}`,
      );
    },
  };
}

function setup() {
  const clock = createFakeClock(1000);
  const fake = fakeSession("h1", clock);
  const uuid = uuidFactory();
  const client = createTeamClient({ session: fake.session, clock, uuid });
  return { clock, fake, client, uuid };
}

const lineUuid = (line: string): string => line.split("|")[1] ?? "";
const lineSeq = (line: string): number => Number(line.split("|")[3]);

describe("TeamClient", () => {
  it("TeamClient: seq strictly increases per connection", async () => {
    const { clock, fake, client } = setup();
    const a = client.request("action", "grant", ["group", "101,102"]);
    const r = client.request("read");
    const b = client.request("action", "group", ["x"]);
    const c = client.request("action", "world-follow", ["1"]);
    expect(fake.sent.map((l) => l.split("|")[2])).toEqual([
      "grant",
      "read",
      "group",
      "world-follow",
    ]);
    // `seq` solo en acciones, desde 1, en orden de llamada; la `read` no consume ninguno.
    expect(fake.sent.filter((l) => !l.includes("|read")).map(lineSeq)).toEqual([
      1, 2, 3,
    ]);
    expect(fake.sent[0]).toBe(
      `YHT|${lineUuid(fake.sent[0] ?? "")}|grant|1|group|101%2C102`,
    );

    // Resultado de `grant` (`HeroTeamActions.java:91`).
    fake.answer(lineUuid(fake.sent[0] ?? ""), {
      status: "confirmed",
      message: "Plan autorisé pendant 30 secondes",
      grant: "9b2e28ba-2fa1-11d2-883f-0016d3cca000",
    });
    const reply = await a;
    expect(reply.status).toBe("confirmed");
    expect(reply.grant).toBe("9b2e28ba-2fa1-11d2-883f-0016d3cca000");
    expect(reply.local).toBeNull();
    expect(client.pending()).toBe(3);

    // Un cliente nuevo (otra conexión) vuelve a empezar en 1.
    clock.advance(1);
    const fresh = createTeamClient({
      session: fake.session,
      clock,
      uuid: uuidFactory(),
    });
    void fresh.request("action", "follow", ["g"]);
    expect(lineSeq(fake.sent[fake.sent.length - 1] ?? "")).toBe(1);
    void r;
    void b;
    void c;
  });

  it("TeamClient: read waits 400ms gap", async () => {
    const { clock, fake, client } = setup();
    const first = client.request("read");
    const second = client.request("read");
    const third = client.request("read");
    expect(fake.sent).toHaveLength(1);
    expect(client.pending()).toBe(3);
    clock.advance(399);
    expect(fake.sent).toHaveLength(1);
    clock.advance(1);
    expect(fake.sent).toHaveLength(2);
    clock.advance(399);
    expect(fake.sent).toHaveLength(2);
    clock.advance(1);
    expect(fake.sent).toHaveLength(3);
    // Foto `read` de ejemplo (sprint 20); la respuesta resuelve cada petición por su uuid.
    const snapshot = (): Record<string, unknown> => ({
      name: "Mully",
      level: 133,
      observedAt: 1759999999999,
      hp: 1176,
      hpMax: 1176,
      energy: 7466,
      energyMax: 10000,
      pods: 10235,
      podsMax: 11191,
      kamas: "3042378",
      job: null,
      map: { id: 7438, x: 6, y: -24 },
      group: [101, 102],
      chief: 101,
      master: 101,
      worldManaged: true,
      worldFollowing: true,
      cell: 284,
      worldBusy: null,
      fight: null,
      pa: null,
      pm: null,
    });
    for (const line of fake.sent) fake.answer(lineUuid(line), snapshot());
    for (const p of [first, second, third]) {
      const reply = await p;
      expect(reply.snapshot?.name).toBe("Mully");
      expect(reply.snapshot?.master).toBe(101);
      expect(reply.snapshot?.map).toEqual({ id: 7438, x: 6, y: -24 });
    }
    expect(client.pending()).toBe(0);
    // Pasado el hueco, la siguiente sale al instante.
    clock.advance(400);
    void client.request("read");
    expect(fake.sent).toHaveLength(4);
  });

  it("TeamClient: timeout yields uncertain without resend", async () => {
    const { clock, fake, client } = setup();
    const p = client.request("action", "travel", ["g"]);
    expect(fake.sent).toHaveLength(1);
    clock.advance(9999);
    expect(client.pending()).toBe(1);
    clock.advance(1);
    const reply = await p;
    expect(reply.status).toBe("uncertain");
    expect(reply.local).toBe("timeout");
    expect(reply.message).toBe("Sin confirmación del servidor; no se repite");
    expect(client.pending()).toBe(0);
    clock.advance(120_000);
    expect(fake.sent).toHaveLength(1);
    // Una respuesta tardía no reabre nada ni envía otra línea.
    fake.answer(lineUuid(fake.sent[0] ?? ""), {
      status: "confirmed",
      message: "x",
    });
    expect(fake.sent).toHaveLength(1);
    expect(client.pending()).toBe(0);
  });

  it("TeamClient: refuses 17th pending", async () => {
    const { fake, client } = setup();
    const promises: Array<Promise<unknown>> = [];
    for (let i = 0; i < 16; i++) promises.push(client.request("sets"));
    expect(client.pending()).toBe(16);
    expect(fake.sent).toHaveLength(16);
    const seventeenth = await client.request("consumables");
    expect(seventeenth.local).toBe("busy");
    expect(seventeenth.status).toBe("refused");
    expect(fake.sent).toHaveLength(16);
    expect(client.pending()).toBe(16);
    // Al responder una, vuelve a haber hueco.
    fake.answer(lineUuid(fake.sent[0] ?? ""), {
      status: "confirmed",
      message: "Ensembles natifs relus",
      sets: [{ number: 0, name: "PvM", fingerprint: "ab".repeat(32) }],
    });
    const first = (await promises[0]) as { sets: unknown };
    expect(first.sets).toEqual([
      { number: 0, name: "PvM", fingerprint: "ab".repeat(32) },
    ]);
    void client.request("consumables");
    expect(fake.sent).toHaveLength(17);
  });

  it("TeamClient: rejects actions in fight except world-follow", async () => {
    const { fake, client } = setup();
    const state = fake.session.getState();
    fake.setState({ ...state, fight: makeFight() });
    const refused = await client.request("action", "group", ["g"]);
    expect(refused.local).toBe("fight");
    expect(fake.sent).toHaveLength(0);
    void client.request("action", "world-follow", ["0"]);
    expect(fake.sent).toHaveLength(1);
    expect(fake.sent[0]).toMatch(/\|world-follow\|1\|0$/);
  });

  it("TeamClient: rejects error and foreign character replies", async () => {
    const { fake, client } = setup();
    const a = client.request("action", "unfollow", ["g"]);
    fake.receive(
      `YHT|${lineUuid(fake.sent[0] ?? "")}|{"error":"État temporairement indisponible"}`,
    );
    const err = await a;
    expect(err.local).toBe("identity");
    expect(err.status).toBe("uncertain");
    expect(err.message).toContain("Estado no disponible por ahora");

    const b = client.request("action", "unfollow", ["g"]);
    fake.receive(
      `YHT|${lineUuid(fake.sent[1] ?? "")}|{"character":"99999","status":"confirmed","message":"x"}`,
    );
    const foreign = await b;
    expect(foreign.local).toBe("identity");
    expect(foreign.status).toBe("refused");
  });

  it("TeamClient: close resolves pending as closed", async () => {
    const { client } = setup();
    const p = client.request("action", "follow", ["g"]);
    client.close();
    const reply = await p;
    expect(reply.local).toBe("closed");
    expect(client.pending()).toBe(0);
  });
});

describe("TeamDashboard", () => {
  async function flush(): Promise<void> {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  }

  function dashboardSetup() {
    const clock = createFakeClock(5000);
    const opens: Array<() => void> = [];
    const manager = createHeroesManager({
      clock,
      opener: () =>
        new Promise<void>((resolve) => {
          opens.push(resolve);
        }),
      closer: async () => {},
    });
    const fakes = new Map<SessionId, ReturnType<typeof fakeSession>>();
    const clients = new Map<SessionId, TeamClient>();
    const uuid = uuidFactory();
    const dashboard = createTeamDashboard({
      manager,
      clock,
      clients: { get: (id) => clients.get(id) },
    });
    function row(id: SessionId) {
      const found = manager.snapshot().sessions.find((r) => r.id === id);
      if (!found) throw new Error(`no row ${id}`);
      return found;
    }
    function feed(id: SessionId, event: Record<string, unknown>): void {
      const r = row(id);
      manager.receive(id, r.epoch, {
        ...event,
        sequence: r.sequence + 1,
      } as HeroEvent);
    }
    async function join(id: SessionId, characterId: string): Promise<void> {
      const done = manager.connect(id, { background: true });
      await flush();
      opens[opens.length - 1]?.();
      await done;
      feed(id, {
        type: "character",
        characterId,
        name: `Heroe${id}`,
        classId: 3,
        level: 50,
        portraitId: null,
        map: "7411",
      });
    }
    function attachClient(id: SessionId): ReturnType<typeof fakeSession> {
      const fake = fakeSession(id, clock);
      fakes.set(id, fake);
      clients.set(id, createTeamClient({ session: fake.session, clock, uuid }));
      return fake;
    }
    return { clock, manager, dashboard, join, feed, row, attachClient };
  }

  const snapshotBody = (master: number | null): Record<string, unknown> => ({
    name: "Mully",
    level: 133,
    observedAt: 1759999999999,
    hp: 1176,
    hpMax: 1176,
    energy: 7466,
    energyMax: 10000,
    pods: 10235,
    podsMax: 11191,
    kamas: "3042378",
    job: null,
    map: { id: 7438, x: 6, y: -24 },
    group: [101, 102],
    chief: 101,
    master,
    worldManaged: true,
    worldFollowing: true,
    cell: 284,
    worldBusy: null,
    fight: null,
    pa: null,
    pm: null,
  });

  it("TeamDashboard: drops snapshot of old epoch", async () => {
    const { clock, manager, dashboard, join, feed, row, attachClient } =
      dashboardSetup();
    manager.attachPrimary();
    feed("h1", { type: "world", map: "1" });
    manager.enable();
    const id = manager.add("Cuenta 2");
    await join(id, "200");
    const oldEpoch = row(id).epoch;
    const fake = attachClient(id);

    // Lectura en vuelo con la identidad `<epoch>:200`.
    const stale = dashboard.read(id);
    expect(fake.sent).toHaveLength(1);

    // La conexión cae y vuelve (otro `epoch`): la lectura vieja no puede guardarse.
    manager.disconnect(id);
    await flush();
    await join(id, "200");
    expect(row(id).epoch).toBeGreaterThan(oldEpoch);
    expect(dashboard.get(id)).toBeNull();

    fake.answer(lineUuid(fake.sent[0] ?? ""), snapshotBody(101));
    expect(await stale).toBeNull();
    expect(dashboard.get(id)).toBeNull();
    expect(dashboard.relation(id)).toBe("");

    // Una lectura con la identidad vigente sí se guarda.
    const fresh = dashboard.read(id);
    clock.advance(400); // hueco de 400 ms entre dos `read` del mismo personaje
    expect(fake.sent).toHaveLength(2);
    fake.answer(lineUuid(fake.sent[1] ?? ""), snapshotBody(101));
    expect((await fresh)?.master).toBe(101);
    expect(dashboard.get(id)?.identity).toBe(`${row(id).epoch}:200`);
    expect(dashboard.relation(id)).toBe("101");
    expect(dashboard.snapshot().entries.get(id)?.snapshot?.name).toBe("Mully");
  });

  it("TeamDashboard: refreshes every 10 s while the panel is open", async () => {
    const { clock, manager, dashboard, join, feed, attachClient } =
      dashboardSetup();
    manager.attachPrimary();
    feed("h1", { type: "world", map: "1" });
    manager.enable();
    const id = manager.add("Cuenta 2");
    await join(id, "200");
    const fake = attachClient(id);
    dashboard.setPanelOpen(true);
    expect(fake.sent).toHaveLength(1);
    clock.advance(9999);
    expect(fake.sent).toHaveLength(1);
    clock.advance(1);
    expect(fake.sent).toHaveLength(2);
    dashboard.setPanelOpen(false);
    clock.advance(60_000);
    expect(fake.sent).toHaveLength(2);
    // `world` y `fight-end` fuerzan una lectura (el `TeamClient` respeta los 400 ms).
    dashboard.notify(id, { type: "world", sequence: 9, map: "5" });
    expect(fake.sent).toHaveLength(3);
    dashboard.close();
  });
});

describe("translateServerMessage", () => {
  it("translateServerMessage: prefix with name", () => {
    expect(
      translateServerMessage("Suivi et entrée en combat activés vers Mully"),
    ).toBe("Seguimiento y entrada en combate activados hacia Mully");
    expect(translateServerMessage("Maître : Personnage occupé")).toBe(
      "Maestro: Personaje ocupado",
    );
    expect(translateServerMessage("Maître du plan")).toBe("Maestro del plan");
  });

  it("translateServerMessage: exact, quest prefixes and fallback", () => {
    expect(translateServerMessage("Groupe rejoint")).toBe(
      "Se ha unido al grupo",
    );
    // Mensajes de `travel` de la 1.8.102 que no estaban en la tabla del sprint (D18).
    expect(translateServerMessage("Carte du maître rejointe (sans coût)")).toBe(
      "Ha llegado al mapa del maestro (sin coste)",
    );
    expect(
      translateServerMessage(
        "Téléportation non confirmée ; vérifier avant toute nouvelle action",
      ),
    ).toBe("Teletransporte sin confirmar; revisa antes de repetir");
    expect(
      translateServerMessage(
        "Quête Héros non synchronisée : personnage indisponible ou éloigné du PNJ.",
      ),
    ).toBe("Misión no sincronizada: personaje ocupado o lejos del PNJ");
    expect(
      translateServerMessage(
        "Quête Héros inchangée : prérequis non remplis ou action déjà effectuée.",
      ),
    ).toBe("Misión sin cambios");
    expect(
      translateServerMessage(
        "Quête Héros synchronisée avec tes propres prérequis et récompenses.",
      ),
    ).toBe("Misión sincronizada con sus propios requisitos y recompensas");
    expect(
      translateServerMessage("3 objet(s) consommé(s), valeurs relues"),
    ).toBe("3 objeto(s) consumido(s), valores releídos");
    expect(translateServerMessage("Mensaje nuevo")).toBe(
      "Mensaje nuevo (servidor)",
    );
  });
});
