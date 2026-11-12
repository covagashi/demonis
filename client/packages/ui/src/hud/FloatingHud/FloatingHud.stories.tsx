import { type ReactElement, useState } from "react";

import { HudFrame } from "../../stories/HudFrame";
import { type DemoStateOptions, demoState } from "../demoData";
import { type DemoFloatingHudOptions, demoFloatingHud } from "./demo";
import { FloatingHud } from "./FloatingHud";

export default { title: "HUD/FloatingHud" };

function Demo({
  options = {},
  noCharacter = false,
  withIcons = true,
  initialTab = "spells",
  hud = {},
}: {
  options?: DemoStateOptions;
  noCharacter?: boolean;
  withIcons?: boolean;
  initialTab?: "spells" | "items";
  hud?: DemoFloatingHudOptions;
}): ReactElement {
  const state = demoState({ ...options, noCharacter });
  const [mapOpen, setMapOpen] = useState(hud.minimapOpen ?? false);
  const props = demoFloatingHud(state, {
    tab: initialTab,
    withIcons,
    ...hud,
  });
  return (
    <HudFrame
      world={null}
      banner={
        <FloatingHud
          {...props}
          minimap={{
            ...props.minimap,
            open: mapOpen,
            onToggle: () => setMapOpen((open) => !open),
          }}
        />
      }
    />
  );
}

export const World = (): ReactElement => <Demo />;

export const Fight = (): ReactElement => <Demo options={{ fighting: true }} />;

/** Pelea, mi turno: el arma en la primera casilla, un hechizo elegido y otro sin PA suficientes. */
export const FightWithWeapon = (): ReactElement => (
  <Demo
    options={{ fighting: true }}
    hud={{ weapon: true, selectedSpellId: 141 }}
  />
);

/** Minimapa abierto bajo el nombre del mapa (un clic en el nombre o `N` lo pliegan). */
export const MinimapOpen = (): ReactElement => (
  <Demo hud={{ minimapOpen: true }} />
);

/** Avisos en chip bajo el retrato: Autopilot con «Cancelar», peleas del mapa y Fouiller. */
export const StatusChips = (): ReactElement => (
  <Demo
    hud={{
      autopilot: true,
      mapFights: true,
      frigostSearch: true,
    }}
  />
);

/** Rueda de hechizos abierta sobre el mundo (ajuste `display.spellWheel`). */
export const SpellWheelOpen = (): ReactElement => (
  <Demo hud={{ wheel: true }} />
);

/** Rueda de hechizos en pelea: el hechizo sin PA suficientes se oscurece. */
export const SpellWheelFight = (): ReactElement => (
  <Demo options={{ fighting: true }} hud={{ weapon: true, wheel: true }} />
);

/** Barra vacía: huecos vacíos con borde punteado. */
export const Empty = (): ReactElement => <Demo options={{ emptyBar: true }} />;

export const NoCharacter = (): ReactElement => <Demo noCharacter />;

/** Error de assets: sin iconos se ven las iniciales. */
export const AssetsError = (): ReactElement => <Demo withIcons={false} />;

export const Items = (): ReactElement => <Demo initialTab="items" />;
