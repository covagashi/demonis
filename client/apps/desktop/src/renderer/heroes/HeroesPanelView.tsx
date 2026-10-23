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
  FollowSection,
  HeroesPanel,
  InventoriesTab,
  isSelectedForActions,
  ReadySection,
  ShortcutsTab,
} from "@dc/ui";
import {
  type ReactElement,
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { type HeroesPanelApi, useHeroCards, useHeroes } from "./HeroesHost";
import { inventoryHeroes } from "./inventoryView";
import { restoreRows } from "./restoreRows";

/** Algo con `snapshot()` y `on("change")` (orquestadores del sprint 20). */
interface SnapshotSource<T> {
  snapshot(): T;
  on(event: "change", cb: (snapshot: T) => void): () => void;
}

const NO_SNAPSHOT = (): null => null;
const NO_SUBSCRIBE = (): (() => void) => () => {};

/** `useSyncExternalStore` sobre una fuente que puede faltar (orquestador aún no creado). */
function useOptionalSnapshot<T>(source: SnapshotSource<T> | null): T | null {
  const subscribe = useMemo(
    () =>
      source === null
        ? NO_SUBSCRIBE
        : (cb: () => void) => source.on("change", () => cb()),
    [source],
  );
  const read = useMemo(
    () => (source === null ? NO_SNAPSHOT : () => source.snapshot()),
    [source],
  );
  return useSyncExternalStore(subscribe, read, read);
}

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
  const { controller, roster, preferences, controls, secrets, team } = api;
  const transferSource = api.transfer ?? null;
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
      const followChanged = next.follow !== preferences.follow;
      void api.savePreferences(next).then((saved) => {
        // Formación, gráficos o miembros nuevos: `world-follow` se vuelve a sincronizar (T8).
        if (saved.ok && followChanged) team?.follow?.invalidate();
      });
    },
    [api, preferences.follow, team],
  );

  // Sprint 20 (T11): planificador, seguimiento y comandos clásicos, si el host ya los creó.
  const planner = useOptionalSnapshot(team?.planner ?? null);
  const follow = useOptionalSnapshot(team?.follow ?? null);
  const preparation = useOptionalSnapshot(team?.preparation ?? null);
  const transferProgress = useOptionalSnapshot(transferSource);
  const stopRef = useRef(false);
  const planControls = useMemo(() => {
    const orchestrator = team?.planner;
    if (orchestrator === undefined) return { planner: null };
    return {
      planner,
      onPlan: (kind: Parameters<typeof orchestrator.plan>[0]) =>
        orchestrator.plan(kind),
      onRun: (token: string) => {
        stopRef.current = false;
        void orchestrator
          .run(token, { shouldStop: () => stopRef.current })
          .catch(() => {});
      },
      onCancelPlan: (token: string) => orchestrator.cancel(token),
    };
  }, [team, planner]);
  const worldFollow = team?.follow ?? null;
  const teamPreparation = team?.preparation ?? null;
  /** «Reunir a pie»: los seleccionados para las acciones, menos el maestro efectivo. */
  const gather = useMemo(() => {
    if (worldFollow === null) return undefined;
    return () => {
      const leader = worldFollow.leader()?.id ?? null;
      const ids = snapshot.sessions
        .filter(
          (s) =>
            s.id !== leader &&
            s.status === "connected" &&
            isSelectedForActions(preferences, s),
        )
        .map((s) => s.id);
      if (ids.length > 0) worldFollow.gather(ids);
    };
  }, [worldFollow, snapshot.sessions, preferences]);

  // Pestaña «Inventarios» (T12): los inventarios salen de las sesiones conectadas; el panel se
  // vuelve a pintar con cualquier cambio de sesión (`useHeroCards`).
  const inventories = inventoryHeroes(
    snapshot.sessions,
    (id) => controller.sessionState(id),
    lang,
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
        inventoriesTab={
          <InventoriesTab
            heroes={inventories}
            transfer={transferProgress}
            onSend={
              transferSource === null
                ? null
                : (request) => {
                    void transferSource.run(request).catch(() => {});
                  }
            }
          />
        }
        readySection={
          <ReadySection
            enabled={snapshot.enabled}
            sessions={snapshot.sessions}
            preferences={preferences}
            onPreferencesChange={onPreferencesChange}
            {...planControls}
            onStop={() => {
              stopRef.current = true;
            }}
            {...(teamPreparation === null
              ? {}
              : {
                  onClassicCommands: (includeDrop: boolean) => {
                    void teamPreparation.run(includeDrop).catch(() => {});
                  },
                  preparation,
                })}
          />
        }
        followSection={
          <FollowSection
            enabled={snapshot.enabled}
            preferences={preferences}
            onPreferencesChange={onPreferencesChange}
            follow={follow}
            {...planControls}
            {...(gather === undefined ? {} : { onGather: gather })}
          />
        }
        follow={follow}
        {...(worldFollow === null
          ? {}
          : { onResumeFollow: (id: SessionId) => worldFollow.resume(id) })}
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
