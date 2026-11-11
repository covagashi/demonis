/**
 * Taller con cliente (sprint 48, H23). AS2 `graphics/gapi/ui/SecureCraft.as`: dos vistas que se
 * alternan con «Pago». En la de ingredientes, los de cada uno (el propio y el del otro), la casilla
 * del objeto creado y «Combinar»; en la de pago, «Pago» y «Prima si se consigue», con objetos y
 * kamas que solo pone el cliente (el artesano los ve), y «Aceptar». Los dos botones mandan `EK`:
 * con los dos listos el servidor fabrica, entrega el objeto al cliente y cobra (`CraftSecure.apply`).
 *
 * Presentacional: lee `state.exchange` (tipo 12 o 13 con `secureCraft`) y solo llama a `onIntent`
 * (`offerItem`, `withdrawOffer`, `payItem`, `payKamas`, `toggleReady`, `leaveExchange`) y a
 * `onWhisper`. La bolsa queda a la derecha; un clic en una pila la pone en la mesa o en la barra
 * de pago elegida, y un clic en la mesa o en la barra la quita.
 */

import type {
  ExchangeState,
  Intent,
  IntentResult,
  ItemInstance,
  LangData,
  SecureCraftState,
  SessionState,
} from "@dc/game-core";
import { rarityName, recipesForSkill } from "@dc/game-core";
import { type ReactElement, useMemo, useState } from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { ItemSlot, type ItemSlotItem } from "../../components/ItemSlot";
import { NumberInput } from "../../components/NumberInput";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { RecipesPane } from "../craft/RecipesPane";
import { itemName } from "../inventory/lookup";
import { showItemSheet } from "../item-sheet/store";
import { tradePeerName } from "../trade/TradeWindow";
import trade from "../trade/TradeWindow.module.css";
import styles from "./SecureCraftWindow.module.css";

export interface SecureCraftWindowProps {
  state: SessionState;
  /** `exchange` ya comprobado por el llamador: tipo 12 o 13, `open` y con `secureCraft`. */
  exchange: ExchangeState & { secureCraft: SecureCraftState };
  lang: LangData;
  /** Nombre de la habilidad (`lang.skills.SK[id].d`). */
  skillName: string;
  onIntent: (intent: Intent) => IntentResult;
  onWhisper: (name: string) => void;
  iconFor?: ((templateId: number) => string | null) | undefined;
}

type Target = "table" | 1 | 2;

interface QuantityRequest {
  target: Target;
  add: boolean;
  guid: number;
  max: number;
}

const GRID_CELLS = 10;

function cells(n: number, min: number): number {
  return Math.max(min, Math.ceil(n / 5) * 5);
}

export function SecureCraftWindow({
  state,
  exchange,
  lang,
  skillName,
  onIntent,
  onWhisper,
  iconFor,
}: SecureCraftWindowProps): ReactElement {
  const secure = exchange.secureCraft;
  const isClient = secure.role === "client";
  const peer = tradePeerName(state, exchange.peerId, lang);
  const [mode, setMode] = useState<"craft" | "pay">("craft");
  // Sprint 53 (H83): «Recetas» (`SecureCraft.as:284-289`), el libro de la habilidad del ECK13.
  const [recipesOpen, setRecipesOpen] = useState(false);
  const recipes = useMemo(
    () => recipesForSkill(secure.skillId, lang),
    [secure.skillId, lang],
  );
  const [bar, setBar] = useState<1 | 2>(1);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<QuantityRequest | null>(null);
  const [amount, setAmount] = useState(1);
  const [kamasDraft, setKamasDraft] = useState<{
    bar: 1 | 2;
    text: string;
  } | null>(null);

  const run = (intent: Intent): boolean => {
    const result = onIntent(intent);
    setError(result.ok ? null : t("secureCraft.error"));
    return result.ok;
  };

  const slot = (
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

  const items = state.inventory.items;
  const used = (guid: number): number =>
    (exchange.local.items.get(guid)?.qty ?? 0) +
    (secure.pay.items.get(guid)?.qty ?? 0) +
    (secure.payIfSuccess.items.get(guid)?.qty ?? 0);
  const bag = [...items.values()]
    .filter((i) => i.position === -1)
    .map((item) => ({ item, free: item.quantity - used(item.guid) }))
    .filter((e) => e.free > 0);

  const send = (target: Target, add: boolean, guid: number, qty: number) => {
    if (target === "table") {
      run({ type: add ? "offerItem" : "withdrawOffer", guid, quantity: qty });
    } else {
      run({ type: "payItem", bar: target, add, guid, quantity: qty });
    }
  };
  const move = (target: Target, add: boolean, guid: number, max: number) => {
    if (max > 1) {
      setAmount(add ? 1 : max);
      setQuantity({ target, add, guid, max });
    } else send(target, add, guid, 1);
  };
  const tableCount = exchange.local.items.size + exchange.distant.items.size;
  const fromBag = (item: ItemInstance, free: number): void => {
    if (mode === "craft") {
      // AS2 `canDropInGarbage`: no más pilas propias que casillas.
      if (
        !exchange.local.items.has(item.guid) &&
        exchange.local.items.size >= secure.slots
      ) {
        setError(t("secureCraft.slots", { slots: secure.slots }));
        return;
      }
      move("table", true, item.guid, free);
    } else if (isClient) move(bar, true, item.guid, free);
  };

  const combine = (): void => {
    if (tableCount === 0) return;
    if (tableCount > secure.slots) {
      setError(t("secureCraft.slots", { slots: secure.slots }));
      return;
    }
    run({ type: "toggleReady" });
  };

  const commitKamas = (): void => {
    if (kamasDraft === null) return;
    const wanted = Math.max(
      0,
      Math.min(state.inventory.kamas, Math.trunc(Number(kamasDraft.text) || 0)),
    );
    const current =
      kamasDraft.bar === 1 ? secure.pay.kamas : secure.payIfSuccess.kamas;
    setKamasDraft(null);
    if (wanted !== current) {
      run({ type: "payKamas", bar: kamasDraft.bar, kamas: wanted });
    }
  };

  const { ready } = exchange;
  const result = secure.result;
  const resultText =
    result === null
      ? null
      : result.ok
        ? t(isClient ? "secureCraft.result.by" : "secureCraft.result.target", {
            name: result.peer ?? peer,
            item:
              result.templateId === null
                ? ""
                : itemName(lang, result.templateId),
          })
        : t(
            result.reason === "failed"
              ? "secureCraft.result.failed"
              : "secureCraft.result.invalid",
          );

  const grid = (
    entries: readonly {
      key: number;
      item: ItemSlotItem;
      name: string;
      onClick?: () => void;
      templateId?: number;
    }[],
    label: string,
    min = GRID_CELLS,
  ): ReactElement => (
    // biome-ignore lint/a11y/useSemanticElements: rejilla de casillas, no un conjunto de campos
    <div className={trade.grid} role="group" aria-label={label}>
      {Array.from({ length: cells(entries.length, min) }, (_, i) => {
        const entry = entries[i];
        if (entry === undefined) {
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: casilla vacía
            <div key={`e${i}`} className={trade.cell}>
              <ItemSlot />
            </div>
          );
        }
        return (
          <Tooltip key={entry.key} content={entry.name}>
            <span className={trade.cell}>
              <ItemSlot
                item={entry.item}
                {...(entry.onClick === undefined
                  ? {}
                  : { onClick: entry.onClick })}
                {...(entry.templateId === undefined
                  ? {}
                  : {
                      onContextMenu: (event: { preventDefault(): void }) => {
                        event.preventDefault();
                        showItemSheet({
                          templateId: entry.templateId as number,
                        });
                      },
                    })}
              />
            </span>
          </Tooltip>
        );
      })}
    </div>
  );

  const mine = [...exchange.local.items].flatMap(([guid, offered]) => {
    const item = items.get(guid);
    if (item === undefined) return [];
    return [
      {
        key: guid,
        templateId: item.templateId,
        name: itemName(lang, item.templateId),
        item: slot(item.templateId, offered.qty, item.rarity.tier),
        onClick: () => move("table", false, guid, offered.qty),
      },
    ];
  });
  const theirs = [...exchange.distant.items].map(([guid, d]) => ({
    key: guid,
    templateId: d.templateId,
    name: itemName(lang, d.templateId),
    item: slot(d.templateId, d.qty, d.rarity),
  }));
  const payEntries = (which: 1 | 2) =>
    [...(which === 1 ? secure.pay : secure.payIfSuccess).items].flatMap(
      ([guid, p]) => {
        const templateId = p.templateId ?? items.get(guid)?.templateId;
        if (templateId === undefined) return [];
        return [
          {
            key: guid,
            name: itemName(lang, templateId),
            item: slot(templateId, p.qty, null),
            ...(isClient
              ? { onClick: () => move(which, false, guid, p.qty) }
              : {}),
          },
        ];
      },
    );

  const payColumn = (which: 1 | 2): ReactElement => {
    const kamas = which === 1 ? secure.pay.kamas : secure.payIfSuccess.kamas;
    const title = t(
      which === 1 ? "secureCraft.pay" : "secureCraft.payIfSuccess",
    );
    return (
      // biome-ignore lint/a11y/noStaticElementInteractions: el clic solo elige la barra
      // biome-ignore lint/a11y/useKeyWithClickEvents: la barra también se elige con su botón
      <section
        className={trade.col}
        data-selected={(isClient && bar === which) || undefined}
        data-testid={`secure-pay-${which}`}
        aria-label={title}
        onClick={() => setBar(which)}
      >
        <h3>{title}</h3>
        {grid(payEntries(which), title, 5)}
        <div className={trade.kamas}>
          <span>{t("trade.kamas")}</span>
          {isClient ? (
            <input
              inputMode="numeric"
              aria-label={t("secureCraft.kamasLabel", { bar: title })}
              value={
                kamasDraft?.bar === which ? kamasDraft.text : String(kamas)
              }
              onFocus={(event) => {
                setBar(which);
                event.currentTarget.select();
              }}
              onChange={(event) =>
                setKamasDraft({
                  bar: which,
                  text: event.target.value.replace(/\D/g, ""),
                })
              }
              onBlur={commitKamas}
              onKeyDown={(event) => {
                if (event.key === "Enter") commitKamas();
                if (event.key === "Escape") setKamasDraft(null);
              }}
            />
          ) : (
            <b data-testid={`secure-pay-${which}-kamas`}>
              {formatNumber(kamas)}
            </b>
          )}
        </div>
      </section>
    );
  };

  const quantityItem = quantity === null ? undefined : items.get(quantity.guid);
  const coop = secure.coop;

  return (
    <>
      <Window
        id="secure-craft"
        title={t(
          isClient ? "secureCraft.title.client" : "secureCraft.title.artisan",
          {
            name: peer,
          },
        )}
        width={820}
        height={520}
        initialPosition={{ x: 240, y: 60 }}
        onClose={() => run({ type: "leaveExchange" })}
        footer={
          <>
            <span className={trade.note} role="status">
              {error ??
                (ready.local && !ready.distant
                  ? t("trade.waitingPeer", { name: peer })
                  : t("secureCraft.notice"))}
            </span>
            <Button variant="ghost" onClick={() => onWhisper(peer)}>
              {t("secureCraft.whisper")}
            </Button>
            <Button variant="ghost" onClick={() => setRecipesOpen((v) => !v)}>
              {t("secureCraft.recipes")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setError(null);
                setMode(mode === "craft" ? "pay" : "craft");
              }}
            >
              {t(
                mode === "craft" ? "secureCraft.toPay" : "secureCraft.toCraft",
              )}
            </Button>
            <Button
              variant="secondary"
              onClick={() => run({ type: "leaveExchange" })}
            >
              {t("trade.cancel")}
            </Button>
            <Button
              data-secure-validate
              variant={ready.local ? "secondary" : "primary"}
              disabled={mode === "craft" && tableCount === 0}
              onClick={
                mode === "craft" ? combine : () => run({ type: "toggleReady" })
              }
            >
              {ready.local
                ? t("trade.unvalidate")
                : t(
                    mode === "craft"
                      ? "secureCraft.combine"
                      : "secureCraft.accept",
                  )}
            </Button>
          </>
        }
      >
        <div className={styles.root}>
          <p className={styles.skill}>
            {t("secureCraft.skill", { skill: skillName })} ·{" "}
            {t("secureCraft.slotsInfo", {
              used: tableCount,
              slots: secure.slots,
            })}
          </p>
          <div className={styles.columns}>
            {mode === "craft" ? (
              <>
                <section
                  className={trade.col}
                  data-ready={ready.local || undefined}
                  data-testid="secure-mine"
                  aria-label={t("secureCraft.mine")}
                >
                  <h3>
                    {t("secureCraft.mine")}
                    {ready.local && (
                      <span className={trade.badge}>
                        {t("trade.validated")}
                      </span>
                    )}
                  </h3>
                  {grid(mine, t("secureCraft.mine"))}
                </section>
                <section
                  className={trade.col}
                  data-ready={ready.distant || undefined}
                  data-testid="secure-theirs"
                  aria-label={t("secureCraft.theirs", { name: peer })}
                >
                  <h3>
                    {t("secureCraft.theirs", { name: peer })}
                    {ready.distant && (
                      <span className={trade.badge}>
                        {t("trade.validated")}
                      </span>
                    )}
                  </h3>
                  {grid(theirs, t("secureCraft.theirs", { name: peer }))}
                  <div className={styles.result} data-testid="secure-result">
                    <span className={styles.resultLabel}>
                      {t("secureCraft.crafted")}
                    </span>
                    <ItemSlot
                      {...(coop === null
                        ? {}
                        : { item: slot(coop.templateId, coop.quantity, null) })}
                    />
                    {resultText !== null && (
                      <small data-ok={result?.ok || undefined}>
                        {resultText}
                      </small>
                    )}
                  </div>
                </section>
              </>
            ) : (
              <>
                {payColumn(1)}
                {payColumn(2)}
              </>
            )}
            <section className={trade.col} aria-label={t("trade.bag")}>
              <h3>{t("trade.bag")}</h3>
              {/* biome-ignore lint/a11y/useSemanticElements: rejilla de la bolsa */}
              <div
                className={trade.grid}
                role="group"
                aria-label={t("trade.bagGrid")}
              >
                {bag.map(({ item, free }) => (
                  <Tooltip
                    key={item.guid}
                    content={itemName(lang, item.templateId)}
                  >
                    <span className={trade.cell}>
                      <ItemSlot
                        item={slot(item.templateId, free, item.rarity.tier)}
                        disabled={mode === "pay" && !isClient}
                        onClick={() => fromBag(item, free)}
                        onContextMenu={(event) => {
                          event.preventDefault();
                          showItemSheet({
                            templateId: item.templateId,
                            effects: item.effects,
                            quantity: item.quantity,
                            rarity: item.rarity.tier,
                          });
                        }}
                      />
                    </span>
                  </Tooltip>
                ))}
              </div>
            </section>
          </div>
        </div>
        <Dialog
          open={quantity !== null}
          onCancel={() => setQuantity(null)}
          onConfirm={() => {
            if (quantity !== null) {
              send(
                quantity.target,
                quantity.add,
                quantity.guid,
                Math.min(Math.max(1, amount), quantity.max),
              );
            }
            setQuantity(null);
          }}
          title={
            quantityItem === undefined
              ? ""
              : itemName(lang, quantityItem.templateId)
          }
          description={t(
            quantity?.add === false
              ? "trade.quantity.withdrawAsk"
              : "trade.quantity.offerAsk",
          )}
          confirmLabel={t(
            quantity?.add === false ? "trade.withdraw" : "trade.offer",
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
      {recipesOpen && (
        <Window
          id="secure-craft-recipes"
          title={t("secureCraft.recipes")}
          width={420}
          height={420}
          initialPosition={{ x: 1080, y: 60 }}
          onClose={() => setRecipesOpen(false)}
        >
          <RecipesPane
            recipes={recipes}
            lang={lang}
            iconFor={iconFor}
            onPick={(recipe) => showItemSheet({ templateId: recipe.resultId })}
          />
        </Window>
      )}
    </>
  );
}
