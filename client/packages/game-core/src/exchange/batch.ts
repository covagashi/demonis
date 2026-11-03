/**
 * Operaciones en lote del banco, los cofres y el intercambio (sprint 22 T4). Lógica pura:
 * `planTransfer` (qué mover), `BatchRunner` (un `EMO` cada vez, o hasta `MAX_IN_FLIGHT` en vuelo,
 * esperando la confirmación de cada uno) y `sortView` (orden local, sin paquetes).
 *
 * "Transferir todo" no tiene paquete propio: el cliente Flash manda un `EMO` por objeto
 * (`Exchange.movementItems`, AS2 `Exchange.as:49-62`); el servidor los atiende en
 * `GameClient.java:5413-5817`. Rechaza los objetos ligados sin responder nada, por eso una
 * confirmación que no llega en `timeoutMs` se cuenta como omitida y el lote sigue.
 *
 * La confirmación se lee del estado, no de un paquete concreto: un `+` está confirmado cuando
 * baja la cantidad del objeto en la mochila (`OQ`/`OR` tras `EsKO+`) y un `-` cuando baja la del
 * banco (`EsKO-` o `EsKO+` con el resto). Así un depósito parcial, que crea un guid nuevo en el
 * banco (`bank-move.jsonl`), se casa igualmente: se mira el guid de origen, que no cambia. En el
 * intercambio entre jugadores se mira `exchange.local` (`EMKO+`/`EMKO-`, mismo guid).
 */

import type { Clock, TimerHandle } from "../clock";
import type { Intent } from "../intents/types";
import { compareByRarity } from "../items/rarity";
import { EMPTY_LANG, type LangData } from "../lang/types";
import {
  itemLevelOf,
  itemSuperTypeOf,
  itemTemplateOf,
  itemTypeOf,
} from "../rules/equipment";
import type { Session } from "../session/createSession";
import type { ItemInstance, SessionState } from "../state/types";
import type { SessionId } from "../transport";

/**
 * Envíos simultáneos sin confirmar. 4 desde el paso 4 de T1: 20 `EMO+` y 20 `EMO-` seguidos se
 * confirmaron todos y en orden, sin pérdidas ni antiflood (`bank-burst*.jsonl`).
 */
export const MAX_IN_FLIGHT = 4;
/** Tiempo máximo de espera de cada confirmación (sprint 22, "Operaciones en lote"). */
export const CONFIRM_TIMEOUT_MS = 3000;

export type TransferSource = "bag" | "storage";

export interface TransferEntry {
  guid: number;
  quantity: number;
  sign: "+" | "-";
}

export interface TransferFilter {
  /** Supertipo de `lang.items.I.t` (1 amuleto, 2 arma, ...). */
  category?: number;
  /** Búsqueda por nombre, sin tildes ni mayúsculas. */
  query?: string;
}

/** Sin tildes ni mayúsculas, para comparar nombres. */
export function normalizeName(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function nameOf(lang: LangData, templateId: number): string {
  const n = itemTemplateOf(lang, templateId)?.n;
  return typeof n === "string" ? n : "";
}

/**
 * Plan de "Transferir todo". De la mochila al almacén (`+`) solo entran los objetos con
 * `position === -1`; del almacén a la mochila (`-`) entra todo lo que haya. Mueve la pila
 * entera. El orden es el de `items`.
 */
export function planTransfer(
  source: TransferSource,
  items: Iterable<ItemInstance>,
  filter: TransferFilter = {},
  lang: LangData = EMPTY_LANG,
): TransferEntry[] {
  const query =
    filter.query === undefined ? "" : normalizeName(filter.query.trim());
  const plan: TransferEntry[] = [];
  for (const item of items) {
    if (source === "bag" && item.position !== -1) continue;
    if (item.quantity < 1) continue;
    if (
      filter.category !== undefined &&
      itemSuperTypeOf(lang, item.templateId) !== filter.category
    ) {
      continue;
    }
    if (
      query !== "" &&
      !normalizeName(nameOf(lang, item.templateId)).includes(query)
    ) {
      continue;
    }
    plan.push({
      guid: item.guid,
      quantity: item.quantity,
      sign: source === "bag" ? "+" : "-",
    });
  }
  return plan;
}

export interface BatchProgress {
  done: number;
  skipped: number;
  total: number;
  state: "running" | "finished" | "aborted";
}

/** `storage`: banco o cofre (tipo 5, `storeItem`/`takeItem`); `trade`: intercambio entre jugadores. */
export type BatchTarget = "storage" | "trade";

export interface BatchRunnerOptions {
  session: Pick<Session, "getState" | "subscribe" | "do">;
  clock: Clock;
  plan: readonly TransferEntry[];
  target?: BatchTarget;
  timeoutMs?: number;
  maxInFlight?: number;
}

export interface BatchRunner {
  /** Empieza a enviar; llamarlo otra vez no hace nada. */
  start(): void;
  /** Para sin enviar más; lo ya enviado no se deshace. */
  abort(): void;
  progress(): BatchProgress;
  /** Avisa en cada cambio de progreso. Devuelve la baja. */
  subscribe(listener: (p: BatchProgress) => void): () => void;
  /** Se resuelve al terminar o abortar. */
  readonly finished: Promise<BatchProgress>;
}

const TYPE_STORAGE = 5;
const TYPE_TRADE = 1;

function exchangeUsable(state: SessionState, target: BatchTarget): boolean {
  const ex = state.exchange;
  return (
    ex !== null &&
    ex.phase === "open" &&
    ex.result === undefined &&
    ex.type === (target === "storage" ? TYPE_STORAGE : TYPE_TRADE)
  );
}

/** Cantidad del guid en el lado que cambia al confirmarse esa entrada. */
function measure(
  state: SessionState,
  target: BatchTarget,
  entry: TransferEntry,
): number {
  if (target === "trade") {
    return state.exchange?.local.items.get(entry.guid)?.qty ?? 0;
  }
  return entry.sign === "+"
    ? (state.inventory.items.get(entry.guid)?.quantity ?? 0)
    : (state.exchange?.storage?.items.get(entry.guid)?.quantity ?? 0);
}

function confirmed(
  target: BatchTarget,
  entry: TransferEntry,
  before: number,
  now: number,
): boolean {
  // En el intercambio, ofrecer sube la oferta local; en el banco, depositar baja la mochila.
  return target === "trade" && entry.sign === "+" ? now > before : now < before;
}

interface InFlight {
  entry: TransferEntry;
  before: number;
  timer: TimerHandle;
}

export function createBatchRunner(opts: BatchRunnerOptions): BatchRunner {
  const { session, clock, plan } = opts;
  const target = opts.target ?? "storage";
  const timeoutMs = opts.timeoutMs ?? CONFIRM_TIMEOUT_MS;
  const window = Math.max(1, opts.maxInFlight ?? MAX_IN_FLIGHT);

  const progress: BatchProgress = {
    done: 0,
    skipped: 0,
    total: plan.length,
    state: "running",
  };
  const listeners = new Set<(p: BatchProgress) => void>();
  const inFlight = new Map<number, InFlight>();
  let started = false;
  let next = 0;
  let unsubscribe: (() => void) | null = null;
  let busy = false;
  let again = false;
  let resolveFinished: (p: BatchProgress) => void = () => {};
  const finished = new Promise<BatchProgress>((resolve) => {
    resolveFinished = resolve;
  });

  function snapshot(): BatchProgress {
    return { ...progress };
  }
  function emit(): void {
    const snap = snapshot();
    for (const cb of [...listeners]) cb(snap);
  }
  function close(state: "finished" | "aborted"): void {
    if (progress.state !== "running") return;
    progress.state = state;
    for (const f of inFlight.values()) clock.clearTimeout(f.timer);
    inFlight.clear();
    unsubscribe?.();
    unsubscribe = null;
    emit();
    resolveFinished(snapshot());
  }

  function intentFor(entry: TransferEntry): Intent {
    const { guid, quantity } = entry;
    if (target === "trade") {
      return entry.sign === "+"
        ? { type: "offerItem", guid, quantity }
        : { type: "withdrawOffer", guid, quantity };
    }
    return entry.sign === "+"
      ? { type: "storeItem", guid, quantity }
      : { type: "takeItem", guid, quantity };
  }

  function settle(): void {
    const state = session.getState();
    for (const [guid, f] of [...inFlight]) {
      if (
        confirmed(target, f.entry, f.before, measure(state, target, f.entry))
      ) {
        clock.clearTimeout(f.timer);
        inFlight.delete(guid);
        progress.done++;
        emit();
      }
    }
  }

  function fill(): void {
    while (
      progress.state === "running" &&
      inFlight.size < window &&
      next < plan.length
    ) {
      const entry = plan[next++] as TransferEntry;
      const before = measure(session.getState(), target, entry);
      const timer = clock.setTimeout(() => onTimeout(entry.guid), timeoutMs);
      inFlight.set(entry.guid, { entry, before, timer });
      const result = session.do(intentFor(entry));
      if (!result.ok && inFlight.has(entry.guid)) {
        clock.clearTimeout(timer);
        inFlight.delete(entry.guid);
        progress.skipped++;
        emit();
      }
    }
  }

  function advance(): void {
    if (!started || progress.state !== "running") return;
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    do {
      again = false;
      if (!exchangeUsable(session.getState(), target)) {
        close("aborted");
        break;
      }
      settle();
      fill();
      if (
        progress.state === "running" &&
        next >= plan.length &&
        inFlight.size === 0
      ) {
        close("finished");
      }
    } while (again && progress.state === "running");
    busy = false;
  }

  function onTimeout(guid: number): void {
    if (!inFlight.delete(guid)) return;
    progress.skipped++;
    emit();
    advance();
  }

  return {
    start() {
      if (started) return;
      started = true;
      unsubscribe = session.subscribe(() => advance());
      advance();
    },
    abort() {
      close("aborted");
    },
    progress: snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    finished,
  };
}

export type SortKey = "type" | "level" | "name" | "rarity" | "quantity";
export type SortDir = "asc" | "desc";
export interface ExchangeSort {
  key: SortKey;
  dir: SortDir;
}

function compareBy(
  lang: LangData,
  key: SortKey,
  a: ItemInstance,
  b: ItemInstance,
): number {
  switch (key) {
    case "type":
      return (
        (itemTypeOf(lang, a.templateId) ?? 0) -
        (itemTypeOf(lang, b.templateId) ?? 0)
      );
    case "level":
      return (
        (itemLevelOf(lang, a.templateId) ?? 0) -
        (itemLevelOf(lang, b.templateId) ?? 0)
      );
    case "name":
      return normalizeName(nameOf(lang, a.templateId)).localeCompare(
        normalizeName(nameOf(lang, b.templateId)),
        "es",
      );
    case "rarity":
      return compareByRarity(b.rarity, a.rarity);
    case "quantity":
      return a.quantity - b.quantity;
  }
}

/** Vista ordenada (copia). Orden estable: desempata por guid en el mismo sentido. Solo local. */
export function sortView(
  items: Iterable<ItemInstance>,
  key: SortKey,
  dir: SortDir,
  lang: LangData = EMPTY_LANG,
): ItemInstance[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...items].sort(
    (a, b) => sign * (compareBy(lang, key, a, b) || a.guid - b.guid),
  );
}

export const DEFAULT_EXCHANGE_SORT: ExchangeSort = Object.freeze({
  key: "type",
  dir: "asc",
});
const sortBySession = new Map<SessionId, ExchangeSort>();

/** Preferencia de orden de la sesión; solo en memoria, no se guarda en disco. */
export function getExchangeSort(sessionId: SessionId): ExchangeSort {
  return sortBySession.get(sessionId) ?? DEFAULT_EXCHANGE_SORT;
}

export function setExchangeSort(
  sessionId: SessionId,
  sort: ExchangeSort,
): void {
  sortBySession.set(sessionId, { ...sort });
}
