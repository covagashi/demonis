import { describe, expect, it } from "vitest";

import { NOOB_AREA_MUSIC_ID } from "../../src/index";
import { handleIntent } from "../../src/intents/index";
import { enterWorld } from "../movement/harness";

describe("sprint 53: bienvenida tras crear personaje (H75)", () => {
  it("TB opens the intro cinematic 8; its end opens the welcome window; OK closes it", () => {
    const w = enterWorld();
    expect(w.session.getState().world.gameBegin).toBeNull();
    w.emit("TB");
    expect(w.session.getState().world.gameBegin).toBe("cinematic");
    expect(w.session.getState().world.cinematic).toEqual({ id: 8, seq: 1 });
    // Mientras suena el vídeo no hay ventana que aceptar.
    expect(w.session.do({ type: "gameBeginOk" }).ok).toBe(false);
    expect(w.session.do({ type: "cinematicEnd" }).ok).toBe(true);
    expect(w.session.getState().world.cinematic).toBeNull();
    expect(w.session.getState().world.gameBegin).toBe("welcome");
    expect(w.session.do({ type: "gameBeginOk" }).ok).toBe(true);
    expect(w.session.getState().world.gameBegin).toBeNull();
    // Ni la cinemática ni la ventana mandan nada al servidor.
    expect(w.sent()).toEqual([]);
    expect(NOOB_AREA_MUSIC_ID).toBe(129);
  });

  it("a cinematic that is not the intro leaves gameBegin alone", () => {
    const w = enterWorld();
    w.emit("GA;2;1;4");
    w.session.do({ type: "cinematicEnd" });
    expect(w.session.getState().world.gameBegin).toBeNull();
  });
});

describe("sprint 53: enlace de misión del pergamino (H73)", () => {
  it("acceptDocumentQuest sends GA034<id> and dV and closes the document", () => {
    const w = enterWorld();
    w.emit("dCK61_0802081743");
    expect(w.session.getState().world.document).toBe("61_0802081743");
    const out = handleIntent(
      w.session.getState(),
      { type: "acceptDocumentQuest", questId: 29 },
      0,
    );
    expect(out.effects).toEqual([
      { type: "send", line: "GA03429" },
      { type: "send", line: "dV" },
    ]);
    expect(out.state.world.document).toBeNull();
  });

  it("is refused without an open document or with a bad id", () => {
    const w = enterWorld();
    expect(w.session.do({ type: "acceptDocumentQuest", questId: 29 }).ok).toBe(
      false,
    );
    w.emit("dCK61_0802081743");
    expect(w.session.do({ type: "acceptDocumentQuest", questId: 0 }).ok).toBe(
      false,
    );
    expect(w.session.getState().world.document).toBe("61_0802081743");
  });
});
