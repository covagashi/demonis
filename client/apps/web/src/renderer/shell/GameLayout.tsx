import type { ReactElement, ReactNode } from "react";

import styles from "./GameLayout.module.css";

export interface GameLayoutProps {
  /** Canvas del mundo (`WorldView.mount`, C7). */
  world: ReactNode;
  /** Chat flotante del sprint 16. */
  hudLeft?: ReactNode;
  /** Hueco derecho sobre el mundo, recortado a 1280×650 (libre; el panel Héroes va en `hudWindows`). */
  hudRight?: ReactNode;
  /** Banda inferior del HUD (sprint 16). */
  hudBottom?: ReactNode;
  /** Paneles y diálogos sobre todo el lienzo (resultado de pelea y duelo, sprint 18; panel Héroes, 19). */
  hudWindows?: ReactNode;
  /**
   * UI de pelea sobre el mundo (sprint 18, `ActiveFightHud`): cubre el mundo bajo el chat y deja
   * pasar los clics salvo en sus piezas.
   */
  hudFight?: ReactNode;
}

/**
 * Estructura del juego (HUD v8 aprobado): el mundo arriba a todo el ancho (1280×650), la banda
 * `hud-bottom` de 1280×150 debajo y, sobre el mundo, una capa que deja pasar los clics salvo
 * donde haya un panel (`hud-left`, `hud-right`). Las ventanas van por encima (`--z-window`).
 */
export function GameLayout({
  world,
  hudLeft,
  hudRight,
  hudBottom,
  hudWindows,
  hudFight,
}: GameLayoutProps): ReactElement {
  return (
    <div className={styles.layout} data-layout="game">
      <div className={styles.world} data-slot="world">
        {world}
        <div className={styles.overlay}>
          <div className={styles.fight} data-slot="hud-fight">
            {hudFight}
          </div>
          <div className={styles.left} data-slot="hud-left">
            {hudLeft}
          </div>
          <div className={styles.right} data-slot="hud-right">
            {hudRight}
          </div>
        </div>
      </div>
      <div className={styles.bottom} data-slot="hud-bottom">
        {hudBottom}
      </div>
      {hudWindows}
    </div>
  );
}
