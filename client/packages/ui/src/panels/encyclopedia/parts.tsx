/** Piezas pequeñas de la Enciclopedia (sprint 27, T7): campo con etiqueta, paginador, avisos. */

import { type ReactElement, useId } from "react";

import { t } from "../../i18n";
import styles from "./EncyclopediaWindow.module.css";

export function TextFilter({
  label,
  value,
  onChange,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string | undefined;
}): ReactElement {
  const id = useId();
  return (
    <div className={[styles.field, className].filter(Boolean).join(" ")}>
      <label className={styles.fieldLabel} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className={styles.input}
        type="text"
        value={value}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/** Nivel 1..300 (o vacío). */
export function LevelFilter({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}): ReactElement {
  const id = useId();
  return (
    <div className={[styles.field, styles.levelField].join(" ")}>
      <label className={styles.fieldLabel} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className={styles.input}
        type="number"
        inputMode="numeric"
        min={1}
        max={300}
        value={value ?? ""}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === "") return onChange(null);
          const n = Number(raw);
          onChange(Number.isFinite(n) ? Math.min(300, Math.max(1, n)) : null);
        }}
      />
    </div>
  );
}

function Arrow({ dir }: { dir: "left" | "right" }): ReactElement {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" className={styles.arrowIcon}>
      <path d={dir === "left" ? "M8 1.5 3 6l5 4.5" : "M4 1.5 9 6l-5 4.5"} />
    </svg>
  );
}

export function ArrowButton({
  dir,
  label,
  disabled,
  onClick,
  small,
}: {
  dir: "left" | "right";
  label: string;
  disabled: boolean;
  onClick: () => void;
  small?: boolean;
}): ReactElement {
  return (
    <button
      type="button"
      className={[styles.arrow, small ? styles.arrowSmall : undefined]
        .filter(Boolean)
        .join(" ")}
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) onClick();
      }}
    >
      <Arrow dir={dir} />
    </button>
  );
}

export function Pager({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (page: number) => void;
}): ReactElement {
  return (
    <div className={styles.pager}>
      <ArrowButton
        dir="left"
        label={t("panels.encyclopedia.prevPage")}
        disabled={page <= 0}
        onClick={() => onPage(page - 1)}
      />
      <span className={styles.pageText} data-testid="encyclopedia-page">
        {t("panels.encyclopedia.page", { page: page + 1, pages })}
      </span>
      <ArrowButton
        dir="right"
        label={t("panels.encyclopedia.nextPage")}
        disabled={page >= pages - 1}
        onClick={() => onPage(page + 1)}
      />
    </div>
  );
}

export function Skeleton({ rows }: { rows: number }): ReactElement {
  return (
    <div
      className={styles.skeleton}
      role="status"
      aria-label={t("panels.encyclopedia.loading")}
    >
      {Array.from({ length: rows }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: filas idénticas sin identidad
        <span key={i} className={styles.skeletonRow} />
      ))}
    </div>
  );
}

export function Notice({
  text,
  onRetry,
  tone,
}: {
  text: string;
  onRetry?: () => void;
  tone?: "error";
}): ReactElement {
  return (
    <div
      className={styles.notice}
      data-tone={tone}
      role={tone === "error" ? "alert" : "status"}
    >
      <span>{text}</span>
      {onRetry !== undefined && (
        <button type="button" className={styles.retry} onClick={onRetry}>
          {t("panels.encyclopedia.retry")}
        </button>
      )}
    </div>
  );
}

export function Icon({
  src,
  className,
}: {
  src: string | null | undefined;
  className: string | undefined;
}): ReactElement {
  return src ? (
    <img className={className} src={src} alt="" draggable={false} />
  ) : (
    <span className={className} aria-hidden="true" />
  );
}
