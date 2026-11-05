import { type SessionState, selectServerList } from "@dc/game-core";
import {
  Button,
  Tooltip,
  t,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import {
  type KeyboardEvent,
  type ReactElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useShell } from "../shell/ShellContext";
import { ErrorBand } from "./ErrorBand";
import { PreGameFrame } from "./PreGameFrame";
import shared from "./preGame.module.css";
import { SafeImage } from "./SafeImage";
import styles from "./ServerSelectScreen.module.css";
import {
  initialServer,
  type ServerCard,
  type ServerLock,
  toServerCards,
} from "./servers";

const selectState = (s: SessionState | null): SessionState | null => s;

const STATE_KEY = {
  online: "servers.state.online",
  starting: "servers.state.starting",
  offline: "servers.state.offline",
} as const;

const WHY_KEY: Record<Exclude<ServerLock, null>, string> = {
  offline: "servers.why.offline",
  starting: "servers.why.starting",
  full: "servers.why.full",
};

const LOCK_KEY: Record<Exclude<ServerLock, null>, string> = {
  offline: "servers.state.offline",
  starting: "servers.state.starting",
  full: "servers.lock.full",
};

function charactersLabel(n: number): string {
  return n === 0
    ? t("servers.characters.none")
    : t(n === 1 ? "servers.characters.one" : "servers.characters.many");
}

function PersonIcon(): ReactElement {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="5" r="3" />
      <path d="M2 15c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5z" />
    </svg>
  );
}

function ServerArt({ src, name }: { src: string; name: string }): ReactElement {
  return (
    <SafeImage
      className={styles.artImg}
      src={src}
      fallback={
        <span className={styles.noArt} aria-hidden="true">
          {name.slice(0, 1)}
        </span>
      }
    />
  );
}

/** Elección de servidor (maqueta v5): filtros, fila de cartas, detalle y pie. */
export function ServerSelectScreen(): ReactElement {
  const services = useShell();
  const send = useActiveSessionDo();
  const state = useActiveSession(selectState);
  const account = state?.account ?? null;
  const [filter, setFilter] = useState<"all" | "mine">("all");
  const [selected, setSelected] = useState<number | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: solo cambian con los datos de cuenta
  const cards = useMemo(() => {
    if (state === null || account === null) return [];
    const completions = new Map(
      account.servers.map((s) => [s.id, s.completion]),
    );
    return toServerCards(
      selectServerList(state, services.lang),
      completions,
      services.lang,
      services.serverOverrides,
    );
  }, [account, services]);

  const shown =
    filter === "mine" ? cards.filter((c) => c.characters > 0) : cards;
  const mineCount = cards.filter((c) => c.characters > 0).length;

  useEffect(() => {
    if (selected !== null && shown.some((c) => c.id === selected)) return;
    setSelected(
      filter === "all" ? initialServer(shown) : (shown[0]?.id ?? null),
    );
  }, [shown, selected, filter]);

  const current = shown.find((c) => c.id === selected) ?? null;
  const loading = account === null || account.servers.length === 0;
  const serverError = account?.serverError ?? null;

  const enter = (card: ServerCard | null): void => {
    if (card === null || card.lock !== null) return;
    send({ type: "selectServer", serverId: card.id });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const index = shown.findIndex((c) => c.id === selected);
    if (event.key === "Enter") {
      event.preventDefault();
      enter(current);
      return;
    }
    const delta =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (delta === 0 || shown.length === 0) return;
    event.preventDefault();
    const next = shown[Math.max(0, Math.min(shown.length - 1, index + delta))];
    if (next === undefined) return;
    setSelected(next.id);
    requestAnimationFrame(() =>
      rowRef.current
        ?.querySelector<HTMLElement>(`[data-server-id="${next.id}"]`)
        ?.focus(),
    );
  };

  return (
    <PreGameFrame
      title={t("servers.title")}
      state={loading ? "loading" : cards.length === 0 ? "empty" : "ready"}
    >
      <div className={styles.top}>
        <button
          type="button"
          className={styles.filter}
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
        >
          {t("servers.filter.all")} <span>{cards.length}</span>
        </button>
        <button
          type="button"
          className={styles.filter}
          aria-pressed={filter === "mine"}
          onClick={() => setFilter("mine")}
        >
          {t("servers.filter.mine")} <span>{mineCount}</span>
        </button>
        <div className={styles.account}>
          {t("servers.account")} <b>{account?.name ?? ""}</b>
        </div>
      </div>
      <div
        ref={rowRef}
        className={styles.row}
        role="radiogroup"
        aria-label={t("servers.list")}
        onKeyDown={onKeyDown}
      >
        {loading && <p className={styles.loading}>{t("servers.loading")}</p>}
        {shown.map((card) => {
          const on = card.id === selected;
          const button = (
            // biome-ignore lint/a11y/useSemanticElements: carta con arte; el papel de radio va en ARIA
            <button
              key={card.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-disabled={card.lock !== null || undefined}
              aria-label={`${card.name}, ${t(STATE_KEY[card.state])}${card.lock === null ? "" : `, ${t("servers.unavailable")}`}`}
              tabIndex={on ? 0 : -1}
              data-server-id={card.id}
              data-lock={card.lock ?? undefined}
              className={styles.card}
              onClick={() => setSelected(card.id)}
              onDoubleClick={() => enter(card)}
            >
              <div className={styles.art}>
                <ServerArt
                  src={services.assets.serverArt(card.id)}
                  name={card.name}
                />
                {card.lock !== null && (
                  <div className={styles.lock}>{t(LOCK_KEY[card.lock])}</div>
                )}
              </div>
              <div className={styles.name}>{card.name}</div>
              <div className={styles.meta}>
                <div className={styles.status} data-state={card.state}>
                  <i />
                  {t(STATE_KEY[card.state])}
                </div>
                {card.state === "online" && (
                  <span className={styles.pop} data-pop={card.population}>
                    {t(`servers.pop.${card.population}`)}
                  </span>
                )}
                <div className={styles.chars}>
                  <PersonIcon />
                  {card.characters > 0 && <b>{card.characters}</b>}{" "}
                  {charactersLabel(card.characters)}
                </div>
              </div>
            </button>
          );
          return card.lock === null ? (
            <span key={card.id} className={styles.slot}>
              {button}
            </span>
          ) : (
            <span key={card.id} className={styles.slot}>
              <Tooltip content={t(WHY_KEY[card.lock])}>{button}</Tooltip>
            </span>
          );
        })}
      </div>

      <div className={styles.detail}>
        <div className={`${shared.card} ${styles.detailCard}`}>
          {serverError !== null && (
            <ErrorBand>
              {["r", "d", "f"].includes(serverError.code)
                ? t(`servers.error.${serverError.code}`)
                : t("servers.error.other", { code: serverError.code })}
            </ErrorBand>
          )}
          {current === null ? (
            <>
              <div className={styles.detailName}>
                <b>{t("servers.noServer")}</b>
              </div>
              {!loading && (
                <p className={styles.desc}>{t("servers.noneMine")}</p>
              )}
            </>
          ) : (
            <>
              <div className={styles.detailName}>
                <b>{current.name}</b>
                {current.state === "online" && (
                  <span className={styles.pop} data-pop={current.population}>
                    {t(`servers.pop.${current.population}`)}
                  </span>
                )}
              </div>
              <div className={styles.status} data-state={current.state}>
                <i />
                {t(STATE_KEY[current.state])}
              </div>
              {current.description !== "" && (
                <p className={styles.desc}>{current.description}</p>
              )}
              {current.lock !== null && (
                <div className={styles.why}>{t(WHY_KEY[current.lock])}</div>
              )}
            </>
          )}
        </div>
        <div className={`${shared.card} ${styles.detailCard}`}>
          <h2 className={shared.cardTitle}>{t("servers.mine")}</h2>
          {current !== null &&
            (current.characters > 0 ? (
              <div className={styles.mine}>
                <div className={styles.portraits} aria-hidden="true">
                  {Array.from(
                    { length: Math.min(5, current.characters) },
                    (_, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: huecos sin identidad
                      <i key={i} />
                    ),
                  )}
                </div>
                <p className={styles.none}>
                  {t("servers.mineCount", {
                    count: current.characters,
                    noun: charactersLabel(current.characters),
                    name: current.name,
                  })}
                </p>
              </div>
            ) : (
              <p className={styles.none}>
                {mineCount === 0
                  ? t("servers.newAccount")
                  : t("servers.noneHere", { name: current.name })}
              </p>
            ))}
        </div>
      </div>

      <div className={shared.foot}>
        <Button
          className={shared.secondary}
          onClick={() => send({ type: "disconnect" })}
        >
          {t("servers.disconnect")}
        </Button>
        {services.web.support !== null && (
          <Button
            className={shared.secondary}
            data-part="support"
            onClick={() => services.openExternal(services.web.support ?? "")}
          >
            {t("servers.support")}
          </Button>
        )}
        <div className={shared.hint}>
          {t("servers.hint")}
          {services.web.support !== null && (
            <small className={styles.supportNote} data-part="support-note">
              {t("servers.supportHint")}
            </small>
          )}
        </div>
        <Button
          className={shared.primary}
          disabled={current === null || current.lock !== null}
          onClick={() => enter(current)}
        >
          {t("servers.play")}
        </Button>
      </div>
    </PreGameFrame>
  );
}
