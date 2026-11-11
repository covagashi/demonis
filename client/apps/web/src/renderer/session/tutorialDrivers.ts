/**
 * Minijuegos del PNJ de pago (sprint 52, H17), uno por sesión registrada: el reloj del guion
 * (`attachTutorialDriver`) y la carga del guion tras el `TC`. El guion sale de
 * `<assets>data/tutorials.json` (etapa `tutorials`) y sus textos `!LOCALIZEDSTRING<n>!` del lang
 * `scripts` (`SCR`, `DofusTranslator.getTutorialText`). Si no se puede leer, la sesión avisa y
 * contesta `TV0` (`TutorialServersManager.onFailed`).
 */

import {
  attachTutorialDriver,
  type Clock,
  type LangData,
  localizeScript,
  type Session,
  type TutorialDriver,
  type TutorialScript,
  tutorialTexts,
} from "@dc/game-core";

import { loadLang } from "./lang";
import type { SessionRegistry } from "./registry";

type Catalog = Readonly<Record<string, TutorialScript>>;

let catalog: Promise<Catalog> | null = null;

export function loadTutorials(
  assetsBaseUrl: string,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
): Promise<Catalog> {
  if (catalog !== null) return catalog;
  const url = `${assetsBaseUrl}data/tutorials.json`;
  catalog = fetcher(url)
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as Catalog;
    })
    .catch((error: unknown) => {
      console.warn(
        `minijuegos: no se pudo leer ${url}: ${error instanceof Error ? error.message : String(error)}`,
      );
      catalog = null;
      return {};
    });
  return catalog;
}

function errorText(lang: LangData): string | undefined {
  const base = lang.lang as Record<string, unknown> | undefined;
  const v = base?.NO_TUTORIALDATA_FILE;
  return typeof v === "string" ? v : undefined;
}

export interface TutorialDriversOptions {
  assetsBaseUrl: string;
  language: () => string;
}

/** Carga el guion pendiente de una sesión (fase `loading`) y lo arranca. */
async function startPending(
  session: Session,
  key: string,
  opts: TutorialDriversOptions,
): Promise<void> {
  const [scripts, lang] = await Promise.all([
    loadTutorials(opts.assetsBaseUrl),
    loadLang(opts.assetsBaseUrl, opts.language(), ["scripts", "lang"]),
  ]);
  const t = session.getState().world.tutorial;
  if (t === null || t.phase !== "loading" || t.key !== key) return;
  const raw = scripts[key];
  if (raw === undefined) {
    const text = errorText(lang);
    session.do({
      type: "tutorialStart",
      key,
      script: null,
      ...(text === undefined ? {} : { errorText: text }),
    });
    return;
  }
  session.do({
    type: "tutorialStart",
    key,
    script: localizeScript(raw, tutorialTexts(lang)),
  });
}

function attachOne(
  session: Session,
  clock: Clock,
  opts: TutorialDriversOptions,
): TutorialDriver {
  const driver = attachTutorialDriver(session, clock);
  let loading: string | null = null;
  const sync = (): void => {
    const t = session.getState().world.tutorial;
    if (t?.phase !== "loading") {
      loading = null;
      return;
    }
    if (loading === t.key) return;
    loading = t.key;
    void startPending(session, t.key, opts);
  };
  const off = session.subscribe(sync);
  sync();
  return {
    detach(): void {
      off();
      driver.detach();
    },
  };
}

export function attachTutorialDrivers(
  registry: SessionRegistry,
  clock: Clock,
  opts: TutorialDriversOptions,
): () => void {
  const drivers = new Map<
    string,
    { driver: TutorialDriver; session: Session }
  >();
  const sync = (): void => {
    const ids = new Set(registry.ids());
    for (const [id, entry] of drivers) {
      if (!ids.has(id) || registry.get(id) !== entry.session) {
        entry.driver.detach();
        drivers.delete(id);
      }
    }
    for (const id of ids) {
      const session = registry.get(id);
      if (session === undefined || drivers.has(id)) continue;
      drivers.set(id, { driver: attachOne(session, clock, opts), session });
    }
  };
  const off = registry.subscribe(sync);
  sync();
  return () => {
    off();
    for (const entry of drivers.values()) entry.driver.detach();
    drivers.clear();
  };
}
