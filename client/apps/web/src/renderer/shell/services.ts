/**
 * Servicios del shell de la app (sprint 15 T6): assets de las pantallas previas,
 * marca Pippop, ajustes del login en `settings` y dirección del login.
 */

import { createSpriteLibrary, type SpriteLibrary } from "@dc/assets-runtime";
import { createActorLang, type LangData, modernClassById } from "@dc/game-core";
import { mountActorPreview } from "@dc/world";

import type { RegisterApi } from "../../contract/api";
import type { ServerOverride } from "../screens/servers";
import type { ShellServices } from "./ShellContext";
import {
  loadLoginSettings,
  type SettingsStore,
  saveLoginSettings,
} from "./settings";

/**
 * Ilustraciones del carrusel: las de `loadingbanners/` que eligió la maqueta aprobada (etapa
 * `ui-art` del pipeline). Si faltan, el carrusel queda en «sin assets».
 */
/** Contacto público de Pippop (nunca el correo). */
const DISCORD_URL = "https://discord.gg/3XDhuAxR9V";

export const LOGIN_BANNERS: readonly number[] = [17, 10, 1, 6, 16, 5, 7];

/** Marca (docs/maquetas/README.md): el servidor 2 de Demonis es Pippop. */
export const SERVER_OVERRIDES: Readonly<Record<number, ServerOverride>> = {
  2: {
    name: "Pippop",
    description:
      "Pippop es un servidor EasyLike: el Dofus Retro de siempre, pero más llevadero. Clases modernas, héroes, Frigost y Gladiatrool.",
  },
};

/** La URL si es http(s); `null` si falta, está vacía o es de otro tipo. */
function webUrl(url: string | undefined): string | null {
  return url !== undefined && /^https?:\/\//i.test(url) ? url : null;
}

/** Destino por defecto del login de `createSession` (C4, sprint 04). */
export const LOGIN_ENDPOINT = "127.0.0.1:1135";

export function createShellServices(opts: {
  version: string;
  lang: LangData;
  assetsBaseUrl: string;
  store: SettingsStore | undefined;
  /** `window.dc.kofiUrl` (sprint 42); vacía o ausente, sin botón «Apoyar» en servidores. */
  kofiUrl?: string | undefined;
  /** `window.dc.build` (sprint 43, T1): commit corto, se enseña junto a la versión. */
  build?: string | undefined;
  /** `window.dc.register` (sprint 43, T2). */
  register?: RegisterApi | undefined;
}): ShellServices {
  const { assetsBaseUrl, store } = opts;
  // Una biblioteca de sprites para todas las vistas previas de la ventana (sprint 13: una por ventana).
  let sprites: SpriteLibrary | null = null;
  return {
    version:
      opts.build === undefined || opts.build === ""
        ? opts.version
        : `${opts.version} (${opts.build})`,
    lang: opts.lang,
    actorLang: createActorLang(opts.lang),
    mountPreview: (parent, look, dir) => {
      sprites ??= createSpriteLibrary(assetsBaseUrl);
      return mountActorPreview(parent, look, { sprites, dir });
    },
    assets: {
      baseUrl: assetsBaseUrl,
      loginSlides: LOGIN_BANNERS.map(
        (n) => `${assetsBaseUrl}loadingbanners/${n}.webp`,
      ),
      // Etapa `ui-art`: el frame 1 de `clips/artworks/servers/<id>.swf` recortado a su contenido.
      serverArt: (id) => `${assetsBaseUrl}ui/servers/${id}.webp`,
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
    // El registro va dentro del juego (sprint 43). La contraseña olvidada se pide en el Discord de
    // Pippop, su contacto público (H35, sprint 47): el servidor no tiene recuperación por correo.
    web: {
      register: null,
      recover: DISCORD_URL,
      support: webUrl(opts.kofiUrl),
    },
    register: opts.register ?? null,
    loadLoginSettings: () => loadLoginSettings(store),
    saveLoginSettings: (settings) => {
      void saveLoginSettings(store, settings);
    },
    // Pestaña nueva y sin `opener` (sprint 42); solo http(s).
    openExternal: (url) => {
      if (webUrl(url) !== null) window.open(url, "_blank", "noopener");
    },
  };
}
