import { type CSSProperties, type ReactElement, useState } from "react";

import { Dialog } from "../../components/Dialog";
import { Tooltip } from "../../components/Tooltip";
import { t } from "../../i18n";
import { HudTip } from "../HudTip";
import styles from "./ChatFilters.module.css";
import { CHAT_GROUPS, type ChatGroup, type ChatGroupId } from "./groups";

export interface ChatFiltersProps {
  /** Letras de canal activas (`state.chat.channels`). */
  channels: string;
  /** Grupos solo locales (errores y eventos) que el jugador ha ocultado. */
  localHidden: ReadonlySet<ChatGroupId>;
  onToggleLocal: (group: ChatGroupId) => void;
  /** Un `cC` por letra; el pegamento lo manda con `setChannel`. */
  onSetChannel: (letter: string, on: boolean) => void;
  searchOpen: boolean;
  onToggleSearch: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onClear: () => void;
  /** Ya se avisó de lo del canal general (no vuelve a salir el aviso). */
  generalWarned?: boolean;
  onGeneralWarned?: () => void;
}

/** ¿Está marcado el filtro? Los de letra, según los canales del servidor. */
export function isGroupChecked(
  group: ChatGroup,
  channels: string,
  localHidden: ReadonlySet<ChatGroupId>,
): boolean {
  if (group.letters === "") return !localHidden.has(group.id);
  return [...group.letters].some((l) => channels.includes(l));
}

const ICON = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** Fila de filtros del chat (36 de alto): 10 casillas de color y tres botones. */
export function ChatFilters({
  channels,
  localHidden,
  onToggleLocal,
  onSetChannel,
  searchOpen,
  onToggleSearch,
  collapsed,
  onToggleCollapsed,
  onClear,
  generalWarned,
  onGeneralWarned,
}: ChatFiltersProps): ReactElement {
  const [warnedOwn, setWarnedOwn] = useState(false);
  const warned = generalWarned ?? warnedOwn;
  const [asking, setAsking] = useState(false);

  const apply = (group: ChatGroup, on: boolean): void => {
    if (group.letters === "") onToggleLocal(group.id);
    else for (const letter of group.letters) onSetChannel(letter, on);
  };

  const toggle = (group: ChatGroup): void => {
    const checked = isGroupChecked(group, channels, localHidden);
    if (checked && group.id === "general" && !warned) {
      setAsking(true);
      return;
    }
    apply(group, !checked);
  };

  const foldLabel = collapsed ? t("hud.chat.unfold") : t("hud.chat.fold");
  return (
    // biome-ignore lint/a11y/useSemanticElements: fieldset no admite el diseño flex de la barra
    <div
      className={styles.filters}
      role="group"
      aria-label={t("hud.chat.filters")}
    >
      {CHAT_GROUPS.map((group) => {
        const name = t(`hud.chat.group.${group.id}`);
        const checked = isGroupChecked(group, channels, localHidden);
        return (
          <Tooltip
            key={group.id}
            side="top"
            content={<HudTip title={name} detail={t("hud.chat.filter.hint")} />}
          >
            <button
              type="button"
              className={styles.box}
              style={{ "--c": `var(${group.color})` } as CSSProperties}
              aria-pressed={checked}
              aria-label={name}
              data-group={group.id}
              onClick={() => toggle(group)}
            />
          </Tooltip>
        );
      })}
      <span className={styles.spacer} />
      <button
        type="button"
        className={styles.icon}
        aria-label={t("hud.chat.search")}
        aria-pressed={searchOpen}
        onClick={onToggleSearch}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true" {...ICON}>
          <circle cx="7" cy="7" r="4.5" />
          <path d="M10.5 10.5l3.5 3.5" />
        </svg>
      </button>
      <button
        type="button"
        className={styles.icon}
        aria-label={foldLabel}
        aria-expanded={!collapsed}
        onClick={onToggleCollapsed}
      >
        <svg
          viewBox="0 0 16 16"
          aria-hidden="true"
          className={collapsed ? styles.flipped : undefined}
          {...ICON}
        >
          <path d="M4 10l4-4 4 4" />
        </svg>
      </button>
      <button
        type="button"
        className={`${styles.icon} ${styles.danger}`}
        aria-label={t("hud.chat.clear")}
        onClick={onClear}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true" {...ICON}>
          <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 9h5.6l.7-9" />
        </svg>
      </button>
      <Dialog
        open={asking}
        title={t("hud.chat.generalWarnTitle")}
        description={t("hud.chat.generalWarn")}
        confirmLabel={t("hud.chat.generalWarnConfirm")}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          setWarnedOwn(true);
          onGeneralWarned?.();
          const general = CHAT_GROUPS.find((g) => g.id === "general");
          if (general !== undefined) apply(general, false);
        }}
      />
    </div>
  );
}
