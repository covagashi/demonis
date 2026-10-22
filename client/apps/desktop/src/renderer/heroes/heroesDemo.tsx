/**
 * `window.__dcHeroesDemo(variant)` (sprint 19, T8): monta el panel Héroes con el equipo de prueba de
 * `@dc/ui` (`DEMO_HEROES_*`) sobre el lienzo, para las capturas de
 * `e2e/visual/heroes.spec.ts`. Solo existe en modo de pruebas (`NODE_ENV=test`, como
 * `window.__dcTest`); el panel de verdad lo monta `HeroesHost` (T7) con el gestor.
 *
 * Variantes: `team` (8 héroes con el modo activo), `disabled` (modo apagado) y `cards` (las 8
 * tarjetas en rejilla, una por estado).
 */

import type { HeroSessionView } from "@dc/game-core";
import {
  ContextMenuProvider,
  DEMO_HERO_CARDS,
  DEMO_HEROES_DISABLED,
  DEMO_HEROES_PREFERENCES,
  DEMO_HEROES_SNAPSHOT,
  HeroCard,
  HeroesPanel,
  isPlannedMaster,
  isSelectedForActions,
} from "@dc/ui";
import type { ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";

import styles from "./heroesDemo.module.css";

export type HeroesDemoVariant = "team" | "disabled" | "cards";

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
  return (
    <HeroesPanel
      snapshot={
        variant === "team" ? DEMO_HEROES_SNAPSHOT : DEMO_HEROES_DISABLED
      }
      cards={DEMO_HERO_CARDS}
      preferences={DEMO_HEROES_PREFERENCES}
      portraitModifier="Ctrl"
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
