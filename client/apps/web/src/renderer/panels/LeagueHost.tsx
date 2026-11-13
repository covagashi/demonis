/**
 * Ventana «Kolizeum» de la sesión activa (sprints 44 y 45). Se abre con el menú «+» del banner
 * (`useWindowOpen("league")`) y pide `YKZ|I` al abrirse. Mientras haya cola, repinta cada segundo
 * para que el contador avance entre los `YKZ|S` del servidor.
 */

import {
  type LangData,
  leagueClassName,
  type SessionState,
  selectLeague,
  spellInfo,
} from "@dc/game-core";
import {
  type KolizeumResolvers,
  KolizeumWindow,
  useActiveSessionDo,
} from "@dc/ui";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { setWindowOpen, useWindowOpen } from "./windowStore";

function LeagueHostBody({
  lang,
  now,
  state,
}: {
  lang: LangData;
  now: () => number;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const open = useWindowOpen("league");
  const sessionId = state?.sessionId ?? null;
  const inWorld = state?.phase === "world";
  const queued = (state?.demonis.league.queue.status ?? "idle") !== "idle";
  const [, setTick] = useState(0);

  // Al abrir (o al cambiar de personaje con la ventana abierta) se pide el estado.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `send` cambia con la sesión; solo importa la apertura
  useEffect(() => {
    if (open && sessionId !== null && inWorld)
      void send({ type: "leagueInfo" });
  }, [open, sessionId, inWorld]);

  useEffect(() => {
    if (!open || !queued) return;
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [open, queued]);

  const resolve = useMemo<KolizeumResolvers>(
    () => ({
      className: (id) => leagueClassName(id, lang) || `#${id}`,
      spellName: (id) => {
        const name = spellInfo(id, lang, null).name;
        return name === "" ? `#${id}` : name;
      },
    }),
    [lang],
  );

  if (!open || state === null || !inWorld) return null;
  const view = selectLeague(state, now());
  return (
    <KolizeumWindow
      key={state.sessionId}
      view={view}
      resolve={resolve}
      onJoin={() => void send({ type: "leagueJoin" })}
      onLeave={() => void send({ type: "leagueLeave" })}
      onSaveGhost={(profile, spells) =>
        void send({ type: "leagueConfigure", profile, spells })
      }
      onRanking={(scope, filter, page) =>
        void send({ type: "leagueRanking", scope, filter, page })
      }
      onProfile={(playerId) => void send({ type: "leagueProfile", playerId })}
      onClose={() => setWindowOpen("league", false)}
    />
  );
}

export const LeagueHost = withDeferredSession(LeagueHostBody);
