/**
 * Vista previa de un actor fuera del mundo (sprint 15 T7, ampliación de C7): un `Application` de
 * Pixi pequeño y transparente con un `ActorView` del sprint 13 mirando al sureste (dirección 1),
 * en su frame estático, centrado y escalado para ocupar el 80 % de la altura. Lo usan las
 * pantallas de personajes y de creación; `@dc/ui` no la importa (la pasa `apps/web`).
 */

import { attachPageRenderer, type SpriteLibrary } from "@dc/assets-runtime";
import { Application, Container } from "pixi.js";

import { ActorView } from "../actors/ActorView";
import type { ActorLook } from "../types";

/** Lo que la vista previa usa de un `Application` (los tests lo sustituyen sin WebGL). */
export interface PreviewApp {
  readonly stage: Container;
  readonly canvas: HTMLCanvasElement;
  init(width: number, height: number): Promise<void>;
  render(): void;
  resize(width: number, height: number): void;
  destroy(): void;
}

export interface ActorPreviewOptions {
  /** Biblioteca de sprites de la ventana (una por ventana, sprint 13). */
  sprites: SpriteLibrary;
  /** Dirección inicial (0 a 7); por defecto 1, sureste. */
  dir?: number;
  /** Parte de la altura que ocupa el actor; por defecto 0,8. */
  fill?: number;
  createApp?: () => PreviewApp;
  warn?: (message: string) => void;
}

export interface ActorPreview {
  /** Cambia colores, accesorios o clase sin recrear la aplicación. */
  update(look: ActorLook): void;
  /** Gira el actor (las flechas de la creación). Ampliación de C7 del sprint 15. */
  setDirection(dir: number): void;
  /** Libera la aplicación, la GPU y lo retenido en la biblioteca de sprites. */
  destroy(): void;
  /** Resuelve cuando el actor actual terminó de cargar y está dibujado. */
  readonly ready: Promise<void>;
  /** `true` si se dibuja la silueta de reserva (el gfx no tiene assets). */
  readonly placeholder: boolean;
}

export const PREVIEW_FILL = 0.8;
/** Hueco bajo los pies, para la sombra o el pedestal (fracción de la altura). */
const FOOT_MARGIN = 0.06;

function pixiApp(): PreviewApp {
  const app = new Application();
  let detachPages: (() => void) | null = null;
  return {
    get stage() {
      return app.stage;
    },
    get canvas() {
      return app.canvas;
    },
    init: (width, height) =>
      app
        .init({
          width,
          height,
          resolution: globalThis.devicePixelRatio ?? 1,
          autoDensity: true,
          backgroundAlpha: 0,
          antialias: true,
          preference: "webgl",
          autoStart: false,
        })
        .then(() => {
          // Sprint 58: el lienzo 2D de Pixi no lee páginas de bytes premultiplicados.
          detachPages = attachPageRenderer(app.renderer, { upload: false });
        }),
    render: () => app.render(),
    resize: (width, height) => app.renderer.resize(width, height),
    destroy: () => {
      detachPages?.();
      app.destroy({ removeView: true }, { children: true });
    },
  };
}

export function mountActorPreview(
  parent: HTMLElement,
  look: ActorLook,
  options: ActorPreviewOptions,
): ActorPreview {
  const fill = options.fill ?? PREVIEW_FILL;
  const warn = options.warn ?? ((m: string) => console.warn(m));
  const app = (options.createApp ?? pixiApp)();
  const holder = new Container({ label: "preview" });
  let dir = options.dir ?? 1;
  let current = look;
  let view: ActorView | null = null;
  let destroyed = false;
  let generation = 0;
  let resolveReady: () => void = () => {};
  let ready = new Promise<void>((r) => {
    resolveReady = r;
  });
  const size = (): [number, number] => [
    Math.max(1, parent.clientWidth),
    Math.max(1, parent.clientHeight),
  ];

  const place = (): void => {
    if (view === null) return;
    const [w, h] = size();
    const b = view.bounds();
    if (b === null || b[3] <= b[2]) return;
    const scale = (fill * h) / (b[3] - b[2]);
    const mirror = view.root.scale.x;
    holder.scale.set(scale);
    holder.position.set(
      w / 2 - ((b[0] + b[1]) / 2) * mirror * scale,
      h * (1 - FOOT_MARGIN) - b[3] * scale,
    );
  };

  // Tamaño del búfer: sigue al hueco (cambia con `--ui-scale`) antes de colocar el actor.
  let rendered: [number, number] | null = null;
  const draw = (): void => {
    if (destroyed || view === null || rendered === null) return;
    const [w, h] = size();
    if (w !== rendered[0] || h !== rendered[1]) {
      app.resize(w, h);
      rendered = [w, h];
    }
    view.tick(0);
    place();
    app.render();
  };

  // `Application.destroy` de Pixi lanza si se llama dos veces: una sola, pase lo que pase.
  let appDestroyed = false;
  const destroyApp = (): void => {
    if (appDestroyed) return;
    appDestroyed = true;
    try {
      app.destroy();
    } catch (error) {
      warn(
        `world: fallo al liberar la vista previa: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };
  let observer: ResizeObserver | null = null;

  const build = (): void => {
    const mine = ++generation;
    const old = view;
    const next = new ActorView(
      { id: 0, look: current, dir, anim: "static" },
      {
        sprites: options.sprites,
        animate: false,
        now: () => 0,
        warn: (_k, m) => warn(m),
      },
      { emitEvents: false },
    );
    void next.ready.then(() => {
      if (destroyed || mine !== generation) {
        next.destroy();
        return;
      }
      view = next;
      holder.addChild(next.root);
      // La vista anterior suelta lo suyo cuando la nueva ya retiene lo compartido.
      old?.destroy(next.ready);
      draw();
      resolveReady();
    });
  };

  const initial = size();
  const started = app.init(...initial).then(() => {
    if (destroyed) {
      destroyApp();
      return;
    }
    rendered = initial;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => draw());
      observer.observe(parent);
    }
    app.canvas.style.display = "block";
    app.canvas.style.width = "100%";
    app.canvas.style.height = "100%";
    parent.appendChild(app.canvas);
    app.stage.addChild(holder);
    build();
  });
  started.catch((error: unknown) => {
    warn(
      `world: no se pudo crear la vista previa: ${error instanceof Error ? error.message : String(error)}`,
    );
  });

  return {
    update(nextLook) {
      if (destroyed) return;
      current = nextLook;
      ready = new Promise<void>((r) => {
        resolveReady = r;
      });
      void started.then(() => {
        if (!destroyed) build();
      });
    },
    setDirection(nextDir) {
      if (destroyed || nextDir === dir) return;
      dir = ((nextDir % 8) + 8) % 8;
      view?.setDir(dir);
      draw();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      view?.destroy();
      view = null;
      observer?.disconnect();
      void started.then(destroyApp, destroyApp);
    },
    get ready() {
      return ready;
    },
    get placeholder() {
      return view?.placeholder ?? false;
    },
  };
}
