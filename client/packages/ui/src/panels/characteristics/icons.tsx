import type { ReactElement } from "react";

/** Iconos de los seis datos vitales de la ficha (maqueta v9, `ICO`). Decorativos. */
export function HpIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M10 17C3 12 2 8 4 5.5 6 3 9 4 10 6c1-2 4-3 6-.5 2 2.5 1 6.5-6 11.5z"
        fill="var(--c-hp-ring)"
        stroke="var(--c-hp-ring-stroke)"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function ApIcon(): ReactElement {
  return (
    <svg viewBox="0 0 44 44" aria-hidden="true">
      <path
        d="M22 2l5.6 12.6 13.7 1.4-10.3 9.2 3 13.5L22 31.7 10 38.7l3-13.5L2.7 16l13.7-1.4z"
        fill="var(--c-ap)"
        stroke="var(--c-badge-ap-stroke)"
        strokeWidth="3"
      />
    </svg>
  );
}

export function MpIcon(): ReactElement {
  return (
    <svg viewBox="0 0 44 44" aria-hidden="true">
      <path
        d="M10 4h14v18l12 6c4 2 5 5 5 8v4H6V22z"
        fill="var(--c-ok)"
        stroke="var(--c-badge-mp-stroke)"
        strokeWidth="3"
      />
    </svg>
  );
}

export function InitiativeIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M11 1L4 11h5l-1 8 7-10h-5z"
        fill="var(--c-accent-gold)"
        stroke="var(--c-wood-950)"
        strokeWidth="1"
      />
    </svg>
  );
}

export function SearchIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <circle
        cx="8.5"
        cy="8.5"
        r="5.5"
        fill="var(--c-field)"
        stroke="var(--c-ink-light)"
        strokeWidth="2"
      />
      <path
        d="M12.5 12.5L18 18"
        stroke="var(--c-ink-light)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RangeIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <circle
        cx="10"
        cy="10"
        r="8"
        fill="none"
        stroke="var(--c-ink-light-muted)"
        strokeWidth="1.6"
      />
      <circle
        cx="10"
        cy="10"
        r="4.5"
        fill="none"
        stroke="var(--c-accent)"
        strokeWidth="1.6"
      />
      <circle cx="10" cy="10" r="1.6" fill="var(--c-ink-light)" />
    </svg>
  );
}

/** Corona del acceso al Prestigio (sprint 28, T7). Decorativa. */
export function CrownIcon(): ReactElement {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M3 18 2 7l5.5 4.5L12 4l4.5 7.5L22 7l-1 11z"
        fill="var(--c-accent-gold)"
        stroke="var(--c-wood-950)"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M3 20.5h18" stroke="var(--c-accent-gold)" strokeWidth="1.6" />
    </svg>
  );
}
