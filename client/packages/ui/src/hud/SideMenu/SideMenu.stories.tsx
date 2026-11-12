import type { ReactElement } from "react";

import { SideMenu } from "./SideMenu";

export default { title: "HUD/SideMenu" };

const noop = (): undefined => undefined;
const ALL = [
  "character",
  "spells",
  "inventory",
  "jobs",
  "quests",
  "worldMap",
  "friends",
  "guild",
  "options",
] as const;

function Frame({ fighting = false }: { fighting?: boolean }): ReactElement {
  return (
    <div style={{ position: "relative", width: 420, height: 520 }}>
      <SideMenu
        availablePanels={ALL}
        onOpenPanel={noop}
        heroes={{ open: false, available: true, onToggle: noop }}
        mount={{ open: false, onToggle: noop }}
        chat={{ unread: 3, onOpen: noop }}
        plusMenu={{ claimable: { count: 2, label: "2" }, onOpenWindow: noop }}
        fighting={fighting}
      />
    </div>
  );
}

export const World = (): ReactElement => <Frame />;

/** En pelea el «+» solo guarda las entradas de panel. */
export const Fight = (): ReactElement => <Frame fighting />;

/** Sin Héroes ni Montura y con paneles por construir: deshabilitados. */
export const Unavailable = (): ReactElement => (
  <div style={{ position: "relative", width: 420, height: 520 }}>
    <SideMenu availablePanels={["character"]} onOpenPanel={noop} />
  </div>
);
