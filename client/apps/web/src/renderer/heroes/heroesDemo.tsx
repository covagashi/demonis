/**
 * `window.__dcHeroesDemo(variant)` (sprint 19, T8): monta el panel Héroes con el equipo de prueba de
 * `@dc/ui` (`DEMO_HEROES_*`) sobre el lienzo, para las capturas de
 * `e2e/visual/heroes.spec.ts`. Solo existe en modo de pruebas (`NODE_ENV=test`, como
 * `window.__dcTest`); el panel de verdad lo monta `HeroesHost` (T7) con el gestor.
 *
 * Variantes: `team` (8 héroes con el modo activo), `disabled` (modo apagado), `cards` (las 8
 * tarjetas en rejilla, una por estado) y, de T9, `shortcuts` (pestaña «Atajos» con estado propio,
 * para grabar combinaciones), `account` (`AccountDialog` en edición sobre el panel) y
 * `compositions` (pestaña Equipo con «Equipos guardados» abierta y dos equipos).
 *
 * Sprint 20 (T11, `e2e/visual/heroes-ii.spec.ts`): `ready-empty` (sin selección: «Preparar la
 * selección» deshabilitado con el motivo), `ready` (plan preparado al pulsar el botón),
 * `plan-running` (etapa 2 de 5 con «Detener»), `plan-results` (resultados mixtos), `follow`
 * («Navegación y seguimiento» abierta y Loot-Un suspendido) y `turn-queue` (pelea con tres héroes
 * en la cola sobre el mundo).
 *
 * Sprint 20 (T12): `inventories` (pestaña «Inventarios» con Loot-Un y dos pilas marcadas) e
 * `inventories-progress` (transferencia a medias, rejilla bloqueada).
 */

import {
  DEFAULT_HEROES_CONTROLS,
  type HeroCard as HeroCardData,
  type HeroesControls,
  type HeroesPreferences,
  type HeroesRoster,
  type HeroSessionView,
  type PlannerSnapshot,
  type SessionId,
} from "@dc/game-core";
import {
  AccountDialog,
  CompositionsSection,
  ContextMenuProvider,
  DEMO_FOLLOW_SNAPSHOT,
  DEMO_HERO_CARDS,
  DEMO_HEROES_DISABLED,
  DEMO_HEROES_PREFERENCES,
  DEMO_HEROES_ROSTER,
  DEMO_HEROES_SNAPSHOT,
  DEMO_INVENTORY_HEROES,
  DEMO_INVENTORY_PROGRESS,
  DEMO_PLAN,
  DEMO_PLANNER_IDLE,
  DEMO_PLANNER_READY,
  DEMO_PLANNER_RESULTS,
  DEMO_PLANNER_RUNNING,
  DEMO_TEAM_PREFERENCES,
  DEMO_TEAM_SNAPSHOT,
  DEMO_TURN_QUEUE_SNAPSHOT,
  FollowSection,
  HeroCard,
  HeroesPanel,
  InventoriesTab,
  ItemSlot,
  isPlannedMaster,
  isSelectedForActions,
  ReadySection,
  ShortcutsTab,
  TurnQueueStrip,
} from "@dc/ui";
import { type ReactElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";

import styles from "./heroesDemo.module.css";

export type HeroesDemoVariant =
  | "team"
  | "disabled"
  | "cards"
  | "shortcuts"
  | "account"
  | "compositions"
  | "inventories"
  | "inventories-progress"
  | "rarity-slots"
  | TeamDemoVariant;

type TeamDemoVariant =
  | "ready-empty"
  | "ready"
  | "plan-running"
  | "plan-results"
  | "follow"
  | "turn-queue";

const TEAM_VARIANTS: ReadonlySet<string> = new Set<TeamDemoVariant>([
  "ready-empty",
  "ready",
  "plan-running",
  "plan-results",
  "follow",
  "turn-queue",
]);

const isTeamVariant = (v: HeroesDemoVariant): v is TeamDemoVariant =>
  TEAM_VARIANTS.has(v);

declare global {
  interface Window {
    __dcHeroesDemo?: (variant: HeroesDemoVariant | null) => void;
  }
}

const noop = (): void => {};

function Demo({
  variant,
  portraitUrl,
}: {
  variant: HeroesDemoVariant;
  portraitUrl: (session: HeroSessionView) => string | null;
}): ReactElement {
  if (variant === "cards") {
    const snapshot = DEMO_HEROES_SNAPSHOT;
    return (
      <div className={styles.gallery} data-heroes-demo="cards">
        {snapshot.sessions.map((session) => (
          <HeroCard
            key={session.id}
            session={session}
            card={DEMO_HERO_CARDS[session.id] ?? null}
            active={snapshot.activeId === session.id}
            plannedMaster={isPlannedMaster(DEMO_HEROES_PREFERENCES, session)}
            selectedForActions={isSelectedForActions(
              DEMO_HEROES_PREFERENCES,
              session,
            )}
            portraitUrl={portraitUrl(session)}
            portraitModifier="Ctrl"
            canConnect
            onSelect={noop}
            onConnect={noop}
            onDisconnect={noop}
            onRemove={noop}
            onSelectedChange={noop}
            onToggleMaster={noop}
            onEditAccount={noop}
          />
        ))}
      </div>
    );
  }
  if (variant === "rarity-slots") return <RaritySlotsDemo />;
  if (isTeamVariant(variant)) {
    return <TeamDemo variant={variant} portraitUrl={portraitUrl} />;
  }
  if (variant === "inventories" || variant === "inventories-progress") {
    return <InventoriesDemo variant={variant} portraitUrl={portraitUrl} />;
  }
  return <PanelDemo variant={variant} portraitUrl={portraitUrl} />;
}

/** Tarjetas del equipo en el mundo (las de `DEMO_HERO_CARDS` de h2 a h4 están en pelea). */
const WORLD_CARDS: Readonly<Partial<Record<SessionId, HeroCardData>>> =
  Object.fromEntries(
    Object.entries(DEMO_HERO_CARDS).map(([id, card]) => [
      id,
      card === undefined ? card : { ...card, inFight: false },
    ]),
  );

const INITIAL_PLANNER: Record<TeamDemoVariant, PlannerSnapshot> = {
  "ready-empty": DEMO_PLANNER_IDLE,
  ready: DEMO_PLANNER_IDLE,
  "plan-running": DEMO_PLANNER_RUNNING,
  "plan-results": DEMO_PLANNER_RESULTS,
  follow: DEMO_PLANNER_IDLE,
  "turn-queue": DEMO_PLANNER_IDLE,
};

/** Sprint 20 (T11): «Listo para salir», «Navegación y seguimiento» y la cola de turnos. */
function TeamDemo({
  variant,
  portraitUrl,
}: {
  variant: TeamDemoVariant;
  portraitUrl: (session: HeroSessionView) => string | null;
}): ReactElement {
  const [preferences, setPreferences] = useState<HeroesPreferences>(
    variant === "ready-empty"
      ? { ...DEMO_TEAM_PREFERENCES, selected: [] }
      : DEMO_TEAM_PREFERENCES,
  );
  const [planner, setPlanner] = useState<PlannerSnapshot>(
    INITIAL_PLANNER[variant],
  );
  const fight = variant === "turn-queue";
  const snapshot = fight ? DEMO_TURN_QUEUE_SNAPSHOT : DEMO_TEAM_SNAPSHOT;
  const readyOpen = variant !== "follow" && !fight;
  const plan = {
    planner,
    now: () => 0,
    onPlan: () => {
      setPlanner(DEMO_PLANNER_READY);
      return { ok: true as const, plan: DEMO_PLAN };
    },
    onRun: noop,
    onCancelPlan: () => setPlanner(DEMO_PLANNER_IDLE),
  };
  return (
    <>
      {fight && (
        <div className={styles.world} data-heroes-demo="world">
          <TurnQueueStrip
            snapshot={snapshot}
            portraitUrl={portraitUrl}
            onSelect={noop}
          />
        </div>
      )}
      <HeroesPanel
        snapshot={snapshot}
        cards={fight ? DEMO_HERO_CARDS : WORLD_CARDS}
        preferences={preferences}
        portraitModifier="Ctrl"
        portraitUrl={portraitUrl}
        readySection={
          <ReadySection
            enabled
            defaultOpen={readyOpen}
            sessions={snapshot.sessions}
            preferences={preferences}
            onPreferencesChange={setPreferences}
            onStop={noop}
            onClassicCommands={noop}
            {...plan}
          />
        }
        followSection={
          <FollowSection
            enabled
            defaultOpen={variant === "follow"}
            preferences={preferences}
            onPreferencesChange={setPreferences}
            follow={DEMO_FOLLOW_SNAPSHOT}
            onGather={noop}
            {...plan}
          />
        }
        follow={fight ? null : DEMO_FOLLOW_SNAPSHOT}
        onResumeFollow={noop}
        onClose={noop}
        onSetEnabled={noop}
        onAddAccount={noop}
        onSetAutoSwitch={noop}
        onSetLocked={noop}
        onConnectTeam={noop}
        onSelect={noop}
        onConnect={noop}
        onDisconnect={noop}
        onRemove={noop}
        onEditAccount={noop}
        onPreferencesChange={setPreferences}
      />
    </>
  );
}

/** Sprint 20 (T12): pestaña «Inventarios» sobre el equipo de prueba. */
function InventoriesDemo({
  variant,
  portraitUrl,
}: {
  variant: "inventories" | "inventories-progress";
  portraitUrl: (session: HeroSessionView) => string | null;
}): ReactElement {
  const [preferences, setPreferences] = useState<HeroesPreferences>(
    DEMO_TEAM_PREFERENCES,
  );
  const running = variant === "inventories-progress";
  return (
    <HeroesPanel
      snapshot={DEMO_TEAM_SNAPSHOT}
      cards={WORLD_CARDS}
      preferences={preferences}
      portraitModifier="Ctrl"
      portraitUrl={portraitUrl}
      tab="inventories"
      inventoriesTab={
        <InventoriesTab
          heroes={DEMO_INVENTORY_HEROES}
          transfer={running ? DEMO_INVENTORY_PROGRESS : null}
          onSend={noop}
          initialMarks={[101, 104, 108, 109, 113]}
        />
      }
      onClose={noop}
      onSetEnabled={noop}
      onAddAccount={noop}
      onSetAutoSwitch={noop}
      onSetLocked={noop}
      onConnectTeam={noop}
      onSelect={noop}
      onConnect={noop}
      onDisconnect={noop}
      onRemove={noop}
      onEditAccount={noop}
      onPreferencesChange={setPreferences}
    />
  );
}

const SERVERS = [
  { id: 1, name: "Jiva" },
  { id: 2, name: "Pippop" },
];

function PanelDemo({
  variant,
  portraitUrl,
}: {
  variant: Exclude<
    HeroesDemoVariant,
    "cards" | "inventories" | "inventories-progress" | TeamDemoVariant
  >;
  portraitUrl: (session: HeroSessionView) => string | null;
}): ReactElement {
  const [controls, setControls] = useState<HeroesControls>(
    DEFAULT_HEROES_CONTROLS,
  );
  const [roster, setRoster] = useState<HeroesRoster>(DEMO_HEROES_ROSTER);
  return (
    <>
      <HeroesPanel
        snapshot={
          variant === "disabled" ? DEMO_HEROES_DISABLED : DEMO_HEROES_SNAPSHOT
        }
        {...(variant === "shortcuts" ? { tab: "shortcuts" as const } : {})}
        shortcutsTab={
          <ShortcutsTab controls={controls} onChange={setControls} />
        }
        compositionsSection={
          <CompositionsSection
            roster={roster}
            snapshot={DEMO_HEROES_SNAPSHOT}
            preferences={DEMO_HEROES_PREFERENCES}
            onRosterChange={setRoster}
            onConnectComposition={noop}
            defaultOpen={variant === "compositions"}
          />
        }
        cards={DEMO_HERO_CARDS}
        preferences={DEMO_HEROES_PREFERENCES}
        portraitModifier={controls.portraitModifier}
        portraitUrl={portraitUrl}
        onClose={noop}
        onSetEnabled={noop}
        onAddAccount={noop}
        onSetAutoSwitch={noop}
        onSetLocked={noop}
        onConnectTeam={noop}
        onSelect={noop}
        onConnect={noop}
        onDisconnect={noop}
        onRemove={noop}
        onEditAccount={noop}
        onPreferencesChange={noop}
      />
      {variant === "account" && (
        <AccountDialog
          open
          secretsAvailable
          servers={SERVERS}
          initial={{
            label: "Loot-Un",
            account: "loot-un",
            remember: true,
            serverId: 2,
            characterId: "102",
          }}
          onCancel={noop}
          onSubmit={noop}
        />
      )}
    </>
  );
}

/** Instala el gancho; devuelve la baja. */
const RARITY_DEMO: readonly (readonly [
  "common" | "rare" | "epic" | "legendary",
  string,
])[] = [
  ["common", "Común"],
  ["rare", "Rara"],
  ["epic", "Épica"],
  ["legendary", "Legendaria"],
];

/** Sprint 29, T9: un hueco por rareza en los tres tamaños, para `sprint29-rarity.spec.ts`. */
function RaritySlotsDemo(): ReactElement {
  return (
    <div className={styles.raritySlots} data-heroes-demo="rarity-slots">
      {(["s", "m", "l"] as const).map((size) =>
        RARITY_DEMO.map(([rarity, label]) => (
          <ItemSlot
            key={`${size}-${rarity}`}
            size={size}
            item={{
              icon: "",
              marker: label.slice(0, 2),
              name: label,
              rarity,
              quantity: size === "m" ? 12 : 1,
            }}
          />
        )),
      )}
    </div>
  );
}

export function installHeroesDemo(assetsBaseUrl: string): () => void {
  let root: Root | null = null;
  let host: HTMLDivElement | null = null;
  const portraitUrl = (session: HeroSessionView): string | null => {
    const classId = session.character?.classId ?? null;
    return classId === null
      ? null
      : `${assetsBaseUrl}artworks/symbols/${classId}.webp`;
  };
  const unmount = (): void => {
    root?.unmount();
    host?.remove();
    root = null;
    host = null;
  };
  window.__dcHeroesDemo = (variant) => {
    unmount();
    if (variant === null) return;
    const stage = document.querySelector("[data-stage]");
    if (stage === null) throw new Error("__dcHeroesDemo: falta [data-stage]");
    host = document.createElement("div");
    host.className = styles.layer ?? "";
    stage.appendChild(host);
    root = createRoot(host);
    root.render(
      <ContextMenuProvider>
        <Demo variant={variant} portraitUrl={portraitUrl} />
      </ContextMenuProvider>,
    );
  };
  return () => {
    unmount();
    delete window.__dcHeroesDemo;
  };
}
