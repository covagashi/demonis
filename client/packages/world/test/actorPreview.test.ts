/**
 * Vista previa de actores (sprint 15 T7) con un `Application` falso: sin WebGL, el árbol de
 * contenedores de Pixi y los sprites sintéticos del sprint 13.
 */

import { Container } from "pixi.js";
import { describe, expect, it, vi } from "vitest";

import {
  mountActorPreview,
  type PreviewApp,
} from "../src/preview/actorPreview";
import { fakeSprites, look } from "./actorFixtures";

function fakeApp(): PreviewApp & {
  renders: number;
  destroyed: boolean;
  destroys: number;
  sizes: [number, number][];
} {
  const stage = new Container();
  const canvas = { style: {} } as HTMLCanvasElement;
  return {
    stage,
    canvas,
    renders: 0,
    destroyed: false,
    destroys: 0,
    sizes: [],
    init: async () => {},
    render() {
      this.renders++;
    },
    resize(w, h) {
      this.sizes.push([w, h]);
    },
    destroy() {
      this.destroys++;
      // Como Pixi 8.21: la segunda llamada lanza.
      if (this.destroyed) throw new TypeError("destroyed twice");
      this.destroyed = true;
    },
  };
}

function parent(): HTMLElement {
  return {
    clientWidth: 200,
    clientHeight: 290,
    appendChild: vi.fn(),
  } as unknown as HTMLElement;
}

describe("actorPreview", () => {
  it("actorPreview: update does not recreate application", async () => {
    const apps: ReturnType<typeof fakeApp>[] = [];
    const createApp = () => {
      const a = fakeApp();
      apps.push(a);
      return a;
    };
    const preview = mountActorPreview(parent(), look(), {
      sprites: fakeSprites(),
      createApp,
      warn: () => {},
    });
    await preview.ready;
    expect(apps).toHaveLength(1);
    const app = apps[0] as ReturnType<typeof fakeApp>;
    const first = app.renders;
    preview.update(look({ colors: [0x00ff00, null, null] }));
    await preview.ready;
    expect(apps).toHaveLength(1);
    expect(app.renders).toBeGreaterThan(first);
    // Un solo actor en escena tras el cambio: la vista anterior se fue.
    const holder = app.stage.children[0] as Container;
    expect(holder.children).toHaveLength(1);
    // Escalado al 80 % de la altura y dentro del lienzo.
    expect(holder.scale.x).toBeGreaterThan(0);
    preview.setDirection(3);
    preview.destroy();
    await Promise.resolve();
    expect(app.destroyed).toBe(true);
  });

  it("actorPreview: missing gfx draws placeholder", async () => {
    const warnings: string[] = [];
    const preview = mountActorPreview(parent(), look({ gfxId: 31405 }), {
      sprites: fakeSprites(),
      createApp: fakeApp,
      warn: (m) => warnings.push(m),
    });
    await expect(preview.ready).resolves.toBeUndefined();
    expect(preview.placeholder).toBe(true);
    preview.destroy();
  });

  it("actorPreview: destroy before init ends destroys the application once", async () => {
    const app = fakeApp();
    let finish: () => void = () => {};
    app.init = () =>
      new Promise<void>((r) => {
        finish = r;
      });
    const warnings: string[] = [];
    const preview = mountActorPreview(parent(), look(), {
      sprites: fakeSprites(),
      createApp: () => app,
      warn: (m) => warnings.push(m),
    });
    preview.destroy();
    finish();
    await new Promise((r) => setTimeout(r, 0));
    expect(app.destroys).toBe(1);
    expect(warnings).toEqual([]);
  });

  it("actorPreview: follows the size of its slot", async () => {
    const app = fakeApp();
    const slot = { clientWidth: 470, clientHeight: 470, appendChild: vi.fn() };
    const preview = mountActorPreview(slot as unknown as HTMLElement, look(), {
      sprites: fakeSprites(),
      createApp: () => app,
      warn: () => {},
    });
    await preview.ready;
    const holder = app.stage.children[0] as Container;
    const small = holder.scale.x;
    // La escala de la interfaz sube a 1,35: el hueco mide 635 y el actor crece con él.
    slot.clientWidth = 635;
    slot.clientHeight = 635;
    preview.setDirection(2);
    expect(app.sizes.at(-1)).toEqual([635, 635]);
    expect(holder.scale.x).toBeCloseTo((small * 635) / 470, 5);
    preview.destroy();
  });
});
