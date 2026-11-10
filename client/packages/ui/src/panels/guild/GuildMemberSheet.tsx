/**
 * Ficha de un miembro del gremio (sprint 49, T3; H37). Sigue `GuildMemberInfos.as`: rango en un
 * desplegable, porcentaje de XP (0 a 90) y derechos, con «Guardar» y «Cancelar». Se edita un
 * borrador y se manda un solo `gP<id>|<rango>|<%xp>|<derechos>` (`setMemberProfile`).
 *
 * Quién puede tocar qué (`game/GameClient.java:8223-8305`, igual en `GuildPackets.kt`):
 * - El líder (rango 1) todo. Dar el rango 1 a otro le pasa el liderazgo y deja al líder de «brazo
 *   derecho»: se pide confirmación (`DO_U_GIVERIGHTS`, `GuildMemberInfos.as:241`).
 * - Los demás no tocan al líder; el rango con `RANK`, los derechos con `RIGHT`, la XP propia con
 *   `HISXP` y la de otro con `ALLXP`.
 */

import {
  can,
  GUILD_RIGHTS,
  type GuildMember,
  type Intent,
  type IntentResult,
} from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { Dialog } from "../../components/Dialog";
import { t } from "../../i18n";
import estate from "./GuildEstate.module.css";
import type { GuildRankInfo } from "./GuildPanel";
import styles from "./GuildPanel.module.css";

const RIGHT_NAMES = Object.keys(GUILD_RIGHTS) as (keyof typeof GUILD_RIGHTS)[];
const XP_MAX = 90;
const LEADER_RANK = 1;

interface Draft {
  rank: number;
  xpPercent: number;
  rights: number;
}

export interface GuildMemberSheetProps {
  target: GuildMember;
  myId: number | null;
  /** Derechos propios (`gS`). */
  myRights: number;
  /** Rango propio (`gIM`); sin él no se sabe si soy el líder. */
  myRank: number | null;
  ranks: readonly GuildRankInfo[];
  rankName: (id: number) => string;
  run: (intent: Intent) => IntentResult;
  /** Tras un `gP` aceptado: pedir `gIM` otra vez (no hay `gIM-`). */
  onSaved: () => void;
}

export function GuildMemberSheet({
  target,
  myId,
  myRights,
  myRank,
  ranks,
  rankName,
  run,
  onSaved,
}: GuildMemberSheetProps): ReactElement {
  const base: Draft = {
    rank: target.rank,
    xpPercent: target.xpPercent,
    rights: target.rights,
  };
  const [draft, setDraft] = useState<Draft>(base);
  const [askLeader, setAskLeader] = useState(false);
  const iAmLeader = myRank === LEADER_RANK || myRights === 1;
  const targetIsLeader = target.rank === LEADER_RANK || target.rights === 1;
  const isMe = target.id === myId;
  const locked = targetIsLeader && !iAmLeader;
  const canRank =
    !locked && !isMe && (iAmLeader || can(myRights, GUILD_RIGHTS.RANK));
  const canRights =
    !targetIsLeader && (iAmLeader || can(myRights, GUILD_RIGHTS.RIGHT));
  const canXp =
    !locked &&
    (iAmLeader ||
      can(myRights, isMe ? GUILD_RIGHTS.HISXP : GUILD_RIGHTS.ALLXP));
  const changed =
    draft.rank !== base.rank ||
    draft.xpPercent !== base.xpPercent ||
    draft.rights !== base.rights;
  // El rango 1 solo lo da el líder; el resto de rangos del lang, por orden.
  const options = ranks.filter(
    (r) => r.id !== LEADER_RANK || iAmLeader || target.rank === LEADER_RANK,
  );

  const save = (): void => {
    const result = run({
      type: "setMemberProfile",
      id: target.id,
      rank: draft.rank,
      xpPercent: draft.xpPercent,
      rights: draft.rights,
    });
    if (result.ok) onSaved();
  };

  return (
    <div className={estate.sheet} data-testid="guild-member-sheet">
      <h5>
        {t("panels.guild.sheet.title", {
          name: target.name,
          level: target.level,
        })}
      </h5>
      <label className={estate.field}>
        {t("panels.guild.sheet.rank")}
        <select
          value={draft.rank}
          disabled={!canRank}
          aria-label={t("panels.guild.sheet.rank")}
          onChange={(event) =>
            setDraft({ ...draft, rank: Number(event.target.value) })
          }
        >
          {options.some((r) => r.id === draft.rank) ? null : (
            <option value={draft.rank}>{rankName(draft.rank)}</option>
          )}
          {options.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <label className={estate.field}>
        {t("panels.guild.sheet.xp")}
        <input
          type="number"
          min={0}
          max={XP_MAX}
          step={1}
          value={draft.xpPercent}
          disabled={!canXp}
          aria-label={t("panels.guild.sheet.xp")}
          onChange={(event) => {
            const n = Math.round(Number(event.target.value));
            if (Number.isFinite(n)) {
              setDraft({
                ...draft,
                xpPercent: Math.min(XP_MAX, Math.max(0, n)),
              });
            }
          }}
        />
        %
      </label>
      {RIGHT_NAMES.map((name) => {
        const flag = GUILD_RIGHTS[name];
        return (
          <Checkbox
            key={name}
            label={t(`panels.guild.right.${name}`)}
            checked={targetIsLeader || can(draft.rights, flag)}
            disabled={!canRights}
            onCheckedChange={(on) =>
              setDraft({
                ...draft,
                rights: on ? draft.rights | flag : draft.rights & ~flag,
              })
            }
          />
        );
      })}
      {targetIsLeader && (
        <p className={styles.note}>{t("panels.guild.leaderAll")}</p>
      )}
      {!canRank && !canRights && !canXp && (
        <p className={styles.note}>{t("panels.guild.noRightHint")}</p>
      )}
      <div className={estate.buttons}>
        <Button
          size="s"
          disabled={!changed}
          onClick={() => {
            if (draft.rank === LEADER_RANK && target.rank !== LEADER_RANK) {
              setAskLeader(true);
            } else save();
          }}
        >
          {t("panels.guild.save")}
        </Button>
        <Button
          size="s"
          variant="secondary"
          disabled={!changed}
          onClick={() => setDraft(base)}
        >
          {t("panels.guild.cancel")}
        </Button>
      </div>
      <Dialog
        open={askLeader}
        onCancel={() => setAskLeader(false)}
        onConfirm={() => {
          setAskLeader(false);
          save();
        }}
        title={t("panels.guild.sheet.leaderTitle")}
        description={t("panels.guild.sheet.leaderText", { name: target.name })}
        confirmLabel={t("panels.guild.sheet.leaderConfirm")}
        tone="danger"
      />
    </div>
  );
}
