/**
 * Avisos contextuales en pelea (sprint 54, T7; `docs/hud-v16.md` §4): en la colocación, sobre una
 * casilla azul libre, «Colocación · Casilla azul libre» con «Clic: colocarte aquí» y la tecla de
 * «Listo» (la de `passTurn`, que en la colocación es «Listo»); con un hechizo preparado sobre un
 * luchador, su nombre y sus PV, el hechizo con su coste y su alcance y los efectos del grado (los
 * mismos textos del lang que enseña la ficha de hechizos: el cliente no calcula el daño final), y
 * «Clic: lanzar / Clic der.: cancelar». Mismo ajuste (`display.contextHints`) y mismas coordenadas
 * que `ContextHintLayer` (px CSS del lienzo); no cambia la entrada del mundo (`WorldInput`).
 */

import {
  type FightState,
  formatBinding,
  type LangData,
  modernCatalogOf,
  type SessionState,
  selectPlayedFighter,
  selectSpellBar,
  spellInfo,
} from "@dc/game-core";
import { ContextHint, type ContextHintContent, t, useSetting } from "@dc/ui";
import type { WorldView } from "@dc/world";
import { type ReactElement, useEffect, useMemo, useState } from "react";

import { timelineRows } from "./fighterData";
import { useFightUi } from "./fightUi";

export interface FightHintLayerProps {
  state: SessionState | null;
  view: WorldView | null;
  lang: LangData;
  /** Ancho del área del juego en px CSS (para no sacar la tarjeta de ella). */
  getWidth: () => number;
}

/** Mitad del ancho máximo de la tarjeta en px CSS, para pegarla a los bordes. */
const HALF_WIDTH = 130;
/** Separación sobre el puntero en una casilla (px CSS). */
const CELL_LIFT = 22;
/** Efectos del grado que se enseñan como mucho. */
const MAX_EFFECTS = 2;

function aliveAt(fight: FightState, cell: number): boolean {
  for (const f of fight.fighters.values()) {
    if (!f.dead && f.cell === cell) return true;
  }
  return false;
}

/** Hechizo preparado al grado del jugado: nombre, PA, alcance (texto) y efectos del lang. */
export interface SpellFacts {
  name: string;
  ap: number | null;
  range: string | null;
  effects: readonly string[];
}

export function spellFacts(
  state: SessionState,
  lang: LangData,
  spellId: number,
): SpellFacts {
  const info = spellInfo(spellId, lang, modernCatalogOf(lang));
  const level = selectSpellBar(state, lang, 0).find(
    (e) => e.spellId === spellId,
  )?.level;
  const row =
    info.levels.find((l) => l.level === level) ?? info.levels.at(-1) ?? null;
  let range: string | null = null;
  if (row?.rangeMax != null) {
    const min = row.rangeMin ?? row.rangeMax;
    range = t("fight.hint.range", {
      range:
        min === row.rangeMax
          ? String(row.rangeMax)
          : t("fight.hint.rangeSpan", { min, max: row.rangeMax }),
    });
  }
  return {
    name: info.name,
    ap: row?.ap ?? null,
    range,
    effects: (row?.effects ?? []).slice(0, MAX_EFFECTS),
  };
}

/** Datos del hechizo preparado al grado del jugado: nombre, coste, alcance y efectos del lang. */
function spellLine(
  state: SessionState,
  lang: LangData,
  spellId: number,
): { name: string; details: string[] } {
  const facts = spellFacts(state, lang, spellId);
  const parts = [
    facts.ap === null
      ? facts.name
      : t("fight.hint.spell", { spell: facts.name, ap: facts.ap }),
  ];
  if (facts.range !== null) parts.push(facts.range);
  return { name: facts.name, details: [parts.join(" · "), ...facts.effects] };
}

export function FightHintLayer({
  state,
  view,
  lang,
  getWidth,
}: FightHintLayerProps): ReactElement | null {
  const ui = useFightUi();
  const shortcuts = useSetting("shortcuts");
  const [cell, setCell] = useState<{
    id: number;
    x: number;
    y: number;
  } | null>(null);
  const [head, setHead] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (view === null) return;
    const offs = [
      view.on("cellHover", (e) =>
        setCell(
          e.cellId === null
            ? null
            : { id: e.cellId, x: e.screen.x, y: e.screen.y },
        ),
      ),
      view.on("cellClick", () => setCell(null)),
    ];
    return () => {
      for (const off of offs) off();
    };
  }, [view]);

  const fight = state?.fight ?? null;
  const sessionOk = state !== null && ui.sessionId === state.sessionId;
  const spellId =
    sessionOk && ui.mode.kind === "spell" ? ui.mode.spellId : null;
  const targetId =
    sessionOk && spellId !== null ? (ui.hover?.actorId ?? null) : null;

  // La cabeza del objetivo se mueve con sus animaciones: se vuelve a medir.
  useEffect(() => {
    if (targetId === null || view === null) {
      setHead(null);
      return;
    }
    const measure = (): void => {
      const at = view.actorHeadToScreen?.(targetId) ?? null;
      setHead((prev) =>
        at === null
          ? null
          : prev !== null &&
              Math.round(prev.x) === Math.round(at.x) &&
              Math.round(prev.y) === Math.round(at.y)
            ? prev
            : at,
      );
    };
    measure();
    const timer = setInterval(measure, 100);
    return () => clearInterval(timer);
  }, [targetId, view]);

  const rows = useMemo(
    () => (state === null ? [] : timelineRows(state, lang)),
    [state, lang],
  );

  if (state === null || fight === null) return null;
  let content: ContextHintContent | null = null;
  let point: { x: number; y: number } | null = null;

  if (
    fight.phase === "placement" &&
    !fight.spectator &&
    fight.myTeam !== null &&
    cell !== null &&
    !(selectPlayedFighter(state)?.ready ?? false) &&
    fight.placementCells[fight.myTeam].includes(cell.id) &&
    !aliveAt(fight, cell.id)
  ) {
    const ready = shortcuts.passTurn?.main;
    content = {
      title: t("fight.hint.placement"),
      details: [t("fight.hint.placementCell")],
      actions: [
        { key: "click", label: t("fight.hint.placeHere") },
        ...(ready == null
          ? []
          : [
              {
                key: "key" as const,
                keyLabel: formatBinding(ready),
                label: t("fight.hint.ready"),
              },
            ]),
      ],
    };
    point = { x: cell.x, y: cell.y - CELL_LIFT };
  } else if (
    fight.phase === "active" &&
    spellId !== null &&
    targetId !== null &&
    head !== null
  ) {
    const row = rows.find((r) => r.id === targetId);
    if (row !== undefined) {
      const spell = spellLine(state, lang, spellId);
      content = {
        title:
          row.hidden || row.hp === null || row.hpMax === null
            ? row.hidden
              ? "?"
              : row.name
            : t("fight.hint.target", {
                name: row.name,
                hp: row.hp,
                hpMax: row.hpMax,
              }),
        details: spell.details,
        actions: [
          { key: "click", label: t("fight.hint.cast", { spell: spell.name }) },
          { key: "altClick", label: t("fight.hint.cancel") },
        ],
      };
      point = head;
    }
  }
  if (content === null || point === null) return null;
  const width = getWidth();
  const x =
    width > 0
      ? Math.max(HALF_WIDTH, Math.min(width - HALF_WIDTH, point.x))
      : point.x;
  return (
    <ContextHint data={content} x={x} y={point.y} arrowShift={point.x - x} />
  );
}
