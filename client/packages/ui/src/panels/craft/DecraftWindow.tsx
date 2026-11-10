/**
 * Triturador de monstruos (sprint 48, H48): la rotura de objetos de la skill 181 (`ECK3|8;181`,
 * `area/map/GameCase.java:1295-1299`). AS2 `graphics/gapi/ui/Decraft.as`: la bolsa solo enseña
 * equipamiento; los objetos se apartan en la mesa local (hasta las casillas del taller, «Objetos a
 * destruir: n / 8») y «Aceptar» manda todos los `EMO+` y el `EK` (`doRecycle`). El servidor rompe cada
 * unidad y entrega un Fragmento mágico cuyos efectos son las runas obtenidas (`game/GameClient.java:
 * 3917-3990`): la ventana enseña el fragmento recibido con sus runas. Presentacional.
 */

import {
  type CraftView,
  describeItemEffects,
  type Intent,
  type IntentResult,
  type ItemInstance,
  type LangData,
  rarityName,
} from "@dc/game-core";
import { type ReactElement, type ReactNode, useMemo, useState } from "react";

import { Button } from "../../components/Button";
import { ItemSlot } from "../../components/ItemSlot";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import { itemName } from "../inventory/lookup";
import { showItemSheet } from "../item-sheet/store";
import trade from "../trade/TradeWindow.module.css";
import styles from "./DecraftWindow.module.css";

/** Supertipos de equipamiento (`Constants.as:226`, `FILTER_EQUIPEMENT`). */
const EQUIPMENT_SUPERTYPES = new Set([1, 2, 3, 4, 5, 7, 10, 11, 12, 13]);
/** Fragmento mágico (`object/Fragment.java`, plantilla 8378). */
export const FRAGMENT_TEMPLATE = 8378;

export interface DecraftWindowProps {
  view: CraftView;
  inventory: ReadonlyMap<number, ItemInstance>;
  lang: LangData;
  iconFor?: ((templateId: number) => string | null) | undefined;
  medallion?: ReactNode;
  /** Supertipo del lang de la plantilla (`I.t[tipo].t`); `null` si no se conoce. */
  superTypeOf: (templateId: number) => number | null;
  onIntent: (intent: Intent) => IntentResult;
  onClose: () => void;
}

export function DecraftWindow({
  view,
  inventory,
  lang,
  iconFor,
  medallion,
  superTypeOf,
  onIntent,
  onClose,
}: DecraftWindowProps): ReactElement {
  // Mesa local (como `_cgGrid` del Flash): guid -> unidades a romper.
  const [staged, setStaged] = useState<ReadonlyMap<number, number>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const slots = view.slots;

  const bag = [...inventory.values()].filter((item) => {
    if (item.position !== -1) return false;
    const sup = superTypeOf(item.templateId);
    return sup !== null && EQUIPMENT_SUPERTYPES.has(sup);
  });
  const free = (item: ItemInstance) =>
    item.quantity - (staged.get(item.guid) ?? 0);

  const stage = (item: ItemInstance): void => {
    if (!staged.has(item.guid) && staged.size >= slots) {
      setError(t("craft.decraft.full", { slots }));
      return;
    }
    if (free(item) <= 0) return;
    setError(null);
    setStaged(new Map(staged).set(item.guid, (staged.get(item.guid) ?? 0) + 1));
  };
  const unstage = (guid: number): void => {
    const next = new Map(staged);
    const n = (next.get(guid) ?? 0) - 1;
    if (n <= 0) next.delete(guid);
    else next.set(guid, n);
    setStaged(next);
  };
  const crush = (): void => {
    const items = [...staged].map(([guid, quantity]) => ({ guid, quantity }));
    if (onIntent({ type: "decraft", items }).ok) setStaged(new Map());
    else setError(t("craft.decraft.refused"));
  };

  // El fragmento recibido: el `EcK;8378` no trae guid, así que es el más nuevo de la bolsa.
  const result = view.result;
  const fragment = useMemo(() => {
    if (result === null || !("templateId" in result)) return null;
    let best: ItemInstance | null = null;
    for (const item of inventory.values()) {
      if (item.templateId !== result.templateId) continue;
      if (best === null || item.guid > best.guid) best = item;
    }
    return best;
  }, [result, inventory]);
  const runes = fragment === null ? [] : describeItemEffects(fragment, lang);
  const failed = result !== null && "failed" in result;
  const icon = (id: number) => iconFor?.(id) ?? "";
  const slotOf = (item: ItemInstance, quantity: number) => ({
    icon: icon(item.templateId),
    marker: itemName(lang, item.templateId).slice(0, 2),
    name: itemName(lang, item.templateId),
    quantity,
    rarity: rarityName(item.rarity.tier),
  });

  return (
    <Window
      id="craft"
      title={t("craft.decraft.title")}
      width={720}
      height={480}
      initialPosition={{ x: 220, y: 60 }}
      onClose={onClose}
      footer={
        <>
          <span className={trade.note} role="status">
            {error ?? t("craft.decraft.count", { count: staged.size, slots })}
          </span>
          <Button variant="secondary" onClick={onClose}>
            {t("craft.close")}
          </Button>
          <Button
            variant="primary"
            disabled={staged.size === 0}
            onClick={crush}
          >
            {t("craft.decraft.validate")}
          </Button>
        </>
      }
    >
      <div className={styles.root}>
        <section className={trade.col} aria-label={t("craft.decraft.table")}>
          <h3>
            {medallion != null && (
              <span className={styles.medallion}>{medallion}</span>
            )}
            {t("craft.decraft.table")}
          </h3>
          {/* biome-ignore lint/a11y/useSemanticElements: rejilla de casillas */}
          <div
            className={trade.grid}
            role="group"
            aria-label={t("craft.decraft.table")}
            data-testid="decraft-table"
          >
            {Array.from({ length: Math.max(slots, 5) }, (_, i) => {
              const entry = [...staged][i];
              const item =
                entry === undefined ? undefined : inventory.get(entry[0]);
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: casillas fijas de la mesa
                <span key={i} className={trade.cell}>
                  {entry === undefined || item === undefined ? (
                    <ItemSlot />
                  ) : (
                    <ItemSlot
                      item={slotOf(item, entry[1])}
                      onClick={() => unstage(entry[0])}
                    />
                  )}
                </span>
              );
            })}
          </div>
          <div className={styles.result} data-testid="decraft-result">
            <h4>{t("craft.decraft.result")}</h4>
            {fragment !== null ? (
              <>
                <ItemSlot
                  item={slotOf(fragment, fragment.quantity)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    showItemSheet({
                      templateId: fragment.templateId,
                      effects: fragment.effects,
                    });
                  }}
                />
                <ul className={styles.runes}>
                  {runes.length === 0 ? (
                    <li>{t("craft.decraft.noRunes")}</li>
                  ) : (
                    runes.map((r, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: runas repetibles
                      <li key={`${r.id}:${i}`}>{r.text}</li>
                    ))
                  )}
                </ul>
              </>
            ) : (
              <p className={styles.hint}>
                {failed ? t("craft.decraft.failed") : t("craft.decraft.hint")}
              </p>
            )}
          </div>
        </section>
        <section className={trade.col} aria-label={t("craft.decraft.bag")}>
          <h3>{t("craft.decraft.bag")}</h3>
          {/* biome-ignore lint/a11y/useSemanticElements: rejilla de la bolsa */}
          <div
            className={trade.grid}
            role="group"
            aria-label={t("craft.decraft.bag")}
            data-testid="decraft-bag"
          >
            {bag
              .filter((item) => free(item) > 0)
              .map((item) => (
                <span key={item.guid} className={trade.cell}>
                  <ItemSlot
                    item={slotOf(item, free(item))}
                    onClick={() => stage(item)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      showItemSheet({
                        templateId: item.templateId,
                        effects: item.effects,
                        quantity: item.quantity,
                        rarity: item.rarity.tier,
                      });
                    }}
                  />
                </span>
              ))}
          </div>
        </section>
      </div>
    </Window>
  );
}
