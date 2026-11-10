/**
 * Árbol genealógico de una montura (sprint 49, T5; H40). Sigue `MountAncestorsViewer.as`: quince
 * huecos, los 14 antepasados de la cadena más la montura, con la raza de cada uno (globo con el
 * nombre) y un interrogante para los desconocidos. Se abre con la lupa del retrato (`MOUNT_ANCESTORS`).
 *
 * Orden de la cadena (`Mount.kt:121-128`): padre y madre, los padres del padre y de la madre, y los
 * cuatro abuelos de cada rama. Se pinta de arriba abajo: bisabuelos, abuelos, padres y la montura.
 */

import type { MountAncestor, MountView } from "@dc/game-core";
import type { ReactElement } from "react";

import { Window } from "../../components/Window";
import { t } from "../../i18n";
import styles from "./MountPanel.module.css";
import { RaceSwatch } from "./RaceSwatch";

/** Índices de la cadena por fila, de arriba abajo. */
const ROWS: readonly (readonly number[])[] = [
  [6, 7, 8, 9, 10, 11, 12, 13],
  [2, 3, 4, 5],
  [0, 1],
];

export interface MountAncestorsWindowProps {
  mount: MountView;
  onClose: () => void;
}

function Slot({
  ancestor,
  label,
}: {
  ancestor: MountAncestor;
  label: string;
}): ReactElement {
  const name =
    ancestor.model === null
      ? t("mount.ancestors.unknown")
      : (ancestor.raceName ?? t("mount.unknownRace"));
  return (
    <li
      className={styles.ancestor}
      data-testid="mount-ancestor"
      data-known={ancestor.model !== null || undefined}
      title={`${label}: ${name}`}
    >
      {ancestor.model === null ? (
        <span className={styles.ancestorUnknown} aria-hidden="true">
          ?
        </span>
      ) : (
        <RaceSwatch colors={ancestor.raceColors} size="icon" />
      )}
      <small>{name}</small>
    </li>
  );
}

export function MountAncestorsWindow({
  mount,
  onClose,
}: MountAncestorsWindowProps): ReactElement {
  const labels = [
    t("mount.ancestors.greatGrandparents"),
    t("mount.ancestors.grandparents"),
    t("mount.ancestors.parents"),
  ];
  return (
    <Window
      id="mount-ancestors"
      title={t("mount.ancestors.title")}
      width={640}
      height={420}
      onClose={onClose}
      initialPosition={{ x: 320, y: 90 }}
    >
      <div className={styles.tree} data-testid="mount-ancestors">
        <b className={styles.treeName}>{mount.name}</b>
        {ROWS.map((row, i) => (
          <section key={labels[i]} aria-label={labels[i]}>
            <h5>{labels[i]}</h5>
            <ul className={styles.treeRow}>
              {row.map((index) => {
                const ancestor = mount.ancestors[index];
                return ancestor === undefined ? null : (
                  <Slot
                    key={index}
                    ancestor={ancestor}
                    label={labels[i] ?? ""}
                  />
                );
              })}
            </ul>
          </section>
        ))}
        <section aria-label={t("mount.ancestors.self")}>
          <h5>{t("mount.ancestors.self")}</h5>
          <ul className={styles.treeRow}>
            <Slot
              ancestor={{
                model: 1,
                raceName: mount.raceName,
                raceColors: mount.raceColors,
              }}
              label={t("mount.ancestors.self")}
            />
          </ul>
        </section>
      </div>
    </Window>
  );
}
