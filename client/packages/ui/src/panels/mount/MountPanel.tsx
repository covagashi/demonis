/**
 * Ventana de montura (sprint 24, T9; tecla D). Presentacional: recibe `selectMountView` y llama a
 * las intenciones por callbacks (`toggleRide`, `setMountXpShare`, `renameMount`, `castrateMount`,
 * `freeMount`). El retrato es un marcador con los colores de la raza (`RaceSwatch`). La lupa bajo el
 * retrato abre el árbol genealógico (sprint 49, H40; `MountAncestorsWindow`).
 */

import type { MountBar, MountView, MountWindowView } from "@dc/game-core";
import { type ReactElement, useRef, useState } from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { MountAncestorsWindow } from "./MountAncestorsWindow";
import styles from "./MountPanel.module.css";
import { RaceSwatch } from "./RaceSwatch";

const NAME_MAX = 20;
const SHARE_MAX = 90;
const SHARE_STEP = 10;

/** Rol meter por propagación: el elemento nativo no admite el dibujo por zonas (igual que Gauge). */
function meterProps(
  label: string,
  min: number,
  max: number,
  now: number,
  text?: string,
): Record<string, string | number> {
  return {
    role: "meter",
    "aria-label": label,
    "aria-valuemin": min,
    "aria-valuemax": max,
    "aria-valuenow": now,
    ...(text === undefined ? {} : { "aria-valuetext": text }),
  };
}

export interface MountPanelProps {
  view: MountWindowView;
  /**
   * Montura de un certificado (sprint 47, H67; `Rd`): solo se mira, sin acciones ni nombre editable.
   */
  readOnly?: boolean;
  /** En pelea no se gestiona la montura. */
  inFight?: boolean;
  /** Mensaje de la última intención rechazada. */
  error?: string | null;
  onToggleRide: () => void;
  /** Se llama al soltar el deslizador (0 a 90, de 10 en 10). */
  onShare: (percent: number) => void;
  onRename: (name: string) => void;
  onCastrate: () => void;
  onFree: () => void;
  /** «Inventario» (`ER15`, sprint 47 H64; `Mount.as:118-119`); sin ella no sale el botón. */
  onInventory?: () => void;
  onClose: () => void;
}

/** Nombre válido de montura: 1 a 20 caracteres, sin `|` ni `:` (`renameMountIntent`). */
export function isValidMountName(name: string): boolean {
  return name.length >= 1 && name.length <= NAME_MAX && !/[|:]/.test(name);
}

function Meter({
  label,
  bar,
  tip,
  kind,
}: {
  label: string;
  bar: MountBar;
  tip: string;
  kind: string;
}): ReactElement {
  const text = `${formatNumber(bar.cur)} / ${formatNumber(bar.max)}`;
  return (
    <Tooltip content={tip} side="left">
      <div className={styles.meter}>
        <span className={styles.meterLabel}>{label}</span>
        <div
          className={styles.track}
          {...meterProps(label, 0, bar.max, bar.cur, text)}
        >
          <i
            className={styles.fill}
            data-kind={kind}
            style={{ width: `${bar.percent}%` }}
          />
        </div>
        <b className={styles.meterValue}>{text}</b>
      </div>
    </Tooltip>
  );
}

function Serenity({ mount }: { mount: MountView }): ReactElement {
  const { serenity } = mount;
  const text = formatNumber(serenity.value);
  return (
    <Tooltip content={t("mount.tip.serenity")} side="left">
      <div className={styles.serenity}>
        <span className={styles.meterLabel}>{t("mount.bar.serenity")}</span>
        <div className={styles.serenityBody}>
          <div
            className={styles.serenityBar}
            {...meterProps(
              t("mount.bar.serenity"),
              serenity.min,
              serenity.max,
              serenity.value,
              `${text} (${t(`mount.serenity.${serenity.zone}`)})`,
            )}
            data-zone={serenity.zone}
          >
            <i className={styles.zoneAggressive} />
            <i className={styles.zoneBalanced} />
            <i className={styles.zoneSerene} />
            <i className={styles.zero} aria-hidden="true" />
            <i
              className={styles.marker}
              style={{ left: `${serenity.percent}%` }}
              aria-hidden="true"
            />
          </div>
          <div className={styles.zoneLabels} aria-hidden="true">
            <span>{t("mount.serenity.aggressive")}</span>
            <span>{t("mount.serenity.balanced")}</span>
            <span>{t("mount.serenity.serene")}</span>
          </div>
        </div>
        <b className={styles.meterValue}>{text}</b>
      </div>
    </Tooltip>
  );
}

function NameEditor({
  name,
  disabled,
  onRename,
}: {
  name: string;
  disabled: boolean;
  onRename: (name: string) => void;
}): ReactElement {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const valid = isValidMountName(draft);
  const commit = (): void => {
    if (!valid) return;
    if (draft !== name) onRename(draft);
    setEditing(false);
  };
  if (!editing) {
    return (
      <div className={styles.nameRow}>
        <h3 className={styles.name} data-testid="mount-name">
          {name}
        </h3>
        <button
          type="button"
          className={styles.pencil}
          aria-label={t("mount.rename")}
          title={t("mount.rename")}
          disabled={disabled}
          onClick={() => {
            setDraft(name);
            setEditing(true);
          }}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="m3 14.6-.6 3 3-.6L15.7 7 13 4.3 3 14.6Zm12.6-8.2 1.3-1.3a1.2 1.2 0 0 0 0-1.7l-1-1a1.2 1.2 0 0 0-1.7 0l-1.3 1.3 2.7 2.7Z" />
          </svg>
        </button>
      </div>
    );
  }
  return (
    <div className={styles.nameRow}>
      <input
        className={styles.nameInput}
        aria-label={t("mount.rename.label")}
        aria-invalid={!valid}
        value={draft}
        maxLength={NAME_MAX + 5}
        // biome-ignore lint/a11y/noAutofocus: el campo aparece al pulsar el lápiz
        autoFocus
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setEditing(false);
          }
        }}
      />
      <Button
        size="s"
        variant="primary"
        disabled={!valid}
        aria-label={t("mount.rename.save")}
        onClick={commit}
      >
        {/* i18n-ignore */}
        OK
      </Button>
      {!valid && (
        <p className={styles.nameError} role="alert">
          {t("mount.rename.invalid")}
        </p>
      )}
    </div>
  );
}

function ShareSlider({
  value,
  disabled,
  onShare,
}: {
  value: number;
  disabled: boolean;
  onShare: (percent: number) => void;
}): ReactElement {
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;
  const last = useRef(value);
  last.current = value;
  const release = (target: HTMLInputElement): void => {
    const next = Number(target.value);
    setDraft(null);
    if (Number.isFinite(next) && next !== last.current) onShare(next);
  };
  return (
    <label className={styles.share}>
      <span>{t("mount.xpShare", { percent: shown })}</span>
      <input
        type="range"
        min={0}
        max={SHARE_MAX}
        step={SHARE_STEP}
        value={shown}
        disabled={disabled}
        aria-label={t("mount.xpShare.label")}
        onChange={(event) => setDraft(Number(event.target.value))}
        onPointerUp={(event) => release(event.currentTarget)}
        onKeyUp={(event) => release(event.currentTarget)}
      />
    </label>
  );
}

export function MountPanel({
  view,
  inFight = false,
  error = null,
  onToggleRide,
  onShare,
  onRename,
  onCastrate,
  onFree,
  onInventory,
  onClose,
  readOnly = false,
}: MountPanelProps): ReactElement {
  const [confirm, setConfirm] = useState<"free" | "castrate" | null>(null);
  const [tree, setTree] = useState(false);
  const { mount } = view;
  const locked = inFight || readOnly;
  return (
    <Window
      id={readOnly ? "mountCertificate" : "mount"}
      title={readOnly ? t("mount.certificateTitle") : t("mount.title")}
      width={700}
      height={540}
      shortcut="D"
      initialPosition={{ x: 290, y: 40 }}
      initialFocus="[data-initial-focus]"
      onClose={onClose}
    >
      <div className={styles.root} data-testid="mount-panel">
        {error !== null && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        {locked && (
          <p className={styles.note} role="status">
            {t("mount.fight")}
          </p>
        )}
        {mount === null ? (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>{t("mount.empty")}</p>
            <p className={styles.sub}>{t("mount.emptyHint")}</p>
          </div>
        ) : (
          <>
            <div className={styles.cols}>
              <div className={styles.left}>
                <RaceSwatch colors={mount.raceColors} size="portrait" />
                <Button
                  size="s"
                  variant="ghost"
                  className={styles.lens}
                  data-testid="mount-ancestors-open"
                  onClick={() => setTree((open) => !open)}
                >
                  {t("mount.ancestors.open")}
                </Button>
                <NameEditor
                  key={mount.id}
                  name={mount.name}
                  disabled={locked}
                  onRename={onRename}
                />
                <small className={styles.sub}>
                  {mount.raceName ?? t("mount.unknownRace")} ·{" "}
                  {t(`mount.sex.${mount.sex}`)}
                </small>
                {/* H66: salvaje, reproducciones y horas desde la fecundación (`Rd`/`Re`). */}
                <small className={styles.sub} data-testid="mount-breeding">
                  {[
                    mount.wild ? t("mount.wild") : null,
                    mount.reproductions.castrated
                      ? t("mount.castrated")
                      : t("mount.reproductions", {
                          cur: mount.reproductions.cur,
                          max: mount.reproductions.max,
                        }),
                    mount.fecundHours !== null
                      ? t("mount.fecundHours", { hours: mount.fecundHours })
                      : null,
                  ]
                    .filter((x) => x !== null)
                    .join(" · ")}
                </small>
                <div className={styles.actions} hidden={readOnly}>
                  <Tooltip
                    content={t("mount.notMountable")}
                    disabled={view.canRide}
                  >
                    <span>
                      <Button
                        variant="primary"
                        data-initial-focus=""
                        disabled={locked || !view.canRide}
                        onClick={onToggleRide}
                      >
                        {view.riding ? t("mount.unride") : t("mount.ride")}
                      </Button>
                    </span>
                  </Tooltip>
                  {onInventory !== undefined && (
                    <Button disabled={locked} onClick={onInventory}>
                      {t("mount.inventory")}
                    </Button>
                  )}
                  {/* H65: el Flash ofrece castrar siempre (`Mount.as:125`; `GameClient.java:9946-9953`). */}
                  {!mount.reproductions.castrated && (
                    <Button
                      disabled={locked}
                      onClick={() => setConfirm("castrate")}
                    >
                      {t("mount.castrate")}
                    </Button>
                  )}
                  <Button
                    variant="danger"
                    disabled={locked}
                    onClick={() => setConfirm("free")}
                  >
                    {t("mount.free")}
                  </Button>
                </div>
              </div>
              <div className={styles.right}>
                <h4 className={styles.level}>
                  {t("mount.level", { level: mount.level })}{" "}
                  <span>{t("mount.level.of")}</span>
                </h4>
                <div
                  className={styles.xp}
                  {...meterProps("XP", 0, 100, Math.round(mount.xp.percent))}
                >
                  <i style={{ width: `${mount.xp.percent}%` }} />
                  <span>
                    {t("mount.xp.value", {
                      percent: Math.round(mount.xp.percent),
                    })}
                  </span>
                </div>
                <ShareSlider
                  value={view.xpShare}
                  disabled={locked}
                  onShare={onShare}
                />
                <div className={styles.meters}>
                  <Meter
                    kind="energy"
                    label={t("mount.bar.energy")}
                    bar={mount.energy}
                    tip={t("mount.tip.energy")}
                  />
                  <Meter
                    kind="maturity"
                    label={t("mount.bar.maturity")}
                    bar={mount.maturity}
                    tip={t("mount.tip.maturity")}
                  />
                  <Meter
                    kind="love"
                    label={t("mount.bar.love")}
                    bar={mount.love}
                    tip={t("mount.tip.love")}
                  />
                  <Meter
                    kind="stamina"
                    label={t("mount.bar.stamina")}
                    bar={mount.stamina}
                    tip={t("mount.tip.stamina")}
                  />
                  <Serenity mount={mount} />
                </div>
                <div className={styles.facts}>
                  <div>
                    <em>{t("mount.tiredness")}</em>
                    {mount.tiredness.cur} / {mount.tiredness.max}
                  </div>
                  <div>
                    <em>{t("mount.reproduction")}</em>
                    {mount.reproductions.castrated
                      ? t("mount.castrated")
                      : mount.fecund
                        ? t("mount.fecund")
                        : t("mount.notFecund")}
                  </div>
                  <div>
                    <em>{t("mount.pods")}</em>
                    {formatNumber(mount.podsMax)}
                  </div>
                </div>
                <h5 className={styles.heading}>{t("mount.capacities")}</h5>
                <div className={styles.chips}>
                  {mount.capacities.length === 0 && (
                    <span className={styles.sub}>
                      {t("mount.capacities.none")}
                    </span>
                  )}
                  {mount.capacities.map((capacity) => (
                    <Tooltip
                      key={capacity.id}
                      content={capacity.description ?? capacity.name ?? ""}
                      disabled={
                        capacity.description === null && capacity.name === null
                      }
                    >
                      <button type="button" className={styles.chip}>
                        {capacity.name ?? `#${capacity.id}`}
                      </button>
                    </Tooltip>
                  ))}
                </div>
                {mount.bonuses.length > 0 && (
                  <>
                    <h5 className={styles.heading}>{t("mount.bonuses")}</h5>
                    <ul className={styles.chips} data-testid="mount-bonuses">
                      {mount.bonuses.map((bonus) => (
                        <li
                          key={`${bonus.effect}:${bonus.value}`}
                          className={styles.bonus}
                        >
                          {bonus.text}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </div>
            <Dialog
              open={confirm === "free"}
              tone="danger"
              title={t("mount.free.title")}
              description={t("mount.free.text", { name: mount.name })}
              confirmLabel={t("mount.free")}
              cancelLabel={t("mount.cancel")}
              onCancel={() => setConfirm(null)}
              onConfirm={() => {
                setConfirm(null);
                onFree();
              }}
              popupProps={{ "data-testid": "mount-free-dialog" }}
            />
            <Dialog
              open={confirm === "castrate"}
              tone="danger"
              title={t("mount.castrate.title")}
              description={t("mount.castrate.text", { name: mount.name })}
              confirmLabel={t("mount.castrate")}
              cancelLabel={t("mount.cancel")}
              onCancel={() => setConfirm(null)}
              onConfirm={() => {
                setConfirm(null);
                onCastrate();
              }}
              popupProps={{ "data-testid": "mount-castrate-dialog" }}
            />
            {tree && (
              <MountAncestorsWindow
                key={mount.id}
                mount={mount}
                onClose={() => setTree(false)}
              />
            )}
          </>
        )}
      </div>
    </Window>
  );
}
