/**
 * Peleas del mapa (sprint 47, H18 y H19; `FightsInfos` del Flash). Al abrirse pide `fL`; cada
 * pelea enseña sus dos bandos y, al pedirlo, sus luchadores (`fD`). «Espectar» manda `GA903<id>` y
 * «Unirse» `GA903<id>;<jefe>` con el jefe del bando de las espadas (`Gc+`); solo se ofrece unirse a
 * un bando de jugadores. El servidor decide si se puede (bloqueo, grupo, plazas, espectadores).
 */

import type {
  Intent,
  IntentResult,
  LangData,
  SessionState,
} from "@dc/game-core";
import { type ReactElement, useEffect, useState } from "react";

import { Button } from "../../components/Button";
import { Window } from "../../components/Window";
import { formatDuration } from "../../fight/shared/resultParts";
import { t } from "../../i18n";
import { monsterName } from "../hdv/hdvText";
import styles from "./FightsWindow.module.css";

export interface FightsWindowProps {
  state: SessionState;
  /** Para los monstruos de `fD`, que llegan con el id de plantilla en vez del nombre. */
  lang: LangData;
  onIntent: (intent: Intent) => IntentResult;
  onClose: () => void;
  /** Reloj local en ms (para la duración de las peleas); por omisión `Date.now`. */
  now?: () => number;
}

type FightListEntry = NonNullable<
  SessionState["world"]["mapScene"]["fightList"]
>[number];

const TEAM_TYPE: Readonly<Record<number, string>> = {
  0: "players",
  1: "monsters",
  3: "collector",
};

function FightRow({
  fight,
  state,
  lang,
  onIntent,
  serverMs,
}: {
  fight: FightListEntry;
  state: SessionState;
  lang: LangData;
  onIntent: (intent: Intent) => IntentResult;
  /** Hora del servidor (escala de `BT`) o `null` si aún no ha llegado. */
  serverMs: number | null;
}): ReactElement {
  const scene = state.world.mapScene;
  const flag = scene.fightFlags.get(fight.id);
  const details = scene.fightDetails.get(fight.id);
  return (
    <li className={styles.fight} data-fight-id={fight.id}>
      <div className={styles.head}>
        <b>{t("fights.fight", { id: fight.id })}</b>
        <small>
          {fight.startedAt === null
            ? t("fights.placement")
            : serverMs === null
              ? t("fights.started")
              : `${t("fights.started")} · ${formatDuration(serverMs - fight.startedAt)}`}
        </small>
      </div>
      <div className={styles.teams}>
        {fight.teams.map((team, i) => {
          const side = flag?.sides[i];
          const kind = TEAM_TYPE[team.type] ?? "players";
          const joinable = team.type === 0 && side !== undefined;
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: dos bandos fijos
            <div key={i} className={styles.team}>
              <span>
                {t(`fights.team.${kind}`)} ·{" "}
                {t("fights.count", { n: team.count })}
              </span>
              {details?.[i] !== undefined && (
                <ul className={styles.members}>
                  {details[i].map((m) => (
                    <li key={`${m.name}-${m.level}`}>
                      {/^\d+$/u.test(m.name)
                        ? monsterName(lang, Number(m.name))
                        : m.name}{" "}
                      <small>{t("fights.level", { level: m.level })}</small>
                    </li>
                  ))}
                </ul>
              )}
              {joinable && (
                <Button
                  size="s"
                  onClick={() =>
                    void onIntent({
                      type: "joinFight",
                      fightId: fight.id,
                      leaderId: side.id,
                    })
                  }
                >
                  {t("fights.join")}
                </Button>
              )}
            </div>
          );
        })}
      </div>
      <div className={styles.actions}>
        <Button
          size="s"
          variant="secondary"
          onClick={() =>
            void onIntent({ type: "fightDetails", fightId: fight.id })
          }
        >
          {t("fights.details")}
        </Button>
        <Button
          size="s"
          onClick={() =>
            void onIntent({ type: "joinFight", fightId: fight.id })
          }
        >
          {t("fights.spectate")}
        </Button>
      </div>
    </li>
  );
}

export function FightsWindow({
  state,
  lang,
  onIntent,
  onClose,
  now = Date.now,
}: FightsWindowProps): ReactElement {
  // biome-ignore lint/correctness/useExhaustiveDependencies: se pide al abrir
  useEffect(() => {
    onIntent({ type: "listFights" });
    // Sin `BT` no hay duración: se pide la hora (como mucho un `BD` por minuto).
    if (state.world.serverTime.offsetMs === null) {
      onIntent({ type: "requestServerTime" });
    }
  }, []);
  // Sprint 53 (H82): `fL` trae el inicio con el desfase de zona del servidor, igual que `BT`; el
  // Flash resta ambos (`Fights.as:83-86`). Se refresca cada segundo mientras la ventana esté abierta.
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const offset = state.world.serverTime.offsetMs;
  const serverMs = offset === null ? null : now() + offset;
  const list = state.world.mapScene.fightList;
  return (
    <Window
      id="fights"
      title={t("fights.title")}
      width={520}
      height={460}
      onClose={onClose}
      footer={
        <div className={styles.footer}>
          <Button onClick={() => void onIntent({ type: "listFights" })}>
            {t("fights.refresh")}
          </Button>
          <Button variant="primary" onClick={onClose}>
            {t("fights.close")}
          </Button>
        </div>
      }
    >
      {list === null ? (
        <p className={styles.note}>{t("fights.loading")}</p>
      ) : list.length === 0 ? (
        <p className={styles.note}>{t("fights.empty")}</p>
      ) : (
        <ul className={styles.list}>
          {list.map((fight) => (
            <FightRow
              key={fight.id}
              fight={fight}
              state={state}
              lang={lang}
              onIntent={onIntent}
              serverMs={serverMs}
            />
          ))}
        </ul>
      )}
    </Window>
  );
}
