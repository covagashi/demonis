import type { ReactElement } from "react";

import { Tooltip } from "../../components/Tooltip";
import { isTouchDevice, useDeviceMode } from "../../device";
import { t } from "../../i18n";
import { useKeyHints } from "../../shortcuts/keyHints";
import { HudTip } from "../HudTip";
import { PlusMenu, type PlusMenuProps, type PlusQuickEntry } from "../PlusMenu";
import { HudIcon, type HudIconName, RoundButton } from "../RoundButton";
import styles from "./SideMenu.module.css";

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

/** Los nueve paneles del menú con su tecla (sprint 16, T4); el sitio de cada uno lo da la maqueta v16b. */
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

/** Los botones de la columna, de arriba abajo tras el «+» (maqueta v16b `.col`). */
const COLUMN: readonly { id: PanelId; icon: HudIconName }[] = [
  { id: "inventory", icon: "bag" },
  { id: "spells", icon: "star" },
  { id: "character", icon: "person" },
  { id: "worldMap", icon: "map" },
  { id: "quests", icon: "bookmark" },
];

/** Entradas de panel del «+», en el orden de la maqueta. */
const QUICK: readonly PlusQuickEntry["id"][] = [
  "friends",
  "guild",
  "jobs",
  "mount",
  "heroes",
];

const CHAT_KEY = "Intro";

export interface SideMenuProps {
  /** Paneles que ya existen; el resto sale deshabilitado con «Disponible en el sprint N». */
  availablePanels?: readonly PanelId[];
  onOpenPanel: (id: PanelId) => void;
  /** Héroes en el «+»; sin él no se pinta. */
  heroes?: MenuHeroesButton;
  /** Montura en el «+» (sprint 51, H32); sin él no se pinta. */
  mount?: MenuMountButton;
  /** Botón del chat (Intro): mensajes sin leer y acción; sin él no se pinta. */
  chat?: { unread: number; onOpen: () => void };
  /** Menú «+»; sin él no se pinta. */
  plusMenu?: Omit<PlusMenuProps, "fighting" | "quick">;
  fighting?: boolean;
}

function panelKey(id: PanelId): string {
  return MENU_PANELS.find((p) => p.id === id)?.key ?? "";
}

/**
 * Columna de botones naranjas a la derecha (sprint 54, T4; maqueta v16b `.col`): «+», Inventario,
 * Hechizos, Ficha, Mapa del mundo, Misiones y Chat, cada uno con su tecla en la esquina y su nombre
 * al pasar el ratón. Amigos, Gremio, Oficios, Montura y Héroes viven en la tarjeta del «+».
 */
export function SideMenu({
  availablePanels = [],
  onOpenPanel,
  heroes,
  mount,
  chat,
  plusMenu,
  fighting = false,
}: SideMenuProps): ReactElement {
  // Sprint 55 (T1): sin ratón no hay «pasar por encima»; los nombres no salen al tocar.
  const touch = isTouchDevice(useDeviceMode());
  // Sprint 63 (T4): la tecla de la esquina, solo con `Alt` mantenida o el ajuste fijo; el aviso del
  // botón la dice siempre.
  const showKeys = useKeyHints();
  const quick: PlusQuickEntry[] = [];
  for (const id of QUICK) {
    if (id === "mount") {
      if (mount === undefined) continue;
      quick.push({
        id,
        keyLabel: "D",
        pressed: mount.open,
        onSelect: mount.onToggle,
      });
    } else if (id === "heroes") {
      if (heroes === undefined) continue;
      quick.push({
        id,
        keyLabel: "Alt+H",
        pressed: heroes.available ? heroes.open : false,
        disabled: !heroes.available,
        disabledKey: "hud.menu.heroesUnavailable",
        onSelect: heroes.onToggle,
      });
    } else {
      quick.push({
        id,
        keyLabel: panelKey(id),
        disabled: !availablePanels.includes(id),
        onSelect: () => onOpenPanel(id),
      });
    }
  }
  return (
    <nav
      className={styles.column}
      aria-label={t("hud.menu")}
      data-hud="side-menu"
    >
      {plusMenu !== undefined && (
        <PlusMenu {...plusMenu} fighting={fighting} quick={quick} />
      )}
      {COLUMN.map(({ id, icon }) => {
        const panel = MENU_PANELS.find((p) => p.id === id);
        if (panel === undefined) return null;
        const available = availablePanels.includes(id);
        const name = t(`hud.menu.${id}`);
        return (
          <Tooltip
            key={id}
            disabled={touch}
            side="left"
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
            <RoundButton
              aria-label={name}
              aria-keyshortcuts={panel.key}
              aria-disabled={!available || undefined}
              {...(showKeys ? { keyLabel: panel.key } : {})}
              data-panel={id}
              onClick={() => {
                if (available) onOpenPanel(id);
              }}
            >
              <HudIcon name={icon} />
            </RoundButton>
          </Tooltip>
        );
      })}
      {chat !== undefined && (
        <Tooltip
          disabled={touch}
          side="left"
          content={
            <HudTip
              title={t("hud.menu.chat")}
              detail={t("hud.menu.key", { key: CHAT_KEY })}
            />
          }
        >
          <RoundButton
            aria-label={t("hud.menu.chat")}
            aria-keyshortcuts="Enter"
            {...(showKeys ? { keyLabel: CHAT_KEY } : {})}
            count={chat.unread > 0 ? chat.unread : null}
            data-panel="chat"
            onClick={chat.onOpen}
          >
            <HudIcon name="chat" />
          </RoundButton>
        </Tooltip>
      )}
    </nav>
  );
}
