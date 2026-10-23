/**
 * Ficha de oficios para el panel (sprint 21 T8): tarjetas de oficio y especialización, recolección,
 * recetas y habilidades de un oficio con datos del lang (`jobs`, `skills`, `crafts`,
 * `interactiveobjects`, `items`) y de `JobsState`. La XP de recolección no viaja en el protocolo: sale
 * de la tabla del servidor (`rules/jobHarvest.ts`).
 */

import type { LangData } from "../lang/types";
import { craftXp, JOB_XP_RATE, jobLevelForSlots } from "../rules/jobCraft";
import { harvestXp } from "../rules/jobHarvest";
import { JOB_MAX_LEVEL, jobWorkshopSlots } from "../rules/jobSlots";
import type { JobEntry, JobOptions, SessionState } from "../state/types";
import { jobName } from "./jobs";

type Rec = Record<string, unknown>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Rec)
    : null;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/** Tarjeta de un oficio en los huecos de arriba. */
export interface JobCard {
  jobId: number;
  name: string;
  /** Medallón `icons/jobs/<gfx>.svg`; `null` si el lang no lo trae. */
  gfx: number | null;
  level: number;
  /** Porcentaje de la barra de XP, 0 a 100. */
  progress: number;
}

export interface JobsOverview {
  /** Oficios base (los huecos «Oficios»). */
  crafts: readonly JobCard[];
  /** Especializaciones (`lang.jobs.J[id].s` distinto de 0). */
  specs: readonly JobCard[];
}

function xpProgress(job: JobEntry): number {
  if (job.level >= JOB_MAX_LEVEL) return 100;
  const span = job.xp.next - job.xp.min;
  if (span <= 0) return 0;
  return Math.max(
    0,
    Math.min(100, Math.round(((job.xp.cur - job.xp.min) / span) * 100)),
  );
}

function jobLang(lang: LangData, jobId: number): Rec | null {
  return rec(rec(rec(lang.jobs)?.J)?.[String(jobId)]);
}

function jobGfx(lang: LangData, jobId: number): number | null {
  const g = num(jobLang(lang, jobId)?.g);
  return g !== null && g > 0 ? g : null;
}

function jobBase(lang: LangData, jobId: number): number {
  return num(jobLang(lang, jobId)?.s) ?? 0;
}

function card(job: JobEntry, lang: LangData): JobCard {
  return {
    jobId: job.jobId,
    name: jobName(lang, job.jobId) ?? `Oficio ${job.jobId}`,
    gfx: jobGfx(lang, job.jobId),
    level: job.level,
    progress: xpProgress(job),
  };
}

/** Oficios y especializaciones del personaje, por nivel descendente y luego por nombre. */
export function selectJobsOverview(
  state: SessionState,
  lang: LangData,
): JobsOverview {
  const cards = state.jobs.list
    .map((j) => ({ card: card(j, lang), spec: jobBase(lang, j.jobId) !== 0 }))
    .sort(
      (a, b) =>
        b.card.level - a.card.level ||
        a.card.name.localeCompare(b.card.name, "es", { sensitivity: "base" }),
    );
  return {
    crafts: cards.filter((c) => !c.spec).map((c) => c.card),
    specs: cards.filter((c) => c.spec).map((c) => c.card),
  };
}

export interface HarvestRow {
  skillId: number;
  /** Objeto interactivo («Piedra de cobre»). */
  objectName: string;
  /** Recurso que da («Cobre»); igual al objeto si no hay diferencia. */
  resourceName: string;
  resourceId: number | null;
  /** Nivel mínimo (nivel del recurso en el lang). */
  level: number;
  min: number;
  max: number;
  /** Segundos de cosecha. */
  seconds: number;
  /** XP por cosecha con el rate de Pippop; `null` si la habilidad no está en la tabla. */
  xp: number | null;
}

export interface RecipeIngredient {
  itemId: number;
  name: string;
  need: number;
  /** Cantidad que lleva el personaje en el inventario. */
  have: number;
}

export interface RecipeRow {
  itemId: number;
  name: string;
  level: number;
  ingredients: readonly RecipeIngredient[];
  /** Casillas que ocupa (`ingredients.length`). */
  cases: number;
  /** Cabe en el taller del personaje a su nivel. */
  fits: boolean;
  /** Nivel de oficio que da esas casillas, si no cabe. */
  needLevel: number;
  /** XP por objeto con el `rate.job` de Pippop. */
  xp: number;
  /** Tiene todos los ingredientes y caben. */
  craftable: boolean;
}

export interface RecipeSkill {
  skillId: number;
  /** «Forjar una espada». */
  name: string;
  /** Taller donde se fabrica («Yunque»). */
  workshop: string;
  /** Probabilidad de éxito del `JS` (porcentaje). */
  chance: number;
  recipes: readonly RecipeRow[];
}

export interface SkillRow {
  skillId: number;
  name: string;
  workshop: string;
  kind: "harvest" | "craft";
}

export interface JobDetail {
  jobId: number;
  name: string;
  gfx: number | null;
  level: number;
  progress: number;
  /** XP actual y siguiente, o `null` a nivel máximo. */
  xp: { current: number; next: number } | null;
  /** Casillas del taller a este nivel. */
  slots: number;
  /** Nombre del oficio base si es una especialización. */
  specOf: string | null;
  xpRate: number;
  harvest: readonly HarvestRow[];
  recipeSkills: readonly RecipeSkill[];
  recipeCount: number;
  skills: readonly SkillRow[];
  options: JobOptions;
  publicSlots: number;
}

function itemEntry(lang: LangData, id: number): Rec | null {
  return rec(rec(rec(rec(lang.items)?.I)?.u)?.[String(id)]);
}

function itemNameOf(lang: LangData, id: number): string {
  return str(itemEntry(lang, id)?.n) ?? `objeto ${id}`;
}

function skillEntry(lang: LangData, id: number): Rec | null {
  return rec(rec(rec(lang.skills)?.SK)?.[String(id)]);
}

function objectNameOf(lang: LangData, id: number | null): string {
  if (id === null) return "";
  const entry = rec(rec(rec(lang.interactiveobjects)?.IO)?.d);
  return str(rec(entry?.[String(id)])?.n) ?? "";
}

function bagCounts(state: SessionState): Map<number, number> {
  const counts = new Map<number, number>();
  for (const it of state.inventory.items.values()) {
    counts.set(it.templateId, (counts.get(it.templateId) ?? 0) + it.quantity);
  }
  return counts;
}

function recipeRows(
  lang: LangData,
  list: readonly unknown[],
  bag: ReadonlyMap<number, number>,
  level: number,
  slots: number,
): RecipeRow[] {
  const crafts = rec(rec(lang.crafts)?.CR);
  const recipes: RecipeRow[] = [];
  for (const raw of list) {
    const itemId = num(raw);
    const parts = itemId === null ? null : crafts?.[String(itemId)];
    if (itemId === null || !Array.isArray(parts)) continue;
    const ingredients: RecipeIngredient[] = [];
    for (const p of parts as unknown[]) {
      if (!Array.isArray(p)) continue;
      const ingId = num(p[0]);
      const need = num(p[1]);
      if (ingId === null || need === null) continue;
      ingredients.push({
        itemId: ingId,
        name: itemNameOf(lang, ingId),
        need,
        have: bag.get(ingId) ?? 0,
      });
    }
    const cases = ingredients.length;
    const fits = cases <= slots;
    recipes.push({
      itemId,
      name: itemNameOf(lang, itemId),
      level: num(itemEntry(lang, itemId)?.l) ?? 1,
      ingredients,
      cases,
      fits,
      needLevel: jobLevelForSlots(cases),
      xp: craftXp(level, cases) * JOB_XP_RATE,
      craftable: fits && ingredients.every((i) => i.have >= i.need),
    });
  }
  return recipes.sort(
    (a, b) =>
      a.cases - b.cases ||
      a.level - b.level ||
      a.name.localeCompare(b.name, "es"),
  );
}

/** Ficha completa de un oficio; `null` si el personaje no lo tiene. */
export function selectJobDetail(
  state: SessionState,
  lang: LangData,
  jobId: number,
): JobDetail | null {
  const job = state.jobs.list.find((j) => j.jobId === jobId);
  if (job === undefined) return null;
  const slots = jobWorkshopSlots(job.level);
  const bag = bagCounts(state);
  const harvest: HarvestRow[] = [];
  const recipeSkills: RecipeSkill[] = [];
  const skills: SkillRow[] = [];
  for (const entry of job.skills) {
    const sk = skillEntry(lang, entry.skillId);
    const workshop = objectNameOf(lang, num(sk?.io));
    const name = str(sk?.d) ?? `Habilidad ${entry.skillId}`;
    if (!entry.craft) {
      const resourceId = num(sk?.i);
      const resourceName =
        resourceId === null ? workshop : itemNameOf(lang, resourceId);
      harvest.push({
        skillId: entry.skillId,
        objectName: workshop !== "" ? workshop : resourceName,
        resourceName,
        resourceId,
        level:
          resourceId === null ? 1 : (num(itemEntry(lang, resourceId)?.l) ?? 1),
        min: entry.min,
        max: entry.max,
        seconds: (entry.time ?? 0) / 1000,
        xp: harvestXp(entry.skillId),
      });
      skills.push({ skillId: entry.skillId, name, workshop, kind: "harvest" });
      continue;
    }
    skills.push({ skillId: entry.skillId, name, workshop, kind: "craft" });
    recipeSkills.push({
      skillId: entry.skillId,
      name,
      workshop,
      chance: entry.chance ?? 100,
      recipes: recipeRows(
        lang,
        Array.isArray(sk?.cl) ? (sk.cl as unknown[]) : [],
        bag,
        job.level,
        slots,
      ),
    });
  }
  harvest.sort((a, b) => a.level - b.level || a.skillId - b.skillId);
  const baseId = jobBase(lang, jobId);
  return {
    jobId,
    name: jobName(lang, jobId) ?? `Oficio ${jobId}`,
    gfx: jobGfx(lang, jobId),
    level: job.level,
    progress: xpProgress(job),
    xp:
      job.level >= JOB_MAX_LEVEL
        ? null
        : { current: job.xp.cur, next: job.xp.next },
    slots,
    specOf: baseId === 0 ? null : jobName(lang, baseId),
    xpRate: JOB_XP_RATE,
    harvest,
    recipeSkills,
    recipeCount: recipeSkills.reduce((n, s) => n + s.recipes.length, 0),
    skills,
    options: job.options,
    publicSlots: job.publicSlots,
  };
}
