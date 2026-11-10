import {
  type HarvestRow,
  JOBS_PER_PAGE,
  type JobCard,
  type JobDetail,
  type JobsOverview,
  type RecipeRow,
  type RecipeSkill,
} from "@dc/game-core";
import { type ReactElement, type ReactNode, useMemo, useState } from "react";

import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { NumberInput } from "../../components/NumberInput";
import { Tabs } from "../../components/Tabs";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import styles from "./JobsPanel.module.css";

/** Opciones de artesano público tal como las manda la intención `setJobOptions`. */
export interface JobOptionsValue {
  jobId: number;
  cheap: boolean;
  freeOnFail: boolean;
  noResource: boolean;
  publicSlots: number;
}

export interface JobsPanelProps {
  /** Oficios del personaje; `null` mientras no hay personaje (estado «cargando»). */
  overview: JobsOverview | null;
  /** Ficha de un oficio (`selectJobDetail`). */
  detailOf: (jobId: number) => JobDetail | null;
  /** Medallón del oficio (`lang.jobs.J[id].g`) a `size` de lado. */
  renderMedallion?: ((gfx: number, size: number) => ReactNode) | undefined;
  /** Icono de un objeto (recurso, receta o ingrediente) a `size` de lado. */
  renderItemIcon?: ((itemId: number, size: number) => ReactNode) | undefined;
  /** `JO`: guarda las opciones de artesano público. */
  onSaveOptions: (value: JobOptionsValue) => void;
  onClose: () => void;
  /** Hay un combate en curso: las opciones no se guardan. */
  inFight?: boolean;
  /**
   * Modo público (`EW+`/`EW-`, sprint 48 H39; AS2 `JobOptionsViewer.as`): estado y conmutador. Sin
   * él la fila no sale.
   */
  publicMode?: PublicModeControl | undefined;
  /** Aviso bajo el botón «Guardar». */
  notice?: { kind: "info" | "error"; text: string } | null | undefined;
  /** Oficios por página en cada grupo (8 por la regla del sprint). */
  perPage?: number;
  initialPosition?: { x: number; y: number };
}

export interface PublicModeControl {
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
}

const GROUP_SLOTS = 3;
const RECIPE_LIMIT = 120;

function Medallion({
  gfx,
  size,
  name,
  render,
}: {
  gfx: number | null;
  size: number;
  name: string;
  render: JobsPanelProps["renderMedallion"];
}): ReactElement {
  return (
    <span
      className={styles.medallion}
      style={{
        width: `calc(${size} * var(--u))`,
        height: `calc(${size} * var(--u))`,
      }}
    >
      {gfx !== null && render !== undefined ? (
        render(gfx, size)
      ) : (
        <span className={styles.initial} aria-hidden="true">
          {name.charAt(0)}
        </span>
      )}
    </span>
  );
}

function ItemIcon({
  itemId,
  size,
  render,
}: {
  itemId: number | null;
  size: number;
  render: JobsPanelProps["renderItemIcon"];
}): ReactElement {
  return (
    <span
      className={styles.itemIcon}
      style={{
        width: `calc(${size} * var(--u))`,
        height: `calc(${size} * var(--u))`,
      }}
    >
      {itemId !== null && render?.(itemId, size - 6)}
    </span>
  );
}

function JobCardButton({
  card,
  selected,
  onSelect,
  renderMedallion,
}: {
  card: JobCard;
  selected: boolean;
  onSelect: () => void;
  renderMedallion: JobsPanelProps["renderMedallion"];
}): ReactElement {
  return (
    <button
      type="button"
      className={styles.card}
      aria-pressed={selected}
      data-job={card.jobId}
      onClick={onSelect}
    >
      <Medallion
        gfx={card.gfx}
        size={34}
        name={card.name}
        render={renderMedallion}
      />
      <span className={styles.cardText}>
        <b title={card.name}>{card.name}</b>
        <small>{t("panels.jobs.level", { level: card.level })}</small>
        <i className={styles.miniBar}>
          <i style={{ width: `${card.progress}%` }} />
        </i>
      </span>
    </button>
  );
}

function EmptyCard(): ReactElement {
  return (
    <div className={`${styles.card} ${styles.emptyCard}`} data-empty>
      <i className={styles.emptyDot} aria-hidden="true" />
      <span className={styles.cardText}>
        <b>{t("panels.jobs.freeSlot")}</b>
        <small>{t("panels.jobs.freeSlotHint")}</small>
      </span>
    </div>
  );
}

/** Grupo de tarjetas (oficios o especializaciones) con paginación de `perPage`. */
function CardGroup({
  title,
  testId,
  cards,
  selectedId,
  perPage,
  onSelect,
  renderMedallion,
}: {
  title: string;
  testId: string;
  cards: readonly JobCard[];
  selectedId: number | null;
  perPage: number;
  onSelect: (jobId: number) => void;
  renderMedallion: JobsPanelProps["renderMedallion"];
}): ReactElement {
  const [requested, setRequested] = useState(0);
  const pageCount = Math.max(1, Math.ceil(cards.length / perPage));
  const page = Math.min(requested, pageCount - 1);
  const shown = cards.slice(page * perPage, (page + 1) * perPage);
  const blanks = Math.max(0, GROUP_SLOTS - shown.length);
  return (
    <div className={styles.group} data-group={testId}>
      <h5>
        {title}{" "}
        <small>
          {cards.length <= GROUP_SLOTS
            ? t("panels.jobs.count", { count: cards.length })
            : t("panels.jobs.countMany", { count: cards.length })}
        </small>
        {pageCount > 1 && (
          <span className={styles.pager}>
            <button
              type="button"
              aria-label={t("panels.jobs.prev")}
              disabled={page === 0}
              onClick={() => setRequested(page - 1)}
            >
              ‹
            </button>
            <span aria-live="polite" data-part="page">
              {t("panels.jobs.pageOf", { page: page + 1, count: pageCount })}
            </span>
            <button
              type="button"
              aria-label={t("panels.jobs.next")}
              disabled={page >= pageCount - 1}
              onClick={() => setRequested(page + 1)}
            >
              ›
            </button>
          </span>
        )}
      </h5>
      <div className={styles.cards}>
        {shown.map((card) => (
          <JobCardButton
            key={card.jobId}
            card={card}
            selected={card.jobId === selectedId}
            onSelect={() => onSelect(card.jobId)}
            renderMedallion={renderMedallion}
          />
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: huecos vacíos sin identidad
          <EmptyCard key={i} />
        ))}
      </div>
    </div>
  );
}

function Harvest({
  rows,
  renderItemIcon,
}: {
  rows: readonly HarvestRow[];
  renderItemIcon: JobsPanelProps["renderItemIcon"];
}): ReactElement {
  if (rows.length === 0) {
    return <p className={styles.muted}>{t("panels.jobs.harvest.empty")}</p>;
  }
  return (
    <div className={styles.harvest}>
      {rows.map((row) => (
        <div className={styles.harvestRow} key={row.skillId}>
          <ItemIcon itemId={row.resourceId} size={34} render={renderItemIcon} />
          <span className={styles.name}>
            <b>{row.objectName}</b>
            <small>
              {row.resourceName === row.objectName
                ? t("panels.jobs.harvest.resource")
                : t("panels.jobs.harvest.gives", { name: row.resourceName })}
            </small>
          </span>
          <span className={styles.kv}>
            <em>{t("panels.jobs.harvest.level")}</em>
            {row.level}
          </span>
          <span className={styles.kv}>
            <em>{t("panels.jobs.harvest.amount")}</em>
            {t("panels.jobs.harvest.range", { min: row.min, max: row.max })}
          </span>
          <span className={styles.kv}>
            <em>{t("panels.jobs.harvest.time")}</em>
            {t("panels.jobs.harvest.seconds", {
              seconds: row.seconds.toLocaleString("es", {
                maximumFractionDigits: 1,
              }),
            })}
          </span>
          <span className={styles.kv}>
            <em>{t("panels.jobs.harvest.xp")}</em>
            {row.xp === null ? "?" : row.xp.toLocaleString("es")}
          </span>
        </div>
      ))}
    </div>
  );
}

function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function Recipes({
  skills,
  slots,
  renderItemIcon,
}: {
  skills: readonly RecipeSkill[];
  slots: number;
  renderItemIcon: JobsPanelProps["renderItemIcon"];
}): ReactElement {
  const [skillId, setSkillId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [onlyFit, setOnlyFit] = useState(true);
  const skill = skills.find((s) => s.skillId === skillId) ?? skills[0];
  const needle = normalize(query.trim());
  const rows = useMemo(() => {
    if (skill === undefined) return [];
    return skill.recipes.filter(
      (r) =>
        (!onlyFit || r.fits) &&
        (needle === "" ||
          normalize(r.name).includes(needle) ||
          r.ingredients.some((i) => normalize(i.name).includes(needle))),
    );
  }, [skill, onlyFit, needle]);
  if (skill === undefined) return <p className={styles.muted} />;
  const shown = rows.slice(0, RECIPE_LIMIT);
  return (
    <div className={styles.recipes}>
      <div className={styles.tool}>
        {skills.length > 1 ? (
          <fieldset
            className={styles.segmented}
            aria-label={t("panels.jobs.recipes.skill")}
          >
            {skills.map((s) => (
              <button
                key={s.skillId}
                type="button"
                aria-pressed={s.skillId === skill.skillId}
                onClick={() => setSkillId(s.skillId)}
              >
                {s.name}
              </button>
            ))}
          </fieldset>
        ) : (
          <span className={styles.skillName}>
            {skill.name}{" "}
            {skill.workshop !== "" && (
              <small>
                {t("panels.jobs.recipes.in", { workshop: skill.workshop })}
              </small>
            )}
          </span>
        )}
        <input
          type="search"
          className={styles.search}
          placeholder={t("panels.jobs.recipes.search")}
          aria-label={t("panels.jobs.recipes.search")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Checkbox
          label={t("panels.jobs.recipes.only", { count: slots })}
          checked={onlyFit}
          onCheckedChange={setOnlyFit}
        />
      </div>
      <div className={styles.list}>
        <ul className={styles.recipeList}>
          {shown.map((recipe) => (
            <li
              key={recipe.itemId}
              className={styles.recipeRow}
              data-locked={!recipe.fits || undefined}
              data-recipe={recipe.itemId}
            >
              <ItemIcon
                itemId={recipe.itemId}
                size={40}
                render={renderItemIcon}
              />
              <span className={styles.name}>
                <b>{recipe.name}</b>
                <small>
                  {t("panels.jobs.recipes.item", { level: recipe.level })}
                </small>
              </span>
              <span className={styles.ingredients}>
                {recipe.ingredients.map((ing) => (
                  <Tooltip
                    key={ing.itemId}
                    content={
                      <HudTip
                        title={ing.name}
                        detail={t("panels.jobs.recipes.have", {
                          have: formatNumber(ing.have),
                          need: ing.need,
                        })}
                      />
                    }
                  >
                    <span
                      className={styles.ingredient}
                      data-missing={ing.have < ing.need || undefined}
                      data-ingredient={ing.itemId}
                    >
                      <ItemIcon
                        itemId={ing.itemId}
                        size={28}
                        render={renderItemIcon}
                      />
                      <b>{ing.need}</b>
                    </span>
                  </Tooltip>
                ))}
              </span>
              <span className={styles.go}>
                {recipe.fits ? (
                  <>
                    <small>
                      {t("panels.jobs.recipes.cases", {
                        cases: recipe.cases,
                        xp: recipe.xp,
                      })}
                    </small>
                  </>
                ) : (
                  <small className={styles.need}>
                    {t("panels.jobs.recipes.needLevel", {
                      level: recipe.needLevel,
                    })}
                  </small>
                )}
              </span>
            </li>
          ))}
        </ul>
        {rows.length === 0 && (
          <p className={styles.muted}>{t("panels.jobs.recipes.none")}</p>
        )}
        {rows.length > shown.length && (
          <p className={styles.muted}>
            {t("panels.jobs.recipes.more", {
              shown: shown.length,
              total: rows.length,
            })}
          </p>
        )}
      </div>
    </div>
  );
}

function PublicOptions({
  detail,
  inFight,
  notice,
  onSave,
  publicMode,
}: {
  detail: JobDetail;
  inFight: boolean;
  notice: JobsPanelProps["notice"];
  onSave: (value: JobOptionsValue) => void;
  publicMode: PublicModeControl | undefined;
}): ReactElement {
  const [cheap, setCheap] = useState(detail.options.cheap);
  const [freeOnFail, setFreeOnFail] = useState(detail.options.freeOnFail);
  const [noResource, setNoResource] = useState(detail.options.noResource);
  const [slots, setSlots] = useState(
    Math.min(detail.publicSlots, detail.slots),
  );
  return (
    <section
      className={styles.options}
      aria-label={t("panels.jobs.options.title")}
    >
      <h5>{t("panels.jobs.options.title")}</h5>
      {publicMode !== undefined && (
        <div className={styles.publicMode}>
          <span data-on={publicMode.enabled || undefined}>
            {t("panels.jobs.publicMode.label", {
              state: t(
                publicMode.enabled
                  ? "panels.jobs.publicMode.active"
                  : "panels.jobs.publicMode.inactive",
              ),
            })}
          </span>
          <Button
            size="s"
            variant={publicMode.enabled ? "secondary" : "confirm"}
            disabled={inFight}
            title={t(
              publicMode.enabled
                ? "panels.jobs.publicMode.disableHint"
                : "panels.jobs.publicMode.enableHint",
            )}
            onClick={() => publicMode.onToggle(!publicMode.enabled)}
          >
            {t(
              publicMode.enabled
                ? "panels.jobs.publicMode.disable"
                : "panels.jobs.publicMode.enable",
            )}
          </Button>
        </div>
      )}
      <div className={styles.optionRow}>
        <Checkbox
          label={t("panels.jobs.options.cheap")}
          checked={cheap}
          onCheckedChange={setCheap}
        />
        <Checkbox
          label={t("panels.jobs.options.freeOnFail")}
          checked={freeOnFail}
          onCheckedChange={setFreeOnFail}
        />
        <Checkbox
          label={t("panels.jobs.options.noResource")}
          checked={noResource}
          onCheckedChange={setNoResource}
        />
        <NumberInput
          label={t("panels.jobs.options.slots")}
          min={0}
          max={detail.slots}
          value={slots}
          onValueChange={(value) => setSlots(value ?? 0)}
        />
        <Button
          size="s"
          variant="confirm"
          disabled={inFight}
          onClick={() =>
            onSave({
              jobId: detail.jobId,
              cheap,
              freeOnFail,
              noResource,
              publicSlots: slots,
            })
          }
        >
          {t("panels.jobs.options.save")}
        </Button>
      </div>
      {(inFight || notice) && (
        <p
          className={styles.notice}
          data-kind={inFight ? "error" : notice?.kind}
          role={notice?.kind === "error" || inFight ? "alert" : "status"}
        >
          {inFight ? t("panels.jobs.options.inFight") : notice?.text}
        </p>
      )}
    </section>
  );
}

function Skills({
  detail,
  inFight,
  notice,
  onSave,
  publicMode,
}: {
  detail: JobDetail;
  inFight: boolean;
  notice: JobsPanelProps["notice"];
  onSave: (value: JobOptionsValue) => void;
  publicMode: PublicModeControl | undefined;
}): ReactElement {
  const hasCraft = detail.recipeSkills.length > 0;
  return (
    <div className={styles.skills}>
      <ul className={styles.skillList}>
        {detail.skills.map((s) => {
          const chance = detail.recipeSkills.find(
            (r) => r.skillId === s.skillId,
          )?.chance;
          return (
            <li key={s.skillId}>
              <b>{s.name}</b>
              <small>
                {s.kind === "harvest"
                  ? t("panels.jobs.skills.harvest", { workshop: s.workshop })
                  : t("panels.jobs.skills.craft", { workshop: s.workshop })}
                {chance !== undefined &&
                  ` · ${t("panels.jobs.skills.chance", { chance })}`}
              </small>
            </li>
          );
        })}
      </ul>
      <p className={styles.note}>{t("panels.jobs.skills.note")}</p>
      {hasCraft && (
        <PublicOptions
          key={detail.jobId}
          detail={detail}
          inFight={inFight}
          notice={notice}
          onSave={onSave}
          publicMode={publicMode}
        />
      )}
    </div>
  );
}

function Sheet({
  detail,
  inFight,
  notice,
  renderMedallion,
  renderItemIcon,
  onSaveOptions,
  publicMode,
}: {
  detail: JobDetail;
  inFight: boolean;
  notice: JobsPanelProps["notice"];
  renderMedallion: JobsPanelProps["renderMedallion"];
  renderItemIcon: JobsPanelProps["renderItemIcon"];
  onSaveOptions: (value: JobOptionsValue) => void;
  publicMode: PublicModeControl | undefined;
}): ReactElement {
  const [tab, setTab] = useState<string | null>(null);
  const hasHarvest = detail.harvest.length > 0;
  const hasRecipes = detail.recipeSkills.length > 0;
  const items = [
    ...(hasHarvest
      ? [
          {
            value: "harvest",
            label: (
              <>
                {t("panels.jobs.tab.harvest")}{" "}
                <small>{detail.harvest.length}</small>
              </>
            ),
            content: (
              <Harvest rows={detail.harvest} renderItemIcon={renderItemIcon} />
            ),
          },
        ]
      : []),
    ...(hasRecipes
      ? [
          {
            value: "recipes",
            label: (
              <>
                {t("panels.jobs.tab.recipes")}{" "}
                <small>{detail.recipeCount}</small>
              </>
            ),
            content: (
              <Recipes
                key={detail.jobId}
                skills={detail.recipeSkills}
                slots={detail.slots}
                renderItemIcon={renderItemIcon}
              />
            ),
          },
        ]
      : []),
    {
      value: "skills",
      label: t("panels.jobs.tab.skills"),
      content: (
        <Skills
          detail={detail}
          inFight={inFight}
          notice={notice}
          onSave={onSaveOptions}
          publicMode={publicMode}
        />
      ),
    },
  ];
  const value = items.some((i) => i.value === tab)
    ? (tab as string)
    : (items[0]?.value ?? "skills");
  const xp = detail.xp;
  return (
    <>
      <div className={styles.top}>
        <Medallion
          gfx={detail.gfx}
          size={64}
          name={detail.name}
          render={renderMedallion}
        />
        <div className={styles.who}>
          <h4>
            {detail.name}{" "}
            <span>{t("panels.jobs.levelLower", { level: detail.level })}</span>
          </h4>
          <div
            className={styles.xp}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={detail.progress}
            aria-label={t("panels.jobs.level", { level: detail.level })}
          >
            <i style={{ width: `${detail.progress}%` }} />
            <span>
              {xp === null
                ? t("panels.jobs.maxLevel")
                : t("panels.jobs.xp", {
                    current: formatNumber(xp.current),
                    next: formatNumber(xp.next),
                  })}
            </span>
          </div>
          <div className={styles.chips}>
            {hasRecipes && (
              <>
                <span className={styles.chip}>
                  {t("panels.jobs.slotsChip", { count: detail.slots })}
                </span>
                <span className={styles.chip}>
                  {t("panels.jobs.rateChip", { rate: detail.xpRate })}
                </span>
              </>
            )}
            {detail.specOf !== null && (
              <span className={styles.chip}>
                {t("panels.jobs.specOf", { job: detail.specOf })}
              </span>
            )}
          </div>
        </div>
      </div>
      <Tabs
        key={detail.jobId}
        className={styles.tabs ?? ""}
        items={items}
        value={value}
        onValueChange={setTab}
      />
    </>
  );
}

/** Ventana Oficios (sprint 21, T8): huecos de oficio y especialización y ficha del seleccionado. */
export function JobsPanel({
  overview,
  detailOf,
  renderMedallion,
  renderItemIcon,
  onSaveOptions,
  onClose,
  inFight = false,
  publicMode,
  notice,
  perPage = JOBS_PER_PAGE,
  initialPosition = { x: 230, y: 18 },
}: JobsPanelProps): ReactElement {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const all = overview === null ? [] : [...overview.crafts, ...overview.specs];
  const selected =
    all.find((c) => c.jobId === selectedId) ?? overview?.crafts[0] ?? all[0];
  const detail = selected === undefined ? null : detailOf(selected.jobId);
  return (
    <Window
      id="jobs"
      title={t("panels.jobs.title")}
      shortcut="J"
      width={820}
      height={614}
      initialPosition={initialPosition}
      onClose={onClose}
    >
      {overview === null ? (
        <p className={styles.muted} data-state="loading">
          {t("panels.jobs.loading")}
        </p>
      ) : all.length === 0 ? (
        <div className={styles.empty} data-state="empty">
          <b>{t("panels.jobs.empty")}</b>
          <p>{t("panels.jobs.emptyHint")}</p>
        </div>
      ) : (
        <div className={styles.layout}>
          <div className={styles.slots}>
            <CardGroup
              title={t("panels.jobs.crafts")}
              testId="crafts"
              cards={overview.crafts}
              selectedId={selected?.jobId ?? null}
              perPage={perPage}
              onSelect={setSelectedId}
              renderMedallion={renderMedallion}
            />
            <CardGroup
              title={t("panels.jobs.specs")}
              testId="specs"
              cards={overview.specs}
              selectedId={selected?.jobId ?? null}
              perPage={perPage}
              onSelect={setSelectedId}
              renderMedallion={renderMedallion}
            />
          </div>
          {detail !== null && (
            <Sheet
              key={detail.jobId}
              detail={detail}
              inFight={inFight}
              notice={notice}
              renderMedallion={renderMedallion}
              renderItemIcon={renderItemIcon}
              onSaveOptions={onSaveOptions}
              publicMode={publicMode}
            />
          )}
        </div>
      )}
    </Window>
  );
}
