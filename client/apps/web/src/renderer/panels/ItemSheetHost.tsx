/**
 * Ficha de objeto (sprint 48, H48): una sola, abierta con `showItemSheet` desde el clic derecho de
 * cualquier rejilla o desde un enlace del chat. No depende de la sesión: el lang basta.
 */

import type { LangData } from "@dc/game-core";
import {
  closeItemSheet,
  ItemSheetWindow,
  showItemSheet,
  useItemSheet,
} from "@dc/ui";
import type { ReactElement } from "react";

import { useItemIconResolver } from "./itemIcons";

export function ItemSheetHost({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement | null {
  const open = useItemSheet();
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  if (open === null) return null;
  return (
    <ItemSheetWindow
      key={open.nonce}
      target={open.target}
      lang={lang}
      iconFor={iconFor}
      onOpen={(templateId) => showItemSheet({ templateId })}
      onClose={closeItemSheet}
    />
  );
}
