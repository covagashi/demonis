/**
 * `window.__dcTest` (sprint 18, T4 y T5): ganchos de los tests de Playwright sobre la vista del mundo
 * y la entrada de pelea. Solo se instalan en modo de pruebas (`test=1` en la query de la página); en una ejecución normal no existen. Los usan
 * `e2e/visual/fight.spec.ts` (fijar marcas y lanzar efectos sin pasar por la UI) y los e2e de T7
 * (leer marcas, modo, cámara y registro de efectos; trampa «Coordenadas del canvas en los e2e»).
 *
 * Coordenadas: `cellToPage`, `cellToScreen` y `actorToPage` dan px CSS de la página (para
 * `page.mouse`), ya con la cámara real de la vista y la posición del lienzo; nunca hay que adivinar
 * píxeles.
 */

import {
  type Intent,
  type IntentResult,
  type LangData,
  type SessionState,
  selectMapGrid,
} from "@dc/game-core";
import { setSetting } from "@dc/ui";
import type {
  CellHighlight,
  DaylightTint,
  DrawnCellHighlight,
  FxCommand,
  OverheadView,
  RenderInfo,
  SceneStats,
  WorldCameraState,
  WorldCursor,
  WorldFxLogEntry,
  WorldOverlaysState,
  WorldTacticState,
  WorldView,
} from "@dc/world";

import type { FightInputMode } from "../fight/fightUi";

type PagePoint = { x: number; y: number };

export interface DcTestApi {
  /** Cámara vigente de la vista (`WorldView.debug.camera`); `null` si la vista no da `debug`. */
  camera(): WorldCameraState | null;
  /** Marcas pintadas ahora en la vista (claves, capa y celdas), las de la entrada y las fijadas. */
  highlights(): DrawnCellHighlight[];
  setHighlights(list: readonly CellHighlight[]): void;
  cursor(): WorldCursor | null;
  setCursor(kind: WorldCursor): void;
  /** Modo de la entrada de pelea (`docs/fight-ui.md` §2); `idle` fuera de pelea. */
  mode(): FightInputMode;
  /** Registro del secuenciador de efectos. */
  fxLog(): readonly WorldFxLogEntry[];
  /** El secuenciador de efectos está vacío (`WorldView.fx.idle()`). */
  fxIdle(): boolean;
  /** Sprint 38 (T1): estadísticas de la última escena (memoria de texturas y de sprites). */
  sceneStats(): SceneStats | null;
  /** Sprint 38 (T1): fotogramas dibujados por el ticker de la vista. */
  renders(): number;
  /** Sprint 38 (T3): rasterizador de WebGL de la vista. */
  renderInfo(): RenderInfo | null;
  /** Encola comandos de efectos como si llegaran en un `fight.fx`. */
  enqueueFx(commands: readonly FxCommand[]): void;
  /** Congela (o suelta) el reloj de efectos y números. */
  freezeFx(on: boolean): void;
  /** Sprint 51: pinta bocadillos y caritas como si llegaran del chat. */
  showOverheads(items: readonly OverheadView[]): void;
  /** Con el reloj congelado, avanza `frames` fotogramas de 60 fps. */
  stepFx(frames: number): void;
  /** Pasos de cada efecto en escena (1 = fotograma 0 pintado). */
  fxFrames(): number[];
  /** Px CSS de la página del centro de una celda (con su altura); `null` sin escena. */
  cellToPage(cell: number): PagePoint | null;
  /** Lo mismo que `cellToPage` (nombre del contrato de T7). */
  cellToScreen(cell: number): PagePoint | null;
  /** Px CSS de la página de los pies de un actor; `null` si no se dibuja. */
  actorToPage(id: number): PagePoint | null;
  /** Criatura que dibuja un actor en modo Criaturas. */
  creatureOf(id: number): { kind: string; gfx: number } | null;
  /** Ajuste `combat.creaturesMode`, sin pasar por el botón de opciones de pelea. */
  setCreatures(on: boolean): void;
  /**
   * Manda una intención por `session.do` (sprint 24): las capturas en réplica lo usan para enviar
   * la skill de casa que deja válido el `KCK` siguiente (`world.lastSkill`).
   */
  intent(intent: Intent): IntentResult;
  /** Sprint 29 (T8): barras de borde y logos de archimonstruo pintados (`debug.overlays`). */
  overlays(): WorldOverlaysState;
  /** Sprint 30 (T8): transformación del ciclo día/noche aplicada (`debug.daylight`). */
  daylight(): DaylightTint | null;
  /**
   * Sprint 33 (T2): celdas del mapa con un objeto interactivo del lang (`IO`), con su tipo y sus
   * habilidades. Lo usa `e2e/parity/live.spec.ts` para llegar a puertas, cercados y talleres.
   */
  /**
   * Sprint 34 (T2): modo táctico pedido y pintado (`debug.tactic`), y `setTactic`, que llama a
   * `WorldView.setTacticMode` sin pasar por el botón de pelea (T3).
   */
  tactic(): WorldTacticState | null;
  setTactic(on: boolean, colorful: boolean): void;
  interactiveCells(): {
    cell: number;
    type: number | null;
    name: string | null;
    skills: number[];
  }[];
}

declare global {
  interface Window {
    __dcTest?: DcTestApi;
  }
}

type Rec = Readonly<Record<string, unknown>>;
const rec = (v: unknown): Rec | null =>
  typeof v === "object" && v !== null ? (v as Rec) : null;

function interactiveCells(live: {
  state: SessionState | null;
  lang: LangData;
}): ReturnType<DcTestApi["interactiveCells"]> {
  const grid = live.state === null ? null : selectMapGrid(live.state);
  const io = rec(rec(rec(live.lang)?.interactiveobjects)?.IO);
  const byGfx = rec(io?.g);
  const data = rec(io?.d);
  if (grid === null || byGfx === null || data === null) return [];
  const out: ReturnType<DcTestApi["interactiveCells"]> = [];
  grid.cells.forEach((c, cell) => {
    const gfx = c?.layerObject2Num;
    if (typeof gfx !== "number" || gfx === 0) return;
    const id = byGfx[String(gfx)];
    const entry = rec(data[String(id)]);
    if (entry === null) return;
    out.push({
      cell,
      type: typeof entry.t === "number" ? entry.t : null,
      name: typeof entry.n === "string" ? entry.n : null,
      skills: Array.isArray(entry.sk)
        ? entry.sk.filter((x): x is number => typeof x === "number")
        : [],
    });
  });
  return out;
}

/** Instala `window.__dcTest` sobre `view`, su lienzo y la entrada de pelea; devuelve la baja. */
export function installWorldTestHooks(input: {
  view: WorldView;
  canvasParent: HTMLElement;
  /** Modo de la entrada de pelea vigente (`WorldInputHandle.mode`). */
  mode: () => FightInputMode;
  /** `session.do` de la sesión activa. */
  intent: (intent: Intent) => IntentResult;
  /** Estado y lang vivos de la sesión activa (para `interactiveCells`). */
  live: () => { state: SessionState | null; lang: LangData };
  /** Última `SceneStats` de la vista (sprint 38). */
  stats: () => SceneStats | null;
}): () => void {
  const { view, canvasParent } = input;
  const debug = view.debug;
  const toPage = (p: PagePoint | null): PagePoint | null => {
    if (p === null) return null;
    const r = canvasParent.getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  };
  const cellToPage = (cell: number): PagePoint | null =>
    toPage(debug?.cellToCanvas(cell) ?? null);
  const api: DcTestApi = {
    camera: () => debug?.camera() ?? null,
    highlights: () => debug?.highlights() ?? [],
    setHighlights: (list) => view.setHighlights(list),
    cursor: () => debug?.cursor() ?? null,
    setCursor: (kind) => view.setCursor(kind),
    mode: input.mode,
    fxLog: () => debug?.fxLog() ?? [],
    fxIdle: () => view.fx.idle(),
    sceneStats: input.stats,
    renderInfo: () => view.renderInfo(),
    renders: () => debug?.renders() ?? 0,
    enqueueFx: (commands) => debug?.enqueueFx(commands),
    freezeFx: (on) => debug?.freezeFx(on),
    showOverheads: (items) => view.showOverheads(items),
    stepFx: (frames) => debug?.stepFx(frames),
    fxFrames: () => debug?.fxFrames() ?? [],
    cellToPage,
    cellToScreen: cellToPage,
    actorToPage: (id) => toPage(debug?.actorToCanvas(id) ?? null),
    creatureOf: (id) => debug?.creatureOf(id) ?? null,
    setCreatures: (on) => {
      setSetting("combat.creaturesMode", on ? 1 : 0);
    },
    intent: input.intent,
    overlays: () => debug?.overlays() ?? { edges: [], markers: [], pins: [] },
    daylight: () => debug?.daylight() ?? null,
    tactic: () => debug?.tactic() ?? null,
    setTactic: (on, colorful) => view.setTacticMode(on, colorful),
    interactiveCells: () => interactiveCells(input.live()),
  };
  window.__dcTest = api;
  return () => {
    if (window.__dcTest === api) delete window.__dcTest;
  };
}
