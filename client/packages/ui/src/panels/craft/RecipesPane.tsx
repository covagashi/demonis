/**
 * Libro de recetas de un oficio (sprint 24, T8; extraído en el sprint 53, H83 para el taller con
 * cliente). Buscador y lista; con `craftable` cada fila dice «×N posibles». Un clic llama a
 * `onPick` (el taller normal coloca los ingredientes; el taller con cliente abre la ficha).
 */

import { itemTemplateOf, type LangData } from "@dc/game-core";
import { type ReactElement, useMemo, useState } from "react";

import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { itemName } from "../inventory/lookup";
import styles from "./CraftWindow.module.css";

export interface PaneRecipe {
  resultId: number;
  ingredients: readonly { templateId: number; quantity: number }[];
  /** La mesa ya tiene exactamente estos ingredientes. */
  matches?: boolean;
  /** Veces que se puede hacer con lo que lleva el personaje; sin él no se enseña el recuento. */
  craftable?: number;
}

export interface RecipesPaneProps<R extends PaneRecipe> {
  recipes: readonly R[];
  lang: LangData;
  iconFor?: ((templateId: number) => string | null) | undefined;
  disabled?: boolean;
  onPick: (recipe: R) => void;
}

function levelOf(lang: LangData, templateId: number): number | null {
  const l = itemTemplateOf(lang, templateId)?.l;
  return typeof l === "number" ? l : null;
}

/** Minúsculas y sin tildes, para buscar «harina» en «Harina de trigo». */
function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");
}

export function RecipesPane<R extends PaneRecipe>({
  recipes,
  lang,
  iconFor,
  disabled = false,
  onPick,
}: RecipesPaneProps<R>): ReactElement {
  const [query, setQuery] = useState("");
  const rows = useMemo(() => {
    const needle = fold(query.trim());
    return recipes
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
          Number(b.recipe.matches ?? false) -
            Number(a.recipe.matches ?? false) ||
          a.recipe.ingredients.length - b.recipe.ingredients.length ||
          (a.level ?? 0) - (b.level ?? 0),
      );
  }, [recipes, query, lang]);

  return (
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
        {rows.length === 0 && (
          <li className={styles.note}>{t("craft.noRecipes")}</li>
        )}
        {rows.map(({ recipe, name, level }) => {
          const icon = iconFor?.(recipe.resultId) ?? "";
          const craftable = recipe.craftable;
          return (
            <li key={recipe.resultId}>
              <button
                type="button"
                className={styles.recipe}
                data-match={recipe.matches || undefined}
                data-lack={
                  (craftable !== undefined && craftable < 1) || undefined
                }
                data-testid="craft-recipe"
                disabled={disabled}
                title={recipe.ingredients
                  .map((i) => `${i.quantity} × ${itemName(lang, i.templateId)}`)
                  .join(", ")}
                onClick={() => onPick(recipe)}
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
                {craftable !== undefined && (
                  <span className={styles.recipeCount}>
                    {craftable > 0
                      ? t("craft.possible", { n: formatNumber(craftable) })
                      : t("craft.lacking")}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
