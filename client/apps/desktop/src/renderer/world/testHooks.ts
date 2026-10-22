/**
 * `window.__dcTest` (sprint 18, T4): ganchos de los tests de Playwright sobre la vista del mundo.
 * Solo se instalan en modo de pruebas (`NODE_ENV=test` al lanzar Electron, query `test=1`); en una
 * ejecución normal no existen. Los usa `e2e/visual/fight.spec.ts` (T4) para fijar marcas y lanzar
 * efectos sin la UI de combate (T5), y los e2e de T7 para leer las marcas y el registro de efectos.
 *
 * Coordenadas: `*ToPage` da px CSS de la página (para `page.mouse`), ya con la cámara y la posición
 * del lienzo; nunca hay que adivinar píxeles.
 */

import type {
  CellHighlight,
  DrawnCellHighlight,
  FxCommand,
  WorldCursor,
  WorldFxLogEntry,
  WorldView,
} from "@dc/world";

import { setFightSettings } from "../hud/fightSettings";

export interface DcTestApi {
  /** Marcas pintadas ahora (claves, capa y celdas). */
  highlights(): DrawnCellHighlight[];
  setHighlights(list: readonly CellHighlight[]): void;
  cursor(): WorldCursor | null;
  setCursor(kind: WorldCursor): void;
  /** Registro del secuenciador de efectos. */
  fxLog(): readonly WorldFxLogEntry[];
  fxIdle(): boolean;
  /** Encola comandos de efectos como si llegaran en un `fight.fx`. */
  enqueueFx(commands: readonly FxCommand[]): void;
  /** Congela (o suelta) el reloj de efectos y números. */
  freezeFx(on: boolean): void;
  /** Con el reloj congelado, avanza `frames` fotogramas de 60 fps. */
  stepFx(frames: number): void;
  /** Pasos de cada efecto en escena (1 = fotograma 0 pintado). */
  fxFrames(): number[];
  /** Px CSS de la página del centro de una celda; `null` sin escena. */
  cellToPage(cell: number): { x: number; y: number } | null;
  /** Px CSS de la página de los pies de un actor; `null` si no se dibuja. */
  actorToPage(id: number): { x: number; y: number } | null;
  /** Criatura que dibuja un actor en modo Criaturas. */
  creatureOf(id: number): { kind: string; gfx: number } | null;
  /** Ajuste `settings.fight.creatures` (el botón de opciones de pelea es de T6). */
  setCreatures(on: boolean): void;
}

declare global {
  interface Window {
    __dcTest?: DcTestApi;
  }
}

/** Instala `window.__dcTest` sobre `view` y su lienzo; devuelve la baja. */
export function installWorldTestHooks(
  view: WorldView,
  canvasParent: HTMLElement,
): () => void {
  const debug = view.debug;
  const toPage = (
    p: { x: number; y: number } | null,
  ): { x: number; y: number } | null => {
    if (p === null) return null;
    const r = canvasParent.getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  };
  const api: DcTestApi = {
    highlights: () => debug?.highlights() ?? [],
    setHighlights: (list) => view.setHighlights(list),
    cursor: () => debug?.cursor() ?? null,
    setCursor: (kind) => view.setCursor(kind),
    fxLog: () => debug?.fxLog() ?? [],
    fxIdle: () => view.fx.idle(),
    enqueueFx: (commands) => debug?.enqueueFx(commands),
    freezeFx: (on) => debug?.freezeFx(on),
    stepFx: (frames) => debug?.stepFx(frames),
    fxFrames: () => debug?.fxFrames() ?? [],
    cellToPage: (cell) => toPage(debug?.cellToCanvas(cell) ?? null),
    actorToPage: (id) => toPage(debug?.actorToCanvas(id) ?? null),
    creatureOf: (id) => debug?.creatureOf(id) ?? null,
    setCreatures: (on) => setFightSettings({ creatures: on }),
  };
  window.__dcTest = api;
  return () => {
    if (window.__dcTest === api) delete window.__dcTest;
  };
}
