/**
 * Gancho de pruebas `window.__dcTest` (sprint 18, T5; trampa «Coordenadas del canvas en los e2e»).
 * Solo se monta con `NODE_ENV=test` (lo pasa el `main` en la query, `test=1`). Expone la cámara, el
 * paso de celda a px CSS de la página, las marcas de celdas vigentes y el modo de pelea, para que
 * el e2e de T7 no adivine píxeles.
 *
 * La cámara real vive dentro de `WorldView` (no está en su interfaz): si la vista expone
 * `testCamera()` (T4) se usa; si no, se calcula la de zoom 1 sin paneo (`fitStage` y
 * `clientFrame`, como `worldHarness.cellPoint`), que es la de una escena recién construida.
 */

import { type SessionState, selectMapGrid } from "@dc/game-core";
import { cellToScreen } from "@dc/game-core/rules";
import { clientFrame, fitStage, type WorldView } from "@dc/world";

import type { FightInputMode } from "../fight/fightUi";

export interface TestCamera {
  /** Escala de px de Flash del escenario a px CSS. */
  scale: number;
  /** Origen del escenario en el lienzo (px CSS). */
  originX: number;
  originY: number;
  zoom: number;
  /** Encuadre del mapa (`clientFrame`). */
  frame: { offsetX: number; offsetY: number; zoom: number };
}

export interface DcTestHook {
  camera(): TestCamera | null;
  /** Centro de la celda en px CSS de la página (`clientX`/`clientY`); `null` sin mapa. */
  cellToScreen(cell: number): { x: number; y: number } | null;
  /** Marcas pintadas por la entrada de pelea, por clave (solo las no vacías). */
  highlights(): Record<string, number[]>;
  mode(): FightInputMode;
  /** El secuenciador de efectos está vacío (`WorldView.fx.idle()`). */
  fxIdle(): boolean;
}

interface CameraSource {
  testCamera?: () => TestCamera;
}

export function createTestHook(input: {
  view: WorldView;
  canvas: () => HTMLElement | null;
  getState: () => SessionState | null;
  highlights: () => ReadonlyMap<string, readonly number[]>;
  mode: () => FightInputMode;
}): DcTestHook {
  const camera = (): TestCamera | null => {
    const own = (input.view as unknown as CameraSource).testCamera?.();
    if (own !== undefined) return own;
    const state = input.getState();
    const grid = state === null ? null : selectMapGrid(state);
    const box = input.canvas()?.getBoundingClientRect();
    if (grid === null || box === undefined) return null;
    const fit = fitStage(box.width, box.height);
    const frame = clientFrame(grid.width, grid.height);
    return {
      scale: fit.scale,
      originX: fit.originX,
      originY: fit.originY,
      zoom: 1,
      frame: {
        offsetX: frame.offsetX,
        offsetY: frame.offsetY,
        zoom: frame.zoom,
      },
    };
  };
  return {
    camera,
    cellToScreen(cell) {
      const state = input.getState();
      const grid = state === null ? null : selectMapGrid(state);
      const cam = camera();
      const box = input.canvas()?.getBoundingClientRect();
      if (grid === null || cam === null || box === undefined) return null;
      const p = cellToScreen(
        cell,
        grid.width,
        grid.cells[cell]?.groundLevel ?? 7,
      );
      const s = cam.scale * cam.zoom;
      return {
        x:
          box.left +
          cam.originX +
          (cam.frame.offsetX + p.x * cam.frame.zoom) * s,
        y:
          box.top +
          cam.originY +
          (cam.frame.offsetY + p.y * cam.frame.zoom) * s,
      };
    },
    highlights() {
      const out: Record<string, number[]> = {};
      for (const [key, cells] of input.highlights()) out[key] = [...cells];
      return out;
    },
    mode: input.mode,
    fxIdle: () => input.view.fx.idle(),
  };
}
