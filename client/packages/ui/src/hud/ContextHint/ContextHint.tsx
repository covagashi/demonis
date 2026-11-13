import type { ContextHintData } from "@dc/game-core";
import type { CSSProperties, ReactElement } from "react";

import { isTouchDevice, useDeviceMode } from "../../device";
import { t } from "../../i18n";
import styles from "./ContextHint.module.css";

/**
 * Aviso ya armado por la app (sprint 54, T7: colocación y objetivo del hechizo en pelea): título,
 * líneas de detalle y acciones. `key` lleva su tecla en `keyLabel` («F1» para «Listo»).
 */
export interface ContextHintContent {
  title: string;
  details: readonly string[];
  actions: readonly HintAction[];
}

export interface ContextHintProps {
  /** Lo señalado en el mundo (`selectActorHint`, `selectObjectHint`) o un aviso ya armado. */
  data: ContextHintData | ContextHintContent;
  /** Punta de la flecha, en px CSS del contenedor del mundo. */
  x: number;
  y: number;
  /** Desplazamiento horizontal de la flecha respecto al centro de la tarjeta (px), si se la ha pegado a un borde. */
  arrowShift?: number;
}

export interface HintAction {
  key: "click" | "altClick" | "key";
  label: string;
  /** Tecla que se enseña con `key: "key"`. */
  keyLabel?: string;
}

type HintView = ContextHintContent;

const MAX_MEMBERS = 8;

function view(data: ContextHintData | ContextHintContent): HintView {
  if (!("kind" in data)) return data;
  switch (data.kind) {
    case "player": {
      const detail =
        data.level === null
          ? data.className
          : data.className === ""
            ? t("hud.hint.level", { level: data.level })
            : t("hud.hint.playerDetail", {
                class: data.className,
                level: data.level,
              });
      return {
        title: data.name,
        details: [detail, data.guild ?? ""].filter((l) => l !== ""),
        actions: [{ key: "altClick", label: t("hud.hint.playerOptions") }],
      };
    }
    case "npc":
      return {
        title: data.name,
        details: [],
        actions: [
          { key: "click", label: t("hud.hint.talk") },
          { key: "altClick", label: t("hud.hint.options") },
        ],
      };
    case "monsterGroup": {
      const lines = [
        t("hud.hint.groupCount", {
          count: data.members.length,
          level: data.totalLevel,
        }),
        ...data.members
          .slice(0, MAX_MEMBERS)
          .map((m) => t("hud.hint.member", { name: m.name, level: m.level })),
        ...(data.bonus > 0
          ? [t("hud.hint.bonus", { percent: data.bonus })]
          : []),
      ];
      return {
        title: t("hud.hint.group"),
        details: lines,
        actions: [{ key: "click", label: t("hud.hint.attack") }],
      };
    }
    case "object":
      return {
        title: data.name,
        details: [],
        actions: [
          { key: "click", label: t("hud.hint.use") },
          { key: "altClick", label: t("hud.hint.useQuick") },
        ],
      };
    case "other":
      return {
        title: data.lines[0] ?? "",
        details: data.lines.slice(1),
        actions: [],
      };
  }
}

/**
 * Aviso contextual sobre lo que señala el ratón en el mundo (sprint 54, T5; maqueta v16b `.pop`):
 * tarjeta clara con flecha hacia abajo, el nombre, una línea de detalle y las acciones del clic y
 * del clic derecho. No captura el ratón. Las etiquetas «Clic» y «Clic der.» van en i18n (el
 * sprint 55 las cambia por las del tacto).
 */
export function ContextHint({
  data,
  x,
  y,
  arrowShift = 0,
}: ContextHintProps): ReactElement {
  const { title, details, actions } = view(data);
  // Sprint 55 (T1): sin ratón, «Toca» y «Mantén pulsado» en lugar de «Clic» y «Clic der.».
  const touch = isTouchDevice(useDeviceMode());
  return (
    <div
      className={styles.hint}
      data-hud="context-hint"
      data-kind={"kind" in data ? data.kind : "fight"}
      role="tooltip"
      style={
        {
          left: x,
          top: y,
          "--arrow-shift": `${arrowShift}px`,
        } as CSSProperties
      }
    >
      <h4 className={styles.title}>{title}</h4>
      {details.map((line) => (
        <div key={line} className={styles.detail}>
          {line}
        </div>
      ))}
      {actions.map((action) => (
        <div key={action.key} className={styles.action}>
          <kbd
            className={styles.kbd}
            data-alt={action.key !== "click" || undefined}
          >
            {action.key === "key"
              ? (action.keyLabel ?? "")
              : action.key === "click"
                ? t(touch ? "hud.hint.tap" : "hud.hint.click")
                : t(touch ? "hud.hint.hold" : "hud.hint.altClick")}
          </kbd>
          <span>{action.label}</span>
        </div>
      ))}
    </div>
  );
}
