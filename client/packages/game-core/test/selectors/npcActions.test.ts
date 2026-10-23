import { describe, expect, it } from "vitest";

import type { Actor } from "../../src/actors/types";
import type { LangData } from "../../src/lang/types";
import { selectNpcActions } from "../../src/selectors/npcActions";
import { npc, player } from "../actors/wires";

function actorOf(wire: Actor["wire"]): Actor {
  return {
    id: wire.id,
    cell: wire.cell,
    dir: wire.dir,
    kind: wire.type,
    wire,
    addedSeq: 1,
    movement: null,
    anim: null,
  };
}

const LANG = {
  npc: {
    N: {
      d: {
        "1": { a: [1, 2, 3], n: "A" },
        "2": { a: [3, 5, 6], n: "B" },
        "3": { a: [2, 4, 3], n: "C" },
        "4": { a: [3, 8, 99], n: "D" },
      },
      a: {
        "1": "Comprar/Vender",
        "2": "Intercambiar",
        "3": "Hablar",
        "4": "Dejar/Recoger a una mascota",
        "5": "Vender",
        "6": "Comprar",
        "8": "Intercambiar una montura",
      },
    },
  },
} as unknown as LangData;

describe("selectNpcActions", () => {
  it("maps npc lang actions to intents", () => {
    const one = selectNpcActions(actorOf(npc({ id: -5, templateId: 1 })), LANG);
    expect(one).toEqual([
      {
        id: 1,
        label: "Comprar/Vender",
        intent: { kind: "openNpcShop", actorId: -5 },
      },
      {
        id: 2,
        label: "Intercambiar",
        intent: { kind: "npcTrade", actorId: -5 },
      },
      { id: 3, label: "Hablar", intent: { kind: "talkTo", actorId: -5 } },
    ]);
    const two = selectNpcActions(actorOf(npc({ id: -6, templateId: 2 })), LANG);
    // 5 «Vender» y 6 «Comprar» son el mercadillo (`ER10`/`ER11`, AS2
    // `dofus/datacenter/NonPlayableCharacter.as:88-91`), del sprint 25: sin intención.
    expect(two.map((a) => [a.id, a.intent?.kind ?? null])).toEqual([
      [3, "talkTo"],
      [5, null],
      [6, null],
    ]);
  });

  it("keeps unknown actions without intent", () => {
    const three = selectNpcActions(
      actorOf(npc({ id: -7, templateId: 3 })),
      LANG,
    );
    // Orden del lang conservado; la 4 (mascotas) no tiene intención.
    expect(three.map((a) => [a.id, a.intent?.kind ?? null])).toEqual([
      [2, "npcTrade"],
      [4, null],
      [3, "talkTo"],
    ]);
    const four = selectNpcActions(
      actorOf(npc({ id: -8, templateId: 4 })),
      LANG,
    );
    expect(four[1]).toEqual({
      id: 8,
      label: "Intercambiar una montura",
      intent: null,
    });
    // Sin texto en el lang: etiqueta de reserva.
    expect(four[2]).toEqual({ id: 99, label: "Acción 99", intent: null });
  });

  it("returns nothing for non-npc actors and unknown templates", () => {
    expect(selectNpcActions(actorOf(player({ id: 1 })), LANG)).toEqual([]);
    expect(
      selectNpcActions(actorOf(npc({ id: -9, templateId: 777 })), LANG),
    ).toEqual([]);
  });
});
