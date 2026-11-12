import type { BannerSheet, MapInfo } from "@dc/game-core";
import type { ReactElement, ReactNode } from "react";

import { t } from "../../i18n";
import type { AutopilotChipProps } from "../AutopilotChip";
import type { BuffBarProps } from "../BuffBar";
import type { CompanionBadgeProps } from "../CompanionBadge";
import type { FrigostSearchButtonProps } from "../FrigostSearchButton";
import type { MapFightsButtonProps } from "../MapFightsButton";
import { MapTitle } from "../MapTitle";
import { Minimap, type MinimapProps } from "../Minimap";
import type { PlusMenuProps } from "../PlusMenu";
import { Portrait, type PortraitXp } from "../Portrait";
import { QuickBar, type QuickBarProps } from "../QuickBar";
import { SideMenu, type SideMenuProps } from "../SideMenu";
import { SpellWheel, spellWheelEntries } from "../SpellWheel";
import { StatusColumn } from "../StatusColumn";
import { SystemButtons, type SystemButtonsProps } from "../SystemButtons";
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
  /** Barra de hechizos y objetos de una fila (T3). */
  quickBar: Omit<QuickBarProps, "sessionId">;
  /**
   * Rueda de hechizos (T3, ajuste `display.spellWheel`): `open` la enseña con los 8 primeros
   * hechizos de la página de `quickBar`; `onClose` la cierra (Escape, clic fuera o tras lanzar).
   */
  spellWheel?: { open: boolean; onClose: () => void };
  /** Sprint 54 (T7): retos y efectos del jugado en pelea, arriba de la columna de estado. */
  fightStatus?: ReactNode;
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
  spellWheel,
  fightStatus,
}: FloatingHudProps): ReactElement {
  const { open: mapOpen, onToggle: onToggleMap, ...minimapProps } = minimap;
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
      <SystemButtons {...system} />
      <SideMenu
        {...menu}
        fighting={fighting}
        {...(chat === undefined ? {} : { chat })}
        {...(plusMenu === undefined ? {} : { plusMenu })}
      />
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
      <QuickBar sessionId={sessionId} {...quickBar} />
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
