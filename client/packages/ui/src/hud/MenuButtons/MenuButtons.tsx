import { Fragment, type ReactElement } from "react";
import { Tooltip } from "../../components/Tooltip";
import { t } from "../../i18n";
import { HudTip } from "../HudTip";
import { HeroesIcon, MENU_ICONS, MountIcon } from "./icons";
import styles from "./MenuButtons.module.css";

export type PanelId =
  | "character"
  | "spells"
  | "inventory"
  | "jobs"
  | "quests"
  | "worldMap"
  | "friends"
  | "guild"
  | "options";

export interface MenuPanel {
  id: PanelId;
  /** Tecla que se muestra (las fija el sprint 30; aquí solo se enseñan). */
  key: string;
  /** Sprint que construye el panel, para el motivo del botón deshabilitado. */
  sprint: number;
}

/** Los nueve botones del menú, en el orden de la maqueta (sprint 16, T4). */
export const MENU_PANELS: readonly MenuPanel[] = [
  { id: "character", key: "C", sprint: 21 },
  { id: "spells", key: "S", sprint: 21 },
  { id: "inventory", key: "I", sprint: 21 },
  { id: "jobs", key: "J", sprint: 21 },
  { id: "quests", key: "Q", sprint: 29 },
  { id: "worldMap", key: "M", sprint: 24 },
  { id: "friends", key: "F", sprint: 23 },
  { id: "guild", key: "G", sprint: 23 },
  { id: "options", key: "O", sprint: 30 },
];

/** Botón «Héroes» (sprint 19): abre y cierra el panel Héroes; atajo fijo `Alt+H`. */
export interface MenuHeroesButton {
  /** El panel está abierto (`aria-pressed`). */
  open: boolean;
  /** Hay modo Héroes en esta ventana (no lo hay en modo réplica). */
  available: boolean;
  onToggle: () => void;
}

/** Botón «Montura» (sprint 51, H32; `_btnMount` del Flash): abre la ventana, atajo `D`. */
export interface MenuMountButton {
  open: boolean;
  onToggle: () => void;
}

export interface MenuButtonsProps {
  /** Paneles que ya existen; el resto sale deshabilitado con «Disponible en el sprint N». */
  availablePanels?: readonly PanelId[];
  onOpenPanel: (id: PanelId) => void;
  /** Botón «Héroes» delante de los nueve paneles; sin él no se pinta. */
  heroes?: MenuHeroesButton;
  /** Botón «Montura» tras «Gremio», como en el Flash (`Banner.as:2586-2604`); sin él no se pinta. */
  mount?: MenuMountButton;
  className?: string;
}

/** Botones redondos del menú, a la derecha del banner (sprint 16, T4). */
export function MenuButtons({
  availablePanels = [],
  onOpenPanel,
  heroes,
  mount,
  className,
}: MenuButtonsProps): ReactElement {
  return (
    <nav
      className={[styles.menu, className].filter(Boolean).join(" ")}
      aria-label={t("hud.menu")}
    >
      {heroes !== undefined && (
        <Tooltip
          side="top"
          content={
            <HudTip
              title={t("hud.menu.heroes")}
              detail={
                heroes.available
                  ? t("hud.menu.key", { key: "Alt+H" })
                  : t("hud.menu.heroesUnavailable")
              }
            />
          }
        >
          <button
            type="button"
            className={styles.button}
            aria-label={t("hud.menu.heroes")}
            aria-keyshortcuts="Alt+H"
            aria-pressed={heroes.available ? heroes.open : undefined}
            aria-disabled={!heroes.available || undefined}
            data-panel="heroes"
            onClick={() => {
              if (heroes.available) heroes.onToggle();
            }}
          >
            <HeroesIcon />
          </button>
        </Tooltip>
      )}
      {MENU_PANELS.map((panel) => {
        const available = availablePanels.includes(panel.id);
        const name = t(`hud.menu.${panel.id}`);
        const Icon = MENU_ICONS[panel.id];
        const button = (
          <Tooltip
            key={panel.id}
            side="top"
            content={
              <HudTip
                title={name}
                detail={
                  available
                    ? t("hud.menu.key", { key: panel.key })
                    : t("hud.menu.keyUnavailable", {
                        key: panel.key,
                        sprint: panel.sprint,
                      })
                }
              />
            }
          >
            <button
              type="button"
              className={styles.button}
              aria-label={name}
              aria-keyshortcuts={panel.key}
              aria-disabled={!available || undefined}
              data-panel={panel.id}
              onClick={() => {
                if (available) onOpenPanel(panel.id);
              }}
            >
              <Icon />
            </button>
          </Tooltip>
        );
        if (panel.id !== "guild" || mount === undefined) return button;
        return (
          <Fragment key={panel.id}>
            {button}
            <Tooltip
              side="top"
              content={
                <HudTip
                  title={t("hud.menu.mount")}
                  detail={t("hud.menu.key", { key: "D" })}
                />
              }
            >
              <button
                type="button"
                className={styles.button}
                aria-label={t("hud.menu.mount")}
                aria-keyshortcuts="D"
                aria-pressed={mount.open}
                data-panel="mount"
                onClick={mount.onToggle}
              >
                <MountIcon />
              </button>
            </Tooltip>
          </Fragment>
        );
      })}
    </nav>
  );
}
