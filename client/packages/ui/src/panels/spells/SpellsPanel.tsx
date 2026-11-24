import {
  SPELL_MAX_LEVEL,
  type SpellBook,
  type SpellDetail,
  type SpellRow,
} from "@dc/game-core";
import {
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  useState,
} from "react";

import { Button } from "../../components/Button";
import { setPick } from "../../components/ItemSlot";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { isTouchDevice, useDeviceMode } from "../../device";
import { HudTip } from "../../hud/HudTip";
import { SPELL_DRAG_TYPE } from "../../hud/QuickBar";
import { t } from "../../i18n";
import styles from "./SpellsPanel.module.css";

export interface SpellsPanelProps {
  /** Libro de hechizos; `null` mientras no hay personaje (estado «cargando»). */
  book: SpellBook | null;
  /** Nombre de la clase, para el nombre accesible de la lista. */
  className?: string;
  /** Detalle de un nivel (`selectSpellDetail`); `null` si el lang no lo tiene. */
  detailOf: (spellId: number, level: number) => SpellDetail | null;
  /** Icono de un hechizo (`SpellRow.iconId`) a `size` de lado; sin él, la inicial del nombre. */
  renderIcon?: ((row: SpellRow, size: number) => ReactNode) | undefined;
  /** `SB<id>`: sube un nivel. */
  onUpgrade: (spellId: number) => void;
  /** `SD<id>`: baja un nivel. */
  onDowngrade: (spellId: number) => void;
  /** «A la barra»: el contenedor elige el hueco libre. */
  onToBar: (spellId: number) => void;
  onClose: () => void;
  /** Aviso bajo los botones (intención rechazada, barra llena...). */
  notice?: { kind: "info" | "error"; text: string } | null | undefined;
  initialPosition?: { x: number; y: number };
}

const hexColor = (rgb: number): string =>
  `#${rgb.toString(16).padStart(6, "0")}`;

/** Fondo del icono con los colores de `i.bc` del lang (maqueta v9: degradado radial). */
function iconBackground(row: SpellRow): CSSProperties | undefined {
  if (row.iconColors === null) return undefined;
  const [outer, inner] = row.iconColors;
  return {
    background: `radial-gradient(circle at 40% 35%, ${hexColor(inner)}, ${hexColor(outer)})`,
  };
}

function Icon({
  row,
  size,
  renderIcon,
}: {
  row: SpellRow;
  size: number;
  renderIcon: SpellsPanelProps["renderIcon"];
}): ReactElement {
  return (
    <span
      className={size > 40 ? styles.iconBig : styles.icon}
      data-locked={row.level === 0 || undefined}
      style={iconBackground(row)}
    >
      {renderIcon?.(row, size) ?? (
        <span className={styles.initial} aria-hidden="true">
          {row.name.charAt(0)}
        </span>
      )}
    </span>
  );
}

function whyBlocked(row: SpellRow, book: SpellBook): string | null {
  const up = row.upgrade;
  if (up.ok) return null;
  switch (up.reason) {
    case "maxLevel":
      return t("panels.spells.maxLevel");
    case "points":
      return t("panels.spells.why.points", { cost: row.level });
    case "level":
      return up.need === undefined
        ? t("panels.spells.why.levelUnknown")
        : t("panels.spells.why.level", { next: row.level + 1, need: up.need });
    case "unlearned":
      return row.learnLevel === null
        ? t("panels.spells.locked")
        : t("panels.spells.learnAt", { level: row.learnLevel });
    case "automatic":
      return t("panels.spells.automatic");
    default:
      return book.rows.length > 0 ? t("panels.spells.why.unknown") : null;
  }
}

function rangeText(d: SpellDetail): string {
  const range =
    d.poMin === d.poMax ? String(d.poMax) : `${d.poMin} a ${d.poMax}`;
  return d.poModifiable ? range : t("panels.spells.rangeFixed", { range });
}

function Detail({
  row,
  book,
  detailOf,
  renderIcon,
  onUpgrade,
  onDowngrade,
  onToBar,
  notice,
}: {
  row: SpellRow;
  book: SpellBook;
} & Pick<
  SpellsPanelProps,
  "detailOf" | "renderIcon" | "onUpgrade" | "onDowngrade" | "onToBar" | "notice"
>): ReactElement {
  const have = row.level;
  const [viewed, setViewed] = useState<number | null>(null);
  const view = viewed ?? Math.max(1, have);
  const d = detailOf(row.id, view);
  const automatic = !row.upgrade.ok && row.upgrade.reason === "automatic";
  const why = whyBlocked(row, book);
  const canDown = have > 1 && row.downgradeRefund > 0 && !book.inFight;
  // Elegir y soltar (sprint 55, C2): sin arrastre, «Elegir casilla» deja tocar una casilla de la
  // barra (la hoja se aparta en el móvil), como soltar la fila encima con el ratón.
  const touch = isTouchDevice(useDeviceMode());
  const label = row.upgrade.ok
    ? t("panels.spells.upgrade", { level: row.upgrade.nextLevel })
    : have >= SPELL_MAX_LEVEL
      ? t("panels.spells.maxLevel")
      : have === 0
        ? t("panels.spells.locked")
        : t("panels.spells.upgrade", { level: have + 1 });
  return (
    <div className={styles.detail}>
      <div className={styles.top}>
        <Icon row={row} size={64} renderIcon={renderIcon} />
        <div>
          <h3>{row.name}</h3>
          <small>
            {have > 0
              ? t("panels.spells.have", { level: have })
              : row.learnLevel === null
                ? t("panels.spells.learnLocked")
                : t("panels.spells.learnAt", { level: row.learnLevel })}
          </small>
        </div>
      </div>
      {d !== null && d.description !== "" && (
        <p className={styles.description}>{d.description}</p>
      )}
      <fieldset
        className={styles.levels}
        aria-label={t("panels.spells.viewLevel")}
      >
        {Array.from({ length: SPELL_MAX_LEVEL }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            className={styles.levelButton}
            data-have={n <= have || undefined}
            aria-pressed={n === view}
            onClick={() => setViewed(n)}
          >
            {n}
          </button>
        ))}
      </fieldset>
      {d !== null && (
        <>
          <div className={styles.kv}>
            <div>
              {t("panels.spells.cost")}
              <b>{t("panels.spells.costValue", { ap: d.ap })}</b>
            </div>
            <div>
              {t("panels.spells.range")}
              <b>{rangeText(d)}</b>
            </div>
            <div>
              {t("panels.spells.critical")}
              <b>
                {d.critical > 0 ? `1/${d.critical}` : t("panels.spells.none")}
              </b>
            </div>
            <div>
              {t("panels.spells.fail")}
              <b>{d.fail > 0 ? `1/${d.fail}` : t("panels.spells.none")}</b>
            </div>
            <div>
              {t("panels.spells.perTurn")}
              <b>{d.perTurn > 0 ? d.perTurn : t("panels.spells.unlimited")}</b>
            </div>
            <div>
              {t("panels.spells.los")}
              <b>
                {d.needLos
                  ? d.lineOnly
                    ? t("panels.spells.losYesLine")
                    : t("panels.spells.losYes")
                  : d.lineOnly
                    ? t("panels.spells.losNoLine")
                    : t("panels.spells.losNo")}
              </b>
            </div>
          </div>
          <div className={styles.effects}>
            <h4>{t("panels.spells.effects")}</h4>
            <ul>
              {d.effects.length === 0 ? (
                <li>{t("panels.spells.noEffects")}</li>
              ) : (
                d.effects.map((text) => <li key={text}>{text}</li>)
              )}
            </ul>
            {d.criticalEffects.length > 0 && (
              <>
                <h4>{t("panels.spells.criticalHit")}</h4>
                <ul className={styles.crit}>
                  {d.criticalEffects.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </>
      )}
      {!automatic && have > 0 && have < SPELL_MAX_LEVEL && (
        <p className={styles.upgradeInfo} data-testid="upgrade-info">
          {t("panels.spells.upgradeInfo", {
            points: book.spellPoints,
            level: have + 1,
            cost: have,
          })}
        </p>
      )}
      {automatic && (
        <p className={styles.upgradeInfo} data-testid="upgrade-auto">
          {t("panels.spells.autoNote")}
        </p>
      )}
      <div className={styles.actions}>
        {!automatic && (
          <Button
            variant="confirm"
            size="m"
            data-action="upgrade"
            disabled={!row.upgrade.ok}
            title={why ?? undefined}
            onClick={() => onUpgrade(row.id)}
          >
            {label}
          </Button>
        )}
        <Button
          variant="secondary"
          size="m"
          data-action="to-bar"
          disabled={have === 0}
          onClick={() => onToBar(row.id)}
        >
          {t("panels.spells.toBar")}
        </Button>
        {touch && (
          <Button
            variant="secondary"
            size="m"
            data-action="pick-slot"
            disabled={have === 0}
            onClick={() =>
              setPick({
                type: SPELL_DRAG_TYPE,
                data: String(row.id),
                peek: true,
              })
            }
          >
            {t("panels.spells.pickSlot")}
          </Button>
        )}
        {!automatic && have > 1 && (
          <Tooltip
            disabled={book.inFight === false}
            content={<HudTip title={t("panels.spells.why.inFight")} />}
          >
            <Button
              variant="ghost"
              size="m"
              data-action="downgrade"
              disabled={!canDown}
              onClick={() => onDowngrade(row.id)}
            >
              {t("panels.spells.downgrade", { level: have - 1 })}
            </Button>
          </Tooltip>
        )}
      </div>
      {have > 0 && (
        <small
          className={styles.note}
          data-blocked={(why !== null && !automatic) || undefined}
        >
          {automatic
            ? t("panels.spells.automatic")
            : (why ??
              (row.upgrade.ok && row.upgrade.cost === 1
                ? t("panels.spells.costNote.one")
                : row.upgrade.ok
                  ? t("panels.spells.costNote", { cost: row.upgrade.cost })
                  : ""))}
        </small>
      )}
      {notice != null && (
        <small
          className={styles.notice}
          data-kind={notice.kind}
          role={notice.kind === "error" ? "alert" : "status"}
        >
          {notice.text}
        </small>
      )}
    </div>
  );
}

/**
 * Panel «Hechizos» (sprint 21, T7; maqueta v9 aprobada, `<Window id="spells">`): a la izquierda la
 * lista con icono, nivel, seis marcas y los puntos de hechizo; a la derecha el detalle con los seis
 * niveles, coste, alcance, críticos y efectos, y los botones «Subir a nivel N» y «A la barra».
 * Arrastrar una fila a la barra del HUD coloca el hechizo (`SPELL_DRAG_TYPE`). Presentacional.
 */
export function SpellsPanel({
  book,
  className = "",
  detailOf,
  renderIcon,
  onUpgrade,
  onDowngrade,
  onToBar,
  onClose,
  notice,
  initialPosition = { x: 260, y: 26 },
}: SpellsPanelProps): ReactElement {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected =
    book === null
      ? null
      : (book.rows.find((r) => r.id === selectedId) ??
        book.rows.find((r) => r.level > 0) ??
        book.rows[0] ??
        null);
  return (
    <Window
      id="spells"
      title={t("panels.spells.title")}
      shortcut="S"
      width={760}
      height={600}
      initialPosition={initialPosition}
      onClose={onClose}
    >
      {book === null ? (
        <p className={styles.muted} data-state="loading">
          {t("panels.spells.loading")}
        </p>
      ) : (
        <div className={styles.layout}>
          <div className={styles.list}>
            <div
              className={styles.rows}
              role="listbox"
              aria-label={t("panels.spells.list", { class: className })}
            >
              {book.rows.length === 0 && (
                <p className={styles.muted}>{t("panels.spells.empty")}</p>
              )}
              {book.rows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  role="option"
                  className={styles.row}
                  aria-selected={row.id === selected?.id}
                  data-spell={row.id}
                  data-locked={row.level === 0 || undefined}
                  draggable={row.level > 0}
                  onClick={() => setSelectedId(row.id)}
                  onDragStart={(event) => {
                    event.dataTransfer.setData(SPELL_DRAG_TYPE, String(row.id));
                    event.dataTransfer.setData("text/plain", row.name);
                    event.dataTransfer.effectAllowed = "move";
                  }}
                >
                  <Icon row={row} size={40} renderIcon={renderIcon} />
                  <span className={styles.name}>
                    <b>{row.name}</b>
                    <small>
                      {row.level > 0
                        ? t("panels.spells.rowLevel", {
                            level: row.level,
                            ap: row.ap ?? "?",
                          })
                        : row.learnLevel === null
                          ? t("panels.spells.learnLocked")
                          : t("panels.spells.learnAt", {
                              level: row.learnLevel,
                            })}
                    </small>
                  </span>
                  <span className={styles.pips} aria-hidden="true">
                    {Array.from(
                      { length: SPELL_MAX_LEVEL },
                      (_, i) => i + 1,
                    ).map((n) => (
                      <i key={n} data-on={n <= row.level || undefined} />
                    ))}
                  </span>
                  <span className={styles.barPos}>
                    {row.barPosition === null ? "" : row.barPosition}
                  </span>
                </button>
              ))}
            </div>
            <Tooltip
              content={
                <HudTip
                  title={t("panels.spells.points")}
                  detail={t("panels.spells.pointsTip")}
                />
              }
            >
              <div className={styles.points}>
                <span>{t("panels.spells.points")}</span>
                <b data-part="spell-points">{book.spellPoints}</b>
              </div>
            </Tooltip>
          </div>
          {selected !== null && (
            <Detail
              key={selected.id}
              row={selected}
              book={book}
              detailOf={detailOf}
              renderIcon={renderIcon}
              onUpgrade={onUpgrade}
              onDowngrade={onDowngrade}
              onToBar={onToBar}
              notice={notice}
            />
          )}
        </div>
      )}
    </Window>
  );
}
