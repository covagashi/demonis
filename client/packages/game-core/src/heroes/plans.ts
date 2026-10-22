/**
 * Planificador «Preparar la selección» (sprint 20, T6; `Demonis/03-retro/heroes/team-actions.cjs`,
 * clase `TeamActions`). Firma congelada por T1 (`docs/heroes.md` §11). Un plan a la vez (I11),
 * identidad capturada por héroe (I10), nunca repite nada (I9).
 *
 * Reglas (sprint 20, «Autorización grant» y «Plan "Preparar la selección"»):
 * - `plan()` exige al menos un seleccionado y que el maestro previsto esté en la selección;
 *   captura `{sessionId, epoch, characterId, name}` por héroe. Un héroe desconectado o con otro
 *   personaje entra con `problem` y no envía nada.
 * - `run()` rechaza si hay otro en marcha, si el plan pasó de 60 s, si cambió la selección, la
 *   identidad de algún héroe o el maestro previsto. Por etapa: `grant` del maestro con los
 *   `characterId` de todos los objetivos; si falla, todos los no bloqueados quedan `refused`
 *   «Plan no autorizado: …» y se para. Después cada objetivo no bloqueado, en orden de
 *   selección y desde su propio socket (I8), manda la acción con el grant. Lo que no sea
 *   `confirmed` ni `already` bloquea a ese héroe para las etapas siguientes; sin respuesta,
 *   `uncertain`, que también bloquea. Al terminar, `dashboard.invalidate()`.
 */

import type { TimerHandle } from "../clock";
import {
  HERO_TEAM_LIMITS,
  type HeroTeamAction,
  type HeroTeamReply,
} from "../state/heroTeam";
import type { SessionId } from "../transport";
import { translateServerMessage } from "./messages";
import type {
  ActionStatus,
  HeroIdentity,
  HeroRef,
  HeroSessionView,
  PlanAction,
  PlanEntry,
  PlanKind,
  PlannerSnapshot,
  PlanOptions,
  PlanPrepareResult,
  PlanResult,
  PlanRunOptions,
  PlanRunResult,
  PlanView,
  TeamPlanner,
  TeamPlannerOptions,
} from "./types";

/** Etapas de cada tipo de plan (`team-actions.cjs`): las cinco de `prepare` o una o dos. */
export function planStages(
  kind: PlanKind,
  loot: boolean,
): readonly PlanAction[] {
  switch (kind) {
    case "prepare":
      return [
        "group",
        "travel",
        "unfollow",
        "follow",
        loot ? "loot-on" : "loot-off",
      ];
    case "follow":
      return ["unfollow", "follow"];
    case "group":
      return ["group"];
    case "travel":
      return ["travel"];
  }
}

/** Textos locales del planificador (ya en español; no pasan por `translateServerMessage`). */
const PLANNER_TEXTS = Object.freeze({
  running: "Ya hay un plan en marcha",
  closed: "Planificador cerrado",
  emptySelection: "Selecciona al menos un héroe",
  masterMissing: "Selecciona también al maestro previsto",
  masterUnavailable: "El maestro previsto no está conectado con su personaje",
  unknownHero: "Un héroe de la selección ya no está en el equipo",
  expired: "Plan caducado; prepara uno nuevo",
  selectionChanged:
    "Selección o identidad modificada; no se ha enviado ninguna orden",
  masterChanged: "Maestro previsto modificado; no se ha enviado ninguna orden",
  stopped:
    "Preparación detenida; las acciones ya confirmadas se mantienen. Revisa los resultados",
  identityChanged: "Identidad modificada; no se ha enviado la orden",
  lateReply: "Conexión o personaje modificados; resultado incierto",
  noReply: "Sin confirmación del servidor; no se repite",
  noClient: "Sin canal de equipo (YHT) en esta conexión",
  disconnected: "Desconectado",
  connecting: "Conectando",
  otherCharacter: "Hay otro personaje conectado en esta cuenta",
  unauthorized: "Plan no autorizado: ",
  grantRefused: "Autorización rechazada",
});

const T = PLANNER_TEXTS;

/** Héroe del plan: su referencia en la selección y la identidad capturada (I10). */
interface Target {
  readonly ref: HeroRef;
  readonly id: SessionId;
  readonly name: string;
  readonly label: string;
  /** `null` si ya tenía problema al preparar. */
  readonly identity: HeroIdentity | null;
  readonly problem: string | null;
}

interface StoredPlan {
  readonly view: PlanView;
  readonly targets: readonly Target[];
  readonly masterRef: HeroRef;
  readonly selectionKey: string;
}

const refKey = (ref: HeroRef): string => `${ref.profile}\u0000${ref.character}`;

const selectionKeyOf = (selected: readonly HeroRef[]): string =>
  selected.map(refKey).join("\u0001");

function identityOf(row: HeroSessionView): HeroIdentity | null {
  if (row.status !== "connected" || row.character === null) return null;
  return {
    sessionId: row.id,
    epoch: row.epoch,
    characterId: row.character.id,
    name: row.character.name,
  };
}

function sameIdentity(a: HeroIdentity, b: HeroIdentity | null): boolean {
  return (
    b !== null &&
    a.sessionId === b.sessionId &&
    a.epoch === b.epoch &&
    a.characterId === b.characterId
  );
}

/** Mensaje en español (§13.4): los del servidor se traducen; los locales ya lo están. */
function replyMessage(reply: HeroTeamReply, fallback: string): string {
  if (reply.local !== null) return reply.message ?? reply.error ?? fallback;
  const fr = reply.message ?? reply.error;
  return fr === null || fr === "" ? fallback : translateServerMessage(fr);
}

const SUCCESS: ReadonlySet<ActionStatus> = new Set(["confirmed", "already"]);

export function createTeamPlanner(options: TeamPlannerOptions): TeamPlanner {
  const { manager, clients, dashboard, prefs, clock, uuid } = options;
  const listeners = new Set<(snapshot: PlannerSnapshot) => void>();
  let stored: StoredPlan | null = null;
  let running = false;
  let closed = false;
  let current: PlannerSnapshot = {
    running: false,
    stage: null,
    plan: null,
    last: [],
  };

  function publish(patch: Partial<PlannerSnapshot>): void {
    current = { ...current, ...patch };
    for (const listener of [...listeners]) listener(current);
  }

  const rows = (): readonly HeroSessionView[] => manager.snapshot().sessions;

  /** Fila de una referencia: por perfil y personaje y, si no, solo por perfil. */
  function rowOf(ref: HeroRef): HeroSessionView | undefined {
    const same = rows().filter((row) => row.profileKey === ref.profile);
    return same.find((row) => row.character?.id === ref.character) ?? same[0];
  }

  function currentIdentity(id: SessionId): HeroIdentity | null {
    const row = rows().find((r) => r.id === id);
    return row === undefined ? null : identityOf(row);
  }

  function capture(ref: HeroRef): Target | null {
    const row = rowOf(ref);
    if (row === undefined) return null;
    const identity = identityOf(row);
    let problem: string | null = null;
    if (row.status === "connecting") problem = T.connecting;
    else if (identity === null) problem = T.disconnected;
    else if (identity.characterId !== ref.character) problem = T.otherCharacter;
    else if (clients.get(row.id) === undefined) problem = T.noClient;
    return {
      ref,
      id: row.id,
      name: row.character?.name ?? row.label,
      label: row.label,
      identity: problem === null ? identity : null,
      problem,
    };
  }

  function plan(
    kind: PlanKind,
    planOptions: PlanOptions = {},
  ): PlanPrepareResult {
    if (closed) return { ok: false, error: T.closed };
    if (running) return { ok: false, error: T.running };
    const p = prefs();
    const selected = p.selected;
    if (selected.length === 0) return { ok: false, error: T.emptySelection };
    const masterRef = p.master;
    if (
      masterRef === null ||
      !selected.some((ref) => refKey(ref) === refKey(masterRef))
    ) {
      return { ok: false, error: T.masterMissing };
    }
    const targets: Target[] = [];
    for (const ref of selected) {
      const target = capture(ref);
      if (target === null) return { ok: false, error: T.unknownHero };
      targets.push(target);
    }
    const master = targets.find((t) => refKey(t.ref) === refKey(masterRef));
    if (master === undefined || master.identity === null) {
      return { ok: false, error: T.masterUnavailable };
    }
    const entries: PlanEntry[] = targets.map((t) => ({
      id: t.id,
      name: t.name,
      label: t.label,
      problem: t.problem,
    }));
    const view: PlanView = {
      token: uuid(),
      kind,
      master: master.identity,
      expiresAt: clock.now() + HERO_TEAM_LIMITS.planMs,
      stages: planStages(kind, planOptions.loot ?? p.loot),
      entries,
    };
    stored = {
      view,
      targets,
      masterRef,
      selectionKey: selectionKeyOf(selected),
    };
    publish({ plan: view });
    return { ok: true, plan: view };
  }

  function cancel(token: string): void {
    if (stored === null || stored.view.token !== token) return;
    stored = null;
    publish({ plan: null });
  }

  /**
   * Una petición por el `TeamClient` del héroe (I8), con un plazo propio igual al del cliente:
   * sin respuesta, `null` (incierto). Nunca se reenvía (I9).
   */
  function send(
    identity: HeroIdentity,
    action: HeroTeamAction,
    args: readonly string[],
  ): Promise<HeroTeamReply | null> {
    const client = clients.get(identity.sessionId);
    if (client === undefined) return Promise.resolve(null);
    return new Promise((resolve) => {
      let settled = false;
      const timer: TimerHandle = clock.setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve(null);
      }, HERO_TEAM_LIMITS.timeoutMs);
      void client.request("action", action, args).then((reply) => {
        if (settled) return;
        settled = true;
        clock.clearTimeout(timer);
        resolve(reply);
      });
    });
  }

  /** Comprobaciones previas de `run`; `null` si el plan puede correr. */
  function rejectReason(planned: StoredPlan): string | null {
    if (clock.now() > planned.view.expiresAt) return T.expired;
    const p = prefs();
    if (selectionKeyOf(p.selected) !== planned.selectionKey) {
      return T.selectionChanged;
    }
    if (p.master === null || refKey(p.master) !== refKey(planned.masterRef)) {
      return T.masterChanged;
    }
    for (const t of planned.targets) {
      if (
        t.identity !== null &&
        !sameIdentity(t.identity, currentIdentity(t.id))
      ) {
        return T.selectionChanged;
      }
    }
    return null;
  }

  /** `grant` de una etapa: el código o el motivo del rechazo (ya en español). */
  async function requestGrant(
    master: HeroIdentity,
    action: PlanAction,
    targetIds: string,
  ): Promise<{ grant: string } | { refusal: string }> {
    if (!sameIdentity(master, currentIdentity(master.sessionId))) {
      return { refusal: T.identityChanged };
    }
    const reply = await send(master, "grant", [action, targetIds]);
    if (reply === null) return { refusal: T.noReply };
    if (!sameIdentity(master, currentIdentity(master.sessionId))) {
      return { refusal: T.lateReply };
    }
    if (
      reply.status === "confirmed" &&
      reply.grant !== null &&
      reply.grant !== ""
    ) {
      return { grant: reply.grant };
    }
    return { refusal: replyMessage(reply, T.grantRefused) };
  }

  /** Acción de un objetivo con el grant: estado y mensaje en español. */
  async function targetAction(
    target: Target,
    action: PlanAction,
    grant: string,
  ): Promise<{ status: ActionStatus; message: string }> {
    if (target.problem !== null || target.identity === null) {
      return {
        status: "refused",
        message: target.problem ?? T.identityChanged,
      };
    }
    if (!sameIdentity(target.identity, currentIdentity(target.id))) {
      return { status: "refused", message: T.identityChanged };
    }
    const reply = await send(target.identity, action, [grant]);
    if (reply === null) return { status: "uncertain", message: T.noReply };
    if (!sameIdentity(target.identity, currentIdentity(target.id))) {
      return { status: "uncertain", message: T.lateReply };
    }
    if (reply.status === null) {
      return { status: "uncertain", message: replyMessage(reply, T.noReply) };
    }
    return { status: reply.status, message: replyMessage(reply, "") };
  }

  async function run(
    token: string,
    runOptions: PlanRunOptions = {},
  ): Promise<PlanRunResult> {
    if (closed) return { ok: false, error: T.closed };
    if (running) return { ok: false, error: T.running };
    const planned = stored;
    if (planned === null || planned.view.token !== token) {
      return { ok: false, error: T.expired };
    }
    // El plan se consume al intentarlo (`team-actions.cjs`): no se puede volver a ejecutar.
    stored = null;
    publish({ plan: null });
    const reason = rejectReason(planned);
    if (reason !== null) return { ok: false, error: reason };

    const shouldStop = runOptions.shouldStop ?? ((): boolean => false);
    const { stages, master } = planned.view;
    const targetIds = planned.targets.map((t) => t.ref.character).join(",");
    const results: PlanResult[] = [];
    const blocked = new Set<SessionId>();
    let stopped = false;
    running = true;
    publish({ running: true, last: [] });

    const record = (
      t: Target,
      action: PlanAction,
      status: ActionStatus,
      message: string,
    ): void => {
      results.push({ id: t.id, name: t.name, action, status, message });
      if (!SUCCESS.has(status)) blocked.add(t.id);
      publish({ last: [...results] });
    };

    try {
      stageLoop: for (const [index, action] of stages.entries()) {
        if (planned.targets.every((t) => blocked.has(t.id))) break;
        publish({ stage: { index: index + 1, total: stages.length, action } });
        if (shouldStop()) {
          stopped = true;
          break;
        }
        const granted = await requestGrant(master, action, targetIds);
        if ("refusal" in granted) {
          for (const t of planned.targets) {
            if (!blocked.has(t.id)) {
              record(t, action, "refused", T.unauthorized + granted.refusal);
            }
          }
          break;
        }
        for (const t of planned.targets) {
          if (blocked.has(t.id)) continue;
          if (shouldStop()) {
            stopped = true;
            break stageLoop;
          }
          const out = await targetAction(t, action, granted.grant);
          record(t, action, out.status, out.message);
        }
      }
    } finally {
      running = false;
      if (!closed) dashboard.invalidate();
      publish({ running: false, stage: null, last: [...results] });
    }
    if (stopped) return { ok: false, error: T.stopped };
    return { ok: true, results: [...results] };
  }

  return {
    plan,
    cancel,
    run,
    snapshot: () => current,
    on(_event, cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    close(): void {
      closed = true;
      stored = null;
      listeners.clear();
    },
  };
}
