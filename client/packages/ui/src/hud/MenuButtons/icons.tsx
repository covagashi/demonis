import type { ReactElement } from "react";

import type { PanelId } from "./MenuButtons";
import styles from "./MenuButtons.module.css";

type IconFn = () => ReactElement;

function Svg({ children }: { children: ReactElement | ReactElement[] }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={styles.icon}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Iconos de la maqueta v8 (`MENU` de `template.html`), trazo y relleno con `currentColor`. */
export const MENU_ICONS: Record<PanelId, IconFn> = {
  character: () => (
    <Svg>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" />
    </Svg>
  ),
  spells: () => (
    <Svg>
      <path d="M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1z" />
      <path className={styles.cut} d="M12 6v14" />
    </Svg>
  ),
  inventory: () => (
    <Svg>
      <path d="M7 8h10l2 13H5z" />
      <path d="M9 8a3 3 0 0 1 6 0" fill="none" />
    </Svg>
  ),
  jobs: () => (
    <Svg>
      <path d="M14.5 4.5l5 5-2.2 2.2-5-5z" />
      <path d="M13.4 8.6L4 18l2 2 9.4-9.4" />
    </Svg>
  ),
  quests: () => (
    <Svg>
      <path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a3 3 0 0 1-3-3V4z" />
      <path className={styles.cut} d="M9 8h6M9 12h6M9 16h4" />
    </Svg>
  ),
  worldMap: () => (
    <Svg>
      <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z" />
      <path className={styles.cut} d="M9 3v15M15 6v15" />
    </Svg>
  ),
  friends: () => (
    <Svg>
      <circle cx="8" cy="9" r="3.2" />
      <circle cx="16.5" cy="9" r="3.2" />
      <path d="M2 20c0-3.5 2.7-6 6-6s6 2.5 6 6zM12 20c.4-3 2.5-5.5 4.5-5.5 3.3 0 5.5 2.5 5.5 5.5z" />
    </Svg>
  ),
  guild: () => (
    <Svg>
      <path d="M12 2l8 3v6c0 5-3.4 9-8 11-4.6-2-8-6-8-11V5z" />
      <path className={styles.cut} d="M12 7v10M8 11h8" />
    </Svg>
  ),
  options: () => (
    <Svg>
      <circle className={styles.hub} cx="12" cy="12" r="3.2" />
      <path
        strokeWidth="3"
        d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"
      />
    </Svg>
  ),
};

/** Botón «Héroes» (sprint 19): tres personajes; el del centro, delante y recortado. */
export function HeroesIcon(): ReactElement {
  return (
    <Svg>
      <circle cx="5" cy="9" r="2.6" />
      <circle cx="19" cy="9" r="2.6" />
      <path d="M0.5 19.5c0-3 2-5 4.5-5s4.5 2 4.5 5zM14.5 19.5c0-3 2-5 4.5-5s4.5 2 4.5 5z" />
      <circle className={styles.cut} cx="12" cy="7.5" r="3.4" />
      <path className={styles.cut} d="M5.5 21.5c0-4 2.9-7 6.5-7s6.5 3 6.5 7z" />
    </Svg>
  );
}
