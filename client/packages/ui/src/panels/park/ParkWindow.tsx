/**
 * Ventana de establo y cercado (sprint 24, T9; `ECK16`, `Ee`, `Ef`). Presentacional: recibe
 * `selectParkView`, los certificados del inventario y llama a `moveStableMount` y `moveParkMount`
 * por callbacks. Tres columnas (Establo, Cercado, Certificados) con filas de 48, flechas entre el
 * establo y el cercado, y el detalle de la montura elegida con sus acciones.
 */

import type { ParkMountRow, ParkView } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Button } from "../../components/Button";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { RaceSwatch } from "../mount/RaceSwatch";
import styles from "./ParkWindow.module.css";

/** Certificado de montura del inventario (objeto de tipo 97). `guid` es el id para `ErC`. */
export interface ParkCertificate {
  guid: number;
  name: string;
  /**
   * Montura del certificado ya descrita con `Rd` (sprint 49, H67): nivel, sexo y colores. Sin ella
   * la fila solo lleva el nombre del objeto.
   */
  mount?: {
    level: number;
    sex: "male" | "female";
    raceName: string | null;
    raceColors: readonly [number, number, number] | null;
  };
}

export type StableMove =
  | "fromCertificate"
  | "toCertificate"
  | "equip"
  | "unequip";
export type ParkMove = "toPark" | "toStable";

export interface ParkWindowProps {
  view: ParkView;
  certificates: readonly ParkCertificate[];
  inFight?: boolean;
  /** `true` si el cercado es del personaje activo. */
  mine?: boolean;
  /** Mensaje de la última intención rechazada. */
  error?: string | null;
  onMoveStable: (move: StableMove, id: number) => void;
  onMovePark: (move: ParkMove, id: number) => void;
  /** Al elegir un certificado: la app pide su montura (`Rd`) para el nivel y el sexo. */
  onPickCertificate?: (guid: number) => void;
  /** «Cerrar», «x» y Esc: la app manda `leaveExchange` (`EV`). */
  onClose: () => void;
}

type Place = "equipped" | "stable" | "paddock" | "certificate";

interface Picked {
  place: Place;
  id: number;
}

const SEX_SIGN = { male: "♂", female: "♀" } as const;

function ownerText(view: ParkView, mine: boolean): string {
  if (mine) return t("park.owner.mine");
  if (view.ownership === "public") return t("park.owner.public");
  if (view.guild !== null) {
    return t("park.owner.guild", { name: view.guild.name });
  }
  if (view.ownership === "forSale") return t("park.owner.forSale");
  return t("park.owner.owned", { id: view.owner });
}

function MountRowButton({
  row,
  place,
  picked,
  badge,
  onPick,
}: {
  row: ParkMountRow;
  place: Place;
  picked: Picked | null;
  badge?: string;
  onPick: (value: Picked) => void;
}): ReactElement {
  const active = picked?.place === place && picked.id === row.id;
  return (
    <li>
      <button
        type="button"
        className={styles.row}
        data-testid="park-row"
        data-place={place}
        aria-pressed={active}
        onClick={() => onPick({ place, id: row.id })}
      >
        <RaceSwatch colors={row.raceColors} size="icon" />
        <span className={styles.rowText}>
          <b className={styles.rowName}>{row.name}</b>
          <small>
            <span
              className={styles.sex}
              data-sex={row.sex}
              role="img"
              aria-label={t(`mount.sex.${row.sex}`)}
            >
              {SEX_SIGN[row.sex]}
            </span>{" "}
            · {t("park.level", { level: row.level })}
          </small>
        </span>
        {(badge !== undefined || row.fecund) && (
          <span className={styles.badges}>
            {badge !== undefined && (
              <span className={styles.badge}>{badge}</span>
            )}
            {row.fecund && (
              <span className={styles.badge} data-tone="ok">
                {t("park.fecundBadge")}
              </span>
            )}
          </span>
        )}
      </button>
    </li>
  );
}

export function ParkWindow({
  view,
  certificates,
  inFight = false,
  mine = false,
  error = null,
  onMoveStable,
  onMovePark,
  onPickCertificate,
  onClose,
}: ParkWindowProps): ReactElement {
  const [picked, setPicked] = useState<Picked | null>(null);
  const equipped = view.equipped;
  const full = view.occupancy.used >= view.occupancy.capacity;

  const stableRow = view.stable.find(
    (m) => picked?.place === "stable" && m.id === picked.id,
  );
  const paddockRow = view.paddock.find(
    (m) => picked?.place === "paddock" && m.id === picked.id,
  );
  const certRow = certificates.find(
    (c) => picked?.place === "certificate" && c.guid === picked.id,
  );
  const equippedPicked =
    picked?.place === "equipped" && equipped?.id === picked.id;
  const detail: ParkMountRow | null = equippedPicked
    ? equipped
    : (stableRow ?? paddockRow ?? null);

  const toPark = (): void => {
    if (stableRow !== undefined && !full) {
      onMovePark("toPark", stableRow.id);
      setPicked(null);
    }
  };
  const toStable = (): void => {
    if (paddockRow !== undefined) onMovePark("toStable", paddockRow.id);
    else if (equippedPicked && equipped !== null) {
      onMoveStable("unequip", equipped.id);
    } else if (certRow !== undefined) {
      onMoveStable("fromCertificate", certRow.guid);
    } else return;
    setPicked(null);
  };
  const equip = (): void => {
    if (stableRow !== undefined && equipped === null) {
      onMoveStable("equip", stableRow.id);
      setPicked(null);
    }
  };
  const toCertificate = (): void => {
    if (stableRow !== undefined) {
      onMoveStable("toCertificate", stableRow.id);
      setPicked(null);
    }
  };

  const locked = inFight;
  const canToStable =
    paddockRow !== undefined || equippedPicked || certRow !== undefined;
  const placeText =
    picked === null ? t("park.detail.empty") : t(`park.detail.${picked.place}`);

  return (
    <Window
      id="park"
      title={t("park.title")}
      width={760}
      height={480}
      initialPosition={{ x: 260, y: 60 }}
      onClose={onClose}
    >
      <div className={styles.root} data-testid="park-window">
        <header className={styles.head}>
          <b>{ownerText(view, mine)}</b>
          {view.price > 0 && (
            <span>
              {t("park.price")}: <b>{formatNumber(view.price)}</b>
            </span>
          )}
          <span>{t("park.size", { size: view.size })}</span>
          <span>{t("park.objects", { max: view.maxObjects })}</span>
        </header>
        {error !== null && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {locked && (
          <p className={styles.note} role="status">
            {t("park.fight")}
          </p>
        )}
        <div className={styles.columns}>
          <section className={styles.column} aria-label={t("park.stable")}>
            <h4>{t("park.stable")}</h4>
            <small>{t("park.stable.sub")}</small>
            <ul className={styles.list}>
              {equipped !== null && (
                <MountRowButton
                  row={equipped}
                  place="equipped"
                  picked={picked}
                  badge={t("park.equippedBadge")}
                  onPick={setPicked}
                />
              )}
              {view.stable.map((row) => (
                <MountRowButton
                  key={row.id}
                  row={row}
                  place="stable"
                  picked={picked}
                  onPick={setPicked}
                />
              ))}
              {equipped === null && view.stable.length === 0 && (
                <li className={styles.empty}>{t("park.empty")}</li>
              )}
            </ul>
          </section>
          <div className={styles.arrows}>
            <button
              type="button"
              className={styles.arrow}
              aria-label={t("park.arrow.toPark")}
              title={t("park.arrow.toPark")}
              disabled={locked || stableRow === undefined || full}
              onClick={toPark}
            >
              ▶
            </button>
            <button
              type="button"
              className={styles.arrow}
              aria-label={t("park.arrow.toStable")}
              title={t("park.arrow.toStable")}
              disabled={locked || paddockRow === undefined}
              onClick={toStable}
            >
              ◀
            </button>
          </div>
          <section className={styles.column} aria-label={t("park.paddock")}>
            <h4>{t("park.paddock")}</h4>
            <small>
              {t("park.paddock.sub", {
                used: view.occupancy.used,
                capacity: view.occupancy.capacity,
              })}
            </small>
            <ul className={styles.list}>
              {view.paddock.map((row) => (
                <MountRowButton
                  key={row.id}
                  row={row}
                  place="paddock"
                  picked={picked}
                  onPick={setPicked}
                />
              ))}
              {view.paddock.length === 0 && (
                <li className={styles.empty}>{t("park.empty")}</li>
              )}
            </ul>
          </section>
          <section
            className={styles.column}
            aria-label={t("park.certificates")}
          >
            <h4>{t("park.certificates")}</h4>
            <small>{t("park.certificates.sub")}</small>
            <ul className={styles.list}>
              {certificates.map((cert) => (
                <li key={cert.guid}>
                  <button
                    type="button"
                    className={styles.row}
                    data-testid="park-row"
                    data-place="certificate"
                    aria-pressed={
                      picked?.place === "certificate" && picked.id === cert.guid
                    }
                    onClick={() => {
                      setPicked({ place: "certificate", id: cert.guid });
                      onPickCertificate?.(cert.guid);
                    }}
                  >
                    <RaceSwatch
                      colors={cert.mount?.raceColors ?? null}
                      size="icon"
                    />
                    <span className={styles.rowText}>
                      <b className={styles.rowName}>{cert.name}</b>
                      {cert.mount !== undefined && (
                        <small data-testid="park-certificate-mount">
                          {SEX_SIGN[cert.mount.sex]} ·{" "}
                          {t("park.level", { level: cert.mount.level })}
                        </small>
                      )}
                    </span>
                  </button>
                </li>
              ))}
              {certificates.length === 0 && (
                <li className={styles.empty}>{t("park.empty")}</li>
              )}
            </ul>
          </section>
        </div>
        <footer className={styles.detail} data-testid="park-detail">
          <div className={styles.detailText}>
            <b>{detail?.name ?? certRow?.name ?? t("park.detail.empty")}</b>
            {detail !== null && (
              <small>
                {detail.raceName ?? t("mount.unknownRace")} ·{" "}
                {t(`mount.sex.${detail.sex}`)} ·{" "}
                {t("park.level", { level: detail.level })}
                {detail.fecund ? ` · ${t("park.fecundBadge")}` : ""}
              </small>
            )}
            {detail === null && certRow?.mount !== undefined && (
              <small>
                {certRow.mount.raceName ?? t("mount.unknownRace")} ·{" "}
                {t(`mount.sex.${certRow.mount.sex}`)} ·{" "}
                {t("park.level", { level: certRow.mount.level })}
              </small>
            )}
            {detail !== null && detail.capacities.length > 0 && (
              <small data-testid="park-capacities">
                {t("mount.capacities")}: {detail.capacities.join(", ")}
              </small>
            )}
            {picked !== null && <small>{placeText}</small>}
          </div>
          <div className={styles.actions}>
            <Button
              variant="primary"
              disabled={locked || stableRow === undefined || equipped !== null}
              title={
                stableRow !== undefined && equipped !== null
                  ? t("park.action.equipBusy")
                  : undefined
              }
              onClick={equip}
            >
              {t("park.action.equip")}
            </Button>
            <Button disabled={locked || !canToStable} onClick={toStable}>
              {t("park.action.toStable")}
            </Button>
            <Button
              disabled={locked || stableRow === undefined || full}
              onClick={toPark}
            >
              {t("park.action.toPark")}
            </Button>
            <Button
              disabled={locked || stableRow === undefined}
              onClick={toCertificate}
            >
              {t("park.action.certificate")}
            </Button>
          </div>
        </footer>
        <p className={styles.hint}>{t("park.hint")}</p>
      </div>
    </Window>
  );
}
