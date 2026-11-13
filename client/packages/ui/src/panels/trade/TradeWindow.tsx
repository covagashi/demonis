/**
 * Ventana de intercambio con jugador (sprint 22, T8). Maqueta v14 aprobada
 * (`docs/maquetas/capturas/22-intercambio.webp`, `fuente/shop/comercio.js` `renderX`): tres
 * columnas (lo que ofreces con tus kamas, lo que ofrece el otro y tu bolsa), la columna de quien
 * ha validado se pone verde y, si la oferta cambia, «Validar» se bloquea 3 segundos.
 *
 * Presentacional: lee `state.exchange` y solo llama a `onIntent` (`offerItem`, `withdrawOffer`,
 * `offerKamas`, `toggleReady`, `leaveExchange`). Que un cambio quite el «listo» de los dos lo dice
 * el estado (`EK0`), no esta ventana.
 */

import type {
  ExchangeState,
  Intent,
  IntentResult,
  ItemEffect,
  ItemInstance,
  LangData,
  SessionState,
} from "@dc/game-core";
import { rarityName } from "@dc/game-core";
import {
  type DragEvent,
  type ReactElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import {
  clearPick,
  ITEM_DRAG_TYPE,
  ItemSlot,
  type ItemSlotItem,
  usePick,
} from "../../components/ItemSlot";
import { NumberInput } from "../../components/NumberInput";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { isTouchDevice, useDeviceMode } from "../../device";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { itemName } from "../inventory/lookup";
import { showItemSheet } from "../item-sheet/store";
import styles from "./TradeWindow.module.css";

export interface TradeWindowProps {
  state: SessionState;
  /** `exchange` ya comprobado por el llamador: tipo 1 (jugador) y `phase: "open"`. */
  exchange: ExchangeState;
  lang: LangData;
  onIntent: (intent: Intent) => IntentResult;
  iconFor?: ((templateId: number) => string | null) | undefined;
}

/** Espera tras un cambio de oferta antes de poder validar (maqueta v14). */
export const TRADE_LOCK_MS = 3000;
const ERROR_MS = 4000;
const GRID_CELLS = 20;
const COLUMNS = 5;
const OFFERED_PREFIX = "o:";

/** Nombre del otro jugador, del actor del mapa; «otro jugador» si no está a la vista. */
export function tradePeerName(
  state: SessionState,
  peerId?: number,
  lang?: LangData,
): string {
  // Trueque con PNJ (`ECK2|<actor>`, sprint 47 H60): el nombre sale del lang `npc`.
  const npcId = state.exchange?.npcId;
  const npc = npcId === undefined ? undefined : state.actors.get(npcId)?.wire;
  if (peerId === undefined && npc?.type === "npc") {
    const names = (lang?.npc as { N?: { d?: Record<string, { n?: unknown }> } })
      ?.N?.d;
    const name = names?.[String(npc.templateId)]?.n;
    return typeof name === "string" && name !== "" ? name : t("trade.someone");
  }
  const actor = peerId === undefined ? undefined : state.actors.get(peerId);
  return actor?.wire.type === "player" ? actor.wire.name : t("trade.someone");
}

interface QuantityRequest {
  kind: "offer" | "withdraw";
  guid: number;
  max: number;
}

function errorText(reason: string): string {
  return reason === "busy" ? t("trade.error.busy") : t("trade.error.generic");
}

function cellCount(n: number): number {
  return Math.max(GRID_CELLS, Math.ceil(n / COLUMNS) * COLUMNS);
}

export function TradeWindow({
  state,
  exchange,
  lang,
  onIntent,
  iconFor,
}: TradeWindowProps): ReactElement {
  const peer = tradePeerName(state, exchange.peerId, lang);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<QuantityRequest | null>(null);
  const [amount, setAmount] = useState(1);
  const [overMine, setOverMine] = useState(false);
  const [overBag, setOverBag] = useState(false);
  const [locked, setLocked] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  // Elegir y soltar (sprint 55, C2): en táctil, el primer toque elige el objeto y el segundo toca la
  // otra rejilla, como el arrastre del PC. Con el ratón, el clic sigue ofreciendo o retirando.
  const touch = isTouchDevice(useDeviceMode());
  const pick = usePick();
  const itemPick =
    touch && pick !== null && pick.type === ITEM_DRAG_TYPE ? pick.data : null;
  const pickedOffer = itemPick?.startsWith(OFFERED_PREFIX) === true;
  const targetMine = itemPick !== null && !pickedOffer;
  const targetBag = itemPick !== null && pickedOffer;

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showError = (text: string | null): void => {
    if (timer.current !== null) clearTimeout(timer.current);
    setError(text);
    if (text !== null) {
      timer.current = setTimeout(() => setError(null), ERROR_MS);
    }
  };
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  const run = (intent: Intent): boolean => {
    const result = onIntent(intent);
    if (result.ok) {
      showError(null);
      return true;
    }
    showError(errorText(result.reason));
    return false;
  };

  // Un cambio en cualquiera de las dos ofertas bloquea «Validar» 3 segundos.
  const signature = useMemo(
    () =>
      JSON.stringify([
        [...exchange.local.items],
        exchange.local.kamas,
        [...exchange.distant.items].map(([guid, i]) => [guid, i.qty]),
        exchange.distant.kamas,
      ]),
    [exchange.local, exchange.distant],
  );
  const lastSignature = useRef(signature);
  useEffect(() => {
    if (lastSignature.current === signature) return undefined;
    lastSignature.current = signature;
    setLocked(true);
    const handle = setTimeout(() => setLocked(false), TRADE_LOCK_MS);
    return () => clearTimeout(handle);
  }, [signature]);

  const toSlotItem = (
    templateId: number,
    qty: number,
    tier: number | null,
  ): ItemSlotItem => {
    const name = itemName(lang, templateId);
    return {
      icon: iconFor?.(templateId) ?? "",
      marker: name.slice(0, 2),
      name,
      quantity: qty,
      ...(tier === null ? {} : { rarity: rarityName(tier) }),
    };
  };

  // Clic derecho: ficha del objeto (sprint 48, H48).
  const sheetOf =
    (templateId: number, effects: readonly ItemEffect[], quantity: number) =>
    (event: { preventDefault(): void }): void => {
      event.preventDefault();
      showItemSheet({ templateId, effects, quantity });
    };

  const items = state.inventory.items;
  const bag = useMemo(
    () =>
      [...items.values()]
        .filter((i) => i.position === -1)
        .map((item) => ({
          item,
          free: item.quantity - (exchange.local.items.get(item.guid)?.qty ?? 0),
        }))
        .filter((e) => e.free > 0),
    [items, exchange.local],
  );
  const mine = [...exchange.local.items].flatMap(([guid, offered]) => {
    const item = items.get(guid);
    return item === undefined ? [] : [{ item, qty: offered.qty }];
  });
  const theirs = [...exchange.distant.items];

  const ask = (
    kind: QuantityRequest["kind"],
    item: ItemInstance,
    max: number,
  ): void => {
    setAmount(1);
    setQuantity({ kind, guid: item.guid, max });
  };
  // Una pila pide cantidad; un objeto suelto pasa directo.
  const offer = (item: ItemInstance, free: number): void => {
    if (free > 1) ask("offer", item, free);
    else run({ type: "offerItem", guid: item.guid, quantity: 1 });
  };
  const withdraw = (item: ItemInstance, offered: number): void => {
    if (offered > 1) ask("withdraw", item, offered);
    else run({ type: "withdrawOffer", guid: item.guid, quantity: 1 });
  };
  const confirmQuantity = (): void => {
    if (quantity !== null) {
      run({
        type: quantity.kind === "offer" ? "offerItem" : "withdrawOffer",
        guid: quantity.guid,
        quantity: Math.min(Math.max(1, amount), quantity.max),
      });
    }
    setQuantity(null);
  };
  const quantityItem = quantity === null ? undefined : items.get(quantity.guid);

  const accepts = (event: DragEvent<HTMLElement>): boolean =>
    event.dataTransfer.types.includes(ITEM_DRAG_TYPE);
  const offerData = (data: string): void => {
    if (data === "" || data.startsWith(OFFERED_PREFIX)) return;
    const item = items.get(Number.parseInt(data, 16));
    if (item === undefined || item.position !== -1) return;
    const free =
      item.quantity - (exchange.local.items.get(item.guid)?.qty ?? 0);
    if (free > 0) offer(item, free);
  };
  const withdrawData = (data: string): void => {
    if (!data.startsWith(OFFERED_PREFIX)) return;
    const guid = Number.parseInt(data.slice(OFFERED_PREFIX.length), 16);
    const item = items.get(guid);
    const offered = exchange.local.items.get(guid)?.qty ?? 0;
    if (item !== undefined && offered > 0) withdraw(item, offered);
  };
  const dropOnMine = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    setOverMine(false);
    offerData(event.dataTransfer.getData(ITEM_DRAG_TYPE));
  };
  const dropOnBag = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    setOverBag(false);
    withdrawData(event.dataTransfer.getData(ITEM_DRAG_TYPE));
  };
  /** Toque en la rejilla fuera de un objeto: suelta ahí lo elegido. */
  const tapGrid =
    (drop: (data: string) => void, accepts: boolean) =>
    (event: { target: EventTarget }): void => {
      if (!accepts || itemPick === null) return;
      if ((event.target as Element).closest("button:not([data-empty])")) {
        return;
      }
      clearPick();
      drop(itemPick);
    };
  useEffect(() => {
    const end = (): void => {
      setOverMine(false);
      setOverBag(false);
    };
    window.addEventListener("dragend", end);
    return () => window.removeEventListener("dragend", end);
  }, []);

  // Kamas: se confirman al salir del campo o con Intro; el servidor las fija.
  const commitKamas = (): void => {
    if (draft === null) return;
    const wanted = Math.max(
      0,
      Math.min(state.inventory.kamas, Math.trunc(Number(draft) || 0)),
    );
    setDraft(null);
    if (wanted !== exchange.local.kamas) {
      run({ type: "offerKamas", amount: wanted });
    }
  };

  const { ready } = exchange;
  const note = locked
    ? t("trade.changed")
    : ready.local && !ready.distant
      ? t("trade.waitingPeer", { name: peer })
      : t("trade.hint");

  return (
    <Window
      id="trade"
      title={t("trade.title", { name: peer })}
      width={780}
      height={500}
      initialPosition={{ x: 260, y: 60 }}
      onClose={() => run({ type: "leaveExchange" })}
      initialFocus="[data-trade-validate]"
      footer={
        <>
          <span
            className={styles.note}
            data-locked={locked || undefined}
            role="status"
          >
            {error ?? note}
          </span>
          <Button
            variant="secondary"
            onClick={() => run({ type: "leaveExchange" })}
          >
            {t("trade.cancel")}
          </Button>
          <Button
            data-trade-validate
            variant={ready.local ? "secondary" : "primary"}
            disabled={locked}
            onClick={() => run({ type: "toggleReady" })}
          >
            {ready.local ? t("trade.unvalidate") : t("trade.validate")}
          </Button>
        </>
      }
    >
      <div className={styles.root}>
        <section
          className={styles.col}
          data-ready={ready.local || undefined}
          data-testid="trade-mine"
          aria-label={t("trade.mine")}
        >
          <h3>
            {t("trade.you")}
            {ready.local && (
              <span className={styles.badge}>{t("trade.validated")}</span>
            )}
          </h3>
          {/* biome-ignore lint/a11y/useSemanticElements: la rejilla recibe soltados */}
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: toque táctil de «elegir y soltar»; el teclado usa el clic de cada objeto */}
          <div
            className={styles.grid}
            role="group"
            aria-label={t("trade.offerGrid")}
            data-over={overMine || undefined}
            data-target={targetMine || undefined}
            onClick={tapGrid(offerData, targetMine)}
            onDragOver={(event) => {
              if (!accepts(event)) return;
              event.preventDefault();
              setOverMine(true);
            }}
            onDragLeave={() => setOverMine(false)}
            onDrop={dropOnMine}
          >
            {Array.from({ length: cellCount(mine.length) }, (_, i) => {
              const entry = mine[i];
              if (entry === undefined) {
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: casilla vacía
                  <div key={`m${i}`} className={styles.cell}>
                    <ItemSlot />
                  </div>
                );
              }
              const { item, qty } = entry;
              return (
                <Tooltip
                  key={item.guid}
                  content={itemName(lang, item.templateId)}
                >
                  <span className={styles.cell}>
                    <ItemSlot
                      item={toSlotItem(item.templateId, qty, item.rarity.tier)}
                      dragData={`${OFFERED_PREFIX}${item.guid.toString(16)}`}
                      pickable
                      {...(touch
                        ? targetMine
                          ? { onDrop: offerData }
                          : {}
                        : { onClick: () => withdraw(item, qty) })}
                      onContextMenu={sheetOf(
                        item.templateId,
                        item.effects,
                        qty,
                      )}
                    />
                  </span>
                </Tooltip>
              );
            })}
          </div>
          <label className={styles.kamas}>
            <span>{t("trade.kamas")}</span>
            <input
              inputMode="numeric"
              aria-label={t("trade.kamasLabel")}
              value={draft ?? String(exchange.local.kamas)}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) =>
                setDraft(event.target.value.replace(/\D/g, ""))
              }
              onBlur={commitKamas}
              onKeyDown={(event) => {
                if (event.key === "Enter") commitKamas();
                if (event.key === "Escape") setDraft(null);
              }}
            />
          </label>
        </section>

        <section
          className={styles.col}
          data-ready={ready.distant || undefined}
          data-testid="trade-theirs"
          aria-label={t("trade.theirs", { name: peer })}
        >
          <h3>
            {peer}
            {ready.distant && (
              <span className={styles.badge}>{t("trade.validated")}</span>
            )}
          </h3>
          {/* biome-ignore lint/a11y/useSemanticElements: rejilla de solo lectura, no un conjunto de campos */}
          <div
            className={styles.grid}
            role="group"
            aria-label={t("trade.theirsGrid", { name: peer })}
          >
            {Array.from({ length: cellCount(theirs.length) }, (_, i) => {
              const entry = theirs[i];
              if (entry === undefined) {
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: casilla vacía
                  <div key={`d${i}`} className={styles.cell}>
                    <ItemSlot />
                  </div>
                );
              }
              const [guid, item] = entry;
              return (
                <Tooltip key={guid} content={itemName(lang, item.templateId)}>
                  <span className={styles.cell}>
                    <ItemSlot
                      item={toSlotItem(item.templateId, item.qty, item.rarity)}
                      onContextMenu={sheetOf(
                        item.templateId,
                        item.effects,
                        item.qty,
                      )}
                    />
                  </span>
                </Tooltip>
              );
            })}
          </div>
          <div className={styles.kamas}>
            <span>{t("trade.kamas")}</span>
            <b data-testid="trade-theirs-kamas">
              {formatNumber(exchange.distant.kamas)}
            </b>
          </div>
        </section>

        <section className={styles.col} aria-label={t("trade.bag")}>
          <h3>{t("trade.bag")}</h3>
          {/* biome-ignore lint/a11y/useSemanticElements: la rejilla recibe soltados */}
          {/* biome-ignore lint/a11y/useKeyWithClickEvents: toque táctil de «elegir y soltar»; el teclado usa el clic de cada objeto */}
          <div
            className={styles.grid}
            role="group"
            aria-label={t("trade.bagGrid")}
            data-over={overBag || undefined}
            data-target={targetBag || undefined}
            onClick={tapGrid(withdrawData, targetBag)}
            onDragOver={(event) => {
              if (!accepts(event)) return;
              event.preventDefault();
              setOverBag(true);
            }}
            onDragLeave={() => setOverBag(false)}
            onDrop={dropOnBag}
          >
            {bag.map(({ item, free }) => (
              <Tooltip
                key={item.guid}
                content={itemName(lang, item.templateId)}
              >
                <span className={styles.cell}>
                  <ItemSlot
                    item={toSlotItem(item.templateId, free, item.rarity.tier)}
                    dragData={item.guid.toString(16)}
                    pickable
                    {...(touch
                      ? targetBag
                        ? { onDrop: withdrawData }
                        : {}
                      : { onClick: () => offer(item, free) })}
                    onContextMenu={sheetOf(item.templateId, item.effects, free)}
                  />
                </span>
              </Tooltip>
            ))}
          </div>
        </section>
      </div>
      <Dialog
        open={quantity !== null}
        onCancel={() => setQuantity(null)}
        onConfirm={confirmQuantity}
        title={t(
          quantity?.kind === "withdraw"
            ? "trade.quantity.withdraw"
            : "trade.quantity.offer",
          {
            name:
              quantityItem === undefined
                ? ""
                : itemName(lang, quantityItem.templateId),
          },
        )}
        description={t(
          quantity?.kind === "withdraw"
            ? "trade.quantity.withdrawAsk"
            : "trade.quantity.offerAsk",
        )}
        confirmLabel={t(
          quantity?.kind === "withdraw" ? "trade.withdraw" : "trade.offer",
        )}
      >
        <NumberInput
          label={t("inventory.quantity.label")}
          value={amount}
          min={1}
          max={quantity?.max ?? 1}
          onValueChange={(value) => setAmount(value ?? 1)}
        />
      </Dialog>
    </Window>
  );
}
