/**
 * `window.__dcHeroes` (sprint 19, T7): lo mínimo para que `e2e/sprint19.spec.ts` active el modo
 * Héroes y añada y conecte una cuenta sin el panel (T8). Solo existe en modo de pruebas
 * (`NODE_ENV=test`, `test=1` en la query), como `window.__dcTest`. Va aparte de `__dcTest` porque
 * aquel nace y muere con la vista del mundo y este hace falta ya en la pantalla de login.
 *
 * Las contraseñas que recibe `addAccount` van a la memoria de `heroSecrets.ts` (`setFixed`), que el
 * lanzador consulta antes que `window.dc.secrets`; nunca se escriben en disco ni en registros.
 */

import {
  DEFAULT_HEROES_PREFERENCES,
  type HeroesSnapshot,
  type HeroRef,
  type Intent,
  type SessionId,
  type SessionState,
  selectIsMyTurn,
  selectPlayedId,
} from "@dc/game-core";
import { distance } from "@dc/game-core/rules";

import { showSessionStats } from "../world/showStats";
import type { HeroesController } from "./controller";
import type { HeroSecrets } from "./heroSecrets";

/** Resumen de una sesión para `e2e/sprint20.spec.ts` (sprint 20, T13). */
export interface DcHeroesSessionInfo {
  readonly phase: SessionState["phase"];
  readonly mapId: number | null;
  readonly cell: number | null;
  readonly characterId: number | null;
  /** Ids de los grupos de monstruos del mapa. */
  readonly monsterGroups: readonly number[];
  /** Actores del mapa (sprint 33, T2: `e2e/parity/live.spec.ts` busca PNJ y monturas). */
  readonly actors: readonly {
    readonly id: number;
    readonly kind: string;
    readonly cell: number;
    /** `templateId` del PNJ (o del actor con plantilla); `null` si no tiene. */
    readonly templateId: number | null;
  }[];
  readonly fight: {
    readonly phase: "placement" | "active" | "ended";
    readonly turnSerial: number;
    /** Le toca jugar a esta sesión (`selectIsMyTurn`). */
    readonly myTurn: boolean;
    /** Celda del enemigo a distancia 1 del luchador que juega, o `null`. */
    readonly adjacentEnemy: number | null;
  } | null;
}

export interface DcHeroesTestApi {
  snapshot(): HeroesSnapshot;
  /** `manager.enable()` y `YHQE1` a las sesiones ya en el mundo. */
  enable(): void;
  /** Añade una fila con la etiqueta `account` y guarda su secreto en memoria; devuelve el id. */
  addAccount(account: string, password: string): SessionId;
  /** `manager.connect(id, { background })`; `"ok"` o el mensaje del error síncrono. */
  connect(id: SessionId, background?: boolean): Promise<string>;
  /** Resumen del estado de la sesión `id` (`null` si no existe). */
  sessionInfo(id: SessionId): DcHeroesSessionInfo | null;
  /** Intención sobre la sesión `id` (por ejemplo `adminCommand` en `h1`); `"ok"` o el motivo. */
  act(id: SessionId, intent: Intent): string;
  /**
   * «Preparar la selección» con los orquestadores del equipo (solo modo de pruebas): selecciona
   * a todos los héroes conectados con `h1` de maestro, prepara el plan `prepare` y lo ejecuta.
   * Devuelve una línea por resultado (`id/acción=estado`) o lanza si el plan no se puede preparar.
   */
  prepare(loot?: boolean): Promise<string[]>;
  /** Como `prepare`, con el mensaje de cada resultado (sprint 32, T6: diagnóstico de la resistencia). */
  prepareDetailed(
    loot?: boolean,
  ): Promise<
    Array<{ id: string; action: string; status: string; message: string }>
  >;
  /** Líneas mandadas por sesión desde que arrancó la app (`Transport.send`). */
  sendCounts(): Record<SessionId, number>;
  /** Llamadas a `WorldView.showSession` y tiempos de la última. */
  showSession(): ReturnType<typeof showSessionStats>;
}

declare global {
  interface Window {
    __dcHeroes?: DcHeroesTestApi;
  }
}

function infoOf(state: SessionState): DcHeroesSessionInfo {
  const own = state.character?.id ?? null;
  const fight = state.fight;
  let fightInfo: DcHeroesSessionInfo["fight"] = null;
  if (fight !== null) {
    const me = fight.fighters.get(selectPlayedId(state) ?? -1);
    let adjacent: number | null = null;
    if (me !== undefined && state.map !== null) {
      for (const f of fight.fighters.values()) {
        if (
          f.team !== me.team &&
          !f.dead &&
          distance(me.cell, f.cell, 15) === 1
        ) {
          adjacent = f.cell;
          break;
        }
      }
    }
    fightInfo = {
      phase: fight.phase,
      turnSerial: fight.turnSerial ?? 0,
      myTurn: selectIsMyTurn(state),
      adjacentEnemy: adjacent,
    };
  }
  return {
    phase: state.phase,
    mapId: state.map?.loaded === true ? state.map.id : null,
    cell: own === null ? null : (state.actors.get(own)?.cell ?? null),
    characterId: own,
    monsterGroups: [...state.actors.values()]
      .filter((a) => a.kind === "monsterGroup")
      .map((a) => a.id),
    actors: [...state.actors.values()].map((a) => ({
      id: a.id,
      kind: a.kind,
      cell: a.cell,
      templateId:
        "templateId" in a.wire && typeof a.wire.templateId === "number"
          ? a.wire.templateId
          : null,
    })),
    fight: fightInfo,
  };
}

export function installHeroesTestHooks(input: {
  controller: HeroesController;
  /** Secretos en memoria por `profileKey` (los lee el lanzador antes que `window.dc.secrets`). */
  secrets: Pick<HeroSecrets, "setFixed">;
  sendCounts: () => Record<SessionId, number>;
}): () => void {
  const { controller, secrets } = input;
  const { manager } = controller;
  const api: DcHeroesTestApi = {
    snapshot: () => manager.snapshot(),
    enable: () => controller.enable(),
    addAccount(account, password) {
      const id = manager.add(account);
      const row = manager.snapshot().sessions.find((r) => r.id === id);
      if (row !== undefined) {
        secrets.setFixed(
          row.profileKey,
          JSON.stringify({ v: 1, account, password }),
        );
      }
      return id;
    },
    async connect(id, background = true) {
      try {
        await manager.connect(id, { background });
        return "ok";
      } catch (err) {
        return err instanceof Error ? err.message : "error";
      }
    },
    sessionInfo(id) {
      const state = controller.sessionState(id);
      return state === null ? null : infoOf(state);
    },
    act(id, intent) {
      const session = controller.session(id);
      if (session === null) return "sin sesión";
      const result = session.do(intent);
      return result.ok ? "ok" : String(result.reason);
    },
    async prepare(loot = false) {
      const detailed = await api.prepareDetailed(loot);
      return detailed.map((r) => `${r.id}/${r.action}=${r.status}`);
    },
    async prepareDetailed(loot = false) {
      const team = controller.team();
      if (team === null) throw new Error("modo Héroes apagado");
      const refs: HeroRef[] = manager
        .snapshot()
        .sessions.flatMap((row) =>
          row.status === "connected" && row.character !== null
            ? [{ profile: row.profileKey, character: row.character.id }]
            : [],
        );
      controller.setPreferences({
        ...DEFAULT_HEROES_PREFERENCES,
        selected: refs,
        master: refs[0] ?? null,
        loot,
      });
      const plan = team.planner.plan("prepare", { loot });
      if (!plan.ok) throw new Error(plan.error);
      const run = await team.planner.run(plan.plan.token);
      if (!run.ok) throw new Error(run.error);
      return run.results.map((r) => ({
        id: r.id,
        action: r.action,
        status: r.status,
        message: r.message,
      }));
    },
    sendCounts: input.sendCounts,
    showSession: showSessionStats,
  };
  window.__dcHeroes = api;
  return () => {
    if (window.__dcHeroes === api) delete window.__dcHeroes;
  };
}
