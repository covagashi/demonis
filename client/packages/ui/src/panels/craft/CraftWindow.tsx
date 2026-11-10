/**
 * Taller de artesanía (sprint 24, T8; maqueta aprobada v12 `24-taller-{yunque,horno}`, comportamiento
 * en `fuente/job/oficios.js`). Izquierda: cabecera con la habilidad, las casillas del nivel, el
 * resultado reconocido, «Repetir» (1 a 999, «Máx. N»), «Vaciar», «Fabricar» y «Detener» con la barra
 * de la serie. Derecha: pestañas «Bolsa» (ingredientes que sirven en ese taller; clic pone uno,
 * Mayús + clic diez) y «Recetas» (libro filtrado por casillas con «×N posibles»; clic coloca los
 * ingredientes si hay existencias). Clic derecho en una casilla quita la pila; clic quita uno y
 * Mayús + clic todas. Arrastrar desde el inventario añade.
 *
 * Presentacional: recibe `selectCraftView` y la bolsa, y solo manda intenciones (`addIngredient`,
 * `removeIngredient`, `craft`, `craftRepeat`, `stopRepeat`) y `onClose` (`leaveExchange`).
 */

import type {
  CraftRecipeRow,
  CraftView,
  Intent,
  IntentResult,
  ItemInstance,
  LangData,
} from "@dc/game-core";
import { itemTemplateOf, recipesForSkill } from "@dc/game-core";
import {
  type ReactElement,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { ItemSlot } from "../../components/ItemSlot";
import { NumberInput } from "../../components/NumberInput";
import { Tabs } from "../../components/Tabs";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { useSetting } from "../../settings/useSettings";
import { itemName } from "../inventory/lookup";
import styles from "./CraftWindow.module.css";

const REPEAT_MAX = 999;
const GLOW_MS = 600;
/** Si el servidor no contesta, «Fabricando» se suelta pasado este tiempo. */
const MAKING_TIMEOUT_MS = 5000;

export interface CraftWindowProps {
  view: CraftView;
  /** Inventario de la sesión (`state.inventory.items`). */
  inventory: ReadonlyMap<number, ItemInstance>;
  lang: LangData;
  /** Objeto interactivo del taller («Horno»); sin él, el título usa la habilidad. */
  objectName?: string | null;
  /** `session.do` de la sesión activa. */
  onIntent: (intent: Intent) => IntentResult;
  /** «Cerrar», «x» y Esc: la app envía `leaveExchange`. */
  onClose: () => void;
  /** URL del icono de una plantilla; `null` mientras no ha cargado. */
  iconFor?: (templateId: number) => string | null;
  /** Medallón del oficio de la cabecera. */
  medallion?: ReactNode;
  /**
   * Taller de forjamagia de Demonis en fase nativa (sprint 26, T7): enseña «Taller moderno» a la
   * izquierda de «Fabricar». `enabled` es `false` con ingredientes o serie en la mesa.
   */
  modern?: { enabled: boolean } | null;
  /** «Taller moderno»: la app envía `fmToModern`. */
  onModern?: () => void;
  /**
   * «Bolsa y banco» (sprint 48, H58): vuelve a la fabricación con el banco. Solo si el servidor la
   * ofrece; con la mesa ocupada no se puede (el servidor exige la mesa vacía).
   */
  onBankMode?: (() => void) | undefined;
}

interface Placement {
  templateId: number;
  quantity: number;
}

function levelOf(lang: LangData, templateId: number): number | null {
  const l = itemTemplateOf(lang, templateId)?.l;
  return typeof l === "number" ? l : null;
}

/** Minúsculas y sin tildes, para buscar «harina» en «Harina de trigo». */
function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");
}

export function CraftWindow({
  view,
  inventory,
  lang,
  objectName = null,
  onIntent,
  onClose,
  iconFor,
  medallion,
  modern = null,
  onModern,
  onBankMode,
}: CraftWindowProps): ReactElement {
  const [times, setTimes] = useState(1);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("bag");
  const [making, setMaking] = useState(false);
  const [glow, setGlow] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const pending = useRef<readonly Placement[] | null>(null);

  const onTable = useMemo(
    () => new Map(view.ingredients.map((i) => [i.guid, i.quantity])),
    [view.ingredients],
  );
  const serie = view.repeat !== null;
  const busy = serie || making;
  const empty = view.ingredients.length === 0;

  // Plantillas que usan las recetas de esta habilidad (también las que aún no caben en las casillas).
  const useful = useMemo(() => {
    const set = new Set<number>();
    for (const recipe of recipesForSkill(view.skillId, lang)) {
      for (const ing of recipe.ingredients) set.add(ing.templateId);
    }
    return set;
  }, [view.skillId, lang]);

  const bag = useMemo(() => {
    const rows: { item: ItemInstance; free: number; name: string }[] = [];
    for (const item of inventory.values()) {
      if (item.position !== -1 || !useful.has(item.templateId)) continue;
      const free = item.quantity - (onTable.get(item.guid) ?? 0);
      if (free <= 0) continue;
      rows.push({ item, free, name: itemName(lang, item.templateId) });
    }
    rows.sort(
      (a, b) =>
        (levelOf(lang, a.item.templateId) ?? 0) -
          (levelOf(lang, b.item.templateId) ?? 0) ||
        a.name.localeCompare(b.name, "es"),
    );
    return rows;
  }, [inventory, useful, onTable, lang]);

  // Veces que se puede fabricar lo que hay en la mesa con lo que lleva el personaje.
  const maxTimes = useMemo(() => {
    if (empty) return 0;
    let most = REPEAT_MAX;
    for (const ing of view.ingredients) {
      const have = inventory.get(ing.guid)?.quantity ?? 0;
      most = Math.min(most, Math.floor(have / Math.max(1, ing.quantity)));
    }
    return Math.max(0, most);
  }, [empty, view.ingredients, inventory]);

  const shownTimes = Math.max(1, Math.min(times, Math.max(1, maxTimes)));

  // «Fabricando» acaba con cualquier novedad del resultado o de la serie.
  // biome-ignore lint/correctness/useExhaustiveDependencies: el resultado y el contador son los disparadores
  useEffect(() => {
    setMaking(false);
  }, [view.result, view.crafted, view.repeat]);
  useEffect(() => {
    if (!making) return;
    const id = setTimeout(() => setMaking(false), MAKING_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [making]);

  // Brillo del resultado tras una fabricación correcta.
  useEffect(() => {
    if (view.crafted <= 0) return;
    setGlow(true);
    const id = setTimeout(() => setGlow(false), GLOW_MS);
    return () => clearTimeout(id);
  }, [view.crafted]);

  const add = (guid: number, quantity: number): void => {
    if (busy || quantity < 1) return;
    onIntent({ type: "addIngredient", guid, quantity });
  };
  const remove = (guid: number, quantity: number): void => {
    if (serie || quantity < 1) return;
    onIntent({ type: "removeIngredient", guid, quantity });
  };
  const clear = (): void => {
    for (const ing of view.ingredients) remove(ing.guid, ing.quantity);
  };

  /**
   * Reparte cada ingrediente entre las pilas de la bolsa (de mayor a menor libre), una casilla por
   * pila. `null` si no hay existencias o las pilas no caben en las casillas.
   */
  const plan = (
    placement: readonly Placement[],
  ): { guid: number; quantity: number }[] | null => {
    const steps: { guid: number; quantity: number }[] = [];
    for (const piece of placement) {
      const stacks = bag
        .filter((row) => row.item.templateId === piece.templateId)
        .sort((a, b) => b.free - a.free);
      let left = piece.quantity;
      for (const stack of stacks) {
        if (left <= 0) break;
        const take = Math.min(left, stack.free);
        steps.push({ guid: stack.item.guid, quantity: take });
        left -= take;
      }
      if (left > 0) return null;
    }
    const guids = new Set([
      ...view.ingredients.map((i) => i.guid),
      ...steps.map((s) => s.guid),
    ]);
    return guids.size > view.slots ? null : steps;
  };

  const place = (placement: readonly Placement[]): void => {
    const steps = plan(placement);
    if (steps === null) {
      setNotice(t("craft.cannotPlace"));
      return;
    }
    setNotice(null);
    for (const step of steps) add(step.guid, step.quantity);
  };

  // Ingredientes de una receta colocados cuando la mesa ya está vacía.
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo importa que la mesa quede vacía
  useEffect(() => {
    const placement = pending.current;
    if (placement === null || !empty) return;
    pending.current = null;
    place(placement);
  }, [empty]);

  const placeRecipe = (recipe: CraftRecipeRow): void => {
    if (busy || recipe.craftable < 1) return;
    const placement = recipe.ingredients.map((i) => ({
      templateId: i.templateId,
      quantity: i.quantity,
    }));
    if (empty) {
      pending.current = null;
      place(placement);
      return;
    }
    // La mesa tiene otras cosas: se vacía y, al llegar la confirmación, se coloca.
    pending.current = placement;
    clear();
  };

  // Sprint 30 (T6a): `general.confirmUnknownRecipe` (`OPTION_WRONG_CRAFT_CONFIRM`).
  const confirmUnknownRecipe = useSetting("general.confirmUnknownRecipe");
  const [askUnknown, setAskUnknown] = useState(false);

  const run = (): void => {
    setMaking(true);
    const result =
      shownTimes > 1
        ? onIntent({ type: "craftRepeat", times: shownTimes })
        : onIntent({ type: "craft" });
    if (!result.ok) setMaking(false);
  };

  const make = (): void => {
    if (busy || empty) return;
    if (view.detected === null && confirmUnknownRecipe) {
      setAskUnknown(true);
      return;
    }
    run();
  };

  const title = t("craft.title", {
    name: objectName ?? view.skillName ?? t("craft.fallbackName"),
  });
  const slotsText =
    view.jobName === null
      ? t("craft.slots", { n: view.slots })
      : t("craft.header", {
          job: view.jobName,
          level: view.jobLevel ?? 1,
          n: view.slots,
        });

  // Estado del resultado.
  const resultInfo = ((): {
    tone: "ok" | "bad" | "idle" | "busy";
    icon: number | null;
    head: string;
    sub: string;
  } => {
    const r = view.result;
    if (r !== null && "failed" in r) {
      return {
        tone: "bad",
        icon: null,
        head: r.reason === "invalid" ? t("craft.invalid") : t("craft.failed"),
        sub: "",
      };
    }
    if (serie && view.repeat !== null) {
      return {
        tone: "busy",
        icon: view.detected,
        head: t("craft.crafting", {
          done: view.repeat.done,
          total: view.repeat.total,
        }),
        sub: "",
      };
    }
    if (making) {
      return {
        tone: "busy",
        icon: view.detected,
        head: t("craft.making"),
        sub: "",
      };
    }
    if (r !== null && view.crafted > 0) {
      return {
        tone: "ok",
        icon: r.templateId,
        head: t("craft.crafted", {
          n: view.crafted,
          name: itemName(lang, r.templateId),
        }),
        sub: view.canReplay ? t("craft.craftedHint") : "",
      };
    }
    if (view.detected !== null) {
      return {
        tone: "ok",
        icon: view.detected,
        head: itemName(lang, view.detected),
        sub:
          view.xpPerItem === null
            ? t("craft.success")
            : t("craft.successXp", { xp: formatNumber(view.xpPerItem) }),
      };
    }
    if (!empty) {
      return {
        tone: "bad",
        icon: null,
        head: t("craft.unknown"),
        sub: t("craft.unknownHint"),
      };
    }
    return {
      tone: "idle",
      icon: null,
      head: t("craft.empty"),
      sub: t("craft.emptyHint"),
    };
  })();

  const recipeRows = useMemo(() => {
    const needle = fold(query.trim());
    return view.recipes
      .filter((recipe) => {
        if (needle === "") return true;
        if (fold(itemName(lang, recipe.resultId)).includes(needle)) return true;
        return recipe.ingredients.some((i) =>
          fold(itemName(lang, i.templateId)).includes(needle),
        );
      })
      .map((recipe) => ({
        recipe,
        name: itemName(lang, recipe.resultId),
        level: levelOf(lang, recipe.resultId),
      }))
      .sort(
        (a, b) =>
          Number(b.recipe.matches) - Number(a.recipe.matches) ||
          a.recipe.ingredients.length - b.recipe.ingredients.length ||
          (a.level ?? 0) - (b.level ?? 0),
      );
  }, [view.recipes, query, lang]);

  const slotCells: ReactElement[] = [];
  for (let i = 0; i < view.slots; i++) {
    const ing = view.ingredients[i];
    const onDrop = (data: string): void => {
      const guid = Number.parseInt(data, 16);
      if (!Number.isSafeInteger(guid)) return;
      add(guid, 1);
    };
    if (ing === undefined) {
      slotCells.push(
        <div
          key={`empty-${i}`}
          className={styles.cell}
          data-testid="craft-slot"
        >
          <ItemSlot
            item={null}
            size="l"
            disabled={busy}
            onDrop={onDrop}
            ariaLabel={t("craft.slotEmpty", { n: i + 1 })}
          />
        </div>,
      );
      continue;
    }
    const name =
      ing.templateId === null ? `#${ing.guid}` : itemName(lang, ing.templateId);
    slotCells.push(
      <div key={ing.guid} className={styles.cell} data-testid="craft-slot">
        <ItemSlot
          item={{
            icon:
              ing.templateId === null ? "" : (iconFor?.(ing.templateId) ?? ""),
            name,
            quantity: ing.quantity,
          }}
          size="l"
          disabled={serie}
          onClick={(event) =>
            remove(ing.guid, event.shiftKey ? ing.quantity : 1)
          }
          onContextMenu={(event) => {
            event.preventDefault();
            remove(ing.guid, ing.quantity);
          }}
          onDrop={onDrop}
          ariaLabel={t("craft.slotFull", { name, n: ing.quantity })}
        />
      </div>,
    );
  }

  const bagPane = (
    <div className={styles.bag}>
      {bag.length === 0 ? (
        <p className={styles.note}>{t("craft.bagEmpty")}</p>
      ) : (
        <div className={styles.bagGrid} data-testid="craft-bag">
          {bag.map(({ item, free, name }) => (
            <ItemSlot
              key={item.guid}
              item={{
                icon: iconFor?.(item.templateId) ?? "",
                name,
                quantity: free,
              }}
              size="l"
              disabled={busy}
              dragData={item.guid.toString(16)}
              onClick={(event) =>
                add(item.guid, Math.min(event.shiftKey ? 10 : 1, free))
              }
              ariaLabel={t("craft.bagItem", { name, n: free })}
            />
          ))}
        </div>
      )}
    </div>
  );

  const recipesPane = (
    <div className={styles.recipes}>
      <input
        type="search"
        className={styles.search}
        placeholder={t("craft.search")}
        aria-label={t("craft.search")}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <ul className={styles.recipeList}>
        {recipeRows.length === 0 && (
          <li className={styles.note}>{t("craft.noRecipes")}</li>
        )}
        {recipeRows.map(({ recipe, name, level }) => {
          const icon = iconFor?.(recipe.resultId) ?? "";
          return (
            <li key={recipe.resultId}>
              <button
                type="button"
                className={styles.recipe}
                data-match={recipe.matches || undefined}
                data-lack={recipe.craftable < 1 || undefined}
                data-testid="craft-recipe"
                disabled={busy}
                title={recipe.ingredients
                  .map((i) => `${i.quantity} × ${itemName(lang, i.templateId)}`)
                  .join(", ")}
                onClick={() => placeRecipe(recipe)}
              >
                <span className={styles.recipeIcon}>
                  {icon === "" ? null : (
                    <img src={icon} alt="" draggable={false} />
                  )}
                </span>
                <span className={styles.recipeName}>
                  <b>{name}</b>
                  <small>
                    {level === null
                      ? t("craft.recipeSlots", { n: recipe.ingredients.length })
                      : t("craft.recipeLevel", {
                          level,
                          n: recipe.ingredients.length,
                        })}
                  </small>
                </span>
                <span className={styles.recipeCount}>
                  {recipe.craftable > 0
                    ? t("craft.possible", { n: formatNumber(recipe.craftable) })
                    : t("craft.lacking")}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <Window
      id="craft"
      title={title}
      width={720}
      height={480}
      initialPosition={{ x: 240, y: 70 }}
      onClose={onClose}
    >
      <div className={styles.root}>
        <div className={styles.work}>
          <div className={styles.head}>
            <span className={styles.medallion}>{medallion}</span>
            <span>
              <b>{view.skillName ?? t("craft.fallbackName")}</b>
              <small>{slotsText}</small>
            </span>
          </div>
          <div className={styles.table} data-testid="craft-table">
            {slotCells}
          </div>
          <div
            className={styles.result}
            data-tone={resultInfo.tone}
            data-glow={glow || undefined}
            role="status"
            aria-live="polite"
          >
            <span className={styles.resultIcon}>
              {resultInfo.icon !== null ? (
                (() => {
                  const url = iconFor?.(resultInfo.icon) ?? "";
                  return url === "" ? null : (
                    <img src={url} alt="" draggable={false} />
                  );
                })()
              ) : (
                <i aria-hidden="true">?</i>
              )}
            </span>
            <span className={styles.resultText}>
              <b>{resultInfo.head}</b>
              {resultInfo.sub !== "" && <small>{resultInfo.sub}</small>}
              {notice !== null && (
                <small role="alert" data-testid="craft-notice">
                  {notice}
                </small>
              )}
            </span>
          </div>
          {serie && view.repeat !== null && (
            <div
              className={styles.series}
              role="progressbar"
              aria-label={t("craft.series")}
              aria-valuemin={0}
              aria-valuemax={view.repeat.total}
              aria-valuenow={view.repeat.done}
            >
              <i
                style={{
                  width: `${
                    view.repeat.total > 0
                      ? Math.min(
                          100,
                          (view.repeat.done / view.repeat.total) * 100,
                        )
                      : 0
                  }%`,
                }}
              />
              <span>
                {view.repeat.done}/{view.repeat.total}
              </span>
            </div>
          )}
          <div className={styles.actions}>
            <div className={styles.repeat}>
              <NumberInput
                label={t("craft.repeat")}
                value={shownTimes}
                min={1}
                max={REPEAT_MAX}
                disabled={busy}
                onValueChange={(value) => setTimes(value ?? 1)}
              />
              <Button
                size="s"
                disabled={busy || maxTimes < 1}
                onClick={() => setTimes(maxTimes)}
              >
                {t("craft.max", { n: formatNumber(maxTimes) })}
              </Button>
            </div>
            <div className={styles.buttons}>
              <Button disabled={busy || empty} onClick={clear}>
                {t("craft.clear")}
              </Button>
              {view.canReplay && !serie && (
                <Button
                  disabled={busy}
                  onClick={() => onIntent({ type: "replayLastCraft" })}
                >
                  {t("craft.replay")}
                </Button>
              )}
              {onBankMode !== undefined && (
                <Button disabled={busy || !empty || serie} onClick={onBankMode}>
                  {t("craft.bank.mode")}
                </Button>
              )}
              {modern !== null && (
                <Tooltip
                  content={t("craft.modernLocked")}
                  disabled={modern.enabled}
                  side="top"
                >
                  <Button
                    variant="primary"
                    disabled={!modern.enabled}
                    onClick={() => onModern?.()}
                  >
                    {t("craft.modern")}
                  </Button>
                </Tooltip>
              )}
              {serie ? (
                <Button
                  variant="danger"
                  onClick={() => onIntent({ type: "stopRepeat" })}
                >
                  {t("craft.stop")}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  disabled={busy || empty}
                  onClick={make}
                >
                  {t("craft.make")}
                </Button>
              )}
              <Button onClick={onClose}>{t("craft.close")}</Button>
            </div>
          </div>
        </div>
        <div className={styles.side}>
          <Tabs
            value={tab}
            onValueChange={setTab}
            items={[
              { value: "bag", label: t("craft.tabBag"), content: bagPane },
              {
                value: "recipes",
                label: t("craft.tabRecipes", { n: view.recipes.length }),
                content: recipesPane,
              },
            ]}
          />
        </div>
      </div>
      <Dialog
        open={askUnknown}
        onCancel={() => setAskUnknown(false)}
        onConfirm={() => {
          setAskUnknown(false);
          run();
        }}
        title={t("craft.unknownConfirm.title")}
        description={t("craft.unknownConfirm.ask")}
        confirmLabel={t("craft.make")}
      />
    </Window>
  );
}
