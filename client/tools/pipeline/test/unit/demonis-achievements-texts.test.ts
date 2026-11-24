import { describe, expect, it } from "vitest";

import {
  ACHIEVEMENTS_TABLE,
  AchievementLocalizer,
  type CatalogEntry,
  type LangNames,
} from "../../src/data/achievements-i18n";
import { detectFrench } from "../../src/i18n/french";
import { loadTable } from "../../src/i18n/table";

/** Sprint 63, T8: textos de los logros en español. */

function lang(): LangNames {
  const fr = new Map([
    ["monster", new Map([[147, "Bouftou Royal"]])],
    ["job", new Map([[2, "Bûcheron"]])],
    ["subarea", new Map([[800, "La Bourgade"]])],
    ["area", new Map<number, string>()],
  ]);
  const es = new Map([
    ["monster", new Map([[147, "Jalató Real"]])],
    ["job", new Map([[2, "Leñador"]])],
    ["subarea", new Map([[800, "La Aldea"]])],
    ["area", new Map<number, string>()],
  ]);
  return { fr, es };
}

const ENTRIES: CatalogEntry[] = [
  {
    id: 37,
    name: "Cour du Bouftou Royal",
    description: "Vaincre le Bouftou Royal dans son donjon.",
    category: "Donjons / Boss",
    objectives: [
      {
        type: "BOSS",
        target: 147,
        count: 1,
        label: "Bouftou Royal — vaincre dans sa salle finale",
      },
      { type: "LEVEL", target: 0, count: 30, label: "Atteindre le niveau 30" },
    ],
  },
  {
    id: 100020,
    name: "Bûcheron — niveau 20",
    description: "Atteindre le niveau 20 dans le métier Bûcheron sur Demonis.",
    category: "Métiers",
    objectives: [
      { type: "JOB", target: 2, count: 20, label: "Bûcheron : niveau 20" },
    ],
  },
  {
    id: 900,
    name: "Tout le Bouftou",
    description: "Obtenir les Succès suivants.\nCour du Bouftou Royal",
    category: "Méta-succès",
    objectives: [
      { type: "META", target: 37, count: 1, label: "Cour du Bouftou Royal" },
    ],
  },
  {
    id: 200800,
    name: "Découverte : La Bourgade",
    description: "Entrer sur une carte extérieure accessible de La Bourgade.",
    category: "Exploration",
    objectives: [
      { type: "EXPLORE", target: 800, count: 1, label: "Visiter La Bourgade" },
    ],
  },
];

const TABLE = {
  categories: {
    "Donjons / Boss": "Mazmorras y jefes",
    Métiers: "Oficios",
    "Méta-succès": "Metalogros",
    Exploration: "Exploración",
  },
  names: {
    "Cour du Bouftou Royal": "Patio del Jalató Real",
    "Tout le Bouftou": "Todo el Jalató",
  },
  templates: {
    "{n} — vaincre dans sa salle finale": "{n}: derrotar en su sala final",
    "Atteindre le niveau #1": "Alcanzar el nivel #1",
    "Vaincre le {n} dans son donjon.": "Derrotar a {n} en su mazmorra.",
    "{n} — niveau #1": "{n}: nivel #1",
    "{n} : niveau #1": "{n}: nivel #1",
    "Atteindre le niveau #1 dans le métier {n} sur Demonis.":
      "Alcanzar el nivel #1 en el oficio {n} en Demonis.",
    "Obtenir les Succès suivants.": "Obtener los siguientes logros.",
    "Découverte : {n}": "Descubrimiento: {n}",
    "Entrer sur une carte extérieure accessible de {n}.":
      "Entrar en un mapa exterior accesible de {n}.",
    "Visiter {n}": "Visitar {n}",
  },
};

describe("demonis-achievements-texts (sprint 63, T8)", () => {
  it("translates names, templates with lang names, lines and metas", () => {
    const loc = new AchievementLocalizer(ENTRIES, lang(), TABLE);
    const out = loc.build();
    expect(loc.missingCount).toBe(0);
    expect(out.categories).toEqual({
      "Donjons / Boss": "Mazmorras y jefes",
      Métiers: "Oficios",
      "Méta-succès": "Metalogros",
      Exploration: "Exploración",
    });
    expect(out.texts).toMatchObject({
      "Bouftou Royal — vaincre dans sa salle finale":
        "Jalató Real: derrotar en su sala final",
      "Atteindre le niveau 30": "Alcanzar el nivel 30",
      "Vaincre le Bouftou Royal dans son donjon.":
        "Derrotar a Jalató Real en su mazmorra.",
      "Bûcheron — niveau 20": "Leñador: nivel 20",
      "Atteindre le niveau 20 dans le métier Bûcheron sur Demonis.":
        "Alcanzar el nivel 20 en el oficio Leñador en Demonis.",
      "Obtenir les Succès suivants.\nCour du Bouftou Royal":
        "Obtener los siguientes logros.\nPatio del Jalató Real",
      "Découverte : La Bourgade": "Descubrimiento: La Aldea",
      "Visiter La Bourgade": "Visitar La Aldea",
    });
    expect(out.terms).toMatchObject({
      "Jalató Real": "Bouftou Royal",
      Leñador: "Bûcheron",
      "La Aldea": "La Bourgade",
      "Patio del Jalató Real": "Cour du Bouftou Royal",
      Oficios: "Métiers",
    });
  });

  it("reports what it cannot translate instead of guessing", () => {
    const loc = new AchievementLocalizer(
      [
        {
          id: 1,
          name: "Chasseur de Chaos",
          description: "Atteindre le niveau 10. Vaincre le Chaos.",
          category: "Inconnue",
          objectives: [],
        },
      ],
      lang(),
      TABLE,
    );
    const out = loc.build();
    expect(out.texts["Chasseur de Chaos"]).toBeUndefined();
    expect(
      Object.fromEntries([...loc.missing].map(([k, v]) => [k, [...v]])),
    ).toEqual({
      categories: ["Inconnue"],
      names: ["Chasseur de Chaos"],
      descriptions: ["Atteindre le niveau 10.", "Vaincre le Chaos."],
    });
  });

  it("the table has no French on the Spanish side and no long dashes", () => {
    const table = loadTable(ACHIEVEMENTS_TABLE);
    const bad: string[] = [];
    for (const section of Object.values(table)) {
      for (const es of Object.values(section)) {
        if (es.includes("—") || detectFrench(es) !== null) bad.push(es);
      }
    }
    expect(bad).toEqual([]);
    expect(Object.keys(table.categories ?? {})).toHaveLength(10);
  });
});
