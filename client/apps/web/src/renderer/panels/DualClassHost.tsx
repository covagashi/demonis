/**
 * Ventana Clase secundaria de la sesión activa (sprint 28, T6). Se abre con
 * `useWindowOpen("dual-class")` (menú «+» del banner, `windowStore.ts`) y al abrirla pide `YDQ`
 * (`dualClassQuery`); el servidor responde `YDC`, que también llega tras elegir o quitar.
 */

import type { LangData, SessionState } from "@dc/game-core";
import {
  type DualClassInfo,
  type DualClassSpell,
  DualClassWindow,
  useActiveSessionDo,
} from "@dc/ui";
import { type ReactElement, useEffect, useMemo } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { buildClassViews, buildSpellViews } from "./dualClassView";
import { SpellFileIcon, SpellIcon, useSpellIconAtlas } from "./spellIcons";
import { setWindowOpen, useWindowOpen } from "./windowStore";

const closeWindow = (): void => setWindowOpen("dual-class", false);

function DualClassHostBody({
  lang,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const open = useWindowOpen("dual-class");
  const atlas = useSpellIconAtlas(assetsBaseUrl);
  const views = useMemo(() => buildClassViews(lang), [lang]);
  const classes = useMemo<DualClassInfo[]>(
    () =>
      views.map((v) => ({
        id: v.id,
        name: v.name,
        specialty: v.specialty,
        description: v.description,
        modern: v.modern,
        portrait: `${assetsBaseUrl}demonis/classes/${v.slug}.webp`,
      })),
    [views, assetsBaseUrl],
  );
  const spellsOf = useMemo(
    () =>
      (classId: number): DualClassSpell[] =>
        buildSpellViews(lang, classId).map((s) => ({
          id: s.id,
          name: s.name,
          description: s.description,
          rank: s.rank,
          minLevel: s.minLevel,
          icon:
            s.icon === null ? null : s.icon.kind === "file" ? (
              <SpellFileIcon src={`${assetsBaseUrl}${s.icon.path}`} size={40} />
            ) : (
              <SpellIcon atlas={atlas} iconId={s.icon.iconId} size={40} />
            ),
        })),
    [lang, atlas, assetsBaseUrl],
  );

  const ready =
    state !== null && state.phase === "world" && state.character !== null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo la apertura dispara la consulta
  useEffect(() => {
    if (open && ready) send({ type: "dualClassQuery" });
  }, [open, ready]);

  if (!open || state === null || !ready) return null;
  return (
    <DualClassWindow
      key={state.sessionId}
      dualClass={state.demonis.dualClass}
      classes={classes}
      spellsOf={spellsOf}
      fighting={state.fight !== null || state.exchange !== null}
      onIntent={send}
      onClose={closeWindow}
    />
  );
}

export const DualClassHost = withDeferredSession(DualClassHostBody);
