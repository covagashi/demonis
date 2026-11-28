import type {
  BannerSheet,
  MapInfo,
  QuickBarSlot,
  SettingPath,
} from "@dc/game-core";
import {
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

import { usePick } from "../../components/ItemSlot";
import { useDeviceMode } from "../../device";
import { t } from "../../i18n";
import { setSetting, useSetting } from "../../settings/useSettings";
import { runShortcut } from "../../shortcuts/useShortcut";
import type { AutopilotChipProps } from "../AutopilotChip";
import type { BuffBarProps } from "../BuffBar";
import type { CompanionBadgeProps } from "../CompanionBadge";
import type { FrigostSearchButtonProps } from "../FrigostSearchButton";
import type { MapFightsButtonProps } from "../MapFightsButton";
import { MapTitle } from "../MapTitle";
import { Minimap, type MinimapProps } from "../Minimap";
import {
  PhoneMenu,
  type PhoneMenuEntry,
  type PhoneMenuGroup,
} from "../PhoneMenu";
import { PLUS_ENTRIES, type PlusMenuProps } from "../PlusMenu";
import { Portrait, type PortraitXp } from "../Portrait";
import { QuickBar, type QuickBarProps } from "../QuickBar";
import { QuickItemsButton } from "../QuickItemsButton";
import { HudIcon, type HudIconName, RoundButton } from "../RoundButton";
import type { SideMenuProps } from "../SideMenu";
import { SpellWheel, spellWheelEntries } from "../SpellWheel";
import { StatusColumn } from "../StatusColumn";
import type { SystemButtonsProps } from "../SystemButtons";
import { TopRail } from "../TopRail";
import styles from "./FloatingHud.module.css";

export interface FloatingHudProps {
  /** Sesión a la que pertenece el HUD (se refleja en `data-session`; el estado lo selecciona `apps/web`). */
  sessionId: string;
  /** `selectBannerSheet`; `null` sin personaje: el retrato pinta un anillo vacío. */
  sheet: BannerSheet | null;
  /** `selectDisplayedHp(state, now)`. */
  hp: { current: number; max: number } | null;
  /** `selectApMp(state)`. */
  apMp: { ap: number; mp: number } | null;
  /**
   * Experiencia del bloque 0 de `As` y `progress` de `selectXpBar` en [0, 1]; `mode` y `rank`
   * (sprint 28) dicen si la medalla es la de nivel o la de Prestigio.
   */
  xp: PortraitXp | null;
  fighting: boolean;
  /** Sprint 18 (T5): PM que costaría el camino bajo el ratón en pelea; `null` o ausente = nada. */
  mpCost?: number | null;
  /** Cara del personaje (`artworks/faces/<gfx>.webp`); `null` o ausente sin assets. */
  faceUrl?: string | null;
  /** Sprint 29 (T7): compañero de Frigost, medalla del retrato; sin signos no se pinta. */
  companion?: CompanionBadgeProps;
  /** Nombre del mapa y coordenadas arriba en el centro (T6); la tecla del atajo `toggleMinimap`. */
  mapTitle: { info: MapInfo | null; showCoords?: boolean; keyLabel?: string };
  /**
   * Minimapa bajo el nombre (T6): plegado por defecto (`display.minimapOpen`); un clic en el nombre
   * o `N` lo abren (`onToggle`). En pelea no se pinta.
   */
  minimap: Omit<MinimapProps, "sessionId"> & {
    open: boolean;
    onToggle: () => void;
  };
  /** Autopilot en curso, chip de la columna de estado (sprint 29); sin la prop no se pinta. */
  autopilot?: AutopilotChipProps;
  /** Columna de botones y entradas de panel del «+» (Amigos, Gremio, Oficios, Montura, Héroes). */
  menu: Pick<
    SideMenuProps,
    "availablePanels" | "onOpenPanel" | "heroes" | "mount"
  >;
  /** Botón del chat de la columna (Intro) con los mensajes sin leer; sin él no se pinta. */
  chat?: SideMenuProps["chat"];
  /** Opciones, Sonido y Salir. */
  system: SystemButtonsProps;
  /** Sprint 27 (T8): menú «+»; sin la prop no se pinta. */
  plusMenu?: Omit<PlusMenuProps, "fighting" | "quick">;
  /** Sprint 29 (T4): botón `.fouiller` de la columna de estado; sin la prop no se pinta. */
  frigostSearch?: Omit<FrigostSearchButtonProps, "fighting">;
  /** Botón «Peleas del mapa» (sprint 47, H18 y H19) de la columna de estado; sin él no se pinta. */
  mapFights?: MapFightsButtonProps;
  /** Objetos de bonificación (sprint 53, H76), primera fila de la columna de estado. */
  buffs?: Omit<BuffBarProps, "sessionId">;
  /** Barra de hechizos y objetos (en combate se parte en dos islas). */
  quickBar: Omit<QuickBarProps, "sessionId">;
  /**
   * Sprint 65 (T3): botón de objetos rápidos e isla desplegable fuera de combate (dirección B).
   * Cuando se pasa, sustituye a la barra fija inferior fuera de combate en PC y tableta.
   */
  quickItems?: {
    open: boolean;
    onToggle: () => void;
    onClose: () => void;
    shortcutLabel?: string;
    slots?: readonly QuickBarSlot[];
  };
  /**
   * Rueda de hechizos (T3, ajuste `display.spellWheel`): `open` la enseña con los 8 primeros
   * hechizos de la página de `quickBar`; `onClose` la cierra (Escape, clic fuera o tras lanzar).
   */
  spellWheel?: { open: boolean; onClose: () => void };
  /** Sprint 54 (T7): retos y efectos del jugado en pelea, arriba de la columna de estado. */
  fightStatus?: ReactNode;
  /**
   * Sprint 55 (T1): lo que solo enseña el menú del móvil. `fight` es la fila «Combate» (Abandonar,
   * Modo táctico, Rejilla, Luchadores) y `fullscreen`, la entrada de pantalla completa.
   */
  phoneMenu?: {
    fight?: readonly PhoneMenuEntry[];
    fullscreen?: { active: boolean; onToggle: () => void };
    /** Sprint 55 (T6): «Consola» de MJ (la tecla `openConsole`); solo se pasa a una cuenta de MJ. */
    console?: { onToggle: () => void };
  };
}

/** Botones de la columna del PC y del «+», en el orden de la rejilla del móvil (maqueta v17). */
const PHONE_PANELS: readonly {
  id: "inventory" | "spells" | "character" | "worldMap" | "quests";
  icon: HudIconName;
}[] = [
  { id: "inventory", icon: "bag" },
  { id: "spells", icon: "star" },
  { id: "character", icon: "person" },
  { id: "worldMap", icon: "map" },
  { id: "quests", icon: "bookmark" },
];

const PLUS_ICONS: Readonly<
  Record<(typeof PLUS_ENTRIES)[number]["id"], HudIconName>
> = {
  achievements: "trophy",
  encyclopedia: "book",
  dualClass: "swap",
  league: "arena",
  pointsShop: "shop",
  support: "heart",
  commands: "console",
};

/** Lo que la rejilla del móvil toma de las props del HUD. */
interface PhoneMenuInput {
  fighting: boolean;
  menu: FloatingHudProps["menu"];
  plusMenu: FloatingHudProps["plusMenu"] | undefined;
  system: SystemButtonsProps;
  phoneMenu: FloatingHudProps["phoneMenu"] | undefined;
  /** Interruptores de vista (Salidas, Transparencia, Bonificaciones, Barra móvil, Rejilla, Turnos). */
  view: readonly PhoneMenuEntry[];
}

/** Entradas de la rejilla del móvil: columna, «+» y grupo de sistema, con las acciones del PC. */
function phoneEntries({
  fighting,
  menu,
  plusMenu,
  system,
  phoneMenu,
}: PhoneMenuInput): PhoneMenuEntry[] {
  const fullscreen = phoneMenu?.fullscreen;
  const gmConsole = phoneMenu?.console;
  const available = menu.availablePanels ?? [];
  const panel = (
    id:
      | "inventory"
      | "spells"
      | "character"
      | "worldMap"
      | "quests"
      | "friends"
      | "guild"
      | "jobs",
    icon: HudIconName,
  ): PhoneMenuEntry => ({
    id,
    icon,
    label: t(`hud.menu.${id}`),
    disabled: !available.includes(id),
    onSelect: () => menu.onOpenPanel(id),
  });
  const entries: PhoneMenuEntry[] = PHONE_PANELS.map(({ id, icon }) =>
    panel(id, icon),
  );
  entries.push(panel("friends", "friends"), panel("guild", "shield"));
  entries.push(panel("jobs", "wrench"));
  if (menu.mount !== undefined) {
    const mount = menu.mount;
    entries.push({
      id: "mount",
      icon: "mount",
      label: t("hud.menu.mount"),
      pressed: mount.open,
      onSelect: mount.onToggle,
    });
  }
  if (menu.heroes !== undefined) {
    const heroes = menu.heroes;
    entries.push({
      id: "heroes",
      icon: "hero",
      label: t("hud.menu.heroes"),
      pressed: heroes.available ? heroes.open : false,
      disabled: !heroes.available,
      onSelect: heroes.onToggle,
    });
  }
  // En pelea el «+» del PC solo deja las entradas de panel; aquí, igual.
  if (plusMenu !== undefined && !fighting) {
    for (const entry of PLUS_ENTRIES) {
      const target = entry.window;
      entries.push({
        id: entry.id,
        icon: PLUS_ICONS[entry.id],
        label: t(`hud.plus.${entry.id}`),
        count:
          entry.id === "achievements"
            ? (plusMenu.claimable?.label ?? null)
            : null,
        disabled: target === undefined,
        onSelect: () => {
          if (target !== undefined) plusMenu.onOpenWindow(target);
        },
      });
    }
  }
  entries.push({
    id: "options",
    icon: "gear",
    label: t("hud.menu.options"),
    onSelect: system.onToggleOptions,
  });
  entries.push({
    id: "sound",
    icon: system.muted ? "soundOff" : "sound",
    label: t("hud.system.sound"),
    pressed: system.muted,
    keepOpen: true,
    onSelect: system.onToggleMute,
  });
  if (fullscreen !== undefined) {
    entries.push({
      id: "fullscreen",
      icon: "fullscreen",
      label: t("hud.phone.fullscreen"),
      pressed: fullscreen.active,
      onSelect: fullscreen.onToggle,
    });
  }
  if (gmConsole !== undefined) {
    entries.push({
      id: "console",
      icon: "console",
      label: t("hud.phone.console"),
      onSelect: gmConsole.onToggle,
    });
  }
  if (system.onExit !== undefined) {
    entries.push({
      id: "exit",
      icon: "power",
      label: t("hud.system.exit"),
      confirm: {
        title: t("options.disconnectTitle"),
        description: t("options.disconnectDescription"),
        confirmLabel: t("options.disconnect"),
      },
      onSelect: system.onExit,
    });
  }
  return entries;
}

function phoneGroups(input: PhoneMenuInput): PhoneMenuGroup[] {
  const { fighting, phoneMenu } = input;
  const groups: PhoneMenuGroup[] = [];
  if (fighting && phoneMenu?.fight !== undefined) {
    groups.push({
      id: "fight",
      label: t("hud.phone.fight"),
      entries: phoneMenu.fight,
    });
  }
  groups.push({
    id: "main",
    entries: phoneEntries(input),
  });
  // Sprint 55 (T6): lo que en el PC son teclas de vista (`A`, Mayús+2, Mayús+6, Mayús+4...).
  groups.push({ id: "view", entries: input.view });
  return groups;
}

/**
 * Interruptores de vista del menú del móvil (sprint 55, T6): lo que en el PC se hace con teclas
 * (`showTriggers`, `toggleTransparency`, `toggleBuffs`, `toggleMovableBar`, `toggleGrid` y
 * `toggleTurnIllustration`). Escriben los mismos ajustes que los atajos. La rejilla de pelea ya va en
 * la fila «Combate»; los turnos solo se enseñan en pelea.
 */
function useViewEntries(fighting: boolean): PhoneMenuEntry[] {
  const transparent = useSetting("display.transparentPlayers");
  const buffBar = useSetting("display.buffBar");
  const movableBar = useSetting("display.movableBar");
  const grid = useSetting("display.showGrid");
  const turns = useSetting("combat.turnIllustration");
  const flip = (path: SettingPath, value: boolean): (() => void) => {
    return () => setSetting(path, !value);
  };
  const entries: PhoneMenuEntry[] = [];
  if (!fighting) {
    entries.push({
      id: "triggers",
      icon: "arena",
      label: t("hud.phone.triggers"),
      onSelect: () => void runShortcut("showTriggers"),
    });
  }
  entries.push(
    {
      id: "transparency",
      icon: "person",
      label: t("hud.phone.transparency"),
      pressed: transparent,
      keepOpen: true,
      onSelect: flip("display.transparentPlayers", transparent),
    },
    {
      id: "buffs",
      icon: "potion",
      label: t("hud.phone.buffs"),
      pressed: buffBar,
      keepOpen: true,
      onSelect: flip("display.buffBar", buffBar),
    },
    {
      id: "movable-bar",
      icon: "star",
      label: t("hud.phone.movableBar"),
      pressed: movableBar,
      keepOpen: true,
      onSelect: flip("display.movableBar", movableBar),
    },
  );
  if (!fighting) {
    entries.push({
      id: "grid",
      icon: "grid",
      label: t("hud.phone.grid"),
      pressed: grid,
      keepOpen: true,
      onSelect: flip("display.showGrid", grid),
    });
  } else {
    entries.push({
      id: "turn-illustration",
      icon: "info",
      label: t("hud.phone.turns"),
      pressed: turns,
      keepOpen: true,
      onSelect: flip("combat.turnIllustration", turns),
    });
  }
  return entries;
}

/**
 * HUD flotante (sprint 54, T2 a T6; maqueta v16b; sustituye a `Banner`): piezas sueltas sobre el mundo
 * en vez de una banda. Retrato con medallas y ficha rápida arriba a la izquierda, avisos en chip bajo
 * él, nombre del mapa y minimapa plegable arriba en el centro, grupo de sistema y columna de botones
 * naranjas a la derecha y la barra de hechizos de una fila abajo. El contenedor deja pasar los clics:
 * solo reciben el ratón sus piezas.
 */
export function FloatingHud({
  sessionId,
  sheet,
  hp,
  apMp,
  xp,
  fighting,
  mpCost = null,
  faceUrl = null,
  companion,
  mapTitle,
  minimap,
  autopilot,
  menu,
  chat,
  system,
  plusMenu,
  frigostSearch,
  mapFights,
  buffs,
  quickBar,
  quickItems,
  spellWheel,
  fightStatus,
  phoneMenu,
}: FloatingHudProps): ReactElement {
  const { open: mapOpen, onToggle: onToggleMap, ...minimapProps } = minimap;
  // Sprint 55 (T1): en el móvil la columna, el «+» y el grupo de sistema van en un solo botón Menú.
  const phone = useDeviceMode() === "phone";
  const [menuOpen, setMenuOpen] = useState(false);
  const claimable = plusMenu?.claimable ?? null;
  const view = useViewEntries(fighting);
  const [quickHover, setQuickHover] = useState(false);
  const quickCloseRef = useRef(quickItems?.onClose);
  quickCloseRef.current = quickItems?.onClose;
  // Al elegir casilla desde Inventario o Hechizos («A la barra») se muestra temporalmente la barra
  // para tocar el destino; fuera de combate normal, el borde inferior queda libre también en móvil.
  const pickingForBar = usePick()?.peek === true;
  const quickOpen = !fighting && !pickingForBar && quickItems?.open === true;

  // Sprint 65 (T3): la isla de objetos rápidos se pliega a los 6 s (en pausa con el puntero encima) o con Esc.
  useEffect(() => {
    if (!quickOpen) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") quickCloseRef.current?.();
    };
    window.addEventListener("keydown", onKey);
    if (quickHover) {
      return () => window.removeEventListener("keydown", onKey);
    }
    const timer = window.setTimeout(() => quickCloseRef.current?.(), 6000);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [quickOpen, quickHover]);

  const showQuickItems =
    !fighting && !pickingForBar && quickItems !== undefined;
  return (
    <section
      className={styles.root}
      aria-label={t("hud.banner")}
      data-session={sessionId}
      data-state={sheet === null ? "empty" : fighting ? "fight" : "world"}
    >
      <Portrait
        sheet={sheet}
        hp={hp}
        apMp={apMp}
        xp={xp}
        fighting={fighting}
        mpCost={mpCost}
        faceUrl={faceUrl}
        {...(companion === undefined ? {} : { companion })}
        onOpenSheet={() => menu.onOpenPanel("character")}
      />
      <StatusColumn
        fighting={fighting}
        fight={fightStatus}
        {...(buffs === undefined ? {} : { buffs: { sessionId, ...buffs } })}
        {...(autopilot === undefined ? {} : { autopilot })}
        {...(frigostSearch === undefined ? {} : { frigostSearch })}
        {...(mapFights === undefined ? {} : { mapFights })}
      />
      {phone ? (
        <nav
          className={styles.phoneTop}
          aria-label={t("hud.menu")}
          data-hud="phone-top"
        >
          {!fighting && (
            <RoundButton
              size="xs"
              aria-label={t("hud.menu.inventory")}
              aria-disabled={
                !(menu.availablePanels ?? []).includes("inventory") || undefined
              }
              data-panel="inventory"
              onClick={() => menu.onOpenPanel("inventory")}
            >
              <HudIcon name="bag" />
            </RoundButton>
          )}
          {chat !== undefined && (
            <RoundButton
              size="xs"
              aria-label={t("hud.menu.chat")}
              count={chat.unread > 0 ? chat.unread : null}
              data-panel="chat"
              onClick={chat.onOpen}
            >
              <HudIcon name="chat" />
            </RoundButton>
          )}
          <RoundButton
            size="xs"
            aria-label={t("hud.phone.menu")}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            count={claimable === null || fighting ? null : claimable.label}
            data-panel="phone-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <HudIcon name="menu" />
          </RoundButton>
        </nav>
      ) : (
        <TopRail
          menu={{
            ...menu,
            fighting,
            ...(chat === undefined ? {} : { chat }),
            ...(plusMenu === undefined ? {} : { plusMenu }),
          }}
          system={system}
        />
      )}
      <MapTitle
        sessionId={sessionId}
        // En pelea el nombre deja sitio a la línea de turnos y no queda pastilla «En combate»: la
        // línea ya dice que estás en pelea (sprint 54, T7).
        info={fighting ? null : mapTitle.info}
        open={mapOpen}
        onToggle={onToggleMap}
        {...(mapTitle.showCoords === undefined
          ? {}
          : { showCoords: mapTitle.showCoords })}
        {...(mapTitle.keyLabel === undefined
          ? {}
          : { keyLabel: mapTitle.keyLabel })}
      />
      {mapOpen && !fighting && (
        <div className={styles.map} data-hud="minimap">
          <Minimap sessionId={sessionId} {...minimapProps} />
        </div>
      )}
      {showQuickItems ? (
        <>
          <QuickItemsButton
            open={quickItems.open}
            onToggle={quickItems.onToggle}
            {...(quickItems.shortcutLabel === undefined
              ? {}
              : { shortcutLabel: quickItems.shortcutLabel })}
          />
          {quickItems.open && (
            <div
              onPointerEnter={() => setQuickHover(true)}
              onPointerLeave={() => setQuickHover(false)}
            >
              <QuickBar
                sessionId={sessionId}
                {...quickBar}
                tab="items"
                slots={(quickItems.slots ?? quickBar.slots).slice(0, 10)}
                layout="island"
              />
            </div>
          )}
        </>
      ) : (
        <QuickBar sessionId={sessionId} {...quickBar} />
      )}
      {phone && menuOpen && (
        <PhoneMenu
          groups={phoneGroups({
            fighting,
            menu,
            plusMenu,
            system,
            phoneMenu,
            view,
          })}
          onClose={() => setMenuOpen(false)}
        />
      )}
      {spellWheel?.open === true && (
        <SpellWheel
          entries={spellWheelEntries(quickBar)}
          onActivate={(spellId) => {
            quickBar.onSpellActivate?.(spellId);
            spellWheel.onClose();
          }}
          onClose={spellWheel.onClose}
        />
      )}
    </section>
  );
}
