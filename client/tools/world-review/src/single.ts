/**
 * Un solo sprite sobre fondo transparente (sprint 13, T6, pregunta 13-12): la animación `symbol`
 * del gfx `sprite` en su frame 0, sin colores ni accesorios, con el mismo encuadre que el oráculo
 * 9.2 del sprint 10 (`tools/pipeline/src/verify/oracle.ts`: caja `boundsPx` con 12 px de margen,
 * a escala 2) para comparar con `assets-out/_build/review/verify/sprites_<gfx>_<symbol>_0-ffdec.png`.
 * `scale` cambia la escala (la reducción que sufren las piezas al dibujarse).
 */

import { createSpriteLibrary } from "@dc/assets-runtime";
import { Application, Container } from "pixi.js";

// Interno de `@dc/world` (no se exporta en su `index.ts`): se importa la fuente.
import { PartsClip } from "../../../packages/world/src/sprite/PartsClip";

export async function renderSingleSprite(
  params: URLSearchParams,
  warn: (m: string) => void,
  mipmaps: boolean,
): Promise<void> {
  const gfx = Number(params.get("sprite"));
  const symbol = params.get("symbol") ?? "staticR";
  const scale = Number(params.get("scale") ?? "2");
  const sprites = createSpriteLibrary("/assets/", { warn, mipmaps });
  const meta = await sprites.load("sprite", gfx);
  if (meta === null) throw new Error(`sin sprite ${gfx}`);
  const owner = {};
  await sprites.loadAnims("sprite", gfx, [symbol], owner);
  const anim = meta.anims[symbol];
  if (anim === undefined) throw new Error(`sin ${symbol} en ${gfx}`);
  const [x0, x1, y0, y1] = anim.boundsPx;
  const pad = 12;
  const originX = Math.ceil(-x0 + pad);
  const originY = Math.ceil(-y0 + pad);
  const width = Math.ceil(x1 - x0 + 2 * pad + 1);
  const height = Math.ceil(y1 - y0 + 2 * pad + 1);

  const app = new Application();
  await app.init({
    width: width * scale,
    height: height * scale,
    backgroundAlpha: 0,
    resolution: 1,
    antialias: false,
    preference: "webgl",
  });
  const host = document.getElementById("world");
  if (host === null) throw new Error("falta #world");
  app.canvas.id = "single";
  // Fondo transparente en la captura: ni la página ni el contenedor pintan negro.
  document.documentElement.style.background = "transparent";
  document.body.style.background = "transparent";
  host.appendChild(app.canvas);
  const root = new Container();
  root.position.set(originX * scale, originY * scale);
  root.scale.set(scale);
  const clip = new PartsClip({
    meta,
    texture: (name) => sprites.texture("sprite", gfx, name),
    warn,
  });
  clip.play(symbol, 0, { animate: false });
  root.addChild(clip.root);
  app.stage.addChild(root);
  app.render();
  await new Promise((r) =>
    requestAnimationFrame(() => requestAnimationFrame(r)),
  );
}
