import type { ReactElement } from "react";

import { HUD_ART } from "../artIcons.generated";
import type { PanelId } from "./MenuButtons";
import styles from "./MenuButtons.module.css";

type IconFn = () => ReactElement;

/**
 * Dibujo de pergamino del botón (vex, `tools/art/hud-icons.vx.js`, aprobado por el usuario el
 * 29-oct-2026). Va como `<img>` para que los degradados de cada SVG no choquen entre instancias.
 */
function Art({ src }: { src: string }): ReactElement {
  return (
    <img
      className={styles.art}
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

export const MENU_ICONS: Record<PanelId, IconFn> = {
  character: () => <Art src={HUD_ART.character} />,
  spells: () => <Art src={HUD_ART.spells} />,
  inventory: () => <Art src={HUD_ART.inventory} />,
  jobs: () => <Art src={HUD_ART.jobs} />,
  quests: () => <Art src={HUD_ART.quests} />,
  worldMap: () => <Art src={HUD_ART.worldMap} />,
  friends: () => <Art src={HUD_ART.friends} />,
  guild: () => <Art src={HUD_ART.guild} />,
  options: () => <Art src={HUD_ART.options} />,
};

export function HeroesIcon(): ReactElement {
  return <Art src={HUD_ART.heroes} />;
}

export function MountIcon(): ReactElement {
  return <Art src={HUD_ART.mount} />;
}
