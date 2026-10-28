import { type ReactElement, useState } from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { t } from "../../i18n";
import styles from "./HeroesFlashImport.module.css";

export interface HeroesFlashImportReportEntry {
  file: string;
  imported: number;
  skipped: ReadonlyArray<{ path: string; reason: string }>;
}

/** Lo que el host ofrece: el selector de carpeta y la escritura van en el `main`. */
export interface HeroesFlashImportFlow {
  /** Rechaza con `Error(code)`; `cancelled` no enseña error. */
  preview(): Promise<{
    report: ReadonlyArray<HeroesFlashImportReportEntry>;
    hasExisting: boolean;
  }>;
  /** Escribe lo previsualizado y deja el estado en memoria al día. */
  apply(mode: "replace" | "merge"): Promise<{ settingsChanged: boolean }>;
}

type Phase =
  | { kind: "idle" }
  | { kind: "loading" }
  | {
      kind: "review";
      report: ReadonlyArray<HeroesFlashImportReportEntry>;
      hasExisting: boolean;
    }
  | { kind: "done"; settingsChanged: boolean };

function errorText(err: unknown): string {
  const code = err instanceof Error ? err.message : "";
  return code === "noFiles"
    ? t("heroes.import.errorNoFiles")
    : t("heroes.import.errorGeneric");
}

/**
 * «Importar desde el Héroes anterior» (sprint 32, T5): botón que abre el informe de lo que se
 * leyó del Héroes Flash y deja elegir «Reemplazar» o «Combinar» si ya hay datos.
 */
export function HeroesFlashImport({
  flow,
}: {
  flow: HeroesFlashImportFlow;
}): ReactElement {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [mode, setMode] = useState<"replace" | "merge">("merge");
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  const start = (): void => {
    setError(null);
    setPhase({ kind: "loading" });
    flow.preview().then(
      (value) => setPhase({ kind: "review", ...value }),
      (err: unknown) => {
        setPhase({ kind: "idle" });
        if (!(err instanceof Error && err.message === "cancelled")) {
          setError(errorText(err));
        }
      },
    );
  };

  const confirm = (): void => {
    setApplying(true);
    flow.apply(mode).then(
      (value) => {
        setApplying(false);
        setPhase({ kind: "done", settingsChanged: value.settingsChanged });
      },
      (err: unknown) => {
        setApplying(false);
        setPhase({ kind: "idle" });
        setError(errorText(err));
      },
    );
  };

  const close = (): void => setPhase({ kind: "idle" });
  const review = phase.kind === "review" ? phase : null;
  const nothing = review?.report.every((r) => r.imported === 0) === true;

  return (
    <div className={styles.root} data-heroes="flash-import">
      <Button
        variant="secondary"
        size="s"
        disabled={phase.kind === "loading"}
        onClick={start}
      >
        {t("heroes.import.button")}
      </Button>
      {error === null ? null : (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <Dialog
        open={review !== null}
        title={t("heroes.import.title")}
        description={t("heroes.import.description")}
        confirmLabel={t("heroes.import.confirm")}
        confirmDisabled={nothing}
        confirmLoading={applying}
        acceptOnEnter={false}
        width={520}
        onCancel={close}
        onConfirm={confirm}
      >
        {review === null ? null : (
          <div className={styles.body}>
            <ul
              className={styles.report}
              aria-label={t("heroes.import.report")}
            >
              {review.report.map((entry) => (
                <li key={entry.file}>
                  <strong>{entry.file}</strong>
                  <span>
                    {t("heroes.import.fileSummary", {
                      imported: entry.imported,
                      skipped: entry.skipped.length,
                    })}
                  </span>
                  {entry.skipped.length === 0 ? null : (
                    <ul className={styles.skipped}>
                      {entry.skipped.map((s) => (
                        <li key={`${s.path}|${s.reason}`}>
                          {s.path === "" ? s.reason : `${s.path}: ${s.reason}`}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            {nothing ? <p>{t("heroes.import.nothing")}</p> : null}
            {review.hasExisting && !nothing ? (
              <fieldset className={styles.mode}>
                <legend>{t("heroes.import.modeLabel")}</legend>
                <Button
                  variant={mode === "merge" ? "primary" : "secondary"}
                  size="s"
                  aria-pressed={mode === "merge"}
                  onClick={() => setMode("merge")}
                >
                  {t("heroes.import.merge")}
                </Button>
                <Button
                  variant={mode === "replace" ? "primary" : "secondary"}
                  size="s"
                  aria-pressed={mode === "replace"}
                  onClick={() => setMode("replace")}
                >
                  {t("heroes.import.replace")}
                </Button>
                <p className={styles.hint}>
                  {mode === "merge"
                    ? t("heroes.import.mergeHint")
                    : t("heroes.import.replaceHint")}
                </p>
              </fieldset>
            ) : null}
          </div>
        )}
      </Dialog>
      <Dialog
        open={phase.kind === "done"}
        title={t("heroes.import.doneTitle")}
        description={
          phase.kind === "done" && phase.settingsChanged
            ? t("heroes.import.doneRestart")
            : t("heroes.import.done")
        }
        confirmLabel={t("heroes.import.close")}
        hideConfirm
        cancelLabel={t("heroes.import.close")}
        onCancel={close}
        onConfirm={close}
      />
    </div>
  );
}
