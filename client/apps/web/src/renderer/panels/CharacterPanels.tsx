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
  ForgetSpellDialog,
  SpellsPanel,
  t,
  useActiveSessionDo,
  useShortcuts,
} from "@dc/ui";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { JobsHost } from "./JobsHost";
import { setPanelOpen, togglePanel, useOpenPanels } from "./panelStore";
import { SpellFileIcon, SpellIcon, useSpellIconAtlas } from "./spellIcons";
import { openWindow } from "./windowStore";

const PANEL_SHORTCUTS: Readonly<
  Record<string, "character" | "spells" | "jobs" | "friends" | "guild">
> = {
  openCharacteristics: "character",
  openSpells: "spells",
  openJobs: "jobs",
  openFriends: "friends",
  openGuild: "guild",
};

/** Atajos `openCharacteristics` (`C`), `openSpells` (`S`), `openJobs` (`J`), `openFriends` (`F`) y `openGuild` (`G`). */
function usePanelShortcuts(active: boolean): void {
  useShortcuts(
    Object.keys(PANEL_SHORTCUTS),
    (id) => {
      const panel = PANEL_SHORTCUTS[id];
      if (!active || panel === undefined) return false;
      togglePanel(panel);
    },
    { context: "world" },
  );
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
      onResetStats={(keepScrolls) =>
        void send({ type: "resetStats", keepScrolls })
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

/** Ventana «Olvidar un hechizo» que abre el servidor con `SF+` (sprint 47, H04). */
function ForgetSpellHost({
  state,
  lang,
}: {
  state: SessionState;
  lang: LangData;
}): ReactElement {
  const send = useActiveSessionDo();
  const book = useMemo(() => selectSpellBook(state, lang), [state, lang]);
  return (
    <ForgetSpellDialog
      spells={(book?.rows ?? []).map((r) => ({
        id: r.id,
        name: r.name,
        level: r.level,
      }))}
      onForget={(spellId) => void send({ type: "forgetSpell", spellId })}
      onCancel={() => void send({ type: "forgetSpell", spellId: -1 })}
    />
  );
}

/** Hueco `hudWindows`: Ficha y Hechizos de la sesión activa. */
function CharacterPanelsBody({
  lang,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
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
      {state.spells.forgetOpen && <ForgetSpellHost state={state} lang={lang} />}
      {open.includes("jobs") && (
        <JobsHost state={state} lang={lang} assetsBaseUrl={assetsBaseUrl} />
      )}
    </>
  );
}

export const CharacterPanels = withDeferredSession(CharacterPanelsBody);
