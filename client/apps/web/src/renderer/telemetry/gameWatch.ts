/**
 * Vigilancia de la partida para la telemetría (sprint 41, ampliación): detecta en el cliente lo que
 * suele ser un bug de interfaz o un desacuerdo con el servidor y lo manda como informe
 * (`../../../../docs/telemetria.md`, tabla de eventos). Sobre todo oficios:
 *
 * - `job.craftNoAnswer`: `EK`/`EMR` sin `Ec`/`EA0` en 5 s.
 * - `job.craftRejected`: el cliente veía una receta válida (`noRecipe` falso) y el servidor contesta
 *   `EcEI`. `job.recipeUnknownToClient`: al revés, el lang no conocía la receta y el servidor la
 *   fabrica.
 * - `job.useRefused`: la UI ofreció una skill de oficio y el servidor la rechazó (`GA;0`);
 *   `job.useNoAnswer`: ni recolección (`GA501`), ni taller (`ECK`), ni rechazo en 12 s.
 * - `job.harvestStuck`: recolección sin final 5 s después de su duración.
 *
 * `ui.noAnswer`: una acción de [EXPECTED] (hablar con un PNJ, comprar, un zaap...) sin ninguno de
 * los paquetes que el servidor siempre contesta en su plazo.
 *
 * Y en general: paquetes `unknown`/`malformed`, paquetes de error del servidor, intenciones que el
 * propio cliente rechaza y cierres de sesión inesperados. Cada intención y los paquetes
 * principales dejan un rastro (`breadcrumb`) que viaja con el siguiente informe.
 *
 * No ve el contenido de las líneas salientes ni textos del chat.
 */

import type {
  Clock,
  Intent,
  IntentResult,
  Session,
  SessionState,
  TimerHandle,
} from "@dc/game-core";
import type { ServerPacket } from "@dc/protocol";

import type { TelemetryApi } from "../../contract/api";

export const CRAFT_ANSWER_MS = 5000;
export const USE_ANSWER_MS = 12000;
export const HARVEST_GRACE_MS = 5000;

/** Rechazos locales que son uso normal (clics rápidos), no un problema. */
const QUIET_REFUSALS = new Set(["tooFast"]);

/**
 * Acciones que el servidor siempre contesta con uno de estos paquetes (o con un error), con su
 * plazo. Solo las que no dependen de un camino largo: un clic que no responde es un bug.
 */
export const EXPECTED: Readonly<
  Record<string, { kinds: readonly string[]; ms: number }>
> = {
  talkTo: { kinds: ["dialog.create", "dialog.leave"], ms: 10000 },
  openNpcShop: {
    kinds: ["exchange.create", "exchange.requestError"],
    ms: 8000,
  },
  buy: { kinds: ["exchange.buyOk", "exchange.buyError"], ms: 6000 },
  sell: { kinds: ["exchange.sellOk", "exchange.sellError"], ms: 6000 },
  useZaap: { kinds: ["map.data", "zaap.error"], ms: 10000 },
  useZaapi: { kinds: ["map.data", "zaap.error"], ms: 10000 },
  upgradeSpell: { kinds: ["spell.upgradeOk", "spell.upgradeError"], ms: 6000 },
  requestTrade: {
    kinds: ["exchange.request", "exchange.requestError", "exchange.create"],
    ms: 8000,
  },
};

/** Paquetes que dejan rastro además de las intenciones. */
const CRUMB_KINDS =
  /^(job\.|exchange\.(create|leave)|dialog\.(create|leave)|fight\.(start|end|join)|map\.data$)/;

export interface GameWatch {
  /** Para `createSession({ observePacket })`; necesita que la sesión se registre con `watch`. */
  observePacket(
    sessionId: string,
  ): (packet: ServerPacket, line: string) => void;
  /** Envuelve la sesión (intenciones) y la sigue (contexto, recolección, cierres). */
  watch(session: Session): Session;
}

interface PendingCraft {
  at: number;
  skill: number;
  noRecipe: boolean;
  recipe: string;
  timer: TimerHandle;
}

interface PendingUse {
  at: number;
  skill: number;
  cell: number;
  timer: TimerHandle;
}

interface Watched {
  getState(): SessionState;
  /** Acciones de [EXPECTED] esperando respuesta, por tipo. */
  awaiting: Map<string, { kinds: readonly string[]; timer: TimerHandle }>;
  craft: PendingCraft | null;
  use: PendingUse | null;
  harvestKey: string | null;
  harvestTimer: TimerHandle | null;
}

function recipeOf(state: SessionState): string {
  const craft = state.world.craft;
  if (craft === null) return "";
  const byTemplate = new Map<number, number>();
  for (const [guid, qty] of craft.ingredients) {
    const t = craft.templates.get(guid);
    if (t !== undefined) byTemplate.set(t, (byTemplate.get(t) ?? 0) + qty);
  }
  return [...byTemplate.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([t, q]) => `${t}*${q}`)
    .join(",");
}

function isJobSkill(state: SessionState, skillId: number): boolean {
  return state.jobs.list.some((j) =>
    j.skills.some((s) => s.skillId === skillId),
  );
}

function prefixOf(line: string): string {
  return /^[A-Za-z]{1,4}/.exec(line)?.[0] ?? line.slice(0, 2);
}

export function createGameWatch(sink: TelemetryApi, clock: Clock): GameWatch {
  const sessions = new Map<string, Watched>();

  function contextOf(id: string, s: SessionState): void {
    const me = s.character === null ? undefined : s.actors.get(s.character.id);
    sink.setContext({
      account: s.account?.name ?? null,
      player: s.character?.name ?? null,
      hero: id,
      phase: s.phase,
      map: s.map?.id ?? null,
      cell: me?.cell ?? null,
      fight: s.fight !== null,
    });
  }

  function report(
    id: string,
    w: Watched,
    kind: string,
    level: "error" | "warn" | "info",
    msg: string,
    data: Record<string, unknown> = {},
  ): void {
    contextOf(id, w.getState());
    sink.report({ kind, level, msg, data: { session: id, ...data } });
  }

  function clearCraft(w: Watched): void {
    if (w.craft !== null) clock.clearTimeout(w.craft.timer);
    w.craft = null;
  }

  function clearUse(w: Watched): void {
    if (w.use !== null) clock.clearTimeout(w.use.timer);
    w.use = null;
  }

  function onIntent(
    id: string,
    w: Watched,
    intent: Intent,
    result: IntentResult,
  ): void {
    sink.breadcrumb(
      `${id} do ${intent.type}${result.ok ? "" : ` -> ${result.reason}`}`,
    );
    if (!result.ok) {
      if (!QUIET_REFUSALS.has(result.reason)) {
        report(
          id,
          w,
          "ui.intentRefused",
          "info",
          `${intent.type}: ${result.reason}`,
          {
            intent: intent.type,
            reason: result.reason,
          },
        );
      }
      return;
    }
    const state = w.getState();
    const expected = EXPECTED[intent.type];
    if (expected !== undefined) {
      const old = w.awaiting.get(intent.type);
      if (old !== undefined) clock.clearTimeout(old.timer);
      const type = intent.type;
      w.awaiting.set(type, {
        kinds: expected.kinds,
        timer: clock.setTimeout(() => {
          w.awaiting.delete(type);
          report(id, w, "ui.noAnswer", "warn", `${type} sin respuesta`, {
            intent: type,
            waited: expected.kinds,
            ms: expected.ms,
          });
        }, expected.ms),
      });
    }
    if (intent.type === "craft" || intent.type === "craftRepeat") {
      clearCraft(w);
      const craft = state.world.craft;
      const pending = {
        at: clock.now(),
        skill: craft?.skillId ?? -1,
        noRecipe: craft?.noRecipe ?? true,
        recipe: recipeOf(state),
      };
      w.craft = {
        ...pending,
        timer: clock.setTimeout(() => {
          w.craft = null;
          report(
            id,
            w,
            "job.craftNoAnswer",
            "warn",
            `sin Ec tras ${intent.type}`,
            {
              skill: pending.skill,
              recipe: pending.recipe,
              clientRecipe: !pending.noRecipe,
            },
          );
        }, CRAFT_ANSWER_MS),
      };
      return;
    }
    if (intent.type === "useObject" && isJobSkill(state, intent.skillId)) {
      clearUse(w);
      const pending = {
        at: clock.now(),
        skill: intent.skillId,
        cell: intent.cell,
      };
      w.use = {
        ...pending,
        timer: clock.setTimeout(() => {
          w.use = null;
          report(
            id,
            w,
            "job.useNoAnswer",
            "warn",
            `skill ${pending.skill} sin respuesta`,
            pending,
          );
        }, USE_ANSWER_MS),
      };
      return;
    }
    if (intent.type === "moveTo" || intent.type === "useObject") clearUse(w);
  }

  function onPacket(
    id: string,
    w: Watched,
    packet: ServerPacket,
    line: string,
  ): void {
    if (CRUMB_KINDS.test(packet.kind))
      sink.breadcrumb(`${id} <- ${packet.kind}`);
    if (packet.kind === "unknown") {
      report(id, w, "protocol.unknown", "warn", prefixOf(line), {
        sample: line.slice(0, 80),
      });
      return;
    }
    if (packet.kind === "malformed") {
      report(
        id,
        w,
        "protocol.malformed",
        "warn",
        `${packet.prefix}: ${packet.error}`,
        {
          sample: line.slice(0, 80),
        },
      );
      return;
    }
    if (
      /(Error|\.error|refused)$/.test(packet.kind) &&
      packet.kind !== "login.error"
    ) {
      sink.breadcrumb(`${id} <- ${packet.kind}`);
      report(id, w, "game.serverError", "info", packet.kind, {
        sample: line.slice(0, 40),
      });
    }
    for (const [type, a] of w.awaiting) {
      if (a.kinds.includes(packet.kind)) {
        clock.clearTimeout(a.timer);
        w.awaiting.delete(type);
      }
    }
    const state = w.getState();
    const me = state.character?.id;
    if (packet.kind === "job.craftResult" && w.craft !== null) {
      const pending = w.craft;
      clearCraft(w);
      if (!packet.ok && packet.reason === "invalid" && !pending.noRecipe) {
        report(
          id,
          w,
          "job.craftRejected",
          "warn",
          "receta válida en el cliente, EcEI del servidor",
          {
            skill: pending.skill,
            recipe: pending.recipe,
            ms: clock.now() - pending.at,
          },
        );
      } else if (packet.ok && pending.noRecipe) {
        report(
          id,
          w,
          "job.recipeUnknownToClient",
          "info",
          `el lang no conoce la receta de ${packet.templateId}`,
          {
            skill: pending.skill,
            recipe: pending.recipe,
            template: packet.templateId,
          },
        );
      }
      return;
    }
    if (packet.kind === "job.craftRepeat" && packet.event === "start") {
      clearCraft(w);
      return;
    }
    if (w.use !== null) {
      if (packet.kind === "exchange.create") {
        clearUse(w);
      } else if (packet.kind === "move.action") {
        if (packet.type === 501 && packet.actorId === me) clearUse(w);
        else if (
          packet.type === 0 &&
          (packet.actorId === null || packet.actorId === me)
        ) {
          const pending = w.use;
          clearUse(w);
          report(
            id,
            w,
            "job.useRefused",
            "warn",
            `skill ${pending.skill} rechazada por el servidor`,
            {
              skill: pending.skill,
              cell: pending.cell,
              ms: clock.now() - pending.at,
            },
          );
        }
      }
    }
  }

  function onState(
    id: string,
    w: Watched,
    s: SessionState,
    prev: SessionState | null,
  ): void {
    if (
      prev === null ||
      prev.map?.id !== s.map?.id ||
      prev.phase !== s.phase ||
      prev.fight !== s.fight
    ) {
      contextOf(id, s);
    }
    if (prev !== null && prev.phase !== "closed" && s.phase === "closed") {
      for (const a of w.awaiting.values()) clock.clearTimeout(a.timer);
      w.awaiting.clear();
      const code = s.account?.lastError?.code ?? "none";
      sink.breadcrumb(`${id} closed ${code}`);
      report(id, w, "session.closed", "info", code, { from: prev.phase });
    }
    const h = s.world.harvest;
    const key = h === null ? null : `${h.cell}@${h.startedAt}`;
    if (key !== w.harvestKey) {
      w.harvestKey = key;
      if (w.harvestTimer !== null) clock.clearTimeout(w.harvestTimer);
      w.harvestTimer = null;
      if (h !== null && h.endedAt === null) {
        const started = {
          cell: h.cell,
          durationMs: h.durationMs,
          startedAt: h.startedAt,
        };
        w.harvestTimer = clock.setTimeout(() => {
          w.harvestTimer = null;
          const now = w.getState().world.harvest;
          if (
            now !== null &&
            now.startedAt === started.startedAt &&
            now.endedAt === null
          ) {
            report(id, w, "job.harvestStuck", "warn", "recolección sin final", {
              cell: started.cell,
              durationMs: started.durationMs,
            });
          }
        }, h.durationMs + HARVEST_GRACE_MS);
      }
    }
  }

  return {
    observePacket: (sessionId) => (packet, line) => {
      const w = sessions.get(sessionId);
      if (w === undefined) return;
      try {
        onPacket(sessionId, w, packet, line);
      } catch {
        // la telemetría nunca rompe la sesión
      }
    },
    watch(session) {
      const w: Watched = {
        getState: () => session.getState(),
        awaiting: new Map(),
        craft: null,
        use: null,
        harvestKey: null,
        harvestTimer: null,
      };
      sessions.set(session.id, w);
      let prev: SessionState | null = null;
      // Un error antes del primer cambio de estado (en la pantalla de login) ya lleva la fase.
      contextOf(session.id, session.getState());
      session.subscribe((s) => {
        try {
          onState(session.id, w, s, prev);
        } catch {
          // idem
        }
        prev = s;
      });
      return {
        ...session,
        id: session.id,
        getState: () => session.getState(),
        subscribe: (l) => session.subscribe(l),
        dispose: () => {
          clearCraft(w);
          clearUse(w);
          for (const a of w.awaiting.values()) clock.clearTimeout(a.timer);
          if (w.harvestTimer !== null) clock.clearTimeout(w.harvestTimer);
          sessions.delete(session.id);
          session.dispose();
        },
        do(intent) {
          const result = session.do(intent);
          try {
            onIntent(session.id, w, intent, result);
          } catch {
            // idem
          }
          return result;
        },
        ...(session.setLang === undefined
          ? {}
          : { setLang: (l) => session.setLang?.(l) }),
      };
    },
  };
}
