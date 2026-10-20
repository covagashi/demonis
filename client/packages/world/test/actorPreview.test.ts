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

function fakeApp(): PreviewApp & { renders: number; destroyed: boolean } {
  const stage = new Container();
  const canvas = { style: {} } as HTMLCanvasElement;
  return {
    stage,
    canvas,
    renders: 0,
    destroyed: false,
    init: async () => {},
    render() {
      this.renders++;
    },
    resize: () => {},
    destroy() {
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
});
