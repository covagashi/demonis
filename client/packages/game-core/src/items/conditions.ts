/**
 * Condiciones de un objeto en texto (sprint 48, H48), como `managers/EffectsManager.as:157-425`
 * (`parseConditionsString`) del Flash: `lang.items.I.u[id].c` es `<código><op><valor>` unido por `&`
 * (y) y `|` (o), con paréntesis que se ignoran. El código se traduce con la lista
 * `ITEM_CHARACTERISTICS` del lang (`NAME_INDEX`) y algunos valores con su nombre
 * (clase, oficio, objeto, subzona, sexo). Las condiciones de administrador (`PZ`, `PX`, `Sc`) no se
 * enseñan, como al jugador sin rango. `PM` se omite.
 */

import { langSlot } from "../lang/slot";
import type { LangData } from "../lang/types";

/**
 * Código -> posición en `ITEM_CHARACTERISTICS` (37 nombres: «Fuerza, Fuerza de base, Vitalidad...»).
 * La lista de códigos del AS2 (`EffectsManager.as:296`, 34) no casa una a una con los nombres y el
 * Flash pinta, por ejemplo, «Fuerza de base» para `CV`; aquí se usa la correspondencia por
 * significado (`docs/decisions.md`, sprint 48).
 */
const NAME_INDEX: Readonly<Record<string, number>> = {
  CS: 0,
  CV: 2,
  CA: 4,
  CI: 6,
  CW: 8,
  CC: 10,
  Ps: 12,
  PG: 13,
  PJ: 14,
  Pj: 15,
  PO: 20,
  PS: 21,
  PR: 22,
  PL: 23,
  PK: 24,
  Pg: 25,
  Pr: 26,
  Pa: 28,
  PP: 29,
  PZ: 30,
  CM: 31,
  FS: 33,
  Cm: 34,
  Cp: 35,
  Fz: 36,
};

const OPERATORS = [">", "<", "=", "!"] as const;
const HIDDEN = new Set(["PZ", "PX", "Sc"]);
/** Características adicionales (`Cs`, `Ci`...): «<Fuerza> adicional». */
const ADDITIONAL: Readonly<Record<string, string>> = {
  Ca: "AGILITY",
  Cs: "FORCE",
  Cw: "WISDOM",
  Cc: "CHANCE",
  Ci: "INTELLIGENCE",
  Cv: "VITALITY",
};

function text(lang: LangData, key: string, fallback: string): string {
  const v = langSlot(lang.lang, key);
  return typeof v === "string" && v !== "" ? v : fallback;
}

function fill(template: string, value: string): string {
  return template.replace("%1", value);
}

function named(lang: LangData, ...path: string[]): string | null {
  const v = langSlot(lang, ...path);
  return typeof v === "string" && v !== "" ? v : null;
}

function valueText(lang: LangData, code: string, value: string): string {
  switch (code) {
    case "PS":
      return text(lang, value !== "1" ? "MALE" : "FEMELE", value);
    case "PG":
      return named(lang, "classes", "C", value, "sn") ?? value;
    case "PJ":
    case "Pj": {
      const [job, level] = value.split(",");
      const name = named(lang, "jobs", "J", job ?? "", "n") ?? job ?? value;
      return level === undefined
        ? name
        : `${name} (${text(lang, "LEVEL_SMALL", "Niv.")} ${level})`;
    }
    case "PO":
      return named(lang, "items", "I", "u", value, "n") ?? value;
    case "PB":
      return named(lang, "maps", "MA", "sa", value, "n") ?? value;
    default:
      return value;
  }
}

function describeOne(lang: LangData, raw: string): string | null {
  let op: string | null = null;
  let parts: string[] = [];
  for (const candidate of OPERATORS) {
    const split = raw.split(candidate);
    if (split.length > 1) {
      op = candidate;
      parts = split;
      break;
    }
  }
  if (op === null) {
    const c = raw.charAt(2);
    if (c !== "E" && c !== "X") return null;
    op = c;
    parts = raw.split(c);
  }
  const code = parts[0] ?? "";
  const value = parts[1] ?? "";
  if (HIDDEN.has(code) || code === "PM") return null;
  const shown = valueText(lang, code, value);
  if (code === "BI") return text(lang, "UNUSABLE", "Inútil");
  if (code === "PO") {
    const key =
      op === "="
        ? "ITEM_DO_POSSESS"
        : op === "!"
          ? "ITEM_DO_NOT_POSSESS"
          : op === "E"
            ? "ITEM_EQUIPPED"
            : op === "X"
              ? "ITEM_NOT_EQUIPPED"
              : null;
    if (key !== null) return fill(text(lang, key, "%1"), shown);
  }
  const opText = op === "!" ? text(lang, "ITEM_NO", "no") : op;
  let label: string;
  const additional = ADDITIONAL[code];
  if (additional !== undefined) {
    label = `${text(lang, additional, code)} ${text(lang, "ADDITIONNAL", "adicional").toLowerCase()}`;
  } else if (code === "PL") {
    label = text(lang, "LEVEL", "Nivel");
  } else {
    const names = text(lang, "ITEM_CHARACTERISTICS", "").split(",");
    const index = NAME_INDEX[code];
    label = index === undefined ? code : (names[index]?.trim() ?? code);
  }
  return `${label} ${opText} ${shown}`;
}

/** Líneas de condiciones del objeto; `[]` si no tiene (la ficha enseña «Ninguna»). */
export function describeItemConditions(
  lang: LangData,
  templateId: number,
): string[] {
  const raw = langSlot(lang, "items", "I", "u", String(templateId), "c");
  if (typeof raw !== "string" || raw === "") return [];
  const out: string[] = [];
  const and = text(lang, "AND", "y");
  const or = text(lang, "ITEM_OR", "o");
  raw.split("&").forEach((group, gi) => {
    const options = group.replace(/[()]/g, "").split("|");
    options.forEach((option, oi) => {
      const line = describeOne(lang, option);
      if (line === null) return;
      const prefix = oi > 0 ? `${or} ` : gi > 0 ? `${and} ` : "";
      out.push(prefix + line);
    });
  });
  return out;
}

/**
 * Características de un arma (`lang.items.I.u[id].e` = [golpe crítico extra, PA, alcance mínimo,
 * alcance máximo, crítico 1/n, fracaso 1/n, ...]; `datacenter/Item.as:528-584`); `[]` si no es arma.
 */
export function describeWeaponStats(
  lang: LangData,
  templateId: number,
): string[] {
  const e = langSlot(lang, "items", "I", "u", String(templateId), "e");
  if (!Array.isArray(e) || typeof e[1] !== "number" || e[1] < 0) return [];
  const [bonus, ap, min, max, crit, miss] = e as number[];
  const out = [
    fill(text(lang, "ITEM_AP", "PA: %1"), String(ap)),
    fill(
      text(lang, "ITEM_RANGE", "Alcance: %1"),
      `${min === 0 || min === undefined ? "" : `${min} ${text(lang, "TO_RANGE", "a")} `}${max ?? 0}`,
    ),
    fill(
      text(lang, "ITEM_CRITICAL_BONUS", "Bonificación golpes críticos: %1"),
      (bonus ?? 0) <= 0 ? String(bonus ?? 0) : `+${bonus}`,
    ),
  ];
  const parts = [
    crit
      ? fill(text(lang, "ITEM_CRITICAL", "Crítico: 1/%1"), String(crit))
      : "",
    miss ? fill(text(lang, "ITEM_MISS", "Fracaso: 1/%1"), String(miss)) : "",
  ].filter((p) => p !== "");
  if (parts.length > 0) out.push(parts.join(" - "));
  return out;
}
