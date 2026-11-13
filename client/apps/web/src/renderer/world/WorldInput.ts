/**
 * Enrutado de los clics del mundo a intenciones de la sesión (sprint 14, T5). Los eventos de
 * `WorldView` (`cellClick`, `objectClick`, `actorClick`) y el atajo `showTriggers` se convierten en
 * `moveTo`, `useObject`, `attackGroup` y `showTriggers`; el renderer del mundo no sabe nada de
 * sesiones ni de paquetes.
 *
 * - `cellClick` botón 0 mueve al personaje.
 * - `objectClick`: `selectObjectMenu` decide entre menú de habilidades, habilidad directa
 *   (`Mayús` o clic derecho) o un clic en la celda (`moveTo`). Puertas, cofres y cercados llevan
 *   menú como el resto (sprint 24; el teclado de código lo abre el `KCK` posterior).
 * - `actorClick` botón 0 sobre un grupo de monstruos ataca; el resto de actores no hace nada con el
 *   izquierdo. El botón derecho abre el menú contextual del actor (sprint 16, `openActorMenu`).
 * - Atajo `showTriggers` (`A`, sprint 30): celdas de salida y destello.
 *
 * En pelea (sprint 18, T5; `docs/fight-ui.md` §2) los mismos eventos, más `cellHover`,
 * `actorHover` y `dragDrop`, siguen el modo de interacción (`placement`, `move`, `spell`,
 * `weapon`, `idle`): pintan las marcas de celdas (`setHighlights`, claves y estilos de
 * `HIGHLIGHT_KEYS`/`HIGHLIGHT_STYLES`), el cursor (`setCursor`) y emiten las intenciones de pelea.
 * El modo sale siempre del estado inmediato de la sesión (`sync`), así que al cambiar de héroe se
 * recalcula y `spell`/`weapon` no se conservan (V2). En `spell` el clic solo envía si
 * `selectSpellCast(...).ok` (V4); si no, el motivo va al chat (`notify`). Nada de esto construye
 * paquetes (V1).
 */

import {
  type FightSettings,
  type FightState,
  type Intent,
  type IntentResult,
  type LangData,
  type ObjectMenuEntry,
  type SessionState,
  selectIsMyTurn,
  selectMovePreview,
  selectObjectMenu,
  selectParkObjectAt,
  selectPlayedFighter,
  selectPlayedId,
  selectPlayedTeam,
  selectSpellBar,
  selectSpellCast,
  selectSpellPreview,
} from "@dc/game-core";
import { t } from "@dc/ui";
import {
  type CellHighlight,
  HIGHLIGHT_KEYS,
  HIGHLIGHT_STYLES,
  type HighlightKey,
  type HighlightStyle,
  placementStyle,
  type WorldCursor,
  type WorldEvent,
  type WorldEventName,
  type WorldView,
} from "@dc/world";
import type {
  FightInputMode,
  FightUiCommands,
  FightUiState,
} from "../fight/fightUi";
import {
  type AimContext,
  type AimEvent,
  type AimState,
  NO_AIM,
  stepTouchAim,
} from "../fight/touchAim";
import { itemName } from "../hud/langLookup";

/** Menú de habilidades que hay que enseñar. */
export interface WorldMenuRequest {
  /** Px CSS relativos al área del juego (donde se hizo clic). */
  x: number;
  y: number;
  title: string;
  /** Celda del objeto: la recibe `useObject` al elegir una entrada. */
  cell: number;
  entries: readonly ObjectMenuEntry[];
  /**
   * `parkObject` (sprint 49, H40): menú de un objeto de crianza del cercado del gremio; su única
   * entrada manda `removeParkObject` (`Ro`) en vez de `useObject`.
   */
  kind?: "parkObject";
}

/** Puente con el estado de UI de pelea compartido (`fight/fightUi.ts`). */
/** Ventana del doble clic sobre un PNJ, en ms del reloj de la sesión. */
const NPC_DOUBLE_CLICK_MS = 400;

export interface FightUiBridge {
  patch(patch: Partial<FightUiState>): void;
  register(commands: FightUiCommands): () => void;
}

export interface WorldInputDeps {
  view: Pick<WorldView, "on" | "flashCells"> &
    Partial<
      Pick<
        WorldView,
        "setHighlights" | "setCursor" | "centerOnActor" | "actorToScreen"
      >
    >;
  getState(): SessionState | null;
  getLang(): LangData;
  /** `session.do`. */
  run(intent: Intent): IntentResult;
  openMenu(menu: WorldMenuRequest): void;
  /** Clic derecho sobre un actor (sprint 16): `screen` en px relativos al lienzo. */
  openActorMenu?(actorId: number, screen: { x: number; y: number }): void;
  /** Clic en unas espadas del mapa (sprint 47, H19): abre «Peleas del mapa». */
  openFights?(): void;
  /**
   * Doble clic izquierdo sobre un PNJ (sprint 22, T5): ejecuta «Hablar». Devuelve `false` si no
   * pudo (la intención aún no existe, sesión cambiada); entonces el clic abre el menú.
   */
  talkToNpc?(actorId: number): boolean;
  /** Aviso de un fallo del selector (estado «error» del menú: no se abre y se registra). */
  warn(message: string): void;
  /** Sprint 18: ajustes de pelea (`advancedLos`); por defecto, se marcan las celdas válidas. */
  getFightSettings?(): Partial<
    Pick<FightSettings, "advancedLos" | "showMoveRange">
  >;
  /**
   * Sprint 30 (T6a): `general.ignoreFastClicks`. `false` deja pasar los clics de movimiento a menos
   * de 800 ms del anterior; por defecto (`true`) se ignoran, como en el Flash.
   */
  getIgnoreFastClicks?(): boolean;
  /** Sprint 18: línea `"fight"` en el chat de la sesión activa (motivo de un rechazo). */
  notify?(text: string): void;
  /** Sprint 18: estado de UI de pelea compartido con el HUD. */
  fightUi?: FightUiBridge;
  /** Reloj de la sesión (para `selectSpellBar`); por defecto `Date.now`. */
  now?(): number;
}

type KeyLike = Pick<
  KeyboardEvent,
  "key" | "ctrlKey" | "altKey" | "metaKey" | "shiftKey"
> &
  Partial<Pick<KeyboardEvent, "code">>;

export interface WorldInputHandle {
  /** Tecla pulsada con el mundo enfocado: solo el `Espacio` de pelea (paneo o «Pasar turno»). */
  keyDown(e: KeyLike): boolean;
  /** `Esc` en pelea: sale del modo hechizo o arma. Devuelve `true` si había algo que cancelar. */
  cancelMode(): boolean;
  /** Atajo `showTriggers`: pide y destella las casillas de salida. */
  showTriggers(): void;
  /**
   * El atajo `passTurn` coincidió con `Espacio` (su alternativo por defecto): al soltar sin arrastrar
   * se pasará el turno. Sin esta llamada el `Espacio` solo panea, así que quitar o cambiar el
   * alternativo en la pestaña Atajos lo desactiva de verdad.
   */
  armSpacePass(): void;
  /** Tecla soltada (sprint 18: `Espacio` sin arrastrar = «Pasar turno» si el atajo lo armó). */
  keyUp(
    e: Pick<KeyboardEvent, "key"> & Partial<Pick<KeyboardEvent, "code">>,
  ): boolean;
  /** Se pulsó el ratón (con `Espacio` pulsado, es un paneo y no un «Pasar turno»). */
  pointerDown(): void;
  /** El estado de la sesión cambió: recalcula el modo de pelea y las marcas. */
  sync(): void;
  /** Modo de interacción de pelea actual. */
  mode(): FightInputMode;
  /** Marcas pintadas por clave (solo las no vacías). */
  highlights(): ReadonlyMap<string, readonly number[]>;
  dispose(): void;
}

const IDLE: FightInputMode = { kind: "idle" };
const MOVE: FightInputMode = { kind: "move" };
const PLACEMENT: FightInputMode = { kind: "placement" };

const ALL_KEYS: readonly HighlightKey[] = Object.values(HIGHLIGHT_KEYS);

/**
 * Sprint 55 (T2; maqueta v17, estado `hold`): con el dedo, el menú de mantener pulsado sale a la
 * derecha del aro y algo más arriba, para que el dedo no tape su principio. Con el ratón, en el
 * cursor, como siempre.
 */
const TOUCH_MENU_DX = 34;
const TOUCH_MENU_DY = -100;

function menuPoint(e: WorldEvent): { x: number; y: number } {
  return e.touch === true
    ? {
        x: e.screen.x + TOUCH_MENU_DX,
        y: Math.max(0, e.screen.y + TOUCH_MENU_DY),
      }
    : e.screen;
}

/** Texto en español del motivo de un rechazo (`IntentFailure` o `SpellAvailability`). */
export function fightReasonText(reason: string): string {
  const key = `fight.reason.${reason}`;
  const text = t(key);
  return text === key ? t("fight.reason.generic") : text;
}

function sameCells(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Modo que corresponde al estado, sin contar `spell`/`weapon` (los elige el jugador). */
function baseMode(state: SessionState | null): FightInputMode | null {
  const fight = state?.fight ?? null;
  if (state === null || fight === null) return null;
  if (fight.phase === "placement") return fight.spectator ? IDLE : PLACEMENT;
  if (fight.phase === "active" && selectIsMyTurn(state)) return MOVE;
  return IDLE;
}

function aliveFighterAt(fight: FightState, cell: number | null) {
  if (cell === null) return undefined;
  for (const f of fight.fighters.values()) {
    if (f.cell === cell && !f.dead && !f.hidden) return f;
  }
  return undefined;
}

export function attachWorldInput(deps: WorldInputDeps): WorldInputHandle {
  const { view } = deps;

  // ---- Estado de la entrada de pelea ----
  let mode: FightInputMode = IDLE;
  /** `sessionId|fightKey` de la pelea que se está pintando (`null` sin pelea). */
  let fightScene: string | null = null;
  /** `sessionId|mapId`: al cambiar, la vista ya borró sus marcas (`showSession`/`map.replaced`). */
  let mapScene: string | null = null;
  let hoverCell: number | null = null;
  const painted = new Map<string, readonly number[]>();
  /** Color pintado por clave: las casillas de colocación cambian de color con el equipo jugado. */
  const paintedColor = new Map<string, number>();
  let cursor: WorldCursor = "default";
  let spaceHeld = false;
  let spaceDragged = false;
  /** El despachador reconoció `Espacio` como atajo de `passTurn` en esta pulsación. */
  let spacePassArmed = false;

  const now = (): number => deps.now?.() ?? Date.now();
  const notify = (reason: string): void => {
    deps.notify?.(fightReasonText(reason));
  };
  const report = (result: IntentResult): IntentResult => {
    if (!result.ok) notify(result.reason);
    return result;
  };

  const setCursor = (next: WorldCursor): void => {
    if (next === cursor) return;
    cursor = next;
    view.setCursor?.(next);
  };

  /** Calcula y pinta las marcas del modo actual (solo envía las claves que cambian). */
  const paint = (): void => {
    const state = deps.getState();
    const fight = state?.fight ?? null;
    const want = new Map<HighlightKey, readonly number[]>();
    for (const key of ALL_KEYS) want.set(key, []);
    const styles = new Map<HighlightKey, HighlightStyle>();
    let nextCursor: WorldCursor = "default";
    let pathCost: number | null = null;
    if (state !== null && fight !== null) {
      if (fight.phase === "placement") {
        want.set(HIGHLIGHT_KEYS.placementTeam0, fight.placementCells[0]);
        want.set(HIGHLIGHT_KEYS.placementTeam1, fight.placementCells[1]);
        // Propias azules y rivales rojas (maqueta v10); el espectador, por índice.
        const own = selectPlayedTeam(state);
        styles.set(HIGHLIGHT_KEYS.placementTeam0, placementStyle(0, own));
        styles.set(HIGHLIGHT_KEYS.placementTeam1, placementStyle(1, own));
      }
      if (mode.kind === "move") {
        const preview = selectMovePreview(state, hoverCell);
        // Sprint 30 (T6a): `combat.showMoveRange` (`OPTION_SPRITEMOVE`) apaga solo el alcance.
        if (deps.getFightSettings?.().showMoveRange ?? true) {
          want.set(HIGHLIGHT_KEYS.moveReach, [...preview.reach.keys()]);
        }
        if (preview.path !== null && preview.path.length > 0) {
          const start = selectPlayedFighter(state)?.cell;
          const path = preview.path.filter((cell) => cell !== start);
          want.set(HIGHLIGHT_KEYS.movePath, path);
          pathCost = path.length;
        }
      } else if (mode.kind === "spell" || mode.kind === "weapon") {
        const preview = selectSpellPreview(
          state,
          deps.getLang(),
          mode.kind === "spell" ? mode.spellId : "weapon",
          hoverCell,
        );
        want.set(HIGHLIGHT_KEYS.spellRange, preview.rangeCells);
        if (deps.getFightSettings?.().advancedLos ?? true) {
          want.set(HIGHLIGHT_KEYS.spellAllowed, preview.allowedCells);
        }
        want.set(HIGHLIGHT_KEYS.spellZone, preview.zoneCells);
        nextCursor =
          hoverCell !== null && !preview.canCast ? "forbidden" : "spell";
      } else if (mode.kind === "flag" && hoverCell !== null) {
        // `switchToFlagSet` pinta la celda bajo el ratón (`addPointerShape("C", 0, ...)`).
        want.set(HIGHLIGHT_KEYS.spellZone, [hoverCell]);
        nextCursor = "spell";
      }
    }
    const changed: CellHighlight[] = [];
    for (const [key, cells] of want) {
      const before = painted.get(key) ?? [];
      const style = styles.get(key) ?? HIGHLIGHT_STYLES[key];
      if (
        sameCells(before, cells) &&
        (cells.length === 0 || paintedColor.get(key) === style.color)
      ) {
        continue;
      }
      changed.push({ key, cells, ...style });
      if (cells.length === 0) {
        painted.delete(key);
        paintedColor.delete(key);
      } else {
        painted.set(key, cells);
        paintedColor.set(key, style.color);
      }
    }
    if (changed.length > 0) view.setHighlights?.(changed);
    setCursor(nextCursor);
    if (fight !== null) deps.fightUi?.patch({ pathCost });
  };

  // ---- Sprint 55 (T3): apuntado de dos toques (`fight/touchAim.ts`) ----
  let aim: AimState = NO_AIM;
  /** Punto del último toque que dejó vista previa o ficha (px CSS del lienzo). */
  let aimScreen: { x: number; y: number } = { x: 0, y: 0 };

  /** Olvida la vista previa táctil (sin repintar: lo hace quien llama). */
  const dropAim = (): void => {
    if (aim.kind === "none") return;
    if (aim.kind === "cell") hoverCell = null;
    if (aim.kind === "fighter") deps.fightUi?.patch({ hover: null });
    aim = NO_AIM;
    deps.fightUi?.patch({ aim: null });
  };

  const setMode = (next: FightInputMode): void => {
    mode = next;
    dropAim();
    deps.fightUi?.patch({ mode });
    paint();
  };

  const sync = (): void => {
    const state = deps.getState();
    const fight = state?.fight ?? null;
    const before = mode;
    const map =
      state === null ? null : `${state.sessionId}|${state.map?.id ?? ""}`;
    if (map !== mapScene) {
      // Escena nueva: la vista ya no tiene marcas ni cursor de pelea.
      mapScene = map;
      painted.clear();
      paintedColor.clear();
      cursor = "default";
      hoverCell = null;
      if (aim.kind !== "none") {
        aim = NO_AIM;
        deps.fightUi?.patch({ aim: null });
      }
    }
    if (state === null || fight === null) {
      if (fightScene !== null) {
        // Fin de la pelea: la vista borra sus marcas sola (`fight.model` `null`).
        fightScene = null;
        painted.clear();
        paintedColor.clear();
        cursor = "default";
        mode = IDLE;
        aim = NO_AIM;
        deps.fightUi?.patch({
          sessionId: null,
          mode,
          hover: null,
          pathCost: null,
          aim: null,
        });
      }
      return;
    }
    const scene = `${state.sessionId}|${fight.fightKey}`;
    const base = baseMode(state) ?? IDLE;
    const newScene = scene !== fightScene;
    if (newScene) {
      fightScene = scene;
      mode = base;
      deps.fightUi?.patch({ sessionId: state.sessionId, hover: null });
    } else if (
      !(
        (base.kind === "move" &&
          (mode.kind === "spell" || mode.kind === "weapon")) ||
        (mode.kind === "flag" && !fight.spectator)
      )
    ) {
      mode = base;
    }
    // Otro modo (fin del turno, otra pelea): la vista previa táctil ya no vale.
    if (mode !== before || newScene) dropAim();
    deps.fightUi?.patch({ mode });
    paint();
  };

  const inFight = (): SessionState | null => {
    const state = deps.getState();
    return state?.fight != null ? state : null;
  };

  // ---- Órdenes de la UI de pelea ----
  const selectSpell = (spellId: number, self: boolean): void => {
    const state = inFight();
    if (state === null) return;
    if (state.fight?.phase !== "active" || !selectIsMyTurn(state)) {
      notify("notMyTurn");
      return;
    }
    const lang = deps.getLang();
    const entry = selectSpellBar(state, lang, now()).find(
      (e) => e.spellId === spellId,
    );
    if (entry !== undefined && entry.availability !== "ok") {
      notify(entry.availability);
      return;
    }
    if (self) {
      // Lanzar sobre uno mismo (Demonis): en la celda propia, también sujeto a V4.
      const me = selectPlayedFighter(state);
      if (me === null) return;
      const cast = selectSpellCast(state, lang, spellId, me.cell);
      if (!cast.ok) {
        notify(cast.reason);
        return;
      }
      report(deps.run({ type: "castSpell", spellId, cell: me.cell }));
      return;
    }
    if (mode.kind === "spell" && mode.spellId === spellId) setMode(MOVE);
    else setMode({ kind: "spell", spellId });
  };

  const toggleWeapon = (): void => {
    const state = inFight();
    if (state === null) return;
    if (mode.kind === "weapon") {
      setMode(MOVE);
      return;
    }
    if (baseMode(state)?.kind !== "move") {
      notify("notMyTurn");
      return;
    }
    setMode({ kind: "weapon" });
  };

  const passTurn = (): void => {
    const state = inFight();
    if (state === null) return;
    // En la colocación, «Pasar turno» es «Listo» (`GR1`), como el botón de la barra de colocación.
    if (state.fight?.phase === "placement") {
      const me = selectPlayedFighter(state);
      if (me === null || state.fight.spectator) return;
      report(deps.run({ type: "fightReady", ready: !me.ready }));
      return;
    }
    report(deps.run({ type: "passTurn" }));
  };

  // Sprint 50 (H43): la bandera (`FightOptionButtons._btnFlag`, atajo `SHOW_CELL`) en cualquier fase.
  const showCell = (): void => {
    const state = inFight();
    if (state === null || state.fight?.spectator) return;
    if (mode.kind === "flag") setMode(baseMode(state) ?? IDLE);
    else setMode({ kind: "flag" });
  };

  // Sprint 50 (H42): la línea de turnos apunta, centra la cámara y enseña la ficha.
  const targetFighter = (id: number): boolean => {
    const state = inFight();
    const fighter = state?.fight?.fighters.get(id);
    if (state === null || fighter === undefined) return false;
    if (mode.kind !== "spell" && mode.kind !== "weapon") return false;
    if (fighter.dead || fighter.hidden) return false;
    fightClick(state, fighter.cell, 0);
    return true;
  };

  const focusFighter = (id: number): void => {
    if (inFight() === null) return;
    view.centerOnActor?.(id);
  };

  const hoverFighter = (id: number | null): void => {
    const state = inFight();
    if (state === null) return;
    const screen = id === null ? null : (view.actorToScreen?.(id) ?? null);
    deps.fightUi?.patch({
      hover:
        id === null || screen === null
          ? null
          : { actorId: id, screen: { x: screen.x, y: screen.y } },
    });
  };

  const offCommands = deps.fightUi?.register({
    selectSpell,
    toggleWeapon,
    passTurn,
    showCell,
    targetFighter,
    focusFighter,
    hoverFighter,
    // Botones de la tarjeta del apuntado de dos toques (sprint 55, T3).
    confirmAim: () => {
      const state = inFight();
      if (state === null || aim.kind !== "cell") return;
      applyAim(
        state,
        { type: "confirm" },
        aimContext(state, aim.cell, null),
        null,
      );
    },
    cancelAim: () => {
      const state = inFight();
      if (state === null) return;
      applyAim(state, { type: "cancel" }, aimContext(state, null, null), null);
    },
  });

  /** Clic en una celda en pelea (también sobre un actor u objeto de esa celda). */
  const fightClick = (
    state: SessionState,
    cell: number | null,
    button: number,
  ): void => {
    const fight = state.fight;
    if (fight === null) return;
    if (button === 2) {
      if (mode.kind === "spell" || mode.kind === "weapon") setMode(MOVE);
      if (mode.kind === "flag") setMode(baseMode(state) ?? IDLE);
      return;
    }
    if (button !== 0 || cell === null) return;
    const lang = deps.getLang();
    switch (mode.kind) {
      case "placement": {
        const team = fight.myTeam;
        if (team === null || !fight.placementCells[team].includes(cell)) return;
        report(deps.run({ type: "fightPlace", cell }));
        return;
      }
      case "move": {
        if (!selectMovePreview(state, null).reach.has(cell)) return;
        report(deps.run({ type: "fightMove", cell }));
        return;
      }
      case "spell": {
        const cast = selectSpellCast(state, lang, mode.spellId, cell);
        if (!cast.ok) {
          notify(cast.reason);
          return;
        }
        const result = report(
          deps.run({ type: "castSpell", spellId: mode.spellId, cell }),
        );
        if (result.ok) setMode(MOVE);
        return;
      }
      case "weapon": {
        if (state.pending.fight.castOpenSince !== null) {
          notify("busy");
          return;
        }
        const preview = selectSpellPreview(state, lang, "weapon", cell);
        if (!preview.canCast) {
          notify(preview.reason ?? "range");
          return;
        }
        const result = report(deps.run({ type: "weaponAttack", cell }));
        if (result.ok) setMode(MOVE);
        return;
      }
      case "flag": {
        setMode(baseMode(state) ?? IDLE);
        report(deps.run({ type: "fightShowCell", cell }));
        return;
      }
      case "idle":
        return;
    }
  };

  /** Contexto del apuntado de dos toques para una casilla (`fight/touchAim.ts`). */
  const aimContext = (
    state: SessionState,
    cell: number | null,
    actorId: number | null,
  ): AimContext => {
    const fight = state.fight;
    const kind =
      mode.kind === "move"
        ? "move"
        : mode.kind === "spell" || mode.kind === "weapon"
          ? "spell"
          : mode.kind === "idle"
            ? "idle"
            : "direct";
    let fighterAt: number | null = null;
    if (fight !== null) {
      const byActor =
        actorId === null ? undefined : fight.fighters.get(actorId);
      const f =
        byActor !== undefined && !byActor.dead && !byActor.hidden
          ? byActor
          : aliveFighterAt(fight, cell);
      fighterAt = f?.id ?? null;
    }
    let previewable = false;
    if (cell !== null) {
      if (kind === "move") {
        previewable = selectMovePreview(state, null).reach.has(cell);
      } else if (kind === "spell") {
        const preview = selectSpellPreview(
          state,
          deps.getLang(),
          mode.kind === "spell" ? mode.spellId : "weapon",
          null,
        );
        previewable = preview.rangeCells.includes(cell);
      }
    }
    return { mode: kind, fighterAt, previewable };
  };

  /** Aplica un paso del apuntado de dos toques: vista previa, ficha o la acción del clic. */
  const applyAim = (
    state: SessionState,
    event: AimEvent,
    ctx: AimContext,
    screen: { x: number; y: number } | null,
  ): void => {
    const step = stepTouchAim(aim, event, ctx);
    const prev = aim;
    aim = step.state;
    if (screen !== null) aimScreen = screen;
    if (prev.kind === "fighter" && aim.kind !== "fighter") {
      deps.fightUi?.patch({ hover: null });
    }
    if (aim.kind === "fighter") {
      const at = view.actorToScreen?.(aim.id) ?? aimScreen;
      deps.fightUi?.patch({
        hover: { actorId: aim.id, screen: { x: at.x, y: at.y } },
      });
    }
    if (aim.kind === "cell") {
      const cell = aim.cell;
      hoverCell = cell;
      const targeting = mode.kind === "spell" || mode.kind === "weapon";
      const preview = targeting
        ? selectSpellPreview(
            state,
            deps.getLang(),
            mode.kind === "spell" ? mode.spellId : "weapon",
            cell,
          )
        : null;
      deps.fightUi?.patch({
        aim: {
          kind: mode.kind === "spell" ? "spell" : targeting ? "weapon" : "move",
          cell,
          screen: aimScreen,
          targetId: ctx.fighterAt,
          reason: preview === null || preview.canCast ? null : preview.reason,
        },
      });
    } else {
      if (prev.kind === "cell") hoverCell = null;
      deps.fightUi?.patch({ aim: null });
    }
    const effect = step.effect;
    if (effect === null) {
      paint();
      return;
    }
    switch (effect.type) {
      case "commit":
      case "direct":
        // Lo mismo que el clic del ratón; antes se quita la vista previa (el camino ya no vale).
        paint();
        fightClick(state, effect.cell, 0);
        return;
      case "cancelMode":
        setMode(MOVE);
        return;
    }
  };

  /** Toque (dedo) en pelea, sobre una casilla, un luchador o un objeto. */
  const touchFightTap = (
    state: SessionState,
    cell: number | null,
    actorId: number | null,
    screen: { x: number; y: number },
  ): void => {
    applyAim(
      state,
      { type: "tap", cell },
      aimContext(state, cell, actorId),
      screen,
    );
  };

  // ---- Eventos del mundo ----
  const inTutorial = (): boolean =>
    deps.getState()?.world?.tutorial?.phase === "running";

  const moveIntent = (cell: number): Intent =>
    deps.getIgnoreFastClicks?.() === false
      ? { type: "moveTo", cell, allowFast: true }
      : { type: "moveTo", cell };

  const onCell = (e: WorldEvent): void => {
    const fightState = inFight();
    if (fightState !== null) {
      if (e.touch === true && e.button === 0) {
        touchFightTap(fightState, e.cellId, null, e.screen);
        return;
      }
      if (e.button === 2) dropAim();
      fightClick(fightState, e.cellId, e.button);
      return;
    }
    if (e.button !== 0 || e.cellId === null) return;
    // Sprint 52 (H17): en un minijuego el clic lo atiende el guion (`moveTo` manda `YAC` y no anda).
    if (inTutorial()) {
      deps.run(moveIntent(e.cellId));
      return;
    }
    // Sprint 47 (H19): las espadas de una pelea (`Gc+`) abren «Peleas del mapa» en vez de andar.
    const flags = deps.getState()?.world.mapScene.fightFlags;
    const cell = e.cellId;
    // Sprint 49 (H40): un objeto de crianza del cercado del gremio abre «Retirar» (`Ro`).
    const state = deps.getState();
    const parkObject = state === null ? null : selectParkObjectAt(state, cell);
    if (parkObject !== null) {
      deps.openMenu({
        x: e.screen.x,
        y: e.screen.y,
        title:
          itemName(deps.getLang(), parkObject.templateId) ??
          t("world.park.object"),
        cell,
        kind: "parkObject",
        entries: [
          { skillId: -1, label: t("world.park.remove"), enabled: true },
        ],
      });
      return;
    }
    if (
      deps.openFights !== undefined &&
      flags !== undefined &&
      [...flags.values()].some((f) => f.sides.some((s) => s.cell === cell))
    ) {
      deps.openFights();
      return;
    }
    deps.run(moveIntent(e.cellId));
  };

  /**
   * Sprint 29 (T8): clic en una barra de borde o su sol, `YED|<dir>` (`edgeGo`, T3). El mundo no
   * emite `cellClick` por ese clic; en pelea no hay barras.
   */
  const onEdge = (e: WorldEvent): void => {
    if (e.button !== 0 || e.dir === undefined || inFight() !== null) return;
    deps.run({ type: "edgeGo", dir: e.dir });
  };

  const onObject = (e: WorldEvent): void => {
    const cell = e.cellId;
    const state = deps.getState();
    if (cell === null || state === null) return;
    if (state.fight != null) {
      // En pelea los objetos son celdas: nada de menús ni habilidades.
      if (e.touch === true && e.button === 0) {
        touchFightTap(state, cell, null, e.screen);
        return;
      }
      if (e.button === 2) dropAim();
      fightClick(state, cell, e.button);
      return;
    }
    if (e.button === 1) return;
    if (inTutorial()) {
      deps.run({
        type: "tutorialClick",
        event: { code: "OBJECT_RELEASE", cell, objectId: null },
      });
      return;
    }
    let menu: ReturnType<typeof selectObjectMenu>;
    try {
      menu = selectObjectMenu(state, deps.getLang(), cell, {
        shift: e.shift,
        rightClick: e.button === 2,
      });
    } catch (error) {
      // Estado «error»: el menú no se abre y se registra.
      deps.warn(
        `world: fallo al preparar el menú del objeto de la celda ${cell}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return;
    }
    switch (menu.kind) {
      case "menu":
        // Estado «vacío»: sin entradas no se abre.
        if (menu.entries.length === 0) return;
        deps.openMenu({
          ...menuPoint(e),
          title: menu.title,
          cell,
          entries: menu.entries,
        });
        return;
      case "direct":
        deps.run({ type: "useObject", cell, skillId: menu.skillId });
        return;
      case "cell":
        // Lang sin cargar o sin skills: el objeto cuenta como una celda más.
        if (e.button === 0) deps.run(moveIntent(cell));
        return;
    }
  };

  let lastNpcClick: { id: number; at: number } | null = null;

  const onActor = (e: WorldEvent): void => {
    if (e.actorId === undefined) return;
    const fightState = inFight();
    if (fightState?.fight != null) {
      const targeting = mode.kind === "spell" || mode.kind === "weapon";
      if (e.touch === true && e.button === 0) {
        const fighter = fightState.fight.fighters.get(e.actorId);
        touchFightTap(
          fightState,
          fighter?.cell ?? e.cellId,
          e.actorId,
          e.screen,
        );
        return;
      }
      if (e.button === 2) {
        dropAim();
        if (targeting) setMode(MOVE);
        else deps.openActorMenu?.(e.actorId, menuPoint(e));
        return;
      }
      // Con un hechizo o el arma, el clic en un luchador apunta a su celda.
      if (e.button === 0 && targeting) {
        const fighter = fightState.fight.fighters.get(e.actorId);
        fightClick(fightState, fighter?.cell ?? e.cellId, 0);
      }
      return;
    }
    // Sprint 52 (H17): `onSpriteRelease` en un minijuego solo avisa al guion (`DofusBattlefield.as:1544-1548`).
    if (inTutorial()) {
      deps.run({
        type: "tutorialClick",
        event: { code: "SPRITE_RELEASE", spriteId: e.actorId },
      });
      return;
    }
    if (e.button === 2) {
      deps.openActorMenu?.(e.actorId, menuPoint(e));
      return;
    }
    if (e.button !== 0) return;
    const actor = deps.getState()?.actors.get(e.actorId);
    if (actor?.kind === "npc") {
      // Sprint 22 (T5): un clic abre el menú del PNJ; el doble clic es «Hablar».
      const t = now();
      const double =
        lastNpcClick !== null &&
        lastNpcClick.id === actor.id &&
        t - lastNpcClick.at <= NPC_DOUBLE_CLICK_MS;
      lastNpcClick = double ? null : { id: actor.id, at: t };
      if (double && deps.talkToNpc?.(actor.id) === true) return;
      deps.openActorMenu?.(actor.id, menuPoint(e));
      return;
    }
    if (actor?.kind !== "monsterGroup") return;
    deps.run({ type: "attackGroup", groupId: actor.id });
  };

  const onCellHover = (e: WorldEvent): void => {
    if (e.cellId === hoverCell) return;
    hoverCell = e.cellId;
    if (inFight() !== null) paint();
  };

  const onActorHover = (e: WorldEvent): void => {
    const state = inFight();
    if (state?.fight == null) return;
    const id = e.actorId;
    const fighter = id === undefined ? undefined : state.fight.fighters.get(id);
    deps.fightUi?.patch({
      hover:
        id === undefined || fighter === undefined || fighter.dead
          ? null
          : { actorId: id, screen: e.screen },
    });
  };

  /** Colocación por arrastre (`docs/fight-ui.md` §2, fila `placement`). */
  const onDragDrop = (e: WorldEvent): void => {
    const state = inFight();
    const fight = state?.fight ?? null;
    if (state === null || fight === null || mode.kind !== "placement") return;
    const team = fight.myTeam;
    if (team === null || e.cellId === null || e.from === undefined) return;
    const fromId =
      e.from.actorId ?? aliveFighterAt(fight, e.from.cellId)?.id ?? null;
    if (fromId === null) return;
    const own =
      fromId === selectPlayedId(state) || fromId === state.character?.id;
    const controllable = (fight.summons?.controllable ?? []).includes(fromId);
    if (!own && !controllable) return;
    const targetId = e.actorId ?? aliveFighterAt(fight, e.cellId)?.id;
    if (targetId !== undefined && targetId !== fromId) {
      if (fight.fighters.get(targetId)?.team !== team) return;
      report(deps.run({ type: "fightSwap", fighterId: targetId }));
      return;
    }
    if (!fight.placementCells[team].includes(e.cellId)) return;
    report(
      deps.run(
        own
          ? { type: "fightPlace", cell: e.cellId }
          : { type: "fightMoveControlled", fighterId: fromId, cell: e.cellId },
      ),
    );
  };

  const subscriptions: Array<[WorldEventName, (e: WorldEvent) => void]> = [
    ["cellClick", onCell],
    ["objectClick", onObject],
    ["actorClick", onActor],
    ["cellHover", onCellHover],
    ["actorHover", onActorHover],
    ["dragDrop", onDragDrop],
    ["edgeClick", onEdge],
  ];
  const offs = subscriptions.map(([name, cb]) => view.on(name, cb));

  const isSpace = (e: { key: string; code?: string | undefined }): boolean =>
    e.code === "Space" || e.key === " ";

  return {
    keyDown(e) {
      // Solo queda el `Espacio` de pelea: sigue paneando (sprint 12) y «Pasar turno» va al soltarlo
      // sin arrastrar. El resto de teclas son atajos configurables (`worldShortcuts.ts`).
      const state = inFight();
      if (state === null || state.fight?.phase !== "active") return false;
      if (!isSpace(e)) return false;
      if (!spaceHeld) {
        spaceHeld = true;
        spaceDragged = false;
      }
      return false;
    },
    cancelMode() {
      const fighting = inFight();
      if (fighting !== null && mode.kind === "flag") {
        setMode(baseMode(fighting) ?? IDLE);
        return true;
      }
      if (fighting?.fight?.phase !== "active") return false;
      if (mode.kind !== "spell" && mode.kind !== "weapon") return false;
      setMode(MOVE);
      return true;
    },
    armSpacePass() {
      spacePassArmed = true;
    },
    showTriggers() {
      const result = deps.run({ type: "showTriggers" });
      if (result.ok && result.cells !== undefined && result.cells.length > 0) {
        view.flashCells([...result.cells], "trigger");
      }
    },
    keyUp(e) {
      if (!isSpace(e)) return false;
      const armed = spacePassArmed;
      spacePassArmed = false;
      if (!spaceHeld) return false;
      spaceHeld = false;
      if (!armed || spaceDragged || inFight()?.fight?.phase !== "active") {
        return false;
      }
      passTurn();
      return true;
    },
    pointerDown() {
      if (spaceHeld) spaceDragged = true;
    },
    sync,
    mode: () => mode,
    highlights: () => painted,
    dispose() {
      for (const off of offs) off();
      offCommands?.();
    },
  };
}
