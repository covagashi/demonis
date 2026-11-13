/**
 * Ventana Gladiatrool de la sesión activa (sprint 29, T10). Se abre sola con la regla de
 * `state/gladiatroolOpen.ts` de `@dc/game-core` (pregunta abierta 4): un `YGS` la abre si en los
 * 5 s anteriores la sesión envió `DR…|53000` o un `YGA`, o si llega con una partida activa y el
 * jugador no la cerró a mano en esa partida. El núcleo decide con su reloj; aquí solo se guarda,
 * por sesión, el `run.id` en el que se cerró a mano (estado de interfaz) y el último `YGS` visto.
 *
 * Las resoluciones de texto salen del lang (clases, hechizos con los 30000+ ya colgados por T5,
 * efectos, monstruos y objetos) y de `assets-out/demonis/gladiatrool/{enemies,rewards}.json`
 * (`loadGladiatroolCatalogs`) para los modelos que el lang no trae.
 */

import {
  formatEffect,
  type GladiatroolSelection,
  isGladiaRunActive,
  itemTemplateOf,
  type LangData,
  type SessionState,
  selectGladiatrool,
  shouldOpenGladiatrool,
  spellInfo,
} from "@dc/game-core";
import {
  type GladiatroolResolvers,
  GladiatroolWindow,
  useActiveSessionDo,
} from "@dc/ui";
import {
  type ReactElement,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { withDeferredSession } from "../hud/deferredSession";

import {
  type GladiatroolCatalogs,
  loadGladiatroolCatalogs,
} from "../session/lang";
import { itemIconLibrary } from "./itemIcons";
import { SpellIcon, useSpellIconAtlas } from "./spellIcons";
import { openWindow, setWindowOpen, useWindowOpen } from "./windowStore";

/** `run.id` de la partida en la que el jugador cerró la ventana a mano, por sesión. */
const closedRun = new Map<string, string>();
/** Último `seq` de `YGS` ya decidido, por sesión. */
const handledSeq = new Map<string, number>();

const catalogCache = new Map<string, Promise<GladiatroolCatalogs>>();

function useCatalogs(assetsBaseUrl: string): GladiatroolCatalogs | null {
  const [catalogs, setCatalogs] = useState<GladiatroolCatalogs | null>(null);
  useEffect(() => {
    let alive = true;
    let promise = catalogCache.get(assetsBaseUrl);
    if (promise === undefined) {
      promise = loadGladiatroolCatalogs(assetsBaseUrl);
      catalogCache.set(assetsBaseUrl, promise);
    }
    void promise.then((loaded) => {
      if (alive) setCatalogs(loaded);
    });
    return () => {
      alive = false;
    };
  }, [assetsBaseUrl]);
  return catalogs;
}

const rec = (v: unknown): Record<string, unknown> | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined;

const str = (v: unknown): string | null =>
  typeof v === "string" && v !== "" ? v : null;

function useResolvers(
  lang: LangData,
  assetsBaseUrl: string,
  catalogs: GladiatroolCatalogs | null,
): GladiatroolResolvers {
  const atlas = useSpellIconAtlas(assetsBaseUrl);
  const library = itemIconLibrary(assetsBaseUrl);
  const version = useSyncExternalStore(
    library.subscribe,
    library.version,
    library.version,
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` renueva los iconos al llegar un atlas
  return useMemo<GladiatroolResolvers>(() => {
    const rewardItem = (id: number) =>
      rec(catalogs?.rewards?.items[String(id)]);
    return {
      className: (id) =>
        str(rec(rec(rec(lang.classes)?.G)?.[String(id)])?.sn) ?? `Clase ${id}`,
      spellName: (id) => spellInfo(id, lang, null).name,
      spellIcon: (id) => {
        const icon = spellInfo(id, lang, null).icon;
        return icon?.kind === "atlas" ? (
          <SpellIcon atlas={atlas} iconId={icon.iconId} size={32} />
        ) : null;
      },
      statEffect: (id, value) => {
        const pattern = rec(rec(rec(lang.effects)?.E)?.[String(id)])?.d;
        return typeof pattern === "string"
          ? formatEffect(pattern, [value]).trim()
          : null;
      },
      monsterName: (id) =>
        str(rec(rec(rec(lang.monsters)?.M)?.[String(id)])?.n) ??
        str(rec(catalogs?.enemies?.[String(id)])?.n),
      itemName: (id) => str(itemTemplateOf(lang, id)?.n),
      itemIcon: (id) => {
        const template = itemTemplateOf(lang, id) ?? rewardItem(id);
        const type = template?.t;
        const gfx = template?.g;
        return typeof type === "number" && typeof gfx === "number"
          ? library.url(type, gfx)
          : null;
      },
    };
  }, [lang, catalogs, atlas, library, version]);
}

function GladiatroolHostBody({
  lang,
  assetsBaseUrl,
  now,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  now: () => number;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const open = useWindowOpen("gladiatrool");
  const catalogs = useCatalogs(assetsBaseUrl);
  const resolvers = useResolvers(lang, assetsBaseUrl, catalogs);
  const gladia = useMemo<GladiatroolSelection | null>(
    () => (state === null ? null : selectGladiatrool(state)),
    [state],
  );
  const sessionId = state?.sessionId ?? null;
  const signal = state?.demonis.gladiatroolOpen ?? null;
  const run = gladia?.run ?? null;

  // Regla de apertura: se decide una vez por `YGS` (su `seq`).
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo un `YGS` nuevo decide
  useEffect(() => {
    if (sessionId === null || signal === null || signal.seq === 0) return;
    if (handledSeq.get(sessionId) === signal.seq) return;
    handledSeq.set(sessionId, signal.seq);
    if (shouldOpenGladiatrool(signal, run, closedRun.get(sessionId) ?? null))
      openWindow("gladiatrool");
  }, [sessionId, signal?.seq]);

  if (!open || state === null || gladia === null || state.phase !== "world")
    return null;
  const close = (): void => {
    if (isGladiaRunActive(run) && run !== null)
      closedRun.set(state.sessionId, run.id);
    setWindowOpen("gladiatrool", false);
  };
  return (
    <GladiatroolWindow
      key={state.sessionId}
      gladia={gladia}
      resolvers={resolvers}
      now={now}
      onIntent={send}
      onClose={close}
    />
  );
}

export const GladiatroolHost = withDeferredSession(GladiatroolHostBody);
