/**
 * Ventana Gladiatrool de Demonis (sprint 29 T10; D §3.11; `feature/gladiatrool/GladiaProtocol.java`
 * y `GladiaRuntime.java:528-545`, relativas a `02-game/src/`). Ventana de 900×640 con la cartera
 * (56), pestañas de 140×36 («Mi partida», «Tienda» solo en la fase SHOP, «Misiones» y
 * «Recompensas» solo junto a Gladiatroc) y los estados de la tarea: sin vista (esqueleto),
 * normal, esperando confirmación (velo; a los 15 s, botón que pide `YGA|view`), error (banda en
 * `--c-danger` con el `cs` del servidor o el `timeout` local), deshabilitado en combate y no
 * disponible (nivel o clase).
 *
 * Presentacional: recibe `selectGladiatrool(state)` y las resoluciones del lang que pone el host;
 * todas las acciones salen por `onIntent` (`gladiaAction`, `gladiaView`, `gladiaExit`).
 */

import {
  GLADIATROOL_MIN_LEVEL,
  type GladiatroolSelection,
  type Intent,
  type IntentResult,
  isGladiaRunActive,
} from "@dc/game-core";
import { type ReactElement, type ReactNode, useEffect, useState } from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Window } from "../../components/Window";
import { formatNumber, toRoman } from "../../format";
import { t } from "../../i18n";
import styles from "./GladiatroolWindow.module.css";
import {
  buySlot,
  DEFAULT_RESOLVERS,
  GLADIA_ROOMS,
  type GladiaKind,
  type GladiaOffer,
  type GladiaQuest,
  type GladiaRun,
  type GladiaTonic,
  type GladiatroolResolvers,
  type GladiaView,
  mergeCandidates,
  PASSIVE_SLOT,
  resaleOf,
  slotLabel,
  TONIC_SLOTS,
  tonicAt,
  tonicEffects,
  tonicGrade,
  tonicName,
} from "./model";

/** Espera sin `YGS` tras la que el velo ofrece consultar de nuevo. */
export const GLADIA_AWAIT_LATE_MS = 15_000;
/** Ofertas por página de la tienda (rejilla de 2 columnas y 3 filas). */
export const GLADIA_SHOP_PAGE = 6;

export interface GladiatroolWindowProps {
  /** `selectGladiatrool(state)` de la sesión activa. */
  gladia: GladiatroolSelection;
  /** Nombres e iconos del lang y de los catálogos; lo que falte sale con su texto por defecto. */
  resolvers?: Partial<GladiatroolResolvers>;
  /** Reloj de la sesión (el de `awaiting.sentAt`); por defecto `Date.now`. */
  now?: () => number;
  onIntent: (intent: Intent) => IntentResult;
  onClose: () => void;
  initialPosition?: { x: number; y: number };
}

type TabId = "run" | "shop" | "quests" | "rewards";

const PHASE_KEYS = new Set([
  "READY",
  "FIGHT",
  "SHOP",
  "COMPLETE",
  "LOST",
  "ABANDONED",
  "EXITED",
]);

export function phaseLabel(phase: string): string {
  return PHASE_KEYS.has(phase) ? t(`panels.gladiatrool.phase.${phase}`) : phase;
}

const dateFormat = new Intl.DateTimeFormat("es-ES", {
  dateStyle: "short",
  timeStyle: "short",
});

/** Acciones de la ventana, ya atadas a `onIntent` y al estado inactivo. */
interface Actions {
  disabled: boolean;
  act: (action: string, arg?: string, slot?: number) => void;
  exit: () => void;
  resolve: GladiatroolResolvers;
}

/* ------------------------------------------------------------------ cartera */

function Wallet({
  view,
  resolve,
}: {
  view: GladiaView | null;
  resolve: GladiatroolResolvers;
}): ReactElement {
  if (view === null) {
    return (
      <div className={styles.wallet} data-part="wallet" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={styles.skeletonFigure} />
        ))}
      </div>
    );
  }
  const run = view.run ?? null;
  const figure = (part: string, label: string, value: ReactNode) => (
    <div className={styles.figure} data-part={part}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
  return (
    <header className={styles.wallet} data-part="wallet">
      {figure(
        "gladiatons",
        t("panels.gladiatrool.wallet.gladiatons"),
        formatNumber(view.gladiatons),
      )}
      {figure(
        "medals",
        t("panels.gladiatrool.wallet.medals"),
        formatNumber(view.medals),
      )}
      {figure(
        "valiant",
        t("panels.gladiatrool.wallet.valiant"),
        formatNumber(view.valiant),
      )}
      {run !== null &&
        figure(
          "coins",
          t("panels.gladiatrool.wallet.coins"),
          <>
            {formatNumber(run.coins)}
            {run.unconfirmedGains > 0 && (
              <small className={styles.pending} data-part="unconfirmed">
                {t("panels.gladiatrool.wallet.unconfirmed", {
                  gains: formatNumber(run.unconfirmedGains),
                })}
              </small>
            )}
          </>,
        )}
      <div className={styles.walletSide}>
        <span data-part="incarnation">
          {view.incarnation === null
            ? t("panels.gladiatrool.wallet.noIncarnation")
            : t("panels.gladiatrool.wallet.incarnation", {
                name: resolve.className(view.incarnation),
              })}
        </span>
        <span data-part="entries">
          {t("panels.gladiatrool.wallet.entries", { n: view.entries })}
        </span>
        {/* H69: Karnage desbloqueado y montura Bouftou de medallas Valerosas (`YGS`, `GladiaProtocol.java:29,37`; `GladiaRewards.java:151`). */}
        <span data-part="karnage">
          {t(
            view.karnage
              ? "panels.gladiatrool.wallet.karnageOn"
              : "panels.gladiatrool.wallet.karnageOff",
          )}
        </span>
        {view.bouftea && (
          <span data-part="bouftea">
            {t("panels.gladiatrool.wallet.valiantClosed")}
          </span>
        )}
      </div>
    </header>
  );
}

/* --------------------------------------------------------------- mi partida */

function SlotCard({
  view,
  run,
  slot,
}: {
  view: GladiaView;
  run: GladiaRun;
  slot: number;
}): ReactElement {
  const tonic = tonicAt(run, slot);
  const resale = resaleOf(view, slot);
  return (
    <article
      className={styles.slotCard}
      data-slot={slot}
      data-empty={tonic === null || undefined}
      aria-label={slotLabel(slot)}
    >
      <span className={styles.slotLabel}>{slotLabel(slot)}</span>
      {tonic === null ? (
        <span className={styles.muted}>
          {t("panels.gladiatrool.slot.empty")}
        </span>
      ) : (
        <>
          <b className={styles.tonicName}>{tonicName(tonic)}</b>
          <span className={styles.muted}>
            {t(`panels.gladiatrool.grade.${tonic.grade}`)}
          </span>
          <span className={styles.muted}>
            {t("panels.gladiatrool.tonic.tier", {
              tier: toRoman(Math.max(1, tonic.tier)),
            })}
          </span>
          <span className={styles.resale} data-part="resale">
            {resale === null
              ? t("panels.gladiatrool.slot.noResale")
              : t("panels.gladiatrool.slot.resale", {
                  price: formatNumber(resale),
                })}
          </span>
        </>
      )}
    </article>
  );
}

function RunTab({
  view,
  actions,
}: {
  view: GladiaView;
  actions: Actions;
}): ReactElement {
  const [confirmExit, setConfirmExit] = useState(false);
  const run = view.run ?? null;
  const { disabled, act, resolve } = actions;
  const active = isGladiaRunActive(run);
  const start = (
    <div className={styles.startCard} data-part="start">
      <p>
        {run === null
          ? t("panels.gladiatrool.run.none")
          : t("panels.gladiatrool.run.over", {
              phase: phaseLabel(run.phase),
            })}
      </p>
      <Button
        variant="primary"
        size="l"
        disabled={disabled || !view.canStart}
        onClick={() => act("start")}
      >
        {t("panels.gladiatrool.run.start")}
      </Button>
      {!view.canStart && (
        <span className={styles.muted} data-part="start-reason">
          {view.incarnation === null
            ? t("panels.gladiatrool.run.needIncarnation")
            : t("panels.gladiatrool.run.cannotStart")}
        </span>
      )}
    </div>
  );
  if (run === null) return <div className={styles.runTab}>{start}</div>;
  const spells = Object.entries(run.spells).sort(
    ([a], [b]) => Number(a) - Number(b),
  );
  return (
    <div className={styles.runTab}>
      <div className={styles.runHead}>
        <b data-part="room">
          {t("panels.gladiatrool.run.room", {
            room: run.room,
            rooms: GLADIA_ROOMS,
          })}
        </b>
        <span className={styles.phase} data-part="phase" data-phase={run.phase}>
          {phaseLabel(run.phase)}
        </span>
        <div className={styles.runButtons}>
          {run.phase === "SHOP" && (
            <Button
              variant="primary"
              disabled={disabled}
              onClick={() => act("next")}
            >
              {t("panels.gladiatrool.run.next")}
            </Button>
          )}
          {active && (
            <Button
              variant="danger"
              disabled={disabled || run.phase === "FIGHT"}
              onClick={() => setConfirmExit(true)}
            >
              {t("panels.gladiatrool.run.exit")}
            </Button>
          )}
        </div>
      </div>
      {!active && start}
      <div className={styles.slotRow}>
        {TONIC_SLOTS.map((slot) => (
          <SlotCard key={slot} view={view} run={run} slot={slot} />
        ))}
        <SlotCard view={view} run={run} slot={PASSIVE_SLOT} />
      </div>
      <h3 className={styles.sectionTitle}>
        {t("panels.gladiatrool.run.spells", { n: spells.length })}
      </h3>
      <ul
        className={styles.spells}
        aria-label={t("panels.gladiatrool.run.spellsList")}
      >
        {spells.map(([id, info]) => (
          <li key={id} className={styles.spell} data-spell={id}>
            <span className={styles.spellIcon} aria-hidden="true">
              {resolve.spellIcon(Number(id))}
            </span>
            <span className={styles.spellText}>
              <b>{resolve.spellName(Number(id))}</b>
              <span className={styles.muted}>
                {t("panels.gladiatrool.run.spellTier", {
                  tier: toRoman(Math.max(1, info.tier)),
                })}
                {info.bestElement &&
                  ` · ${t("panels.gladiatrool.run.bestElement")}`}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <Dialog
        open={confirmExit}
        tone="danger"
        title={t("panels.gladiatrool.run.exitTitle")}
        description={t("panels.gladiatrool.run.exitText")}
        confirmLabel={t("panels.gladiatrool.run.exit")}
        confirmDisabled={disabled}
        onCancel={() => setConfirmExit(false)}
        onConfirm={() => {
          setConfirmExit(false);
          actions.exit();
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------- tienda */

const KINDS: readonly GladiaKind[] = ["STAT", "SPELL", "PASSIVE"];

function OfferCard({
  offer,
  run,
  actions,
  onBuy,
}: {
  offer: GladiaOffer;
  run: GladiaRun;
  actions: Actions;
  onBuy: (offer: GladiaOffer) => void;
}): ReactElement {
  const { tonic } = offer;
  const poor = run.coins < offer.price;
  const status = offer.bought
    ? t("panels.gladiatrool.shop.bought")
    : !offer.available
      ? offer.unavailableReason || t("panels.gladiatrool.shop.unavailable")
      : poor
        ? t("panels.gladiatrool.shop.poor")
        : null;
  return (
    <article
      className={styles.offer}
      data-offer={offer.id}
      data-bought={offer.bought || undefined}
      aria-label={tonicName(tonic)}
    >
      <header className={styles.offerHead}>
        <b className={styles.tonicName}>{tonicName(tonic)}</b>
        <span className={styles.muted}>{tonicGrade(tonic)}</span>
      </header>
      <ul className={styles.effects}>
        {tonicEffects(tonic, actions.resolve).map((line, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: líneas fijas del tónico
          <li key={i}>{line}</li>
        ))}
      </ul>
      <footer className={styles.offerFoot}>
        <span className={styles.price} data-part="price">
          {t("panels.gladiatrool.shop.price", {
            price: formatNumber(offer.price),
          })}
        </span>
        {status !== null && (
          <span className={styles.offerStatus}>{status}</span>
        )}
        <Button
          variant="primary"
          size="s"
          disabled={
            actions.disabled || offer.bought || !offer.available || poor
          }
          onClick={() => onBuy(offer)}
        >
          {t("panels.gladiatrool.shop.buy")}
        </Button>
      </footer>
    </article>
  );
}

function SlotPicker({
  run,
  view,
  slots,
  picked,
  onPick,
}: {
  run: GladiaRun;
  view: GladiaView;
  slots: readonly number[];
  picked: number | null;
  onPick: (slot: number) => void;
}): ReactElement {
  return (
    <div className={styles.picker}>
      {slots.map((slot) => {
        const tonic = tonicAt(run, slot);
        const resale = resaleOf(view, slot);
        return (
          <button
            key={slot}
            type="button"
            aria-pressed={picked === slot}
            className={styles.pick}
            data-slot={slot}
            onClick={() => onPick(slot)}
          >
            <b>{slotLabel(slot)}</b>
            <span>
              {tonic === null
                ? t("panels.gladiatrool.slot.empty")
                : `${tonicName(tonic)} · ${tonicGrade(tonic)}`}
            </span>
            {resale !== null && (
              <span className={styles.muted}>
                {t("panels.gladiatrool.slot.resale", {
                  price: formatNumber(resale),
                })}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function ShopTab({
  view,
  run,
  actions,
}: {
  view: GladiaView;
  run: GladiaRun;
  actions: Actions;
}): ReactElement {
  const { disabled, act } = actions;
  const [kind, setKind] = useState<GladiaKind>("STAT");
  const [page, setPage] = useState(0);
  const [replace, setReplace] = useState<{
    offer: GladiaOffer;
    slot: number | null;
  } | null>(null);
  const [merge, setMerge] = useState<{
    slot: number;
    other: number | null;
  } | null>(null);
  const offers = run.shop.filter((o) => o.tonic.kind === kind);
  const pages = Math.max(1, Math.ceil(offers.length / GLADIA_SHOP_PAGE));
  const current = Math.min(page, pages - 1);
  const shown = offers.slice(
    current * GLADIA_SHOP_PAGE,
    (current + 1) * GLADIA_SHOP_PAGE,
  );
  const reroll = view.actions.reroll;
  const buy = (offer: GladiaOffer): void => {
    const slot = buySlot(run, offer.tonic);
    if (slot === null) setReplace({ offer, slot: null });
    else act("buy", offer.id, slot);
  };
  const replaceSlots =
    replace?.offer.tonic.kind === "PASSIVE" ? [PASSIVE_SLOT] : TONIC_SLOTS;
  return (
    <div className={styles.shopTab}>
      <div className={styles.shopMain}>
        <div
          className={styles.subtabs}
          role="tablist"
          aria-label={t("panels.gladiatrool.shop.kinds")}
        >
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={k === kind}
              aria-disabled={disabled || undefined}
              className={styles.subtab}
              data-kind={k}
              onClick={() => {
                if (disabled) return;
                setKind(k);
                setPage(0);
              }}
            >
              {t(`panels.gladiatrool.shop.kind.${k}`, {
                n: run.shop.filter((o) => o.tonic.kind === k).length,
              })}
            </button>
          ))}
        </div>
        <div className={styles.offers} data-part="offers">
          {shown.length === 0 ? (
            <p className={styles.emptyOffers}>
              {t("panels.gladiatrool.shop.empty")}
            </p>
          ) : (
            shown.map((offer) => (
              <OfferCard
                key={offer.id}
                offer={offer}
                run={run}
                actions={actions}
                onBuy={buy}
              />
            ))
          )}
        </div>
        <div className={styles.pager}>
          <Button
            variant="ghost"
            size="s"
            disabled={disabled || current === 0}
            onClick={() => setPage(current - 1)}
          >
            {t("panels.gladiatrool.shop.prev")}
          </Button>
          <span data-part="page">
            {t("panels.gladiatrool.shop.page", {
              page: current + 1,
              pages,
            })}
          </span>
          <Button
            variant="ghost"
            size="s"
            disabled={disabled || current >= pages - 1}
            onClick={() => setPage(current + 1)}
          >
            {t("panels.gladiatrool.shop.next")}
          </Button>
        </div>
      </div>
      <aside className={styles.shopSide}>
        <Button
          variant="secondary"
          block
          disabled={disabled || reroll === null || run.coins < reroll}
          onClick={() => act("reroll")}
        >
          {reroll === null
            ? t("panels.gladiatrool.shop.rerollNone")
            : t("panels.gladiatrool.shop.reroll", {
                price: formatNumber(reroll),
              })}
        </Button>
        <h3 className={styles.sectionTitle}>
          {t("panels.gladiatrool.shop.yours")}
        </h3>
        <ul className={styles.ownList}>
          {[...TONIC_SLOTS, PASSIVE_SLOT].map((slot) => {
            const tonic = tonicAt(run, slot);
            const resale = resaleOf(view, slot);
            const candidates =
              slot === PASSIVE_SLOT ? [] : mergeCandidates(run, slot);
            return (
              <li key={slot} className={styles.own} data-slot={slot}>
                <span className={styles.ownText}>
                  <b>{slotLabel(slot)}</b>
                  <span className={styles.muted}>
                    {tonic === null
                      ? t("panels.gladiatrool.slot.empty")
                      : `${tonicName(tonic)} ${toRoman(Math.max(1, tonic.tier))}`}
                  </span>
                </span>
                <span className={styles.ownButtons}>
                  <Button
                    size="s"
                    variant="secondary"
                    disabled={disabled || tonic === null || resale === null}
                    aria-label={t("panels.gladiatrool.shop.sellSlot", {
                      slot: slotLabel(slot),
                    })}
                    onClick={() => act("sell", "", slot)}
                  >
                    {resale === null || tonic === null
                      ? t("panels.gladiatrool.shop.sell")
                      : t("panels.gladiatrool.shop.sellFor", {
                          price: formatNumber(resale),
                        })}
                  </Button>
                  {slot !== PASSIVE_SLOT && (
                    <Button
                      size="s"
                      variant="ghost"
                      disabled={disabled || candidates.length === 0}
                      aria-label={t("panels.gladiatrool.shop.mergeSlot", {
                        slot: slotLabel(slot),
                      })}
                      onClick={() =>
                        setMerge({
                          slot,
                          other:
                            candidates.length === 1
                              ? (candidates[0] ?? null)
                              : null,
                        })
                      }
                    >
                      {t("panels.gladiatrool.shop.merge")}
                    </Button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </aside>
      <Dialog
        open={replace !== null}
        width={460}
        title={t("panels.gladiatrool.replace.title")}
        description={
          replace === null
            ? undefined
            : t("panels.gladiatrool.replace.text", {
                name: tonicName(replace.offer.tonic),
              })
        }
        confirmLabel={t("panels.gladiatrool.replace.confirm")}
        confirmDisabled={disabled || replace?.slot == null}
        onCancel={() => setReplace(null)}
        onConfirm={() => {
          if (replace === null || replace.slot === null) return;
          act("replace", replace.offer.id, replace.slot);
          setReplace(null);
        }}
      >
        {replace !== null && (
          <SlotPicker
            run={run}
            view={view}
            slots={replaceSlots}
            picked={replace.slot}
            onPick={(slot) => setReplace({ ...replace, slot })}
          />
        )}
      </Dialog>
      <Dialog
        open={merge !== null}
        width={460}
        title={t("panels.gladiatrool.merge.title", {
          slot: merge === null ? "" : slotLabel(merge.slot),
        })}
        description={t("panels.gladiatrool.merge.text")}
        confirmLabel={t("panels.gladiatrool.merge.confirm")}
        confirmDisabled={disabled || merge?.other == null}
        onCancel={() => setMerge(null)}
        onConfirm={() => {
          if (merge === null || merge.other === null) return;
          act("merge", String(merge.other), merge.slot);
          setMerge(null);
        }}
      >
        {merge !== null && (
          <SlotPicker
            run={run}
            view={view}
            slots={mergeCandidates(run, merge.slot)}
            picked={merge.other}
            onPick={(other) => setMerge({ ...merge, other })}
          />
        )}
      </Dialog>
    </div>
  );
}

/* ----------------------------------------------------------------- misiones */

const QUEST_IDS = ["marathon", "twelve", "sacheur"] as const;

function objectiveText(
  quest: GladiaQuest,
  objective: string,
  resolve: GladiatroolResolvers,
): string {
  const [type, raw] = objective.split(":");
  const id = Number(raw);
  if (type === "incarnation" && Number.isInteger(id)) {
    return t("panels.gladiatrool.quests.incarnation", {
      name: resolve.className(id),
    });
  }
  if (type === "monster" && Number.isInteger(id)) {
    const count = quest.counts[String(id)] ?? 0;
    const quota = quest.quotas[String(id)] ?? 0;
    return t("panels.gladiatrool.quests.monster", {
      name:
        resolve.monsterName(id) ??
        t("panels.gladiatrool.quests.monsterFallback", { id }),
      count: formatNumber(count),
      quota: formatNumber(quota),
    });
  }
  return objective;
}

function QuestsTab({
  view,
  resolve,
}: {
  view: GladiaView;
  resolve: GladiatroolResolvers;
}): ReactElement {
  return (
    <div className={styles.quests}>
      {QUEST_IDS.map((id) => {
        const quest = view.quests.find((q) => q.id === id) ?? null;
        const done = quest?.completed ?? [];
        return (
          <section
            key={id}
            className={styles.questCard}
            data-quest={id}
            aria-label={t(`panels.gladiatrool.quests.${id}`)}
          >
            <header className={styles.questHead}>
              <h3>{t(`panels.gladiatrool.quests.${id}`)}</h3>
              <span
                className={styles.phase}
                data-active={quest?.active || undefined}
              >
                {quest === null
                  ? t("panels.gladiatrool.quests.notAccepted")
                  : quest.active
                    ? t("panels.gladiatrool.quests.active")
                    : t("panels.gladiatrool.quests.closed")}
              </span>
            </header>
            {quest === null ? (
              <p className={styles.muted}>
                {t(`panels.gladiatrool.quests.${id}.hint`)}
              </p>
            ) : (
              <>
                <ul className={styles.objectives}>
                  {quest.objectives.map((objective) => (
                    <li
                      key={objective}
                      data-done={done.includes(objective) || undefined}
                    >
                      {objectiveText(quest, objective, resolve)}
                    </li>
                  ))}
                </ul>
                <span className={styles.muted} data-part="progress">
                  {t("panels.gladiatrool.quests.progress", {
                    done: done.length,
                    total: quest.objectives.length,
                  })}
                </span>
                {quest.expiresAt > 0 && (
                  <span className={styles.muted} data-part="expires">
                    {t("panels.gladiatrool.quests.expires", {
                      date: dateFormat.format(new Date(quest.expiresAt)),
                    })}
                  </span>
                )}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------- recompensas */

interface RewardRow {
  key: string;
  template: number;
  name: string;
  price: number;
  enabled: boolean;
  reason: string;
  balance: number;
  currency: string;
  action: "reward" | "wallet";
}

function RewardList({
  title,
  rows,
  actions,
  part,
}: {
  title: string;
  rows: readonly RewardRow[];
  actions: Actions;
  part: string;
}): ReactElement {
  const { resolve, disabled, act } = actions;
  return (
    <section className={styles.rewardList} data-part={part} aria-label={title}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      {rows.length === 0 ? (
        <p className={styles.muted}>{t("panels.gladiatrool.rewards.empty")}</p>
      ) : (
        <ul>
          {rows.map((row) => {
            const icon = resolve.itemIcon(row.template);
            const poor = row.balance < row.price;
            return (
              <li key={row.key} className={styles.reward} data-reward={row.key}>
                <span className={styles.rewardIcon} aria-hidden="true">
                  {icon !== null && <img src={icon} alt="" />}
                </span>
                <span className={styles.rewardText}>
                  <b>{resolve.itemName(row.template) ?? row.name}</b>
                  <span className={styles.muted}>
                    {t("panels.gladiatrool.rewards.price", {
                      price: formatNumber(row.price),
                      currency: row.currency,
                    })}
                  </span>
                  {!row.enabled && row.reason !== "" && (
                    <span className={styles.reason}>{row.reason}</span>
                  )}
                </span>
                <Button
                  size="s"
                  variant="primary"
                  disabled={disabled || !row.enabled || poor}
                  onClick={() => act(row.action, row.key)}
                >
                  {t("panels.gladiatrool.rewards.claim")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function RewardsTab({
  view,
  actions,
}: {
  view: GladiaView;
  actions: Actions;
}): ReactElement {
  const valiant: RewardRow[] = view.rewards.map((r) => ({
    key: r.key,
    template: r.template,
    name: r.name,
    price: r.price,
    enabled: r.enabled,
    reason: r.reason,
    balance: view.valiant,
    currency: t("panels.gladiatrool.wallet.valiant"),
    action: "reward",
  }));
  const legacy: RewardRow[] = view.legacyRewards.map((r) => {
    const gladiatons = r.currency === "GLADIATONS";
    return {
      key: r.key,
      template: r.template,
      name: r.name,
      price: r.price,
      enabled: r.enabled,
      reason: r.reason,
      balance: gladiatons ? view.gladiatons : view.medals,
      currency: gladiatons
        ? t("panels.gladiatrool.wallet.gladiatons")
        : t("panels.gladiatrool.wallet.medals"),
      action: "wallet",
    };
  });
  return (
    <div className={styles.rewards}>
      <RewardList
        title={t("panels.gladiatrool.rewards.valiant")}
        rows={valiant}
        actions={actions}
        part="rewards"
      />
      <RewardList
        title={t("panels.gladiatrool.rewards.legacy")}
        rows={legacy}
        actions={actions}
        part="legacy-rewards"
      />
    </div>
  );
}

/* ----------------------------------------------------------------- cuerpo */

function Skeleton(): ReactElement {
  return (
    <div className={styles.skeleton} data-state="loading" aria-busy="true">
      <span className={styles.srOnly}>{t("panels.gladiatrool.loading")}</span>
      <div className={styles.skeletonTabs} aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} />
        ))}
      </div>
      <div className={styles.skeletonCards} aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} />
        ))}
      </div>
      <div className={styles.skeletonLines} aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} />
        ))}
      </div>
    </div>
  );
}

/** `true` cuando la espera actual pasa de 15 s sin `YGS` (reloj de la sesión). */
function useLate(
  awaiting: GladiatroolSelection["awaiting"],
  now: () => number,
): boolean {
  const key =
    awaiting === null ? null : `${awaiting.requestId}:${awaiting.sentAt}`;
  const [lateKey, setLateKey] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` resume la espera; `now` es estable
  useEffect(() => {
    if (awaiting === null || key === null) return;
    const remaining = GLADIA_AWAIT_LATE_MS - (now() - awaiting.sentAt);
    if (remaining <= 0) {
      setLateKey(key);
      return;
    }
    const handle = setTimeout(() => setLateKey(key), remaining);
    return () => clearTimeout(handle);
  }, [key]);
  return key !== null && lateKey === key;
}

/**
 * Estado «no disponible»: nivel < 50 o clase moderna 21..27. No se usa `gladia.classOk` (1..12)
 * porque dentro de una partida el `ASK` trae la clase -1 (encarnación; réplica
 * `sprint29-gladiatrool.jsonl`) y el servidor ya comprobó la clase real al entrar
 * (`GladiaPolicy.modernRefused`).
 */
export function isGladiatroolEligible(gladia: GladiatroolSelection): boolean {
  const { classId } = gladia;
  const modern = classId !== null && classId >= 21 && classId <= 27;
  return gladia.levelOk && !modern;
}

function Body({
  gladia,
  resolve,
  now,
  onIntent,
}: {
  gladia: GladiatroolSelection;
  resolve: GladiatroolResolvers;
  now: () => number;
  onIntent: (intent: Intent) => IntentResult;
}): ReactElement {
  const { view, run, awaiting, lastError, lastCs, inFight } = gladia;
  const eligible = isGladiatroolEligible(gladia);
  const [tab, setTab] = useState<TabId>("run");
  const [refusal, setRefusal] = useState<string | null>(null);
  const revision = view?.revision ?? null;
  // Una vista nueva borra el rechazo local anterior.
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo la revisión borra el aviso
  useEffect(() => setRefusal(null), [revision]);
  const late =
    useLate(awaiting, now) || (awaiting !== null && lastError === "timeout");
  const busy = awaiting !== null;
  const disabled = busy || inFight || !eligible;
  const refuse = (result: IntentResult): void => {
    if (result.ok) setRefusal(null);
    else
      setRefusal(
        t(`panels.gladiatrool.refused.${result.reason}`) ===
          `panels.gladiatrool.refused.${result.reason}`
          ? t("panels.gladiatrool.refused.other")
          : t(`panels.gladiatrool.refused.${result.reason}`),
      );
  };
  const actions: Actions = {
    disabled,
    resolve,
    act: (action, arg = "", slot = 0) => {
      if (disabled) return;
      refuse(onIntent({ type: "gladiaAction", action, arg, slot }));
    },
    exit: () => {
      if (disabled) return;
      refuse(onIntent({ type: "gladiaExit" }));
    },
  };

  if (view === null) {
    return (
      <div className={styles.root} data-state="loading">
        <Wallet view={null} resolve={resolve} />
        <Skeleton />
      </div>
    );
  }

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "run", label: t("panels.gladiatrool.tab.run") },
    ...(run?.phase === "SHOP"
      ? [{ id: "shop" as const, label: t("panels.gladiatrool.tab.shop") }]
      : []),
    { id: "quests", label: t("panels.gladiatrool.tab.quests") },
    ...(view.rewardShop
      ? [{ id: "rewards" as const, label: t("panels.gladiatrool.tab.rewards") }]
      : []),
  ];
  const selected = tabs.some((x) => x.id === tab) ? tab : "run";
  const errors = [
    lastError === "timeout" ? t("panels.gladiatrool.error.timeout") : null,
    lastCs,
    refusal,
  ].filter((x): x is string => x !== null && x !== "");
  const state = busy
    ? "awaiting"
    : !eligible
      ? "unavailable"
      : inFight
        ? "fight"
        : "normal";

  return (
    <div className={styles.root} data-state={state}>
      <Wallet view={view} resolve={resolve} />
      {errors.length > 0 && (
        <p className={styles.errorBand} role="alert" data-part="error">
          {errors.join(" · ")}
        </p>
      )}
      {inFight && eligible && (
        <p className={styles.infoBand} data-part="fight">
          {t("panels.gladiatrool.fight")}
        </p>
      )}
      {!eligible ? (
        <p className={styles.unavailable} data-part="unavailable">
          {!gladia.levelOk
            ? t("panels.gladiatrool.unavailable.level", {
                level: GLADIATROOL_MIN_LEVEL,
                current: gladia.level ?? 0,
              })
            : t("panels.gladiatrool.unavailable.class")}
        </p>
      ) : (
        <>
          <div
            className={styles.tabs}
            role="tablist"
            aria-label={t("panels.gladiatrool.title")}
          >
            {tabs.map((x) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={x.id === selected}
                aria-disabled={disabled || undefined}
                className={styles.tab}
                data-tab={x.id}
                onClick={() => {
                  if (!disabled) setTab(x.id);
                }}
              >
                {x.label}
              </button>
            ))}
          </div>
          <div className={styles.panel} role="tabpanel" data-tab={selected}>
            {selected === "run" && <RunTab view={view} actions={actions} />}
            {selected === "shop" && run !== null && (
              <ShopTab view={view} run={run} actions={actions} />
            )}
            {selected === "quests" && (
              <QuestsTab view={view} resolve={resolve} />
            )}
            {selected === "rewards" && (
              <RewardsTab view={view} actions={actions} />
            )}
          </div>
        </>
      )}
      {busy && (
        <div className={styles.veil} data-part="veil" role="status">
          <div className={styles.veilCard}>
            {late ? (
              <>
                <p>{t("panels.gladiatrool.awaiting.late")}</p>
                <Button
                  variant="primary"
                  onClick={() => refuse(onIntent({ type: "gladiaView" }))}
                >
                  {t("panels.gladiatrool.awaiting.view")}
                </Button>
              </>
            ) : (
              <p>
                <span className={styles.spinner} aria-hidden="true" />
                {t("panels.gladiatrool.awaiting.text")}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function GladiatroolWindow({
  gladia,
  resolvers,
  now = Date.now,
  onIntent,
  onClose,
  initialPosition,
}: GladiatroolWindowProps): ReactElement {
  const resolve: GladiatroolResolvers = { ...DEFAULT_RESOLVERS, ...resolvers };
  return (
    <Window
      id="gladiatrool"
      title={t("panels.gladiatrool.title")}
      width={900}
      height={640}
      {...(initialPosition === undefined ? {} : { initialPosition })}
      onClose={onClose}
    >
      <Body gladia={gladia} resolve={resolve} now={now} onIntent={onIntent} />
    </Window>
  );
}

export type { GladiaTonic };
