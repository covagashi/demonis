/**
 * Transferencia de pilas entre dos héroes con un intercambio nativo (sprint 20, T9;
 * `Demonis/03-retro/heroes/inventory-transfer.cjs::runBatch`). Firma congelada por T1
 * (`docs/heroes.md` §11). Una a la vez (I11); cada paso sale por la sesión que lo hace (I8).
 *
 * Etapas (tabla «Transferencia de objetos entre héroes» del sprint 20):
 * 1. `invite`: `ER1|<idOtro>` por quien eligió el usuario (`GameClient.java:5710-5741`); espera
 *    `exchange.peerId` = el otro en los dos lados (`ERK`, `SocketManager.java:1595-1600`).
 * 2. `accept`: `EA` por el otro (`GameClient.java:3228-3250`); espera `phase: "open"` en los dos
 *    (`ECK1`).
 * 3. `add`, por pila: `EMO+<guid decimal>|<cantidad>` por el donante; espera el contenido exacto
 *    en los dos lados (local del donante y distante del receptor), sin nada más y kamas 0.
 * 4. `readySource`: `EK` por el donante; espera el contenido exacto y `ready.local` del donante.
 * 5. `readyTarget`: `EK` por el receptor; espera `result: "done"` (`EVa`) en los dos.
 *
 * Cada etapa mira el estado en cada cambio de las dos sesiones (§13.5: `ERE` sin intercambio y
 * `EVa` duran un paquete) y además cada 200 ms, que es lo que cuenta los 40 intentos. Un `ERE`,
 * un `EV` del servidor, otra conexión o personaje (I10), una pelea o un cambio de mapa paran al
 * momento. Con la invitación ya enviada, cualquier fallo manda `leaveExchange` por las dos
 * sesiones que sigan siendo la misma conexión. Nunca se repite ni se invierte la invitación (I9).
 */

import type { TimerHandle } from "../clock";
import type { Intent } from "../intents/types";
import type { Session } from "../session/createSession";
import type { SessionState } from "../state/types";
import type { SessionId } from "../transport";
import type {
  InventoryTransfer,
  InventoryTransferOptions,
  TransferDiagnostic,
  TransferDiagnosticSession,
  TransferProgress,
  TransferRequest,
  TransferResult,
  TransferStack,
  TransferStage,
} from "./types";

/** Sondeo de cada etapa (`inventory-transfer.cjs`: `pause(200)`, `attempts=40`). */
const POLL_MS = 200;
const POLL_ATTEMPTS = 40;
const MAX_STACKS = 5000;

const TEXTS = Object.freeze({
  busy: "Ya hay una transferencia en marcha",
  closed: "Transferencia cerrada",
  invalid: "Transferencia no válida",
  connect: "Conecta los dos personajes",
  place:
    "Los dos personajes tienen que estar en el mismo mapa y fuera de combate",
  open: "Termina antes los intercambios abiertos",
  item: "Objeto no disponible, equipado o con cantidad insuficiente",
  changed: "La sesión cambió: transferencia interrumpida",
  refused: (code: string) => `Intercambio rechazado por el servidor: ${code}`,
  silence: (stage: string) =>
    `Sin confirmación del servidor (${stage}): revisa las bolsas y el chat antes de repetir`,
  cancelled: (stage: string) =>
    `El servidor cerró el intercambio (${stage}): revisa las bolsas y el chat antes de repetir`,
  client: (stage: string, reason: string) =>
    `Acción rechazada por el cliente (${stage}): ${reason}`,
});

/** Nombre de cada etapa en los mensajes. */
function stageLabel(stage: TransferStage, index = 0, total = 0): string {
  switch (stage) {
    case "invite":
      return "invitación";
    case "accept":
      return "apertura del intercambio";
    case "add":
      return `añadir la pila ${index}/${total}`;
    case "readySource":
      return "listo del donante";
    case "readyTarget":
      return "listo del receptor y confirmación final";
    default:
      return stage;
  }
}

class TransferFailure extends Error {}

/** Una de las dos conexiones capturada al empezar (I10). */
interface Side {
  readonly id: SessionId;
  readonly session: Session;
  readonly epoch: number;
  /** Id del personaje como en la fila del gestor (cadena). */
  readonly characterId: string;
  /** El mismo id como número, como en `SessionState.character` y en los paquetes. */
  readonly characterNum: number;
}

/** Lo visto en una sesión durante la transferencia (estados de un solo paquete incluidos). */
interface Seen {
  refused: string | null;
  cancelled: boolean;
  done: boolean;
  last: SessionState;
}

const INITIAL: TransferProgress = Object.freeze({
  busy: false,
  stage: null,
  done: 0,
  total: 0,
  error: null,
  diagnostic: null,
});

function validStacks(items: unknown): items is readonly TransferStack[] {
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_STACKS) {
    return false;
  }
  const guids = new Set<number>();
  for (const item of items as unknown[]) {
    if (typeof item !== "object" || item === null) return false;
    const { guid, quantity } = item as TransferStack;
    if (!Number.isSafeInteger(guid) || guid <= 0) return false;
    if (!Number.isSafeInteger(quantity) || quantity < 1) return false;
    if (guids.has(guid)) return false;
    guids.add(guid);
  }
  return true;
}

/** Hay un intercambio que no ha terminado (los que ya tienen `result` se borran solos). */
function exchangeOpen(state: SessionState): boolean {
  return state.exchange !== null && state.exchange.result === undefined;
}

function sameStacks(
  items: ReadonlyMap<number, { qty: number }>,
  expected: readonly TransferStack[],
): boolean {
  if (items.size !== expected.length) return false;
  return expected.every((want) => items.get(want.guid)?.qty === want.quantity);
}

function stacksOf(
  items: ReadonlyMap<number, { qty: number }>,
): TransferStack[] {
  return [...items].map(([guid, item]) => ({ guid, quantity: item.qty }));
}

export function createInventoryTransfer(
  options: InventoryTransferOptions,
): InventoryTransfer {
  const { manager, sessions, clock } = options;
  const listeners = new Set<(snapshot: TransferProgress) => void>();
  let snap: TransferProgress = INITIAL;
  let closed = false;
  /** Corta la espera en curso (solo `close`). */
  let abort: ((error: string) => void) | null = null;

  function set(patch: Partial<TransferProgress>): void {
    snap = { ...snap, ...patch };
    for (const cb of [...listeners]) cb(snap);
  }

  function rowOf(id: SessionId) {
    return manager.snapshot().sessions.find((r) => r.id === id);
  }

  function capture(id: SessionId): Side | null {
    const row = rowOf(id);
    const session = sessions.get(id);
    if (
      row === undefined ||
      session === undefined ||
      row.status !== "connected" ||
      row.character === null
    ) {
      return null;
    }
    const state = session.getState();
    if (
      state.phase !== "world" ||
      state.character === null ||
      String(state.character.id) !== row.character.id
    ) {
      return null;
    }
    return {
      id,
      session,
      epoch: row.epoch,
      characterId: row.character.id,
      characterNum: state.character.id,
    };
  }

  /** La misma conexión que al empezar: misma `Session`, mismo `epoch` (para cerrar). */
  function sameLink(side: Side): boolean {
    const row = rowOf(side.id);
    return (
      row !== undefined &&
      row.epoch === side.epoch &&
      sessions.get(side.id) === side.session
    );
  }

  /** La misma conexión, conectada y con el mismo personaje (I10). */
  function sameHero(side: Side): boolean {
    const row = rowOf(side.id);
    return (
      sameLink(side) &&
      row !== undefined &&
      row.status === "connected" &&
      row.character?.id === side.characterId &&
      side.session.getState().character?.id === side.characterNum
    );
  }

  function placeOk(donor: Side, recipient: Side): boolean {
    const a = donor.session.getState();
    const b = recipient.session.getState();
    const rowA = rowOf(donor.id);
    const rowB = rowOf(recipient.id);
    return (
      a.fight === null &&
      b.fight === null &&
      rowA?.fight !== true &&
      rowB?.fight !== true &&
      a.map !== null &&
      b.map !== null &&
      a.map.id === b.map.id
    );
  }

  function itemOk(state: SessionState, want: TransferStack): boolean {
    const item = state.inventory.items.get(want.guid);
    return (
      item !== undefined &&
      item.position === -1 &&
      item.quantity >= want.quantity
    );
  }

  async function execute(request: TransferRequest): Promise<TransferResult> {
    const { from, to, inviter } = request;
    const total = Array.isArray(request.items) ? request.items.length : 0;
    set({
      busy: true,
      stage: "validate",
      done: 0,
      total,
      error: null,
      diagnostic: null,
    });

    let stage: TransferStage = "validate";
    let label = "validate";

    const fail = (error: string, diagnostic: TransferDiagnostic | null) => {
      set({ busy: false, stage, error, diagnostic });
      return { ok: false as const, error };
    };

    if (
      (inviter !== "source" && inviter !== "target") ||
      from === to ||
      !validStacks(request.items)
    ) {
      return fail(TEXTS.invalid, null);
    }
    const items = request.items.map((i) => ({
      guid: i.guid,
      quantity: i.quantity,
    }));
    const donor = capture(from);
    const recipient = capture(to);
    if (donor === null || recipient === null) {
      return fail(TEXTS.connect, null);
    }
    const sides = [donor, recipient] as const;
    /**
     * Intercambio ya terminado al empezar (`result` puesto por un `EV`, `ERE` o `EVa` anterior que
     * sigue en el estado hasta el paquete siguiente, §13.5): no es de esta transferencia.
     */
    const leftover = sides.map((side) => {
      const exchange = side.session.getState().exchange;
      return exchange !== null && exchange.result !== undefined
        ? exchange
        : null;
    });
    const exchangeOf = (i: number, state: SessionState) =>
      state.exchange !== null && state.exchange === leftover[i]
        ? null
        : state.exchange;
    const seen: [Seen, Seen] = [
      {
        refused: null,
        cancelled: false,
        done: false,
        last: donor.session.getState(),
      },
      {
        refused: null,
        cancelled: false,
        done: false,
        last: recipient.session.getState(),
      },
    ];
    let expected: TransferStack[] = [];
    let requested = false;
    let finished = false;
    /** Comprobación de la espera en curso; la llaman las suscripciones en cada cambio. */
    let active: (() => void) | null = null;

    const observe = (): void => {
      sides.forEach((side, i) => {
        const record = seen[i] as Seen;
        if (sessions.get(side.id) !== side.session) return;
        const state = side.session.getState();
        record.last = state;
        const exchange = exchangeOf(i, state);
        if (exchange === null) return;
        if (exchange.lastError !== null && record.refused === null) {
          record.refused = exchange.lastError;
        }
        if (exchange.result === "cancelled") record.cancelled = true;
        if (exchange.result === "done") record.done = true;
      });
    };
    const onChange = (): void => {
      observe();
      active?.();
    };
    const unsubscribe = [
      donor.session.subscribe(onChange),
      recipient.session.subscribe(onChange),
      manager.on("change", () => active?.()),
    ];

    /** Lanza si la transferencia ya no puede seguir, sea cual sea la etapa. */
    const guard = (): void => {
      if (!sameHero(donor) || !sameHero(recipient)) {
        throw new TransferFailure(TEXTS.changed);
      }
      if (!placeOk(donor, recipient)) throw new TransferFailure(TEXTS.place);
      if (!requested) return;
      const refusal = seen.find((s) => s.refused !== null)?.refused;
      if (refusal !== undefined && refusal !== null) {
        throw new TransferFailure(TEXTS.refused(refusal));
      }
      if (seen.some((s) => s.cancelled)) {
        throw new TransferFailure(TEXTS.cancelled(label));
      }
    };

    const enter = (next: TransferStage, index = 0): void => {
      stage = next;
      label = stageLabel(next, index, items.length);
      set({ stage: next });
    };

    const send = (side: Side, intent: Intent): void => {
      guard();
      const result = side.session.do(intent);
      if (!result.ok) {
        throw new TransferFailure(TEXTS.client(label, result.reason));
      }
    };

    /** Comprueba en cada cambio y cada 200 ms; el intento 41 ya no comprueba: se rinde. */
    const wait = (predicate: () => boolean): Promise<void> =>
      new Promise<void>((resolve, reject) => {
        let attempts = 0;
        let timer: TimerHandle | null = null;
        let settled = false;
        const finish = (error: Error | null): void => {
          if (settled) return;
          settled = true;
          if (timer !== null) clock.clearTimeout(timer);
          timer = null;
          active = null;
          abort = null;
          if (error === null) resolve();
          else reject(error);
        };
        const check = (): void => {
          if (settled) return;
          try {
            observe();
            guard();
            if (predicate()) finish(null);
          } catch (err) {
            finish(err instanceof Error ? err : new Error(String(err)));
          }
        };
        const tick = (): void => {
          timer = null;
          if (attempts >= POLL_ATTEMPTS) {
            finish(new TransferFailure(TEXTS.silence(label)));
            return;
          }
          attempts += 1;
          check();
          if (!settled) timer = clock.setTimeout(tick, POLL_MS);
        };
        active = check;
        abort = (error) => finish(new TransferFailure(error));
        tick();
      });

    /** Intercambio de cada lado, sin el que ya estaba terminado al empezar. */
    const exchanges = () =>
      [
        exchangeOf(0, donor.session.getState()),
        exchangeOf(1, recipient.session.getState()),
      ] as const;

    /** Contenido exacto en los dos lados: lo añadido y nada más, sin kamas. */
    const exact = (): boolean => {
      const [u, v] = exchanges();
      return (
        u !== null &&
        v !== null &&
        u.result === undefined &&
        v.result === undefined &&
        u.peerId === recipient.characterNum &&
        v.peerId === donor.characterNum &&
        u.phase === "open" &&
        v.phase === "open" &&
        u.local.kamas === 0 &&
        u.distant.kamas === 0 &&
        v.local.kamas === 0 &&
        v.distant.kamas === 0 &&
        sameStacks(u.local.items, expected) &&
        u.distant.items.size === 0 &&
        v.local.items.size === 0 &&
        sameStacks(v.distant.items, expected)
      );
    };

    const diagnose = (error: string): TransferDiagnostic => {
      observe();
      const sessionsView = sides.map((side, i): TransferDiagnosticSession => {
        const record = seen[i] as Seen;
        const state = record.last;
        const exchange = exchangeOf(i, state);
        return {
          character: side.characterId,
          map: state.map?.id ?? null,
          refused: record.refused,
          exchange:
            exchange === null
              ? null
              : {
                  peer: exchange.peerId ?? null,
                  open:
                    exchange.phase === "open" && exchange.result === undefined,
                  ready: { ...exchange.ready },
                  localStacks: stacksOf(exchange.local.items),
                  distantStacks: stacksOf(exchange.distant.items),
                },
        };
      });
      return {
        at: clock.now(),
        stage,
        error,
        inviter,
        donor: from,
        recipient: to,
        requestedStacks: items,
        sessions: sessionsView,
      };
    };

    try {
      if (closed) throw new TransferFailure(TEXTS.closed);
      guard();
      const a = donor.session.getState();
      const b = recipient.session.getState();
      if (exchangeOpen(a) || exchangeOpen(b)) {
        throw new TransferFailure(TEXTS.open);
      }
      for (const item of items) {
        if (!itemOk(a, item)) throw new TransferFailure(TEXTS.item);
      }

      // 1. Invitación: una sola, por quien eligió el usuario (el staff no puede ser invitado por
      // un no-staff, `GameClient.java:5723-5728`). Nunca se invierte ni se repite.
      enter("invite");
      const [inviting, invited] =
        inviter === "target" ? [recipient, donor] : [donor, recipient];
      requested = true;
      send(inviting, { type: "requestTrade", playerId: invited.characterNum });
      await wait(() => {
        const [x, y] = exchanges();
        return (
          x?.peerId === recipient.characterNum &&
          y?.peerId === donor.characterNum
        );
      });

      // 2. Acepta el otro.
      enter("accept");
      send(invited, { type: "acceptTrade" });
      await wait(() => {
        const [x, y] = exchanges();
        return x?.phase === "open" && y?.phase === "open";
      });

      // 3. Una pila cada vez, confirmada en los dos lados antes de la siguiente.
      for (const [index, item] of items.entries()) {
        enter("add", index + 1);
        guard();
        if (!itemOk(donor.session.getState(), item)) {
          throw new TransferFailure(TEXTS.item);
        }
        send(donor, {
          type: "offerItem",
          guid: item.guid,
          quantity: item.quantity,
        });
        expected = [...expected, item];
        await wait(exact);
        set({ done: expected.length });
      }

      // 4. Listo del donante con el contenido exacto.
      enter("readySource");
      send(donor, { type: "toggleReady" });
      await wait(() => exact() && exchanges()[0]?.ready.local === true);

      // 5. Listo del receptor: `EVa` en los dos.
      enter("readyTarget");
      send(recipient, { type: "toggleReady" });
      await wait(() => seen.every((s) => s.done));

      finished = true;
      for (const off of unsubscribe) off();
      set({ busy: false, stage: "done", done: items.length, error: null });
      return { ok: true, moved: items.length };
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      const diagnostic = diagnose(error);
      for (const off of unsubscribe) off();
      active = null;
      if (requested && !finished) {
        const failed = stage;
        set({ stage: "cancel" });
        for (const side of sides) {
          if (!sameLink(side)) continue;
          try {
            side.session.do({ type: "leaveExchange" });
          } catch {
            // Cerrar es lo último; un fallo aquí no cambia el resultado.
          }
        }
        stage = failed;
      }
      return fail(error, diagnostic);
    }
  }

  return {
    run(request: TransferRequest): Promise<TransferResult> {
      if (closed) return Promise.resolve({ ok: false, error: TEXTS.closed });
      if (snap.busy) return Promise.resolve({ ok: false, error: TEXTS.busy });
      return execute(request);
    },
    snapshot: () => snap,
    on(_event: "change", cb: (snapshot: TransferProgress) => void) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    close(): void {
      if (closed) return;
      closed = true;
      abort?.(TEXTS.closed);
      listeners.clear();
    },
  };
}
