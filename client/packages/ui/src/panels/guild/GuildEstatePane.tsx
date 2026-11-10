/**
 * Pestañas Cercados y Casas del gremio (sprint 49, T1; H37). Siguen `GuildMountParkViewer.as` (con
 * `MountParksViewerItem.as`) y `GuildHousesViewer.as`:
 *
 * - Cercados (`gIF`): «Actualmente N sobre M cercados», zona y coordenadas, tamaño, objetos y las
 *   monturas que crían (modelo, nombre y dueño; el Kotlin no manda el sexo). «Ir» manda `gf<mapa>`:
 *   el servidor gasta una poción de cercado de gremio (9035) o avisa con `Im1159`.
 * - Casas (`gIH`): nombre, dueño, coordenadas y derechos del gremio en la casa. «Ir» manda
 *   `gh<casa>` solo si la casa da el derecho de teletransporte (el Flash esconde el botón,
 *   `GuildHousesViewer.as:59`); gasta una poción de casa de gremio (8883) o avisa con `Im1137`.
 */

import type { GuildState, Intent, IntentResult } from "@dc/game-core";
import type { ReactElement } from "react";

import { Button } from "../../components/Button";
import { Tooltip } from "../../components/Tooltip";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import estate from "./GuildEstate.module.css";
import styles from "./GuildPanel.module.css";

/** Derechos de casa para el gremio en el orden de `GuildHouseRights.as` (`kernel/Constant.java`). */
export const HOUSE_RIGHT_FLAGS = [
  { key: "emblemGuild", flag: 2 },
  { key: "emblemOthers", flag: 4 },
  { key: "doorGuild", flag: 8 },
  { key: "doorOthers", flag: 16 },
  { key: "chestGuild", flag: 32 },
  { key: "chestOthers", flag: 64 },
  { key: "respawn", flag: 256 },
  { key: "teleport", flag: 128 },
] as const;

const TELEPORT = 128;

export interface GuildEstatePaneProps {
  guild: GuildState;
  view: "farms" | "houses";
  /** Zona y coordenadas de un mapa del lang; sin ellas, el id del mapa. */
  mapInfo?:
    | ((mapId: number) => { zone: string; x: number; y: number } | null)
    | undefined;
  /** Nombre de la casa del lang `houses`; sin él, «Casa N». */
  houseName?: ((houseId: number) => string | null) | undefined;
  /** Nombre del modelo de montura (lang `mounts`); sin él, «Montura N». */
  mountModelName?: ((model: number) => string | null) | undefined;
  run: (intent: Intent) => IntentResult;
}

export function GuildEstatePane({
  guild,
  view,
  mapInfo,
  houseName,
  mountModelName,
  run,
}: GuildEstatePaneProps): ReactElement {
  if (view === "farms") {
    const farms = guild.farms;
    if (farms === null) {
      return (
        <p className={styles.empty} role="status">
          {t("panels.guild.loading")}
        </p>
      );
    }
    const count = t("panels.guild.farm.count", {
      n: farms.farms.length,
      max: farms.max,
    });
    if (farms.farms.length === 0) {
      return (
        <div className={styles.empty}>
          <b>{t("panels.guild.farm.empty")}</b>
          <span>{count}</span>
        </div>
      );
    }
    return (
      <div className={styles.perc} data-testid="guild-farms">
        <p className={styles.note}>{count}</p>
        {[...farms.farms]
          .sort((a, b) => b.size - a.size)
          .map((farm) => {
            const info = mapInfo?.(farm.mapId) ?? null;
            return (
              <div
                key={farm.mapId}
                className={estate.card}
                data-testid="guild-farm"
                data-map={farm.mapId}
              >
                <div className={estate.cardHead}>
                  <span className={styles.name}>
                    <b>
                      {info?.zone ??
                        t("panels.guild.farm.map", { id: farm.mapId })}
                    </b>
                    {info !== null && (
                      <small>
                        {t("panels.guild.coords", { x: info.x, y: info.y })}
                      </small>
                    )}
                  </span>
                  <span className={styles.kv}>
                    <em>{t("panels.guild.farm.size")}</em>
                    {t("panels.guild.farm.sizeValue", {
                      n: farm.herd.length,
                      max: farm.size,
                    })}
                  </span>
                  <span className={styles.kv}>
                    <em>{t("panels.guild.farm.objects")}</em>
                    {farm.maxObjects}
                  </span>
                  <span className={estate.actions}>
                    <Tooltip
                      side="top"
                      content={
                        <HudTip
                          title={t("panels.guild.farm.teleport")}
                          detail={t("panels.guild.farm.teleportCost")}
                        />
                      }
                    >
                      <Button
                        size="s"
                        onClick={() =>
                          run({ type: "teleportGuildFarm", mapId: farm.mapId })
                        }
                      >
                        {t("panels.guild.go")}
                      </Button>
                    </Tooltip>
                  </span>
                </div>
                {farm.herd.length > 0 && (
                  <ul className={estate.herd}>
                    {farm.herd.map((m, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: dos monturas pueden llamarse igual
                      <li key={i}>
                        <b>
                          {mountModelName?.(m.model) ??
                            t("panels.guild.farm.model", { n: m.model })}
                        </b>{" "}
                        <i>
                          (
                          {m.name === ""
                            ? t("panels.guild.farm.noName")
                            : m.name}
                          )
                        </i>
                        <small>
                          {t("panels.guild.farm.owner", { name: m.owner })}
                        </small>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
      </div>
    );
  }

  const houses = guild.houses;
  if (houses === null) {
    return (
      <p className={styles.empty} role="status">
        {t("panels.guild.loading")}
      </p>
    );
  }
  if (houses.length === 0) {
    return (
      <div className={styles.empty}>
        <b>{t("panels.guild.house.empty")}</b>
        <span>{t("panels.guild.house.hint")}</span>
      </div>
    );
  }
  return (
    <div className={styles.perc} data-testid="guild-houses">
      <p className={styles.note}>{t("panels.guild.house.list")}</p>
      {houses.map((h) => {
        const rights = HOUSE_RIGHT_FLAGS.filter(
          (r) => (h.rights & r.flag) !== 0,
        );
        return (
          <div
            key={h.id}
            className={estate.card}
            data-testid="guild-house"
            data-house={h.id}
          >
            <div className={estate.cardHead}>
              <span className={styles.name}>
                <b>
                  {houseName?.(h.id) ??
                    t("panels.guild.house.name", { n: h.id })}
                </b>
                <small>{t("panels.guild.coords", { x: h.x, y: h.y })}</small>
              </span>
              <span className={styles.kv}>
                <em>{t("panels.guild.house.owner")}</em>
                {h.owner === "" ? "?" : h.owner}
              </span>
              <span className={styles.kv}>
                <em>{t("panels.guild.house.rights")}</em>
                {rights.length === 0
                  ? t("panels.guild.house.noRights")
                  : rights
                      .map((r) => t(`panels.guild.house.right.${r.key}`))
                      .join(" · ")}
              </span>
              <span className={estate.actions}>
                {(h.rights & TELEPORT) !== 0 && (
                  <Tooltip
                    side="top"
                    content={
                      <HudTip
                        title={t("panels.guild.house.teleport")}
                        detail={t("panels.guild.house.teleportCost")}
                      />
                    }
                  >
                    <Button
                      size="s"
                      onClick={() =>
                        run({ type: "teleportGuildHouse", houseId: h.id })
                      }
                    >
                      {t("panels.guild.go")}
                    </Button>
                  </Tooltip>
                )}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
