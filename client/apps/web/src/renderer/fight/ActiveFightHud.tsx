/**
 * Pegamento de la UI de pelea con la sesión activa (sprint 18, T5; `docs/fight-ui.md`). Lee el
 * estado inmediato con los selectores de T2 (`selectPlacementView`, `selectTimeline`...), arma las
 * props de `FightHud` y despacha las intenciones por `session.do` (V1); los rechazos van al chat
 * como líneas `"fight"`. Se remonta con `key = sessionId` (V2): al cambiar de héroe todo sale del
 * `FightState` de la sesión nueva sin reproducir nada.
 */

import {
  type Intent,
  type LangData,
  type SessionState,
  selectIsMyTurn,
  selectPlacementView,
  selectPlayedFighter,
  selectPlayedId,
  selectPlayedTeam,
  selectTurnDurationMs,
} from "@dc/game-core";
import {
  FightHud,
  type FightHudProps,
  t,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { pushFightNotice } from "../hud/fightLog";
import { fightReasonText } from "../world/WorldInput";
import { useCenterText } from "./centerText";
import {
  buffCounts,
  challengeInfo,
  fighterTooltipData,
  timelinePortraits,
  timelineRows,
} from "./fighterData";
import { openFighterInfo } from "./fighterInfoStore";
import { fightCommands, useFightUi } from "./fightUi";
import { forgetRound, observeRound } from "./roundCounter";
import { resetTacticMode } from "./tacticStore";

/** HUD de pelea de la sesión activa, para el hueco `hud-fight` de `GameLayout`. */
function ActiveFightHudBody({
  lang,
  assetsBaseUrl,
  now = Date.now,
  options,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  /** Reloj de la sesión (`Clock.now`). */
  now?: () => number;
  /** Botón de opciones de pelea (T6). */
  options?: ReactNode;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const ui = useFightUi();
  const center = useCenterText(state);
  const sessionId = state?.sessionId ?? null;

  const run = useCallback(
    (intent: Intent) => {
      const result = send(intent);
      if (!result.ok && sessionId !== null) {
        pushFightNotice(sessionId, fightReasonText(result.reason), now());
      }
    },
    [send, sessionId, now],
  );

  // En la colocación aún no hay `GTL`: la línea enseña a los luchadores por equipos (T7).
  const rows = useMemo(
    () => (state === null ? [] : timelineRows(state, lang)),
    [state, lang],
  );
  const counts = useMemo(
    () => (state === null ? new Map() : buffCounts(state, lang)),
    [state, lang],
  );
  const portrait = useCallback(
    (row: Parameters<typeof timelinePortraits>[1]) =>
      timelinePortraits(assetsBaseUrl, row),
    [assetsBaseUrl],
  );

  const fight = state?.fight ?? null;
  const inFight = fight !== null;

  // Sprint 34: al acabar la pelea el mapa vuelve al normal y la pelea siguiente empieza sin el
  // modo táctico (pregunta 2, `docs/decisions.md`). Va aquí y no en `FightOptionsButton`: el botón
  // vive en `options` y se desmonta con la pelea, antes de ver `inFight = false`.
  useEffect(() => {
    if (sessionId !== null && !inFight) resetTacticMode(sessionId);
  }, [sessionId, inFight]);

  // «Ronda N» (T7): la cuenta se olvida al acabar la pelea.
  const scene = fight === null ? null : `${sessionId}|${fight.fightKey}`;
  useEffect(() => {
    if (scene === null) return;
    return () => forgetRound(scene);
  }, [scene]);

  // Sprint 47 (H70): una línea en el chat cuando un reto se cumple (`GdOK`) o falla (`GdKO`).
  const challengeStatus = useRef(new Map<string, string>());
  const challengeKey =
    fight === null
      ? ""
      : `${fight.fightKey}|${fight.challenges.map((c) => `${c.type}:${c.status}`).join(",")}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `challengeKey` resume los retos
  useEffect(() => {
    if (fight === null || sessionId === null) return;
    for (const c of fight.challenges) {
      const key = `${fight.fightKey}:${c.type}`;
      const before = challengeStatus.current.get(key);
      challengeStatus.current.set(key, c.status);
      if (before === c.status || c.status === "running") continue;
      const name = challengeInfo(lang, c.type, null)?.name ?? `#${c.type}`;
      pushFightNotice(
        sessionId,
        t(
          c.status === "ok" ? "fight.challenge.done" : "fight.challenge.failed",
          { name },
        ),
        now(),
      );
    }
  }, [challengeKey, sessionId]);

  if (state === null || fight === null) return null;

  const played = selectPlayedFighter(state);
  const playedId = selectPlayedId(state);
  const ready = played?.ready ?? false;
  const waiting =
    ready &&
    [...fight.fighters.values()].some(
      (f) => !f.dead && f.kind === "player" && f.id !== playedId && !f.ready,
    );
  // Sprint 54 (T7): el aviso «Colócate en una casilla azul» lo da ahora el aviso contextual sobre
  // la casilla (`FightHintLayer`); el texto central queda para «¡Que empiece!» y «¡Te toca!».
  const centerText: string | null = center?.text ?? null;
  const centerTone: "mine" | "neutral" = center?.tone ?? "mine";
  const placement: FightHudProps["placement"] =
    fight.phase === "placement"
      ? {
          view: selectPlacementView(state),
          // Demonis manda el tercer campo de `GJK` a 1 también en PvM (`fight-pvm.jsonl`:
          // `GJK2|0|1|0|45000|4`): la cuenta atrás se enseña siempre que haya plazo.
          duel: fight.duel && fight.placementEndsAt === null,
          spectator: fight.spectator,
          ready,
          waiting,
          now,
          onReady: (next) => run({ type: "fightReady", ready: next }),
          onLeave: () => run({ type: "leaveFight" }),
          options: {
            state: fight.options,
            inParty: state.party !== null,
            onToggle: (option) => run({ type: "fightOption", option }),
          },
        }
      : null;

  const turn = fight.turn;
  // Acotada a 60000 ms en un solo sitio (`selectTurnDurationMs`; `GTS<id>|1662832157`).
  const turnDurationMs = selectTurnDurationMs(state);
  const ownTeam = selectPlayedTeam(state);
  const round = observeRound({
    scene: `${state.sessionId}|${fight.fightKey}`,
    phase: fight.phase,
    turnSerial: fight.turnSerial,
    actorId: turn?.actorId ?? null,
    turnOrder: fight.turnOrder,
  });
  const timeline: FightHudProps["timeline"] =
    rows.length === 0
      ? null
      : {
          rows,
          label:
            fight.phase === "placement"
              ? t("fight.turn.placement")
              : round === null
                ? t("fight.timeline.fight")
                : t("fight.timeline.round", { round }),
          turnStartedAt: turn?.startedAt ?? null,
          turnDurationMs,
          now,
          buffCounts: counts,
          portrait,
          ownTeam,
          // Sprint 50 (H42): con un hechizo elegido apunta al luchador; si no, centra la cámara y
          // abre su ficha (`TimelineItem.onRelease`). El ratón encima enseña su ficha flotante.
          onSelect: (id) => {
            if (fightCommands.targetFighter(id)) return;
            fightCommands.focusFighter(id);
            openFighterInfo(state.sessionId, id);
          },
          onHover: (id) => fightCommands.hoverFighter(id),
        };

  const currentRow = rows.find((r) => r.current);
  const controls: FightHudProps["controls"] =
    fight.phase === "active"
      ? {
          myTurn: !fight.spectator && selectIsMyTurn(state),
          passing: state.pending.fight.passQueued,
          turnStartedAt: turn?.startedAt ?? null,
          turnDurationMs,
          now,
          current:
            currentRow === undefined
              ? null
              : {
                  name: currentRow.hidden ? "?" : currentRow.name,
                  side:
                    ownTeam === null
                      ? null
                      : currentRow.team === ownTeam
                        ? "own"
                        : "rival",
                },
          spectator: fight.spectator,
          onPassTurn: () => fightCommands.passTurn(),
        }
      : null;

  const hover =
    ui.hover !== null && ui.sessionId === state.sessionId ? ui.hover : null;
  const tooltipData =
    hover === null
      ? null
      : fighterTooltipData(state, lang, hover.actorId, rows);

  return (
    <FightHud
      key={state.sessionId}
      sessionId={state.sessionId}
      phase={fight.phase}
      placement={placement}
      timeline={timeline}
      centerText={centerText}
      centerTone={centerTone}
      controls={controls}
      {...(options === undefined ? {} : { options })}
      {...(fight.spectator
        ? {}
        : { onLeave: () => run({ type: "leaveFight" }) })}
      tooltip={tooltipData === null ? null : { data: tooltipData }}
    />
  );
}

export const ActiveFightHud = withDeferredSession(ActiveFightHudBody);
