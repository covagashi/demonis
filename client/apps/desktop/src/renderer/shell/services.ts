/**
 * Servicios del shell para la app de Electron (sprint 15 T6): assets de las pantallas previas,
 * marca Pippop, ajustes del login en `settings` y dirección del login.
 */

import type { LangData } from "@dc/game-core";

import type { ServerOverride } from "../screens/servers";
import type { ShellServices } from "./ShellContext";
import {
  loadLoginSettings,
  type SettingsStore,
  saveLoginSettings,
} from "./settings";

/**
 * Ilustraciones del carrusel: las de `loadingbanners/` que eligió la maqueta aprobada. El pipeline
 * aún no las exporta (docs/backlog.md): mientras falten, el carrusel queda en «sin assets».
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
  return {
    version: opts.version,
    lang: opts.lang,
    assets: {
      loginSlides: LOGIN_BANNERS.map(
        (n) => `${assetsBaseUrl}ui/loadingbanners/${n}.webp`,
      ),
      serverArt: (id) => `${assetsBaseUrl}ui/servers/${id}.webp`,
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
