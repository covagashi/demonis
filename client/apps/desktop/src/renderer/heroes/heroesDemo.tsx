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
 */

import {
  DEFAULT_HEROES_CONTROLS,
  type HeroesControls,
  type HeroesRoster,
  type HeroSessionView,
} from "@dc/game-core";
import {
  AccountDialog,
  CompositionsSection,
  ContextMenuProvider,
  DEMO_HERO_CARDS,
  DEMO_HEROES_DISABLED,
  DEMO_HEROES_PREFERENCES,
  DEMO_HEROES_ROSTER,
  DEMO_HEROES_SNAPSHOT,
  HeroCard,
  HeroesPanel,
  isPlannedMaster,
  isSelectedForActions,
  ShortcutsTab,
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
  | "compositions";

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
  return <PanelDemo variant={variant} portraitUrl={portraitUrl} />;
}

const SERVERS = [
  { id: 1, name: "Jiva" },
  { id: 2, name: "Pippop" },
];

function PanelDemo({
  variant,
  portraitUrl,
}: {
  variant: Exclude<HeroesDemoVariant, "cards">;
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
