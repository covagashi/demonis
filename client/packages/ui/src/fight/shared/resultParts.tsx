import type { FightResultChallenge, FightResultDrop } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { type ItemRarity, ItemSlot } from "../../components/ItemSlot";
import { Tooltip } from "../../components/Tooltip";
import { formatNumber } from "../../format";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import type { FightChallengeInfo } from "../PlacementBar/ChallengeList";
import styles from "./resultParts.module.css";

/** Icono de relleno cuando la app no resuelve el del objeto (signo de interrogación). */
const PLACEHOLDER_ICON =
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ctext x='12' y='18' font-size='16' text-anchor='middle' fill='%2347382d'%3E%3F%3C/text%3E%3C/svg%3E";

/** `mm:ss` de una duración en milisegundos. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const two = (n: number): string => String(n).padStart(2, "0");
  return `${two(Math.floor(total / 60))}:${two(total % 60)}`;
}

// Rareza de Demonis (campo 3 de cada objeto del `GE`): valor crudo de `ItemRarity.java:12`
// (COMMON 100, RARE 101, EPIC 102, LEGENDARY 103; `Fight.java:6404-6409`). El 0 a 5 antiguo y el
// 100 son comunes y no llevan marca.
function rarityOf(value: number | null): ItemRarity | undefined {
  switch (value) {
    case 101:
      return "rare";
    case 102:
      return "epic";
    case 103:
      return "legendary";
    default:
      return undefined;
  }
}

/**
 * Claves estables para una lista de objetos: con rareza el servidor emite una entrada por unidad
 * con el mismo `templateId`, así que se añade el número de aparición.
 */
export function lootKeys(drops: readonly FightResultDrop[]): string[] {
  const seen = new Map<number, number>();
  return drops.map((drop) => {
    const n = seen.get(drop.templateId) ?? 0;
    seen.set(drop.templateId, n + 1);
    return `${drop.templateId}-${n}`;
  });
}

/** Icono de experiencia (estrella de cinco puntas). */
export function XpIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" className={styles.icon} aria-hidden="true">
      <path
        d="M10 1.5 12.5 7.2 18.5 7.7 14 11.7 15.3 17.6 10 14.5 4.7 17.6 6 11.7 1.5 7.7 7.5 7.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Icono de kamas (moneda con una K). */
export function KamasIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" className={styles.icon} aria-hidden="true">
      <circle cx="10" cy="10" r="8" fill="currentColor" />
      <path
        d="M7.5 6v8M12.5 6l-4 4 4 4"
        fill="none"
        stroke="var(--c-parch-100)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Un objeto ganado con su globo «<cantidad> x <nombre>». */
export function LootSlot({
  drop,
  itemIcon,
}: {
  drop: FightResultDrop;
  itemIcon?: (templateId: number) => string | null;
}): ReactElement {
  const rarity = rarityOf(drop.rarity);
  const label = t("fight.result.lootTip", {
    quantity: formatNumber(drop.quantity),
    name: drop.name,
  });
  return (
    <Tooltip content={label}>
      <span className={styles.slot}>
        <ItemSlot
          size="s"
          ariaLabel={label}
          item={{
            icon: itemIcon?.(drop.templateId) ?? PLACEHOLDER_ICON,
            name: drop.name,
            quantity: drop.quantity,
            ...(rarity === undefined ? {} : { rarity }),
          }}
        />
      </span>
    </Tooltip>
  );
}

const CHALLENGE_STATUS_KEY = {
  running: "fight.challenge.running",
  ok: "fight.challenge.statusOk",
  ko: "fight.challenge.statusKo",
} as const;

function challengeInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter((w) => w !== "")
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? "")
    .join("")
    .toUpperCase();
}

function ChallengeGlyph({
  icon,
  name,
}: {
  icon: string | null | undefined;
  name: string;
}): ReactElement {
  const [failed, setFailed] = useState(false);
  if (icon === undefined || icon === null || failed) {
    return <span aria-hidden="true">{challengeInitials(name)}</span>;
  }
  return (
    <img src={icon} alt="" draggable={false} onError={() => setFailed(true)} />
  );
}

/**
 * «Bonus de retos» del resultado (sprint 53, H79; `GameResult.as:118-133`, `GameResultLight.as:
 * 105-115`): el icono de cada reto de la pelea, en verde si se cumplió y en rojo y apagado si no,
 * con su nombre, estado y bonus al pasar el ratón. Sin retos no se pinta.
 */
export function ResultChallenges({
  challenges,
  challengeInfo,
  compact = false,
}: {
  challenges: readonly FightResultChallenge[];
  challengeInfo?:
    | ((type: number) => FightChallengeInfo | undefined)
    | undefined;
  compact?: boolean;
}): ReactElement | null {
  if (challenges.length === 0) return null;
  return (
    <div
      className={styles.challenges}
      data-fight="result-challenges"
      data-compact={compact || undefined}
    >
      <span className={styles.challengesLabel}>
        {t("fight.result.challengeBonus")}
      </span>
      <ul className={styles.challengeList}>
        {challenges.map((challenge) => {
          const info = challengeInfo?.(challenge.type);
          const name = info?.name ?? `#${challenge.type}`;
          const status = t(CHALLENGE_STATUS_KEY[challenge.status]);
          return (
            <li key={challenge.type}>
              <Tooltip
                content={
                  <HudTip
                    title={name}
                    detail={`${status}. ${t("fight.placement.challengeBonus", {
                      xp: challenge.xpBonus,
                      drop: challenge.dropBonus,
                    })}`}
                  />
                }
              >
                <span
                  className={styles.challenge}
                  data-status={challenge.status}
                  data-challenge={challenge.type}
                  {...{ role: "img", "aria-label": `${name}: ${status}` }}
                >
                  <ChallengeGlyph icon={info?.icon} name={name} />
                </span>
              </Tooltip>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
