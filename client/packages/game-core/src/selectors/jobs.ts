/** Selectores de oficios (sprint 21 T5, los usa el panel Oficios del T8). */

import type { LangData } from "../lang/types";
import { jobWorkshopSlots } from "../rules/jobSlots";
import type { JobEntry, SessionState } from "../state/types";

export const JOBS_PER_PAGE = 8;

export interface JobsPage {
  /** Página pedida, ya acotada a `0..pageCount - 1`. */
  page: number;
  pageCount: number;
  total: number;
  jobs: readonly JobEntry[];
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Nombre del oficio en `lang.jobs.J[id].n`; `null` si el lang no lo trae. */
export function jobName(lang: LangData, jobId: number): string | null {
  const jobs = isRecord(lang.jobs) ? lang.jobs : undefined;
  const group = isRecord(jobs?.J) ? jobs.J : undefined;
  const entry = group?.[String(jobId)];
  return isRecord(entry) && typeof entry.n === "string" ? entry.n : null;
}

/** Casillas del taller del oficio `jobId` a su nivel actual; `null` si el personaje no lo tiene. */
export function selectJobWorkshopSlots(
  state: SessionState,
  jobId: number,
): number | null {
  const job = state.jobs.list.find((j) => j.jobId === jobId);
  return job === undefined ? null : jobWorkshopSlots(job.level);
}

/**
 * Página de oficios (base 0) ordenada por nivel descendente y, a igualdad, por nombre (`es`,
 * sin distinguir mayúsculas; sin lang, por id). Es estable por `clientIndex` en el último empate.
 */
export function selectJobsPage(
  state: SessionState,
  page: number,
  perPage: number = JOBS_PER_PAGE,
  lang?: LangData,
): JobsPage {
  const size = Math.max(1, Math.floor(perPage));
  const name = (j: JobEntry): string =>
    (lang === undefined ? null : jobName(lang, j.jobId)) ??
    String(j.jobId).padStart(6, "0");
  const sorted = state.jobs.list
    .slice()
    .sort(
      (a, b) =>
        b.level - a.level ||
        name(a).localeCompare(name(b), "es", { sensitivity: "base" }) ||
        a.clientIndex - b.clientIndex,
    );
  const pageCount = Math.max(1, Math.ceil(sorted.length / size));
  const clamped = Math.min(
    Math.max(0, Number.isFinite(page) ? Math.floor(page) : 0),
    pageCount - 1,
  );
  return {
    page: clamped,
    pageCount,
    total: sorted.length,
    jobs: sorted.slice(clamped * size, (clamped + 1) * size),
  };
}
