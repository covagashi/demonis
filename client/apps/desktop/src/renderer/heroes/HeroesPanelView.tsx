/**
 * Panel Héroes montado en la app (sprint 19; `docs/heroes.md` §9.4): une los componentes
 * presentacionales de `@dc/ui` (T8 y T9) con el gestor, el lanzador, el almacén y las credenciales
 * que da `HeroesHost` (`HeroesPanelApi`). Lo pinta `HeroesPanelSlot` con `renderPanel`.
 *
 * Solo llama a métodos del gestor (`select`, `connect`, `disconnect`, `remove`, `setAutoSwitch`,
 * `setLocked`) y del lanzador (`connectTeam`); nunca toca el mundo ni las sesiones (§2).
 */

import {
  type Composition,
  HERO_PROFILE_KEYS,
  type HeroesPreferences,
  type HeroesRoster,
  type HeroSessionView,
  type LangData,
  PRIMARY_SESSION_ID,
  type RosterSlot,
  type SessionId,
  selectServerList,
} from "@dc/game-core";
import {
  AccountDialog,
  type AccountInitial,
  type AccountSubmit,
  CompositionsSection,
  HeroesPanel,
  ShortcutsTab,
} from "@dc/ui";
import { type ReactElement, useCallback, useMemo, useState } from "react";

import { type HeroesPanelApi, useHeroCards, useHeroes } from "./HeroesHost";
import { restoreRows } from "./restoreRows";

export interface HeroesPanelViewProps {
  readonly api: HeroesPanelApi;
  readonly lang: LangData;
  /** `dca://assets/`: icono de clase de cada tarjeta. */
  readonly assetsBaseUrl: string;
}

type DialogState =
  | { readonly mode: "closed" }
  | { readonly mode: "add" }
  | {
      readonly mode: "edit";
      readonly id: SessionId;
      readonly initial: AccountInitial;
    };

/** Llama a un método del gestor que puede lanzar por una precondición (§4.3); el panel no cae. */
function attempt(run: () => unknown): void {
  try {
    const result = run();
    if (result instanceof Promise) result.catch(() => {});
  } catch {
    // Precondición incumplida (fila desconectada, modo apagado…): no hay nada que hacer.
  }
}

function slotOf(roster: HeroesRoster, profileKey: string): RosterSlot | null {
  return roster.slots.find((s) => s.profileKey === profileKey) ?? null;
}

/** Hueco del roster con los datos del diálogo (sin la contraseña, que va a `secrets`). */
function withSlot(
  roster: HeroesRoster,
  profileKey: string,
  value: AccountSubmit,
): HeroesRoster {
  const slot: {
    profileKey: string;
    label: string;
    serverId?: number;
    characterId?: string;
  } = { profileKey, label: value.label };
  if (value.serverId !== null) slot.serverId = value.serverId;
  if (value.characterId !== null) slot.characterId = value.characterId;
  const exists = roster.slots.some((s) => s.profileKey === profileKey);
  return {
    ...roster,
    slots: exists
      ? roster.slots.map((s) => (s.profileKey === profileKey ? slot : s))
      : [...roster.slots, slot],
  };
}

export function HeroesPanelView({
  api,
  lang,
  assetsBaseUrl,
}: HeroesPanelViewProps): ReactElement {
  const { controller, roster, preferences, controls, secrets } = api;
  const { manager, launcher } = controller;
  const snapshot = useHeroes();
  const ids = useMemo(
    () => snapshot.sessions.map((s) => s.id),
    [snapshot.sessions],
  );
  const cards = useHeroCards(ids);
  const [dialog, setDialog] = useState<DialogState>({ mode: "closed" });
  const [secretsAvailable, setSecretsAvailable] = useState(true);

  const portraitUrl = useCallback(
    (session: HeroSessionView): string | null => {
      const classId = session.character?.classId ?? null;
      return classId === null
        ? null
        : `${assetsBaseUrl}artworks/symbols/${classId}.webp`;
    },
    [assetsBaseUrl],
  );

  // Servidores conocidos de la principal (`AH`) para el diálogo de cuenta. El panel se vuelve a
  // pintar con cualquier cambio de sesión (`useHeroCards`), así que el estado está al día.
  const primaryState = controller.sessionState(PRIMARY_SESSION_ID);
  const servers = useMemo(
    () =>
      primaryState === null
        ? []
        : selectServerList(primaryState, lang).map((s) => ({
            id: s.id,
            name: s.name,
          })),
    [primaryState, lang],
  );

  /** Perfiles guardados (sin la principal) cuya fila no existe o está desconectada. */
  const savedDisconnected = useMemo(
    () =>
      roster.slots
        .map((s) => s.profileKey)
        .filter((key) => {
          if (key === HERO_PROFILE_KEYS[PRIMARY_SESSION_ID]) return false;
          const row = snapshot.sessions.find((r) => r.profileKey === key);
          return row === undefined || row.status === "disconnected";
        }),
    [roster.slots, snapshot.sessions],
  );

  /** Crea las filas que falten y conecta los perfiles con el lanzador (escalonado, C1). */
  const connectProfiles = useCallback(
    (
      profileKeys: readonly string[],
      labels?: ReadonlyMap<string, string>,
      characters?: ReadonlyMap<string, string>,
    ) => {
      if (!manager.enabled) api.setEnabled(true);
      restoreRows(
        manager,
        roster.slots,
        profileKeys,
        (key) => labels?.get(key) ?? key,
      );
      void launcher.connectTeam(profileKeys, characters).catch(() => {});
    },
    [api, launcher, manager, roster.slots],
  );

  const openEdit = useCallback(
    (id: SessionId) => {
      const row = snapshot.sessions.find((r) => r.id === id);
      if (row === undefined) return;
      const slot = slotOf(roster, row.profileKey);
      void (async () => {
        const stored = (await secrets?.stored(row.profileKey)) ?? {
          account: null,
          remembered: false,
        };
        setDialog({
          mode: "edit",
          id,
          initial: {
            label: slot?.label ?? row.label,
            account: stored.account ?? "",
            remember: stored.remembered,
            serverId: slot?.serverId,
            characterId: slot?.characterId ?? row.character?.id,
          },
        });
      })();
    },
    [roster, secrets, snapshot.sessions],
  );

  const submitAccount = useCallback(
    (value: AccountSubmit) => {
      const current = dialog;
      setDialog({ mode: "closed" });
      let id: SessionId;
      if (current.mode === "add") {
        try {
          id = manager.add(value.label);
        } catch {
          return;
        }
      } else if (current.mode === "edit") {
        id = current.id;
        const row = manager.snapshot().sessions.find((r) => r.id === id);
        // El gestor no renombra filas: una fila desconectada se recrea con la etiqueta nueva en
        // su mismo hueco; una conectada ya muestra el nombre de su personaje.
        if (
          row !== undefined &&
          !row.primary &&
          row.status === "disconnected" &&
          row.label !== value.label
        ) {
          attempt(() => manager.remove(id));
          restoreRows(manager, [
            { profileKey: row.profileKey, label: value.label },
          ]);
        }
      } else {
        return;
      }
      const profileKey = HERO_PROFILE_KEYS[id];
      if (profileKey === undefined) return;
      void api.saveRoster((now) => withSlot(now, profileKey, value));
      if (secrets === null) return;
      void secrets
        .save({
          profileKey,
          account: value.account,
          password: value.password,
          remember: value.remember,
        })
        .then((result) => {
          if (result.unavailable) setSecretsAvailable(false);
        });
    },
    [api, dialog, manager, secrets],
  );

  const removeRow = useCallback(
    (id: SessionId) => {
      const row = snapshot.sessions.find((r) => r.id === id);
      if (row === undefined || row.primary) return;
      // Solo `remove` olvida un hueco: fuera del roster, de los secretos y del gestor.
      void api.saveRoster((now) => ({
        ...now,
        slots: now.slots.filter((s) => s.profileKey !== row.profileKey),
      }));
      void secrets?.forget(row.profileKey);
      attempt(() => manager.remove(id));
    },
    [api, manager, secrets, snapshot.sessions],
  );

  const connectComposition = useCallback(
    (composition: Composition) => {
      const keys = composition.members.map((m) => m.profileKey);
      const labels = new Map(
        composition.members.map((m) => [m.profileKey, m.label] as const),
      );
      // Cada miembro entra con el personaje de la composición (`expectedCharacter`), no con el
      // guardado en su hueco (`team-compositions.cjs::activate`).
      const characters = new Map(
        composition.members.map((m) => [m.profileKey, m.character] as const),
      );
      connectProfiles(keys, labels, characters);
    },
    [connectProfiles],
  );

  const onPreferencesChange = useCallback(
    (next: HeroesPreferences) => {
      void api.savePreferences(next);
    },
    [api],
  );

  return (
    <>
      <HeroesPanel
        snapshot={snapshot}
        cards={cards}
        preferences={preferences}
        portraitModifier={controls.portraitModifier}
        portraitUrl={portraitUrl}
        storeError={api.storeError !== null}
        teamConnectable={snapshot.enabled && savedDisconnected.length > 0}
        shortcutsTab={
          <ShortcutsTab
            controls={controls}
            onChange={(next) => {
              void api.saveControls(next);
            }}
            onRecordingChange={api.setRecording}
          />
        }
        compositionsSection={
          <CompositionsSection
            roster={roster}
            snapshot={snapshot}
            preferences={preferences}
            onRosterChange={(next) => {
              void api.saveRoster(next);
            }}
            onConnectComposition={connectComposition}
          />
        }
        onClose={api.close}
        onSetEnabled={api.setEnabled}
        onAddAccount={() => setDialog({ mode: "add" })}
        onSetAutoSwitch={(v) => attempt(() => manager.setAutoSwitch(v))}
        onSetLocked={(v) => attempt(() => manager.setLocked(v))}
        onConnectTeam={() => connectProfiles(savedDisconnected)}
        onSelect={(id) => attempt(() => manager.select(id))}
        onConnect={(id) => attempt(() => manager.connect(id))}
        onDisconnect={(id) => attempt(() => manager.disconnect(id))}
        onRemove={removeRow}
        onEditAccount={openEdit}
        onPreferencesChange={onPreferencesChange}
      />
      <AccountDialog
        open={dialog.mode !== "closed"}
        initial={dialog.mode === "edit" ? dialog.initial : undefined}
        secretsAvailable={secrets !== null && secretsAvailable}
        servers={servers}
        onCancel={() => setDialog({ mode: "closed" })}
        onSubmit={submitAccount}
      />
    </>
  );
}
