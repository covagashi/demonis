import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import {
  deepFreeze,
  feed,
  LOGIN_OK,
  loginState,
  packet,
  SELECT_AND_ENTER,
  TICKET_AND_LIST,
} from "../helpers";

const run = (state: SessionState, lines: readonly string[]) =>
  feed(reduce, state, lines);

/** Estado `serverPick` tras el login completo. */
const serverPick = () => run(loginState(), LOGIN_OK);
/** Estado `charPick`. */
const charPick = () => run(serverPick(), TICKET_AND_LIST);

describe("reduce", () => {
  it("reduce: login/ok golden ends in serverPick with servers and isGm", () => {
    const state = serverPick();
    expect(state.phase).toBe("serverPick");
    expect(state.account).toMatchObject({
      isGm: true,
      nickname: "Dcuno",
      community: 0,
      secretQuestion: "DOFUS?",
      needsNickname: false,
      queuePosition: null,
      lastError: null,
      subscriptionMs: 86400000,
      serverCharacters: [{ id: 2, characters: 1 }],
    });
    expect(state.account?.servers).toEqual([
      { id: 1, state: 0, completion: 110, canLog: true },
      { id: 2, state: 1, completion: 110, canLog: true },
    ]);
  });

  it("reduce: login/bad-password golden stores AlEf", () => {
    const state = run(loginState(), [LOGIN_OK[0], "AlEf"]);
    expect(state.phase).toBe("login");
    expect(state.account?.lastError).toEqual({ code: "f" });
  });

  it("reduce: account/ticket-and-list golden ends in charPick", () => {
    const afterAyk = run(serverPick(), TICKET_AND_LIST.slice(0, 1));
    expect(afterAyk.phase).toBe("serverPick");
    expect(afterAyk.account).toMatchObject({
      gameEndpoint: { host: "127.0.0.1", port: 15555 },
      ticket: "17",
      serverError: null,
    });
    const state = charPick();
    expect(state.phase).toBe("charPick");
    expect(state.account?.characters).toHaveLength(1);
    expect(state.account?.characters?.[0]).toMatchObject({
      id: 38,
      name: "Dcuno",
      dead: false,
    });
    expect(state.account?.subscriptionMs).toBe(86400000);
  });

  it("reduce: char/select-and-enter golden ends in world with map loaded", () => {
    const entering = run(charPick(), SELECT_AND_ENTER.slice(0, 3));
    expect(entering.phase).toBe("entering");
    expect(entering.map).toEqual({
      id: 10298,
      date: "0802221745",
      keyHex: "3a045c1f",
      loaded: false,
      objectFrames: new Map(),
      objectInteractive: new Map(),
    });
    const state = run(entering, SELECT_AND_ENTER.slice(3));
    expect(state.phase).toBe("world");
    expect(state.map?.loaded).toBe(true);
    expect(state.character).toEqual({
      id: 38,
      name: "Dcuno",
      level: 1,
      classId: 8,
      sex: 0,
      gfx: 80,
      colors: [-1, -1, -1],
      itemsWire: [],
      // sprint 11: AR llega después de ASK; hasta entonces 0.
      restrictions: 0,
    });
  });

  it("reduce: AlEr sets needsNickname and keeps phase login", () => {
    const state = run(loginState(), ["AlEr"]);
    expect(state.phase).toBe("login");
    expect(state.account?.needsNickname).toBe(true);
    expect(state.account?.lastError).toEqual({ code: "r" });
    const same = run(loginState(), ["AlEs"]);
    expect(same.account?.needsNickname).toBe(true);
    // Tras el apodo el servidor repite la secuencia y `AlK` lo limpia.
    const cleared = run(state, ["AdDcuno", "AlK0"]);
    expect(cleared.account).toMatchObject({
      needsNickname: false,
      lastError: null,
      isGm: false,
    });
  });

  it("reduce: queue position moves login to queue and back", () => {
    const queued = run(loginState(), ["Af3|5|2|1|-1"]);
    expect(queued.phase).toBe("queue");
    expect(queued.account?.queuePosition).toBe(3);
    const again = run(queued, ["Af2|5|2|1|-1"]);
    expect(again.phase).toBe("queue");
    expect(again.account?.queuePosition).toBe(2);
    const back = run(again, ["Af0|0|0|1|-1"]);
    expect(back.phase).toBe("login");
    expect(back.account?.queuePosition).toBe(0);
    const ok = run(queued, ["AlK0"]);
    expect(ok.phase).toBe("login");
    expect(ok.account?.queuePosition).toBeNull();
  });

  it("reduce: the game Af does not change the phase", () => {
    const state = deepFreeze(charPick());
    expect(reduce(state, packet("Af1|1|1|1|2"), 0)).toBe(state);
    const picking = deepFreeze(serverPick());
    expect(reduce(picking, packet("Af1|1|1|1|2"), 0)).toBe(picking);
  });

  it("reduce: autoSelect server picks only an online server", () => {
    const online = run(loginState({ serverId: 2 }), LOGIN_OK);
    expect(online.phase).toBe("serverPick");
    expect(online.account?.selectedServerId).toBe(2);
    expect(online.account?.autoSelect.serverId).toBeNull();

    const offline = run(loginState({ serverId: 1 }), LOGIN_OK);
    expect(offline.account?.selectedServerId).toBeNull();
    expect(offline.account?.autoSelect.serverId).toBe(1);

    const missing = run(loginState({ serverId: 9 }), LOGIN_OK);
    expect(missing.account?.selectedServerId).toBeNull();
    expect(missing.account?.autoSelect.serverId).toBe(9);

    // Con un servidor ya elegido, no se pisa.
    const taken = run(online, ["AxK86400000|2,1"]);
    expect(taken.account?.selectedServerId).toBe(2);
  });

  it("reduce: autoSelect character enters only if present and alive", () => {
    const base = run(loginState({ serverId: 2, characterId: 38 }), [
      ...LOGIN_OK,
      "AYK127.0.0.1:15555;17",
    ]);
    const entering = run(base, [
      "ALK86400000|1|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;0",
    ]);
    expect(entering.phase).toBe("entering");
    expect(entering.account?.autoSelect.characterId).toBeNull();
    expect(entering.account?.lastSelectError).toBe(false);
    expect(entering.account?.characters).toHaveLength(1);

    const absent = run(base, [
      "ALK86400000|1|39;Dcdos;1;80;-1;-1;-1;,,,,;0;2;0",
    ]);
    expect(absent.phase).toBe("charPick");
    expect(absent.account?.autoSelect.characterId).toBe(38);

    const dead = run(base, [
      "ALK86400000|1|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;1;3",
    ]);
    expect(dead.phase).toBe("charPick");
    expect(dead.account?.autoSelect.characterId).toBe(38);
  });

  it("reduce: ASK in world keeps phase world", () => {
    const world = run(charPick(), SELECT_AND_ENTER);
    const next = run(world, ["ASK|39|Dcdos|5|3|1|31|-1|-1|-1|"]);
    expect(next.phase).toBe("world");
    expect(next.character).toMatchObject({ id: 39, name: "Dcdos", level: 5 });
    expect(next.map).toBe(world.map);
  });

  it("reduce: ASK in serverPick (fight rejoin) goes to entering", () => {
    const state = run(serverPick(), [
      "AYK127.0.0.1:15555;17",
      "ASK|38|Dcuno|1|8|0|80|-1|-1|-1|",
    ]);
    expect(state.phase).toBe("entering");
    expect(state.character?.id).toBe(38);
  });

  it("reduce: unknown and malformed return the same object", () => {
    const state = deepFreeze(charPick());
    const lines = ["ZZZ-nada", "", "ALKmal", "GDM|1|2", "fC3", "BN", "HG"];
    for (const line of lines) {
      expect(reduce(state, packet(line), 0), line).toBe(state);
    }
    expect(packet("ZZZ-nada").kind).toBe("unknown");
    expect(packet("ALKmal").kind).toBe("malformed");
  });
});

describe("reduce (resto de la tabla)", () => {
  it("reduce: login errors other than r and s only store lastError", () => {
    const state = run(loginState(), ["AlEd"]);
    expect(state.phase).toBe("login");
    expect(state.account?.lastError).toEqual({ code: "d" });
    expect(state.account?.needsNickname).toBe(false);
    const version = run(loginState(), ["AlEv1.43.7"]);
    expect(version.account?.lastError).toEqual({
      code: "v",
      version: "1.43.7",
    });
    const ban = run(loginState(), ["AlEk0|2|15"]);
    expect(ban.account?.lastError).toEqual({
      code: "k",
      ban: { days: 0, hours: 2, minutes: 15 },
    });
    // En otra fase sigue guardándose.
    const late = run(charPick(), ["AlEd"]);
    expect(late.phase).toBe("charPick");
    expect(late.account?.lastError).toEqual({ code: "d" });
  });

  it("reduce: packets without an account leave the idle state untouched", () => {
    const noAccount = deepFreeze({
      ...loginState(),
      phase: "idle" as const,
      account: null,
    });
    for (const line of ["AlEf", "AdDcuno", "Af3|1|1|1|-1", "AlK1", "ASE"]) {
      expect(reduce(noAccount, packet(line), 0), line).toBe(noAccount);
    }
  });

  it("reduce: a server error clears the selection and AYK clears the error", () => {
    const picking = serverPick();
    const withSel: SessionState = {
      ...picking,
      account: picking.account && { ...picking.account, selectedServerId: 2 },
    };
    const failed = run(withSel, ["AXEf1|2|"]);
    expect(failed.phase).toBe("serverPick");
    expect(failed.account).toMatchObject({
      selectedServerId: null,
      serverError: { code: "f", servers: [1, 2] },
    });
    const ok = run(failed, ["AYK127.0.0.1:15555;17"]);
    expect(ok.account?.serverError).toBeNull();
  });

  it("reduce: ticket answers store lastError only when they matter", () => {
    const state = run(serverPick(), ["AYK127.0.0.1:15555;17", "HG"]);
    expect(run(state, ["ATK0"]).account?.lastError).toBeNull();
    expect(run(state, ["ATK1abcdef"]).account?.lastError).toEqual({
      code: "encrypted",
    });
    expect(run(state, ["ATE"]).account?.lastError).toEqual({ code: "ATE" });
    const same = deepFreeze(state);
    expect(reduce(same, packet("ATK0"), 0)).toBe(same);
  });

  it("reduce: character list errors and flags", () => {
    const state = charPick();
    expect(run(state, ["AAEa"]).account?.lastCreateError).toBe("a");
    expect(run(state, ["AAEf"]).account?.lastCreateError).toBe("f");
    const created = run(run(state, ["AAEa"]), ["AAK"]);
    expect(created.account?.lastCreateError).toBeNull();
    expect(run(state, ["ADE"]).account?.lastDeleteError).toBe(true);
    const failed = run(state, ["ASE"]);
    expect(failed.phase).toBe("charPick");
    expect(failed.account?.lastSelectError).toBe(true);
    // ASE estando en `entering` vuelve a la lista.
    const entering: SessionState = { ...state, phase: "entering" };
    expect(reduce(entering, packet("ASE"), 0).phase).toBe("charPick");
    // Un `ALK` nuevo (tras crear) sigue en charPick y refresca la lista.
    const refreshed = run(state, [
      "ALK86400000|2|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;0|40;Dcnuevo;1;80;-1;-1;-1;,,,,;0;2;0",
    ]);
    expect(refreshed.phase).toBe("charPick");
    expect(refreshed.account?.characters).toHaveLength(2);
  });

  it("reduce: GDM in the world resets loaded and GDK sets it again", () => {
    const world = run(charPick(), SELECT_AND_ENTER);
    const moved = run(world, ["GDM|7423|0802221745|aa11"]);
    expect(moved.phase).toBe("world");
    expect(moved.map).toEqual({
      id: 7423,
      date: "0802221745",
      keyHex: "aa11",
      loaded: false,
      objectFrames: new Map(),
      objectInteractive: new Map(),
    });
    const loaded = run(moved, ["GDK"]);
    expect(loaded.phase).toBe("world");
    expect(loaded.map?.loaded).toBe(true);
    // GDM y GDK antes de `entering` se ignoran.
    const early = deepFreeze(charPick());
    expect(reduce(early, packet("GDK"), 0)).toBe(early);
    expect(reduce(early, packet("GDM|1|2|3"), 0)).toBe(early);
  });

  it("reduce: reducers never mutate frozen states", () => {
    let state = deepFreeze(loginState({ serverId: 2, characterId: 38 }));
    for (const line of [...LOGIN_OK, ...TICKET_AND_LIST, ...SELECT_AND_ENTER]) {
      state = deepFreeze(reduce(state, packet(line), 0));
    }
    expect(state.phase).toBe("world");
  });
});
