import { describe, expect, it } from "vitest";

import { applyFixes } from "../../src/data/lang-overrides";
import { detectFrench, frenchScore } from "../../src/i18n/french";
import { jsonStrings, kotlinStrings } from "../../src/i18n/inventory";
import { Translator, toPattern } from "../../src/i18n/table";

describe("detector de francés (sprint 46, T1)", () => {
  it("marca frases y textos cortos en francés", () => {
    for (const t of [
      "Pose une Bombe qui occasionne des dommages Feu en zone.",
      "Bombes - placement",
      "-2 Portée",
      "Recule de 2 case",
      "Le joueur %1 a été expulsé du jeu.",
    ]) {
      expect(detectFrench(t), t).not.toBeNull();
    }
  });

  it("no marca el español, aunque lleve nombres con letras francesas", () => {
    for (const t of [
      "Daños: 13 a 15 (fuego)",
      "Coloca una Bomba que inflige daños de fuego en zona al explotar.",
      "Mazmorra de los Campos - Sala 2",
      "Encontré el bastón",
      "Explobomba",
    ]) {
      expect(detectFrench(t), t).toBeNull();
    }
    const ex = { texts: new Set<string>(), names: ["Qu'Tan", "Kaïdo"] };
    expect(frenchScore("Santuario de Qu'Tan")).toBeGreaterThanOrEqual(2);
    expect(detectFrench("Santuario de Qu'Tan", undefined, ex)).toBeNull();
    expect(
      detectFrench("Ir en busca del martillo de Kaïdo.", undefined, ex),
    ).toBeNull();
  });

  it("usa el diccionario del lang para los nombres sueltos", () => {
    const dict = new Set(["larve bleue"]);
    expect(detectFrench("Larve Bleue", dict)?.reason).toBe("dictionary");
    expect(detectFrench("Larva Azul", dict)).toBeNull();
  });

  it("las excepciones de texto no cuentan", () => {
    const ex = { texts: new Set(["Prix et salle minimum UNKNOWN"]), names: [] };
    expect(
      detectFrench("Prix et salle minimum UNKNOWN", undefined, ex),
    ).toBeNull();
  });
});

describe("tablas de traducción (sprint 46, T2 y T3)", () => {
  it("patrón con números, sin tocar las marcas de plantilla", () => {
    expect(toPattern("7 à 9 dommages Feu")).toEqual({
      key: "#1 à #2 dommages Feu",
      nums: ["7", "9"],
    });
    expect(toPattern("+#1{~1~2 à }#2 PM").key).toBe("+#1{~1~2 à }#2 PM");
  });

  it("traduce exacto, por patrón y con el lang; apunta lo que falta", () => {
    const tr = new Translator(
      "t",
      {
        params: {
          "#1 à #2 dommages Feu": "Daños: #1 a #2 (fuego)",
          "Bombes - placement": "Bombas - colocación",
        },
      },
      undefined,
      new Map([["Larve Bleue", "Larva Azul"]]),
    );
    expect(tr.t("params", "13 à 15 dommages Feu")).toBe(
      "Daños: 13 a 15 (fuego)",
    );
    expect(tr.t("params", " Bombes - placement ")).toBe(
      " Bombas - colocación ",
    );
    expect(tr.t("params", "Larve Bleue")).toBe("Larva Azul");
    expect(tr.t("params", "Recule de 3 case")).toBe("Recule de 3 case");
    expect([...(tr.missing.get("params") ?? [])]).toEqual([
      "Recule de #1 case",
    ]);
  });
});

describe("inventario", () => {
  it("recorre cadenas de JSON saltando rutas y códigos", () => {
    const got = [
      ...jsonStrings({ name: "Larve", icon: "a/b.webp", n: [1, "Dommages"] }),
    ];
    expect(got).toEqual([
      { where: "name", text: "Larve" },
      { where: "n/1", text: "Dommages" },
    ]);
  });

  it("saca los literales de Kotlin con su línea, sin comentarios", () => {
    const src = '// "Le joueur"\nval a = "Le joueur est là"\n';
    expect([...kotlinStrings(src)]).toEqual([
      { line: 2, text: "Le joueur est là" },
    ]);
  });
});

describe("lang-es-fixes", () => {
  it("corrige la clave aunque el español no sea copia del francés", () => {
    const target = { E: { "77": { d: "Roba #1{~1~2 à }#2 PM" } } };
    expect(applyFixes(target, { "E/77/d": "Roba #1{~1~2 a }#2 PM" })).toBe(1);
    expect(target.E["77"].d).toBe("Roba #1{~1~2 a }#2 PM");
    expect(applyFixes(target, { "E/99/d": "x" })).toBe(0);
  });
});
