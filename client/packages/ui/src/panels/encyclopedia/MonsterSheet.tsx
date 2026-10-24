/**
 * Ficha de un monstruo del bestiario (sprint 27, T7): retrato (o inicial), nombre, grados con
 * flechas y pestañas Estadísticas / Resistencias / Drops / Localización. Los vacíos del XML
 * (`null`) se muestran como «?» (valores) o «-» (tasas), nunca como 0.
 */

import type { BestiaryMonster, LangData } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { t } from "../../i18n";
import { itemName } from "../inventory/lookup";
import type { EncyclopediaData } from "./data";
import styles from "./EncyclopediaWindow.module.css";
import { fmtRate, fmtValue } from "./format";
import { ArrowButton, Icon, Notice, Skeleton } from "./parts";
import { useAsync } from "./useAsync";

type SheetTab = "stats" | "resistances" | "drops" | "locations";
const SHEET_TABS: readonly SheetTab[] = [
  "stats",
  "resistances",
  "drops",
  "locations",
];

type Grade = BestiaryMonster["grades"][number];

export interface MonsterSheetProps {
  monsterId: number;
  data: EncyclopediaData;
  lang: LangData;
  /** Base de assets (`…/`); los retratos e iconos salen de `<base>demonis/bestiary/…`. */
  assetsBaseUrl: string;
  iconFor?: ((templateId: number) => string | null) | undefined;
  onItem: (templateId: number) => void;
}

export function MonsterSheet({
  monsterId,
  data,
  lang,
  assetsBaseUrl,
  iconFor,
  onItem,
}: MonsterSheetProps): ReactElement {
  const [state, retry] = useAsync(
    () => data.loader.loadMonster(monsterId),
    [data, monsterId],
  );
  if (state.status === "loading") {
    return (
      <div className={styles.sheet} data-testid="monster-sheet">
        <Skeleton rows={6} />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className={styles.sheet} data-testid="monster-sheet">
        <Notice
          tone="error"
          text={t("panels.encyclopedia.errorMonster")}
          onRetry={retry}
        />
      </div>
    );
  }
  return (
    <LoadedSheet
      key={monsterId}
      monster={state.value}
      lang={lang}
      assetsBaseUrl={assetsBaseUrl}
      iconFor={iconFor}
      onItem={onItem}
    />
  );
}

function Portrait({
  monster,
  assetsBaseUrl,
}: {
  monster: BestiaryMonster;
  assetsBaseUrl: string;
}): ReactElement {
  const [broken, setBroken] = useState(false);
  if (monster.portrait === null || broken) {
    return (
      <div
        className={styles.portrait}
        data-testid="portrait-fallback"
        aria-hidden="true"
      >
        <span className={styles.portraitInitial}>
          {monster.name.trim().charAt(0).toUpperCase()}
        </span>
      </div>
    );
  }
  return (
    <div className={styles.portrait}>
      <img
        className={styles.portraitImg}
        src={`${assetsBaseUrl}demonis/bestiary/${monster.portrait}`}
        alt=""
        draggable={false}
        onError={() => setBroken(true)}
      />
    </div>
  );
}

function statLabel(icon: string): string {
  const key = `panels.encyclopedia.stat.${icon}`;
  const label = t(key);
  return label === key ? icon : label;
}

function StatGrid({
  items,
  suffix,
  assetsBaseUrl,
}: {
  items: readonly { icon: string; value: number | null }[];
  suffix: string;
  assetsBaseUrl: string;
}): ReactElement {
  if (items.length === 0) {
    return <Notice text={t("panels.encyclopedia.noStats")} />;
  }
  return (
    <ul className={styles.statGrid} data-testid="stat-grid">
      {items.map((s) => (
        <li key={s.icon} className={styles.statCell}>
          <img
            className={styles.statIcon}
            src={`${assetsBaseUrl}demonis/bestiary/stats/${s.icon}.webp`}
            alt=""
            draggable={false}
          />
          <span className={styles.statText}>
            <span className={styles.statLabel}>{statLabel(s.icon)}</span>
            <span className={styles.statValue}>
              {fmtValue(s.value)}
              {s.value === null ? "" : suffix}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function DropRow({
  drop,
  lang,
  iconFor,
  onItem,
}: {
  drop: Grade["drops"][number];
  lang: LangData;
  iconFor: ((templateId: number) => string | null) | undefined;
  onItem: (templateId: number) => void;
}): ReactElement {
  return (
    <li>
      <button
        type="button"
        className={styles.dropRow}
        onClick={() => onItem(drop.id)}
      >
        <Icon src={iconFor?.(drop.id)} className={styles.dropIcon} />
        <span className={styles.dropName}>
          {drop.name || itemName(lang, drop.id)}
        </span>
        <span className={styles.dropRate}>{fmtRate(drop.rate)}</span>
        <span className={styles.dropPp}>
          {t("panels.encyclopedia.pp", { pp: drop.pp })}
        </span>
        <span className={styles.dropQty}>{drop.quantity}</span>
      </button>
    </li>
  );
}

function DropsTab({
  monster,
  grade,
  lang,
  iconFor,
  onItem,
}: {
  monster: BestiaryMonster;
  grade: Grade;
  lang: LangData;
  iconFor: ((templateId: number) => string | null) | undefined;
  onItem: (templateId: number) => void;
}): ReactElement {
  const classic = grade.drops.filter((d) => d.source === "classic");
  const smart = grade.drops.filter((d) => d.source === "smartloot");
  const ctx = monster.context;
  if (classic.length === 0 && smart.length === 0) {
    return <Notice text={t("panels.encyclopedia.noDrops")} />;
  }
  return (
    <div className={styles.drops}>
      {classic.length > 0 && (
        <section aria-label={t("panels.encyclopedia.classicDrops")}>
          <h3 className={styles.dropHead}>
            {t("panels.encyclopedia.classicDrops")}
          </h3>
          <ul className={styles.dropList}>
            {classic.map((d) => (
              <DropRow
                key={`c${d.id}`}
                drop={d}
                lang={lang}
                iconFor={iconFor}
                onItem={onItem}
              />
            ))}
          </ul>
        </section>
      )}
      {smart.length > 0 && (
        <section aria-label={t("panels.encyclopedia.smartLoot")}>
          <h3 className={styles.dropHead}>
            <span>{t("panels.encyclopedia.smartLoot")}</span>
            {ctx !== null && (
              <span className={styles.ctx} data-testid="smartloot-context">
                <span className={styles.chip}>
                  {t(
                    ctx.enabled
                      ? "panels.encyclopedia.ctxEnabled"
                      : "panels.encyclopedia.ctxDisabled",
                  )}
                </span>
                <span className={styles.chip}>
                  {t("panels.encyclopedia.ctxMultiplier", {
                    value: ctx.multiplier,
                  })}
                </span>
                <span className={styles.chip}>
                  {t("panels.encyclopedia.ctxProspecting", {
                    value: t(
                      ctx.prospecting
                        ? "panels.encyclopedia.yes"
                        : "panels.encyclopedia.no",
                    ),
                  })}
                </span>
                <span className={styles.chip}>
                  {t("panels.encyclopedia.ctxPity", { value: ctx.pity })}
                </span>
              </span>
            )}
          </h3>
          <ul className={styles.dropList}>
            {smart.map((d) => (
              <DropRow
                key={`s${d.id}`}
                drop={d}
                lang={lang}
                iconFor={iconFor}
                onItem={onItem}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function LoadedSheet({
  monster,
  lang,
  assetsBaseUrl,
  iconFor,
  onItem,
}: {
  monster: BestiaryMonster;
  lang: LangData;
  assetsBaseUrl: string;
  iconFor: ((templateId: number) => string | null) | undefined;
  onItem: (templateId: number) => void;
}): ReactElement {
  const [gradeIndex, setGradeIndex] = useState(0);
  const [tab, setTab] = useState<SheetTab>("stats");
  const grades = monster.grades;
  const grade = grades[gradeIndex];
  return (
    <div className={styles.sheet} data-testid="monster-sheet">
      <div className={styles.sheetHead}>
        <Portrait monster={monster} assetsBaseUrl={assetsBaseUrl} />
        <div className={styles.sheetTitle}>
          <h3 className={styles.monsterName}>{monster.name}</h3>
          <p className={styles.monsterLine}>
            {t("panels.encyclopedia.sheetLine", {
              type: t(`panels.encyclopedia.type.${monster.type}`),
              id: monster.id,
              gfx: monster.gfx,
            })}
          </p>
          <div className={styles.gradeRow}>
            <ArrowButton
              dir="left"
              small
              label={t("panels.encyclopedia.gradePrev")}
              disabled={gradeIndex <= 0}
              onClick={() => setGradeIndex(gradeIndex - 1)}
            />
            <span className={styles.gradeText} data-testid="grade-text">
              {t("panels.encyclopedia.grade", {
                grade: gradeIndex + 1,
                grades: Math.max(1, grades.length),
                level: fmtValue(grade?.level),
              })}
            </span>
            <ArrowButton
              dir="right"
              small
              label={t("panels.encyclopedia.gradeNext")}
              disabled={gradeIndex >= grades.length - 1}
              onClick={() => setGradeIndex(gradeIndex + 1)}
            />
          </div>
        </div>
      </div>
      <div
        className={styles.sheetTabs}
        role="tablist"
        aria-label={monster.name}
      >
        {SHEET_TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`sheet-tab-${id}`}
            aria-selected={tab === id}
            aria-controls="sheet-panel"
            className={styles.sheetTab}
            onClick={() => setTab(id)}
          >
            {t(`panels.encyclopedia.sheet.${id}`)}
          </button>
        ))}
      </div>
      <div
        id="sheet-panel"
        role="tabpanel"
        aria-labelledby={`sheet-tab-${tab}`}
        className={styles.sheetBody}
      >
        {tab === "locations" ? (
          monster.locations.length === 0 ? (
            <Notice text={t("panels.encyclopedia.noLocations")} />
          ) : (
            <ul className={styles.locList}>
              {monster.locations.map((l) => (
                <li key={`${l.kind}:${l.name}`} className={styles.locRow}>
                  <span className={styles.locKind}>
                    {t(
                      l.kind === "region"
                        ? "panels.encyclopedia.locRegion"
                        : "panels.encyclopedia.locZone",
                    )}
                  </span>
                  <span>{l.name}</span>
                </li>
              ))}
            </ul>
          )
        ) : grade === undefined ? (
          <Notice text={t("panels.encyclopedia.noStats")} />
        ) : tab === "stats" ? (
          <StatGrid
            items={grade.stats}
            suffix=""
            assetsBaseUrl={assetsBaseUrl}
          />
        ) : tab === "resistances" ? (
          <StatGrid
            items={grade.resistances}
            suffix=" %"
            assetsBaseUrl={assetsBaseUrl}
          />
        ) : (
          <DropsTab
            monster={monster}
            grade={grade}
            lang={lang}
            iconFor={iconFor}
            onItem={onItem}
          />
        )}
      </div>
    </div>
  );
}
