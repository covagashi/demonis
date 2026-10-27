/**
 * Taller de forjamagia moderno de Demonis (sprint 26, T6; referencia
 * `Demonis/docs/screenshots/forgemagie-moderne.png`, comportamiento en
 * `fm-hdv-1855.html`, «Taller de forjamagia»).
 *
 * Tres columnas: historial de intentos y rejilla de runas (izquierda); objeto con ranuras Runa y
 * Firma, «Fusionar una vez», «Fusionar todo» / «Detener (N)» y tabla Min · Max · Efectos · Modif ·
 * Runa · Pa · Ra (centro); equipamientos admisibles, pods y kamas (derecha).
 *
 * Presentacional: recibe `selectFmView` y solo manda intenciones `fm*` por `onIntent`. Clic en una
 * fila elige el efecto sin fusionar; clic en una celda Runa, Pa o Ra elige esa runa. El atajo `mergeRune`
 * (`Enter` por defecto, configurable) con el foco en la ventana y fuera de un control es «Fusionar
 * una vez», como en el sprint 26; `Esc` y la «x» llaman a `onClose`
 * (la app manda `fmClose`). Con un resultado incierto un velo tapa el centro y solo queda «Cerrar».
 */

import {
  FM_RUNES,
  FM_SIGNATURE_TEMPLATE,
  type FmStopReason,
  type FmView,
  type FmViewRow,
  type FmViewRune,
  type Intent,
  type IntentResult,
  rarityName,
} from "@dc/game-core";
import type { ReactElement } from "react";

import { Button } from "../../components/Button";
import { Gauge } from "../../components/Gauge";
import { type ItemRarity, ItemSlot } from "../../components/ItemSlot";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { formatNumber } from "../../format";
import { t } from "../../i18n";
import { useShortcut } from "../../shortcuts/useShortcut";
import { FmHistory } from "./FmHistory";
import styles from "./FmWindow.module.css";

export interface FmWindowProps {
  view: FmView;
  /** `session.do` de la sesión activa. */
  onIntent: (intent: Intent) => IntentResult;
  /** «x», Esc y «Cerrar»: la app manda `fmClose`. */
  onClose: () => void;
  /** URL del icono de una plantilla; `null` mientras no ha cargado. */
  iconFor?: (templateId: number) => string | null;
}

const SKELETON_ROWS = 4;
const SKELETON_SLOTS = 10;

export function rarityOf(tier: number): ItemRarity {
  return rarityName(tier);
}

/** «+3», «-2» o «-» (sin Modif o dentro de los límites). */
export function formatModif(modif: number | null): string {
  if (modif === null || modif === 0) return "-";
  return modif > 0 ? `+${modif}` : `-${Math.abs(modif)}`;
}

function stopText(reason: FmStopReason, notice: string | null): string {
  if (reason === "refused") {
    return t("panels.fm.stopped.refused", { notice: notice ?? "" }).replace(
      /:\s*$/u,
      "",
    );
  }
  return t(`panels.fm.stopped.${reason}`);
}

export function FmWindow({
  view,
  onIntent,
  onClose,
  iconFor,
}: FmWindowProps): ReactElement {
  const opening = view.phase === "opening";
  const uncertain = view.phase === "uncertain";
  const attempting = view.phase === "attempting";
  const locked = uncertain;
  const runeNames = new Map(view.runesGrid.map((r) => [r.template, r]));
  const selectedRune = view.runesGrid.find((r) => r.selected) ?? null;
  const selectedTemplate = selectedRune?.template ?? null;
  const icon = (templateId: number): string => iconFor?.(templateId) ?? "";

  // Motivo por el que no se puede fusionar (tooltip de los botones).
  const blockReason = ((): string | null => {
    if (view.canAttempt) return null;
    if (attempting) return t("panels.fm.busy");
    if (view.object === null) return t("panels.fm.pickObject");
    if (view.runeLabel === null) return t("panels.fm.pickRune");
    if (selectedRune === null || selectedRune.total <= 0)
      return t("panels.fm.runeOut");
    return null;
  })();

  const attempt = (): void => {
    if (!view.canAttempt) return;
    onIntent({ type: "fmAttempt" });
  };

  // Atajo `mergeRune` (`Enter` por defecto, sprint 30): «Fusionar una vez» solo con el foco dentro
  // del taller; en un botón o un campo la tecla es suya (elegir la runa, la fila…), como en el
  // sprint 26. Fuera del taller (el mundo, otra ventana) no se fusiona.
  useShortcut(
    "mergeRune",
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return false;
      if (target.closest("[data-fm-root]") === null) return false;
      if (target.closest("button, input, textarea, select, tr") !== null) {
        return false;
      }
      attempt();
    },
    { context: "fm" },
  );

  // Pie: aviso del servidor, motivo de parada de la serie o el texto por defecto.
  const footer = ((): { text: string; tone: "danger" | "muted" | "info" } => {
    if (uncertain) return { text: view.notice ?? "", tone: "danger" };
    if (
      !view.seriesActive &&
      view.seriesStopReason !== null &&
      view.seriesStopReason !== "uncertain"
    ) {
      return {
        text: stopText(view.seriesStopReason, view.notice),
        tone: view.seriesStopReason === "refused" ? "danger" : "info",
      };
    }
    if (view.notice !== null && view.notice !== "") {
      return {
        text: t("panels.fm.refused", { notice: view.notice }),
        tone: "danger",
      };
    }
    return { text: t("panels.fm.footer"), tone: "muted" };
  })();

  const specialButton = (
    <Tooltip
      content={t("panels.fm.specialLocked")}
      disabled={view.canNative}
      side="bottom"
    >
      <Button
        variant="primary"
        size="s"
        className={styles.special}
        disabled={!view.canNative}
        onClick={() => onIntent({ type: "fmToNative" })}
      >
        {t("panels.fm.special")}
      </Button>
    </Tooltip>
  );

  const runeCell = (row: FmViewRow, index: number): ReactElement | null => {
    const cell = row.runes[index] ?? null;
    if (cell === null) return <span className={styles.cellBlank} />;
    const known = runeNames.get(cell.template);
    // Una runa agotada deja de llegar en `runes`: el nombre sale entonces de la tabla estática.
    const name =
      known?.name ??
      FM_RUNES.find((r) => r.template === cell.template)?.name ??
      `#${cell.template}`;
    const total = cell.inventory + cell.bank;
    if (!cell.available) {
      return (
        <ItemSlot
          item={{ icon: "", marker: "-", name }}
          size="s"
          disabled
          ariaLabel={t("panels.fm.cellOut", { name })}
        />
      );
    }
    return (
      <Tooltip
        content={
          <span className={styles.tip}>
            <b>{name}</b>
            <span>
              {t("panels.fm.runeStock", {
                inventory: formatNumber(cell.inventory),
                bank: formatNumber(cell.bank),
              })}
            </span>
          </span>
        }
      >
        <span className={styles.tipTarget}>
          <ItemSlot
            item={{ icon: icon(cell.template), name, quantity: total }}
            size="s"
            selected={cell.template === selectedTemplate}
            disabled={locked || attempting}
            ariaLabel={t("panels.fm.runeSlot", {
              name,
              total: formatNumber(total),
            })}
            onClick={(event) => {
              event.stopPropagation();
              onIntent({ type: "fmSelectRune", template: cell.template });
            }}
          />
        </span>
      </Tooltip>
    );
  };

  const selectRow = (row: FmViewRow): void => {
    if (locked || row.kind === "weapon") return;
    onIntent({ type: "fmSelectEffect", effectId: row.effectId });
  };

  const tableBody = ((): ReactElement => {
    if (opening) {
      return (
        <tbody className={styles.rows} aria-busy="true">
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: filas fijas sin identidad
            <tr key={i} className={styles.skeletonRow}>
              <td />
            </tr>
          ))}
        </tbody>
      );
    }
    if (view.object === null) {
      return (
        <tbody className={styles.rows}>
          <tr>
            <td className={styles.empty} colSpan={7}>
              {view.equipmentGrid.length === 0
                ? t("panels.fm.noEquipment")
                : t("panels.fm.pickObject")}
            </td>
          </tr>
        </tbody>
      );
    }
    return (
      <tbody className={styles.rows}>
        {view.rows.map((row) => (
          <tr
            key={row.effectId}
            tabIndex={row.kind === "weapon" || locked ? -1 : 0}
            data-selected={row.selected || undefined}
            data-kind={row.kind}
            className={styles.row}
            data-testid="fm-row"
            onClick={() => selectRow(row)}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return;
              if (event.key === " " || event.key === "Enter") {
                event.preventDefault();
                selectRow(row);
              }
            }}
          >
            <td className={styles.num}>{row.min ?? "-"}</td>
            <td className={styles.num}>{row.max ?? "-"}</td>
            <td className={styles.effect}>{row.text}</td>
            <td
              className={styles.modif}
              data-sign={
                row.modif === null || row.modif === 0
                  ? undefined
                  : row.modif > 0
                    ? "plus"
                    : "minus"
              }
            >
              {formatModif(row.modif)}
            </td>
            {[0, 1, 2].map((i) => (
              <td key={i} className={styles.runeCell}>
                {row.kind === "weapon" ? null : runeCell(row, i)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    );
  })();

  const signature = view.signature;
  const signatureTip = signature.available
    ? signature.selected
      ? t("panels.fm.signatureOn")
      : t("panels.fm.signatureOff")
    : signature.reason === "missing"
      ? t("panels.fm.signatureMissing")
      : t("panels.fm.signatureLevel");

  const runeGrid = (rune: FmViewRune): ReactElement => (
    <Tooltip
      key={rune.template}
      content={
        <span className={styles.tip}>
          <b>{rune.name}</b>
          <span>
            {t("panels.fm.runeStock", {
              inventory: formatNumber(rune.inventory),
              bank: formatNumber(rune.bank),
            })}
          </span>
        </span>
      }
    >
      <span className={styles.tipTarget}>
        <ItemSlot
          item={{
            icon: icon(rune.iconRef),
            name: rune.name,
            quantity: rune.total,
          }}
          size="s"
          selected={rune.selected}
          disabled={locked || attempting || rune.total <= 0}
          ariaLabel={t("panels.fm.runeSlot", {
            name: rune.name,
            total: formatNumber(rune.total),
          })}
          onClick={() =>
            onIntent({ type: "fmSelectRune", template: rune.template })
          }
        />
      </span>
    </Tooltip>
  );

  return (
    <Window
      id="fm"
      title={t("panels.fm.title")}
      width={960}
      height={610}
      initialPosition={{ x: 312, y: 40 }}
      initialFocus="[data-fm-root]"
      headerActions={specialButton}
      onClose={onClose}
    >
      <div
        className={styles.root}
        data-fm-root=""
        data-phase={view.phase}
        data-shortcut-context="fm"
        tabIndex={-1}
      >
        {/* ---- Izquierda: historial y runas ---- */}
        <div className={styles.left}>
          <section className={styles.box} aria-label={t("panels.fm.history")}>
            <header className={styles.banner}>
              <h3>{t("panels.fm.history")}</h3>
              <Button
                variant="primary"
                size="s"
                className={styles.clear}
                disabled={locked || view.history.length === 0}
                onClick={() => onIntent({ type: "fmClearHistory" })}
              >
                {t("panels.fm.clearLogs")}
              </Button>
            </header>
            <FmHistory history={view.history} iconFor={iconFor} />
          </section>
          <section
            className={`${styles.box} ${styles.runesBox}`}
            aria-label={t("panels.fm.runes")}
          >
            <header className={styles.banner}>
              <h3>{t("panels.fm.runes")}</h3>
            </header>
            <div className={styles.runeGrid} data-testid="fm-runes">
              {opening
                ? Array.from({ length: SKELETON_SLOTS }, (_, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: huecos fijos sin identidad
                    <span key={i} className={styles.skeletonSlot} />
                  ))
                : view.runesGrid.map(runeGrid)}
              {!opening && view.runesGrid.length === 0 && (
                <p className={styles.gridEmpty}>{t("panels.fm.runesEmpty")}</p>
              )}
            </div>
          </section>
        </div>

        {/* ---- Centro: objeto, botones y tabla ---- */}
        <div className={styles.center}>
          <div className={styles.card}>
            <span className={styles.objectIcon}>
              {view.object !== null && icon(view.object.iconRef) !== "" && (
                <img src={icon(view.object.iconRef)} alt="" draggable={false} />
              )}
            </span>
            <div className={styles.objectText}>
              {view.object === null ? (
                <p className={styles.cardEmpty}>
                  {opening
                    ? t("panels.fm.loading")
                    : view.equipmentGrid.length === 0
                      ? t("panels.fm.noEquipment")
                      : t("panels.fm.pickObject")}
                </p>
              ) : (
                <>
                  <b className={styles.objectName}>{view.object.name}</b>
                  <span className={styles.residual}>
                    {t("panels.fm.residual")}
                  </span>
                  <span className={styles.puit} data-testid="fm-puit">
                    {formatNumber(view.object.puit)}
                  </span>
                </>
              )}
            </div>
            <div className={styles.slots}>
              <div className={styles.slotBox}>
                <span>{t("panels.fm.slotRune")}</span>
                <ItemSlot
                  item={
                    selectedTemplate === null
                      ? null
                      : {
                          icon: icon(selectedTemplate),
                          name: view.runeLabel ?? "",
                        }
                  }
                  disabled={locked}
                  ariaLabel={view.runeLabel ?? t("panels.fm.noRuneChosen")}
                />
              </div>
              <div className={styles.slotBox}>
                <span>{t("panels.fm.slotSignature")}</span>
                <Tooltip content={signatureTip}>
                  <span className={styles.tipTarget}>
                    <ItemSlot
                      item={
                        signature.selected && signature.guid !== null
                          ? {
                              icon: icon(FM_SIGNATURE_TEMPLATE),
                              name: t("panels.fm.slotSignature"),
                            }
                          : null
                      }
                      selected={signature.selected}
                      disabled={!signature.available || locked || attempting}
                      ariaLabel={t("panels.fm.slotSignature")}
                      onClick={() =>
                        onIntent({
                          type: "fmSelectSignature",
                          guid: signature.selected ? null : signature.guid,
                        })
                      }
                    />
                  </span>
                </Tooltip>
              </div>
            </div>
          </div>

          <div className={styles.actions}>
            <Tooltip
              content={blockReason ?? ""}
              disabled={blockReason === null}
            >
              <Button
                variant="primary"
                className={styles.merge}
                disabled={!view.canAttempt}
                loading={attempting}
                onClick={attempt}
              >
                {t("panels.fm.mergeOnce")}
              </Button>
            </Tooltip>
            {view.seriesActive ? (
              <Button
                variant="danger"
                className={styles.merge}
                disabled={locked}
                onClick={() => onIntent({ type: "fmSeriesStop" })}
              >
                {t("panels.fm.stop", { n: view.seriesDone })}
              </Button>
            ) : (
              <Tooltip
                content={blockReason ?? ""}
                disabled={blockReason === null}
              >
                <Button
                  variant="primary"
                  className={styles.merge}
                  disabled={!view.canSeries}
                  onClick={() => onIntent({ type: "fmSeriesStart" })}
                >
                  {t("panels.fm.mergeAll")}
                </Button>
              </Tooltip>
            )}
          </div>

          <p
            className={styles.runeLabel}
            data-empty={view.runeLabel === null || undefined}
          >
            {view.runeLabel ?? t("panels.fm.pickRune")}
          </p>

          <table className={styles.table} aria-label={t("panels.fm.table")}>
            <thead>
              <tr className={styles.head}>
                <th>{t("panels.fm.col.min")}</th>
                <th>{t("panels.fm.col.max")}</th>
                <th>{t("panels.fm.col.effects")}</th>
                <th>{t("panels.fm.col.modif")}</th>
                <th>{t("panels.fm.col.rune")}</th>
                <th>{t("panels.fm.col.pa")}</th>
                <th>{t("panels.fm.col.ra")}</th>
              </tr>
            </thead>
            {tableBody}
          </table>

          <div
            className={styles.footer}
            data-tone={footer.tone}
            role="status"
            aria-live="polite"
            data-testid="fm-footer"
          >
            <span>{footer.text}</span>
            {view.phase === "refusedLocked" && (
              <Button size="s" onClick={() => onIntent({ type: "fmRead" })}>
                {t("panels.fm.reread")}
              </Button>
            )}
          </div>

          {uncertain && (
            <div
              className={styles.veil}
              role="alertdialog"
              aria-label={t("panels.fm.uncertain")}
            >
              <div className={styles.veilCard}>
                <b>{t("panels.fm.uncertain")}</b>
                <p>{view.notice}</p>
                <Button variant="primary" onClick={onClose}>
                  {t("panels.fm.close")}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* ---- Derecha: equipamientos, pods y kamas ---- */}
        <section
          className={`${styles.box} ${styles.right}`}
          aria-label={t("panels.fm.equipment")}
        >
          <header className={styles.banner}>
            <h3>{t("panels.fm.equipment")}</h3>
          </header>
          <div className={styles.equipGrid} data-testid="fm-equipment">
            {opening
              ? Array.from({ length: SKELETON_SLOTS }, (_, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: huecos fijos sin identidad
                  <span key={i} className={styles.skeletonSlot} />
                ))
              : view.equipmentGrid.map((e) => (
                  <Tooltip key={e.guid} content={e.name}>
                    <span className={styles.tipTarget}>
                      <ItemSlot
                        item={{
                          icon: icon(e.iconRef),
                          name: e.name,
                          rarity: rarityOf(e.rarity.tier),
                        }}
                        selected={e.selected}
                        disabled={locked || attempting}
                        ariaLabel={e.name}
                        onClick={() =>
                          onIntent({ type: "fmSelectObject", guid: e.guid })
                        }
                      />
                    </span>
                  </Tooltip>
                ))}
            {!opening && view.equipmentGrid.length === 0 && (
              <p className={styles.gridEmpty}>{t("panels.fm.noEquipment")}</p>
            )}
          </div>
          <div className={styles.purse}>
            <Gauge
              kind="pods"
              value={view.pods.used}
              max={view.pods.max}
              ariaLabel={t("panels.fm.pods")}
            />
            <span
              className={styles.kamas}
              title={t("panels.fm.kamasLabel")}
              data-testid="fm-kamas"
            >
              {t("panels.fm.kamas", { amount: formatNumber(view.kamas) })}
            </span>
          </div>
        </section>
      </div>
    </Window>
  );
}
