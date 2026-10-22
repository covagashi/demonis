import type { ReactElement, ReactNode } from "react";

import styles from "./GameLayout.module.css";

export interface GameLayoutProps {
  /** Canvas del mundo (`WorldView.mount`, C7). */
  world: ReactNode;
  /** Chat flotante del sprint 16. */
  hudLeft?: ReactNode;
  /** Panel Héroes del sprint 19. */
  hudRight?: ReactNode;
  /** Banda inferior del HUD (sprint 16). */
  hudBottom?: ReactNode;
  /** Paneles y diálogos sobre todo el lienzo (resultado de pelea, duelo; sprint 18). */
  hudWindows?: ReactNode;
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
}: GameLayoutProps): ReactElement {
  return (
    <div className={styles.layout} data-layout="game">
      <div className={styles.world} data-slot="world">
        {world}
        <div className={styles.overlay}>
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
