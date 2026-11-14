import type { ActorLang, ActorLook, LangData } from "@dc/game-core";
import { createContext, useContext } from "react";

import type { RegisterApi } from "../../contract/api";
import type { ServerOverride } from "../screens/servers";

/** Ajustes de la pantalla de login que se guardan en `settings` (C2). */
export interface LoginSettings {
  /** Nombre de cuenta recordado; la contraseña la guarda el sprint 19 con `safeStorage`. */
  rememberedAccount: string | null;
}

export interface ShellAssets {
  /** Base de `assets-out` (iconos de hechizo de la creación, sprint 53); sin ella, sin iconos. */
  baseUrl?: string;
  /** Ilustraciones del carrusel del login (`loadingbanners/`). */
  loginSlides: readonly string[];
  /** Arte de un servidor (`clips/artworks/servers/<id>.swf`); Pippop usa el del 2. */
  serverArt(serverId: number): string;
  /** Ilustración de clase (`demonis/classes/<id>.webp`, A §5; T7 paso 6). */
  classPortrait(classId: number, sex: number): string;
}

/** Vista previa de un actor (`mountActorPreview` de `@dc/world`, C7). */
export interface PreviewHandle {
  update(look: ActorLook): void;
  setDirection(dir: number): void;
  destroy(): void;
  /** Se cumple cuando se ha dibujado el último aspecto pedido (cambia con cada `update`). */
  readonly ready?: Promise<void>;
}

export interface ShellServices {
  version: string;
  lang: LangData;
  /** Adaptador del lang para los accesorios de la vista previa. */
  actorLang: ActorLang;
  mountPreview(
    parent: HTMLElement,
    look: ActorLook,
    dir: number,
  ): PreviewHandle;
  assets: ShellAssets;
  /** Dirección del login que enseña la línea de estado. */
  loginEndpoint: string;
  /** Marca: nombre y texto de un servidor por encima del lang (Pippop es el servidor 2). */
  serverOverrides: Readonly<Record<number, ServerOverride>>;
  /** Web del servidor para «Crear una cuenta» y «¿Has olvidado la contraseña?»; sin ella, aviso. */
  web: {
    register: string | null;
    recover: string | null;
    /** Ko-fi para «Apoyar» en servidores (sprint 42, `PIPPOP_KOFI_URL`); sin ella, no hay botón. */
    support: string | null;
  };
  /**
   * Registro de cuentas dentro del cliente (sprint 43, T2): formulario de «Crear una cuenta». Sin
   * él, el enlace usa `web.register` (o avisa de que no está configurado).
   */
  register: RegisterApi | null;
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
