/**
 * Cambio de idioma sin reiniciar (sprint 30, revisión final): al cambiar `general.language` se carga
 * el `LangData` del idioma nuevo (con la regla de respaldo por familia y las traducciones de
 * `lang-overrides`, `loadLang`), se pasa a cada sesión (`Session.setLang`) y se avisa para volver a
 * pintar. Los paquetes ya recibidos no se piden de nuevo; el login sigue mandando el idioma solo en
 * las conexiones nuevas.
 */

import type { LangData, Session } from "@dc/game-core";

export interface LangSwitcher {
  /** `LangData` vigente. */
  current(): LangData;
  /** Idioma del `LangData` vigente (o del que se está cargando). */
  language(): string;
  /** Carga `language` si no es el vigente; una respuesta vieja se descarta. */
  switchTo(language: string): Promise<void>;
  subscribe(cb: () => void): () => void;
}

export function createLangSwitcher(opts: {
  language: string;
  lang: LangData;
  load: (language: string) => Promise<LangData>;
  sessions: () => Iterable<Pick<Session, "setLang">>;
  warn?: (message: string) => void;
}): LangSwitcher {
  let lang = opts.lang;
  let wanted = opts.language;
  const listeners = new Set<() => void>();
  return {
    current: () => lang,
    language: () => wanted,
    async switchTo(language) {
      if (language === wanted) return;
      wanted = language;
      let next: LangData;
      try {
        next = await opts.load(language);
      } catch (error) {
        (opts.warn ?? ((m: string) => console.warn(m)))(
          `lang: no se pudo cargar «${language}» (${error instanceof Error ? error.message : String(error)})`,
        );
        return;
      }
      // Otro cambio llegó mientras se cargaba: manda el último.
      if (wanted !== language) return;
      lang = next;
      for (const session of opts.sessions()) session.setLang?.(next);
      for (const cb of [...listeners]) cb();
    },
    subscribe(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
  };
}
