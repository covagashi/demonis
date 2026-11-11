/**
 * Pestaña Recaudadores del gremio (sprint 49, T2; H37). Sigue `TaxCollectorsViewer.as` y su
 * `TaxCollectorsViewerItem.as`: nombre, zona y coordenadas, estado (recolectando, en espera de
 * combate, en combate), quién lo puso, la cuenta atrás de la colocación y los atacantes y
 * defensores (`gITp`, `gITP`).
 *
 * - «Defender» (`gTJ`) y «Dejar la defensa» (`gTV`) solo con el recaudador en espera de combate
 *   (`state` 1): el servidor mete a los defensores al acabar la cuenta atrás (`startFightOnce`).
 *   Como el Flash, apuntarse a otro deja antes la defensa del primero.
 * - «Retirar» (`gF`) con el derecho «Colocar un recaudador» y el recaudador fuera de pelea; pide
 *   confirmación (`DO_U_REMOVE_TAXCOLLECTOR`, `GameManager.as:148-152`).
 * - La cuenta atrás sale de `timer` (ms que quedaban al llegar el `gITM`) y del reloj de la sesión.
 */

import {
  can,
  GUILD_RIGHTS,
  type GuildState,
  type Intent,
  type IntentResult,
} from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Tooltip } from "../../components/Tooltip";
import { useNow } from "../../fight/FightClock/useNow";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import estate from "./GuildEstate.module.css";
import styles from "./GuildPanel.module.css";

export interface GuildCollectorsPaneProps {
  guild: GuildState;
  myId: number | null;
  /** Reloj de la sesión, la misma base que `collectors.receivedAt`. */
  now: () => number;
  /** Nombre del lang `names` (`NF.f`, `NF.n`); sin él, «Recaudador N». */
  collectorName?: ((first: number, last: number) => string | null) | undefined;
  /** Zona del mapa; sin ella solo se ven las coordenadas. */
  zoneOf?: ((mapId: number) => string | null) | undefined;
  /** Kamas del personaje, para avisar antes de pedir el coste (`TaxCollectorsViewer.as:51-78`). */
  kamas?: number | undefined;
  run: (intent: Intent) => IntentResult;
}

function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function GuildCollectorsPane({
  guild,
  myId,
  now,
  collectorName,
  zoneOf,
  kamas = 0,
  run,
}: GuildCollectorsPaneProps): ReactElement {
  const [removing, setRemoving] = useState<{
    id: number;
    name: string;
  } | null>(null);
  const [hiring, setHiring] = useState<"confirm" | "poor" | null>(null);
  const collectors = guild.collectors;
  const waiting = collectors?.list.some((c) => c.state === 1) === true;
  const time = useNow(now, waiting);
  const fmt = new Intl.NumberFormat("es-ES");

  if (collectors === null) {
    return (
      <p className={styles.empty} role="status">
        {t("panels.guild.loading")}
      </p>
    );
  }
  // «Poner un recaudador» (sprint 53, H84): activo con el derecho y cupo libre; el coste va en el
  // globo y, al pulsar, una confirmación o el aviso de kamas (`TaxCollectorsViewer.as:41-78`).
  const canHire =
    can(guild.myRights, GUILD_RIGHTS.POSPERCO) &&
    collectors.current < collectors.max;
  const cost = new Intl.NumberFormat("es-ES", { useGrouping: "always" }).format(
    collectors.cost,
  );
  const hireBar = (
    <>
      <div className={estate.actions}>
        <Tooltip
          side="top"
          content={
            <HudTip title={t("panels.guild.collector.hireCost", { cost })} />
          }
        >
          <Button
            size="s"
            disabled={!canHire}
            onClick={() =>
              setHiring(collectors.cost < kamas ? "confirm" : "poor")
            }
          >
            {t("panels.guild.collector.hire")}
          </Button>
        </Tooltip>
      </div>
      <Dialog
        open={hiring === "confirm"}
        onCancel={() => setHiring(null)}
        onConfirm={() => {
          run({ type: "placeCollector" });
          setHiring(null);
        }}
        title={t("panels.guild.collector.hire")}
        description={t("panels.guild.collector.hireText", { cost })}
        confirmLabel={t("panels.guild.collector.hire")}
      />
      <Dialog
        open={hiring === "poor"}
        onCancel={() => setHiring(null)}
        onConfirm={() => setHiring(null)}
        title={t("panels.guild.collector.hire")}
        description={t("panels.guild.collector.hireNoKamas")}
        confirmLabel={t("panels.guild.collector.hireClose")}
        hideConfirm
        cancelLabel={t("panels.guild.collector.hireClose")}
      />
    </>
  );
  const countLine = t("panels.guild.collector.count", {
    current: collectors.current,
    max: collectors.max,
    cost: fmt.format(collectors.cost),
  });
  if (collectors.list.length === 0) {
    return (
      <div className={styles.empty}>
        <b>{t("panels.guild.collector.empty")}</b>
        <span>{countLine}</span>
        {hireBar}
      </div>
    );
  }
  const canRemove = can(guild.myRights, GUILD_RIGHTS.POSPERCO);
  // El Flash deja la defensa del primero antes de apuntarse a otro (`TaxCollectorsViewerItem.as:258-266`).
  const defended = [...guild.collectorFights.entries()].find(([, f]) =>
    f.defenders.some((d) => d.id === myId),
  )?.[0];

  return (
    <div className={styles.perc}>
      {collectors.list.map((c, i) => {
        const name =
          collectorName?.(c.nameId1, c.nameId2) ??
          t("panels.guild.collector.name", { n: i + 1 });
        const zone = zoneOf?.(c.mapId) ?? null;
        const fight = guild.collectorFights.get(c.id);
        const defenders = fight?.defenders ?? [];
        const attackers = fight?.attackers ?? [];
        const left = c.timer - (time - collectors.receivedAt);
        const mine = defenders.some((d) => d.id === myId);
        const full = defenders.length >= c.seats;
        const defend = (join: boolean): void => {
          if (join && defended !== undefined && defended !== c.id) {
            run({
              type: "defendCollector",
              collectorId: defended,
              join: false,
            });
          }
          run({ type: "defendCollector", collectorId: c.id, join });
        };
        return (
          <div
            key={c.id}
            className={estate.card}
            data-testid="guild-collector"
            data-state={c.state}
            data-attacked={c.state !== 0 || undefined}
          >
            <div className={estate.cardHead}>
              <span className={styles.name}>
                <b>{name}</b>
                <small>
                  {zone === null
                    ? t("panels.guild.collector.where", { x: c.x, y: c.y })
                    : t("panels.guild.collector.whereZone", {
                        zone,
                        x: c.x,
                        y: c.y,
                      })}
                </small>
              </span>
              <span className={styles.kv}>
                <em>{t("panels.guild.collector.stateLabel")}</em>
                {t(
                  `panels.guild.collector.state.${c.state === 1 || c.state === 2 ? c.state : 0}`,
                )}
                {c.state === 1 && left > 0 && (
                  <b data-testid="guild-collector-timer">
                    {t("panels.guild.collector.startsIn", {
                      time: clock(left),
                    })}
                  </b>
                )}
              </span>
              <span className={styles.kv}>
                <em>{t("panels.guild.collector.placedBy")}</em>
                {c.placedBy === "" ? "?" : c.placedBy}
              </span>
              <span className={estate.actions}>
                {c.state === 1 &&
                  (mine ? (
                    <Button
                      size="s"
                      variant="secondary"
                      onClick={() => defend(false)}
                    >
                      {t("panels.guild.collector.leave")}
                    </Button>
                  ) : (
                    <Tooltip
                      side="top"
                      disabled={!full}
                      content={
                        <HudTip title={t("panels.guild.collector.full")} />
                      }
                    >
                      <Button
                        size="s"
                        disabled={full}
                        onClick={() => defend(true)}
                      >
                        {t("panels.guild.collector.defend")}
                      </Button>
                    </Tooltip>
                  ))}
                {c.state === 0 && canRemove && (
                  <Button
                    size="s"
                    variant="ghost"
                    onClick={() => setRemoving({ id: c.id, name })}
                  >
                    {t("panels.guild.collector.remove")}
                  </Button>
                )}
              </span>
            </div>
            {c.state !== 0 && (
              <div className={estate.sides}>
                <div data-testid="guild-collector-defenders">
                  <em>
                    {t("panels.guild.collector.defenders", {
                      n: defenders.length,
                      max: c.seats,
                    })}
                  </em>
                  {defenders.length === 0 ? (
                    <span className={styles.note}>
                      {t("panels.guild.collector.nobody")}
                    </span>
                  ) : (
                    defenders.map((d) => (
                      <span key={d.id} data-me={d.id === myId || undefined}>
                        {t("panels.guild.collector.fighter", {
                          name: d.name,
                          level: d.level,
                        })}
                      </span>
                    ))
                  )}
                </div>
                <div data-testid="guild-collector-attackers">
                  <em>
                    {t("panels.guild.collector.attackers", {
                      n: attackers.length,
                    })}
                  </em>
                  {attackers.length === 0 ? (
                    <span className={styles.note}>
                      {t("panels.guild.collector.nobody")}
                    </span>
                  ) : (
                    attackers.map((a) => (
                      <span key={a.id}>
                        {t("panels.guild.collector.fighter", {
                          name: a.name,
                          level: a.level,
                        })}
                      </span>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
      <p className={styles.note}>{countLine}</p>
      {hireBar}
      <Dialog
        open={removing !== null}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing !== null) {
            run({ type: "removeCollector", collectorId: removing.id });
          }
          setRemoving(null);
        }}
        title={t("panels.guild.collector.removeTitle")}
        description={t("panels.guild.collector.removeText", {
          name: removing?.name ?? "",
        })}
        confirmLabel={t("panels.guild.collector.remove")}
        tone="danger"
      />
    </div>
  );
}
