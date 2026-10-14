import {
  createSpriteLibrary,
  createTileLibrary,
  type SpriteLibrary,
  type TileLibrary,
} from "@dc/assets-runtime";
import {
  createActorLang,
  diffWorld,
  EMPTY_LANG,
  type LangData,
  type SessionState,
  selectWorldModel,
  type WorldModel,
} from "@dc/game-core";
import {
  createWorldView,
  type SceneStats,
  type WorldView,
  type WorldViewHooks,
  type WorldViewOptions,
} from "@dc/world";
import { type ReactElement, useEffect, useMemo, useRef, useState } from "react";

import "./world.css";
import { PerfBadge } from "./PerfBadge";
import { WorldOverlay } from "./WorldOverlay";
import { worldStatus } from "./worldStatus";

export interface WorldHostProps {
  /** Estado de la sesión activa; `null` si no hay ninguna. */
  state: SessionState | null;
  /** `window.dc.assetsBaseUrl` (`"dca://assets/"`). */
  assetsBaseUrl: string;
  /** Lang de la cuenta: nombres, accesorios y monturas de los actores (sprint 13). */
  lang?: LangData;
  /** Botón «Reintentar» del estado de error: el llamador reenvía `GD` por la sesión. */
  onRetry(sessionId: string): void;
  /** Contador de fps y tiempos de escena (desarrollo). */
  showPerf?: boolean;
  /** Para los tests sin WebGL. */
  createView?: (options: WorldViewOptions, hooks: WorldViewHooks) => WorldView;
  createLibrary?: (baseUrl: string) => TileLibrary;
  /** Biblioteca de sprites (una por ventana, sprint 13); `null` = sin actores. */
  createSprites?: ((baseUrl: string) => SpriteLibrary) | null;
}

/** Modelo sin mapa para limpiar la escena cuando no hay sesión. */
const NO_SESSION: WorldModel = {
  sessionId: "none",
  map: null,
  actors: new Map(),
};

/**
 * Monta un único `WorldView` y una única `TileLibrary` para toda la ventana (README de
 * `@dc/world`, §12): al cambiar de sesión activa llama a `showSession` y, dentro de la misma
 * sesión, aplica `diffWorld(prev, next)`. Los estados vacío, cargando y error se superponen al
 * lienzo. `Ctrl+G` alterna la rejilla.
 *
 * `StrictMode` monta, desmonta y vuelve a montar el efecto de inmediato: la vista se crea en un
 * `setTimeout(0)` que el desmontaje cancela, así que nunca hay dos aplicaciones Pixi vivas.
 */
export function WorldHost({
  state,
  assetsBaseUrl,
  onRetry,
  showPerf = false,
  createView = createWorldView,
  createLibrary = createTileLibrary,
  createSprites = createSpriteLibrary,
  lang = EMPTY_LANG,
}: WorldHostProps): ReactElement {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<WorldView | null>(null);
  const [building, setBuilding] = useState(false);
  const [stats, setStats] = useState<SceneStats | null>(null);
  const gridRef = useRef(false);
  const shown = useRef<{ view: WorldView; model: WorldModel } | null>(null);
  const generation = useRef(0);

  // Un `ActorLang` por lang: la memoización de los selectores de actores va por su identidad.
  const actorLang = useMemo(() => createActorLang(lang), [lang]);
  const model = useMemo(
    () => (state === null ? NO_SESSION : selectWorldModel(state, actorLang)),
    [state, actorLang],
  );
  const status = worldStatus(state);

  // Ciclo de vida de la vista: una por montaje real del componente.
  useEffect(() => {
    const parent = canvasRef.current;
    if (parent === null) return;
    let created: WorldView | null = null;
    const timer = setTimeout(() => {
      const library = createLibrary(assetsBaseUrl);
      // Calienta `tiles.json` y los atlas antes de que llegue el primer mapa.
      void library.ready().catch(() => {});
      const sprites = createSprites?.(assetsBaseUrl);
      const next = createView(
        {
          animate: true,
          showGrid: gridRef.current,
          assets: library,
          ...(sprites === undefined ? {} : { sprites }),
        },
        {
          onSceneBuilt: setStats,
          warn: (message) => console.warn(message),
        },
      );
      created = next;
      void next.mount(parent);
      setView(next);
    }, 0);
    return () => {
      clearTimeout(timer);
      created?.destroy();
      shown.current = null;
      setView(null);
    };
  }, [assetsBaseUrl, createView, createLibrary, createSprites]);

  // Modelo de la sesión activa a la vista.
  useEffect(() => {
    if (view === null) return;
    const prev = shown.current;
    const sameView = prev !== null && prev.view === view;
    let rebuilt = false;
    if (!sameView || prev.model.sessionId !== model.sessionId) {
      view.showSession(model);
      rebuilt = true;
    } else {
      for (const diff of diffWorld(prev.model, model)) {
        view.apply(diff);
        if (diff.kind === "map.replaced") rebuilt = true;
      }
    }
    shown.current = { view, model };
    if (rebuilt && model.map !== null) {
      const mine = ++generation.current;
      setBuilding(true);
      void view.sceneReady().then(() => {
        if (generation.current === mine) setBuilding(false);
      });
    } else if (rebuilt) {
      generation.current += 1;
      setBuilding(false);
    }
  }, [view, model]);

  // Ctrl+G: rejilla (atajo de desarrollo).
  useEffect(() => {
    if (view === null) return;
    view.setGridVisible(gridRef.current);
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey && !e.altKey && !e.shiftKey && e.code === "KeyG") {
        e.preventDefault();
        gridRef.current = !gridRef.current;
        view.setGridVisible(gridRef.current);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view]);

  return (
    <div className="world-host" data-world-status={status.kind}>
      <div className="world-canvas" ref={canvasRef} />
      <WorldOverlay
        status={status}
        building={building}
        onRetry={() => {
          if (state !== null) onRetry(state.sessionId);
        }}
      />
      {showPerf ? <PerfBadge stats={stats} /> : null}
    </div>
  );
}
