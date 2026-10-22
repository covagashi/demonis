import type { ActorWire } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { selectActorLabel } from "../../src/actors/label";
import { createActorLang } from "../../src/actors/lang";
import {
  type Actor,
  LABEL_COLOR_CHARACTER,
  LABEL_COLOR_OTHER,
  NPC_ALIGNMENT_COLORS,
} from "../../src/actors/types";
import { EMPTY_LANG } from "../../src/lang/types";
import type { SessionState } from "../../src/state/types";
import { makeFight, worldState } from "../helpers";
import {
  collector,
  fighterCollector,
  fighterMonster,
  fighterPlayer,
  group,
  merchant,
  monster,
  mutant,
  npc,
  parkMount,
  player,
  prism,
  TEST_LANG,
} from "./wires";

const lang = createActorLang(TEST_LANG);
const outside: SessionState = worldState();
const fighting: SessionState = { ...outside, fight: makeFight() };

function wrap(wire: ActorWire): Actor {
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

function label(wire: ActorWire, state = outside, l = lang) {
  return selectActorLabel(wrap(wire), state, l);
}

describe("label (sprint 13 T3)", () => {
  it("label: monster group sorted by level with total", () => {
    const g = label(group({ id: 1 }));
    expect(g).toEqual({
      lines: ["Dragodinde Rousse Sauvage (8)", "Dragodinde Amande Sauvage (5)"],
      title: "Niveau 13",
      color: 0xffff99,
    });
    expect(g?.stars).toBeUndefined();
    // Estrellas y empate de niveles (orden del paquete).
    const base = group({ id: 2 });
    const [m0, m1] = base.members;
    if (m0 === undefined || m1 === undefined) throw new Error("sin miembros");
    const tied = label(
      group({
        id: 2,
        bonus: 40,
        members: [
          { ...m0, level: 6 },
          { ...m1, level: 6 },
        ],
      }),
    );
    expect(tied?.lines).toEqual([
      "Dragodinde Amande Sauvage (6)",
      "Dragodinde Rousse Sauvage (6)",
    ]);
    expect(tied?.title).toBe("Niveau 12");
    expect(tied?.stars).toBe(40);
    // Color del último miembro con alineación distinta de -1.
    const aligned = label(
      group({
        id: 3,
        members: [
          { ...m0, templateId: 300, level: 3 },
          { ...m1, templateId: 200, level: 2 },
        ],
      }),
    );
    expect(aligned?.color).toBe(NPC_ALIGNMENT_COLORS[1]);
    // Sin lang: ids en texto, título con el valor por defecto.
    const bare = label(group({ id: 4 }), outside, createActorLang(EMPTY_LANG));
    expect(bare?.lines).toEqual(["200 (8)", "171 (5)"]);
    expect(bare?.title).toBe("Nivel 13");
  });

  it("label: player with guild two lines", () => {
    const guild = { name: "Los Tofus", emblem: null };
    expect(label(player({ id: 5, name: "Dcuno", guild }))).toEqual({
      lines: ["Dcuno", "Los Tofus"],
      color: LABEL_COLOR_CHARACTER,
    });
    expect(label(player({ id: 5, name: "Dcuno" }))?.lines).toEqual(["Dcuno"]);
    // En pelea: una línea con el nivel (`levelPlusId - id`).
    const alignment = {
      index: 0,
      value: 0,
      grade: 0,
      levelPlusId: 105,
      fallen: false,
    };
    expect(
      label(player({ id: 5, name: "Dcuno", guild, alignment }), fighting),
    ).toEqual({ lines: ["Dcuno (100)"], color: LABEL_COLOR_CHARACTER });
    // Sin nivel conocido, sin paréntesis.
    expect(label(player({ id: 5, name: "Dcuno" }), fighting)?.lines).toEqual([
      "Dcuno",
    ]);
    expect(
      label(fighterPlayer({ id: 6, name: "Aeren", level: 77 }))?.lines,
    ).toEqual(["Aeren (77)"]);
    expect(label(merchant({ id: 7 }))).toEqual({
      lines: ["Tendero"],
      color: LABEL_COLOR_CHARACTER,
    });
  });

  it("label: park mount and collector from lang", () => {
    expect(label(parkMount({ id: 1 }))).toEqual({
      lines: [
        "Monture de Sans Maitre",
        "Dragodinde Amande Sauvage",
        "Niveau 5",
      ],
      color: LABEL_COLOR_CHARACTER,
    });
    // Sin texto en el lang: solo el nombre del modelo.
    const noText = createActorLang({ ...TEST_LANG, lang: {} });
    expect(label(parkMount({ id: 1 }), outside, noText)?.lines).toEqual([
      "Dragodinde Amande Sauvage",
    ]);
    expect(label(collector({ id: 2 }))).toEqual({
      lines: ["Ael Do'Anister", "Los Tofus"],
      color: LABEL_COLOR_OTHER,
    });
    expect(label(fighterCollector({ id: 3, level: 20 }))).toEqual({
      lines: ["Ael Do'Anister (20)"],
      color: LABEL_COLOR_OTHER,
    });
  });

  it("label: npc monster prism and mutant", () => {
    expect(label(npc({ id: 1 }))).toEqual({
      lines: ["Hersa Griffe Sombre "],
      color: LABEL_COLOR_OTHER,
    });
    expect(
      label(npc({ id: 1 }), outside, createActorLang(EMPTY_LANG))?.lines,
    ).toEqual(["192"]);
    // Grado 2 de la plantilla 171: nivel 26; la alineación -1 da el color por defecto.
    expect(label(monster({ id: 2, templateId: 171, grade: 2 }))).toEqual({
      lines: ["Dragodinde Amande Sauvage (26)"],
      color: LABEL_COLOR_OTHER,
    });
    // Grado que el lang no tiene: sin paréntesis.
    expect(label(monster({ id: 2, templateId: 171, grade: 5 }))?.lines).toEqual(
      ["Dragodinde Amande Sauvage"],
    );
    expect(label(fighterMonster({ id: 3, templateId: 300, grade: 1 }))).toEqual(
      {
        lines: ["Bouftou Bonta (3)"],
        color: NPC_ALIGNMENT_COLORS[1],
      },
    );
    expect(label(prism({ id: 4, alignment: 2 }))).toEqual({
      lines: ["Prisma"],
      color: NPC_ALIGNMENT_COLORS[2],
    });
    expect(label(prism({ id: 4, alignment: 9 }))?.color).toBe(
      LABEL_COLOR_OTHER,
    );
    expect(label(mutant({ id: 5 }))).toBeNull();
  });

  it("label: memoized by actor lang and fight flag", () => {
    const a = wrap(group({ id: 1 }));
    const first = selectActorLabel(a, outside, lang);
    expect(selectActorLabel(a, outside, lang)).toBe(first);
    expect(selectActorLabel(a, { ...outside }, lang)).toBe(first);
    expect(selectActorLabel(a, fighting, lang)).not.toBe(first);
  });
});
