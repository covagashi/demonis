/**
 * Selectores de la ventana Logros (sprint 27 T3). Datos para la UI sin maquetación; todo sale de
 * `state.demonis.achievements`.
 */

import type { AchievementEntry } from "@dc/protocol";

import type { AchievementsState } from "../state/achievements";
import type { SessionState } from "../state/types";

export interface AchievementCategoryView {
  /** Índice que se manda como `category` en el comando. */
  index: number;
  name: string;
  done: number;
  total: number;
  points: number;
  /** `floor(100 * done / total)`; 0 si `total` es 0. */
  percent: number;
}

export interface AchievementPageView {
  page: number;
  pages: number;
  category: number;
  filter: number;
  query: string;
  summary: string;
  points: number;
  entries: AchievementEntry[];
}

export interface ClaimableBadge {
  count: number;
  /** `"99+"` por encima de 99. */
  label: string;
}

export const selectAchievements = (state: SessionState): AchievementsState =>
  state.demonis.achievements;

/** Categorías de la última lista (la primera es Síntesis); vacío si aún no hay lista. */
export function selectAchievementCategories(
  state: SessionState,
): AchievementCategoryView[] {
  const list = state.demonis.achievements.list;
  if (list === null) return [];
  return list.categories.map((c, index) => ({
    index,
    name: c.name,
    done: c.done,
    total: c.total,
    points: c.points,
    percent: c.total > 0 ? Math.floor((100 * c.done) / c.total) : 0,
  }));
}

/** Página actual de la lista; `null` si aún no hay lista. */
export function selectAchievementPage(
  state: SessionState,
): AchievementPageView | null {
  const list = state.demonis.achievements.list;
  if (list === null) return null;
  return {
    page: list.page,
    pages: list.pages,
    category: list.category,
    filter: list.filter,
    query: list.query,
    summary: list.summary,
    points: list.points,
    entries: list.entries,
  };
}

/** Insignia de reclamables del banner; `null` si no hay ninguno (o aún no se sabe). */
export function selectClaimableBadge(
  state: SessionState,
): ClaimableBadge | null {
  const count = state.demonis.achievements.claimable;
  if (count === null || count <= 0) return null;
  return { count, label: count > 99 ? "99+" : String(count) };
}

/** `true` si el servidor avisó de que el sistema de logros no está activado. */
export const selectAchievementsDisabled = (state: SessionState): boolean =>
  state.demonis.achievements.disabled;
