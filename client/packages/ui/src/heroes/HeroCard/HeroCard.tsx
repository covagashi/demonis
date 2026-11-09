import type {
  FollowRowStatus,
  HeroCard as HeroCardData,
  HeroSessionView,
  PortraitModifier,
} from "@dc/game-core";
import {
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  useState,
} from "react";

import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { type MenuEntry, useContextMenu } from "../../components/ContextMenu";
import { Dialog } from "../../components/Dialog";
import { Gauge } from "../../components/Gauge";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { EnergyIcon, HeartIcon, KamasIcon, PinIcon, PodsIcon } from "../icons";
import styles from "./HeroCard.module.css";

/**
 * Cómo se pinta la tarjeta. `waiting*`: sesión `connecting` enlazada (el lanzador resolvió y espera
 * al usuario, `docs/heroes.md` §5 T8 y D2), según `HeroCard.phase`.
 */
export type HeroCardMode =
  | "disconnected"
  | "connecting"
  | "waitingServer"
  | "waitingCharacter"
  | "waitingPassword"
  | "live";

export function heroCardMode(
  session: HeroSessionView,
  card: HeroCardData | null,
): HeroCardMode {
  if (session.status === "disconnected") return "disconnected";
  if (session.status === "connected") return "live";
  if (!session.attached || card === null) return "connecting";
  switch (card.phase) {
    case "serverPick":
      return "waitingServer";
    case "charPick":
      return "waitingCharacter";
    case "idle":
      return "waitingPassword";
    default:
      return "connecting";
  }
}

const WAITING_TEXT = {
  waitingServer: "heroes.card.pickServer",
  waitingCharacter: "heroes.card.pickCharacter",
  waitingPassword: "heroes.card.enterPassword",
} as const;

/** El clic lleva exactamente el modificador configurado (como los atajos, D §2.5). */
export function portraitModifierPressed(
  modifier: PortraitModifier,
  event: Pick<MouseEvent, "ctrlKey" | "altKey" | "shiftKey">,
): boolean {
  if (modifier === "disabled") return false;
  return (
    event.ctrlKey === (modifier === "Ctrl") &&
    event.altKey === (modifier === "Alt") &&
    event.shiftKey === (modifier === "Shift")
  );
}

/** Seguimiento a pie de la tarjeta (sprint 20, T11 paso 3). */
export interface HeroCardFollow {
  /** `WorldFollow.status(sessionId)` (T8); `null` sin orquestador: «Sin seguimiento». */
  status: FollowRowStatus | null;
  /** Está en `heroes.preferences.follow.members` con `enabled` (casilla «Sigue»). */
  member: boolean;
  onMemberChange: (enabled: boolean) => void;
  /** «Reanudar»: `WorldFollow.resume(sessionId)`; el botón sale con un estado «Suspendido». */
  onResume?: () => void;
}

/** Paneles que se abren desde «Abrir…» de la tarjeta y desde las pestañas del panel Héroes. */
export type HeroPanelId = "inventory" | "characteristics" | "spells";

export interface HeroCardProps {
  /** Fila del gestor (`snapshot().sessions[i]`). */
  session: HeroSessionView;
  /** `selectHeroCard` del estado de esa sesión; `null` si la sesión aún no existe. */
  card: HeroCardData | null;
  /** Es la sesión que se ve (`activeId`): «Personaje consultado» y fondo destacado. */
  active: boolean;
  /** Maestro previsto de `heroes.preferences`. */
  plannedMaster: boolean;
  /** Está en `heroes.preferences.selected`. */
  selectedForActions: boolean;
  /** Icono de clase (`artworks/symbols/<clase>.webp`); sin él o si falla, la inicial. */
  portraitUrl?: string | null;
  /** `heroes.controls.portraitModifier`. */
  portraitModifier: PortraitModifier;
  /** Se puede conectar (la principal siempre; las secundarias, con el modo Héroes activo). */
  canConnect: boolean;
  /** Texto libre del seguimiento (sprint 19); por defecto «Sin seguimiento». */
  followStatus?: ReactNode;
  /** Sprint 20: estado de T8, «Reanudar» y casilla «Sigue». Manda sobre `followStatus`. */
  follow?: HeroCardFollow;
  onSelect: () => void;
  /**
   * «Abrir…» > Inventario, Características o Hechizos: hace activo a este héroe y abre su panel
   * (el menú «Ouvrir…» del Héroes Flash, `03-retro/heroes/team-panel.js`). Sin ella, deshabilitado.
   */
  onOpenPanel?: (panel: HeroPanelId) => void;
  onConnect: () => void;
  /** «Desconectar» y «Cancelar» (al conectar). */
  onDisconnect: () => void;
  /** Tras confirmar en el diálogo. */
  onRemove: () => void;
  onSelectedChange: (checked: boolean) => void;
  onToggleMaster: () => void;
  onEditAccount: () => void;
}

function Portrait({
  name,
  url,
  modifier,
  onModifierClick,
}: {
  name: string;
  url: string | null;
  modifier: PortraitModifier;
  onModifierClick: () => void;
}): ReactElement {
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = url !== null && failed !== url;
  const stop = (event: MouseEvent) => event.stopPropagation();
  return (
    <button
      type="button"
      className={styles.portrait}
      aria-label={t("heroes.card.portrait", { name })}
      title={
        modifier === "disabled"
          ? undefined
          : t("heroes.card.portraitHint", {
              modifier: t(`heroes.card.modifier.${modifier}`),
            })
      }
      data-portrait=""
      onPointerDown={stop}
      onMouseDown={stop}
      onMouseUp={stop}
      onClick={(event) => {
        // Trampa del sprint: el clic con modificador no llega al mundo que hay debajo.
        event.stopPropagation();
        if (!portraitModifierPressed(modifier, event)) return;
        event.preventDefault();
        onModifierClick();
      }}
    >
      {showImage ? (
        <img
          src={url}
          alt=""
          className={styles.portraitImage}
          draggable={false}
          onError={() => setFailed(url)}
        />
      ) : (
        <span className={styles.initial} aria-hidden="true">
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
    </button>
  );
}

/**
 * Tarjeta de un héroe (sprint 19, T8; `mode-heros.png`): retrato, nombre y subtítulo, acciones,
 * selección para las acciones, etiquetas, vida, energía y pods, kamas y posición, estado del
 * seguimiento y del gestor, «Maestro» y «Abrir…». Presentacional: no conoce el gestor.
 */
export function HeroCard({
  session,
  card: cardProp,
  active,
  plannedMaster,
  selectedForActions,
  portraitUrl = null,
  portraitModifier,
  canConnect,
  followStatus,
  follow,
  onSelect,
  onOpenPanel,
  onConnect,
  onDisconnect,
  onRemove,
  onSelectedChange,
  onToggleMaster,
  onEditAccount,
}: HeroCardProps): ReactElement {
  const menu = useContextMenu();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const mode = heroCardMode(session, cardProp);
  // Desconectada, el estado de la sesión es el de la conexión anterior: no se pinta.
  const card = mode === "disconnected" ? null : cardProp;
  const live = mode !== "disconnected";
  const viewable = session.attached && session.status !== "disconnected";
  const hasCharacter = session.character !== null;
  const name = card?.name ?? session.character?.name ?? session.label;
  const level = card?.level ?? session.character?.level ?? null;
  const mapId =
    card?.mapId ??
    (session.character !== null && session.character.map !== ""
      ? session.character.map
      : null);

  const subtitle = [
    name,
    card?.serverName ?? null,
    card?.className ?? null,
    level === null ? null : t("heroes.card.level", { level }),
    mapId === null ? null : t("heroes.card.map", { id: mapId }),
  ]
    .filter((part): part is string => part !== null && part !== "")
    .join(" · ");

  const tags = [
    session.primary ? t("heroes.card.tag.primary") : null,
    active ? t("heroes.card.tag.active") : null,
    plannedMaster ? t("heroes.card.tag.master") : null,
  ].filter((tag): tag is string => tag !== null);

  const remove = session.primary ? null : (
    <Button size="s" onClick={() => setConfirmRemove(true)}>
      {t("heroes.card.remove")}
    </Button>
  );

  let actions: ReactNode;
  if (mode === "disconnected") {
    actions = (
      <>
        <Button
          size="s"
          variant="primary"
          disabled={!canConnect}
          onClick={onConnect}
        >
          {t("heroes.card.connect")}
        </Button>
        {remove}
      </>
    );
  } else if (mode === "connecting") {
    actions = (
      <>
        <Button size="s" onClick={onDisconnect}>
          {t("heroes.card.cancel")}
        </Button>
        {remove}
      </>
    );
  } else {
    actions = (
      <>
        <Button
          size="s"
          variant={mode === "live" ? "secondary" : "primary"}
          disabled={!viewable}
          onClick={onSelect}
          data-highlight={mode === "live" ? undefined : ""}
        >
          {t("heroes.card.view")}
        </Button>
        <Button size="s" onClick={onDisconnect}>
          {t("heroes.card.disconnect")}
        </Button>
        {remove}
      </>
    );
  }

  let stateLine: ReactNode;
  if (mode === "connecting") {
    stateLine = (
      <span className={styles.connecting}>
        <span className={styles.spinner} aria-hidden="true" />
        {t("heroes.card.connecting")}
      </span>
    );
  } else if (
    mode === "waitingServer" ||
    mode === "waitingCharacter" ||
    mode === "waitingPassword"
  ) {
    stateLine = <b className={styles.waiting}>{t(WAITING_TEXT[mode])}</b>;
  } else {
    stateLine = (
      <span
        className={
          session.state === "turnActive" ? styles.turnActive : undefined
        }
      >
        {t(`heroes.state.${session.state}`)}
      </span>
    );
  }

  const openMenu = (event: MouseEvent<HTMLButtonElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect();
    const panelEntry = (id: HeroPanelId, key: string): MenuEntry =>
      onOpenPanel !== undefined && viewable
        ? { id, label: t(key), onSelect: () => onOpenPanel(id) }
        : { id, label: t(key), disabled: true };
    const items: MenuEntry[] = [
      {
        id: "view",
        label: t("heroes.card.menu.view"),
        disabled: !viewable,
        onSelect,
      },
      {
        id: "edit",
        label: t("heroes.card.menu.editAccount"),
        onSelect: onEditAccount,
      },
      { type: "separator", id: "sep" },
      panelEntry("inventory", "heroes.card.menu.inventory"),
      panelEntry("characteristics", "heroes.card.menu.characteristics"),
      panelEntry("spells", "heroes.card.menu.spells"),
    ];
    menu.openAt(rect.left, rect.bottom, items, name);
  };

  const gauges =
    live && card !== null
      ? [
          card.hp === null ? null : (
            <Gauge
              key="hp"
              variant="slim"
              kind="hp"
              label={t("heroes.card.hp")}
              value={card.hp.value}
              max={card.hp.max}
              icon={<HeartIcon />}
            />
          ),
          card.energy === null ? null : (
            <Gauge
              key="energy"
              variant="slim"
              kind="energy"
              label={t("heroes.card.energy")}
              value={card.energy.value}
              max={card.energy.max}
              icon={<EnergyIcon />}
            />
          ),
          card.pods === null ? null : (
            <Gauge
              key="pods"
              variant="slim"
              kind="pods"
              label={t("heroes.card.pods")}
              value={card.pods.value}
              max={card.pods.max}
              icon={<PodsIcon />}
            />
          ),
        ].filter((g) => g !== null)
      : [];

  const showWealth =
    live && card !== null && (card.kamas !== null || card.coords !== null);

  return (
    <article
      className={styles.card}
      aria-label={name}
      data-hero-card={session.id}
      data-state={session.state}
      data-mode={mode}
      data-active={active || undefined}
    >
      <header className={styles.head}>
        <Portrait
          name={name}
          url={portraitUrl}
          modifier={portraitModifier}
          onModifierClick={() => {
            if (viewable) onSelect();
          }}
        />
        <div className={styles.identity}>
          <h3 className={styles.name}>{name}</h3>
          <p className={styles.subtitle}>{subtitle}</p>
        </div>
      </header>
      <div className={styles.actions}>{actions}</div>
      {session.lastError !== null && (
        <p className={styles.error} role="alert">
          {t("heroes.card.error", { reason: session.lastError })}
        </p>
      )}
      <hr className={styles.rule} />
      <Checkbox
        label={t("heroes.card.selected")}
        checked={selectedForActions}
        disabled={!hasCharacter}
        onCheckedChange={onSelectedChange}
      />
      {tags.length > 0 && <p className={styles.tags}>{tags.join(" · ")}</p>}
      {gauges.length > 0 && <div className={styles.gauges}>{gauges}</div>}
      {showWealth && (
        <div className={styles.wealth}>
          {card.kamas !== null && (
            <span className={styles.figure} title={t("heroes.card.kamasLabel")}>
              <span className={styles.figureIcon}>
                <KamasIcon />
              </span>
              {t("heroes.card.kamas", { amount: formatNumber(card.kamas) })}
            </span>
          )}
          {card.coords !== null && (
            <span
              className={styles.figure}
              title={t("heroes.card.coordsLabel")}
            >
              <span className={styles.figureIcon}>
                <PinIcon />
              </span>
              {t("heroes.card.coords", card.coords)}
            </span>
          )}
        </div>
      )}
      <div className={styles.status}>
        {follow === undefined ? (
          <span>{followStatus ?? t("heroes.card.follow.none")}</span>
        ) : (
          <div
            className={styles.follow}
            data-follow={follow.status?.kind ?? "none"}
          >
            <span className={styles.followText}>
              {follow.status?.text ?? t("heroes.card.follow.none")}
            </span>
            {follow.status?.kind === "suspended" &&
              follow.onResume !== undefined && (
                <Button size="s" variant="primary" onClick={follow.onResume}>
                  {t("heroes.card.follow.resume")}
                </Button>
              )}
            <Checkbox
              className={styles.followMember ?? ""}
              label={t("heroes.card.follow.member")}
              checked={follow.member}
              disabled={!hasCharacter}
              onCheckedChange={follow.onMemberChange}
            />
          </div>
        )}
        {stateLine}
      </div>
      <div className={styles.actions}>
        <Button
          size="s"
          aria-pressed={plannedMaster}
          disabled={!hasCharacter}
          className={plannedMaster ? styles.pressed : undefined}
          onClick={onToggleMaster}
        >
          {t("heroes.card.master")}
        </Button>
        <Button size="s" aria-haspopup="menu" onClick={openMenu}>
          {t("heroes.card.open")}
        </Button>
      </div>
      <Dialog
        open={confirmRemove}
        title={t("heroes.card.removeTitle", { name })}
        description={t("heroes.card.removeDescription")}
        confirmLabel={t("heroes.card.remove")}
        tone="danger"
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => {
          setConfirmRemove(false);
          onRemove();
        }}
      />
    </article>
  );
}
