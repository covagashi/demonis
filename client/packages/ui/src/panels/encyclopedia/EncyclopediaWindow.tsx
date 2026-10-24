/**
 * Ventana Enciclopedia (sprint 27, T7; maqueta 880×660 y captura `encyclopedie.png`): Bestiario
 * (1 440 monstruos con filtros, grados, estadísticas, resistencias, drops y localización) y cuatro
 * pestañas de objetos. Es dato estático compartido: no depende de la sesión. Solo se carga el índice
 * y la ficha abierta; los ficheros de objetos, al abrir una pestaña de objetos o seguir un drop.
 */

import { filterBestiary, type LangData } from "@dc/game-core";
import { type ReactElement, useCallback, useRef, useState } from "react";

import { Window } from "../../components/Window";
import { t } from "../../i18n";
import {
  BestiaryTab,
  type BestiaryView,
  EMPTY_BESTIARY_VIEW,
  PER_PAGE,
} from "./BestiaryTab";
import type { EncyclopediaData, ItemTab } from "./data";
import styles from "./EncyclopediaWindow.module.css";
import { ItemsTab } from "./ItemsTab";
import { useAsync } from "./useAsync";

type Tab = "bestiary" | ItemTab;
const TABS: readonly Tab[] = [
  "bestiary",
  "equipment",
  "consumable",
  "resource",
  "cosmetic",
];

export interface EncyclopediaWindowProps {
  /** Id de ventana en `WindowManager` (`"encyclopedia"`). */
  id?: string;
  data: EncyclopediaData;
  lang: LangData;
  /** Base de assets con barra final; retratos e iconos salen de `<base>demonis/bestiary/…`. */
  assetsBaseUrl: string;
  iconFor?: ((templateId: number) => string | null) | undefined;
  onClose: () => void;
}

export function EncyclopediaWindow({
  id = "encyclopedia",
  data,
  lang,
  assetsBaseUrl,
  iconFor,
  onClose,
}: EncyclopediaWindowProps): ReactElement {
  const [tab, setTab] = useState<Tab>("bestiary");
  const [view, setView] = useState<BestiaryView>(EMPTY_BESTIARY_VIEW);
  const [focus, setFocus] = useState<{
    id: number;
    nonce: number;
    tab: ItemTab;
  } | null>(null);
  const nonce = useRef(0);
  const [index, retryIndex] = useAsync(
    () => data.loader.loadBestiaryIndex(),
    [data],
  );

  const patchView = useCallback((patch: Partial<BestiaryView>): void => {
    setView((v) => ({ ...v, ...patch }));
  }, []);

  /** Clic en un objeto (drop de un monstruo): abre la pestaña de su categoría con él elegido. */
  const openItem = useCallback(
    (templateId: number): void => {
      data.loadItems().then(
        (items) => {
          const found = items.find((i) => i.id === templateId);
          if (found === undefined) return;
          nonce.current += 1;
          setFocus({ id: templateId, nonce: nonce.current, tab: found.tab });
          setTab(found.tab);
        },
        () => {
          // Sin `items.json` no se sabe la categoría: se queda en la ficha.
        },
      );
    },
    [data],
  );

  /** Clic en un monstruo («Lo sueltan»): abre su ficha en Bestiario, sin filtros. */
  const openMonster = useCallback(
    (monsterId: number): void => {
      const at =
        index.status === "ok"
          ? filterBestiary(index.value, {}).findIndex((m) => m.id === monsterId)
          : -1;
      setView({
        ...EMPTY_BESTIARY_VIEW,
        selectedId: monsterId,
        page: at < 0 ? 0 : Math.floor(at / PER_PAGE),
      });
      setFocus(null);
      setTab("bestiary");
    },
    [index],
  );

  return (
    <Window
      id={id}
      title={t("panels.encyclopedia.title")}
      onClose={onClose}
      width={880}
      height={660}
    >
      <div className={styles.root}>
        <div
          className={styles.tabs}
          role="tablist"
          aria-label={t("panels.encyclopedia.tabs")}
        >
          {TABS.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              className={styles.tab}
              onClick={() => {
                setFocus(null);
                setTab(value);
              }}
            >
              {t(`panels.encyclopedia.tab.${value}`)}
            </button>
          ))}
        </div>
        {tab === "bestiary" ? (
          <BestiaryTab
            index={index}
            onRetry={retryIndex}
            view={view}
            onView={patchView}
            data={data}
            lang={lang}
            assetsBaseUrl={assetsBaseUrl}
            iconFor={iconFor}
            onItem={openItem}
          />
        ) : (
          <ItemsTab
            key={tab}
            tab={tab}
            data={data}
            lang={lang}
            iconFor={iconFor}
            index={index}
            focus={focus !== null && focus.tab === tab ? focus : null}
            onMonster={openMonster}
          />
        )}
      </div>
    </Window>
  );
}
