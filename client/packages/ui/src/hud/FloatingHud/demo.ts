/**
 * Datos fijos del HUD flotante para historias de Ladle y tests (sprint 54): las props que `apps/web`
 * saca de los selectores de `@dc/game-core`, con acciones vacías, a partir de `demoState`.
 */

import {
  type QuickBarTab,
  type SessionState,
  selectApMp,
  selectBannerSheet,
  selectDisplayedHp,
  selectMapInfo,
  selectMinimap,
  selectQuickBar,
  selectXpBar,
} from "@dc/game-core";

import { DEMO_LANG, demoItemInfo, demoSpellInfo } from "../demoData";
import type { FloatingHudProps } from "./FloatingHud";

const noop = (): undefined => undefined;

export interface DemoFloatingHudOptions {
  tab?: QuickBarTab;
  page?: 1 | 2;
  /** Sin iconos de hechizos ni objetos (error de assets). */
  withIcons?: boolean;
  /** Pelea: arma en la primera casilla y barra recortada a la izquierda de «Pasar turno». */
  weapon?: boolean;
  /** Pelea: hechizo elegido (anillo naranja). */
  selectedSpellId?: number | null;
  /** Rueda de hechizos abierta. */
  wheel?: boolean;
  /** Minimapa abierto bajo el nombre del mapa. */
  minimapOpen?: boolean;
  /** Chips de la columna de estado: Autopilot en curso, peleas del mapa y Fouiller. */
  autopilot?: boolean;
  mapFights?: boolean;
  frigostSearch?: boolean;
}

/** Props completas del HUD flotante para el estado de demostración. */
export function demoFloatingHud(
  state: SessionState,
  {
    tab = "spells",
    page = 1,
    withIcons = true,
    weapon = false,
    selectedSpellId = null,
    wheel = false,
    minimapOpen = false,
    autopilot = false,
    mapFights = false,
    frigostSearch = false,
  }: DemoFloatingHudOptions = {},
): FloatingHudProps {
  const fighting = state.fight !== null;
  const xp = state.stats?.xp;
  const bar = selectXpBar(state);
  return {
    sessionId: state.sessionId,
    sheet: selectBannerSheet(state, DEMO_LANG),
    hp: selectDisplayedHp(state, 0),
    apMp: selectApMp(state),
    xp:
      xp === undefined
        ? null
        : {
            current: xp.current,
            max: xp.max,
            progress: bar.progress,
            mode: bar.mode,
            rank: bar.mode === "prestige" ? bar.rank : null,
          },
    fighting,
    mapTitle: { info: selectMapInfo(state, DEMO_LANG) },
    minimap: {
      cells: selectMinimap(state, DEMO_LANG, []),
      open: minimapOpen,
      onToggle: noop,
    },
    menu: {
      availablePanels: [
        "character",
        "spells",
        "inventory",
        "jobs",
        "quests",
        "worldMap",
        "friends",
        "guild",
        "options",
      ],
      onOpenPanel: noop,
      heroes: { open: false, available: true, onToggle: noop },
      mount: { open: false, onToggle: noop },
    },
    chat: { unread: 3, onOpen: noop },
    system: {
      onToggleOptions: noop,
      muted: false,
      onToggleMute: noop,
      onExit: noop,
    },
    plusMenu: { claimable: { count: 2, label: "2" }, onOpenWindow: noop },
    quickBar: {
      tab,
      page,
      slots: selectQuickBar(state, tab, page),
      onTabChange: noop,
      onPageChange: noop,
      onIntent: noop,
      spellInfo: demoSpellInfo(withIcons),
      itemInfo: demoItemInfo(withIcons),
      slotKeys: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
      ...(fighting
        ? {
            mode: "fight" as const,
            availability: (spellId: number) => ({
              availability: spellId === 152 ? ("ap" as const) : ("ok" as const),
              cooldownTurns: 0,
            }),
          }
        : {}),
      ...(weapon
        ? { weapon: { active: false, myTurn: true, onActivate: noop } }
        : {}),
      ...(selectedSpellId === null ? {} : { selectedSpellId }),
    },
    spellWheel: { open: wheel, onClose: noop },
    ...(autopilot
      ? {
          autopilot: { active: true, target: { x: 5, y: -18 }, onCancel: noop },
        }
      : {}),
    ...(mapFights
      ? { mapFights: { visible: true, count: 1, onOpen: noop } }
      : {}),
    ...(frigostSearch
      ? { frigostSearch: { visible: true, onSearch: noop } }
      : {}),
  };
}
