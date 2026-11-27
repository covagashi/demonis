import type { ReactElement } from "react";

import { SideMenu, type SideMenuProps } from "../SideMenu";
import { SystemButtons, type SystemButtonsProps } from "../SystemButtons";
import styles from "./TopRail.module.css";

export interface TopRailProps {
  menu: SideMenuProps;
  system: SystemButtonsProps;
}

/**
 * Raíl superior derecho (Dirección B, sprint 65 T3): agrupa `SideMenu` y `SystemButtons` en una
 * sola fila sobre material `--mat-thin`, con separador de 0,5 entre ambos grupos.
 */
export function TopRail({ menu, system }: TopRailProps): ReactElement {
  return (
    <div className={styles.rail} data-hud="top-rail">
      <SideMenu {...menu} />
      <span className={styles.sep} aria-hidden="true" />
      <SystemButtons {...system} />
    </div>
  );
}
