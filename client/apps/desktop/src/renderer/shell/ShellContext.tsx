import type { LangData } from "@dc/game-core";
import { createContext, useContext } from "react";

import type { ServerOverride } from "../screens/servers";

/** Ajustes de la pantalla de login que se guardan en `settings` (C2). */
export interface LoginSettings {
  /** Nombre de cuenta recordado; la contraseña la guarda el sprint 19 con `safeStorage`. */
  rememberedAccount: string | null;
}

export interface ShellAssets {
  /** Ilustraciones del carrusel del login (`loadingbanners/`). */
  loginSlides: readonly string[];
  /** Arte de un servidor (`clips/artworks/servers/<id>.swf`); Pippop usa el del 2. */
  serverArt(serverId: number): string;
}

export interface ShellServices {
  version: string;
  lang: LangData;
  assets: ShellAssets;
  /** Dirección del login que enseña la línea de estado. */
  loginEndpoint: string;
  /** Marca: nombre y texto de un servidor por encima del lang (Pippop es el servidor 2). */
  serverOverrides: Readonly<Record<number, ServerOverride>>;
  /** Web del servidor para «Crear una cuenta» y «¿Has olvidado la contraseña?»; sin ella, aviso. */
  web: { register: string | null; recover: string | null };
  loadLoginSettings(): Promise<LoginSettings>;
  saveLoginSettings(settings: LoginSettings): void;
  openExternal(url: string): void;
}

const ShellContext = createContext<ShellServices | null>(null);

export const ShellProvider = ShellContext.Provider;

export function useShell(): ShellServices {
  const services = useContext(ShellContext);
  if (services === null) throw new Error("useShell: falta <ShellProvider>");
  return services;
}
