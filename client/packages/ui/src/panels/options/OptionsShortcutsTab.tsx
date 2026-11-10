/**
 * Pestaña «Atajos» de Opciones (sprint 30, T9; maqueta v13 `30-opciones.webp`). Buscador, lista
 * agrupada por categoría con un botón «Principal» y otro «Alternativo» por acción, grabación de la
 * combinación (`Esc` cancela, `Retroceso` la borra), aviso de conflicto con «Reemplazar» y
 * «Cancelar», y una sección de solo lectura con los atajos de Héroes. Las acciones fijas llevan
 * candado. Mientras se graba, `setShortcutRecording` suspende el despachador de atajos y el
 * listener de Héroes; la pulsación se atiende en captura sobre `window`.
 */

import {
  type Binding,
  DEFAULT_HEROES_CONTROLS,
  eventToBinding,
  formatBinding,
  HEROES_PANEL_SHORTCUT,
  type HeroesControls,
  type LayoutMap,
  SHORTCUT_ACTIONS,
  type ShortcutBindings,
  type ShortcutCategory,
  type ShortcutConflict,
  type ShortcutDef,
  sameBinding,
  validateBindings,
} from "@dc/game-core";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { Button } from "../../components/Button";
import { TextField } from "../../components/TextField";
import { t } from "../../i18n";
import { setSetting, useSetting } from "../../settings/useSettings";
import { setShortcutRecording } from "../../shortcuts/recording";
import styles from "./OptionsWindow.module.css";

const CATEGORY_ORDER: readonly ShortcutCategory[] = [
  "others",
  "chat",
  "quickBar",
  "interface",
  "menus",
  "fight",
  "code",
  "forge",
];

type Slot = "main" | "alt";
const SLOTS: readonly Slot[] = ["main", "alt"];

export interface OptionsShortcutsTabProps {
  /** `navigator.keyboard.getLayoutMap()` si existe (etiquetas de teclas físicas). */
  layoutMap?: LayoutMap | undefined;
  /** `heroes.controls` vigentes (sección de solo lectura); sin ellos, los de fábrica. */
  heroesControls?: HeroesControls | undefined;
  /** Abre el panel Héroes; sin él, el enlace sale deshabilitado. */
  onEditHeroes?: (() => void) | undefined;
}

interface Pending {
  readonly id: string;
  readonly slot: Slot;
  readonly binding: Binding;
  readonly conflict: ShortcutConflict;
  /** Acción a la que «Reemplazar» quita el atajo; `null` si no se puede (fija o de Héroes). */
  readonly other: ShortcutDef | null;
}

function actionLabel(id: string): string {
  const slot = /^quickSlot(\d+)$/.exec(id);
  if (slot !== null) {
    return t("options.shortcuts.action.quickSlot", { n: Number(slot[1]) });
  }
  const movable = /^movableSlot(\d+)$/.exec(id);
  if (movable !== null) {
    return t("options.shortcuts.action.movableSlot", {
      n: Number(movable[1]),
    });
  }
  return t(`options.shortcuts.action.${id}`);
}

/** Nombre de la otra parte de un conflicto: acción del registro, atajo de Héroes o del navegador. */
function otherLabel(name: string): string {
  if (name === "heroes.panel") return t("options.shortcuts.heroes.panel");
  const browser = /^browser\.(tabs|reload|fullscreen|devtools|quit)$/.exec(
    name,
  );
  if (browser !== null) {
    return t(`options.shortcuts.browser.${browser[1] as "tabs"}`);
  }
  const slot = /^heroes\.slot(\d+)$/.exec(name);
  if (slot !== null) {
    return t("heroes.shortcuts.action.slot", { n: Number(slot[1]) });
  }
  const hero = /^heroes\.(next|previous|last|leader)$/.exec(name);
  if (hero !== null) return t(`heroes.shortcuts.action.${hero[1] as "next"}`);
  return actionLabel(name);
}

function bindingText(
  binding: Binding | null | undefined,
  layoutMap: LayoutMap | undefined,
): string {
  return binding == null
    ? t("options.shortcuts.none")
    : formatBinding(binding, layoutMap);
}

function LockIcon(): ReactElement {
  return (
    <svg
      className={styles.lock}
      viewBox="0 0 12 12"
      width="12"
      height="12"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="2" y="5.5" width="8" height="5.5" rx="1" fill="currentColor" />
      <path
        d="M4 5.5V4a2 2 0 0 1 4 0v1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function OptionsShortcutsTab({
  layoutMap,
  heroesControls = DEFAULT_HEROES_CONTROLS,
  onEditHeroes,
}: OptionsShortcutsTabProps): ReactElement {
  const shortcuts = useSetting("shortcuts");
  const [query, setQuery] = useState("");
  const [recording, setRecording] = useState<{
    id: string;
    slot: Slot;
  } | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  const pairOf = (
    id: string,
  ): { main: Binding | null; alt: Binding | null } => {
    const def = SHORTCUT_ACTIONS.find((a) => a.id === id);
    return shortcuts[id] ?? def?.defaults ?? { main: null, alt: null };
  };

  const save = (next: ShortcutBindings): void => {
    setSetting("shortcuts", next);
  };

  /** Aplica la combinación o, si choca, deja el aviso pendiente. */
  const commit = (id: string, slot: Slot, binding: Binding | null): void => {
    const next: ShortcutBindings = {
      ...shortcuts,
      [id]: { ...pairOf(id), [slot]: binding },
    };
    if (binding !== null) {
      const conflict = validateBindings(next, heroesControls).conflicts.find(
        (c) => (c.a === id || c.b === id) && sameBinding(c.binding, binding),
      );
      if (conflict !== undefined) {
        const otherId = conflict.a === id ? conflict.b : conflict.a;
        const def = SHORTCUT_ACTIONS.find((a) => a.id === otherId) ?? null;
        setPending({
          id,
          slot,
          binding,
          conflict,
          other: def !== null && !def.fixed ? def : null,
        });
        return;
      }
    }
    setPending(null);
    save(next);
  };

  const replace = (p: Pending): void => {
    if (p.other === null) return;
    const otherPair = pairOf(p.other.id);
    const next: ShortcutBindings = {
      ...shortcuts,
      [p.other.id]: {
        main: sameBinding(otherPair.main, p.binding) ? null : otherPair.main,
        alt: sameBinding(otherPair.alt, p.binding) ? null : otherPair.alt,
      },
      [p.id]: { ...pairOf(p.id), [p.slot]: p.binding },
    };
    setPending(null);
    save(next);
  };

  // Grabación: la siguiente pulsación (en captura) es la combinación.
  const target = recording;
  const commitRef = useRef(commit);
  commitRef.current = commit;
  useEffect(() => {
    if (target === null) return;
    setShortcutRecording(true);
    const onKey = (event: KeyboardEvent): void => {
      const pressed = eventToBinding(event);
      // Solo un modificador (o `Meta`): se sigue esperando.
      if (pressed === null) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      const plain = !pressed.ctrl && !pressed.shift && !pressed.alt;
      setRecording(null);
      if (plain && pressed.key === "Escape") return;
      commitRef.current(
        target.id,
        target.slot,
        plain && pressed.key === "Backspace" ? null : pressed,
      );
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      setShortcutRecording(false);
    };
  }, [target]);

  const needle = query.trim().toLowerCase();
  const visible = (action: ShortcutDef): boolean => {
    if (needle === "") return true;
    const pair = pairOf(action.id);
    return [
      actionLabel(action.id),
      bindingText(pair.main, layoutMap),
      bindingText(pair.alt, layoutMap),
    ].some((text) => text.toLowerCase().includes(needle));
  };
  const groups = CATEGORY_ORDER.map((category) => ({
    category,
    actions: SHORTCUT_ACTIONS.filter(
      (a) => a.category === category && visible(a),
    ),
  })).filter((g) => g.actions.length > 0);

  const heroRows: Array<{ name: string; label: string; value: string }> = [
    {
      name: "panel",
      label: t("options.shortcuts.heroes.panel"),
      value: HEROES_PANEL_SHORTCUT,
    },
    ...(["next", "previous", "last", "leader"] as const).map((k) => ({
      name: k,
      label: t(`heroes.shortcuts.action.${k}`),
      value: heroesControls[k],
    })),
    ...heroesControls.slots.map((value, i) => ({
      name: `slot${i}`,
      label: t("heroes.shortcuts.action.slot", { n: i + 1 }),
      value,
    })),
  ];

  return (
    <div className={styles.shortcuts}>
      <div className={styles.searchBar}>
        <TextField
          className={styles.search}
          type="search"
          label={t("options.shortcuts.search")}
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
        <p className={styles.note}>{t("options.shortcuts.note")}</p>
      </div>
      <div className={styles.shortcutHead} aria-hidden="true">
        <span>{t("options.shortcuts.header.action")}</span>
        <span>{t("options.shortcuts.header.main")}</span>
        <span>{t("options.shortcuts.header.alt")}</span>
      </div>
      {groups.length === 0 && (
        <p className={styles.note} role="status">
          {t("options.shortcuts.empty")}
        </p>
      )}
      {groups.map(({ category, actions }) => (
        <section
          key={category}
          className={styles.group}
          aria-label={t(`options.shortcuts.category.${category}`)}
        >
          <h4 className={styles.groupHead}>
            {t(`options.shortcuts.category.${category}`)}
          </h4>
          {actions.map((action) => {
            const pair = pairOf(action.id);
            const label = actionLabel(action.id);
            const clash = pending?.id === action.id ? pending : null;
            return (
              <div
                key={action.id}
                className={styles.shortcutItem}
                data-action={action.id}
              >
                <div className={styles.shortcutRow}>
                  <span className={styles.actionName}>
                    {label}
                    {action.fixed && (
                      <span title={t("options.shortcuts.fixed")}>
                        <LockIcon />
                      </span>
                    )}
                  </span>
                  {SLOTS.map((slot) => {
                    const isRecording =
                      recording?.id === action.id && recording.slot === slot;
                    const text = isRecording
                      ? t("options.shortcuts.recording")
                      : bindingText(pair[slot], layoutMap);
                    return (
                      <button
                        key={slot}
                        type="button"
                        className={styles.binding}
                        data-slot={slot}
                        data-recording={isRecording || undefined}
                        data-empty={pair[slot] === null || undefined}
                        disabled={action.fixed}
                        aria-label={`${label}, ${t(
                          `options.shortcuts.header.${slot}`,
                        )}: ${text}`}
                        onClick={() => {
                          setPending(null);
                          setRecording(
                            isRecording ? null : { id: action.id, slot },
                          );
                        }}
                        onBlur={() => {
                          if (isRecording) setRecording(null);
                        }}
                      >
                        {text}
                      </button>
                    );
                  })}
                </div>
                {clash !== null && (
                  <div className={styles.clash} role="alert">
                    <span>
                      {t("options.shortcuts.clash", {
                        binding: formatBinding(clash.binding, layoutMap),
                        other: otherLabel(
                          clash.conflict.a === action.id
                            ? clash.conflict.b
                            : clash.conflict.a,
                        ),
                      })}
                    </span>
                    {clash.other !== null && (
                      <Button
                        size="s"
                        variant="danger"
                        onClick={() => replace(clash)}
                      >
                        {t("options.shortcuts.replace")}
                      </Button>
                    )}
                    <Button size="s" onClick={() => setPending(null)}>
                      {t("options.shortcuts.cancel")}
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ))}
      <section
        className={styles.group}
        aria-label={t("options.shortcuts.heroes.title")}
        data-section="heroes"
      >
        <h4 className={styles.groupHead}>
          {t("options.shortcuts.heroes.title")}
        </h4>
        {heroRows.map((row) => (
          <div
            key={row.name}
            className={styles.shortcutItem}
            data-hero-shortcut={row.name}
          >
            <div className={styles.heroRow}>
              <span className={styles.actionName}>{row.label}</span>
              <kbd className={styles.key}>
                {row.value === "" ? t("options.shortcuts.none") : row.value}
              </kbd>
            </div>
          </div>
        ))}
        <div className={styles.heroesLink}>
          <small className={styles.note}>
            {t("options.shortcuts.heroes.note")}
          </small>
          <Button
            size="s"
            variant="ghost"
            disabled={onEditHeroes === undefined}
            onClick={() => onEditHeroes?.()}
          >
            {t("options.shortcuts.heroes.edit")}
          </Button>
        </div>
      </section>
    </div>
  );
}
