/**
 * Casa de gremio (sprint 49, T1; H37). Dentro de la casa propia, con gremio, el Flash pone el icono
 * de casa (`HouseIndoor.as`) cuyo menú trae «Parámetros de esta casa de gremio»
 * (`HousesManager.as:117-120`); abre `GuildHouseRights.as`:
 *
 * - Al abrirse pide el estado (`hG`). «Compartir esta casa con mi gremio» manda `hG+` o `hG-` al
 *   momento (el servidor contesta con otro `hG`).
 * - Escudo en la puerta (gremio, demás), acceso a la casa y a los cofres (sin código para el gremio,
 *   prohibido a los demás), descanso y teletransporte: casillas que solo valen con la casa compartida.
 *   «Aceptar» manda la suma con `hG<derechos>` y cierra; «Cancelar» cierra.
 *
 * El Kotlin solo deja compartir con un gremio de 10 miembros o más y una casa por cada 10 niveles del
 * gremio (`Im1151`), salvo a los gremios 1 y 2 (`HouseManager.kt:249-259`).
 */

import type {
  GuildState,
  IndoorHouseView,
  Intent,
  IntentResult,
} from "@dc/game-core";
import { type ReactElement, useEffect, useState } from "react";

import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import styles from "./House.module.css";

/** Derechos de casa para el gremio (`kernel/Constant.java`, `H_*`), en el orden del Flash. */
const GROUPS = [
  {
    title: "house.guild.emblem",
    rights: [
      { key: "house.guild.emblemGuild", flag: 2 },
      { key: "house.guild.emblemOthers", flag: 4 },
    ],
  },
  {
    title: "house.guild.door",
    rights: [
      { key: "house.guild.doorGuild", flag: 8 },
      { key: "house.guild.doorOthers", flag: 16 },
    ],
  },
  {
    title: "house.guild.chests",
    rights: [
      { key: "house.guild.chestGuild", flag: 32 },
      { key: "house.guild.chestOthers", flag: 64 },
    ],
  },
  {
    title: "house.guild.other",
    rights: [
      { key: "house.guild.respawn", flag: 256 },
      { key: "house.guild.teleport", flag: 128 },
    ],
  },
] as const;

export interface HouseGuildRightsProps {
  house: IndoorHouseView;
  guild: GuildState;
  onIntent: (intent: Intent) => IntentResult;
  onClose: () => void;
}

export function HouseGuildRights({
  house,
  guild,
  onIntent,
  onClose,
}: HouseGuildRightsProps): ReactElement {
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo al abrir (`GuildHouseRights.initData`)
  useEffect(() => {
    onIntent({ type: "houseGuild", op: "state" });
  }, []);
  const share = house.share;
  const shared = share?.guild != null;
  const serverRights = share?.guild?.rights ?? 0;
  const [draft, setDraft] = useState<number | null>(null);
  const rights = draft ?? serverRights;

  return (
    <Window
      id="house-guild"
      title={t("house.guild.title")}
      width={460}
      height={540}
      onClose={onClose}
      initialPosition={{ x: 300, y: 60 }}
    >
      <div className={styles.guildRights} data-testid="house-guild-rights">
        <b className={styles.houseName}>
          {house.name ?? t("house.guild.title")}
        </b>
        <small className={styles.sub}>
          {t("house.guild.guildName", { name: guild.name })}
        </small>
        <Checkbox
          label={t("house.guild.share")}
          checked={shared}
          disabled={share === null}
          onCheckedChange={(on) => {
            setDraft(null);
            onIntent({ type: "houseGuild", op: on ? "share" : "unshare" });
          }}
        />
        <p className={styles.sub}>{t("house.guild.notice")}</p>
        <div
          className={styles.guildGroups}
          data-disabled={!shared || undefined}
        >
          {GROUPS.map((group) => (
            <fieldset key={group.title} className={styles.guildGroup}>
              <legend>{t(group.title)}</legend>
              {group.rights.map((r) => (
                <Checkbox
                  key={r.flag}
                  label={t(r.key)}
                  checked={shared && (rights & r.flag) !== 0}
                  disabled={!shared}
                  onCheckedChange={(on) =>
                    setDraft(on ? rights | r.flag : rights & ~r.flag)
                  }
                />
              ))}
            </fieldset>
          ))}
        </div>
        <div className={styles.guildButtons}>
          <Button
            size="s"
            disabled={!shared}
            onClick={() => {
              if (draft !== null && draft !== serverRights) {
                onIntent({ type: "houseGuild", op: "rights", rights: draft });
              }
              onClose();
            }}
          >
            {t("house.guild.validate")}
          </Button>
          <Button size="s" variant="secondary" onClick={onClose}>
            {t("house.guild.cancel")}
          </Button>
        </div>
      </div>
    </Window>
  );
}

export interface HouseIndoorButtonProps {
  house: IndoorHouseView;
  onOpen: () => void;
}

/** Icono de la casa propia (`HouseIndoor.as`): abre los parámetros de casa de gremio. */
export function HouseIndoorButton({
  house,
  onOpen,
}: HouseIndoorButtonProps): ReactElement {
  return (
    <button
      type="button"
      className={styles.indoor}
      data-testid="house-indoor"
      title={t("house.guild.configure")}
      aria-label={t("house.guild.configureOf", {
        name: house.name ?? t("house.guild.title"),
      })}
      onClick={onOpen}
    >
      <span aria-hidden="true">⌂</span>
    </button>
  );
}
