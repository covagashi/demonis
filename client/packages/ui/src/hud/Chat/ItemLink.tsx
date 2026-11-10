import { parseItemEffects } from "@dc/game-core";
import type { ReactElement } from "react";
import { Tooltip } from "../../components/Tooltip";
import { t } from "../../i18n";
import { showItemSheet } from "../../panels/item-sheet/store";
import { HudTip } from "../HudTip";
import { chatInsertItem } from "./bus";
import { itemRarity } from "./groups";
import styles from "./ItemLink.module.css";

export interface ItemLinkProps {
  sessionId: string;
  item: { templateId: number; name: string; effects: string; level: number };
  /** Tipo del objeto en el lang («Pan»); sin él el globo no lo muestra. */
  typeName?: string;
}

/** Objeto enlazado en el chat: `[Nombre]` con el color de su rareza y globo con nivel y tipo. */
export function ItemLink({
  sessionId,
  item,
  typeName,
}: ItemLinkProps): ReactElement {
  const name =
    item.name === ""
      ? t("hud.chat.itemUnknown", { id: item.templateId })
      : item.name;
  const rarity = itemRarity(item.effects);
  const detail = [
    t("hud.chat.itemLevel", { level: item.level }),
    ...(typeName === undefined || typeName === "" ? [] : [typeName]),
  ].join(" · ");
  return (
    <Tooltip side="top" content={<HudTip title={name} detail={detail} />}>
      <button
        type="button"
        className={styles.link}
        {...(rarity === null ? {} : { "data-rarity": rarity })}
        onClick={(event) => {
          if (event.shiftKey) {
            chatInsertItem(sessionId, {
              templateId: item.templateId,
              name,
              effects: item.effects,
            });
            return;
          }
          // AS2 `Banner.as:3567-3575` (`ShowItemViewer`): el enlace abre la ficha del objeto.
          let effects: ReturnType<typeof parseItemEffects> | undefined;
          try {
            effects =
              item.effects === "" ? undefined : parseItemEffects(item.effects);
          } catch {
            effects = undefined;
          }
          showItemSheet({ templateId: item.templateId, effects });
        }}
      >
        [{name}]
      </button>
    </Tooltip>
  );
}
