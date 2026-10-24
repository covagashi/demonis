/**
 * Ventana «Clase secundaria» de Demonis (sprint 28, T6; referencia
 * `Demonis/docs/screenshots/classes-secondaires.png`, reglas en `DualClassManager.java:33-102`).
 *
 * Presentacional: recibe `demonis.dualClass`, la lista de clases ya resuelta (nombre, especialidad,
 * retrato) y `spellsOf` (hechizos de una clase con su icono) y manda `dualClassChoose` y
 * `dualClassRemove` por `onIntent` (`session.do`); la consulta `dualClassQuery` la lanza el host al
 * abrir. Elegir y quitar piden confirmación con `Dialog`. Las dos acciones están desactivadas en
 * combate (regla local, `intents/dualClass.ts`).
 */

import type { DualClassState, Intent, IntentResult } from "@dc/game-core";
import { type ReactElement, type ReactNode, useEffect, useState } from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import styles from "./DualClassWindow.module.css";

export interface DualClassInfo {
  id: number;
  name: string;
  /** Texto de «Especialidad». */
  specialty: string;
  /** Texto de la pestaña «Presentación». */
  description: string;
  modern: boolean;
  /** URL del retrato; `null` si no hay. */
  portrait: string | null;
}

export interface DualClassSpell {
  id: number;
  name: string;
  description: string;
  rank: number;
  minLevel: number | null;
  icon: ReactNode;
}

export interface DualClassWindowProps {
  /** `state.demonis.dualClass`; `null` mientras no llega el primer `YDC`. */
  dualClass: DualClassState | null;
  /** Clases históricas y modernas; la ventana las reparte en sus dos pestañas. */
  classes: readonly DualClassInfo[];
  /** Hechizos de la clase (21 históricas, 22 modernas). */
  spellsOf: (classId: number) => readonly DualClassSpell[];
  /** Hay pelea o intercambio en curso. */
  fighting: boolean;
  onIntent: (intent: Intent) => IntentResult;
  onClose: () => void;
}

/** Hechizos por página del paginador. */
export const DUAL_CLASS_PAGE_SIZE = 3;
const SKELETON_KEYS = ["a", "b", "c", "d", "e", "f", "g"] as const;

type Group = "historic" | "modern";
type Tab = "presentation" | "spells";

function nameOf(classes: readonly DualClassInfo[], id: number): string {
  if (id === 0) return t("panels.dualClass.none");
  return classes.find((c) => c.id === id)?.name ?? `#${id}`;
}

export function DualClassWindow({
  dualClass,
  classes,
  spellsOf,
  fighting,
  onIntent,
  onClose,
}: DualClassWindowProps): ReactElement {
  const [group, setGroup] = useState<Group>("historic");
  const [selected, setSelected] = useState<number | null>(null);
  const [tab, setTab] = useState<Tab>("presentation");
  const [page, setPage] = useState(0);
  const [confirm, setConfirm] = useState<"choose" | "remove" | null>(null);

  const inGroup = classes.filter((c) => c.modern === (group === "modern"));
  const current =
    classes.find((c) => c.id === selected) ?? inGroup[0] ?? classes[0] ?? null;

  // La lista arranca en la secundaria actual cuando la hay.
  const secondary = dualClass?.secondary ?? 0;
  useEffect(() => {
    if (secondary === 0) return;
    const info = classes.find((c) => c.id === secondary);
    if (info === undefined) return;
    setSelected(secondary);
    setGroup(info.modern ? "modern" : "historic");
  }, [secondary, classes]);

  const loading = dualClass === null;
  const allowed = dualClass?.allowed ?? [];
  const disabledFeature = dualClass !== null && allowed.length === 0;
  const pending = dualClass?.pending ?? null;
  const error = dualClass?.error ?? null;
  const spells = current === null ? [] : spellsOf(current.id);
  const pages = Math.max(1, Math.ceil(spells.length / DUAL_CLASS_PAGE_SIZE));
  const pageIndex = Math.min(page, pages - 1);
  const shown = spells.slice(
    pageIndex * DUAL_CLASS_PAGE_SIZE,
    (pageIndex + 1) * DUAL_CLASS_PAGE_SIZE,
  );
  const first = spells.length === 0 ? 0 : pageIndex * DUAL_CLASS_PAGE_SIZE + 1;
  const last = Math.min(spells.length, (pageIndex + 1) * DUAL_CLASS_PAGE_SIZE);

  const canChoose =
    !loading &&
    !fighting &&
    current !== null &&
    secondary === 0 &&
    allowed.includes(current.id) &&
    pending !== "remove";
  const canRemove =
    !loading && !fighting && secondary !== 0 && pending !== "choose";

  const accept = () => {
    const action = confirm;
    setConfirm(null);
    if (action === "choose" && current !== null) {
      onIntent({ type: "dualClassChoose", classId: current.id });
    } else if (action === "remove") {
      onIntent({ type: "dualClassRemove" });
    }
  };

  const fightTip = (node: ReactElement): ReactElement =>
    fighting ? (
      <Tooltip content={t("panels.dualClass.fightTip")}>
        <span className={styles.tipWrap}>{node}</span>
      </Tooltip>
    ) : (
      node
    );

  const statusOf = (id: number): { text: string; lock: boolean } => {
    if (dualClass === null) return { text: "", lock: false };
    if (id === dualClass.primary)
      return { text: t("panels.dualClass.primary"), lock: false };
    if (id === dualClass.secondary)
      return { text: t("panels.dualClass.current"), lock: false };
    if (!allowed.includes(id)) return { text: "", lock: true };
    return { text: "-", lock: false };
  };

  return (
    <Window
      id="dual-class"
      title={t("panels.dualClass.title")}
      width={880}
      height={640}
      onClose={onClose}
    >
      <div className={styles.root} data-testid="dual-class">
        <header className={styles.top}>
          <div className={styles.names}>
            <span>
              {t("panels.dualClass.mainIs", {
                name:
                  dualClass === null
                    ? "..."
                    : nameOf(classes, dualClass.primary),
              })}
            </span>
            <span>
              {t("panels.dualClass.secondaryIs", {
                name: loading ? "..." : nameOf(classes, secondary),
              })}
            </span>
          </div>
          <p className={styles.hint}>{t("panels.dualClass.hint")}</p>
        </header>

        {error !== null && (
          <div className={styles.error} role="alert" data-testid="dual-error">
            {error}
          </div>
        )}
        {disabledFeature && (
          <div className={styles.notice} role="status" data-testid="dual-off">
            {t("panels.dualClass.disabled")}
          </div>
        )}

        <div className={styles.columns}>
          <div className={styles.left}>
            <div className={styles.groups} role="tablist">
              {(["historic", "modern"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  role="tab"
                  aria-selected={group === g}
                  className={styles.group}
                  data-active={group === g || undefined}
                  onClick={() => {
                    setGroup(g);
                    setSelected(null);
                    setPage(0);
                  }}
                >
                  {t(`panels.dualClass.group.${g}`)}
                </button>
              ))}
            </div>
            <ul className={styles.list}>
              {loading
                ? SKELETON_KEYS.map((key) => (
                    <li
                      key={key}
                      className={styles.rowSkeleton}
                      aria-hidden="true"
                    />
                  ))
                : inGroup.map((c) => {
                    const status = statusOf(c.id);
                    return (
                      <li key={c.id}>
                        <button
                          type="button"
                          className={styles.row}
                          data-testid="dual-row"
                          data-class={c.id}
                          data-locked={status.lock || undefined}
                          aria-current={current?.id === c.id || undefined}
                          onClick={() => {
                            setSelected(c.id);
                            setPage(0);
                          }}
                        >
                          <span className={styles.rowName}>{c.name}</span>
                          {status.lock ? (
                            <span
                              className={styles.lock}
                              data-part="lock"
                              role="img"
                              aria-label={t("panels.dualClass.locked")}
                              title={t("panels.dualClass.locked")}
                            >
                              {"\u{1F512}"}
                            </span>
                          ) : (
                            <span className={styles.status}>{status.text}</span>
                          )}
                        </button>
                      </li>
                    );
                  })}
            </ul>
          </div>

          <section className={styles.right}>
            {current === null || loading ? (
              <div className={styles.rightSkeleton} aria-hidden="true" />
            ) : (
              <>
                <div className={styles.header}>
                  <h2 className={styles.className}>{current.name}</h2>
                  {secondary === 0 && (
                    <div>
                      {fightTip(
                        <Button
                          variant="primary"
                          loading={pending === "choose"}
                          disabled={!canChoose}
                          onClick={() => setConfirm("choose")}
                        >
                          {t("panels.dualClass.choose")}
                        </Button>,
                      )}
                    </div>
                  )}
                </div>
                <div className={styles.tabs} role="tablist">
                  {(["presentation", "spells"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      role="tab"
                      aria-selected={tab === k}
                      className={styles.tab}
                      data-active={tab === k || undefined}
                      onClick={() => setTab(k)}
                    >
                      {t(`panels.dualClass.tab.${k}`)}
                    </button>
                  ))}
                </div>
                {tab === "presentation" ? (
                  <div className={styles.presentation}>
                    <div className={styles.portraitBox}>
                      <div className={styles.portrait}>
                        {current.portrait !== null && (
                          <img
                            src={current.portrait}
                            alt=""
                            draggable={false}
                          />
                        )}
                      </div>
                      <span className={styles.kind}>
                        {t(
                          current.modern
                            ? "panels.dualClass.kind.modern"
                            : "panels.dualClass.kind.historic",
                        )}
                      </span>
                    </div>
                    <div className={styles.info}>
                      <h3 className={styles.infoTitle}>
                        {t("panels.dualClass.specialty")}
                      </h3>
                      <p className={styles.specialty}>{current.specialty}</p>
                      <p className={styles.description}>
                        {current.description}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className={styles.spells}>
                    <ul className={styles.spellList}>
                      {shown.map((s) => (
                        <li key={s.id}>
                          <Tooltip
                            side="left"
                            disabled={s.description === ""}
                            content={s.description}
                          >
                            <div
                              className={styles.spell}
                              data-testid="dual-spell"
                            >
                              <span className={styles.spellIcon}>{s.icon}</span>
                              <span className={styles.spellText}>
                                <span className={styles.spellName}>
                                  {s.name}
                                </span>
                                <span className={styles.spellMeta}>
                                  {s.minLevel === null
                                    ? t("panels.dualClass.rank", {
                                        rank: s.rank,
                                      })
                                    : t("panels.dualClass.rankLevel", {
                                        rank: s.rank,
                                        level: s.minLevel,
                                      })}
                                </span>
                              </span>
                            </div>
                          </Tooltip>
                        </li>
                      ))}
                    </ul>
                    <div className={styles.pager}>
                      <Button
                        size="s"
                        variant="primary"
                        disabled={pageIndex === 0}
                        aria-label={t("panels.dualClass.prev")}
                        onClick={() => setPage(pageIndex - 1)}
                      >
                        {"<"}
                      </Button>
                      <span data-testid="dual-pager">
                        {t("panels.dualClass.pager", {
                          first,
                          last,
                          total: spells.length,
                        })}
                      </span>
                      <Button
                        size="s"
                        variant="primary"
                        disabled={pageIndex >= pages - 1}
                        aria-label={t("panels.dualClass.next")}
                        onClick={() => setPage(pageIndex + 1)}
                      >
                        {">"}
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        <footer className={styles.foot}>
          <span>
            {t("panels.dualClass.currentIs", {
              name: loading ? "..." : nameOf(classes, secondary),
            })}
          </span>
          {fightTip(
            <Button
              className={styles.remove}
              loading={pending === "remove"}
              disabled={!canRemove}
              onClick={() => setConfirm("remove")}
            >
              {t("panels.dualClass.remove")}
            </Button>,
          )}
        </footer>
      </div>

      <Dialog
        open={confirm === "choose"}
        title={t("panels.dualClass.confirmChoose", {
          name: current?.name ?? "",
        })}
        confirmLabel={t("panels.dualClass.choose")}
        onCancel={() => setConfirm(null)}
        onConfirm={accept}
      />
      <Dialog
        open={confirm === "remove"}
        title={t("panels.dualClass.confirmRemoveTitle")}
        description={t("panels.dualClass.confirmRemove")}
        confirmLabel={t("panels.dualClass.remove")}
        tone="danger"
        onCancel={() => setConfirm(null)}
        onConfirm={accept}
      />
    </Window>
  );
}
