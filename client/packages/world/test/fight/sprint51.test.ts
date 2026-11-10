import { Container } from "pixi.js";
import { describe, expect, it } from "vitest";

import { Bubbles } from "../../src/fight/Bubbles";
import { withoutFightAnimations } from "../../src/fight/fightAnimations";
import type { FxCommand } from "../../src/types";

const text = (): Container => {
  const c = new Container();
  Object.defineProperty(c, "width", { value: 40 });
  Object.defineProperty(c, "height", { value: 12 });
  return c;
};

describe("sprint 51: bocadillos y caritas (H34, H57)", () => {
  it("a new speech bubble replaces the previous one of the same actor and fades out", () => {
    const overlay = new Container();
    const b = new Bubbles(
      overlay,
      { view: () => undefined },
      {
        createText: text,
        createSpeechText: text,
      },
    );
    b.speech(
      { seq: 1, actorId: 7, kind: "say", text: "Hola", durationMs: 4200 },
      0,
    );
    b.speech(
      { seq: 2, actorId: 7, kind: "think", text: "Mmm", durationMs: 4150 },
      100,
    );
    b.speech(
      { seq: 3, actorId: 8, kind: "say", text: "Eh", durationMs: 4100 },
      100,
    );
    b.smiley(
      { seq: 4, actorId: 7, kind: "smiley", smiley: 3, durationMs: 3000 },
      100,
    );
    expect(b.labels().sort()).toEqual(["smiley:7", "speech:7", "speech:8"]);
    b.tick(3200);
    expect(b.labels().sort()).toEqual(["speech:7", "speech:8"]);
    b.tick(4300);
    expect(b.labels()).toEqual([]);
  });
});

describe("sprint 51: animaciones de pelea (H46)", () => {
  it("withoutFightAnimations drops spell effects, critical clips and hit and die anims", () => {
    const cmds: FxCommand[] = [
      {
        kind: "spell",
        casterId: 1,
        casterCell: 10,
        cell: 20,
        gfx: "100",
        level: 1,
        displayType: 0,
        casterAnim: "anim0",
        inFront: false,
      },
      { kind: "points", actorId: 2, text: " -12", style: "damage" },
      { kind: "casterAnim", actorId: 2, anim: "die", blockMs: 1500 },
      { kind: "remove", actorId: 2 },
      { kind: "casterAnim", actorId: 1, anim: "hit", blockMs: 0 },
      { kind: "casterAnim", actorId: 1, anim: "anim1", blockMs: 600 },
      { kind: "extraClip", actorId: 1, clip: "critical", durationMs: 5000 },
      { kind: "extraClip", actorId: 1, clip: "turn", durationMs: 1000 },
    ];
    expect(withoutFightAnimations(cmds).map((c) => c.kind)).toEqual([
      "points",
      "remove",
      "casterAnim",
      "extraClip",
    ]);
  });
});
