import type { ReactElement, ReactNode } from "react";

import styles from "./GameLayout.module.css";

export interface GameLayoutProps {
  /** Canvas del mundo (`WorldView.mount`, C7). */
  world: ReactNode;
  /** Chat flotante del sprint 16. */
  hudLeft?: ReactNode;
  /** Hueco derecho sobre el mundo (libre; el panel Héroes va en `hudWindows`). */
  hudRight?: ReactNode;
  /** HUD flotante sobre el mundo (`FloatingHud`; sin banda propia desde el sprint 54): capa que no captura clics. */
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
 * Estructura del juego (maqueta v16b, sprint 54): el mundo ocupa el lienzo entero (1280×800) y,
 * sobre él, una capa que deja pasar los clics salvo donde haya una pieza del HUD (`hud-left`,
 * `hud-right`, `hud-bottom`). Las ventanas van por encima (`--z-window`).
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
