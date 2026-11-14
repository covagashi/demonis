import {
  type ChatTab,
  PUBLIC_TABS,
  type PublicChatTab,
  privateTab,
} from "@dc/game-core";
import { type CSSProperties, type ReactElement, useState } from "react";

import { isTouchDevice, useDeviceMode } from "../../device";
import { t } from "../../i18n";
import { isGroupChecked } from "./ChatFilters";
import styles from "./ChatTabs.module.css";
import { CHAT_GROUPS, type ChatGroupId } from "./groups";

export interface ChatTabsProps {
  /** Nombres de las conversaciones privadas abiertas (`ChatState.privates`). */
  privates: readonly string[];
  /** Mensajes no leídos por pestaña (`ChatState.unread`). */
  unread: ReadonlyMap<string, number>;
  active: ChatTab;
  onSelect: (tab: ChatTab) => void;
  /** `x` de una pestaña privada. */
  onClose: (name: string) => void;
  /** Letras de canal activas (`state.chat.channels`), para las casillas del engranaje. */
  channels: string;
  onSetChannel: (letter: string, on: boolean) => void;
  /** Sprint 51 (H33): botón del chat grande (`MAXI`) junto al engranaje; sin él no se pinta. */
  maximize?: { on: boolean; onToggle: () => void };
}

/** Color de cada pestaña pública (token del canal que recibe). */
const TAB_COLOR: Readonly<Record<PublicChatTab, string>> = {
  general: "--c-chat-message",
  party: "--c-chat-party",
  guild: "--c-chat-guild",
  trade: "--c-chat-trade",
  recruit: "--c-chat-recruitment",
};

const NO_LOCAL: ReadonlySet<ChatGroupId> = new Set();

/** Grupos con letra de `cC`: son los canales que el engranaje deja activar. */
const CHANNEL_GROUPS = CHAT_GROUPS.filter((g) => g.letters !== "");

function UnreadBadge({ count }: { count: number }): ReactElement | null {
  if (count <= 0) return null;
  return (
    <span
      className={styles.badge}
      role="status"
      aria-label={t("hud.chat.tab.unread", { count })}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/**
 * Fila de pestañas del chat (sprint 23, T10; 26 de alto): General, Grupo, Gremio, Comercio y
 * Reclutamiento, una por conversación privada abierta (con `x` y contador de no leídos) y el
 * engranaje con las casillas de canales activos.
 */
export function ChatTabs({
  privates,
  unread,
  active,
  onSelect,
  onClose,
  channels,
  onSetChannel,
  maximize,
}: ChatTabsProps): ReactElement {
  const [gearOpen, setGearOpen] = useState(false);
  const touch = isTouchDevice(useDeviceMode());
  return (
    <div
      className={styles.row}
      data-touch={touch || undefined}
      data-maximize={(maximize !== undefined && !touch) || undefined}
    >
      <div
        className={styles.tabs}
        role="tablist"
        aria-label={t("hud.chat.tabs")}
      >
        {PUBLIC_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            className={styles.tab}
            style={{ "--c": `var(${TAB_COLOR[tab]})` } as CSSProperties}
            aria-selected={active === tab}
            data-tab={tab}
            onClick={() => onSelect(tab)}
          >
            {t(`hud.chat.tab.${tab}`)}
            <UnreadBadge count={active === tab ? 0 : (unread.get(tab) ?? 0)} />
          </button>
        ))}
        {privates.map((name) => {
          const tab = privateTab(name);
          return (
            <span
              key={tab}
              className={styles.privateTab}
              style={{ "--c": "var(--c-chat-whisper)" } as CSSProperties}
            >
              <button
                type="button"
                role="tab"
                className={`${styles.tab} ${styles.privateButton}`}
                aria-selected={active === tab}
                data-tab={tab}
                title={name}
                onClick={() => onSelect(tab)}
              >
                <span className={styles.name}>{name}</span>
                <UnreadBadge
                  count={active === tab ? 0 : (unread.get(tab) ?? 0)}
                />
              </button>
              <button
                type="button"
                className={styles.close}
                aria-label={t("hud.chat.tab.close", { name })}
                onClick={() => onClose(name)}
              >
                <svg viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M2 2l6 6M8 2l-6 6" />
                </svg>
              </button>
            </span>
          );
        })}
      </div>
      {maximize !== undefined && (
        <button
          type="button"
          className={`${styles.gear} ${styles.maximize}`}
          aria-label={t(maximize.on ? "hud.chat.restore" : "hud.chat.maximize")}
          aria-pressed={maximize.on}
          data-part="maximize"
          onClick={maximize.onToggle}
        >
          <svg
            viewBox="0 0 16 16"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {maximize.on ? (
              <path d="M6 3v3H3M10 3v3h3M6 13v-3H3M10 13v-3h3" />
            ) : (
              <path d="M3 6V3h3M13 6V3h-3M3 10v3h3M13 10v3h-3" />
            )}
          </svg>
        </button>
      )}
      <button
        type="button"
        className={styles.gear}
        aria-label={t("hud.chat.settings")}
        aria-haspopup="true"
        aria-expanded={gearOpen}
        onClick={() => setGearOpen((o) => !o)}
      >
        <svg
          viewBox="0 0 16 16"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="8" cy="8" r="2.2" />
          <path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4" />
        </svg>
      </button>
      {gearOpen && (
        <fieldset
          className={styles.popover}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            setGearOpen(false);
          }}
        >
          <legend className={styles.legend}>
            {t("hud.chat.activeChannels")}
          </legend>
          {CHANNEL_GROUPS.map((group) => {
            const checked = isGroupChecked(group, channels, NO_LOCAL);
            return (
              <label key={group.id} className={styles.option}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    for (const letter of group.letters) {
                      onSetChannel(letter, !checked);
                    }
                  }}
                />
                {t(`hud.chat.group.${group.id}`)}
                <i
                  className={styles.swatch}
                  style={{ "--c": `var(${group.color})` } as CSSProperties}
                />
              </label>
            );
          })}
        </fieldset>
      )}
    </div>
  );
}
