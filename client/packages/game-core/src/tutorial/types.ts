/**
 * Minijuegos del PNJ de pago (sprint 52, H17): guiones `data/tutorials.json` (etapa `tutorials` del
 * pipeline) y su estado de ejecución. El Flash los ejecuta con `dofus/managers/TutorialManager.as`;
 * aquí se reproducen los bloques y acciones que usan los minijuegos de la tabla `tutoriel` del
 * servidor (21 a 31). Datos planos: sin DOM ni Pixi.
 */

/** Siguiente bloque: un id o una lista (se elige uno al azar, `TutorialManager.as:493-505`). */
export type TutorialNext = number | readonly number[] | null;

export type TutorialBloc =
  | {
      kind: "action";
      id: number;
      code: string;
      params: readonly unknown[];
      next: TutorialNext;
      keepLastWaiting: boolean;
    }
  | {
      kind: "waiting";
      id: number;
      /** ms; 0 = sin límite. */
      timeout: number;
      cases: readonly {
        code: string;
        params: readonly unknown[] | null;
        next: TutorialNext;
      }[];
    }
  | {
      kind: "if";
      id: number;
      left: unknown;
      operator: string;
      right: unknown;
      ifTrue: TutorialNext;
      ifFalse: TutorialNext;
    };

/** Un guion tal cual lo escribe la etapa `tutorials`, con los textos ya resueltos. */
export interface TutorialScript {
  mapId: number | null;
  rootBlocId: number;
  rootExitBlocId: number | null;
  canCancel: boolean;
  blocs: readonly TutorialBloc[];
}

/** Texto centrado (`CenterText` con `background`, `timer` y `text`, `CenterText.as`). */
export interface TutorialCenterText {
  text: string;
  background: boolean;
  /** ms de la sesión; `null` = hasta que otro lo sustituya o acabe el minijuego. */
  until: number | null;
}

/** Cuenta atrás del banner (`Banner.startTimer(segundos)`, `Banner.as:233-238`). */
export interface TutorialChrono {
  startedAt: number;
  durationMs: number;
}

/**
 * Minijuego en curso (`state.world.tutorial`). `loading` desde el `TC` hasta que el cliente tiene el
 * guion; `running` mientras se ejecuta. Al terminar se manda `TV` y vuelve a `null`.
 */
export interface TutorialState {
  key: string;
  id: number;
  phase: "loading" | "running";
  script: TutorialScript | null;
  /** Bloque que toca ejecutar; `null` si está parado en una espera. */
  pc: number | null;
  /** La secuencia está ocupada (movimiento, bocadillo) hasta este instante. */
  busyUntil: number;
  /** Espera cuyos casos atienden los clics; sigue tras una acción con `keepLastWaiting`. */
  waiting: number | null;
  /** Fin de la espera (`TIMEOUT`); `null` sin límite o sin espera. */
  deadline: number | null;
  vars: Readonly<Record<string, number>>;
  /** `INTERAC_SET`: constante de `ank.battlefield.Constants`; `null` = la del juego. */
  interaction: number | null;
  centerText: TutorialCenterText | null;
  chrono: TutorialChrono | null;
  /** Semilla del azar de las listas de siguientes (determinista en los tests). */
  seed: number;
}

/** Clic que espera un bloque (`DofusBattlefield.as:1284-1286,1544-1546,2378-2380`). */
export type TutorialEvent =
  | { code: "CELL_RELEASE"; cell: number }
  | { code: "SPRITE_RELEASE"; spriteId: number }
  /** Objeto interactivo: celda y gfx del objeto (`null` si no se conoce). */
  | { code: "OBJECT_RELEASE"; cell: number; objectId: number | null };
