import type { ChatLine } from "@dc/game-core";
import { type ReactElement, useEffect, useState } from "react";

import { HudFrame } from "../../stories/HudFrame";
import { DEMO_CHANNELS, demoChatState, demoSelectedLines } from "../Chat/demo";
import { demoState } from "../demoData";
import { FloatingHud } from "../FloatingHud";
import { demoFloatingHud } from "../FloatingHud/demo";
import { ChatFeed } from "./ChatFeed";

export default { title: "HUD/ChatFeed" };

/** Monta el registro vacío y, nada más pintar, le llegan los mensajes de la demo. */
function Demo({
  fighting = false,
  channels = DEMO_CHANNELS,
}: {
  fighting?: boolean;
  channels?: string;
}): ReactElement {
  const state = demoChatState();
  const all = demoSelectedLines(state);
  const [lines, setLines] = useState<readonly ChatLine[]>([]);
  useEffect(() => {
    setLines(all);
  }, [all]);
  return (
    <HudFrame
      world={<ChatFeed lines={lines} channels={channels} fighting={fighting} />}
      banner={
        <FloatingHud
          {...demoFloatingHud(demoState({ fighting }))}
          chat={{ unread: 3, onOpen: () => undefined }}
        />
      }
    />
  );
}

/** Mensajes nuevos con el chat plegado: se desvanecen a los 9 s. */
export const Folded = (): ReactElement => <Demo />;

/** En pelea sube sobre la fila de «Abandonar». */
export const InFight = (): ReactElement => <Demo fighting />;

/** Solo general y privados: el resto de canales no salen. */
export const FilteredChannels = (): ReactElement => <Demo channels="*#" />;
