import type {
  HeroCard as HeroCardData,
  HeroesPreferences,
  HeroesSnapshot,
  HeroNotice,
  HeroSessionView,
  PortraitModifier,
  QuestSyncNotice,
  SessionId,
  WorldFollowSnapshot,
} from "@dc/game-core";
import type { ReactElement, ReactNode } from "react";
import { Button } from "../../components/Button";
import { Tabs } from "../../components/Tabs";
import { t } from "../../i18n";
import { ConnectionsSection } from "../ConnectionsSection";
import { HeroCard, type HeroPanelId } from "../HeroCard";
import {
  isFollowMember,
  isPlannedMaster,
  isSelectedForActions,
  withFollowMember,
  withSelected,
  withToggledMaster,
} from "../preferences";
import styles from "./HeroesPanel.module.css";

export type HeroesTab =
  | "team"
  | "inventories"
  | "characteristics"
  | "spells"
  | "shortcuts";

export interface HeroesPanelProps {
  /** `useHeroes()` (C8). */
  snapshot: HeroesSnapshot;
  /** `useHeroCard(id)` de cada sesión; una sesión sin entrada se pinta sin datos de tarjeta. */
  cards: Readonly<Partial<Record<SessionId, HeroCardData | null>>>;
  /** `heroes.preferences`: selección para las acciones y maestro previsto. */
  preferences: HeroesPreferences;
  /** `heroes.controls.portraitModifier`. */
  portraitModifier: PortraitModifier;
  /** Icono de clase de cada tarjeta; sin él, la inicial. */
  portraitUrl?: (session: HeroSessionView) => string | null;
  /** `heroesStore.load()` devolvió errores: «Ajustes de equipo no válidos; el fichero se conserva». */
  storeError?: boolean;
  /**
   * Hay perfiles guardados desconectados para «Conectar el equipo». Por defecto, si alguna fila
   * del gestor está desconectada.
   */
  teamConnectable?: boolean;
  /** Pestaña visible (controlada); sin ella, el panel empieza en «Equipo». */
  tab?: HeroesTab;
  onTabChange?: (tab: HeroesTab) => void;
  /** Contenido de la pestaña «Atajos» (`ShortcutsTab`, T9). */
  shortcutsTab?: ReactNode;
  /** «Herramientas → Equipos guardados» bajo las tarjetas (`CompositionsSection`, T9). */
  compositionsSection?: ReactNode;
  /** Sprint 20: contenido de la pestaña «Inventarios» (`InventoriesTab`, T12); con él se habilita. */
  inventoriesTab?: ReactNode;
  /** Sprint 20: «Listo para salir» bajo «Conexiones y ajustes» (`ReadySection`, T11). */
  readySection?: ReactNode;
  /** Sprint 20: «Navegación y seguimiento» (`FollowSection`, T11). */
  followSection?: ReactNode;
  /**
   * Sprint 20: seguimiento a pie en las tarjetas (`useHeroTeam().follow`, T8). Sin la prop, la
   * tarjeta queda como en el sprint 19 («Sin seguimiento»); con `null` (aún sin orquestador) sale
   * la casilla «Sigue» y el estado «Sin seguimiento».
   */
  follow?: WorldFollowSnapshot | null;
  /** «Reanudar» de una tarjeta suspendida (`WorldFollow.resume`). */
  onResumeFollow?: (id: SessionId) => void;
  /**
   * Sprint 20 (T10): avisos «Misión sincronizada en N héroes» (`QuestSync.snapshot().notices`).
   * Se mezclan con los del gestor por hora, el más reciente arriba.
   */
  teamNotices?: readonly QuestSyncNotice[];
  /** Botón cerrar (el host también cierra con `Alt+H` y `Esc`). */
  onClose: () => void;
  onSetEnabled: (enabled: boolean) => void;
  /** Abre `AccountDialog` para una cuenta nueva (T9). */
  onAddAccount: () => void;
  onSetAutoSwitch: (value: boolean) => void;
  onSetLocked: (value: boolean) => void;
  onConnectTeam: () => void;
  onSelect: (id: SessionId) => void;
  /**
   * Abre el panel de un héroe (lo hace activo): menú «Abrir…» de las tarjetas y pestañas
   * «Características» y «Hechizos». Sin ella, esas entradas y pestañas salen deshabilitadas.
   */
  onOpenPanel?: (id: SessionId, panel: HeroPanelId) => void;
  onConnect: (id: SessionId) => void;
  onDisconnect: (id: SessionId) => void;
  onRemove: (id: SessionId) => void;
  /** Abre `AccountDialog` en modo edición (T9). */
  onEditAccount: (id: SessionId) => void;
  /** Preferencias nuevas (selección o maestro); el host las valida y guarda. */
  onPreferencesChange: (next: HeroesPreferences) => void;
}

/** Pestañas que necesitan una prop para existir: sin ella salen deshabilitadas. */
const NEEDS_PROP: ReadonlySet<HeroesTab> = new Set([
  "inventories",
  "characteristics",
  "spells",
]);

const TAB_ORDER: readonly HeroesTab[] = [
  "team",
  "inventories",
  "characteristics",
  "spells",
  "shortcuts",
];

function noticeText(notice: HeroNotice): string {
  if (notice.kind === "turn-active") return notice.text;
  const base = `${notice.text}: ${notice.name}`;
  return notice.detail === undefined ? base : `${base} (${notice.detail})`;
}

const NO_TEAM_NOTICES: readonly QuestSyncNotice[] = [];

interface NoticeLine {
  readonly key: string;
  readonly kind: string;
  readonly text: string;
  readonly at: number;
}

/** Avisos del gestor y de misión sincronizada, el más reciente arriba (empate: gestor primero). */
function mergeNotices(
  heroes: readonly HeroNotice[],
  team: readonly QuestSyncNotice[],
): NoticeLine[] {
  const lines: NoticeLine[] = [
    ...team.map((n) => ({
      key: `quest-${n.ticket}`,
      kind: n.kind,
      text: n.text,
      at: n.at,
    })),
    ...heroes.map((n) => ({
      key: `${n.at}-${n.sessionId}-${n.kind}`,
      kind: n.kind,
      text: noticeText(n),
      at: n.at,
    })),
  ];
  // `reverse` + orden estable por hora descendente: dentro de cada fuente, el último llegado arriba.
  return lines.reverse().sort((a, b) => b.at - a.at);
}

function CloseIcon(): ReactElement {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2 2l8 8M10 2l-8 8" />
    </svg>
  );
}

/**
 * Panel Héroes (sprint 19, T8; `mode-heros.png`, columna derecha): 440×800 anclado a la derecha
 * sobre el mundo, cabecera de madera, pestañas y la pestaña «Equipo» con «Conexiones y ajustes»,
 * los avisos y una tarjeta por héroe. Presentacional: recibe el `HeroesSnapshot`, las tarjetas, las
 * preferencias y callbacks; no conoce el gestor ni la red.
 */
/**
 * Pestañas «Características» y «Hechizos»: un botón por héroe conectado que lo hace activo y abre
 * su ficha (las fichas nativas por héroe del Héroes Flash, `03-retro/heroes/native-sheets.cjs`).
 */
function HeroSheetsTab({
  sessions,
  panel,
  onOpen,
}: {
  sessions: HeroesSnapshot["sessions"];
  panel: HeroPanelId;
  onOpen: (id: SessionId, panel: HeroPanelId) => void;
}): ReactElement {
  const live = sessions.filter(
    (s) => s.status === "connected" && s.character !== null,
  );
  if (live.length === 0) {
    return <p className={styles.sheetsEmpty}>{t("heroes.sheets.empty")}</p>;
  }
  return (
    <ul className={styles.sheets}>
      {live.map((s) => (
        <li key={s.id}>
          <Button size="s" onClick={() => onOpen(s.id, panel)}>
            {t(`heroes.sheets.${panel}`, { name: s.character?.name ?? "" })}
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function HeroesPanel({
  snapshot,
  cards,
  preferences,
  portraitModifier,
  portraitUrl,
  storeError = false,
  teamConnectable,
  tab,
  onTabChange,
  shortcutsTab,
  inventoriesTab,
  compositionsSection,
  readySection,
  followSection,
  follow,
  onResumeFollow,
  teamNotices = NO_TEAM_NOTICES,
  onClose,
  onSetEnabled,
  onAddAccount,
  onSetAutoSwitch,
  onSetLocked,
  onConnectTeam,
  onSelect,
  onOpenPanel,
  onConnect,
  onDisconnect,
  onRemove,
  onEditAccount,
  onPreferencesChange,
}: HeroesPanelProps): ReactElement {
  const connectable =
    teamConnectable ??
    snapshot.sessions.some((s) => s.status === "disconnected");
  const notices = mergeNotices(snapshot.notices, teamNotices);

  const team = (
    <div className={styles.team}>
      {storeError && (
        <p className={styles.storeError} role="alert">
          {t("heroes.storeError")}
        </p>
      )}
      <ConnectionsSection
        enabled={snapshot.enabled}
        autoSwitch={snapshot.autoSwitch}
        locked={snapshot.locked}
        sessions={snapshot.sessions.length}
        limit={snapshot.limit}
        teamConnectable={connectable}
        onSetEnabled={onSetEnabled}
        onAddAccount={onAddAccount}
        onSetAutoSwitch={onSetAutoSwitch}
        onSetLocked={onSetLocked}
        onConnectTeam={onConnectTeam}
      />
      {readySection}
      {followSection}
      {notices.length > 0 && (
        <section className={styles.notices} aria-label={t("heroes.notices")}>
          <ol>
            {notices.map((notice) => (
              <li key={notice.key} data-kind={notice.kind}>
                {notice.text}
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className={styles.cards}>
        {snapshot.sessions.map((session) => (
          <HeroCard
            key={session.id}
            session={session}
            card={cards[session.id] ?? null}
            active={snapshot.activeId === session.id}
            plannedMaster={isPlannedMaster(preferences, session)}
            selectedForActions={isSelectedForActions(preferences, session)}
            portraitUrl={portraitUrl?.(session) ?? null}
            portraitModifier={portraitModifier}
            canConnect={session.primary || snapshot.enabled}
            {...(follow === undefined
              ? {}
              : {
                  follow: {
                    status: follow?.rows.get(session.id) ?? null,
                    member: isFollowMember(preferences, session),
                    onMemberChange: (enabled: boolean) =>
                      onPreferencesChange(
                        withFollowMember(preferences, session, enabled),
                      ),
                    ...(onResumeFollow === undefined
                      ? {}
                      : { onResume: () => onResumeFollow(session.id) }),
                  },
                })}
            onSelect={() => onSelect(session.id)}
            {...(onOpenPanel === undefined
              ? {}
              : { onOpenPanel: (panel) => onOpenPanel(session.id, panel) })}
            onConnect={() => onConnect(session.id)}
            onDisconnect={() => onDisconnect(session.id)}
            onRemove={() => onRemove(session.id)}
            onEditAccount={() => onEditAccount(session.id)}
            onSelectedChange={(checked) =>
              onPreferencesChange(withSelected(preferences, session, checked))
            }
            onToggleMaster={() =>
              onPreferencesChange(withToggledMaster(preferences, session))
            }
          />
        ))}
        {snapshot.sessions.length <= 1 && !snapshot.enabled && (
          <p className={styles.empty}>{t("heroes.empty")}</p>
        )}
      </div>
      {compositionsSection}
    </div>
  );

  const content: Record<HeroesTab, ReactNode> = {
    team,
    inventories: inventoriesTab ?? null,
    characteristics:
      onOpenPanel === undefined ? null : (
        <HeroSheetsTab
          sessions={snapshot.sessions}
          panel="characteristics"
          onOpen={onOpenPanel}
        />
      ),
    spells:
      onOpenPanel === undefined ? null : (
        <HeroSheetsTab
          sessions={snapshot.sessions}
          panel="spells"
          onOpen={onOpenPanel}
        />
      ),
    shortcuts: shortcutsTab ?? null,
  };

  return (
    <aside
      className={styles.panel}
      aria-label={t("heroes.title")}
      data-heroes-panel=""
      data-enabled={snapshot.enabled || undefined}
    >
      <header className={styles.header}>
        <h2 className={styles.title}>{t("heroes.title")}</h2>
        <button
          type="button"
          className={styles.close}
          aria-label={t("heroes.close")}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </header>
      <Tabs
        className={styles.tabs ?? ""}
        {...(tab === undefined ? { defaultValue: "team" } : { value: tab })}
        {...(onTabChange === undefined
          ? {}
          : {
              onValueChange: (next: string) => onTabChange(next as HeroesTab),
            })}
        items={TAB_ORDER.map((id) => {
          const label = t(`heroes.tab.${id}`);
          return {
            value: id,
            disabled: NEEDS_PROP.has(id) && content[id] === null,
            label,
            content: content[id],
          };
        })}
      />
    </aside>
  );
}
