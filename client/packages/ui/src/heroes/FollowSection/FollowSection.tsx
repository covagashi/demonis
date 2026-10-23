import {
  type FollowFormation,
  type FollowGraphics,
  formationTarget,
  type HeroesPreferences,
  type WorldFollowSnapshot,
} from "@dc/game-core";
import { cellToXY, decodeCell, type PathMap } from "@dc/game-core/rules";
import { type ReactElement, useEffect, useState } from "react";

import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { Collapsible } from "../../components/Collapsible";
import { Select } from "../../components/Select";
import { t } from "../../i18n";
import {
  planAvailable,
  type TeamPlanControls,
  usePlanDialog,
} from "../ReadySection/PlanDialog";
import styles from "./FollowSection.module.css";

export interface FollowSectionProps extends TeamPlanControls {
  /** Modo Héroes activo: la sección se abre al activarse. */
  enabled: boolean;
  /** `heroes.preferences.follow` (`enabled`, `resume`, `formation`, `graphics`). */
  preferences: HeroesPreferences;
  onPreferencesChange: (next: HeroesPreferences) => void;
  /** `useHeroTeam().follow` (T8); `null` sin orquestador: no hay línea de maestro efectivo. */
  follow: WorldFollowSnapshot | null;
  /** «Reunir a pie» (`WorldFollow.gather`); el host elige los ids. Sin él, deshabilitado. */
  onGather?: () => void;
  defaultOpen?: boolean;
}

export const FORMATIONS: readonly FollowFormation[] = [
  "compact",
  "circle",
  "spread",
  "line",
  "cross",
];

const GRAPHICS: readonly FollowGraphics[] = [
  "complete",
  "light",
  "performance",
  "legacy",
];

/** Mapa vacío de 15x17 (todas las celdas `movement 4`) con el maestro en el centro lógico. */
const PREVIEW = { width: 15, height: 17, anchor: 225 } as const;
/** Seguidores que se dibujan: el equipo entero menos el maestro (8 − 1). */
const PREVIEW_FOLLOWERS = 7;
/** Rejilla de 7x7 rombos: desplazamientos lógicos de −3 a 3 en cada eje. */
const PREVIEW_RADIUS = 3;

export interface FormationSlot {
  readonly cell: number;
  readonly dx: number;
  readonly dy: number;
}

let previewMap: PathMap | null = null;
const previews = new Map<FollowFormation, readonly FormationSlot[]>();

function emptyMap(): PathMap {
  if (previewMap !== null) return previewMap;
  const base = decodeCell("HhGaeaaaaa");
  const { width: w, height: h } = PREVIEW;
  const count = w * h + (w - 1) * (h - 1);
  previewMap = {
    width: w,
    cellCount: count,
    cells: Array.from({ length: count }, () => ({ ...base })),
  };
  return previewMap;
}

/**
 * Huecos de la formación que caen dentro de la rejilla de 7x7 (`docs/heroes-formations.md` §5):
 * `formationTarget` real sobre el mapa vacío, seguidores asignados en orden y cada uno reservando
 * el suyo, como hace T8. Se calcula una vez por formación.
 */
export function formationPreview(
  formation: FollowFormation,
): readonly FormationSlot[] {
  const cached = previews.get(formation);
  if (cached !== undefined) return cached;
  const map = emptyMap();
  const origin = cellToXY(PREVIEW.anchor, map.width);
  const reserved = new Set<number>();
  const slots: FormationSlot[] = [];
  for (let i = 0; i < PREVIEW_FOLLOWERS; i++) {
    const cell = formationTarget({
      map,
      anchor: PREVIEW.anchor,
      formation,
      lastStepDir: null,
      start: PREVIEW.anchor,
      reserved,
      occupied: new Set(),
      exit: false,
      canMoveAllDirections: true,
    });
    if (cell === null) break;
    reserved.add(cell);
    const p = cellToXY(cell, map.width);
    const dx = p.x - origin.x;
    const dy = p.y - origin.y;
    if (Math.abs(dx) <= PREVIEW_RADIUS && Math.abs(dy) <= PREVIEW_RADIUS) {
      slots.push({ cell, dx, dy });
    }
  }
  previews.set(formation, slots);
  return slots;
}

/** Medio ancho de un rombo en el dibujo (el alto es la mitad: proporción isométrica 2:1). */
const HALF = 4.5;

const screenX = (dx: number, dy: number): number => (dx - dy) * HALF;
const screenY = (dx: number, dy: number): number => ((dx + dy) * HALF) / 2;

function rhombus(dx: number, dy: number): string {
  const x = screenX(dx, dy);
  const y = screenY(dx, dy);
  const h = HALF / 2;
  return `${x},${y - h} ${x + HALF},${y} ${x},${y + h} ${x - HALF},${y}`;
}

const GRID: readonly (readonly [number, number])[] = (() => {
  const out: [number, number][] = [];
  for (let dx = -PREVIEW_RADIUS; dx <= PREVIEW_RADIUS; dx++) {
    for (let dy = -PREVIEW_RADIUS; dy <= PREVIEW_RADIUS; dy++) {
      out.push([dx, dy]);
    }
  }
  return out;
})();

function FormationDrawing({
  formation,
}: {
  formation: FollowFormation;
}): ReactElement {
  const slots = formationPreview(formation);
  const extent = (PREVIEW_RADIUS * 2 + 1) * HALF + 1;
  return (
    <svg
      className={styles.drawing}
      viewBox={`${-extent} ${-extent / 2} ${extent * 2} ${extent}`}
      aria-hidden="true"
    >
      {GRID.map(([dx, dy]) => (
        <polygon
          key={`${dx},${dy}`}
          className={dx === 0 && dy === 0 ? styles.master : styles.cell}
          points={rhombus(dx, dy)}
        />
      ))}
      {slots.map((slot) => (
        <circle
          key={slot.cell}
          className={styles.dot}
          data-cell={slot.cell}
          cx={screenX(slot.dx, slot.dy)}
          cy={screenY(slot.dx, slot.dy)}
          r={2.3}
        />
      ))}
    </svg>
  );
}

/**
 * «Navegación y seguimiento» del panel Héroes (sprint 20, T11 paso 2; `world-follow.cjs`):
 * seguimiento a pie, formación (cinco botones de 72 que la dibujan con `formationTarget`),
 * gráficos, reanudación, «Reunir a pie», «Agrupar en este mapa» (plan `travel`) y el maestro
 * efectivo. Presentacional: preferencias, instantánea de T8 y callbacks.
 */
export function FollowSection({
  enabled,
  preferences,
  onPreferencesChange,
  follow,
  onGather,
  defaultOpen,
  ...plan
}: FollowSectionProps): ReactElement {
  const [open, setOpen] = useState(defaultOpen ?? false);
  useEffect(() => {
    if (!enabled) setOpen(false);
  }, [enabled]);
  const { start, error, dialog } = usePlanDialog(plan);
  const prefs = preferences.follow;
  const set = (next: Partial<HeroesPreferences["follow"]>): void =>
    onPreferencesChange({ ...preferences, follow: { ...prefs, ...next } });
  const leader = follow?.leader ?? null;
  const running = plan.planner?.running ?? false;

  return (
    <Collapsible
      title={t("heroes.follow.title")}
      open={open}
      onOpenChange={setOpen}
    >
      <div className={styles.body} data-heroes="follow">
        <Checkbox
          label={t("heroes.follow.enabled")}
          checked={prefs.enabled}
          onCheckedChange={(value) => set({ enabled: value })}
        />
        <fieldset className={styles.formations}>
          <legend className={styles.legend}>
            {t("heroes.follow.formation")}
          </legend>
          <div className={styles.formationRow}>
            {FORMATIONS.map((formation) => {
              const label = t(`heroes.follow.formation.${formation}`);
              return (
                <div key={formation} className={styles.formation}>
                  <button
                    type="button"
                    className={styles.formationButton}
                    data-formation={formation}
                    aria-pressed={prefs.formation === formation}
                    aria-label={label}
                    title={label}
                    onClick={() => set({ formation })}
                  >
                    <FormationDrawing formation={formation} />
                  </button>
                  <span className={styles.formationLabel} aria-hidden="true">
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </fieldset>
        <Select
          className={styles.stretch ?? ""}
          label={t("heroes.follow.graphics")}
          options={GRAPHICS.map((g) => ({
            value: g,
            label: t(`heroes.follow.graphics.${g}`),
          }))}
          value={prefs.graphics}
          onValueChange={(graphics) => set({ graphics })}
        />
        <Checkbox
          label={t("heroes.follow.resume")}
          checked={prefs.resume}
          onCheckedChange={(value) => set({ resume: value })}
        />
        <div className={styles.actions}>
          <Button size="s" disabled={onGather === undefined} onClick={onGather}>
            {t("heroes.follow.gather")}
          </Button>
          <Button
            size="s"
            disabled={!planAvailable(plan) || running}
            onClick={() => start("travel")}
          >
            {t("heroes.follow.groupHere")}
          </Button>
        </div>
        {error !== null && (
          <p className={styles.problem} role="alert">
            {error}
          </p>
        )}
        {follow !== null && (
          <p className={styles.leader} data-heroes="leader">
            {leader === null
              ? t("heroes.follow.noLeader")
              : t("heroes.follow.leader", {
                  name: leader.name,
                  origin: t(`heroes.follow.origin.${leader.origin}`),
                })}
          </p>
        )}
      </div>
      {dialog}
    </Collapsible>
  );
}
