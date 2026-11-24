/**
 * Ventana Logros y panel de seguidos de la sesión activa (sprint 27, T6). La ventana se abre con
 * `useWindowOpen("achievements")` (menú «+» del banner, `windowStore.ts`); el panel flotante de
 * seguidos vive siempre, se oculta en combate y lo alimentan `ZHA|P` y los ids guardados con
 * `pinnedStore` sobre `window.dc.store` (clave `demonis.achievements`, por servidor y personaje).
 *
 * Los ids seguidos se refrescan (`achievementPinnedRefresh`) al cargarlos, al abrir la ventana y
 * cuando cambia el número de logros por reclamar (un `ZHA|N` con otro valor: logro desbloqueado o
 * reclamado). Todas las peticiones salen por `session.do`, que las pasa por la cola de comandos.
 *
 * Sprint 63 (T8): los textos del servidor (catálogo en francés) se cambian por los de
 * `demonis/achievements/texts.es.json` (etapa `demonis-achievements-texts`) antes de pintarlos. La
 * ventana espera a tenerlos (o a saber que no hay) para no enseñar el francés un instante.
 */

import {
  type AchievementsStoreBackend,
  achievementIconFiles,
  createAchievementLocalizer,
  type Intent,
  type IntentResult,
  pinnedStore,
  type SessionState,
  selectAchievementCategories,
  selectAchievementPage,
  selectClaimableBadge,
  togglePinned,
  translateAchievementQuery,
} from "@dc/game-core";
import {
  AchievementsWindow,
  PinnedAchievements,
  useActiveSessionDo,
} from "@dc/ui";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { withDeferredSession } from "../hud/deferredSession";
import { useAchievementTexts } from "./achievementTexts";

import { setWindowOpen, useWindowOpen } from "./windowStore";

const iconFilesCache = new Map<string, Promise<ReadonlySet<string>>>();

/**
 * Rutas de `achievements/**`: de `demonis/achievements/index.json` (etapa `asset-indexes`, sprint
 * 37, unos KB) o, en assets anteriores, del `manifest.json` entero (5,5 MB, que la web no publica).
 * Vacío si no se puede leer ninguno (sin iconos).
 */
async function readIconFiles(
  assetsBaseUrl: string,
): Promise<ReadonlySet<string>> {
  const index = await fetch(`${assetsBaseUrl}demonis/achievements/index.json`);
  if (index.ok) {
    const { files } = (await index.json()) as { files?: unknown };
    if (Array.isArray(files)) {
      return new Set(files.filter((f): f is string => typeof f === "string"));
    }
  }
  const response = await fetch(`${assetsBaseUrl}manifest.json`);
  if (!response.ok) throw new Error(`manifest ${response.status}`);
  const manifest = (await response.json()) as { files: Record<string, string> };
  return achievementIconFiles(manifest);
}

function loadIconFiles(assetsBaseUrl: string): Promise<ReadonlySet<string>> {
  let promise = iconFilesCache.get(assetsBaseUrl);
  if (promise === undefined) {
    promise = readIconFiles(assetsBaseUrl).catch(() => new Set<string>());
    iconFilesCache.set(assetsBaseUrl, promise);
  }
  return promise;
}

function useIconFiles(assetsBaseUrl: string): ReadonlySet<string> | undefined {
  const [files, setFiles] = useState<ReadonlySet<string> | undefined>();
  useEffect(() => {
    let alive = true;
    void loadIconFiles(assetsBaseUrl).then((loaded) => {
      if (alive) setFiles(loaded);
    });
    return () => {
      alive = false;
    };
  }, [assetsBaseUrl]);
  return files;
}

/** `window.dc.store` con el tipo que pide `pinnedStore`. */
function backend(): AchievementsStoreBackend | null {
  const store = window.dc?.store;
  if (store === undefined) return null;
  return {
    get: (key) => store.get(key),
    set: (key, value) => store.set(key, value),
  };
}

function AchievementsHostBody({
  assetsBaseUrl,
  state,
}: {
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const open = useWindowOpen("achievements");
  const iconFiles = useIconFiles(assetsBaseUrl);
  const texts = useAchievementTexts(assetsBaseUrl);
  const localizer = useMemo(
    () =>
      texts === undefined
        ? undefined
        : texts === null
          ? null
          : createAchievementLocalizer(texts),
    [texts],
  );
  const lastQueryRef = useRef<{ sent: string; display: string } | null>(null);
  const handleIntent = useCallback(
    (intent: Intent): IntentResult => {
      if (intent.type === "achievementsOpen") {
        lastQueryRef.current = null;
        return send(intent);
      }
      if (intent.type === "achievementsList") {
        const trimmed = (intent.query ?? "").trim();
        if (trimmed === "" || texts == null) {
          lastQueryRef.current = null;
          return send(intent);
        }
        const sent = translateAchievementQuery(trimmed, texts);
        lastQueryRef.current = { sent, display: trimmed };
        return send({ ...intent, query: sent });
      }
      return send(intent);
    },
    [send, texts],
  );
  const store = useMemo(() => {
    const b = backend();
    return b === null ? null : pinnedStore(b);
  }, []);
  const [pinnedVisible, setPinnedVisible] = useState(true);
  const [pinned, setPinned] = useState<{ key: string; ids: number[] } | null>(
    null,
  );

  const serverId = state?.account?.selectedServerId ?? 0;
  const charId = state?.character?.id ?? null;
  const world = state !== null && state.phase === "world" && charId !== null;
  const key = world ? `${serverId}:${charId}` : null;
  const claimable = state?.demonis.achievements.claimable ?? null;

  // Carga de los seguidos al entrar un personaje.
  useEffect(() => {
    if (key === null || charId === null) return;
    let alive = true;
    const ids =
      store === null
        ? Promise.resolve<number[]>([])
        : store.load(serverId, charId);
    void ids.then((loaded) => {
      if (alive)
        setPinned((prev) => (prev?.key === key ? prev : { key, ids: loaded }));
    });
    return () => {
      alive = false;
    };
  }, [key, serverId, charId, store]);

  const ids = pinned !== null && pinned.key === key ? pinned.ids : null;
  const idsKey = ids === null ? null : ids.join(",");

  // Refresco de `ZHA|P`: al cargar los ids, al abrir la ventana y con cada cambio de reclamables.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `claimable` y `open` solo disparan el refresco
  useEffect(() => {
    // Sin seguidos no se pide nada: el panel filtra por `ids` y no hace falta vaciar `pinned`.
    if (ids === null || ids.length === 0) return;
    send({ type: "achievementPinnedRefresh", ids });
  }, [idsKey, claimable, open, send]);

  const toggle = useCallback(
    (id: number) => {
      if (ids === null || key === null || charId === null) return;
      const next = togglePinned(ids, id);
      setPinned({ key, ids: next });
      void store?.save(serverId, charId, next);
    },
    [ids, key, charId, serverId, store],
  );

  if (state === null || !world || ids === null || localizer === undefined)
    return null;
  const localized =
    localizer === null
      ? state.demonis.achievements
      : localizer(state.demonis.achievements);
  const lastQuery = lastQueryRef.current;
  const achievements =
    localized.list !== null &&
    lastQuery !== null &&
    localized.list.query === lastQuery.sent &&
    localized.list.query !== lastQuery.display
      ? {
          ...localized,
          list: { ...localized.list, query: lastQuery.display },
        }
      : localized;
  const view: SessionState = {
    ...state,
    demonis: { ...state.demonis, achievements },
  };
  const fighting = state.fight !== null || state.exchange !== null;
  return (
    <>
      {open && (
        <AchievementsWindow
          key={state.sessionId}
          characterName={state.character?.name ?? ""}
          achievements={achievements}
          categories={selectAchievementCategories(view)}
          page={selectAchievementPage(view)}
          claimable={selectClaimableBadge(view)}
          fighting={fighting}
          pinnedIds={ids}
          pinnedVisible={pinnedVisible}
          onTogglePin={toggle}
          onTogglePinnedVisible={() => setPinnedVisible((v) => !v)}
          onIntent={handleIntent}
          onClose={() => setWindowOpen("achievements", false)}
          assetsBaseUrl={assetsBaseUrl}
          iconFiles={iconFiles}
        />
      )}
      <PinnedAchievements
        pinned={achievements.pinned}
        ids={ids}
        fighting={state.fight !== null}
        visible={pinnedVisible}
        onUnpin={toggle}
      />
    </>
  );
}

export const AchievementsHost = withDeferredSession(AchievementsHostBody);
