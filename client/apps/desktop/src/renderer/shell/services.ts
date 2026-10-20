/**
 * Servicios del shell para la app de Electron (sprint 15 T6): assets de las pantallas previas,
 * marca Pippop, ajustes del login en `settings` y dirección del login.
 */

import { createSpriteLibrary, type SpriteLibrary } from "@dc/assets-runtime";
import { createActorLang, type LangData, modernClassById } from "@dc/game-core";
import { mountActorPreview } from "@dc/world";

import type { ServerOverride } from "../screens/servers";
import type { ShellServices } from "./ShellContext";
import {
  loadLoginSettings,
  type SettingsStore,
  saveLoginSettings,
} from "./settings";

/**
 * Ilustraciones del carrusel: las de `loadingbanners/` que eligió la maqueta aprobada (etapa
 * `ui-banners` del pipeline). Si faltan, el carrusel queda en «sin assets».
 */
export const LOGIN_BANNERS: readonly number[] = [17, 10, 1, 6, 16, 5, 7];

/** Marca (docs/maquetas/README.md): el servidor 2 de Demonis es Pippop. */
export const SERVER_OVERRIDES: Readonly<Record<number, ServerOverride>> = {
  2: {
    name: "Pippop",
    description:
      "Pippop es un servidor EasyLike: el Dofus Retro de siempre, pero más llevadero. Clases modernas, héroes, Frigost y Gladiatrool.",
  },
};

/** Destino por defecto del login de `createSession` (C4, sprint 04). */
export const LOGIN_ENDPOINT = "127.0.0.1:1135";

export function createShellServices(opts: {
  version: string;
  lang: LangData;
  assetsBaseUrl: string;
  store: SettingsStore | undefined;
}): ShellServices {
  const { assetsBaseUrl, store } = opts;
  // Una biblioteca de sprites para todas las vistas previas de la ventana (sprint 13: una por ventana).
  let sprites: SpriteLibrary | null = null;
  return {
    version: opts.version,
    lang: opts.lang,
    actorLang: createActorLang(opts.lang),
    mountPreview: (parent, look, dir) => {
      sprites ??= createSpriteLibrary(assetsBaseUrl);
      return mountActorPreview(parent, look, { sprites, dir });
    },
    assets: {
      loginSlides: LOGIN_BANNERS.map(
        (n) => `${assetsBaseUrl}loadingbanners/${n}.webp`,
      ),
      // Etapa `shapes-artworks`: `clips/artworks/<ruta>.swf` → `artworks/<ruta>.webp` (frame 1).
      serverArt: (id) => `${assetsBaseUrl}artworks/servers/${id}.webp`,
      classPortrait: (id, sex) => {
        // Modernas: retratos propios de Demonis (etapa `shapes-demonis`), uno por clase.
        const modern = modernClassById(id);
        if (modern !== undefined) {
          return `${assetsBaseUrl}demonis/images/personnage/portraits/portrait-${modern.original.toLowerCase()}.webp`;
        }
        return `${assetsBaseUrl}artworks/breeds/slide/${id}${sex === 1 ? 1 : 0}.webp`;
      },
    },
    serverOverrides: SERVER_OVERRIDES,
    loginEndpoint: LOGIN_ENDPOINT,
    // Sin web configurada todavía: los enlaces enseñan un aviso.
    web: { register: null, recover: null },
    loadLoginSettings: () => loadLoginSettings(store),
    saveLoginSettings: (settings) => {
      void saveLoginSettings(store, settings);
    },
    openExternal: () => {},
  };
}
