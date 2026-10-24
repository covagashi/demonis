/**
 * Paneles Características y Hechizos con la sesión activa (sprint 21, T7). `@dc/ui` es
 * presentacional; aquí se leen los selectores de `@dc/game-core` (`selectCharacterSheet`,
 * `selectSpellBook`), se despachan las intenciones por `session.do` y se abren desde el menú del
 * banner o con `C` y `S`. Cambiar de héroe cambia los datos de los paneles abiertos.
 */

import {
  firstFreeSpellPosition,
  type IntentResult,
  type LangData,
  type SessionState,
  type SpellRow,
  selectCharacterSheet,
  selectSpellBook,
  selectSpellDetail,
} from "@dc/game-core";
import {
  CharacteristicsPanel,
  SpellsPanel,
  t,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { JobsHost } from "./JobsHost";
import { setPanelOpen, togglePanel, useOpenPanels } from "./panelStore";
import { SpellFileIcon, SpellIcon, useSpellIconAtlas } from "./spellIcons";
import { openWindow } from "./windowStore";

const selectState = (s: SessionState | null): SessionState | null => s;

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

/** `C`, `S` y `J` abren y cierran Ficha, Hechizos y Oficios (sin modificadores y fuera de los campos de texto). */
function usePanelShortcuts(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.shiftKey ||
        isEditable(event.target)
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "c") togglePanel("character");
      else if (key === "s") togglePanel("spells");
      else if (key === "j") togglePanel("jobs");
      else if (key === "f") togglePanel("friends");
      else if (key === "g") togglePanel("guild");
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}

/** Retrato de la ficha: la cara del personaje (`artworks/faces/<gfx>.webp`) recortada. */
function Portrait({
  assetsBaseUrl,
  gfx,
}: {
  assetsBaseUrl: string;
  gfx: number;
}): ReactElement {
  return (
    <div
      aria-hidden="true"
      style={{
        width: "100%",
        height: "100%",
        background: `url(${assetsBaseUrl}artworks/faces/${gfx}.webp) 46% 14% / 230% no-repeat`,
      }}
    />
  );
}

function refusedBoost(result: IntentResult): string | null {
  if (result.ok) return null;
  return result.reason === "noCapital"
    ? t("panels.character.boostNoCapital")
    : result.reason === "fight"
      ? t("panels.character.boostInFight")
      : t("panels.character.refused");
}

function CharacteristicsHost({
  state,
  lang,
  assetsBaseUrl,
}: {
  state: SessionState;
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement {
  const send = useActiveSessionDo();
  const sheet = useMemo(() => selectCharacterSheet(state, lang), [state, lang]);
  const [error, setError] = useState<string | null>(null);
  const gfx = state.character?.gfx ?? null;
  return (
    <CharacteristicsPanel
      sheet={sheet}
      error={error}
      prestige={state.demonis.prestige}
      onOpenPrestige={() => openWindow("prestige")}
      portrait={
        gfx === null ? null : (
          <Portrait assetsBaseUrl={assetsBaseUrl} gfx={gfx} />
        )
      }
      onBoost={(statId, points) =>
        setError(refusedBoost(send({ type: "boostStat", statId, points })))
      }
      onClose={() => setPanelOpen("character", false)}
    />
  );
}

type Notice = { kind: "info" | "error"; text: string };

function SpellsHost({
  state,
  lang,
  assetsBaseUrl,
}: {
  state: SessionState;
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement {
  const send = useActiveSessionDo();
  const book = useMemo(() => selectSpellBook(state, lang), [state, lang]);
  const atlas = useSpellIconAtlas(assetsBaseUrl);
  const [notice, setNotice] = useState<Notice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = useCallback((next: Notice | null) => {
    if (timer.current !== null) clearTimeout(timer.current);
    setNotice(next);
    if (next !== null) timer.current = setTimeout(() => setNotice(null), 4000);
  }, []);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  // `SUE` del servidor (subida o bajada rechazada): aviso con el mismo texto que el rechazo local.
  const upgradeErrors = state.spells.upgradeErrors;
  const seenErrors = useRef(upgradeErrors);
  useEffect(() => {
    if (upgradeErrors > seenErrors.current) {
      say({ kind: "error", text: t("panels.spells.refused") });
    }
    seenErrors.current = upgradeErrors;
  }, [upgradeErrors, say]);
  const className = useMemo(
    () => selectCharacterSheet(state, lang)?.className ?? "",
    [state, lang],
  );
  const detailOf = useCallback(
    (spellId: number, level: number) => selectSpellDetail(lang, spellId, level),
    [lang],
  );
  return (
    <SpellsPanel
      book={book}
      className={className}
      detailOf={detailOf}
      renderIcon={(row: SpellRow, size: number) =>
        // Sprint 28, T4: los hechizos modernos traen icono suelto (`demonis/modern/icons/...`).
        row.iconPath !== undefined ? (
          <SpellFileIcon
            src={`${assetsBaseUrl}${row.iconPath}`}
            size={size - 8}
          />
        ) : (
          <SpellIcon atlas={atlas} iconId={row.iconId} size={size - 8} />
        )
      }
      notice={notice}
      onUpgrade={(spellId) => {
        const result = send({ type: "upgradeSpell", spellId });
        say(
          result.ok
            ? null
            : { kind: "error", text: t("panels.spells.refused") },
        );
      }}
      onDowngrade={(spellId) => {
        const result = send({ type: "downgradeSpell", spellId });
        say(
          result.ok
            ? null
            : { kind: "error", text: t("panels.spells.refusedDown") },
        );
      }}
      onToBar={(spellId) => {
        const row = book?.rows.find((r) => r.id === spellId);
        if (row?.barPosition != null) {
          say({
            kind: "info",
            text: t("panels.spells.onBar", { position: row.barPosition }),
          });
          return;
        }
        const position = firstFreeSpellPosition(state);
        if (position === null) {
          say({ kind: "error", text: t("panels.spells.barFull") });
          return;
        }
        const result = send({ type: "moveSpellShortcut", spellId, position });
        say(
          result.ok
            ? { kind: "info", text: t("panels.spells.onBar", { position }) }
            : { kind: "error", text: t("panels.spells.refused") },
        );
      }}
      onClose={() => setPanelOpen("spells", false)}
    />
  );
}

/** Hueco `hudWindows`: Ficha y Hechizos de la sesión activa. */
export function CharacterPanels({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement | null {
  const state = useActiveSession(selectState);
  const open = useOpenPanels();
  usePanelShortcuts(state?.phase === "world");
  if (state === null) return null;
  return (
    <>
      {open.includes("character") && (
        <CharacteristicsHost
          state={state}
          lang={lang}
          assetsBaseUrl={assetsBaseUrl}
        />
      )}
      {open.includes("spells") && (
        <SpellsHost state={state} lang={lang} assetsBaseUrl={assetsBaseUrl} />
      )}
      {open.includes("jobs") && (
        <JobsHost state={state} lang={lang} assetsBaseUrl={assetsBaseUrl} />
      )}
    </>
  );
}
