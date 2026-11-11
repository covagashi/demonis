import { describe, expect, it } from "vitest";

import { AVAILABLE_INTENTS, handleIntent } from "../../src/intents/index";
import { EMPTY_LANG } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { buildActorMenu } from "../../src/selectors/actorMenu";
import { charPickState, packet } from "../helpers";
import { enterWorld, OWN_ID, playerGm } from "../movement/harness";

describe("sprint 52: acciones menores del mundo (T4, H51)", () => {
  it("GA;617 asks the character to marry; yes sends GA618<ref> and closes the question", () => {
    const w = enterWorld();
    w.emit(playerGm(39, 297));
    // Para otro jugador no hay pregunta (`GameActionsEx.as:240`).
    w.emit("GA;617;39;39,38,-1");
    expect(w.session.getState().world.marriage).toBeNull();
    w.emit(`GA;617;${OWN_ID};${OWN_ID},39,-1`);
    expect(w.session.getState().world.marriage).toEqual({
      refId: OWN_ID,
      askedId: OWN_ID,
      otherId: 39,
    });
    expect(w.session.do({ type: "answerMarriage", accept: true }).ok).toBe(
      true,
    );
    expect(w.sent()).toEqual([`GA618${OWN_ID}`]);
    expect(w.session.getState().world.marriage).toBeNull();
    w.emit(`GA;617;${OWN_ID};${OWN_ID},39,-1`);
    w.session.do({ type: "answerMarriage", accept: false });
    expect(w.sent()).toEqual([`GA618${OWN_ID}`, `GA619${OWN_ID}`]);
    expect(w.session.do({ type: "answerMarriage", accept: true }).ok).toBe(
      false,
    );
  });

  it("setDirection sends eD only with a valid direction; straight ones need all directions", () => {
    const w = enterWorld();
    expect(w.session.do({ type: "setDirection", dir: 3 }).ok).toBe(true);
    expect(w.session.do({ type: "setDirection", dir: 9 }).ok).toBe(false);
    // Sin el bit 0x2000 de restricciones solo las diagonales (`LocalPlayer.as:739-742`).
    const straight = w.session.do({ type: "setDirection", dir: 2 });
    expect(w.sent()).toEqual(straight.ok ? ["eD3", "eD2"] : ["eD3"]);
  });

  it("freeSoul only from the tomb, and the own menu offers it instead of the direction", () => {
    const w = enterWorld();
    expect(w.session.do({ type: "freeSoul" }).ok).toBe(false);
    const ctx = {
      selfId: OWN_ID,
      lang: EMPTY_LANG,
      availableIntents: AVAILABLE_INTENTS,
      inFight: false,
    };
    const alive = w.session.getState().actors.get(OWN_ID);
    if (alive === undefined) throw new Error("sin actor");
    expect(buildActorMenu(alive, ctx).map((i) => i.id)).toContain("direction");
    // Tumba: campo 20 (`isDead()`) a 1.
    const dead = playerGm(OWN_ID, 28).split(";");
    dead[20] = "1";
    w.emit(dead.join(";"));
    const tomb = w.session.getState().actors.get(OWN_ID);
    if (tomb === undefined) throw new Error("sin actor");
    const ids = buildActorMenu(tomb, ctx).map((i) => i.id);
    expect(ids).toContain("freeSoul");
    expect(ids).not.toContain("direction");
    expect(w.session.do({ type: "freeSoul" }).ok).toBe(true);
    expect(w.sent()).toEqual(["GF"]);
  });

  it("GDE keeps the external frame per cell", () => {
    const w = enterWorld();
    w.emit("GDE|212;4");
    expect(w.session.getState().world.mapScene.externalFrames).toEqual(
      new Map([[212, 4]]),
    );
    // `AC` no cambia nada: el Flash no lo atiende.
    const before = w.session.getState();
    w.emit("AC8");
    expect(w.session.getState()).toBe(before);
  });

  it("resetCharacter sends AR<id> only for a dead character of the list", () => {
    // Campo 10 de la entrada (`isDead`, `Account.as:604`) a 1, con el contador del modo heroico.
    const state = reduce(
      charPickState(),
      packet(
        "ALK86400000|2|38;Dcuno;1;80;-1;-1;-1;,,,,;0;2;0|39;Dcdos;5;81;-1;-1;-1;,,,,;0;2;1;3",
      ),
      0,
    );
    expect(
      handleIntent(state, { type: "resetCharacter", characterId: 38 }, 0).result
        .ok,
    ).toBe(false);
    const out = handleIntent(
      state,
      { type: "resetCharacter", characterId: 39 },
      0,
    );
    expect(out.effects).toEqual([{ type: "send", line: "AR39" }]);
  });

  it("GA;2 with a number opens that cinematic; cinematicEnd closes it (T2, H29)", () => {
    const w = enterWorld();
    // Sin parámetro (`GAME_SEND_GA2_PACKET`): cambio de mapa sin cinemática.
    w.emit(`GA;2;${OWN_ID};`);
    expect(w.session.getState().world.cinematic).toBeNull();
    // Teleférico del pueblo brigandino (`InteractiveObject.kt:222`).
    w.emit(`GA;2;${OWN_ID};4`);
    expect(w.session.getState().world.cinematic).toEqual({ id: 4, seq: 1 });
    expect(w.session.getState().map).toBeNull();
    // La de otro jugador no.
    w.emit("GA;2;39;3");
    expect(w.session.getState().world.cinematic).toEqual({ id: 4, seq: 1 });
    expect(w.session.do({ type: "cinematicEnd" }).ok).toBe(true);
    expect(w.session.getState().world.cinematic).toBeNull();
    expect(w.sent()).toEqual([]);
  });
});
