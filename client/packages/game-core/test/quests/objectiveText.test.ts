import { describe, expect, it } from "vitest";

import { objectiveText } from "../../src/quests/objectiveText";
import { questView } from "../../src/quests/questView";

const lang = {
  quests: {
    Q: {
      q: { 613: "La maire de glace" },
      s: {
        1201: {
          d: "Habla con la alcaldesa.",
          n: "La alcaldesa me ayuda",
          r: [null, 75, [[306, 2]], null, null, null],
        },
        1300: { d: "", n: "null", r: [150, null, null, null, null, null] },
      },
      o: {
        3994: { t: 0, p: ["Hablar con Maire Cantile"], x: -77, y: -42 },
        4000: { t: 3, p: [449, 306, 1] },
      },
      t: {
        0: "#1",
        1: "Ve a ver a #1",
        3: "Entrega a #1: x#3 #2",
        5: "Descubre la zona: #1",
        6: "Vence a x#2 #1 en un solo combate",
      },
    },
  },
  npc: { N: { d: { 449: { n: "Erty Trapchet" } } } },
  items: { I: { u: { 306: { n: "Flor del diente de león diabólico" } } } },
  monsters: { M: { 47: { n: "Piou rojo" } } },
  maps: { MA: { sa: { 3: { n: "Campos de Astrub" } } } },
};

describe("objectiveText", () => {
  it("objectiveText resolves npc item and quantity for type 3", () => {
    expect(objectiveText({ t: 3, p: [449, 306, 1] }, lang)).toBe(
      "Entrega a Erty Trapchet: x1 Flor del diente de león diabólico",
    );
  });

  it("objectiveText falls back to raw param", () => {
    // PNJ y objeto fuera del lang: se muestra el parámetro tal cual.
    expect(objectiveText({ t: 3, p: [9999, 8888, 4] }, lang)).toBe(
      "Entrega a 9999: x4 8888",
    );
    expect(objectiveText({ t: 1, p: ["Maire"] }, lang)).toBe(
      "Ve a ver a Maire",
    );
    // Subárea por número o texto.
    expect(objectiveText({ t: 5, p: [3] }, lang)).toBe(
      "Descubre la zona: Campos de Astrub",
    );
    expect(objectiveText({ t: 5, p: ["Zona libre"] }, lang)).toBe(
      "Descubre la zona: Zona libre",
    );
    // Sin plantilla para el tipo: parámetros unidos.
    expect(objectiveText({ t: 77, p: ["a", 2] }, lang)).toBe("a 2");
    // Sin lang de misiones.
    expect(objectiveText({ t: 0, p: ["Hola"] }, {})).toBe("Hola");
  });

  it("resolves monster and plain text types", () => {
    expect(objectiveText({ t: 6, p: [47, 2] }, lang)).toBe(
      "Vence a x2 Piou rojo en un solo combate",
    );
    expect(objectiveText({ t: 0, p: ["Hablar con Maire Cantile"] }, lang)).toBe(
      "Hablar con Maire Cantile",
    );
  });
});

describe("questView", () => {
  it("builds name, step with rewards and objectives", () => {
    const view = questView(
      {
        id: 613,
        currentStep: 1201,
        objectives: [
          { id: 3994, done: false },
          { id: 4000, done: true },
          { id: 1, done: false },
        ],
        previousStep: null,
        nextStep: 1300,
        dialogId: 32014,
        dialogParams: "",
      },
      lang,
    );
    expect(view.name).toBe("La maire de glace");
    expect(view.step).toEqual({
      name: "La alcaldesa me ayuda",
      description: "Habla con la alcaldesa.",
      rewards: {
        xp: 0,
        kamas: 75,
        items: [
          { id: 306, quantity: 2, name: "Flor del diente de león diabólico" },
        ],
      },
    });
    expect(view.objectives).toEqual([
      {
        text: "Hablar con Maire Cantile",
        done: false,
        position: { x: -77, y: -42 },
      },
      {
        text: "Entrega a Erty Trapchet: x1 Flor del diente de león diabólico",
        done: true,
      },
      { text: "Objetivo 1", done: false },
    ]);
    // El literal `null` del lang cuenta como sin nombre.
    expect(view.nextName).toBe("");
    expect(view.previousName).toBeNull();
  });
});
