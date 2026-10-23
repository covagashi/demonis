/** Selector de la ventana del taller (sprint 24 T6, parte de artesanía; la usa la ventana del T8). */

import { craftableCount, matchRecipe, recipesForSkill } from "../craft/recipes";
import type { LangData } from "../lang/types";
import { craftXp, JOB_XP_RATE } from "../rules/jobCraft";
import type { CraftResult } from "../state/craft";
import type { SessionState } from "../state/types";
import { jobName } from "./jobs";

export interface CraftSlotView {
  guid: number;
  templateId: number | null;
  quantity: number;
}

export interface CraftRecipeRow {
  resultId: number;
  ingredients: readonly { templateId: number; quantity: number }[];
  /** Veces que se puede fabricar con la bolsa (mínimo entre ingredientes). */
  craftable: number;
  /** Es la receta que coincide con la mesa. */
  matches: boolean;
}

export interface CraftView {
  skillId: number;
  /** `lang.skills.SK[id].d` («Cocer pan»); `null` si el lang no lo trae. */
  skillName: string | null;
  jobId: number | null;
  jobName: string | null;
  /** Nivel del oficio de `JS`/`JX`; `null` si el personaje no lo tiene. */
  jobLevel: number | null;
  /** Casillas del taller (`ECK3`). */
  slots: number;
  /** Pilas puestas en la mesa, en orden de colocación; `templateId` `null` si no se conoce. */
  ingredients: readonly CraftSlotView[];
  /** Plantilla de la receta que coincide con la mesa, o `null` (mesa vacía o combinación desconocida). */
  detected: number | null;
  /** XP de oficio por objeto fabricado con la receta detectada (con `rate.job`); `null` sin dato. */
  xpPerItem: number | null;
  /** Recetas de la habilidad que caben en las casillas, con cuántas se pueden hacer. */
  recipes: readonly CraftRecipeRow[];
  result: CraftResult;
  repeat: { total: number; done: number } | null;
  crafted: number;
  /** `EL` disponible (hubo una fabricación correcta). */
  canReplay: boolean;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function skillEntry(
  lang: LangData,
  skillId: number,
): { name: string | null; jobId: number | null } {
  const skills = isRecord(lang.skills) ? lang.skills : undefined;
  const group = isRecord(skills?.SK) ? skills.SK : undefined;
  const entry = group?.[String(skillId)];
  if (!isRecord(entry)) return { name: null, jobId: null };
  return {
    name: typeof entry.d === "string" ? entry.d : null,
    jobId: typeof entry.j === "number" ? entry.j : null,
  };
}

/** Vista del taller abierto; `null` si no hay ninguno. Los datos que falten quedan en `null`. */
export function selectCraftView(
  state: SessionState,
  lang: LangData,
): CraftView | null {
  const craft = state.world.craft;
  if (craft === null) return null;
  const { name: skillName, jobId } = skillEntry(lang, craft.skillId);
  const job =
    jobId === null ? undefined : state.jobs.list.find((j) => j.jobId === jobId);
  const byTemplate = new Map<number, number>();
  const ingredients: CraftSlotView[] = [];
  for (const [guid, quantity] of craft.ingredients) {
    const templateId = craft.templates.get(guid) ?? null;
    ingredients.push({ guid, templateId, quantity });
    if (templateId !== null) {
      byTemplate.set(templateId, (byTemplate.get(templateId) ?? 0) + quantity);
    }
  }
  const complete = ingredients.every((i) => i.templateId !== null);
  const detected = complete
    ? matchRecipe(byTemplate, lang, craft.skillId)
    : null;
  const recipes = recipesForSkill(craft.skillId, lang, craft.slots).map(
    (recipe) => ({
      resultId: recipe.resultId,
      ingredients: recipe.ingredients,
      craftable: craftableCount(recipe, state.inventory.items),
      matches: recipe.resultId === detected,
    }),
  );
  return {
    skillId: craft.skillId,
    skillName,
    jobId,
    jobName: jobId === null ? null : jobName(lang, jobId),
    jobLevel: job?.level ?? null,
    slots: craft.slots,
    ingredients,
    detected,
    xpPerItem:
      detected === null || job === undefined
        ? null
        : craftXp(job.level, ingredients.length) * JOB_XP_RATE,
    recipes,
    result: craft.result,
    repeat: craft.repeat,
    crafted: craft.crafted,
    canReplay: craft.lastRecipe !== null,
  };
}
