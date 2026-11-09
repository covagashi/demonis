/**
 * Marcos del grupo (sprint 23, T7): columna de tarjetas 168×40 a la izquierda de la escena con el
 * retrato, el nombre, el nivel y la vida de cada miembro, y la tarjeta de invitación entrante de
 * 240×72. Presentacional: lee `PartyState` y manda intenciones; el renderer decide dónde ponerlo.
 *
 * Limitación: el servidor no avisa del mapa de cada miembro. Solo se sabe el de la última
 * respuesta `IH` a `PW` (`PartyState.locations`); un miembro sin posición conocida se pinta como si
 * estuviera en mi mapa. El renderer pide `PW` al cambiar de mapa o de miembros.
 */

import type { Intent, PartyMember, PartyState } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Button } from "../../components/Button";
import { ContextMenu, type MenuEntry } from "../../components/ContextMenu";
import { t } from "../../i18n";
import styles from "./PartyFrames.module.css";

/** Máximo de miembros del grupo del servidor. */
export const PARTY_MAX = 8;
/** Caracteres visibles del nombre en la tarjeta. */
export const PARTY_NAME_MAX = 14;

export interface PartyFramesProps {
  party: PartyState | null;
  selfId: number | null;
  selfName: string | null;
  /** Mapa en el que estoy; con `null` nadie se marca como lejano. */
  mapId: number | null;
  /** En combate el menú se reduce a susurrar. */
  inFight?: boolean;
  /** Retrato de la clase por `gfx` (`artworks/mini/<gfx>.webp`); `null` pinta las iniciales. */
  portraitUrl?: ((gfx: number) => string | null) | undefined;
  onIntent: (intent: Intent) => unknown;
  /** Susurrar a un miembro (abre la conversación privada o prefija el chat). */
  onWhisper: (name: string) => void;
}

export function truncateName(name: string): string {
  const chars = [...name];
  return chars.length > PARTY_NAME_MAX
    ? `${chars.slice(0, PARTY_NAME_MAX).join("")}…`
    : name;
}

/** Color de la barra: verde por encima del 50 %, naranja por encima del 25 % y rojo debajo. */
export function hpTone(cur: number, max: number): "ok" | "warn" | "low" {
  const ratio = max > 0 ? cur / max : 0;
  if (ratio > 0.5) return "ok";
  if (ratio > 0.25) return "warn";
  return "low";
}

function CrownIcon(): ReactElement {
  return (
    <svg viewBox="0 0 12 12" className={styles.crown} aria-hidden="true">
      <path d="M1 3.2 3.6 6 6 2.2 8.4 6 11 3.2 10 9.8H2Z" />
    </svg>
  );
}

function EyeIcon(): ReactElement {
  return (
    <svg viewBox="0 0 12 12" className={styles.eye} aria-hidden="true">
      <path d="M.6 6C2 3.4 4 2.4 6 2.4s4 1 5.4 3.6C10 8.6 8 9.6 6 9.6S2 8.6.6 6Z" />
      <circle cx="6" cy="6" r="1.7" className={styles.pupil} />
    </svg>
  );
}

function initials(name: string): string {
  return [...name].slice(0, 2).join("").toUpperCase();
}

function Portrait({
  member,
  url,
}: {
  member: PartyMember;
  url: string | null;
}): ReactElement {
  const [failed, setFailed] = useState<string | null>(null);
  if (url === null || failed === url) {
    return <span className={styles.initials}>{initials(member.name)}</span>;
  }
  return (
    <img
      className={styles.portrait}
      src={url}
      alt=""
      draggable={false}
      onError={() => setFailed(url)}
    />
  );
}

interface CardProps {
  member: PartyMember;
  leader: boolean;
  following: boolean;
  away: boolean;
  where: string | null;
  menu: readonly MenuEntry[];
  url: string | null;
}

function MemberCard({
  member,
  leader,
  following,
  away,
  where,
  menu,
  url,
}: CardProps): ReactElement {
  const { cur, max } = member.hp;
  const ratio = max > 0 ? Math.min(1, Math.max(0, cur / max)) : 0;
  const card = (
    <div
      className={styles.card}
      title={where ?? undefined}
      data-testid={`party-member-${member.id}`}
      {...(away ? { "data-away": "" } : {})}
    >
      <Portrait member={member} url={url} />
      <div className={styles.body}>
        <div className={styles.top}>
          <span className={styles.name}>{truncateName(member.name)}</span>
          {leader && (
            <span
              className={styles.badge}
              role="img"
              aria-label={t("party.leader")}
              title={t("party.leader")}
            >
              <CrownIcon />
            </span>
          )}
          {following && (
            <span
              className={styles.badge}
              role="img"
              aria-label={t("party.following")}
              title={t("party.following")}
            >
              <EyeIcon />
            </span>
          )}
        </div>
        <div className={styles.bottom}>
          <div
            className={styles.hp}
            role="progressbar"
            aria-label={t("party.hp")}
            aria-valuemin={0}
            aria-valuemax={max}
            aria-valuenow={cur}
            aria-valuetext={`${cur} / ${max}`}
          >
            <span
              className={styles.hpFill}
              data-tone={hpTone(cur, max)}
              style={{ width: `${ratio * 100}%` }}
            />
          </div>
          <span
            className={styles.level}
            title={t("party.level", { level: member.level })}
          >
            {member.level}
          </span>
        </div>
      </div>
    </div>
  );
  if (menu.length === 0) return card;
  return (
    <ContextMenu items={menu} title={member.name}>
      {card}
    </ContextMenu>
  );
}

export function PartyFrames({
  party,
  selfId,
  selfName,
  mapId,
  inFight = false,
  portraitUrl,
  onIntent,
  onWhisper,
}: PartyFramesProps): ReactElement | null {
  if (party === null) return null;
  const invite =
    party.invite !== null && party.invite.to === selfName ? party.invite : null;
  const members = [...party.members.values()].slice(0, PARTY_MAX);
  if (invite === null && members.length === 0) return null;
  const imLeader = selfId !== null && party.leaderId === selfId;
  const locations = new Map(party.locations.map((l) => [l.id, l]));

  const menuFor = (member: PartyMember): readonly MenuEntry[] => {
    const whisper: MenuEntry = {
      id: "whisper",
      label: t("party.menu.whisper"),
      onSelect: () => onWhisper(member.name),
    };
    const locate: MenuEntry = {
      id: "locate",
      label: t("party.menu.locate"),
      onSelect: () => void onIntent({ type: "locateParty" }),
    };
    if (member.id === selfId) {
      if (inFight) return [];
      const lead: MenuEntry[] = imLeader
        ? [
            {
              id: "allFollowMe",
              label: t("party.menu.allFollowMe"),
              onSelect: () =>
                void onIntent({ type: "allFollow", id: member.id, on: true }),
            },
            {
              id: "allUnfollowMe",
              label: t("party.menu.allUnfollowMe"),
              onSelect: () =>
                void onIntent({ type: "allFollow", id: member.id, on: false }),
            },
          ]
        : [];
      return [
        ...lead,
        locate,
        {
          id: "leave",
          label: t("party.menu.leave"),
          onSelect: () => void onIntent({ type: "leaveParty" }),
        },
      ];
    }
    if (inFight) return [whisper];
    const follow = party.following !== member.id;
    const entries: MenuEntry[] = [
      {
        id: follow ? "follow" : "unfollow",
        label: t(follow ? "party.menu.follow" : "party.menu.unfollow"),
        onSelect: () =>
          void onIntent({ type: "followMember", id: member.id, on: follow }),
      },
    ];
    if (imLeader) {
      entries.push({
        id: "kick",
        label: t("party.menu.kick"),
        onSelect: () => void onIntent({ type: "kickFromParty", id: member.id }),
      });
      // `PG+<id>`: todo el grupo sigue a este miembro (`PartyItem.as:191-220`).
      entries.push({
        id: "allFollowHim",
        label: t("party.menu.allFollowHim"),
        onSelect: () =>
          void onIntent({ type: "allFollow", id: member.id, on: true }),
      });
    }
    entries.push(whisper, locate);
    return entries;
  };

  return (
    <div className={styles.root} data-hud="party">
      {invite !== null && (
        <section
          className={styles.invite}
          aria-label={t("party.invite.title")}
          data-testid="party-invite"
        >
          <p className={styles.inviteText}>
            {t("party.invite.text", { name: invite.from })}
          </p>
          <div className={styles.inviteButtons}>
            <Button
              variant="primary"
              size="s"
              onClick={() => void onIntent({ type: "acceptParty" })}
            >
              {t("party.invite.accept")}
            </Button>
            <Button
              size="s"
              onClick={() => void onIntent({ type: "refuseParty" })}
            >
              {t("party.invite.refuse")}
            </Button>
            <Button
              size="s"
              onClick={() => {
                void onIntent({ type: "ignorePlayer", name: invite.from });
                void onIntent({ type: "refuseParty" });
              }}
            >
              {t("social.ignore")}
            </Button>
          </div>
        </section>
      )}
      {members.length > 0 && (
        <ul className={styles.list} aria-label={t("party.title")}>
          {members.map((member) => {
            const loc = locations.get(member.id);
            const away =
              member.id !== selfId &&
              loc !== undefined &&
              mapId !== null &&
              loc.mapId !== mapId;
            return (
              <li key={member.id}>
                <MemberCard
                  member={member}
                  leader={party.leaderId === member.id}
                  following={party.following === member.id}
                  away={away}
                  where={
                    away && loc !== undefined
                      ? t("party.elsewhere", { x: loc.x, y: loc.y })
                      : null
                  }
                  menu={menuFor(member)}
                  url={portraitUrl?.(member.gfx) ?? null}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
