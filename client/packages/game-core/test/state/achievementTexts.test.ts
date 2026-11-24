import { describe, expect, it } from "vitest";

import { sanitizeServerHtml } from "../../src/chat/sanitize";
import type { ChatLine } from "../../src/chat/types";
import { createAchievementsState } from "../../src/state/achievements";
import {
  createAchievementChatLocalizer,
  createAchievementLocalizer,
  parseAchievementTexts,
  translateAchievementQuery,
} from "../../src/state/achievementTexts";

/** Sprint 63, T8: los textos del servidor se cambian por los del pipeline. */
const TEXTS = {
  categories: { Progression: "Progresión" },
  texts: {
    Débutant: "Principiante",
    "Atteindre le niveau 10.": "Alcanzar el nivel 10.",
    "Atteindre le niveau 10": "Alcanzar el nivel 10",
    "Chasseur de Bouftou Royal": "Cazador de Jalató Real",
  },
  terms: {
    Leñador: "Bûcheron",
    "Jalató Real": "Bouftou Royal",
    "Cazador de Jalató Real": "Chasseur de Bouftou Royal",
    Jalacools: "Boufcools",
    nivel: "niveau",
    "La Aldea": "La Bourgade",
    "Bichejos de la Aldea": "Bestioles de la Bourgade",
  },
};

function french() {
  return {
    ...createAchievementsState(),
    list: {
      page: 0,
      pages: 1,
      category: 1,
      filter: 0,
      categories: [
        { name: "Síntesis", done: 1, total: 2, points: 1 },
        { name: "Progression", done: 1, total: 2, points: 1 },
      ],
      summary: "1 / 2 terminados",
      points: 1,
      query: "",
      entries: [
        {
          id: 3,
          name: "Débutant",
          state: 2 as const,
          done: 1,
          total: 1,
          level: 10,
          points: 1,
          sourceId: 3,
          description: "Atteindre le niveau 10.",
          percent: 100,
        },
      ],
    },
    detail: {
      id: 3,
      name: "Débutant",
      state: 2 as const,
      description: "Atteindre le niveau 10.",
      objectives: [{ label: "Atteindre le niveau 10.", value: 10, count: 10 }],
      reward: "500 XP · 30 kamas · 1 puntos de logros",
      scope: "Vinculado al personaje",
      conditions: ["Validado : Atteindre le niveau 10."],
    },
    rewards: {
      summary: "",
      entries: [{ id: 3, name: "Débutant", reward: "500 XP" }],
    },
    pinned: {
      entries: [
        {
          id: 3,
          name: "Débutant",
          state: 2 as const,
          lines: [{ label: "Atteindre le niveau 10.", value: 10, count: 10 }],
        },
      ],
    },
  };
}

describe("achievement texts", () => {
  it("translates every server text and keeps unknown ones", () => {
    const localize = createAchievementLocalizer(TEXTS);
    const out = localize(french());
    expect(out.list?.categories.map((c) => c.name)).toEqual([
      "Síntesis",
      "Progresión",
    ]);
    expect(out.list?.entries[0]).toMatchObject({
      name: "Principiante",
      description: "Alcanzar el nivel 10.",
    });
    expect(out.detail).toMatchObject({
      name: "Principiante",
      description: "Alcanzar el nivel 10.",
      objectives: [{ label: "Alcanzar el nivel 10.", value: 10, count: 10 }],
      conditions: ["Validado: Alcanzar el nivel 10."],
      reward: "500 XP · 30 kamas · 1 puntos de logros",
    });
    expect(out.rewards?.entries[0]?.name).toBe("Principiante");
    expect(out.pinned?.entries[0]).toMatchObject({
      name: "Principiante",
      lines: [{ label: "Alcanzar el nivel 10." }],
    });
  });

  it("keeps the identity of unchanged slices", () => {
    const localize = createAchievementLocalizer(TEXTS);
    const a = french();
    const first = localize(a);
    expect(localize(a)).toBe(first);
    const b = { ...a, claimable: 4 };
    const second = localize(b);
    expect(second).not.toBe(first);
    expect(second.list).toBe(first.list);
    expect(second.detail).toBe(first.detail);
    expect(second.rewards).toBe(first.rewards);
    expect(second.pinned).toBe(first.pinned);
  });

  it("validates the downloaded file", () => {
    expect(parseAchievementTexts(TEXTS)).toEqual(TEXTS);
    // Ficheros anteriores sin `terms`.
    expect(parseAchievementTexts({ categories: {}, texts: {} })?.terms).toEqual(
      {},
    );
    expect(parseAchievementTexts({ categories: {}, texts: { a: 1 } })).toBe(
      null,
    );
    expect(parseAchievementTexts(null)).toBe(null);
  });
});

describe("achievement search in Spanish", () => {
  it("turns a Spanish query into the French the server searches", () => {
    const q = (s: string) => translateAchievementQuery(s, TEXTS);
    expect(q("Leñador")).toBe("bucheron");
    expect(q("leñador")).toBe("bucheron");
    expect(q("nivel")).toBe("niveau");
    // Dentro de varios términos: lo común de sus franceses.
    expect(q("jala")).toBe("bouf");
    expect(q("aldea")).toBe("la bourgade");
    // Sin términos, tal cual (nombres propios iguales en los dos idiomas).
    expect(q("Déchireuse")).toBe("Déchireuse");
    expect(q("  ")).toBe("  ");
  });
});

describe("achievement unlock notice", () => {
  const line = (html: string): ChatLine => ({
    id: 1,
    at: 0,
    channel: "",
    kind: "server",
    parts: sanitizeServerHtml(html),
  });
  const text = (l: ChatLine) =>
    l.parts.map((p) => (p.t === "text" ? p.v : "")).join("");

  it("translates the name and the fixed text", () => {
    const localize = createAchievementChatLocalizer(TEXTS);
    const raw = line(
      "<b>Logro desbloqueado :</b> Chasseur de Bouftou Royal — 10 puntos. Abre .succes para la recompensa.",
    );
    const out = localize(raw);
    expect(text(out)).toBe(
      "Logro desbloqueado: Cazador de Jalató Real (10 puntos). Abre la ventana de logros para recoger la recompensa.",
    );
    expect(text(out)).not.toMatch(/Chasseur|Bouftou|\.succes/u);
    expect(out.parts[0]).toMatchObject({ bold: true });
    expect(localize(raw)).toBe(out);
    expect(
      text(
        localize(
          line(
            "<b>Logro desbloqueado :</b> Débutant — 1 puntos. Abre .succes para la recompensa.",
          ),
        ),
      ),
    ).toBe(
      "Logro desbloqueado: Principiante (1 punto). Abre la ventana de logros para recoger la recompensa.",
    );
  });

  it("leaves other lines alone", () => {
    const localize = createAchievementChatLocalizer(TEXTS);
    const other = line("Bienvenido a Pippop");
    expect(localize(other)).toBe(other);
    const said: ChatLine = { ...other, kind: "message" };
    expect(localize(said)).toBe(said);
  });
});
