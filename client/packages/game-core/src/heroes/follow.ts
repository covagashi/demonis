/**
 * Seguimiento a pie del maestro efectivo (sprint 20, T8; `Demonis/03-retro/heroes/world-follow.cjs`).
 * Firma congelada por T1 (`docs/heroes.md` §11). Cada seguidor manda su propio `GA001` (I8); un
 * rechazo o un resultado incierto suspende y no se repite (I9).
 *
 * Diferencias con el original: no hay adaptador AS2 (`heroesWorld`): la posición, la ocupación y
 * el resultado de cada movimiento se leen del estado de la sesión del héroe. Asentado = la sesión
 * envió el `GKK` de su propio movimiento (`pending.move` pasa de `moving` a `idle` con el mismo
 * `gaId`); rechazo = `GA;0` (o `BN` de rechazo) tras su `GA001` (`lastResult` `rejected`/`refused`).
 */

import type { TimerHandle } from "../clock";
import { selectOwnLogicalCell } from "../movement/selectors";
import { directionBetween } from "../rules/directions";
import { selectCanMoveAllDirections, selectMapGrid } from "../state/selectors";
import type { SessionState } from "../state/types";
import { formationTarget } from "./formation";
import {
  FOLLOW_STATUS_TEXTS,
  FOLLOW_SUSPEND_TEXTS,
  type FollowLeader,
  type FollowRoute,
  type FollowRowStatus,
  type FollowStatusKind,
  type FollowSuspendReason,
  type HeroSessionView,
  type SessionId,
  type WorldFollow,
  type WorldFollowOptions,
  type WorldFollowSnapshot,
} from "./types";

/** Separación entre la orden de un seguidor y la del siguiente (contexto «Seguimiento a pie»). */
export const FOLLOW_STAGGER_MS = 45;
/** Sin asentar en este plazo: «Suspendido: resultado incierto», sin reenvío. */
export const FOLLOW_SETTLE_TIMEOUT_MS = 20_000;
/** Rutas del maestro que se guardan (una por mapa, la última). */
const ROUTES_KEPT = 32;
/** Gfx del fantasma (`client/Player.java:6306, 7000`). */
const GHOST_GFX = 8004;

/** Ocupación leída del estado de la sesión (paso 2 de T8). */
type Busy = "fight" | "exchange" | "dialog" | "action" | "dead";

interface Order {
  readonly identity: string;
  readonly map: number;
  readonly target: number;
  readonly route: FollowRoute;
  /** `gaId` de la difusión de su camino; `null` mientras se transmite. */
  gaId: number | null;
  timer: TimerHandle | null;
}

interface Applied {
  readonly signature: string;
  /** `null` mientras no llega la respuesta. */
  confirmed: boolean | null;
}

interface Watch {
  readonly session: NonNullable<
    ReturnType<WorldFollowOptions["sessions"]["get"]>
  >;
  readonly unsubscribe: () => void;
  prev: SessionState;
  /** Mapa con rejilla y personaje colocado; `null` si aún no. */
  readyMap: number | null;
  busy: Busy | null;
}

interface Run {
  readonly route: FollowRoute;
  readonly leaderIdentity: string;
  readonly queue: SessionId[];
  readonly reserved: Set<number>;
  timer: TimerHandle | null;
  cancelled: boolean;
}

interface Position {
  readonly map: number;
  readonly cell: number;
}

function identityOf(row: HeroSessionView | undefined): string | null {
  if (row?.status !== "connected" || row.character === null) return null;
  return `${row.epoch}:${row.character.id}`;
}

function positionOf(state: SessionState | null): Position | null {
  if (state === null || state.character === null) return null;
  const grid = selectMapGrid(state);
  if (grid === null) return null;
  const actor = state.actors.get(state.character.id);
  if (actor === undefined || actor.cell < 0) return null;
  return { map: grid.id, cell: actor.cell };
}

const STATUS_CACHE = new Map<string, FollowRowStatus>();

function statusOf(
  kind: FollowStatusKind,
  reason: FollowSuspendReason | null = null,
): FollowRowStatus {
  const key = `${kind}|${reason ?? ""}`;
  let hit = STATUS_CACHE.get(key);
  if (hit === undefined) {
    const base = FOLLOW_STATUS_TEXTS[kind];
    hit = Object.freeze({
      kind,
      text: reason === null ? base : `${base}: ${FOLLOW_SUSPEND_TEXTS[reason]}`,
      reason,
    });
    STATUS_CACHE.set(key, hit);
  }
  return hit;
}

function sameLeader(a: FollowLeader | null, b: FollowLeader | null): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  return (
    a.id === b.id &&
    a.characterId === b.characterId &&
    a.name === b.name &&
    a.origin === b.origin
  );
}

export function createWorldFollow(options: WorldFollowOptions): WorldFollow {
  const { manager, sessions, clients, dashboard, prefs, clock } = options;
  const identities = new Map<SessionId, string>();
  const applied = new Map<SessionId, Applied>();
  const holds = new Map<SessionId, FollowSuspendReason>();
  const orders = new Map<SessionId, Order>();
  const watches = new Map<SessionId, Watch>();
  /** Última ruta del maestro vigente en cada mapa. */
  const routes = new Map<number, FollowRoute>();
  let routesOwner: string | null = null;
  let lastRoute: FollowRoute | null = null;
  let mainRun: Run | null = null;
  let closed = false;
  const listeners = new Set<(snapshot: WorldFollowSnapshot) => void>();
  let current: WorldFollowSnapshot = {
    leader: null,
    rows: new Map(),
    lastRoute: null,
  };

  const rows = (): readonly HeroSessionView[] => manager.snapshot().sessions;
  const rowOf = (id: SessionId): HeroSessionView | undefined =>
    rows().find((r) => r.id === id);
  const stateOf = (id: SessionId): SessionState | null =>
    sessions.get(id)?.getState() ?? null;
  const follow = () => prefs().follow;

  function memberEnabled(row: HeroSessionView): boolean {
    const character = row.character?.id;
    const saved = follow().members.find(
      (m) => m.profile === row.profileKey && m.character === character,
    );
    return saved === undefined || saved.enabled;
  }

  /** Valor de `world-follow` para la fila (`HeroTeamActions.java:70`). */
  function followValue(row: HeroSessionView): "0" | "1" | "legacy" {
    if (!follow().enabled || !memberEnabled(row)) return "0";
    return follow().graphics === "legacy" ? "legacy" : "1";
  }

  const signatureOf = (row: HeroSessionView): string =>
    `${identityOf(row)}|${followValue(row)}`;

  function configured(row: HeroSessionView): boolean {
    const entry = applied.get(row.id);
    return entry?.confirmed === true && entry.signature === signatureOf(row);
  }

  function busyOf(row: HeroSessionView, state: SessionState): Busy | null {
    if (row.fight || state.fight !== null) return "fight";
    const ownId = state.character?.id;
    const own = ownId === undefined ? undefined : state.actors.get(ownId);
    const ghost =
      own?.wire.type === "player" && own.wire.gfx.main.gfxId === GHOST_GFX;
    if (
      ghost ||
      (state.stats !== null &&
        state.stats.energy.max > 0 &&
        state.stats.energy.current <= 0)
    ) {
      return "dead";
    }
    if (state.exchange !== null && state.exchange.phase !== "closing") {
      return "exchange";
    }
    if (state.dialog !== null) return "dialog";
    if (
      state.pending.acks.some((a) => a.kind === "action") ||
      (state.pending.move.status !== "idle" && !orders.has(row.id))
    ) {
      return "action";
    }
    return null;
  }

  function leader(): FollowLeader | null {
    const live = rows().filter((r) => identityOf(r) !== null);
    const votes = new Map<SessionId, number>();
    for (const r of live) {
      const rel = dashboard.relation(r.id);
      if (rel === "") continue;
      const master = live.find((m) => m.character?.id === rel);
      if (master !== undefined) {
        votes.set(master.id, (votes.get(master.id) ?? 0) + 1);
      }
    }
    let best: HeroSessionView | null = null;
    let bestVotes = 0;
    for (const r of live) {
      const n = votes.get(r.id) ?? 0;
      if (n > bestVotes) {
        best = r;
        bestVotes = n;
      }
    }
    const make = (
      r: HeroSessionView,
      origin: FollowLeader["origin"],
    ): FollowLeader => ({
      id: r.id,
      characterId: r.character?.id ?? "",
      name: r.character?.name ?? "",
      origin,
    });
    if (best !== null) return make(best, "confirmed");
    const planned = prefs().master;
    if (planned !== null) {
      const r = live.find(
        (x) =>
          x.profileKey === planned.profile &&
          x.character?.id === planned.character,
      );
      if (r !== undefined) return make(r, "planned");
    }
    const primary = live.find((r) => r.primary);
    return primary === undefined ? null : make(primary, "primary");
  }

  /** Maestro confirmado de esta fila según su última foto `read`. */
  function masterOf(row: HeroSessionView): HeroSessionView | null {
    const rel = dashboard.relation(row.id);
    if (rel === "") return null;
    return (
      rows().find((m) => identityOf(m) !== null && m.character?.id === rel) ??
      null
    );
  }

  function status(sessionId: SessionId): FollowRowStatus {
    const row = rowOf(sessionId);
    if (row === undefined || identityOf(row) === null) {
      return statusOf("disconnected");
    }
    const state = stateOf(sessionId);
    if (row.fight || state?.fight != null) return statusOf("fight");
    const hold = holds.get(sessionId);
    if (hold !== undefined) return statusOf("suspended", hold);
    if (!configured(row)) return statusOf("preferencePending");
    if (!follow().enabled || !memberEnabled(row)) return statusOf("disabled");
    const pos = positionOf(state);
    if (pos === null || state === null) return statusOf("positionStale");
    const busy = busyOf(row, state);
    if (busy !== null && busy !== "fight") return statusOf("suspended", busy);
    const master = masterOf(row);
    if (master === null) return statusOf("noLeader");
    const masterPos = positionOf(stateOf(master.id));
    if (masterPos === null || masterPos.map !== pos.map) {
      return statusOf("otherMap");
    }
    return statusOf(orders.has(sessionId) ? "following" : "sameMap");
  }

  function publish(): void {
    if (closed) return;
    const next = new Map<SessionId, FollowRowStatus>();
    for (const r of rows()) next.set(r.id, status(r.id));
    const lead = leader();
    let same =
      sameLeader(lead, current.leader) &&
      lastRoute === current.lastRoute &&
      next.size === current.rows.size;
    if (same) {
      for (const [id, s] of next) {
        if (current.rows.get(id) !== s) {
          same = false;
          break;
        }
      }
    }
    if (same) return;
    current = Object.freeze({
      leader:
        lead !== null && sameLeader(lead, current.leader)
          ? current.leader
          : lead,
      rows: next,
      lastRoute,
    });
    for (const cb of [...listeners]) cb(current);
  }

  // -------------------------------------------------------------------------------------------
  // Preferencia `world-follow` por conexión
  // -------------------------------------------------------------------------------------------

  function trySync(row: HeroSessionView): void {
    if (closed || identityOf(row) === null) return;
    const client = clients.get(row.id);
    const state = stateOf(row.id);
    if (
      client === undefined ||
      state === null ||
      state.phase !== "world" ||
      state.character === null
    ) {
      return;
    }
    const signature = signatureOf(row);
    if (applied.get(row.id)?.signature === signature) return;
    const entry: Applied = { signature, confirmed: null };
    applied.set(row.id, entry);
    const id = row.id;
    void client
      .request("action", "world-follow", [followValue(row)])
      .then((reply) => {
        if (closed || applied.get(id) !== entry) return;
        entry.confirmed = reply.status === "confirmed";
        if (!entry.confirmed) holds.set(id, "preference");
        else if (holds.get(id) === "preference") holds.delete(id);
        publish();
      });
  }

  // -------------------------------------------------------------------------------------------
  // Órdenes
  // -------------------------------------------------------------------------------------------

  function clearOrder(id: SessionId): void {
    const order = orders.get(id);
    if (order === undefined) return;
    if (order.timer !== null) clock.clearTimeout(order.timer);
    orders.delete(id);
  }

  function reset(id: SessionId): void {
    clearOrder(id);
    holds.delete(id);
    applied.delete(id);
    const watch = watches.get(id);
    if (watch !== undefined) watch.busy = null;
  }

  function cancelMain(): void {
    if (mainRun === null) return;
    mainRun.cancelled = true;
    if (mainRun.timer !== null) clock.clearTimeout(mainRun.timer);
    mainRun = null;
  }

  function recordRoute(route: FollowRoute): void {
    routes.delete(route.map);
    routes.set(route.map, route);
    while (routes.size > ROUTES_KEPT) {
      const oldest = routes.keys().next();
      if (oldest.done) break;
      routes.delete(oldest.value);
    }
    lastRoute = route;
  }

  /** Puertas comunes a toda ruta: modo Héroes, `legacy`, seguimiento apagado (salvo `gather`). */
  function routeAllowed(route: FollowRoute): FollowLeader | null {
    if (closed || !manager.enabled) return null;
    if (follow().graphics === "legacy") return null;
    if (!follow().enabled && route.only === null) return null;
    const lead = leader();
    if (lead === null) return null;
    const leadRow = rowOf(lead.id);
    if (leadRow === undefined || leadRow.fight) return null;
    if (stateOf(lead.id)?.fight != null) return null;
    return lead;
  }

  /** Destinos de órdenes en curso en `map` (seguidores que aún andan). */
  function reservedOn(route: FollowRoute): Set<number> {
    const out = new Set<number>();
    if (route.exit) return out;
    for (const order of orders.values()) {
      if (order.map === route.map && !order.route.exit) out.add(order.target);
    }
    return out;
  }

  /** Intenta ordenar al seguidor `id`; `true` si salió un `GA001`. */
  function tryOrder(id: SessionId, run: Run, lead: FollowLeader): boolean {
    const { route } = run;
    const row = rowOf(id);
    const identity = identityOf(row);
    if (row === undefined || identity === null || row.fight) return false;
    if (!configured(row) || !memberEnabled(row)) return false;
    if (orders.has(id) || holds.has(id)) return false;
    if (route.only !== null) {
      if (!route.only.includes(id)) return false;
    } else if (dashboard.relation(id) !== lead.characterId) {
      return false;
    }
    const session = sessions.get(id);
    const state = session?.getState() ?? null;
    const pos = positionOf(state);
    if (session === undefined || state === null || pos === null) return false;
    if (pos.map !== route.map || busyOf(row, state) !== null) return false;
    const grid = selectMapGrid(state);
    if (grid === null) return false;
    const ownId = state.character?.id;
    const occupied = new Set<number>();
    for (const a of state.actors.values()) {
      if (a.kind === "player" && a.id !== ownId && a.cell >= 0) {
        occupied.add(a.cell);
      }
    }
    const start = selectOwnLogicalCell(state, clock.now()) ?? pos.cell;
    const target = formationTarget({
      map: grid,
      anchor: route.cell,
      formation: follow().formation,
      lastStepDir: route.lastStepDir,
      start,
      reserved: run.reserved,
      occupied,
      exit: route.exit,
      canMoveAllDirections: selectCanMoveAllDirections(state),
    });
    if (target === null) return false;
    if (target === start) {
      // Ya está en su hueco: asentado sin `GA001` (`docs/heroes-formations.md` §4.8).
      if (!route.exit) run.reserved.add(target);
      return false;
    }
    // La orden existe antes del envío: el cambio de estado que provoca `moveTo` ya la ve.
    const order: Order = {
      identity,
      map: route.map,
      target,
      route,
      gaId: null,
      timer: null,
    };
    orders.set(id, order);
    const result = session.do({ type: "moveTo", cell: target });
    if (!result.ok || result.moved === false) {
      if (orders.get(id) === order) clearOrder(id);
      return false;
    }
    if (!route.exit) run.reserved.add(target);
    if (orders.get(id) !== order) return true;
    order.timer = clock.setTimeout(() => {
      if (orders.get(id) !== order) return;
      orders.delete(id);
      holds.set(id, "uncertain");
      publish();
    }, FOLLOW_SETTLE_TIMEOUT_MS);
    return true;
  }

  function step(run: Run): void {
    while (!run.cancelled && run.queue.length > 0) {
      const lead = routeAllowed(run.route);
      if (
        lead === null ||
        `${rowOf(lead.id)?.epoch}:${lead.characterId}` !== run.leaderIdentity
      ) {
        run.cancelled = true;
        break;
      }
      const id = run.queue.shift() as SessionId;
      const sent = tryOrder(id, run, lead);
      if (sent && run.queue.length > 0) {
        run.timer = clock.setTimeout(() => {
          run.timer = null;
          step(run);
          publish();
        }, FOLLOW_STAGGER_MS);
        return;
      }
    }
    if (mainRun === run) mainRun = null;
  }

  function startRun(route: FollowRoute, queue: SessionId[]): Run | null {
    const lead = routeAllowed(route);
    if (lead === null) return null;
    const leadRow = rowOf(lead.id);
    return {
      route,
      leaderIdentity: `${leadRow?.epoch}:${lead.characterId}`,
      queue: queue.filter((id) => id !== lead.id),
      reserved: reservedOn(route),
      timer: null,
      cancelled: false,
    };
  }

  /** Ruta del maestro para todos sus seguidores, en orden de hueco y con 45 ms entre órdenes. */
  function dispatchMain(route: FollowRoute): void {
    cancelMain();
    const run = startRun(
      route,
      rows().map((r) => r.id),
    );
    if (run === null) return;
    mainRun = run;
    step(run);
  }

  /** Una ruta para un solo seguidor (llegada a un mapa, fin de ocupación, ruta más nueva). */
  function dispatchFor(id: SessionId, route: FollowRoute): void {
    const run = startRun(route, [id]);
    if (run !== null) step(run);
  }

  function catchUp(id: SessionId, map: number, done: FollowRoute | null): void {
    const latest = routes.get(map);
    if (latest !== undefined && latest !== done) dispatchFor(id, latest);
  }

  function watchOrder(
    id: SessionId,
    order: Order,
    prev: SessionState,
    next: SessionState,
  ): void {
    if (next.fight !== null) {
      clearOrder(id);
      return;
    }
    // Cambio de mapa (salida cruzada o teletransporte): la orden acaba sin suspensión.
    if (next.map === null || next.map.id !== order.map) {
      clearOrder(id);
      return;
    }
    const m = next.pending.move;
    const pm = prev.pending.move;
    if (order.gaId === null) {
      if (m.status === "moving" && m.gaId !== null) {
        order.gaId = m.gaId;
        return;
      }
      if (
        m.status === "idle" &&
        pm.status === "transmitting" &&
        (m.lastResult === "rejected" || m.lastResult === "refused")
      ) {
        clearOrder(id);
        holds.set(id, "rejected");
      }
      return;
    }
    if (m.status === "moving" && m.gaId !== order.gaId) {
      clearOrder(id);
      holds.set(id, "interrupted");
      return;
    }
    if (
      m.status === "idle" &&
      pm.status === "moving" &&
      pm.gaId === order.gaId
    ) {
      clearOrder(id);
      const ownId = next.character?.id;
      const cell =
        ownId === undefined ? undefined : next.actors.get(ownId)?.cell;
      if (cell !== order.target && !order.route.exit) {
        holds.set(id, "interrupted");
        return;
      }
      catchUp(id, order.map, order.route);
    }
  }

  function occupationEnded(id: SessionId, was: Busy): void {
    const row = rowOf(id);
    if (row === undefined || leader()?.id === id) return;
    const master = masterOf(row);
    if (master === null || master.id === id) return;
    if (follow().resume) {
      const pos = positionOf(stateOf(id));
      if (pos !== null) catchUp(id, pos.map, null);
    } else if (was !== "action") {
      holds.set(id, "manual");
    }
  }

  function updateBusy(id: SessionId): void {
    const watch = watches.get(id);
    const row = rowOf(id);
    if (watch === undefined) return;
    const state = watch.session.getState();
    const busy =
      row === undefined || identityOf(row) === null ? null : busyOf(row, state);
    const was = watch.busy;
    watch.busy = busy;
    if (was !== null && busy === null) occupationEnded(id, was);
  }

  function leaderMoves(prev: SessionState, next: SessionState): void {
    if (next.fight !== null) {
      if (prev.fight === null) routes.clear();
      return;
    }
    const m = next.pending.move;
    const pm = prev.pending.move;
    if (
      m.status !== "moving" ||
      m.gaId === null ||
      (pm.status === "moving" && pm.gaId === m.gaId)
    ) {
      return;
    }
    const grid = selectMapGrid(next);
    const ownId = next.character?.id;
    const movement =
      ownId === undefined ? null : (next.actors.get(ownId)?.movement ?? null);
    if (grid === null || movement === null || movement.gaId !== m.gaId) return;
    const cells = movement.cells;
    const cell = cells[cells.length - 1];
    if (cell === undefined) return;
    const before = cells[cells.length - 2];
    const route: FollowRoute = {
      map: grid.id,
      cell,
      exit: grid.cells[cell]?.isTrigger === true,
      lastStepDir:
        before === undefined
          ? null
          : directionBetween(before, cell, grid.width),
      at: clock.now(),
      only: null,
    };
    recordRoute(route);
    dispatchMain(route);
  }

  function onState(id: SessionId, next: SessionState): void {
    if (closed) return;
    const watch = watches.get(id);
    if (watch === undefined) return;
    const prev = watch.prev;
    watch.prev = next;
    const row = rowOf(id);
    if (row === undefined || identityOf(row) === null) {
      publish();
      return;
    }
    trySync(row);
    const order = orders.get(id);
    if (order !== undefined) watchOrder(id, order, prev, next);
    const pos = positionOf(next);
    const readyMap = pos?.map ?? null;
    const arrived = readyMap !== null && readyMap !== watch.readyMap;
    watch.readyMap = readyMap;
    if (leader()?.id === id) {
      if (arrived && pos !== null && next.fight === null) {
        const route: FollowRoute = {
          map: pos.map,
          cell: pos.cell,
          exit: false,
          lastStepDir: null,
          at: clock.now(),
          only: null,
        };
        recordRoute(route);
        dispatchMain(route);
      } else {
        leaderMoves(prev, next);
      }
    } else if (arrived && readyMap !== null) {
      catchUp(id, readyMap, null);
    }
    updateBusy(id);
    publish();
  }

  function ensureWatches(): void {
    const present = new Set<SessionId>();
    for (const r of rows()) {
      present.add(r.id);
      const session = sessions.get(r.id);
      const watch = watches.get(r.id);
      if (watch !== undefined && watch.session === session) continue;
      watch?.unsubscribe();
      watches.delete(r.id);
      if (session === undefined) continue;
      const state = session.getState();
      const id = r.id;
      watches.set(id, {
        session,
        unsubscribe: session.subscribe((s) => onState(id, s)),
        prev: state,
        readyMap: positionOf(state)?.map ?? null,
        busy: null,
      });
    }
    for (const [id, watch] of watches) {
      if (!present.has(id)) {
        watch.unsubscribe();
        watches.delete(id);
      }
    }
  }

  function leaderIdentity(): string | null {
    const lead = leader();
    if (lead === null) return null;
    return `${rowOf(lead.id)?.epoch}:${lead.characterId}`;
  }

  function checkLeader(): void {
    const owner = leaderIdentity();
    if (owner !== routesOwner) {
      routes.clear();
      routesOwner = owner;
      cancelMain();
    }
  }

  function onManagerChange(): void {
    if (closed) return;
    ensureWatches();
    const present = new Set<SessionId>();
    for (const r of rows()) {
      present.add(r.id);
      const identity = identityOf(r);
      if (identity !== (identities.get(r.id) ?? null)) {
        reset(r.id);
        if (identity === null) identities.delete(r.id);
        else identities.set(r.id, identity);
      }
      if (r.fight) clearOrder(r.id);
    }
    for (const id of [...identities.keys()]) {
      if (!present.has(id)) {
        reset(id);
        identities.delete(id);
      }
    }
    checkLeader();
    for (const r of rows()) trySync(r);
    for (const r of rows()) updateBusy(r.id);
    publish();
  }

  const offManager = manager.on("change", onManagerChange);
  const offDashboard = dashboard.on("change", () => {
    if (closed) return;
    checkLeader();
    publish();
  });
  onManagerChange();

  return {
    leader,
    status,
    gather(ids: readonly SessionId[]): void {
      if (closed) return;
      const lead = leader();
      if (lead === null) return;
      const state = stateOf(lead.id);
      const pos = positionOf(state);
      if (pos === null || state?.fight != null) return;
      const route: FollowRoute = {
        map: pos.map,
        cell: pos.cell,
        exit: false,
        lastStepDir: null,
        at: clock.now(),
        only: [...ids],
      };
      lastRoute = route;
      dispatchMain(route);
      publish();
    },
    resume(sessionId: SessionId): void {
      if (closed) return;
      const hold = holds.get(sessionId);
      holds.delete(sessionId);
      if (hold === "preference") {
        applied.delete(sessionId);
        const row = rowOf(sessionId);
        if (row !== undefined) trySync(row);
      }
      publish();
    },
    invalidate(): void {
      if (closed) return;
      cancelMain();
      routes.clear();
      for (const r of rows()) trySync(r);
      publish();
    },
    snapshot: () => current,
    on(_event, cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    close(): void {
      if (closed) return;
      cancelMain();
      for (const id of [...orders.keys()]) clearOrder(id);
      for (const watch of watches.values()) watch.unsubscribe();
      watches.clear();
      offManager();
      offDashboard();
      closed = true;
      listeners.clear();
    },
  };
}
