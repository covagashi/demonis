/**
 * Índice de recetas (sprint 24 T3). Datos del lang (`assets-out/lang/<idioma>/`): `crafts.CR[idResultado]
 * = [[idIngrediente, cantidad], ...]` y `skills.SK[id].cl` = recetas de la habilidad (el campo `c` es una
 * condición `J?V:-`, no la lista: pregunta abierta 2 del sprint 24). El servidor acepta una receta cuando
 * los ingredientes de la mesa coinciden con ella (`job/JobAction.java:337-395`); Demonis no exige herramienta.
 */

import type { ItemInstance } from "@dc/protocol";

import type { LangData } from "../lang/types";

export interface CraftIngredient {
  templateId: number;
  quantity: number;
}

export interface Recipe {
  /** Plantilla del objeto que se fabrica. */
  resultId: number;
  ingredients: readonly CraftIngredient[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function family(
  lang: LangData,
  name: string,
  key: string,
): Record<string, unknown> {
  const fam = lang[name];
  const inner = isRecord(fam) ? fam[key] : undefined;
  return isRecord(inner) ? inner : {};
}

function recipeOf(lang: LangData, resultId: number): Recipe | null {
  const raw = family(lang, "crafts", "CR")[String(resultId)];
  if (!Array.isArray(raw)) return null;
  const ingredients: CraftIngredient[] = [];
  for (const pair of raw) {
    if (
      !Array.isArray(pair) ||
      typeof pair[0] !== "number" ||
      typeof pair[1] !== "number"
    ) {
      return null;
    }
    ingredients.push({ templateId: pair[0], quantity: pair[1] });
  }
  return ingredients.length === 0 ? null : { resultId, ingredients };
}

/**
 * Recetas de una habilidad de taller, en el orden del lang. Con `slots`, solo las que caben
 * (`ingredientes distintos <= casillas del ECK3`). Las que el lang no describe se omiten.
 */
export function recipesForSkill(
  skillId: number,
  lang: LangData,
  slots?: number,
): Recipe[] {
  const skill = family(lang, "skills", "SK")[String(skillId)];
  const list = isRecord(skill) && Array.isArray(skill.cl) ? skill.cl : [];
  const recipes: Recipe[] = [];
  for (const id of list) {
    if (typeof id !== "number") continue;
    const recipe = recipeOf(lang, id);
    if (recipe === null) continue;
    if (slots !== undefined && recipe.ingredients.length > slots) continue;
    recipes.push(recipe);
  }
  return recipes;
}

/**
 * Plantilla resultado cuya receta coincide **exactamente** con los ingredientes de la mesa
 * (`plantilla -> cantidad`), o `null`. Con `skillId` solo busca entre las recetas de esa habilidad;
 * sin él, en todo `crafts`.
 */
export function matchRecipe(
  ingredients: ReadonlyMap<number, number>,
  lang: LangData,
  skillId?: number,
): number | null {
  if (ingredients.size === 0) return null;
  const candidates =
    skillId === undefined
      ? Object.keys(family(lang, "crafts", "CR"))
          .map((k) => recipeOf(lang, Number(k)))
          .filter((r): r is Recipe => r !== null)
      : recipesForSkill(skillId, lang);
  for (const recipe of candidates) {
    if (recipe.ingredients.length !== ingredients.size) continue;
    if (
      recipe.ingredients.every(
        (i) => ingredients.get(i.templateId) === i.quantity,
      )
    ) {
      return recipe.resultId;
    }
  }
  return null;
}

/**
 * Cuántas veces se puede fabricar con el inventario: el mínimo de `existencias / cantidad` entre los
 * ingredientes, sumando todas las pilas de la plantilla. Los objetos equipados no cuentan.
 */
export function craftableCount(
  recipe: Recipe,
  inventory: ReadonlyMap<number, ItemInstance>,
): number {
  const owned = new Map<number, number>();
  for (const item of inventory.values()) {
    if (item.position !== -1) continue;
    owned.set(
      item.templateId,
      (owned.get(item.templateId) ?? 0) + item.quantity,
    );
  }
  let count = Number.POSITIVE_INFINITY;
  for (const i of recipe.ingredients) {
    count = Math.min(
      count,
      Math.floor((owned.get(i.templateId) ?? 0) / i.quantity),
    );
  }
  return Number.isFinite(count) ? count : 0;
}

/** Receta que fabrica `templateId` (`crafts.CR`), o `null` (sprint 48, H48; AS2 `ItemUtility.as`). */
export function recipeFor(lang: LangData, templateId: number): Recipe | null {
  return recipeOf(lang, templateId);
}

const usageIndexes = new WeakMap<LangData, Map<number, number[]>>();

/**
 * Plantillas cuyas recetas llevan `templateId` como ingrediente, en el orden del lang («Recetas en
 * las que interviene este objeto», `ItemUtility.as`). Un índice por objeto `lang`.
 */
export function recipesUsing(lang: LangData, templateId: number): Recipe[] {
  let index = usageIndexes.get(lang);
  if (index === undefined) {
    index = new Map();
    for (const key of Object.keys(family(lang, "crafts", "CR"))) {
      const recipe = recipeOf(lang, Number(key));
      if (recipe === null) continue;
      for (const ing of recipe.ingredients) {
        const list = index.get(ing.templateId);
        if (list === undefined) index.set(ing.templateId, [recipe.resultId]);
        else if (!list.includes(recipe.resultId)) list.push(recipe.resultId);
      }
    }
    usageIndexes.set(lang, index);
  }
  return (index.get(templateId) ?? []).flatMap((id) => {
    const r = recipeOf(lang, id);
    return r === null ? [] : [r];
  });
}
