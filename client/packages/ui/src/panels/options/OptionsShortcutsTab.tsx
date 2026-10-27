/**
 * Pestaña «Atajos» de Opciones (sprint 30, T7): lista de solo lectura con las acciones del
 * registro y su atajo principal y alternativo. T9 la completa con la grabación de teclas.
 */

import {
  type Binding,
  formatBinding,
  type LayoutMap,
  SHORTCUT_ACTIONS,
  type ShortcutCategory,
} from "@dc/game-core";
import type { ReactElement } from "react";

import { t } from "../../i18n";
import { useSetting } from "../../settings/useSettings";
import styles from "./OptionsWindow.module.css";

const CATEGORY_ORDER: readonly ShortcutCategory[] = [
  "others",
  "chat",
  "quickBar",
  "interface",
  "menus",
  "fight",
  "code",
  "forge",
];

function actionLabel(id: string): string {
  const slot = /^quickSlot(\d+)$/.exec(id);
  if (slot !== null) {
    return t("options.shortcuts.action.quickSlot", { n: Number(slot[1]) });
  }
  return t(`options.shortcuts.action.${id}`);
}

function bindingText(
  binding: Binding | null | undefined,
  layoutMap: LayoutMap | undefined,
): string {
  return binding == null
    ? t("options.shortcuts.none")
    : formatBinding(binding, layoutMap);
}

export function OptionsShortcutsTab({
  layoutMap,
}: {
  /** `navigator.keyboard.getLayoutMap()` si existe (etiquetas de teclas físicas). */
  layoutMap?: LayoutMap;
}): ReactElement {
  const shortcuts = useSetting("shortcuts");
  return (
    <div className={styles.shortcuts}>
      <p className={styles.note}>{t("options.shortcuts.note")}</p>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{t("options.shortcuts.header.action")}</th>
            <th scope="col">{t("options.shortcuts.header.main")}</th>
            <th scope="col">{t("options.shortcuts.header.alt")}</th>
          </tr>
        </thead>
        {CATEGORY_ORDER.map((category) => (
          <tbody key={category}>
            <tr>
              <th scope="colgroup" colSpan={3} className={styles.category}>
                {t(`options.shortcuts.category.${category}`)}
              </th>
            </tr>
            {SHORTCUT_ACTIONS.filter((a) => a.category === category).map(
              (action) => {
                const pair = shortcuts[action.id];
                return (
                  <tr key={action.id} data-action={action.id}>
                    <td>{actionLabel(action.id)}</td>
                    <td>
                      <kbd className={styles.key}>
                        {bindingText(pair?.main, layoutMap)}
                      </kbd>
                    </td>
                    <td>
                      <kbd className={styles.key}>
                        {bindingText(pair?.alt, layoutMap)}
                      </kbd>
                    </td>
                  </tr>
                );
              },
            )}
          </tbody>
        ))}
      </table>
    </div>
  );
}
