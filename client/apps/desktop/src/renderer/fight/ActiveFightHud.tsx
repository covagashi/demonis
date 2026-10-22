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
  selectTimeline,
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
  useState,
} from "react";

import { pushFightNotice } from "../hud/fightLog";
import { fightReasonText } from "../world/WorldInput";
import {
  buffCounts,
  challengeInfo,
  effectChips,
  fighterTooltipData,
  portraitUrl,
} from "./fighterData";
import { fightCommands, useFightUi } from "./fightUi";

const selectState = (s: SessionState | null): SessionState | null => s;

/** Duración del texto central al empezar el combate y al empezar mi turno (sprint 18). */
const CENTER_START_MS = 2000;
const CENTER_MY_TURN_MS = 1200;

interface Center {
  text: string;
  tone: "mine" | "neutral";
}

/**
 * Texto central efímero: «¡Que empiece el combate!» al pasar a `active` y «¡Te toca!» al empezar
 * un turno del jugado. Solo reacciona a cambios dentro de la misma sesión y pelea (cambiar de
 * héroe no lo dispara).
 */
function useCenterText(state: SessionState | null): Center | null {
  const [center, setCenter] = useState<Center | null>(null);
  const prev = useRef<{
    scene: string;
    phase: string;
    serial: number;
  } | null>(null);
  const fight = state?.fight ?? null;
  const scene =
    state === null || fight === null
      ? null
      : `${state.sessionId}|${fight.fightKey}`;
  const phase = fight?.phase ?? null;
  const serial = fight?.turnSerial ?? 0;
  const mine = state === null ? false : selectIsMyTurn(state);
  // El temporizador vive aparte de los efectos: un cambio que no trae texto nuevo no lo corta.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => clear, [clear]);
  useEffect(() => {
    if (scene === null || phase === null) {
      prev.current = null;
      clear();
      setCenter(null);
      return;
    }
    const before = prev.current;
    prev.current = { scene, phase, serial };
    if (before === null || before.scene !== scene) {
      clear();
      setCenter(null);
      return;
    }
    let next: Center | null = null;
    let ms = 0;
    if (before.phase === "placement" && phase === "active") {
      next = { text: t("fight.center.start"), tone: "neutral" };
      ms = CENTER_START_MS;
    }
    if (serial !== before.serial && mine && phase === "active") {
      next = { text: t("fight.center.myTurn"), tone: "mine" };
      ms = CENTER_MY_TURN_MS;
    }
    if (next === null) return;
    clear();
    setCenter(next);
    timer.current = setTimeout(() => {
      timer.current = null;
      setCenter(null);
    }, ms);
  }, [scene, phase, serial, mine, clear]);
  return center;
}

/** HUD de pelea de la sesión activa, para el hueco `hud-fight` de `GameLayout`. */
export function ActiveFightHud({
  lang,
  assetsBaseUrl,
  now = Date.now,
  options,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  /** Reloj de la sesión (`Clock.now`). */
  now?: () => number;
  /** Botón de opciones de pelea (T6). */
  options?: ReactNode;
}): ReactElement | null {
  const state = useActiveSession(selectState);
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

  const rows = useMemo(
    () => (state === null ? [] : selectTimeline(state, lang)),
    [state, lang],
  );
  const counts = useMemo(
    () => (state === null ? new Map() : buffCounts(state, lang)),
    [state, lang],
  );
  const portrait = useCallback(
    (row: Parameters<typeof portraitUrl>[1]) => portraitUrl(assetsBaseUrl, row),
    [assetsBaseUrl],
  );

  const fight = state?.fight ?? null;
  if (state === null || fight === null) return null;

  const played = selectPlayedFighter(state);
  const playedId = selectPlayedId(state);
  const ready = played?.ready ?? false;
  const waiting =
    ready &&
    [...fight.fighters.values()].some(
      (f) => !f.dead && f.kind === "player" && f.id !== playedId && !f.ready,
    );
  const names = new Map(rows.map((r) => [r.id, r.name]));

  let centerText: string | null = center?.text ?? null;
  let centerTone: "mine" | "neutral" = center?.tone ?? "mine";
  if (
    centerText === null &&
    fight.phase === "placement" &&
    !fight.spectator &&
    !ready &&
    fight.myTeam !== null
  ) {
    // Equipo 0 rojo y equipo 1 azul, como las casillas del mundo (`TEAMS_COLOR`).
    centerText = t(
      fight.myTeam === 1
        ? "fight.placement.hintBlue"
        : "fight.placement.hintRed",
    );
    centerTone = "mine";
  }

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
          challengeInfo: (type) => {
            const challenge = fight.challenges.find((c) => c.type === type);
            const target =
              challenge?.targetId == null
                ? null
                : (names.get(challenge.targetId) ?? null);
            return challengeInfo(lang, type, target);
          },
          onReady: (next) => run({ type: "fightReady", ready: next }),
          onLeave: () => run({ type: "leaveFight" }),
        }
      : null;

  const turn = fight.turn;
  const timeline: FightHudProps["timeline"] =
    fight.phase === "placement"
      ? null
      : {
          rows,
          turnStartedAt: turn?.startedAt ?? null,
          turnDurationMs: turn?.durationMs ?? null,
          now,
          buffCounts: counts,
          portrait,
        };

  const controls: FightHudProps["controls"] =
    fight.phase === "active" && !fight.spectator
      ? {
          myTurn: selectIsMyTurn(state),
          passing: state.pending.fight.passQueued,
          turnStartedAt: turn?.startedAt ?? null,
          turnDurationMs: turn?.durationMs ?? null,
          now,
          weaponActive: ui.mode.kind === "weapon",
          onPassTurn: () => fightCommands.passTurn(),
          onWeapon: () => fightCommands.toggleWeapon(),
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
      effects={playedId === null ? [] : effectChips(state, lang, playedId)}
      {...(fight.spectator
        ? {}
        : { onLeave: () => run({ type: "leaveFight" }) })}
      tooltip={
        tooltipData === null || hover === null
          ? null
          : { data: tooltipData, screen: hover.screen }
      }
    />
  );
}
