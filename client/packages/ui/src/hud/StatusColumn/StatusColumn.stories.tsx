import type { ReactElement } from "react";

import { StatusColumn } from "./StatusColumn";

export default { title: "HUD/StatusColumn" };

const noop = (): undefined => undefined;

export const Default = (): ReactElement => (
  <div style={{ position: "relative", width: 360, height: 260 }}>
    <StatusColumn
      fighting={false}
      buffs={{
        sessionId: "demo",
        entries: [
          {
            guid: 1,
            name: "Bendición",
            iconUrl: null,
            position: 20,
            quantity: 1,
          },
          {
            guid: 2,
            name: "Caramelo",
            iconUrl: null,
            position: 21,
            quantity: 3,
          },
        ],
        onOpen: noop,
      }}
      frigostSearch={{ visible: true, onSearch: noop }}
      autopilot={{ active: true, target: { x: 5, y: -18 }, onCancel: noop }}
      mapFights={{ visible: true, count: 1, onOpen: noop }}
    />
  </div>
);

export const Fight = (): ReactElement => (
  <div style={{ position: "relative", width: 360, height: 260 }}>
    <StatusColumn
      fighting
      frigostSearch={{ visible: true, onSearch: noop }}
      autopilot={{ active: true, target: { x: 5, y: -18 }, onCancel: noop }}
      mapFights={{ visible: true, count: 1, onOpen: noop }}
    />
  </div>
);
