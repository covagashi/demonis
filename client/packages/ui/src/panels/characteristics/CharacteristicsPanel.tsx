import {
  type CharacteristicRow,
  type CharacterSheet,
  PRESTIGE_LEVEL,
  previewBoost,
} from "@dc/game-core";
import { type ReactElement, type ReactNode, useState } from "react";
import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { NumberInput } from "../../components/NumberInput";
import { Tabs } from "../../components/Tabs";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { formatNumber, toRoman } from "../../format";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import styles from "./CharacteristicsPanel.module.css";
import {
  ApIcon,
  CrownIcon,
  HpIcon,
  InitiativeIcon,
  MpIcon,
  RangeIcon,
  SearchIcon,
} from "./icons";

/** Máximo de puntos que acepta el selector numérico (`Shift` + clic). */
export const BOOST_MULTI_MAX = 10_000;

export interface CharacteristicsPanelProps {
  /** Ficha del personaje activo; `null` mientras no ha llegado `As` (estado «cargando»). */
  sheet: CharacterSheet | null;
  /** Retrato (62 de lado, redondo); sin él, un círculo vacío. */
  portrait?: ReactNode;
  /** `AB<stat>|<puntos>`: se llama con el id de característica (10 a 15) y los puntos. */
  onBoost: (statId: number, points: number) => void;
  onClose: () => void;
  /**
   * Prestigio (sprint 28, T7): XP del rango (`ZPR|S`) para el tooltip de la barra en modo
   * Prestigio y para decidir si se ve la corona (nivel 200 o `rank > 0`).
   */
  prestige?: { rank: number; xp: number; needed: number } | null;
  /** Abre la ventana Prestigio; sin él no hay corona. */
  onOpenPrestige?: () => void;
  /**
   * Reinicio gratuito de Demonis (sprint 47, H47): `Apk` conserva los pergaminos, `Apc` también los
   * reinicia (`game/GameClient.java:1836-1866`). Sin ella no salen los botones.
   */
  onResetStats?: (keepScrolls: boolean) => void;
  /** Aviso en rojo bajo el capital (por ejemplo, una intención rechazada). */
  error?: string | null;
  initialPosition?: { x: number; y: number };
}

const STAT_COLOR: Readonly<Record<number, string>> = {
  10: "var(--c-stat-str)",
  11: "var(--c-stat-vit)",
  12: "var(--c-stat-wis)",
  13: "var(--c-stat-cha)",
  14: "var(--c-stat-agi)",
  15: "var(--c-stat-int)",
};

/** Resistencias por elemento: `[clave de texto, % , fija, % JcJ, fija JcJ]` (bloques de `As`). */
const ELEMENTS = [
  {
    key: "neutral",
    percent: 214,
    fixed: 244,
    percentPvp: 254,
    fixedPvp: 264,
    color: "var(--c-elem-neutral)",
  },
  {
    key: "earth",
    percent: 210,
    fixed: 240,
    percentPvp: 250,
    fixedPvp: 260,
    color: "var(--c-stat-str)",
  },
  {
    key: "fire",
    percent: 213,
    fixed: 243,
    percentPvp: 253,
    fixedPvp: 263,
    color: "var(--c-stat-vit)",
  },
  {
    key: "water",
    percent: 211,
    fixed: 241,
    percentPvp: 251,
    fixedPvp: 261,
    color: "var(--c-stat-cha)",
  },
  {
    key: "air",
    percent: 212,
    fixed: 242,
    percentPvp: 252,
    fixedPvp: 262,
    color: "var(--c-stat-agi)",
  },
] as const;

/** Daños y otros bonus que se listan si no valen cero. */
const OTHER_EFFECTS = [
  112, 142, 165, 138, 178, 225, 226, 220, 115, 122, 160, 161, 182,
] as const;

const sign = (n: number): string => (n > 0 ? `+${n}` : String(n));

function Cell({
  icon,
  label,
  value,
  tip,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  tip: string;
}): ReactElement {
  return (
    <Tooltip content={<HudTip title={label} detail={tip} />}>
      <div className={styles.cell}>
        {icon}
        <span>{label}</span>
        <b>{value}</b>
      </div>
    </Tooltip>
  );
}

interface StatRowProps {
  row: CharacteristicRow;
  sheet: CharacterSheet;
  open: boolean;
  onPlus: (shift: boolean) => void;
  onClosePanel: () => void;
  onApply: (points: number) => void;
}

function MultiBoost({
  row,
  sheet,
  onCancel,
  onApply,
}: {
  row: CharacteristicRow;
  sheet: CharacterSheet;
  onCancel: () => void;
  onApply: (points: number) => void;
}): ReactElement {
  const [points, setPoints] = useState(1);
  const name = t(`panels.character.stat.${row.statId}`);
  const preview =
    row.tiers === null
      ? null
      : previewBoost(row.tiers, row.base, points, sheet.capital);
  const canApply =
    preview === null ? sheet.capital > 0 : preview.pointsGained > 0;
  return (
    <div className={styles.multi} data-part="multi-boost">
      <NumberInput
        label={t("panels.character.multi.points", { name })}
        value={points}
        min={1}
        max={BOOST_MULTI_MAX}
        onValueChange={(next) => setPoints(next === null ? 1 : next)}
      />
      <p
        className={styles.preview}
        data-part="boost-preview"
        aria-live="polite"
      >
        {preview === null
          ? t("panels.character.multi.noPreview")
          : t("panels.character.multi.preview", {
              spent: formatNumber(preview.capitalSpent),
              gained: formatNumber(preview.pointsGained),
            })}
      </p>
      <div className={styles.multiActions}>
        <button
          type="button"
          className={styles.apply}
          disabled={!canApply}
          onClick={() => onApply(points)}
        >
          {t("panels.character.multi.apply")}
        </button>
        <button type="button" className={styles.cancel} onClick={onCancel}>
          {t("panels.character.multi.cancel")}
        </button>
      </div>
    </div>
  );
}

function StatRow({
  row,
  sheet,
  open,
  onPlus,
  onClosePanel,
  onApply,
}: StatRowProps): ReactElement {
  const name = t(`panels.character.stat.${row.statId}`);
  const blocked = sheet.inFight
    ? t("panels.character.boostInFight")
    : sheet.capital <= 0 ||
        (row.nextCost !== null && row.nextCost > sheet.capital)
      ? t("panels.character.boostNoCapital")
      : null;
  const label =
    row.nextCost === null
      ? t("panels.character.boostUnknown", { name })
      : t("panels.character.boost", { name, cost: row.nextCost });
  return (
    <>
      <Tooltip
        content={
          <>
            <HudTip
              title={t("panels.character.statTip", { name, base: row.base })}
              detail={
                row.nextCost === null
                  ? t("panels.character.costUnknown")
                  : t("panels.character.cost", { cost: row.nextCost })
              }
            />
            <small style={{ display: "block" }}>
              {t("panels.character.statParts", {
                equipment: sign(row.equipment),
                gifts: sign(row.gifts),
                buff: sign(row.buff),
              })}
            </small>
          </>
        }
      >
        <div className={styles.row} data-stat={row.statId}>
          <i style={{ background: STAT_COLOR[row.statId] ?? "transparent" }} />
          <span>{name}</span>
          <em className={styles.total}>{formatNumber(row.total)}</em>
          <span
            className={styles.bonus}
            data-negative={row.bonus < 0 || undefined}
          >
            {row.bonus === 0 ? "" : sign(row.bonus)}
          </span>
          <button
            type="button"
            className={styles.plus}
            aria-label={label}
            aria-disabled={blocked !== null || undefined}
            title={blocked ?? t("panels.character.shiftHint")}
            onClick={(event) => {
              if (blocked !== null) return;
              onPlus(event.shiftKey);
            }}
          >
            +
          </button>
        </div>
      </Tooltip>
      {open && (
        <MultiBoost
          row={row}
          sheet={sheet}
          onCancel={onClosePanel}
          onApply={onApply}
        />
      )}
    </>
  );
}

function ResistancesTab({ sheet }: { sheet: CharacterSheet }): ReactElement {
  const value = (id: number): number => sheet.effects[id]?.total ?? 0;
  const others = OTHER_EFFECTS.filter((id) => value(id) !== 0);
  // Convención Demonis (D §3.18): resistencia positiva en rojo y negativa en verde.
  const tone = (n: number): string | undefined =>
    n > 0 ? "positive" : n < 0 ? "negative" : undefined;
  return (
    <div className={styles.resistances}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>{t("panels.character.res.element")}</th>
            <th>{t("panels.character.res.percent")}</th>
            <th>{t("panels.character.res.fixed")}</th>
            <th>{t("panels.character.res.percentPvp")}</th>
            <th>{t("panels.character.res.fixedPvp")}</th>
          </tr>
        </thead>
        <tbody>
          {ELEMENTS.map((el) => (
            <tr key={el.key}>
              <td>
                <i style={{ background: el.color }} />
                {t(`panels.character.res.${el.key}`)}
              </td>
              {[el.percent, el.fixed, el.percentPvp, el.fixedPvp].map(
                (id, i) => (
                  <td key={id} data-tone={tone(value(id))}>
                    {value(id)}
                    {i % 2 === 0 ? " %" : ""}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <h3 className={styles.subtitle}>{t("panels.character.other")}</h3>
      {others.length === 0 ? (
        <p className={styles.muted}>{t("panels.character.other.none")}</p>
      ) : (
        <ul className={styles.other}>
          {others.map((id) => (
            <li key={id}>
              <span>{t(`panels.character.fx.${id}`)}</span>
              <b>{sign(value(id))}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Panel «Ficha» (sprint 21, T7; maqueta v9 aprobada, `<Window id="characteristics">`): cabecera con
 * retrato y experiencia, pestañas «Características» y «Resistencias», seis características con su
 * botón `+` (clic = 1 punto; `Shift` + clic abre el selector numérico con la vista previa del
 * coste) y el capital por repartir. Presentacional: los datos son una `CharacterSheet`.
 */
export function CharacteristicsPanel({
  sheet,
  portrait,
  onBoost,
  onClose,
  error,
  prestige = null,
  onOpenPrestige,
  onResetStats,
  initialPosition = { x: 8, y: 16 },
}: CharacteristicsPanelProps): ReactElement {
  const [editing, setEditing] = useState<number | null>(null);
  const [tab, setTab] = useState("characteristics");
  const [reset, setReset] = useState<boolean | null>(null);
  const prestigeBar = sheet?.xp.mode === "prestige" && sheet.xp.rank !== null;
  const prestigeTip =
    sheet === null || !prestigeBar
      ? ""
      : t("panels.character.xpPrestige", {
          rank: toRoman(sheet.xp.rank ?? 0),
          xp: formatNumber(prestige?.xp ?? sheet.xp.current),
          max: formatNumber(prestige?.needed ?? sheet.xp.max),
        });
  const showCrown =
    onOpenPrestige !== undefined &&
    sheet !== null &&
    (sheet.level >= PRESTIGE_LEVEL || (prestige?.rank ?? 0) > 0);
  return (
    <Window
      id="characteristics"
      title={t("panels.character.title")}
      shortcut="C"
      width={372}
      height={596}
      initialPosition={initialPosition}
      onClose={onClose}
    >
      {sheet === null ? (
        <p className={styles.muted} data-state="loading">
          {t("panels.character.loading")}
        </p>
      ) : (
        <div className={styles.root}>
          <div className={styles.head}>
            <div className={styles.portrait}>{portrait}</div>
            <div className={styles.who}>
              <b>{sheet.name}</b>
              <span>
                {t("panels.character.sub", {
                  class: sheet.className,
                  level: sheet.level,
                  alignment: t(
                    `panels.character.alignment.${sheet.alignmentId}`,
                  ),
                })}
              </span>
              {sheet.alignmentId !== 0 && (
                <small data-testid="character-alignment">
                  {t("panels.character.alignmentDetail", {
                    grade: sheet.alignmentGrade,
                    honor: sheet.honor,
                    dishonor: sheet.dishonor,
                  })}
                </small>
              )}
              <Tooltip
                content={
                  prestigeBar ? (
                    <HudTip title={prestigeTip} />
                  ) : (
                    <HudTip
                      title={t("panels.character.xp")}
                      detail={`${formatNumber(sheet.xp.current)} / ${formatNumber(sheet.xp.max)}`}
                    />
                  )
                }
              >
                <div
                  className={styles.xp}
                  role="img"
                  data-mode={prestigeBar ? "prestige" : "level"}
                  aria-label={
                    prestigeBar
                      ? prestigeTip
                      : t("panels.character.xpPercent", {
                          percent: Math.round(sheet.xp.progress * 100),
                        })
                  }
                >
                  <i style={{ width: `${sheet.xp.progress * 100}%` }} />
                </div>
              </Tooltip>
            </div>
            {showCrown && (
              <Tooltip
                content={<HudTip title={t("panels.character.prestige")} />}
              >
                <button
                  type="button"
                  className={styles.crown}
                  data-part="prestige-crown"
                  aria-label={t("panels.character.prestige")}
                  onClick={onOpenPrestige}
                >
                  <CrownIcon />
                </button>
              </Tooltip>
            )}
          </div>
          <Tabs
            value={tab}
            onValueChange={setTab}
            items={[
              {
                value: "characteristics",
                label: t("panels.character.tab.characteristics"),
                content: (
                  <>
                    <div className={styles.grid}>
                      <Cell
                        icon={<HpIcon />}
                        label={t("panels.character.hp")}
                        value={formatNumber(sheet.hp.max)}
                        tip={t("panels.character.hpTip", {
                          current: formatNumber(sheet.hp.current),
                          max: formatNumber(sheet.hp.max),
                        })}
                      />
                      <Cell
                        icon={<InitiativeIcon />}
                        label={t("panels.character.initiative")}
                        value={formatNumber(sheet.initiative)}
                        tip={t("panels.character.initiativeTip")}
                      />
                      <Cell
                        icon={<ApIcon />}
                        label={t("panels.character.ap")}
                        value={String(sheet.ap)}
                        tip={t("panels.character.apTip")}
                      />
                      <Cell
                        icon={<SearchIcon />}
                        label={t("panels.character.prospecting")}
                        value={String(sheet.prospecting)}
                        tip={t("panels.character.prospectingTip")}
                      />
                      <Cell
                        icon={<MpIcon />}
                        label={t("panels.character.mp")}
                        value={String(sheet.mp)}
                        tip={t("panels.character.mpTip")}
                      />
                      <Cell
                        icon={<RangeIcon />}
                        label={t("panels.character.range")}
                        value={sign(sheet.range)}
                        tip={t("panels.character.rangeTip")}
                      />
                    </div>
                    <div className={styles.stats}>
                      {sheet.rows.map((row) => (
                        <StatRow
                          key={row.statId}
                          row={row}
                          sheet={sheet}
                          open={editing === row.statId}
                          onPlus={(shift) => {
                            if (shift) {
                              setEditing(
                                editing === row.statId ? null : row.statId,
                              );
                            } else {
                              setEditing(null);
                              onBoost(row.statId, 1);
                            }
                          }}
                          onClosePanel={() => setEditing(null)}
                          onApply={(points) => {
                            setEditing(null);
                            onBoost(row.statId, points);
                          }}
                        />
                      ))}
                    </div>
                    <div className={styles.capital}>
                      <span>{t("panels.character.capital")}</span>
                      <b data-part="capital">{formatNumber(sheet.capital)}</b>
                    </div>
                    {error != null && (
                      <p className={styles.error} role="alert">
                        {error}
                      </p>
                    )}
                    {onResetStats !== undefined && (
                      <div className={styles.capital} data-part="reset">
                        <Button
                          size="s"
                          disabled={sheet.inFight}
                          onClick={() => setReset(true)}
                        >
                          {t("panels.character.reset.keep")}
                        </Button>
                        <Button
                          size="s"
                          variant="danger"
                          disabled={sheet.inFight}
                          onClick={() => setReset(false)}
                        >
                          {t("panels.character.reset.all")}
                        </Button>
                      </div>
                    )}
                    {reset !== null && onResetStats !== undefined && (
                      <Dialog
                        open
                        title={t("panels.character.reset.title")}
                        description={t(
                          reset
                            ? "panels.character.reset.keepText"
                            : "panels.character.reset.allText",
                        )}
                        confirmLabel={t("panels.character.reset.confirm")}
                        tone="danger"
                        onConfirm={() => {
                          onResetStats(reset);
                          setReset(null);
                        }}
                        onCancel={() => setReset(null)}
                      />
                    )}
                  </>
                ),
              },
              {
                value: "resistances",
                label: t("panels.character.tab.resistances"),
                content: <ResistancesTab sheet={sheet} />,
              },
            ]}
          />
        </div>
      )}
    </Window>
  );
}
