import { type ReactElement, useEffect, useRef, useState } from "react";

import { t } from "../../i18n";
import { type QuickBarProps, SlotIcon } from "../QuickBar/QuickBar";
import styles from "./SpellWheel.module.css";

/** Casillas de la rueda. */
export const SPELL_WHEEL_SIZE = 8;
/** Radio de la corona de casillas y lado de la rueda, en unidades lógicas. */
const WHEEL = 240;
const RADIUS = 86;
const SLOT = 52;

export interface SpellWheelEntry {
  spellId: number;
  name: string;
  icon?: Parameters<typeof SlotIcon>[0]["icon"];
  /** Coste en PA; `null` = no se sabe. */
  ap: number | null;
  /** En pelea, `availability` del hechizo (`ap`, `cooldown`...): la casilla se oscurece. */
  availability?: string;
}

export interface SpellWheelProps {
  /** Los 8 primeros hechizos de la página; se ignoran los que sobran. */
  entries: readonly SpellWheelEntry[];
  /** Clic en un hechizo: el mismo efecto que el clic en su casilla de la barra. */
  onActivate: (spellId: number) => void;
  /** Escape o clic fuera. */
  onClose: () => void;
}

/**
 * Rueda de hechizos (sprint 54, T3; maqueta v16b `.wheel`): círculo de 240 en tarjeta clara con 8
 * casillas de 52 alrededor y el nombre y el coste del hechizo señalado en el centro. No cubre la
 * pantalla: el clic fuera se detecta en el documento para no capturar el ratón del mundo.
 */
export function SpellWheel({
  entries,
  onActivate,
  onClose,
}: SpellWheelProps): ReactElement {
  const root = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(0);
  const shown = entries.slice(0, SPELL_WHEEL_SIZE);

  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeRef.current();
    };
    const onPointer = (event: PointerEvent): void => {
      const el = root.current;
      if (
        el !== null &&
        event.target instanceof Node &&
        el.contains(event.target)
      ) {
        return;
      }
      closeRef.current();
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer, true);
    };
  }, []);
  const current = shown[hover] ?? shown[0];
  return (
    <div
      ref={root}
      className={styles.wheel}
      data-hud="spell-wheel"
      role="menu"
      aria-label={t("hud.spellWheel")}
    >
      {shown.map((entry, i) => {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / SPELL_WHEEL_SIZE;
        return (
          <button
            key={entry.spellId}
            type="button"
            role="menuitem"
            className={styles.item}
            data-selected={i === hover || undefined}
            data-availability={entry.availability}
            aria-label={entry.name}
            style={{
              left: `calc(${WHEEL / 2 + RADIUS * Math.cos(angle)} * var(--u))`,
              top: `calc(${WHEEL / 2 + RADIUS * Math.sin(angle)} * var(--u))`,
              width: `calc(${SLOT} * var(--u))`,
              height: `calc(${SLOT} * var(--u))`,
            }}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onClick={() => onActivate(entry.spellId)}
          >
            <SlotIcon icon={entry.icon} name={entry.name} size={46} />
          </button>
        );
      })}
      {current !== undefined && (
        <div className={styles.center} data-part="center">
          <div>
            {current.name}
            {current.ap !== null && (
              <small>{t("hud.spellWheel.cost", { ap: current.ap })}</small>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Los primeros hechizos de la página para la rueda, con lo que la barra ya sabe de cada uno.
 * Salta las casillas vacías y las de objetos.
 */
export function spellWheelEntries(
  quickBar: Pick<
    QuickBarProps,
    "slots" | "spellInfo" | "availability" | "mode"
  >,
): SpellWheelEntry[] {
  const out: SpellWheelEntry[] = [];
  for (const slot of quickBar.slots) {
    if (out.length === SPELL_WHEEL_SIZE) break;
    const content = slot.content;
    if (!slot.enabled || content === null || content.kind !== "spell") continue;
    const info = quickBar.spellInfo?.(content.spellId, content.level);
    const state =
      quickBar.mode === "fight"
        ? quickBar.availability?.(content.spellId)?.availability
        : undefined;
    out.push({
      spellId: content.spellId,
      name: info?.name ?? `#${content.spellId}`,
      icon: info?.icon ?? null,
      ap: info?.ap ?? null,
      ...(state === undefined ? {} : { availability: state }),
    });
  }
  return out;
}
