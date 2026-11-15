import {
  createModernDecorSource,
  createSpellFxLibrary,
  createSpriteLibrary,
  createTileLibrary,
  creatureFor,
  type ModernDecorSource,
  type SpriteLibrary,
  type TileLibrary,
} from "@dc/assets-runtime";
import {
  createActorLang,
  diffWorld,
  EMPTY_LANG,
  type Intent,
  type IntentResult,
  itemTemplateOf,
  type LangData,
  mapSubarea,
  type SessionState,
  selectWorldModel,
  type WorldModel,
  type WorldModelOptions,
} from "@dc/game-core";
import { getSettings, setSetting, t, useSetting, useShortcut } from "@dc/ui";
import {
  createWorldView,
  type SceneStats,
  type WorldView,
  type WorldViewHooks,
  type WorldViewOptions,
} from "@dc/world";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { setAudioWorldView } from "../audio/startAudio";
import { FightHintLayer } from "../fight/FightHintLayer";
import {
  patchFightUi,
  registerFightCommands,
  resetFightUi,
} from "../fight/fightUi";
import { TouchAimCard } from "../fight/TouchAimCard";
import { useTacticMode } from "../fight/tacticStore";
import { applyTacticMode } from "../fight/tacticView";
import { registerWorldContainer } from "../heroes/focus";
import { useCensor } from "../hud/censor";
import { pushFightNotice } from "../hud/fightLog";
import { itemIconLibrary } from "../panels/itemIcons";
import { openWindow } from "../panels/windowStore";
import { useFightSettings } from "../settings/useFightSettings";
import { ContextHintLayer } from "./ContextHintLayer";
import { DirectionLayer } from "./DirectionLayer";
import { HarvestLayer } from "./HarvestLayer";
import { HouseDoorLayer } from "./HouseDoorLayer";
import { recordSceneReady, recordShowSession } from "./showStats";
import { TouchHoldLayer } from "./TouchHoldLayer";
import { installWorldTestHooks } from "./testHooks";
import { useDaylight } from "./useDaylight";
import { useOverheads } from "./useOverheads";
import "./world.css";
import { PerfBadge } from "./PerfBadge";
import { useQualityProbe } from "./qualityProbe";
import { SoftwareRenderNotice } from "./SoftwareRenderNotice";
import {
  attachWorldInput,
  type WorldInputHandle,
  type WorldMenuRequest,
} from "./WorldInput";
import { WorldOverlay } from "./WorldOverlay";
import { type PopupEntry, WorldPopupMenu } from "./WorldPopupMenu";
import { registerWorldShortcuts } from "./worldShortcuts";
import { worldStatus } from "./worldStatus";

export interface WorldHostProps {
  /** Estado de la sesión activa; `null` si no hay ninguna. */
  state: SessionState | null;
  /** `window.dc.assetsBaseUrl` (`"/assets/"`). */
  assetsBaseUrl: string;
  /** Lang de la cuenta: nombres, accesorios y monturas de los actores (sprint 13). */
  lang?: LangData;
  /** Botón «Reintentar» del estado de error: el llamador reenvía `GD` por la sesión. */
  onRetry(sessionId: string): void;
  /** Contador de fps y tiempos de escena (desarrollo). */
  showPerf?: boolean;
  /** `session.do` de la sesión activa (sprint 14): clics, menú de objetos y tecla `A`. */
  onIntent?: (intent: Intent) => IntentResult;
  /**
   * Clic derecho sobre un actor (sprint 16): `x` e `y` en px de ventana, para
   * `ContextMenu.openAt`. Sin él, el botón derecho no hace nada.
   */
  onActorMenu?: (actorId: number, x: number, y: number) => void;
  /** Doble clic sobre un PNJ (sprint 22): «Hablar». `false` si no pudo y debe abrirse el menú. */
  onActorTalk?: (actorId: number) => boolean;
  /** Reloj de la sesión (`Clock.now`): dónde dibujar a un actor en movimiento. */
  now?: () => number;
  /** `false` congela las animaciones (capturas deterministas). */
  animate?: boolean;
  /** Para los tests sin WebGL. */
  createView?: (options: WorldViewOptions, hooks: WorldViewHooks) => WorldView;
  createLibrary?: (baseUrl: string) => TileLibrary;
  /** Biblioteca de sprites (una por ventana, sprint 13); `null` = sin actores. */
  createSprites?: ((baseUrl: string) => SpriteLibrary) | null;
  /**
   * Sprint 29 (T13): decorado propio de los mapas modernos de Demonis
   * (`demonis/modern-terrain/`); `null` = todos con la biblioteca global (tests).
   */
  createModernDecor?: ((baseUrl: string) => ModernDecorSource) | null;
  /**
   * Modo de pruebas (`NODE_ENV=test`, sprint 18): instala `window.__dcTest` sobre la vista y la
   * entrada de pelea (`testHooks.ts`).
   */
  testHooks?: boolean;
  /**
   * Sprint 20 (T8, `docs/heroes.md` §13.9): gráficos del seguimiento e ids de personaje del equipo
   * (`useHeroWorldTeam`); `selectWorldModel` añade el id propio. Sin él, como en el sprint 18.
   */
  heroTeam?: WorldModelOptions["heroTeam"];
  /**
   * Sprint 30 (T8): ciclo día/noche en los mapas exteriores (`docs/daynight.md`). T6 lo conecta al
   * ajuste `display.dayNight`; por defecto activado (`OptionsManager.as:6`, `NightMode: true`).
   */
  dayNight?: boolean;
}

interface MenuState {
  request: WorldMenuRequest;
  bounds: { width: number; height: number };
  entries: readonly PopupEntry[];
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

/**
 * Color `#rrggbb` de una variable CSS del documento como `edgeColor` de la vista (el renderer no
 * lee CSS); `{}` si no está definida o no es un hex de 6 cifras (la vista usa su valor por defecto).
 */
function cssColorOption(name: string): { edgeColor?: number } {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  const m = /^#([0-9a-f]{6})$/i.exec(raw);
  return m?.[1] === undefined ? {} : { edgeColor: Number.parseInt(m[1], 16) };
}

/** Modelo sin mapa para limpiar la escena cuando no hay sesión. */
const NO_SESSION: WorldModel = {
  sessionId: "none",
  map: null,
  actors: new Map(),
  fight: null,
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
/** Sprint 38 (T5): `display.textureMemory` MB para los tiles y la mitad para los sprites. */
function applyTextureBudget(
  tiles: TileLibrary,
  sprites: SpriteLibrary | undefined,
  megabytes: number,
): void {
  const bytes = megabytes * 1024 * 1024;
  tiles.setCacheBudget(bytes);
  sprites?.setCacheBudget(bytes / 2);
}

export function WorldHost({
  state,
  assetsBaseUrl,
  onRetry,
  onIntent,
  onActorMenu,
  onActorTalk,
  now,
  animate = true,
  showPerf = false,
  createView = createWorldView,
  createLibrary = createTileLibrary,
  createSprites = createSpriteLibrary,
  createModernDecor = createModernDecorSource,
  lang = EMPTY_LANG,
  testHooks = false,
  heroTeam,
  dayNight = true,
}: WorldHostProps): ReactElement {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<WorldView | null>(null);
  const [building, setBuilding] = useState(false);
  const [stats, setStats] = useState<SceneStats | null>(null);
  const statsRef = useRef<SceneStats | null>(null);
  statsRef.current = stats;
  const shown = useRef<{ view: WorldView; model: WorldModel } | null>(null);
  const generation = useRef(0);
  const hostRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const input = useRef<WorldInputHandle | null>(null);
  // Sprint 18: el modo Criaturas y el lang completo (comandos de efectos) entran en el modelo; la
  // entrada de pelea lee `advancedLos`.
  const fightSettings = useFightSettings(state?.fight?.fighters.size);
  const { creatures } = fightSettings;
  // Sprint 30 (T6a): ajustes de pantalla y de clics en caliente.
  const showGrid = useSetting("display.showGrid");
  const fpsCap = useSetting("display.fpsCap");
  // Sprint 38 (T2 y T5): resolución interna, decorado, efectos de hechizo y techo de texturas.
  const renderScale = useSetting("display.renderScale");
  const decorAnimations = useSetting("display.decorAnimations");
  const spellEffects = useSetting("combat.spellEffects");
  const textureMemory = useSetting("display.textureMemory");
  // Sprint 51 (H46): transparencia de jugadores y animaciones de pelea.
  const transparentPlayers = useSetting("display.transparentPlayers");
  const fightAnimations = useSetting("combat.fightAnimations");
  const libraries = useRef<{
    tiles: TileLibrary;
    sprites: SpriteLibrary | undefined;
  } | null>(null);
  const [software, setSoftware] = useState(false);
  const showAllMonsters = useSetting("display.showAllMonsters");
  const contextHints = useSetting("display.contextHints");
  const ignoreFastClicks = useSetting("general.ignoreFastClicks");
  // La lógica de clics lee siempre el estado, el lang y la salida más recientes.
  const clock = now ?? Date.now;
  const live = useRef({
    state,
    lang,
    onIntent,
    onActorMenu,
    onActorTalk,
    fightSettings,
    ignoreFastClicks,
    now: clock,
  });
  live.current = {
    state,
    lang,
    onIntent,
    onActorMenu,
    onActorTalk,
    fightSettings,
    ignoreFastClicks,
    now: clock,
  };
  const closeMenu = useCallback(() => setMenu(null), []);

  // Un `ActorLang` por lang: la memoización de los selectores de actores va por su identidad.
  const actorLang = useMemo(() => createActorLang(lang), [lang]);
  const model = useMemo(
    () =>
      state === null
        ? NO_SESSION
        : selectWorldModel(state, actorLang, {
            creatures,
            lang,
            ...(heroTeam === undefined ? {} : { heroTeam }),
          }),
    [state, actorLang, creatures, lang, heroTeam],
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
      libraries.current = { tiles: library, sprites };
      applyTextureBudget(library, sprites, getSettings().display.textureMemory);
      const modernDecor = createModernDecor?.(assetsBaseUrl);
      const next = createView(
        {
          animate,
          showGrid: getSettings().display.showGrid,
          assets: library,
          // Sprint 18: regla del modo Criaturas y efectos de hechizo (stubs hasta T3).
          creatures: creatureFor,
          spellFx: createSpellFxLibrary(assetsBaseUrl),
          // Sprint 29 (T8): barras de borde con `--c-accent-soft` y logo de archimonstruo.
          ...cssColorOption("--c-accent-soft"),
          archimonsterUrl: `${assetsBaseUrl}demonis/archimonstre.webp`,
          // Sprint 47 (H25): iconos de los objetos del suelo, con el lang vigente.
          itemIconUrl: (templateId) => {
            const template = itemTemplateOf(live.current.lang, templateId);
            const type = template?.t;
            const gfx = template?.g;
            if (typeof type !== "number" || typeof gfx !== "number")
              return null;
            return itemIconLibrary(assetsBaseUrl).url(type, gfx);
          },
          subscribeItemIcons: (listener) =>
            itemIconLibrary(assetsBaseUrl).subscribe(listener),
          // Sprint 50 (T5): espadas de las peleas del mapa con el clip del Flash.
          fightClipUrl: (clip) => `${assetsBaseUrl}icons/fights/${clip}.svg`,
          // Sprint 51 (H34): caritas del chat sobre la cabeza.
          smileyUrl: (smiley) => `${assetsBaseUrl}icons/smileys/${smiley}.svg`,
          ...(now === undefined ? {} : { now }),
          ...(sprites === undefined ? {} : { sprites }),
          ...(modernDecor === undefined ? {} : { modernDecor }),
          // Sprint 34 (T2): subárea del mapa para el modo táctico con «ColorfulTactic».
          subareaOf: (mapId) => mapSubarea(live.current.lang, mapId),
        },
        {
          onSceneBuilt: setStats,
          warn: (message) => console.warn(message),
        },
      );
      created = next;
      // Sprint 38: lo que se fija antes de `mount` lo usa al crear el lienzo.
      const display = getSettings().display;
      next.setRenderScale(display.renderScale);
      next.setPaused(document.hidden);
      void next.mount(parent).then(() => {
        if (created === next) setSoftware(next.renderInfo()?.software ?? false);
      });
      setView(next);
    }, 0);
    return () => {
      clearTimeout(timer);
      created?.destroy();
      created = null;
      libraries.current = null;
      shown.current = null;
      setView(null);
    };
  }, [
    assetsBaseUrl,
    createView,
    createLibrary,
    createSprites,
    createModernDecor,
    animate,
    now,
  ]);

  // Sprint 38 (T2): ajustes gráficos en caliente.
  useEffect(() => {
    view?.setRenderScale(renderScale);
  }, [view, renderScale]);
  useEffect(() => {
    view?.setDecorAnimations(decorAnimations);
  }, [view, decorAnimations]);
  useEffect(() => {
    view?.setSpellEffects(spellEffects);
  }, [view, spellEffects]);
  useEffect(() => {
    view?.setFightAnimations(fightAnimations);
  }, [view, fightAnimations]);
  // Sprint 38 (T5): techo de la caché de texturas (también con cada vista nueva y sus bibliotecas).
  // biome-ignore lint/correctness/useExhaustiveDependencies: `view` es el disparador de las bibliotecas nuevas
  useEffect(() => {
    const libs = libraries.current;
    if (libs !== null)
      applyTextureBudget(libs.tiles, libs.sprites, textureMemory);
  }, [view, textureMemory]);
  // Sprint 38 (T4): con la pestaña oculta no se dibuja; la sesión sigue con su reloj.
  useEffect(() => {
    if (view === null) return;
    const update = (): void => view.setPaused(document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [view]);
  // Sprint 38 (T2): primera medida de fps para elegir el nivel (no en pruebas ni capturas).
  useQualityProbe(
    status.kind === "ready" && view !== null,
    !testHooks && animate,
    software,
  );

  // Destino de `focusWorld()` tras un cambio de héroe (sprint 19, T6 y T7).
  useEffect(() => registerWorldContainer(canvasRef.current), []);

  // Modelo de la sesión activa a la vista.
  useEffect(() => {
    if (view === null) return;
    const prev = shown.current;
    const sameView = prev !== null && prev.view === view;
    let rebuilt = false;
    let record: number | null = null;
    const started = performance.now();
    if (!sameView || prev.model.sessionId !== model.sessionId) {
      // Cambio de héroe (sprint 19, I3): una sola reconstrucción desde el estado de la sesión.
      view.showSession(model);
      record = recordShowSession(model.sessionId, performance.now() - started);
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
        if (record !== null) {
          recordSceneReady(record, performance.now() - started);
        }
        if (generation.current === mine) setBuilding(false);
      });
    } else if (rebuilt) {
      generation.current += 1;
      setBuilding(false);
    }
  }, [view, model]);

  // Clics del mundo a intenciones (sprint 14), tecla `A` y modos de pelea (sprint 18).
  useEffect(() => {
    if (view === null) return;
    const handle = attachWorldInput({
      view,
      getState: () => live.current.state,
      getLang: () => live.current.lang,
      getFightSettings: () => live.current.fightSettings,
      getIgnoreFastClicks: () => live.current.ignoreFastClicks,
      now: () => live.current.now(),
      notify: (text) => {
        const sessionId = live.current.state?.sessionId;
        if (sessionId !== undefined) {
          pushFightNotice(sessionId, text, live.current.now());
        }
      },
      fightUi: { patch: patchFightUi, register: registerFightCommands },
      run: (intent) =>
        live.current.onIntent?.(intent) ?? { ok: false, reason: "phase" },
      openFights: () => openWindow("fights"),
      openActorMenu: (actorId, screen) => {
        const rect = hostRef.current?.getBoundingClientRect();
        live.current.onActorMenu?.(
          actorId,
          (rect?.left ?? 0) + screen.x,
          (rect?.top ?? 0) + screen.y,
        );
      },
      talkToNpc: (actorId) => live.current.onActorTalk?.(actorId) ?? false,
      openMenu: (request) => {
        const rect = hostRef.current?.getBoundingClientRect();
        setMenu({
          request,
          bounds: {
            width: rect?.width ?? 0,
            height: rect?.height ?? 0,
          },
          entries: request.entries.map(
            (entry): PopupEntry => ({
              id: entry.skillId,
              label: entry.label,
              enabled: entry.enabled,
              ...(entry.reasonKey === undefined
                ? {}
                : { reason: t(entry.reasonKey) }),
            }),
          ),
        });
      },
      warn: (message) => console.warn(message),
    });
    const onKey = (e: KeyboardEvent): void => {
      if (isEditable(e.target)) return;
      if (handle.keyDown(e)) e.preventDefault();
    };
    const onKeyUp = (e: KeyboardEvent): void => {
      if (isEditable(e.target)) return;
      if (handle.keyUp(e)) e.preventDefault();
    };
    const onPointerDown = (): void => handle.pointerDown();
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("pointerdown", onPointerDown, true);
    const offShortcuts = registerWorldShortcuts(handle);
    input.current = handle;
    handle.sync();
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("pointerdown", onPointerDown, true);
      offShortcuts();
      if (input.current === handle) input.current = null;
      handle.dispose();
      resetFightUi();
    };
  }, [view]);

  // Sprint 18: el modo de pelea y las marcas salen del estado inmediato (también tras cambiar de
  // héroe, V2). Va después del efecto que aplica el modelo a la vista: `showSession` borra las marcas.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `state`, `model` y los ajustes son los disparadores
  useEffect(() => {
    input.current?.sync();
  }, [
    view,
    state,
    model,
    fightSettings.advancedLos,
    fightSettings.showMoveRange,
  ]);

  // Gancho de pruebas (solo `NODE_ENV=test`, sprint 18): vista, cámara, marcas, modo y efectos.
  useEffect(() => {
    const parent = canvasRef.current;
    if (!testHooks || view === null || parent === null) return;
    return installWorldTestHooks({
      view,
      canvasParent: parent,
      mode: () => input.current?.mode() ?? { kind: "idle" },
      intent: (intent) =>
        live.current.onIntent?.(intent) ?? { ok: false, reason: "phase" },
      live: () => ({ state: live.current.state, lang: live.current.lang }),
      stats: () => statsRef.current,
    });
  }, [testHooks, view]);

  // Sprint 34 (T2): modo táctico de la sesión activa (`tacticStore` de T3) y `combat.colorfulTactic`.
  // Va después de pasar el modelo a la vista: al entrar en pelea la vista ya tiene `fight`. La vista
  // lo apaga sola al acabar la pelea; `inFight` lo vuelve a pedir en la siguiente si sigue activo.
  const tacticOn = useTacticMode(model.sessionId);
  const colorfulTactic = useSetting("combat.colorfulTactic");
  const inFight = model.fight !== null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `tacticOn` es el disparador (lo lee `applyTacticMode`)
  useEffect(() => {
    if (view === null) return;
    if (inFight) applyTacticMode(view, model.sessionId, colorfulTactic);
    else view.setTacticMode(false, colorfulTactic);
  }, [view, model.sessionId, tacticOn, colorfulTactic, inFight]);

  // El menú se cierra con el cambio de mapa o de sesión.
  const mapId = model.map?.mapId ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `mapId` y `sessionId` son los disparadores
  useEffect(() => {
    setMenu(null);
  }, [mapId, model.sessionId]);

  // Sprint 30 (T8): ciclo día/noche (una vez por minuto y al cambiar de mapa).
  useDaylight({
    view,
    state,
    now: clock,
    enabled: dayNight,
    requestServerTime: () => {
      live.current.onIntent?.({ type: "requestServerTime" });
    },
  });

  // Sprint 30 (T6a): rejilla (`display.showGrid`), tope de fotogramas (`display.fpsCap`) y
  // monstruos de grupo (`display.showAllMonsters`), aplicados en caliente a la vista.
  useEffect(() => {
    view?.setGridVisible(showGrid);
  }, [view, showGrid]);
  useEffect(() => {
    view?.setFpsCap(fpsCap);
  }, [view, fpsCap]);
  // El puente de audio escucha los eventos `sound` de la vista activa (T2).
  useEffect(() => {
    setAudioWorldView(view);
    return () => setAudioWorldView(null);
  }, [view]);
  // Sprint 54 (T5): con los avisos contextuales, el nombre al pasar el ratón lo enseñan ellos fuera
  // de pelea; en pelea (sin avisos) sigue pintándolo el mundo.
  useEffect(() => {
    view?.setActorOptions({ hoverLabel: !contextHints || inFight });
  }, [view, contextHints, inFight]);
  useEffect(() => {
    view?.setActorOptions({ viewAllMonstersInGroup: showAllMonsters });
  }, [view, showAllMonsters]);
  useEffect(() => {
    view?.setActorOptions({ ghostView: transparentPlayers });
  }, [view, transparentPlayers]);

  // Sprint 51 (H34, H57): bocadillos del canal del mapa y caritas, con el filtro de palabras.
  const censor = useCensor(lang);
  useOverheads(view, state, lang, censor);

  // `toggleTransparency` (`Mayús+2`, `KeyManager.as:605`): cambia `display.transparentPlayers`.
  useShortcut(
    "toggleTransparency",
    () => {
      setSetting(
        "display.transparentPlayers",
        !getSettings().display.transparentPlayers,
      );
    },
    { context: "world" },
  );

  // Atajos configurables `toggleGrid` (`Mayús+5`) y `toggleCoords` (`Mayús+7`): escriben el ajuste.
  useShortcut(
    "toggleGrid",
    () => {
      setSetting("display.showGrid", !getSettings().display.showGrid);
    },
    { context: "world" },
  );
  useShortcut(
    "toggleCoords",
    () => {
      setSetting("display.showCoords", !getSettings().display.showCoords);
    },
    { context: "world" },
  );

  return (
    <div className="world-host" data-world-status={status.kind} ref={hostRef}>
      <div className="world-canvas" ref={canvasRef} />
      <WorldOverlay
        status={status}
        building={building}
        onRetry={() => {
          if (state !== null) onRetry(state.sessionId);
        }}
      />
      {menu === null ? null : (
        <WorldPopupMenu
          x={menu.request.x}
          y={menu.request.y}
          title={menu.request.title}
          entries={menu.entries}
          bounds={menu.bounds}
          onClose={closeMenu}
          onSelect={(skillId) => {
            live.current.onIntent?.(
              menu.request.kind === "parkObject"
                ? { type: "removeParkObject", cell: menu.request.cell }
                : { type: "useObject", cell: menu.request.cell, skillId },
            );
            setMenu(null);
          }}
        />
      )}
      <HarvestLayer state={state} view={view} lang={lang} now={clock} />
      <HouseDoorLayer state={state} view={view} lang={lang} />
      {contextHints && menu === null ? (
        <ContextHintLayer
          state={state}
          view={view}
          lang={lang}
          actorLang={actorLang}
          getWidth={() => hostRef.current?.clientWidth ?? 0}
        />
      ) : null}
      {contextHints && inFight ? (
        <FightHintLayer
          state={state}
          view={view}
          lang={lang}
          getWidth={() => hostRef.current?.clientWidth ?? 0}
        />
      ) : null}
      <DirectionLayer state={state} view={view} onIntent={onIntent} />
      {inFight ? (
        <TouchAimCard
          state={state}
          lang={lang}
          getSize={() => ({
            width: hostRef.current?.clientWidth ?? 0,
            height: hostRef.current?.clientHeight ?? 0,
          })}
        />
      ) : null}
      <TouchHoldLayer view={view} />
      {showPerf ? <PerfBadge stats={stats} /> : null}
      <SoftwareRenderNotice software={software} />
    </div>
  );
}
