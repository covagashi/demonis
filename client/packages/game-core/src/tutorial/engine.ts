/**
 * Ejecución de un minijuego (sprint 52, H17), como `dofus/managers/TutorialManager.as`: los bloques
 * de acción se ejecutan en orden, una espera para hasta su `TIMEOUT` o un clic, y una condición
 * elige el siguiente con las variables del guion. `END` manda `TV<lista>|<celda>|<dir>` con la
 * celda y la dirección del personaje (que el guion puede haber movido, `TutorialManager.as:73-80`).
 *
 * Diferencias con el Flash, a propósito: un bloque que no existe o una acción que no se conoce no
 * dejan el minijuego colgado (el Flash se queda parado y el personaje ausente hasta reconectar):
 * la acción desconocida se salta y el bloque que falta termina con `TV0`.
 */

import type { PlayerActorWire } from "@dc/protocol";
import { out } from "@dc/protocol";

import type { Actor } from "../actors/types";
import { pushOverhead } from "../chat/overheads";
import { moveActorAlong } from "../movement/reducer";
import { findPath } from "../rules/pathfinding";
import type { Effect } from "../session/autoReplies";
import { selectMapGrid } from "../state/selectors";
import type { SessionState } from "../state/types";
import type {
  TutorialBloc,
  TutorialEvent,
  TutorialNext,
  TutorialScript,
  TutorialState,
} from "./types";

/** `ank.battlefield.Constants`: valores de `INTERAC_SET` (`Constants.as:43-55`). */
const INTERACTIONS: Readonly<Record<string, number>> = {
  INTERACTION_NONE: 0,
  INTERACTION_CELL_NONE: 1,
  INTERACTION_CELL_RELEASE: 2,
  INTERACTION_CELL_OVER_OUT: 3,
  INTERACTION_CELL_RELEASE_OVER_OUT: 4,
};

/** Lo que espera la secuencia tras un bocadillo (`TutorialManager.as:251-252`, 200 ms). */
const BUBBLE_WAIT_MS = 200;
/** Tope de bloques por paso: un guion en bucle sin esperas no congela la sesión. */
const MAX_BLOCS_PER_STEP = 500;

export interface TutorialOutcome {
  state: SessionState;
  effects: Effect[];
}

function withTutorial(
  state: SessionState,
  tutorial: TutorialState | null,
): SessionState {
  return { ...state, world: { ...state.world, tutorial } };
}

/** `TC`: el cliente aún no tiene el guion. */
export function tutorialLoading(
  state: SessionState,
  key: string,
  id: number,
  now: number,
): SessionState {
  return withTutorial(state, {
    key,
    id,
    phase: "loading",
    script: null,
    pc: null,
    busyUntil: now,
    waiting: null,
    deadline: null,
    vars: {},
    interaction: null,
    centerText: null,
    chrono: null,
    seed: now >>> 0 || 1,
  });
}

/** Siguiente número del azar (mulberry32) y la semilla nueva. */
function random(seed: number): { value: number; seed: number } {
  let t = (seed + 0x6d2b79f5) >>> 0;
  const next = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, seed: next };
}

function pick(
  tutorial: TutorialState,
  next: TutorialNext,
): { id: number | null; tutorial: TutorialState } {
  if (next === null) return { id: null, tutorial };
  if (typeof next === "number") return { id: next, tutorial };
  if (next.length === 0) return { id: null, tutorial };
  const r = random(tutorial.seed);
  const id = next[Math.floor(r.value * next.length)] ?? null;
  return { id, tutorial: { ...tutorial, seed: r.seed } };
}

function blocById(script: TutorialScript, id: number): TutorialBloc | null {
  return script.blocs.find((b) => b.id === id) ?? null;
}

/** `extractVarName`: `nombre|var1|var2` es `nombre_<valor de var1>_<valor de var2>`. */
function varName(vars: Readonly<Record<string, number>>, raw: string): string {
  const parts = raw.split("|");
  let name = parts[0] ?? raw;
  for (const p of parts.slice(1)) name += `_${String(vars[p])}`;
  return name;
}

function extractValue(
  vars: Readonly<Record<string, number>>,
  v: unknown,
): number | undefined {
  if (typeof v === "string") return vars[varName(vars, v)];
  return typeof v === "number" ? v : undefined;
}

/** `getSpriteIDFromData`: 0 es el personaje; `c<celda>` es quien está en esa celda. */
function spriteId(state: SessionState, ref: unknown): number | null {
  if (typeof ref === "number") {
    return ref !== 0 ? ref : (state.character?.id ?? null);
  }
  if (typeof ref === "string" && ref.startsWith("c")) {
    const cell = Number(ref.slice(1));
    let found: Actor | null = null;
    for (const a of state.actors.values()) {
      if (a.cell === cell && (found === null || a.addedSeq > found.addedSeq)) {
        found = a;
      }
    }
    return found?.id ?? null;
  }
  return null;
}

function setActor(state: SessionState, actor: Actor): SessionState {
  return { ...state, actors: new Map(state.actors).set(actor.id, actor) };
}

function color(v: unknown): number | null {
  return typeof v === "number" && v >= 0 ? v : null;
}

/**
 * `GFX_ADD_SPRITE [id, gfx, celda, dir, nombre, c1, c2, c3]` (`TutorialManager.as:231-238`): un
 * `PlayableCharacter` con ese aspecto. Aquí es un actor jugador sin clase, alineamiento ni gremio.
 */
function tutorialSprite(state: SessionState, p: readonly unknown[]): Actor {
  const id = Number(p[0]);
  const cell = Number(p[2]);
  const dir = Number(p[3]) || 0;
  const wire: PlayerActorWire = {
    type: "player",
    cell,
    dir,
    id,
    raw: "",
    name: typeof p[4] === "string" ? p[4] : "",
    classId: 0,
    titleId: null,
    titleParam: null,
    gfx: {
      main: { gfxId: Number(p[1]), scaleX: 100, scaleY: 100 },
      followers: [],
      shape: "none",
      noFlip: false,
      allowGhost: true,
    },
    sex: 0,
    alignment: {
      index: 0,
      value: 0,
      grade: 0,
      levelPlusId: null,
      fallen: false,
    },
    colors: [color(p[5]), color(p[6]), color(p[7])],
    accessories: [null, null, null, null, null],
    aura: 0,
    emote: "",
    emoteTimer: "",
    guild: null,
    speed: 0,
    mount: null,
    dead: false,
  };
  let seq = 0;
  for (const a of state.actors.values()) seq = Math.max(seq, a.addedSeq);
  return {
    id,
    cell,
    dir,
    kind: "player",
    wire,
    addedSeq: seq + 1,
    movement: null,
    anim: null,
  };
}

interface Applied {
  state: SessionState;
  tutorial: TutorialState;
  /** ms que la secuencia queda ocupada. */
  waitMs: number;
}

/** Una acción (`TutorialManager.as:184-399`); las que los minijuegos no usan se saltan. */
function applyAction(
  state: SessionState,
  tutorial: TutorialState,
  code: string,
  p: readonly unknown[],
  now: number,
): Applied {
  const keep = (s: SessionState, waitMs = 0): Applied => ({
    state: s,
    tutorial,
    waitMs,
  });
  switch (code) {
    case "VAR_SET": {
      const name = varName(tutorial.vars, String(p[0]));
      return {
        state,
        tutorial: {
          ...tutorial,
          vars: { ...tutorial.vars, [name]: Number(p[1]) },
        },
        waitMs: 0,
      };
    }
    case "VAR_ADD": {
      const name = varName(tutorial.vars, String(p[0]));
      const prev = tutorial.vars[name];
      return {
        state,
        tutorial: {
          ...tutorial,
          vars: {
            ...tutorial.vars,
            [name]: prev === undefined ? Number(p[1]) : prev + Number(p[1]),
          },
        },
        waitMs: 0,
      };
    }
    case "GFX_ADD_SPRITE":
      return keep(setActor(state, tutorialSprite(state, p)));
    case "GFX_REMOVE_SPRITE": {
      // `removeSprite(params[0])`: el id tal cual, sin `getSpriteIDFromData`.
      const id = Number(p[0]);
      if (!state.actors.has(id)) return keep(state);
      const actors = new Map(state.actors);
      actors.delete(id);
      return keep({ ...state, actors });
    }
    case "GFX_SPRITE_ANIM": {
      const id = spriteId(state, p[0]);
      const actor = id === null ? undefined : state.actors.get(id);
      if (actor === undefined) return keep(state);
      return keep(
        setActor(state, {
          ...actor,
          anim: { name: String(p[1]).toLowerCase(), loop: false, until: null },
        }),
      );
    }
    case "GFX_SPRITE_DIR": {
      const id = spriteId(state, p[0]);
      const actor = id === null ? undefined : state.actors.get(id);
      if (actor === undefined) return keep(state);
      return keep(setActor(state, { ...actor, dir: Number(p[1]) || 0 }));
    }
    case "GFX_SPRITE_POS": {
      const id = spriteId(state, p[0]);
      const actor = id === null ? undefined : state.actors.get(id);
      if (actor === undefined) return keep(state);
      return keep(
        setActor(state, { ...actor, cell: Number(p[1]), movement: null }),
      );
    }
    case "GFX_MOVE_SPRITE": {
      // `Pathfinding.pathFind(..., {bAllDirections: false, bIgnoreSprites: true})`.
      const id = spriteId(state, p[0]);
      const actor = id === null ? undefined : state.actors.get(id);
      const grid = selectMapGrid(state);
      if (actor === undefined || grid === null || id === null) {
        return keep(state);
      }
      const path = findPath(grid, actor.cell, Number(p[1]), {
        fight: false,
        diagonals: false,
      });
      if (path === null || path.length === 0) return keep(state);
      const moved = moveActorAlong(state, id, null, [actor.cell, ...path], now);
      return keep(moved.state, Math.ceil(moved.totalMs));
    }
    case "GFX_ADD_SPRITE_BUBBLE": {
      const id = spriteId(state, p[0]);
      if (id === null || !state.actors.has(id)) return keep(state);
      return keep(
        {
          ...state,
          chat: pushOverhead(state.chat, {
            actorId: id,
            kind: "say",
            text: String(p[1] ?? ""),
            itemsData: "",
          }),
        },
        BUBBLE_WAIT_MS,
      );
    }
    case "GFX_CLEAR_SPRITE_BUBBLES":
      return keep({ ...state, chat: { ...state.chat, overheads: [] } });
    case "INTERAC_SET":
      return {
        state,
        tutorial: {
          ...tutorial,
          interaction: INTERACTIONS[String(p[0])] ?? tutorial.interaction,
        },
        waitMs: 0,
      };
    case "UI_OPEN": {
      if (p[0] !== "CenterText") return keep(state);
      const o = (p[1] ?? {}) as Record<string, unknown>;
      const timer = typeof o.timer === "number" ? o.timer : 0;
      return {
        state,
        tutorial: {
          ...tutorial,
          centerText: {
            text: typeof o.text === "string" ? o.text : "",
            background: o.background === true,
            until: timer > 0 ? now + timer : null,
          },
        },
        waitMs: 0,
      };
    }
    case "UI_CLOSE":
      return p[0] === "CenterText"
        ? { state, tutorial: { ...tutorial, centerText: null }, waitMs: 0 }
        : keep(state);
    case "UI_EXEC_FUNCTION": {
      if (p[0] !== "Banner") return keep(state);
      const args = Array.isArray(p[2]) ? p[2] : [];
      if (p[1] === "startTimer") {
        return {
          state,
          tutorial: {
            ...tutorial,
            chrono: { startedAt: now, durationMs: Number(args[0]) * 1000 },
          },
          waitMs: 0,
        };
      }
      if (p[1] === "stopTimer") {
        return { state, tutorial: { ...tutorial, chrono: null }, waitMs: 0 };
      }
      return keep(state);
    }
    default:
      return keep(state);
  }
}

/** `terminate(lista)`: limpia y manda `TV<lista>|<celda>|<dir>` (`TutorialManager.as:73-80`). */
export function endTutorial(
  state: SessionState,
  actionList: number,
): TutorialOutcome {
  const me =
    state.character === null ? undefined : state.actors.get(state.character.id);
  const line =
    me === undefined
      ? out.basic.tutorialEnd(actionList)
      : out.basic.tutorialEnd(actionList, me.cell, me.dir);
  return {
    state: withTutorial(state, null),
    effects: [{ type: "send", line }],
  };
}

function endListOf(p: readonly unknown[]): number {
  const n = Number(p[0]);
  return Number.isSafeInteger(n) && n >= 0 && n <= 9 ? n : 0;
}

/**
 * Ejecuta bloques desde `pc` hasta una espera, una acción que ocupa la secuencia o `END`. Llamarla
 * con la secuencia ocupada no hace nada.
 */
export function runTutorial(state: SessionState, now: number): TutorialOutcome {
  let s = state;
  let t = state.world.tutorial;
  if (t === null || t.phase !== "running" || t.script === null) {
    return { state, effects: [] };
  }
  const script = t.script;
  for (let i = 0; i < MAX_BLOCS_PER_STEP; i++) {
    if (t.pc === null || now < t.busyUntil) break;
    const bloc = blocById(script, t.pc);
    if (bloc === null) return endTutorial(withTutorial(s, t), 0);
    if (bloc.kind === "waiting") {
      t = {
        ...t,
        pc: null,
        waiting: bloc.id,
        deadline: bloc.timeout > 0 ? now + bloc.timeout : null,
      };
      break;
    }
    if (bloc.kind === "if") {
      const l = extractValue(t.vars, bloc.left);
      const r = extractValue(t.vars, bloc.right);
      let ok = false;
      if (l !== undefined && r !== undefined) {
        ok =
          bloc.operator === "="
            ? l === r
            : bloc.operator === "<"
              ? l < r
              : bloc.operator === ">"
                ? l > r
                : false;
      } else if (bloc.operator === "=") {
        ok = l === r;
      }
      const chosen = pick(t, ok ? bloc.ifTrue : bloc.ifFalse);
      t = { ...chosen.tutorial, pc: chosen.id };
      if (chosen.id === null) return endTutorial(withTutorial(s, t), 0);
      continue;
    }
    // Acción: sin `keepLastWaiting` se olvida la espera anterior.
    if (!bloc.keepLastWaiting) t = { ...t, waiting: null, deadline: null };
    if (bloc.code === "END") {
      return endTutorial(withTutorial(s, t), endListOf(bloc.params));
    }
    const applied = applyAction(s, t, bloc.code, bloc.params, now);
    s = applied.state;
    const chosen = pick(applied.tutorial, bloc.next);
    t = {
      ...chosen.tutorial,
      pc: chosen.id,
      busyUntil: now + applied.waitMs,
    };
    if (chosen.id === null) return endTutorial(withTutorial(s, t), 0);
  }
  return { state: withTutorial(s, t), effects: [] };
}

/** El cliente ya tiene el guion (`TutorialManager.start`): ejecuta el bloque raíz. */
export function startTutorial(
  state: SessionState,
  script: TutorialScript,
  now: number,
): TutorialOutcome {
  const t = state.world.tutorial;
  if (t === null || t.phase !== "loading") return { state, effects: [] };
  return runTutorial(
    withTutorial(state, {
      ...t,
      phase: "running",
      script,
      pc: script.rootBlocId,
      busyUntil: now,
    }),
    now,
  );
}

function goTo(
  state: SessionState,
  t: TutorialState,
  next: TutorialNext,
  now: number,
): TutorialOutcome {
  const chosen = pick(t, next);
  if (chosen.id === null) return endTutorial(withTutorial(state, t), 0);
  return runTutorial(
    withTutorial(state, {
      ...chosen.tutorial,
      pc: chosen.id,
      deadline: null,
    }),
    now,
  );
}

/** Instante del siguiente paso pendiente (espera que vence o secuencia ocupada); `null` si no hay. */
export function tutorialWakeAt(t: TutorialState | null): number | null {
  if (t === null || t.phase !== "running") return null;
  if (t.pc !== null) return t.busyUntil;
  return t.deadline;
}

/** Paso del reloj: vence una espera (`onWaitingTimeout`) o sigue una secuencia ocupada. */
export function tickTutorial(
  state: SessionState,
  now: number,
): TutorialOutcome {
  const t = state.world.tutorial;
  if (t === null || t.phase !== "running" || t.script === null) {
    return { state, effects: [] };
  }
  if (t.pc === null && t.deadline !== null && now >= t.deadline) {
    const bloc = t.waiting === null ? null : blocById(t.script, t.waiting);
    const c =
      bloc?.kind === "waiting"
        ? bloc.cases.find((x) => x.code === "TIMEOUT")
        : undefined;
    // `onWaitingTimeout` sin caso `TIMEOUT`: el Flash llama a `callNextBloc(undefined)` y se para.
    if (c === undefined) return endTutorial(state, 0);
    return goTo(state, t, c.next, now);
  }
  return runTutorial(state, now);
}

function caseParam(params: readonly unknown[] | null, i: number): unknown {
  const row = params?.[i];
  return Array.isArray(row) ? row[0] : row;
}

/**
 * Clic durante el minijuego (`onWaitingCase`, `TutorialManager.as:540-588`): busca el caso del
 * código en la espera actual; con parámetros, el que coincide (y su siguiente de la lista, si la
 * hay); si no hay caso o no coincide, el caso `DEFAULT`. Un clic en una celda solo cuenta si la
 * interacción lo admite (`INTERAC_SET`).
 */
export function tutorialEvent(
  state: SessionState,
  event: TutorialEvent,
  now: number,
): TutorialOutcome {
  const t = state.world.tutorial;
  if (t === null || t.phase !== "running" || t.script === null) {
    return { state, effects: [] };
  }
  if (
    event.code === "CELL_RELEASE" &&
    (t.interaction === INTERACTIONS.INTERACTION_NONE ||
      t.interaction === INTERACTIONS.INTERACTION_CELL_NONE ||
      t.interaction === INTERACTIONS.INTERACTION_CELL_OVER_OUT)
  ) {
    return { state, effects: [] };
  }
  const bloc = t.waiting === null ? null : blocById(t.script, t.waiting);
  if (bloc?.kind !== "waiting") return { state, effects: [] };
  const matches = (i: number): boolean => {
    switch (event.code) {
      case "CELL_RELEASE":
        return caseParam(c?.params ?? null, i) === event.cell;
      case "SPRITE_RELEASE":
        return caseParam(c?.params ?? null, i) === event.spriteId;
      case "OBJECT_RELEASE": {
        const row = c?.params?.[i];
        return (
          Array.isArray(row) &&
          row[0] === event.cell &&
          row[1] === event.objectId
        );
      }
    }
  };
  const c = bloc.cases.find((x) => x.code === event.code);
  if (c !== undefined) {
    const n = c.params?.length ?? 0;
    for (let i = 0; i < n; i++) {
      if (matches(i)) {
        const next =
          Array.isArray(c.next) && c.next[i] !== undefined ? c.next[i] : c.next;
        return goTo(state, t, next as TutorialNext, now);
      }
    }
  }
  const def = bloc.cases.find((x) => x.code === "DEFAULT");
  if (def === undefined) return { state, effects: [] };
  return goTo(state, t, def.next, now);
}

/** Abandono (`cancel`): el bloque de salida si lo hay; si no, `TV0`. */
export function cancelTutorial(
  state: SessionState,
  now: number,
): TutorialOutcome {
  const t = state.world.tutorial;
  if (t === null) return { state, effects: [] };
  const exit = t.script?.rootExitBlocId ?? null;
  if (t.phase !== "running" || exit === null || t.script === null) {
    return endTutorial(state, 0);
  }
  if (blocById(t.script, exit) === null) return endTutorial(state, 0);
  return runTutorial(
    withTutorial(state, {
      ...t,
      pc: exit,
      busyUntil: now,
      waiting: null,
      deadline: null,
    }),
    now,
  );
}
