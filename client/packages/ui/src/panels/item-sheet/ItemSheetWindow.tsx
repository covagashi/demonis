/**
 * Ficha completa de un objeto (sprint 48, H48). AS2 `graphics/gapi/ui/ItemViewer.as` y
 * `controls/ItemViewer.as`: nombre, tipo, nivel, pods, descripción y pestañas «Efectos»,
 * «Condiciones» y «Características» (armas); más la panoplia (`ItemSetViewer.as`) y «Recetas
 * asociadas» (`ItemUtility.as`: la receta que lo crea y las recetas en las que interviene). Un clic
 * en un ingrediente o en una pieza abre su ficha. Presentacional: lee el lang.
 */

import {
  describeItemConditions,
  describeItemEffects,
  describeWeaponStats,
  itemLevelOf,
  type LangData,
  rarityName,
  recipeFor,
  recipesUsing,
} from "@dc/game-core";
import { type ReactElement, useMemo, useState } from "react";

import { Tabs } from "../../components/Tabs";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import {
  itemDescription,
  itemName,
  itemPods,
  itemSetOf,
  itemTypeName,
} from "../inventory/lookup";
import styles from "./ItemSheetWindow.module.css";
import type { ItemSheetTarget } from "./store";

export interface ItemSheetWindowProps {
  target: ItemSheetTarget;
  lang: LangData;
  iconFor?: ((templateId: number) => string | null) | undefined;
  /** Abre la ficha de otra plantilla (ingrediente, pieza de la panoplia). */
  onOpen: (templateId: number) => void;
  onClose: () => void;
}

function Icon({
  src,
  size,
}: {
  src: string | null | undefined;
  size: "s" | "l";
}): ReactElement {
  return (
    <span className={styles.icon} data-size={size} aria-hidden="true">
      {src ? <img src={src} alt="" draggable={false} /> : null}
    </span>
  );
}

function Lines({
  lines,
  empty,
}: {
  lines: readonly string[];
  empty: string;
}): ReactElement {
  return lines.length === 0 ? (
    <p className={styles.empty}>{empty}</p>
  ) : (
    <ul className={styles.lines}>
      {lines.map((line, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: líneas de texto que pueden repetirse
        <li key={i}>{line}</li>
      ))}
    </ul>
  );
}

export function ItemSheetWindow({
  target,
  lang,
  iconFor,
  onOpen,
  onClose,
}: ItemSheetWindowProps): ReactElement {
  const { templateId } = target;
  const [tab, setTab] = useState("effects");
  const effects = useMemo(
    () =>
      describeItemEffects(
        { templateId, effects: target.effects ?? [] },
        lang,
        target.effects === undefined ? "template" : "instance",
      ),
    [templateId, target.effects, lang],
  );
  const conditions = useMemo(
    () => describeItemConditions(lang, templateId),
    [lang, templateId],
  );
  const weapon = useMemo(
    () => describeWeaponStats(lang, templateId),
    [lang, templateId],
  );
  const set = itemSetOf(lang, templateId);
  const recipe = recipeFor(lang, templateId);
  const usedIn = useMemo(
    () => recipesUsing(lang, templateId),
    [lang, templateId],
  );
  const level = itemLevelOf(lang, templateId);
  const pods = itemPods(lang, templateId);
  const description = itemDescription(lang, templateId);
  const rarity =
    target.rarity === undefined ? undefined : rarityName(target.rarity);

  const link = (id: number, label?: string): ReactElement => (
    <button
      type="button"
      className={styles.link}
      onClick={() => onOpen(id)}
      data-testid="item-sheet-link"
    >
      <Icon src={iconFor?.(id)} size="s" />
      <span>{label ?? itemName(lang, id)}</span>
    </button>
  );

  const items = [
    {
      value: "effects",
      label: t("itemSheet.tab.effects"),
      content: (
        <ul className={styles.lines} data-testid="item-sheet-effects">
          {effects.length === 0 ? (
            <li className={styles.empty}>{t("itemSheet.noEffects")}</li>
          ) : (
            effects.map((e, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: efectos repetibles
              <li key={`${e.id}:${i}`} data-kind={e.kind}>
                {e.text}
              </li>
            ))
          )}
        </ul>
      ),
    },
    {
      value: "conditions",
      label: t("itemSheet.tab.conditions"),
      content: <Lines lines={conditions} empty={t("itemSheet.noConditions")} />,
    },
    ...(weapon.length > 0
      ? [
          {
            value: "characteristics",
            label: t("itemSheet.tab.characteristics"),
            content: <Lines lines={weapon} empty="" />,
          },
        ]
      : []),
    ...(set !== null
      ? [
          {
            value: "set",
            label: t("itemSheet.tab.set"),
            content: (
              <div>
                <h5 className={styles.sub}>{set.name}</h5>
                <ul className={styles.links}>
                  {set.templates.map((id) => (
                    <li key={id}>{link(id)}</li>
                  ))}
                </ul>
              </div>
            ),
          },
        ]
      : []),
    {
      value: "recipes",
      label: t("itemSheet.tab.recipes"),
      content: (
        <div className={styles.recipes}>
          <h5 className={styles.sub}>{t("itemSheet.recipe")}</h5>
          {recipe === null ? (
            <p className={styles.empty}>{t("itemSheet.noRecipe")}</p>
          ) : (
            <ul className={styles.links} data-testid="item-sheet-recipe">
              {recipe.ingredients.map((ing) => (
                <li key={ing.templateId}>
                  {link(
                    ing.templateId,
                    `${ing.quantity} × ${itemName(lang, ing.templateId)}`,
                  )}
                </li>
              ))}
            </ul>
          )}
          <h5 className={styles.sub}>{t("itemSheet.usedIn")}</h5>
          {usedIn.length === 0 ? (
            <p className={styles.empty}>{t("itemSheet.notUsed")}</p>
          ) : (
            <ul className={styles.links} data-testid="item-sheet-used">
              {usedIn.map((r) => (
                <li key={r.resultId}>{link(r.resultId)}</li>
              ))}
            </ul>
          )}
        </div>
      ),
    },
  ];
  const value = items.some((i) => i.value === tab) ? tab : "effects";

  return (
    <Window
      id="item-sheet"
      title={itemName(lang, templateId)}
      width={380}
      height={480}
      initialPosition={{ x: 520, y: 70 }}
      onClose={onClose}
    >
      <div className={styles.root} data-testid="item-sheet">
        <div className={styles.top}>
          <Icon src={iconFor?.(templateId)} size="l" />
          <div>
            <h4 data-rarity={rarity}>{itemName(lang, templateId)}</h4>
            <small>
              {[
                itemTypeName(lang, templateId),
                level === null ? null : t("itemSheet.level", { level }),
                t("itemSheet.pods", { pods }),
                target.quantity !== undefined && target.quantity > 1
                  ? t("itemSheet.quantity", { count: target.quantity })
                  : null,
              ]
                .filter((x) => x !== null && x !== "")
                .join(" · ")}
            </small>
          </div>
        </div>
        {description !== "" && <p className={styles.desc}>{description}</p>}
        <Tabs items={items} value={value} onValueChange={setTab} />
      </div>
    </Window>
  );
}
