/**
 * Vista de la fabricación con bolsa y banco (sprint 48, H58; Flash de Demonis, `DemonisBankCraft.draw`):
 * recetas del oficio con su nombre, existencias de bolsa y banco por ingrediente y lo que permite el
 * botón «Fabricar». Los avisos que el game manda en francés se traducen aquí.
 */

import type { LangData } from "../lang/types";
import { itemTemplateOf } from "../rules/equipment";
import type { SessionState } from "../state/types";

/** Avisos en francés de `feature/craft/BankCraftRuntime.kt` y su traducción. */
const NOTICES: Readonly<Record<string, string>> = {
  "Fabrication réussie.": "Fabricación conseguida.",
  "Ouvrez un atelier de fabrication.": "Abre un taller de fabricación.",
  "Commande craft invalide.": "Orden de fabricación no válida.",
  "Signature invalide.": "Firma no válida.",
  "Nombre invalide.": "Número no válido.",
};

export interface BankCraftIngredientView {
  template: number;
  name: string;
  /** Unidades para `count` fabricaciones. */
  need: number;
  bag: number;
  bank: number;
  enough: boolean;
}

export interface BankCraftRecipeView {
  template: number;
  name: string;
  supported: boolean;
  cases: number;
}

export interface BankCraftView {
  available: boolean | null;
  pending: boolean;
  blocked: boolean;
  notice: string | null;
  level: number | null;
  slots: number;
  recipes: readonly BankCraftRecipeView[];
  /** Existencias del banco (plantilla y cantidad), para la rejilla de solo lectura. */
  bankStock: readonly { template: number; name: string; quantity: number }[];
  result: {
    success: boolean;
    count: number;
    xp: number;
    template: number;
    name: string;
  } | null;
}

function nameOf(lang: LangData, template: number): string {
  const n = itemTemplateOf(lang, template)?.n;
  return typeof n === "string" && n !== "" ? n : `#${template}`;
}

export function selectBankCraftView(
  state: SessionState,
  lang: LangData,
): BankCraftView | null {
  const craft = state.world.craft;
  const bank = craft?.bank;
  if (craft === null || bank === undefined || bank === null) return null;
  const notice =
    bank.notice === null ? null : (NOTICES[bank.notice] ?? bank.notice);
  return {
    available: bank.available,
    pending: bank.pending,
    blocked: bank.blocked,
    notice,
    level: bank.level,
    slots: craft.slots,
    // El Flash solo lista las recetas con `cases <= casillas` (DoAction_63.as:305-316).
    recipes: bank.recipes
      .filter((r) => r.cases <= craft.slots)
      .map((r) => ({
        template: r.template,
        name: nameOf(lang, r.template),
        supported: r.supported,
        cases: r.cases,
      })),
    bankStock: [...bank.stock.values()]
      .filter((s) => s.bank > 0)
      .map((s) => ({
        template: s.template,
        name: nameOf(lang, s.template),
        quantity: s.bank,
      })),
    result:
      bank.result === null
        ? null
        : {
            success: bank.result.success,
            count: bank.result.count,
            xp: bank.result.xp,
            template: bank.result.template,
            name: nameOf(lang, bank.result.template),
          },
  };
}

/** Ingredientes de una receta para `count` fabricaciones, con la runa de firma si `signed`. */
export function selectBankCraftIngredients(
  state: SessionState,
  lang: LangData,
  template: number,
  count: number,
  signed: boolean,
): BankCraftIngredientView[] {
  const bank = state.world.craft?.bank;
  const recipe = bank?.recipes.find((r) => r.template === template);
  if (bank === undefined || bank === null || recipe === undefined) return [];
  const lines = [
    ...recipe.ingredients,
    ...(signed ? [{ template: 7508, need: 1 }] : []),
  ];
  return lines.map((ing) => {
    const s = bank.stock.get(ing.template);
    const bag = s?.bag ?? 0;
    const inBank = s?.bank ?? 0;
    const need = ing.need * count;
    return {
      template: ing.template,
      name: nameOf(lang, ing.template),
      need,
      bag,
      bank: inBank,
      enough: bag + inBank >= need,
    };
  });
}
