/**
 * «Olvidar un hechizo» (sprint 47, H04; `SpellForget` del Flash). El servidor la abre con `SF+`
 * (Dopeul, pergamino u orden MJ): se elige un hechizo de nivel 2 o más, vuelve al nivel 1 y
 * devuelve sus puntos de hechizo. Cancelar manda `SF-1`; sin eso el personaje se quedaba en la
 * acción de olvidar hasta reconectar.
 */

import { type ReactElement, useState } from "react";

import { Dialog } from "../../components/Dialog";
import { t } from "../../i18n";
import styles from "./ForgetSpellDialog.module.css";

export interface ForgetSpellRow {
  id: number;
  name: string;
  level: number;
}

export interface ForgetSpellDialogProps {
  /** Hechizos del personaje; solo se ofrecen los de nivel 2 o más. */
  spells: readonly ForgetSpellRow[];
  onForget: (spellId: number) => void;
  onCancel: () => void;
}

export function ForgetSpellDialog({
  spells,
  onForget,
  onCancel,
}: ForgetSpellDialogProps): ReactElement {
  const rows = spells.filter((s) => s.level > 1);
  const [chosen, setChosen] = useState<number | null>(null);
  // Sprint 53 (diseño 6): el Flash pregunta otra vez antes de olvidar (`SpellForget.as:67-70`).
  const [asking, setAsking] = useState(false);
  const chosenRow = rows.find((row) => row.id === chosen);
  return (
    <>
      <Dialog
        open
        title={t("panels.spells.forget.title")}
        description={t("panels.spells.forget.description")}
        confirmLabel={t("panels.spells.forget.confirm")}
        confirmDisabled={chosen === null}
        tone="danger"
        onConfirm={() => {
          if (chosen !== null) setAsking(true);
        }}
        onCancel={onCancel}
      >
        {rows.length === 0 ? (
          <p>{t("panels.spells.forget.empty")}</p>
        ) : (
          <ul
            className={styles.list}
            aria-label={t("panels.spells.forget.title")}
          >
            {rows.map((row) => (
              <li key={row.id}>
                <label className={styles.row}>
                  <input
                    type="radio"
                    name="forget-spell"
                    checked={chosen === row.id}
                    onChange={() => setChosen(row.id)}
                  />
                  <span>{row.name}</span>
                  <small>
                    {t("panels.spells.forget.level", { level: row.level })}
                  </small>
                </label>
              </li>
            ))}
          </ul>
        )}
      </Dialog>
      <Dialog
        open={asking && chosenRow !== undefined}
        title={t("panels.spells.forget.sureTitle")}
        description={t("panels.spells.forget.sure", {
          name: chosenRow?.name ?? "",
        })}
        confirmLabel={t("panels.spells.forget.confirm")}
        tone="danger"
        onConfirm={() => {
          setAsking(false);
          if (chosen !== null) onForget(chosen);
        }}
        onCancel={() => setAsking(false)}
      />
    </>
  );
}
