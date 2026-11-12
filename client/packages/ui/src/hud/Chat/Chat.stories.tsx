import { type IntentResult, selectMapInfo } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { HudFrame } from "../../stories/HudFrame";
import { DEMO_LANG } from "../demoData";
import { FloatingHud } from "../FloatingHud";
import { demoFloatingHud } from "../FloatingHud/demo";
import { MapInfo } from "../MapInfo";
import { ChatPanel } from "./ChatPanel";
import {
  DEMO_CHANNELS,
  demoChatState,
  demoItemType,
  demoSelectedLines,
} from "./demo";
import type { ChatGroupId } from "./groups";

export default { title: "HUD/Chat" };

function Demo({
  empty = false,
  channels = DEMO_CHANNELS,
  localHidden,
  collapsed = false,
  connected = true,
  search,
  extraError,
}: {
  empty?: boolean;
  channels?: string;
  localHidden?: readonly ChatGroupId[];
  collapsed?: boolean;
  connected?: boolean;
  search?: string;
  extraError?: string;
}): ReactElement {
  const base = demoChatState(empty ? [] : undefined, channels);
  const state =
    extraError === undefined
      ? base
      : {
          ...base,
          chat: {
            ...base.chat,
            lines: [
              ...base.chat.lines,
              {
                id: 100,
                at: 0,
                channel: "",
                kind: "error" as const,
                parts: [{ t: "text" as const, v: extraError }],
              },
            ],
          },
        };
  const [active, setActive] = useState(state.chat.channels);
  return (
    <HudFrame
      world={
        <>
          <MapInfo sessionId="demo" info={selectMapInfo(state, DEMO_LANG)} />
          <ChatPanel
            sessionId={state.sessionId}
            lines={demoSelectedLines(state)}
            channels={active}
            ownName="Aldebrand"
            connected={connected}
            itemType={demoItemType}
            defaultCollapsed={collapsed}
            {...(localHidden === undefined
              ? {}
              : { defaultLocalHidden: localHidden })}
            {...(search === undefined ? {} : { defaultSearch: search })}
            onSay={(): IntentResult => ({ ok: true })}
            onSetChannel={(letter, on) =>
              setActive((c) =>
                on ? c + letter : [...c].filter((l) => l !== letter).join(""),
              )
            }
          />
        </>
      }
      banner={<FloatingHud {...demoFloatingHud(state)} />}
    />
  );
}

export const Normal = (): ReactElement => <Demo />;
export const Empty = (): ReactElement => <Demo empty />;
/** Todos los grupos ocultos. */
export const Filtered = (): ReactElement => (
  <Demo channels="" localHidden={["error", "events"]} />
);
/** Solo algunos grupos desmarcados. */
export const PartialFilter = (): ReactElement => (
  <Demo channels="*#%i" localHidden={["events"]} />
);
export const Collapsed = (): ReactElement => <Demo collapsed />;
export const SendError = (): ReactElement => (
  <Demo extraError="No puedes enviarte mensajes a ti mismo" />
);
export const Offline = (): ReactElement => <Demo connected={false} />;
export const Search = (): ReactElement => <Demo search="gremio" />;
