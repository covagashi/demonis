/**
 * Fabricación con bolsa y banco (sprint 48, H58). Es la vista por defecto del taller en el Flash de
 * Demonis (`DemonisBankCraft.mount`, «Fabrication · Sac + Banque»): a la izquierda las recetas del
 * oficio con buscador; a la derecha la elegida, la cantidad (1 a 100), «Firmar (niv. 100)», la tabla
 * de ingredientes (requerido, bolsa, banco, total) y «Fabricar»; debajo, el banco en solo lectura.
 * «Taller clásico» vuelve a la mesa de siempre. Presentacional: la app pasa la vista y despacha
 * `bankCraftMake`; sin respuesta en 10 s se bloquea como el Flash («no relances»).
 */

import type { BankCraftIngredientView, BankCraftView } from "@dc/game-core";
import { BANK_CRAFT_MAX_COUNT } from "@dc/game-core";
import { type ReactElement, type ReactNode, useEffect, useState } from "react";

import { Button } from "../../components/Button";
import { ItemSlot } from "../../components/ItemSlot";
import { NumberInput } from "../../components/NumberInput";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import styles from "./BankCraftWindow.module.css";

export interface BankCraftWindowProps {
  view: BankCraftView;
  /** Nombre del objeto interactivo o de la habilidad, para el título. */
  title: string;
  ingredientsOf: (
    template: number,
    count: number,
    signed: boolean,
  ) => BankCraftIngredientView[];
  iconFor?: ((templateId: number) => string | null) | undefined;
  medallion?: ReactNode;
  onMake: (order: { template: number; count: number; signed: boolean }) => void;
  onClassic: () => void;
  onClose: () => void;
}

/** Espera máxima de una confirmación (`DemonisBankCraft.send`, 10 000 ms). */
export const BANK_CRAFT_TIMEOUT_MS = 10_000;

function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");
}

export function BankCraftWindow({
  view,
  title,
  ingredientsOf,
  iconFor,
  medallion,
  onMake,
  onClassic,
  onClose,
}: BankCraftWindowProps): ReactElement {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [count, setCount] = useState(1);
  const [signed, setSigned] = useState(false);
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    if (!view.pending) {
      setTimedOut(false);
      return undefined;
    }
    const handle = setTimeout(() => setTimedOut(true), BANK_CRAFT_TIMEOUT_MS);
    return () => clearTimeout(handle);
  }, [view.pending]);

  const needle = fold(query.trim());
  const recipes = view.recipes.filter(
    (r) => needle === "" || fold(r.name).includes(needle),
  );
  const recipe = view.recipes.find((r) => r.template === selected) ?? null;
  const canSign = view.level === 100;
  const sign = signed && canSign;
  const ingredients =
    recipe === null ? [] : ingredientsOf(recipe.template, count, sign);
  const blocked = view.blocked || timedOut;
  const busy = view.pending || blocked;
  const canMake =
    recipe !== null &&
    recipe.supported &&
    recipe.cases + (sign ? 1 : 0) <= view.slots &&
    count >= 1 &&
    count <= BANK_CRAFT_MAX_COUNT &&
    ingredients.every((i) => i.enough) &&
    !busy;
  const icon = (template: number) => iconFor?.(template) ?? "";

  const notice = timedOut
    ? t("craft.bank.timeout")
    : view.pending
      ? t("craft.bank.pending")
      : recipe !== null && !recipe.supported
        ? t("craft.bank.unsupported")
        : (view.notice ?? t("craft.bank.hint"));
  const result = view.result;

  return (
    <Window
      id="craft"
      title={t("craft.bank.title", { name: title })}
      width={820}
      height={560}
      initialPosition={{ x: 180, y: 40 }}
      onClose={onClose}
      footer={
        <>
          <span
            className={styles.notice}
            data-blocked={blocked || undefined}
            role="status"
          >
            {notice}
          </span>
          <Button variant="secondary" disabled={busy} onClick={onClassic}>
            {t("craft.bank.classic")}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {t("craft.close")}
          </Button>
        </>
      }
    >
      <div className={styles.root}>
        <section className={styles.list} aria-label={t("craft.bank.recipes")}>
          <h3>
            {medallion != null && (
              <span className={styles.medallion}>{medallion}</span>
            )}
            {t("craft.bank.recipesLevel", {
              level: view.level === null ? "…" : view.level,
            })}
          </h3>
          <input
            type="search"
            className={styles.search}
            placeholder={t("craft.bank.search")}
            aria-label={t("craft.bank.search")}
            value={query}
            disabled={busy}
            onChange={(event) => setQuery(event.target.value)}
          />
          <ul className={styles.recipes}>
            {recipes.map((r) => (
              <li key={r.template}>
                <button
                  type="button"
                  data-testid="bank-recipe"
                  data-selected={r.template === selected || undefined}
                  disabled={busy}
                  onClick={() => setSelected(r.template)}
                >
                  <span className={styles.icon} aria-hidden="true">
                    {icon(r.template) !== "" && (
                      <img src={icon(r.template)} alt="" draggable={false} />
                    )}
                  </span>
                  <span>{r.name}</span>
                </button>
              </li>
            ))}
            {recipes.length === 0 && (
              <li className={styles.empty}>{t("craft.bank.noRecipes")}</li>
            )}
          </ul>
        </section>
        <section className={styles.work} aria-label={t("craft.bank.work")}>
          <h3>{recipe === null ? t("craft.bank.pick") : recipe.name}</h3>
          {recipe !== null && (
            <>
              <div className={styles.output}>
                <ItemSlot
                  item={{ icon: icon(recipe.template), name: recipe.name }}
                />
                <p data-testid="bank-result">
                  {result !== null && result.template === recipe.template
                    ? t(
                        result.success
                          ? "craft.bank.resultOk"
                          : "craft.bank.resultFail",
                        { count: result.count, xp: result.xp },
                      )
                    : t("craft.bank.expected", { count })}
                </p>
              </div>
              <div className={styles.controls}>
                <NumberInput
                  label={t("craft.bank.quantity")}
                  min={1}
                  max={BANK_CRAFT_MAX_COUNT}
                  value={count}
                  disabled={busy}
                  onValueChange={(value) => setCount(value ?? 1)}
                />
                <Button
                  size="s"
                  variant={sign ? "confirm" : "secondary"}
                  disabled={!canSign || busy}
                  aria-pressed={sign}
                  onClick={() => setSigned(!signed)}
                >
                  {t("craft.bank.sign")}
                </Button>
              </div>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>{t("craft.bank.col.item")}</th>
                    <th>{t("craft.bank.col.need")}</th>
                    <th>{t("craft.bank.col.bag")}</th>
                    <th>{t("craft.bank.col.bank")}</th>
                    <th>{t("craft.bank.col.total")}</th>
                  </tr>
                </thead>
                <tbody>
                  {ingredients.map((i) => (
                    <tr
                      key={i.template}
                      data-testid="bank-ingredient"
                      data-missing={!i.enough || undefined}
                    >
                      <td>
                        <span className={styles.icon} aria-hidden="true">
                          {icon(i.template) !== "" && (
                            <img
                              src={icon(i.template)}
                              alt=""
                              draggable={false}
                            />
                          )}
                        </span>
                        {i.name}
                      </td>
                      <td>{formatNumber(i.need)}</td>
                      <td>{formatNumber(i.bag)}</td>
                      <td>{formatNumber(i.bank)}</td>
                      <td>{formatNumber(i.bag + i.bank)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Button
                variant="primary"
                disabled={!canMake}
                loading={view.pending && !timedOut}
                onClick={() =>
                  onMake({ template: recipe.template, count, signed: sign })
                }
              >
                {t("craft.bank.make")}
              </Button>
            </>
          )}
          <h4 className={styles.bankTitle}>{t("craft.bank.bankTitle")}</h4>
          <div className={styles.bank}>
            {view.bankStock.length === 0 ? (
              <p className={styles.empty}>{t("craft.bank.bankEmpty")}</p>
            ) : (
              view.bankStock.map((s) => (
                <span key={s.template} title={s.name}>
                  <ItemSlot
                    item={{
                      icon: icon(s.template),
                      name: s.name,
                      quantity: s.quantity,
                    }}
                  />
                </span>
              ))
            )}
          </div>
        </section>
      </div>
    </Window>
  );
}
