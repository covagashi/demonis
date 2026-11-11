/**
 * Textos de un guion de minijuego (sprint 52, H17): `!LOCALIZEDSTRING<n>!` en los parámetros (y un
 * nivel dentro de objetos, como `UI_OPEN CenterText {text}`) se sustituyen por `SCR[n]` del lang
 * `scripts` (`TutorialManager.executeBloc`, `DofusTranslator.getTutorialText`).
 */

import type { LangData } from "../lang/types";
import type { TutorialScript } from "./types";

const LOCALIZED = /^!LOCALIZEDSTRING(\d+)!$/u;

export function localizeScript(
  script: TutorialScript,
  texts: Readonly<Record<string, unknown>>,
): TutorialScript {
  const text = (v: unknown): unknown => {
    if (typeof v !== "string") return v;
    const m = LOCALIZED.exec(v);
    if (m === null) return v;
    const found = texts[m[1] as string];
    return typeof found === "string" ? found : v;
  };
  const deep = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(text);
    if (v !== null && typeof v === "object") {
      return Object.fromEntries(
        Object.entries(v as Record<string, unknown>).map(([k, x]) => [
          k,
          text(x),
        ]),
      );
    }
    return text(v);
  };
  return {
    ...script,
    blocs: script.blocs.map((b) =>
      b.kind === "action" ? { ...b, params: b.params.map(deep) } : b,
    ),
  };
}

/** `SCR` del lang `scripts`, o vacío si no está cargado. */
export function tutorialTexts(
  lang: LangData,
): Readonly<Record<string, unknown>> {
  const scripts = lang.scripts as { SCR?: Record<string, unknown> } | undefined;
  return scripts?.SCR ?? {};
}
