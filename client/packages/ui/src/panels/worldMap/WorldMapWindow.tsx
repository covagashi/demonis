/**
 * Ventana del mapa del mundo (sprint 24, T12; maqueta v13, `docs/maquetas/fuente/menu/menus.js`).
 * Presentacional: recibe la vista de `selectWorldMapView` y dibuja las casillas del continente en
 * un canvas 2D (`draw.ts`). Arrastrar mueve, la rueda y los botones hacen zoom entre 50 % y 250 %,
 * el doble clic pone una marca (`onMark`) y el panel lateral enseña dónde estás, lo que hay bajo el
 * ratón, las capas, «Buscar coordenadas» (solo mueve la vista) y «Centrar en mí». Sprint 29 T3: el
 * bloque «Ir a» (coordenadas y botón) llama a `onAutopilotTo` (`autopilotTo`, `YAP`), y el doble clic,
 * además de la marca, ofrece ir a esa casilla con el Autopilot (decisión del usuario, 23-oct-2026).
 * Sprint 52 (H63): capa de lugares del lang `hints` con una casilla por categoría
 * (`MapExplorer.as:165-230,330-394`), sus nombres al pasar el ratón, y dentro de una mazmorra el
 * botón «Plano de la mazmorra» (`_btnDungeon`, `MapExplorer.as:395-492,576-590`).
 * Sprint 63 (T7): el continente se pinta con la imagen pequeña de cada mapa (40 × 23 a zoom 100,
 * `clips/maps/0.swf`, etapa `worldmap-tiles`) en vez del esquema por zonas, y al pasar el ratón
 * sale encima de la casilla el aviso «x, y» del Flash (`MapNavigator.refreshMapTooltip`,
 * `MapNavigator.as:610-641`), con el nombre del lugar si lo hay. El zoom va de 10 a 100 %.
 */

import {
  explorerSubareaName,
  type WorldMapView,
  worldMapCellAt,
} from "@dc/game-core";
import {
  type ReactElement,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import { useUiScale } from "../../scale";
import {
  type Camera,
  cellFromPoint,
  centerOn,
  clampZoom,
  DEFAULT_ZOOM,
  drawDungeonPlan,
  drawWorldMap,
  dungeonRoomAt,
  flagLabelsAt,
  HINT_COLORS,
  hintsAt,
  type Layers,
  MAP_H,
  MAP_W,
  showsOverview,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  visibleTiles,
  type WorldMapTiles,
  ZOOM_STEP,
  zoomAt,
} from "./draw";
import { TileCache, type WorldMapTileIndex } from "./tiles";
import styles from "./WorldMapWindow.module.css";

export interface WorldMapWindowProps {
  view: WorldMapView;
  /** Doble clic en una casilla: la app la guarda como bandera del minimapa. */
  onMark?: (x: number, y: number) => void;
  /**
   * Autopilot a esas coordenadas (`autopilotTo`). Sin ella no hay bloque «Ir a» ni oferta tras el
   * doble clic. Devuelve el resultado de la intención para enseñar el motivo del rechazo.
   */
  onAutopilotTo?: (x: number, y: number) => AutopilotResult;
  /** Casilla marcada y centrada al abrir (enlace de posición del diario de misiones, sprint 29). */
  initialPin?: { x: number; y: number } | null;
  /** URL del icono de un lugar (`icons/hints/<gfx>.svg`); sin ella los lugares van como puntos. */
  hintIconUrl?: (gfx: number) => string;
  /**
   * Carpeta de las imágenes del continente (`<assets>/worldmap/0/`, con `index.json`). Sin ella, o
   * mientras no llegan, se pinta el esquema por zonas.
   */
  tilesBaseUrl?: string;
  /**
   * Teletransporte de MJ (`BaM`, sprint 52): solo para una cuenta de MJ. Con ella, Ctrl + doble clic
   * en una casilla la llama en vez de marcarla (`MapExplorer.as:736-745`).
   */
  onGmMove?: (x: number, y: number) => void;
  onClose: () => void;
}

/**
 * Categorías de lugares apagadas, recordadas mientras la aplicación sigue abierta (el Flash las
 * guarda en la opción `MapFilters`, todas encendidas por defecto).
 */
const hiddenHintCategories = new Set<number>();

/**
 * Imágenes de mapa guardadas a la vez: las que caben en el lienzo a zoom 30 (6 × 6) y algo más.
 * Cada una son 600 × 345 px (unos 0,8 MB descodificada); las 135 serían unos 110 MB (sprint 61).
 */
const MAX_TILES = 40;

/** Resultado mínimo de `autopilotTo` que entiende la ventana (`reason`: `current`, `fight`...). */
export type AutopilotResult = { ok: true } | { ok: false; reason: string };

type Point = { x: number; y: number };

/** Entero con signo; `null` si el texto no lo es. */
function parseCoord(text: string): number | null {
  const trimmed = text.trim();
  return /^-?\d+$/u.test(trimmed) ? Number(trimmed) : null;
}

export function WorldMapWindow({
  view,
  onMark,
  onAutopilotTo,
  initialPin = null,
  hintIconUrl,
  tilesBaseUrl,
  onGmMove,
  onClose,
}: WorldMapWindowProps): ReactElement {
  const { model, me, quests, hints, flags, hintCategories, dungeon } = view;
  // Solo las categorías con lugares en el continente (la 5, conquista, sale de los prismas).
  const categories = useMemo(
    () => hintCategories.filter((c) => hints.some((h) => h.category === c.id)),
    [hintCategories, hints],
  );
  const scale = useUiScale();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const home: Point = initialPin ??
    me ?? {
      x: Math.round((model.minX + model.maxX) / 2),
      y: Math.round((model.minY + model.maxY) / 2),
    };
  const [camera, setCamera] = useState<Camera>(() =>
    centerOn(model, home.x, home.y, DEFAULT_ZOOM),
  );
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const [layers, setLayers] = useState<Layers>(() => ({
    me: true,
    quests: true,
    names: true,
    hints: new Set(
      categories.map((c) => c.id).filter((id) => !hiddenHintCategories.has(id)),
    ),
  }));
  // Dentro de una mazmorra el Flash abre el plano (`initData`, `MapExplorer.as:261-286`).
  const [dungeonMode, setDungeonMode] = useState(dungeon !== null);
  const showDungeon = dungeonMode && dungeon !== null;
  // Iconos de los lugares: se cargan una vez y cada uno que llega repinta.
  const icons = useRef(new Map<number, HTMLImageElement>());
  const [iconsLoaded, setIconsLoaded] = useState(0);
  const icon = useCallback(
    (gfx: number): CanvasImageSource | null => {
      if (hintIconUrl === undefined || typeof Image === "undefined")
        return null;
      let img = icons.current.get(gfx);
      if (img === undefined) {
        img = new Image();
        img.onload = () => setIconsLoaded((n) => n + 1);
        img.src = hintIconUrl(gfx);
        icons.current.set(gfx, img);
      }
      return img.complete && img.naturalWidth > 0 ? img : null;
    },
    [hintIconUrl],
  );
  const [tilesLoaded, setTilesLoaded] = useState(0);
  const [tileIndex, setTileIndex] = useState<WorldMapTileIndex | null>(null);
  useEffect(() => {
    if (tilesBaseUrl === undefined || typeof fetch !== "function") return;
    let live = true;
    fetch(`${tilesBaseUrl}index.json`)
      .then((r) => (r.ok ? (r.json() as Promise<WorldMapTileIndex>) : null))
      .then((index) => {
        if (live && index?.v === 1) setTileIndex(index);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [tilesBaseUrl]);
  const tiles = useMemo((): {
    source: WorldMapTiles;
    release: () => void;
  } | null => {
    if (
      tileIndex === null ||
      tilesBaseUrl === undefined ||
      typeof Image === "undefined"
    )
      return null;
    const load = (file: string): HTMLImageElement => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => setTilesLoaded((n) => n + 1);
      img.src = `${tilesBaseUrl}${file}.webp`;
      return img;
    };
    // Soltar la imagen: sin `src` el navegador puede liberar el bitmap descodificado.
    const drop = (img: HTMLImageElement): void => {
      img.onload = null;
      img.removeAttribute("src");
    };
    const cache = new TileCache(MAX_TILES, load, drop);
    let overview: HTMLImageElement | null = null;
    const ready = (img: HTMLImageElement): HTMLImageElement | null =>
      img.complete && img.naturalWidth > 0 ? img : null;
    return {
      source: {
        index: tileIndex,
        tile: (name) => ready(cache.get(name)),
        overview: () => {
          overview ??= load("overview");
          return ready(overview);
        },
      },
      release: () => {
        cache.clear();
        if (overview !== null) drop(overview);
      },
    };
  }, [tileIndex, tilesBaseUrl]);
  useEffect(() => () => tiles?.release(), [tiles]);
  const [hover, setHover] = useState<Point | null>(null);
  const [pin, setPin] = useState<Point | null>(initialPin);
  const [goX, setGoX] = useState(String(home.x));
  const [goY, setGoY] = useState(String(home.y));
  const [pulse, setPulse] = useState(0);
  const [apX, setApX] = useState(String(home.x));
  const [apY, setApY] = useState(String(home.y));
  /** Casilla del último doble clic, ofrecida para el Autopilot. */
  const [offer, setOffer] = useState<Point | null>(null);
  const [apError, setApError] = useState<string | null>(null);

  // Latido de la posición; con movimiento reducido se queda quieto.
  useEffect(() => {
    if (!layers.me || me === null) return;
    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const timer = setInterval(() => setPulse(performance.now() / 300), 120);
    return () => clearInterval(timer);
  }, [layers.me, me]);

  // `iconsLoaded` y `tilesLoaded` entran en la escena para repintar cuando llega una imagen.
  // biome-ignore lint/correctness/useExhaustiveDependencies: iconsLoaded y tilesLoaded repintan al cargar una imagen
  const scene = useMemo(
    () => ({
      model,
      camera,
      layers,
      me,
      quests,
      hints,
      flags,
      icon,
      pin,
      hover,
      pulse,
      tiles: tiles?.source ?? null,
    }),
    [
      model,
      camera,
      layers,
      me,
      quests,
      hints,
      flags,
      icon,
      pin,
      hover,
      pulse,
      iconsLoaded,
      tiles,
      tilesLoaded,
    ],
  );

  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const backing = (n: number): number => Math.round(n * scale * dpr);
  // Cambiar `scale` o `dpr` cambia el tamaño del lienzo, que lo borra: hay que repintar.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scale y dpr redimensionan el canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas == null || ctx == null) return;
    ctx.setTransform(
      canvas.width / VIEW_WIDTH,
      0,
      0,
      canvas.height / VIEW_HEIGHT,
      0,
      0,
    );
    if (showDungeon) drawDungeonPlan(ctx, dungeon, icon, hover);
    else drawWorldMap(ctx, scene);
  }, [scene, scale, dpr, showDungeon, dungeon, icon]);

  /** Punto del lienzo en píxeles lógicos (sin rect en jsdom se asume el tamaño lógico). */
  const logicalPoint = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = canvasRef.current?.getBoundingClientRect();
      const w =
        rect === undefined || rect.width === 0 ? VIEW_WIDTH : rect.width;
      const h =
        rect === undefined || rect.height === 0 ? VIEW_HEIGHT : rect.height;
      return {
        x: ((clientX - (rect?.left ?? 0)) / w) * VIEW_WIDTH,
        y: ((clientY - (rect?.top ?? 0)) / h) * VIEW_HEIGHT,
      };
    },
    [],
  );

  const zoomBy = useCallback((dir: 1 | -1, at?: Point) => {
    setCamera((cam) => {
      const next = clampZoom(cam.zoom + dir * ZOOM_STEP);
      if (next === cam.zoom) return cam;
      const p = at ?? { x: VIEW_WIDTH / 2, y: VIEW_HEIGHT / 2 };
      return zoomAt(cam, next, p.x, p.y);
    });
  }, []);

  // La rueda no puede ser pasiva: tiene que impedir el desplazamiento de la ventana.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();
      if (showDungeonRef.current) return;
      zoomBy(
        event.deltaY < 0 ? 1 : -1,
        logicalPoint(event.clientX, event.clientY),
      );
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [zoomBy, logicalPoint]);

  const drag = useRef<{ from: Point; ox: number; oy: number } | null>(null);
  const showDungeonRef = useRef(showDungeon);
  showDungeonRef.current = showDungeon;

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (showDungeon) return;
    drag.current = {
      from: logicalPoint(event.clientX, event.clientY),
      ox: cameraRef.current.ox,
      oy: cameraRef.current.oy,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const p = logicalPoint(event.clientX, event.clientY);
    if (showDungeon) {
      const room = dungeonRoomAt(dungeon, p.x, p.y);
      setHover((prev) =>
        room === null
          ? null
          : prev !== null && prev.x === room.x && prev.y === room.y
            ? prev
            : { x: room.x, y: room.y },
      );
      return;
    }
    const d = drag.current;
    let cam = cameraRef.current;
    if (d !== null) {
      cam = { ...cam, ox: d.ox + p.x - d.from.x, oy: d.oy + p.y - d.from.y };
      setCamera(cam);
    }
    const cell = cellFromPoint(model, cam, p.x, p.y);
    setHover((prev) =>
      prev !== null && prev.x === cell.x && prev.y === cell.y ? prev : cell,
    );
  };
  const endDrag = (): void => {
    drag.current = null;
  };
  const onDoubleClick = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    // `doubleClick` solo en el mapa del mundo (`MapExplorer.as:731-740`).
    if (showDungeon) return;
    const p = logicalPoint(event.clientX, event.clientY);
    const cell = cellFromPoint(model, cameraRef.current, p.x, p.y);
    if (event.ctrlKey && onGmMove !== undefined) {
      onGmMove(cell.x, cell.y);
      return;
    }
    setPin(cell);
    onMark?.(cell.x, cell.y);
    setOffer(cell);
    setApX(String(cell.x));
    setApY(String(cell.y));
    setApError(null);
  };

  /** Lanza el Autopilot y enseña el motivo si la intención se rechaza. */
  const autopilot = (x: number, y: number): void => {
    if (onAutopilotTo === undefined) return;
    const result = onAutopilotTo(x, y);
    setApError(
      result.ok
        ? null
        : t(
            result.reason === "current"
              ? "panels.worldMap.autopilotCurrent"
              : result.reason === "fight"
                ? "panels.worldMap.autopilotFight"
                : "panels.worldMap.autopilotRefused",
          ),
    );
  };
  const goAutopilot = (): void => {
    const x = parseCoord(apX);
    const y = parseCoord(apY);
    if (x === null || y === null) {
      setApError(t("panels.worldMap.autopilotInvalid"));
      return;
    }
    autopilot(x, y);
  };

  const centerAt = (x: number, y: number): void =>
    setCamera((cam) => centerOn(model, x, y, cam.zoom));
  const go = (): void => {
    const x = parseCoord(goX);
    const y = parseCoord(goY);
    if (x === null || y === null) return;
    centerAt(x, y);
    setPin({ x, y });
  };

  const cell =
    hover === null ? undefined : worldMapCellAt(model, hover.x, hover.y);
  const sub = cell === undefined ? undefined : model.subareas.get(cell.subarea);
  const zone = cell === undefined ? undefined : model.zones.get(cell.area);
  const center = cellFromPoint(model, camera, VIEW_WIDTH / 2, VIEW_HEIGHT / 2);
  const percent = Math.round(camera.zoom * 100);
  const toggle =
    (key: "me" | "quests" | "names") =>
    (checked: boolean): void =>
      setLayers((prev) => ({ ...prev, [key]: checked }));
  const toggleCategory =
    (id: number) =>
    (checked: boolean): void => {
      if (checked) hiddenHintCategories.delete(id);
      else hiddenHintCategories.add(id);
      setLayers((prev) => {
        const next = new Set(prev.hints);
        if (checked) next.add(id);
        else next.delete(id);
        return { ...prev, hints: next };
      });
    };
  const hoverHints =
    hover === null || showDungeon
      ? []
      : hintsAt(hints, layers.hints, hover.x, hover.y);
  const hoverFlags =
    hover === null || showDungeon ? [] : flagLabelsAt(flags, hover.x, hover.y);
  // Aviso «x, y» del Flash en la esquina superior izquierda de la casilla, 20 px más arriba
  // (`getRealFromCoordinates` y `showTooltip(..., y - 20)`); con un lugar, «x, y (nombre)».
  const tooltip = ((): { text: string; left: number; top: number } | null => {
    if (hover === null || showDungeon) return null;
    const rect = canvasRef.current?.getBoundingClientRect();
    const root = rootRef.current?.getBoundingClientRect();
    const k =
      rect === undefined || rect.width === 0 ? 1 : rect.width / VIEW_WIDTH;
    const lx = camera.ox + (hover.x - model.minX) * MAP_W * camera.zoom;
    const ly = camera.oy + (hover.y - model.minY) * MAP_H * camera.zoom;
    const first = hoverHints[0];
    return {
      text:
        first === undefined
          ? `${hover.x}, ${hover.y}`
          : `${hover.x}, ${hover.y} (${first.name})`,
      left: (rect?.left ?? 0) - (root?.left ?? 0) + lx * k,
      top: (rect?.top ?? 0) - (root?.top ?? 0) + (ly - 20) * k,
    };
  })();
  // Imágenes de mapa ya pintadas en la vista (para las pruebas: `data-tiles`).
  const tilesShown =
    tiles === null || showDungeon
      ? 0
      : showsOverview(camera.zoom)
        ? tiles.source.overview() === null
          ? 0
          : 1
        : visibleTiles(model, camera, tiles.source.index).filter(
            (t) => tiles.source.tile(t.name) !== null,
          ).length;
  const hoverRoom =
    hover === null || !showDungeon
      ? undefined
      : dungeon.rooms.find((r) => r.x === hover.x && r.y === hover.y);

  return (
    <Window
      id="worldMap"
      title={t("panels.worldMap.title")}
      shortcut="M"
      width={1020}
      height={560}
      initialPosition={{ x: 130, y: 26 }}
      onClose={onClose}
      initialFocus='input[inputmode="numeric"]'
    >
      <div className={styles.root} ref={rootRef}>
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          width={backing(VIEW_WIDTH)}
          height={backing(VIEW_HEIGHT)}
          aria-label={t("panels.worldMap.canvas")}
          data-testid="worldmap-canvas"
          data-center={`${center.x},${center.y}`}
          data-zoom={camera.zoom}
          data-cell-w={MAP_W}
          data-cell-h={MAP_H}
          data-tiles={tilesShown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={() => {
            endDrag();
            setHover(null);
          }}
          onDoubleClick={onDoubleClick}
        />
        {tooltip !== null && (
          <div
            className={styles.tooltip}
            style={{ left: tooltip.left, top: tooltip.top }}
            data-testid="worldmap-tooltip"
          >
            {tooltip.text}
          </div>
        )}
        <div className={styles.side}>
          <div className={styles.here} data-testid="worldmap-here">
            <small>{t("panels.worldMap.here")}</small>
            {me === null ? (
              <b>{t("panels.worldMap.unknown")}</b>
            ) : (
              <>
                <b>{me.name}</b>
                <span>{`${me.x}, ${me.y}`}</span>
              </>
            )}
          </div>
          <div className={styles.hover} data-testid="worldmap-hover">
            {showDungeon ? (
              <>
                <b>{dungeon.name}</b>
                {hoverRoom !== undefined && (
                  <small>
                    {hoverRoom.name ??
                      t("panels.worldMap.room", {
                        x: hoverRoom.x,
                        y: hoverRoom.y,
                      })}
                  </small>
                )}
              </>
            ) : hover === null ? (
              <small>{t("panels.worldMap.hoverHint")}</small>
            ) : sub !== undefined && zone !== undefined ? (
              <>
                {explorerSubareaName(sub.name) === "" ? (
                  <b>{zone.name}</b>
                ) : (
                  <>
                    <b>{sub.name}</b>
                    <small>{zone.name}</small>
                  </>
                )}
                <span>{`${hover.x}, ${hover.y}`}</span>
                {hoverHints.map((h) => (
                  <small key={`${h.gfx}:${h.name}`} data-testid="worldmap-hint">
                    {h.name}
                  </small>
                ))}
                {hoverFlags.map((label) => (
                  <small key={label} data-testid="worldmap-flag">
                    {label}
                  </small>
                ))}
              </>
            ) : (
              <>
                <small>{t("panels.worldMap.sea")}</small>
                <span>{`${hover.x}, ${hover.y}`}</span>
              </>
            )}
          </div>
          <h5 className={styles.heading}>{t("panels.worldMap.layers")}</h5>
          <Checkbox
            label={t("panels.worldMap.layerMe")}
            checked={layers.me}
            onCheckedChange={toggle("me")}
          />
          <Checkbox
            label={t("panels.worldMap.layerQuests")}
            checked={layers.quests}
            onCheckedChange={toggle("quests")}
          />
          <Checkbox
            label={t("panels.worldMap.layerNames")}
            checked={layers.names}
            onCheckedChange={toggle("names")}
          />
          {categories.length > 0 && (
            <>
              <h5 className={styles.heading}>{t("panels.worldMap.places")}</h5>
              <div className={styles.categories} data-testid="worldmap-places">
                {categories.map((c) => (
                  <span
                    key={c.id}
                    className={styles.category}
                    style={{
                      ["--swatch" as string]: HINT_COLORS[c.color] ?? "#888",
                    }}
                  >
                    <Checkbox
                      label={c.name}
                      checked={layers.hints.has(c.id)}
                      onCheckedChange={toggleCategory(c.id)}
                    />
                  </span>
                ))}
              </div>
            </>
          )}
          {dungeon !== null && (
            <Button
              size="s"
              data-testid="worldmap-dungeon"
              aria-pressed={showDungeon}
              onClick={() => {
                setHover(null);
                setDungeonMode((on) => !on);
              }}
            >
              {showDungeon
                ? t("panels.worldMap.showWorld")
                : t("panels.worldMap.showDungeon")}
            </Button>
          )}
          <h5 className={styles.heading}>{t("panels.worldMap.goTo")}</h5>
          <div className={styles.go}>
            <input
              className={styles.coord}
              inputMode="numeric"
              value={goX}
              aria-label={t("panels.worldMap.coordX")}
              onChange={(event) => setGoX(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") go();
              }}
            />
            <input
              className={styles.coord}
              inputMode="numeric"
              value={goY}
              aria-label={t("panels.worldMap.coordY")}
              onChange={(event) => setGoY(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") go();
              }}
            />
            <Button size="s" onClick={go}>
              {t("panels.worldMap.go")}
            </Button>
          </div>
          {onAutopilotTo !== undefined && (
            <>
              <h5 className={styles.heading}>
                {t("panels.worldMap.autopilot")}
              </h5>
              <div className={styles.go}>
                <input
                  className={styles.coord}
                  inputMode="numeric"
                  value={apX}
                  aria-label={t("panels.worldMap.autopilotX")}
                  onChange={(event) => setApX(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") goAutopilot();
                  }}
                />
                <input
                  className={styles.coord}
                  inputMode="numeric"
                  value={apY}
                  aria-label={t("panels.worldMap.autopilotY")}
                  onChange={(event) => setApY(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") goAutopilot();
                  }}
                />
                <Button size="s" onClick={goAutopilot}>
                  {t("panels.worldMap.autopilotGo")}
                </Button>
              </div>
              {offer !== null && (
                <Button
                  size="s"
                  data-testid="worldmap-offer"
                  onClick={() => autopilot(offer.x, offer.y)}
                >
                  {t("panels.worldMap.autopilotOffer", {
                    x: offer.x,
                    y: offer.y,
                  })}
                </Button>
              )}
              {apError !== null && (
                <p className={styles.error} role="alert">
                  {apError}
                </p>
              )}
            </>
          )}
          <div className={styles.zoom}>
            <Button
              size="s"
              aria-label={t("panels.worldMap.zoomOut")}
              disabled={camera.zoom <= clampZoom(0)}
              onClick={() => zoomBy(-1)}
            >
              {"−"}
            </Button>
            <span role="status" aria-label={t("panels.worldMap.zoom")}>
              {`${percent} %`}
            </span>
            <Button
              size="s"
              aria-label={t("panels.worldMap.zoomIn")}
              disabled={camera.zoom >= clampZoom(99)}
              onClick={() => zoomBy(1)}
            >
              +
            </Button>
            <Button
              size="s"
              disabled={me === null}
              onClick={() => me !== null && centerAt(me.x, me.y)}
            >
              {t("panels.worldMap.centerMe")}
            </Button>
          </div>
          <p className={styles.note}>{t("panels.worldMap.help")}</p>
        </div>
      </div>
    </Window>
  );
}
