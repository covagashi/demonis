/**
 * Ficha de un hechizo (sprint 49, T4; H61): la abre un hechizo del recaudador en la pestaña Mejoras
 * del gremio, como `SpellInfos` en el Flash (`GuildBoostsViewer.as`). Presentacional: el detalle de
 * cada nivel llega por `detailOf` (`selectSpellDetail`). Con el hechizo a nivel 0 se enseña el 1.
 */

import type { SpellDetail } from "@dc/game-core";
import { type ReactElement, type ReactNode, useState } from "react";

import { Window } from "../../components/Window";
import { t } from "../../i18n";
import styles from "./SpellsPanel.module.css";

export interface SpellSheetWindowProps {
  spellId: number;
  name: string;
  /** Nivel actual (0 si no se tiene). */
  level: number;
  /** Último nivel que se puede ver (5 en los del recaudador, 6 en los de clase). */
  maxLevel: number;
  detailOf: (spellId: number, level: number) => SpellDetail | null;
  icon?: ReactNode;
  onClose: () => void;
  initialPosition?: { x: number; y: number };
}

function rangeText(d: SpellDetail): string {
  const range =
    d.poMin === d.poMax ? String(d.poMax) : `${d.poMin} a ${d.poMax}`;
  return d.poModifiable ? range : t("panels.spells.rangeFixed", { range });
}

export function SpellSheetWindow({
  spellId,
  name,
  level,
  maxLevel,
  detailOf,
  icon,
  onClose,
  initialPosition,
}: SpellSheetWindowProps): ReactElement {
  const [viewed, setViewed] = useState(Math.max(1, level));
  const d = detailOf(spellId, viewed);
  return (
    <Window
      id="spell-sheet"
      title={name}
      width={420}
      height={520}
      onClose={onClose}
      {...(initialPosition === undefined ? {} : { initialPosition })}
    >
      <div className={styles.detail} data-testid="spell-sheet">
        <div className={styles.top}>
          <span className={styles.iconBig}>{icon}</span>
          <div>
            <h3>{name}</h3>
            <small>
              {level > 0
                ? t("panels.spells.have", { level })
                : t("panels.spells.locked")}
            </small>
          </div>
        </div>
        {d !== null && d.description !== "" && (
          <p className={styles.description}>{d.description}</p>
        )}
        <fieldset
          className={styles.levels}
          aria-label={t("panels.spells.viewLevel")}
        >
          {Array.from({ length: maxLevel }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              className={styles.levelButton}
              data-have={n <= level || undefined}
              aria-pressed={n === viewed}
              onClick={() => setViewed(n)}
            >
              {n}
            </button>
          ))}
        </fieldset>
        {d === null ? (
          <p className={styles.note}>{t("panels.spells.noDetail")}</p>
        ) : (
          <>
            <div className={styles.kv}>
              <div>
                {t("panels.spells.cost")}
                <b>{t("panels.spells.costValue", { ap: d.ap })}</b>
              </div>
              <div>
                {t("panels.spells.range")}
                <b>{rangeText(d)}</b>
              </div>
              <div>
                {t("panels.spells.critical")}
                <b>
                  {d.critical > 0 ? `1/${d.critical}` : t("panels.spells.none")}
                </b>
              </div>
              <div>
                {t("panels.spells.perTurn")}
                <b>
                  {d.perTurn > 0 ? d.perTurn : t("panels.spells.unlimited")}
                </b>
              </div>
            </div>
            <div className={styles.effects}>
              <h4>{t("panels.spells.effects")}</h4>
              <ul>
                {d.effects.length === 0 ? (
                  <li>{t("panels.spells.noEffects")}</li>
                ) : (
                  d.effects.map((text) => <li key={text}>{text}</li>)
                )}
              </ul>
              {d.criticalEffects.length > 0 && (
                <>
                  <h4>{t("panels.spells.criticalHit")}</h4>
                  <ul className={styles.crit}>
                    {d.criticalEffects.map((text) => (
                      <li key={text}>{text}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </Window>
  );
}
