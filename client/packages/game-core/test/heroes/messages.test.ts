import { describe, expect, it } from "vitest";

import { translateServerMessage } from "../../src/heroes/messages";

// Textos reales de `fixtures/golden/heroes/*.jsonl`. El servidor Kotlin mezcla francés y
// español (informe de T2, punto 1): los dos idiomas salen en español correcto y sin «(servidor)».

describe("translateServerMessage: francés de los goldens", () => {
  it("translates the French texts", () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ["Déjà sur la carte du maître", "Ya está en el mapa del maestro"],
      [
        "Carte du maître rejointe (sans coût)",
        "Ha llegado al mapa del maestro (sin coste)",
      ],
      ["Destinataires invalides", "Destinatarios no válidos"],
      ["Suivi actuel compatible", "El seguimiento actual ya es compatible"],
      ["Ensembles natifs relus", "Conjuntos del servidor releídos"],
      ["Journal natif en lecture seule", "Diario del servidor, solo lectura"],
      ["Personnage indisponible", "Personaje no disponible"],
      [
        "Quête Héros non synchronisée : personnage indisponible ou éloigné du PNJ.",
        "Misión no sincronizada: personaje ocupado o lejos del PNJ",
      ],
    ];
    for (const [fr, es] of cases) expect(translateServerMessage(fr)).toBe(es);
  });
});

describe("translateServerMessage: español del servidor", () => {
  it("corrects the Spanish texts and drops the server mark", () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ["Maestro del plano", "Maestro del plan"],
      [
        "Secuencia caducada ; ninguna repetición",
        "Secuencia caducada; no se repite",
      ],
      [
        "Recibo incompatible o acción aún en curso ; ninguna repetición",
        "Recibo incompatible o acción en curso; no se repite",
      ],
      [
        "Respuesta no disponible ; no repetir automáticamente",
        "Respuesta no disponible; no se repite",
      ],
      ["Plan inválido", "Plan no válido"],
      ["Grupo unido", "Se ha unido al grupo"],
      ["Mismo grupo requerido", "Tiene que estar en el mismo grupo"],
      [
        "Mismo mapa requerido para el seguimiento",
        "Para seguir hay que estar en el mismo mapa",
      ],
      ["Seguimiento ya activo", "El seguimiento ya está activo"],
      ["Botín intercambiable hacia el maestro", "Botín al maestro"],
      ["Botín conservado por este personaje", "El personaje conserva su botín"],
      [
        "Autorización ausente, caducada o ya consumida",
        "Autorización ausente, caducada o ya usada",
      ],
      [
        "Acción o parámetros no autorizados",
        "Acción o parámetros no permitidos",
      ],
      [
        "Plan autorizado durante 30 segundos",
        "Plan autorizado durante 30 segundos",
      ],
      [
        "Seguimiento y entrada en combate activados hacia Dcuno",
        "Seguimiento y entrada en combate activados hacia Dcuno",
      ],
      [
        "Ya en otro grupo ; ninguna salida automática",
        "Ya está en otro grupo; no se le saca automáticamente",
      ],
      ["Maestro : Personaje ocupado", "Maestro: Personaje ocupado"],
      [
        "Misión Héroe sincronizada con tus propios prerrequisitos y recompensas.",
        "Misión sincronizada con tus propios requisitos y recompensas",
      ],
      [
        "Misión Héroe sin cambios : misión ya tomada, terminada o aún no comenzada.",
        "Misión sin cambios: misión ya tomada, terminada o aún no comenzada.",
      ],
      [
        "Misión Héroe no sincronizada : personaje no disponible o lejos del PNJ.",
        "Misión no sincronizada: personaje no disponible o lejos del PNJ.",
      ],
    ];
    for (const [text, es] of cases) {
      const out = translateServerMessage(text);
      expect(out).toBe(es);
      expect(out).not.toContain("(servidor)");
      expect(out).not.toMatch(/\s[;:]/);
    }
  });

  it("keeps the mark on unknown texts", () => {
    expect(translateServerMessage("Texto nuevo")).toBe(
      "Texto nuevo (servidor)",
    );
  });
});
