/**
 * Ventana del gremio (sprint 23, T9). Maqueta v13 aprobada (`docs/maquetas/capturas/23-gremio.webp`,
 * `fuente/menu/menus.js` `renderG`): cabecera con emblema, nombre, nivel y barra de XP, chips
 * («N miembros · N conectados», «Tu rango», «Das el N % de tu XP»), «Mensaje del gremio» y las
 * pestañas Miembros, Recaudadores, Cercados, Casas, Mejoras y Rangos y derechos.
 *
 * Presentacional: lee `state.social.guild` y solo llama a `onIntent` (`requestGuildInfo`,
 * `kickFromGuild`, `setMemberProfile`, `editGuildAnnounce`, `editGuildNote`). Los derechos se
 * comprueban con `can` de `@dc/game-core` (misma regla que el servidor, `GuildMember.canDo`).
 *
 * Desviaciones de la maqueta, porque el servidor no da el dato o la maqueta lo inventa:
 * - Los derechos son por miembro (`gP`), no por rango; la pestaña Rangos y derechos lista los
 *   rangos del lang `ranks` con su número de miembros y edita los derechos del miembro elegido.
 * - Los recaudadores solo traen estado, coordenadas y quién los puso (`gIT`): sin kamas, pods ni
 *   XP. Defensa, retirada y cuenta atrás en `GuildCollectorsPane` (sprint 49).
 * - Mejoras (sprint 47, H61) no está en la maqueta: sigue la «Personnalisation» del Flash
 *   (`GuildBoostsViewer.as`): vida, daño, pods, prospección, sabiduría y recaudadores, con un botón
 *   «+» por característica y por hechizo, visible con el derecho `BOOST`. Pide `gIB` al abrirla.
 * - Cercados y Casas (sprint 49, H37) no están en la maqueta: siguen `GuildMountParkViewer.as` y
 *   `GuildHousesViewer.as` (`GuildEstatePane`). Se piden con `gIF` y `gIH` al abrirlas.
 * - Rangos y derechos edita la ficha del miembro elegido como `GuildMemberInfos.as`
 *   (`GuildMemberSheet`, sprint 49): rango, % de XP y derechos con «Guardar».
 * - Un hechizo del recaudador abre su ficha (`SpellSheetWindow`, sprint 49). El «+» sin puntos
 *   sale gris con el motivo (decisión 49-1; el Flash lo esconde).
 * - Sin assets de emblema (decisión 3 del sprint): círculo con las iniciales y los colores del emblema.
 *
 * El servidor no manda `gIM-` (reducer de gremio): tras `gP` o expulsar se vuelve a pedir `gIM`.
 */

import {
  can,
  checkGuildBoost,
  checkGuildSpellBoost,
  GUILD_BOOST_RULES,
  GUILD_RIGHTS,
  GUILD_SPELL_BOOST_COST,
  GUILD_SPELL_MAX_LEVEL,
  type GuildMember,
  type GuildState,
  type GuildTabName,
  type GuildTabRequest,
  type Intent,
  type IntentResult,
  type SessionState,
  type SpellDetail,
} from "@dc/game-core";
import {
  type ReactElement,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { Button } from "../../components/Button";
import { type MenuEntry, useContextMenu } from "../../components/ContextMenu";
import { Dialog } from "../../components/Dialog";
import { Tabs } from "../../components/Tabs";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import { SpellSheetWindow } from "../spells/SpellSheetWindow";
import { GuildCollectorsPane } from "./GuildCollectorsPane";
import estate from "./GuildEstate.module.css";
import { GuildEstatePane } from "./GuildEstatePane";
import { GuildMemberSheet } from "./GuildMemberSheet";
import styles from "./GuildPanel.module.css";

/** Rango del lang `ranks` (`R[id] = { n, o }`: nombre y orden de aparición). */
export interface GuildRankInfo {
  id: number;
  name: string;
  order: number;
}

export interface GuildPanelProps {
  state: SessionState;
  onIntent: (intent: Intent) => IntentResult;
  /** Rangos del lang `ranks`; sin ellos se pinta «Rango N». */
  ranks?: readonly GuildRankInfo[] | undefined;
  /** Nombre de la clase por id (`lang.classes`). */
  classNameOf?: ((classId: number) => string) | undefined;
  /** URL de la cara de un gfx de personaje; sin ella se pinta la inicial. */
  faceFor?: ((gfx: number) => string | null) | undefined;
  /** Mensaje privado a un jugador (rellena el chat con `/w nombre `). */
  onWhisper?: ((name: string) => void) | undefined;
  /** Nombre de un hechizo (lang `spells`); sin él se pinta «Hechizo N». */
  spellName?: ((spellId: number) => string) | undefined;
  /** Icono de un hechizo; sin él no se pinta icono. */
  spellIcon?: ((spellId: number) => ReactNode) | undefined;
  /** Detalle de un nivel de hechizo (`selectSpellDetail`), para la ficha; sin él no se abre. */
  spellDetail?:
    | ((spellId: number, level: number) => SpellDetail | null)
    | undefined;
  /** Nombre de un recaudador (lang `names`). */
  collectorName?: ((first: number, last: number) => string | null) | undefined;
  /** Zona y coordenadas de un mapa (lang `maps`). */
  mapInfo?:
    | ((mapId: number) => { zone: string; x: number; y: number } | null)
    | undefined;
  /** Nombre de una casa (lang `houses`). */
  houseName?: ((houseId: number) => string | null) | undefined;
  /** Nombre del modelo de montura (lang `mounts`). */
  mountModelName?: ((model: number) => string | null) | undefined;
  /** `social.guildTab`: abre la pestaña pedida cuando cambia `seq`. */
  tabRequest?: GuildTabRequest | null | undefined;
  /** Reloj de la sesión para la cuenta atrás de los recaudadores; por defecto `Date.now`. */
  now?: (() => number) | undefined;
  onClose: () => void;
  initialPosition?: { x: number; y: number };
}

type Tab = GuildTabName;
type SortKey = "name" | "rank" | "xpGave" | "xpPercent" | "online";
interface Sort {
  key: SortKey | null;
  dir: "asc" | "desc";
}

/** Columnas que empiezan en descendente al primer clic. */
const DESC_FIRST: readonly SortKey[] = ["xpGave", "xpPercent", "online"];
const TEXT_MAX = 2048;
/** Sección de `gI` que pide cada pestaña al abrirse (`Guild.as:49-60`). */
const SECTION_OF: Partial<Record<Tab, "T" | "B" | "F" | "H">> = {
  collectors: "T",
  boosts: "B",
  farms: "F",
  houses: "H",
};
const fmt = new Intl.NumberFormat("es-ES");

function hex(color: number): string {
  return `#${(color & 0xffffff).toString(16).padStart(6, "0")}`;
}

function initials(name: string): string {
  const words = name.split(/[\s\-_']+/).filter((w) => w !== "");
  const letters = words.length > 1 ? words.map((w) => w.charAt(0)) : [name];
  return letters.join("").slice(0, 2).toUpperCase();
}

function ago(hours: number): string {
  if (hours < 24) return t("panels.guild.ago.hours", { n: Math.max(1, hours) });
  return t("panels.guild.ago.days", { n: Math.floor(hours / 24) });
}

function Emblem({ guild }: { guild: GuildState }): ReactElement {
  return (
    <span
      className={styles.emblem}
      style={{
        background: hex(guild.emblem.bgColor),
        color: hex(guild.emblem.symbolColor),
      }}
      aria-hidden="true"
      data-testid="guild-emblem"
    >
      {initials(guild.name)}
    </span>
  );
}

function Face({
  gfx,
  name,
  faceFor,
}: {
  gfx: number;
  name: string;
  faceFor: GuildPanelProps["faceFor"];
}): ReactElement {
  const url = faceFor === undefined ? null : faceFor(gfx);
  return (
    <span className={styles.face} aria-hidden="true">
      {url === null ? (
        <span className={styles.initial}>{name.charAt(0)}</span>
      ) : (
        <img src={url} alt="" draggable={false} />
      )}
    </span>
  );
}

/** Texto editable con derecho; sin él, el botón sale gris con su motivo. */
function MessageBlock({
  title,
  label,
  value,
  canEdit,
  hideWithoutRight,
  onSave,
}: {
  title: string;
  label: string;
  value: string;
  canEdit: boolean;
  hideWithoutRight: boolean;
  onSave: (text: string) => void;
}): ReactElement | null {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  if (!canEdit && hideWithoutRight && value === "") return null;
  if (editing) {
    return (
      <form
        className={styles.motd}
        onSubmit={(event) => {
          event.preventDefault();
          onSave(draft);
          setEditing(false);
        }}
      >
        <b>{title}</b>
        <textarea
          className={styles.textarea}
          value={draft}
          maxLength={TEXT_MAX}
          rows={2}
          aria-label={label}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" size="s">
          {t("panels.guild.save")}
        </Button>
        <Button
          type="button"
          size="s"
          variant="secondary"
          onClick={() => setEditing(false)}
        >
          {t("panels.guild.cancel")}
        </Button>
      </form>
    );
  }
  return (
    <div className={styles.motd}>
      <b>{title}</b>
      <span className={value === "" ? styles.muted : undefined}>
        {value === "" ? t("panels.guild.noMessage") : value}
      </span>
      <Tooltip
        side="top"
        content={
          <HudTip
            title={canEdit ? label : t("panels.guild.noRight")}
            {...(canEdit ? {} : { detail: t("panels.guild.noRightHint") })}
          />
        }
      >
        <button
          type="button"
          className={styles.link}
          aria-label={label}
          aria-disabled={!canEdit || undefined}
          data-disabled={!canEdit || undefined}
          onClick={() => {
            if (!canEdit) return;
            setDraft(value);
            setEditing(true);
          }}
        >
          {t("panels.guild.edit")}
        </button>
      </Tooltip>
    </div>
  );
}

export function GuildPanel({
  state,
  onIntent,
  ranks,
  classNameOf,
  faceFor,
  onWhisper,
  spellName,
  spellIcon,
  spellDetail,
  collectorName,
  mapInfo,
  houseName,
  mountModelName,
  tabRequest,
  now = Date.now,
  onClose,
  initialPosition,
}: GuildPanelProps): ReactElement {
  const social = state.social;
  const guild = social.guild;
  const menu = useContextMenu();
  const [tab, setTab] = useState<Tab>(tabRequest?.tab ?? "members");
  const [spellSheet, setSpellSheet] = useState<{
    id: number;
    name: string;
    level: number;
  } | null>(null);
  const seenRequest = useRef(tabRequest?.seq ?? 0);
  const [sort, setSort] = useState<Sort>({ key: null, dir: "asc" });
  const [notice, setNotice] = useState<string | null>(null);
  const [kickTarget, setKickTarget] = useState<string | null>(null);
  const [rankSel, setRankSel] = useState<number | null>(null);
  const [memberSel, setMemberSel] = useState<number | null>(null);
  const initialResult = useRef(social.guildResult);

  const guildName = guild?.name ?? null;
  // Al abrirse (y cuando se entra en un gremio nuevo) se piden info, miembros y anuncio.
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo cuando cambia el gremio; onIntent cambia de identidad
  useEffect(() => {
    if (guildName === null) return;
    onIntent({ type: "requestGuildInfo", section: "G" });
    onIntent({ type: "requestGuildInfo", section: "M" });
    onIntent({ type: "requestGuildInfo", section: "I" });
  }, [guildName]);
  // `gUT`/`gUF` o el enlace del chat: cambia de pestaña cuando llega una petición nueva.
  if (tabRequest != null && tabRequest.seq !== seenRequest.current) {
    seenRequest.current = tabRequest.seq;
    if (tabRequest.tab !== tab) setTab(tabRequest.tab);
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo al cambiar de pestaña
  useEffect(() => {
    if (guildName === null) return;
    const section = SECTION_OF[tab];
    if (section !== undefined) onIntent({ type: "requestGuildInfo", section });
  }, [tab]);

  const rankById = useMemo(
    () => new Map((ranks ?? []).map((r) => [r.id, r])),
    [ranks],
  );
  const rankName = (id: number): string =>
    rankById.get(id)?.name ?? t("panels.guild.rankN", { n: id });

  const members = useMemo(
    () => [...(guild?.members?.values() ?? [])],
    [guild?.members],
  );
  const myId = state.character?.id ?? null;
  const me = members.find((m) => m.id === myId);
  const myName = state.character?.name ?? null;
  const rights = guild?.myRights ?? 0;
  const canBan = can(rights, GUILD_RIGHTS.BAN);

  const sorted = useMemo(() => {
    const order = (id: number): number => rankById.get(id)?.order ?? id;
    const list = [...members];
    const byDefault = (a: GuildMember, b: GuildMember): number =>
      Number(b.online) - Number(a.online) ||
      order(a.rank) - order(b.rank) ||
      a.name.localeCompare(b.name, "es");
    if (sort.key === null) return list.sort(byDefault);
    const sign = sort.dir === "asc" ? 1 : -1;
    const value = (m: GuildMember): number | string => {
      switch (sort.key) {
        case "name":
          return m.name;
        case "rank":
          return order(m.rank);
        case "xpGave":
          return m.xpGave;
        case "xpPercent":
          return m.xpPercent;
        default:
          return Number(m.online);
      }
    };
    return list.sort((a, b) => {
      const x = value(a);
      const y = value(b);
      const cmp =
        typeof x === "string" && typeof y === "string"
          ? x.localeCompare(y, "es")
          : Number(x) - Number(y);
      return sign * cmp || byDefault(a, b);
    });
  }, [members, sort, rankById]);

  function sortBy(key: SortKey): void {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: DESC_FIRST.includes(key) ? "desc" : "asc" },
    );
  }

  function run(intent: Intent): IntentResult {
    const result = onIntent(intent);
    setNotice(
      result.ok
        ? null
        : t(
            result.reason === "noRights"
              ? "panels.guild.noRight"
              : "panels.guild.refused",
          ),
    );
    return result;
  }

  function refreshMembers(): void {
    onIntent({ type: "requestGuildInfo", section: "M" });
  }

  function openRowMenu(
    member: GuildMember,
    event: { currentTarget: HTMLElement },
  ): void {
    const box = event.currentTarget.getBoundingClientRect();
    const isMe = member.id === myId;
    const items: MenuEntry[] = [];
    if (!isMe && member.online && onWhisper !== undefined) {
      items.push({
        id: "whisper",
        label: t("panels.guild.menu.whisper"),
        onSelect: () => onWhisper(member.name),
      });
    }
    items.push({
      id: "profile",
      label: t("panels.guild.menu.profile"),
      onSelect: () => {
        setRankSel(member.rank);
        setMemberSel(member.id);
        setTab("rights");
      },
    });
    if (isMe) {
      items.push({
        id: "leave",
        label: t("panels.guild.menu.leave"),
        onSelect: () => setKickTarget(member.name),
      });
    } else if (canBan && member.rank !== 1) {
      items.push({
        id: "kick",
        label: t("panels.guild.menu.kick"),
        onSelect: () => setKickTarget(member.name),
      });
    }
    menu.openAt(box.left, box.bottom, items, member.name);
  }

  function confirmKick(): void {
    if (kickTarget === null) return;
    const result = run({ type: "kickFromGuild", name: kickTarget });
    setKickTarget(null);
    if (result.ok) refreshMembers();
  }

  const frame = (children: ReactElement): ReactElement => (
    <Window
      id="guild"
      title={t("panels.guild.title")}
      shortcut="G"
      width={800}
      height={600}
      onClose={onClose}
      {...(initialPosition === undefined ? {} : { initialPosition })}
    >
      {children}
    </Window>
  );

  if (guild === null) {
    return frame(
      <p className={styles.empty} role="status">
        {t("panels.guild.none")}
      </p>,
    );
  }

  const xp = guild.xp;
  const xpPercent =
    xp === null
      ? 0
      : xp.max === null
        ? 100
        : Math.min(
            100,
            Math.max(0, ((xp.cur - xp.min) / (xp.max - xp.min)) * 100),
          );
  const online = members.filter((m) => m.online).length;
  const loadingMembers = guild.members === null;

  const kickResult = social.guildResult;
  const resultError =
    kickResult !== null &&
    kickResult !== initialResult.current &&
    kickResult.op === "kick" &&
    kickResult.result !== "kicked"
      ? t(
          kickResult.result === "noRight"
            ? "panels.guild.noRight"
            : "panels.guild.kick.notMember",
        )
      : null;
  const banner = notice ?? resultError;

  const head = (
    <div className={styles.top}>
      <Emblem guild={guild} />
      <div className={styles.who}>
        <h4>
          {guild.name}{" "}
          {guild.level !== null && (
            <span>{t("panels.guild.level", { level: guild.level })}</span>
          )}
        </h4>
        <div
          className={styles.xp}
          role="progressbar"
          aria-label={t("panels.guild.xp")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(xpPercent)}
        >
          <i style={{ width: `${xpPercent}%` }} />
          <span>
            {xp === null
              ? t("panels.guild.loading")
              : xp.max === null
                ? t("panels.guild.xpMax", { cur: fmt.format(xp.cur) })
                : t("panels.guild.xpOf", {
                    cur: fmt.format(xp.cur),
                    max: fmt.format(xp.max),
                  })}
          </span>
        </div>
        <div className={styles.chips}>
          {!loadingMembers && (
            <span className={styles.chip}>
              {t("panels.guild.chip.members", {
                total: members.length,
                online,
              })}
            </span>
          )}
          {me !== undefined && (
            <>
              <span className={styles.chip}>
                {t("panels.guild.chip.rank", { rank: rankName(me.rank) })}
              </span>
              <span className={styles.chip}>
                {t("panels.guild.chip.give", { percent: me.xpPercent })}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );

  const messages = (
    <>
      <MessageBlock
        title={t("panels.guild.announce")}
        label={t("panels.guild.editAnnounce")}
        value={guild.announce?.text ?? ""}
        canEdit={can(rights, GUILD_RIGHTS.EDIT_INFOS)}
        hideWithoutRight={false}
        onSave={(text) => {
          if (run({ type: "editGuildAnnounce", text }).ok) {
            onIntent({ type: "requestGuildInfo", section: "I" });
          }
        }}
      />
      <MessageBlock
        title={t("panels.guild.note")}
        label={t("panels.guild.editNote")}
        value={guild.note?.text ?? ""}
        canEdit={can(rights, GUILD_RIGHTS.EDIT_NOTES)}
        hideWithoutRight
        onSave={(text) => {
          if (run({ type: "editGuildNote", text }).ok) {
            onIntent({ type: "requestGuildInfo", section: "G" });
          }
        }}
      />
    </>
  );

  const columns: { key: SortKey; label: string }[] = [
    { key: "name", label: t("panels.guild.col.name") },
    { key: "rank", label: t("panels.guild.col.rank") },
    { key: "xpGave", label: t("panels.guild.col.xp") },
    { key: "xpPercent", label: t("panels.guild.col.percent") },
    { key: "online", label: t("panels.guild.col.status") },
  ];

  const membersPane = loadingMembers ? (
    <p className={styles.empty} role="status">
      {t("panels.guild.loading")}
    </p>
  ) : (
    <div className={styles.table} data-testid="guild-members">
      <div className={styles.head}>
        <span />
        {columns.map((c) => (
          <button
            key={c.key}
            type="button"
            className={styles.sort}
            data-col={c.key}
            data-sort={
              sort.key === c.key
                ? sort.dir === "asc"
                  ? "ascending"
                  : "descending"
                : undefined
            }
            aria-label={c.label}
            onClick={() => sortBy(c.key)}
          >
            {c.key === "online" ? "" : c.label}
            {sort.key === c.key && (
              <i aria-hidden="true">{sort.dir === "asc" ? "▲" : "▼"}</i>
            )}
          </button>
        ))}
        <span />
      </div>
      <ul className={styles.list}>
        {sorted.map((m) => {
          const isMe = m.id === myId;
          const cls = classNameOf?.(Math.floor(m.gfx / 10));
          const statusText = m.online
            ? t("panels.guild.online")
            : t("panels.guild.offline", { ago: ago(m.hoursSinceLastLogin) });
          return (
            <li
              key={m.id}
              className={styles.row}
              data-testid="guild-row"
              data-online={m.online || undefined}
              data-me={isMe || undefined}
            >
              <Face gfx={m.gfx} name={m.name} faceFor={faceFor} />
              <span className={styles.name}>
                <b>{isMe ? t("panels.guild.you", { name: m.name }) : m.name}</b>
                <small>
                  {[cls, t("panels.guild.levelOf", { level: m.level })]
                    .filter((p) => p !== undefined && p !== "")
                    .join(" · ")}
                </small>
              </span>
              <span className={styles.rank}>{rankName(m.rank)}</span>
              <span>{fmt.format(m.xpGave)}</span>
              <span>{m.xpPercent} %</span>
              <span
                className={styles.status}
                role="img"
                aria-label={statusText}
                title={statusText}
              >
                <i className={m.online ? styles.dotOn : styles.dot} />
              </span>
              <button
                type="button"
                className={styles.more}
                aria-label={t("panels.guild.menu.of", { name: m.name })}
                onClick={(event) => openRowMenu(m, event)}
              >
                ⋯
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const collectors = guild.collectors;
  const collectorsPane = (
    <GuildCollectorsPane
      guild={guild}
      myId={myId}
      now={now}
      collectorName={collectorName}
      zoneOf={(mapId) => mapInfo?.(mapId)?.zone ?? null}
      kamas={state.inventory.kamas}
      run={run}
    />
  );
  const estatePane = (view: "farms" | "houses"): ReactElement => (
    <GuildEstatePane
      guild={guild}
      view={view}
      mapInfo={mapInfo}
      houseName={houseName}
      mountModelName={mountModelName}
      run={run}
    />
  );

  // Mejoras: el servidor contesta cada `gB`/`gb` con un `gIB` nuevo, no hace falta volver a pedirlo.
  const boosts = guild.boosts;
  const canBoost = can(rights, GUILD_RIGHTS.BOOST);
  const boostsPane =
    boosts === null ? (
      <p className={styles.empty} role="status">
        {t("panels.guild.loading")}
      </p>
    ) : (
      <div className={styles.boosts} data-testid="guild-boosts">
        <div className={styles.points}>
          <b data-testid="guild-boost-points">
            {t("panels.guild.boost.points", { n: boosts.capital })}
          </b>
          <span className={styles.note}>
            {canBoost
              ? t("panels.guild.boost.pointsHint")
              : t("panels.guild.boost.readOnly")}
          </span>
        </div>
        <section className={styles.bcol}>
          <h5>{t("panels.guild.boost.stats")}</h5>
          <div className={styles.brow}>
            <span>{t("panels.guild.boost.lp")}</span>
            <b>{fmt.format(boosts.base)}</b>
          </div>
          <div className={styles.brow}>
            <span>{t("panels.guild.boost.damage")}</span>
            <b>{fmt.format(boosts.level)}</b>
          </div>
          {GUILD_BOOST_RULES.map((rule) => {
            const name = t(`panels.guild.boost.${rule.key}`);
            const check = checkGuildBoost(boosts, rule.key);
            const detail =
              check === "maxLevel"
                ? t("panels.guild.boost.maxed")
                : t("panels.guild.boost.cost", {
                    cost: rule.cost,
                    step: rule.step,
                    max: fmt.format(rule.max),
                  });
            return (
              <div
                key={rule.key}
                className={styles.brow}
                data-testid="guild-boost"
                data-key={rule.key}
              >
                <span>{name}</span>
                <b>{fmt.format(rule.value(boosts))}</b>
                {canBoost && (
                  <Tooltip
                    side="top"
                    content={
                      <HudTip
                        title={detail}
                        {...(check === "noCapital"
                          ? { detail: t("panels.guild.boost.noPoints") }
                          : {})}
                      />
                    }
                  >
                    <button
                      type="button"
                      className={styles.plus}
                      aria-label={t("panels.guild.boost.add", { name })}
                      aria-disabled={check !== "ok" || undefined}
                      data-disabled={check !== "ok" || undefined}
                      onClick={() => {
                        if (check === "ok") {
                          run({ type: "guildBoost", key: rule.key });
                        }
                      }}
                    >
                      +
                    </button>
                  </Tooltip>
                )}
              </div>
            );
          })}
        </section>
        <section className={styles.bcol}>
          <h5>{t("panels.guild.boost.spells")}</h5>
          {boosts.spells.length === 0 ? (
            <p className={styles.note}>{t("panels.guild.boost.noSpells")}</p>
          ) : (
            [...boosts.spells]
              .sort((a, b) => a.id - b.id)
              .map((spell) => {
                const name =
                  spellName?.(spell.id) ??
                  t("panels.guild.boost.spellN", { n: spell.id });
                const check = checkGuildSpellBoost(boosts, spell.id);
                return (
                  <div
                    key={spell.id}
                    className={styles.brow}
                    data-testid="guild-boost-spell"
                    data-level={spell.level}
                    data-off={spell.level === 0 || undefined}
                  >
                    <span className={styles.spell}>
                      <i aria-hidden="true">{spellIcon?.(spell.id)}</i>
                      {spellDetail === undefined ? (
                        name
                      ) : (
                        <button
                          type="button"
                          className={estate.spellLink}
                          data-testid="guild-boost-spell-sheet"
                          onClick={() =>
                            setSpellSheet({
                              id: spell.id,
                              name,
                              level: spell.level,
                            })
                          }
                        >
                          {name}
                        </button>
                      )}
                    </span>
                    <b>
                      {t("panels.guild.boost.spellLevel", {
                        level: spell.level,
                        max: GUILD_SPELL_MAX_LEVEL,
                      })}
                    </b>
                    {canBoost && (
                      <Tooltip
                        side="top"
                        content={
                          <HudTip
                            title={
                              check === "maxLevel"
                                ? t("panels.guild.boost.maxed")
                                : t("panels.guild.boost.spellCost", {
                                    cost: GUILD_SPELL_BOOST_COST,
                                  })
                            }
                            {...(check === "noCapital"
                              ? { detail: t("panels.guild.boost.noPoints") }
                              : {})}
                          />
                        }
                      >
                        <button
                          type="button"
                          className={styles.plus}
                          aria-label={t("panels.guild.boost.add", { name })}
                          aria-disabled={check !== "ok" || undefined}
                          data-disabled={check !== "ok" || undefined}
                          onClick={() => {
                            if (check === "ok") {
                              run({
                                type: "guildBoostSpell",
                                spellId: spell.id,
                              });
                            }
                          }}
                        >
                          +
                        </button>
                      </Tooltip>
                    )}
                  </div>
                );
              })
          )}
        </section>
      </div>
    );

  // Rangos y derechos: los derechos viven en cada miembro (`gP`), no en el rango.
  const rankList: GuildRankInfo[] = [
    ...(ranks ??
      [...new Set(members.map((m) => m.rank))].map((id) => ({
        id,
        name: rankName(id),
        order: id,
      }))),
  ].sort((a, b) => a.order - b.order);
  const selRank = rankSel ?? me?.rank ?? rankList[0]?.id ?? 1;
  const holders = members.filter((m) => m.rank === selRank);
  const target = holders.find((m) => m.id === memberSel) ?? holders[0];
  const rightsPane = (
    <div className={styles.rights}>
      <div
        className={styles.rks}
        role="listbox"
        aria-label={t("panels.guild.ranks")}
      >
        {rankList.map((r) => (
          <button
            key={r.id}
            type="button"
            role="option"
            aria-selected={r.id === selRank}
            onClick={() => {
              setRankSel(r.id);
              setMemberSel(null);
            }}
          >
            {r.name}
            <small>{members.filter((m) => m.rank === r.id).length}</small>
          </button>
        ))}
      </div>
      <div className={styles.rg}>
        <h5>{t("panels.guild.rightsOf", { rank: rankName(selRank) })}</h5>
        {target === undefined ? (
          <p className={styles.note}>{t("panels.guild.noHolders")}</p>
        ) : (
          <>
            <label className={styles.pick}>
              {t("panels.guild.member")}
              <select
                value={target.id}
                onChange={(event) => setMemberSel(Number(event.target.value))}
              >
                {holders.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <GuildMemberSheet
              key={`${target.id}:${target.rank}:${target.xpPercent}:${target.rights}`}
              target={target}
              myId={myId}
              myRights={rights}
              myRank={me?.rank ?? null}
              ranks={rankList}
              rankName={rankName}
              run={run}
              onSaved={() => {
                refreshMembers();
                // Tras un cambio de rango el miembro sale de la lista del rango elegido.
                setRankSel(null);
                setMemberSel(target.id);
              }}
            />
          </>
        )}
      </div>
    </div>
  );

  const leaving = kickTarget === myName;
  return (
    <>
      {frame(
        <div className={styles.body}>
          {head}
          {messages}
          {banner !== null && (
            <p className={styles.error} role="alert">
              {banner}
            </p>
          )}
          <Tabs
            className={styles.tabs ?? ""}
            value={tab}
            onValueChange={(next) => setTab(next as Tab)}
            items={[
              {
                value: "members",
                label: (
                  <>
                    {t("panels.guild.tab.members")}{" "}
                    <small>{members.length}</small>
                  </>
                ),
                content: tab === "members" ? membersPane : null,
              },
              {
                value: "collectors",
                label: (
                  <>
                    {t("panels.guild.tab.collectors")}{" "}
                    <small>{collectors?.list.length ?? 0}</small>
                  </>
                ),
                content: tab === "collectors" ? collectorsPane : null,
              },
              {
                value: "farms",
                label: (
                  <>
                    {t("panels.guild.tab.farms")}{" "}
                    <small>{guild.farms?.farms.length ?? 0}</small>
                  </>
                ),
                content: tab === "farms" ? estatePane("farms") : null,
              },
              {
                value: "houses",
                label: (
                  <>
                    {t("panels.guild.tab.houses")}{" "}
                    <small>{guild.houses?.length ?? 0}</small>
                  </>
                ),
                content: tab === "houses" ? estatePane("houses") : null,
              },
              {
                value: "boosts",
                label: t("panels.guild.tab.boosts"),
                content: tab === "boosts" ? boostsPane : null,
              },
              {
                value: "rights",
                label: t("panels.guild.tab.rights"),
                content: tab === "rights" ? rightsPane : null,
              },
            ]}
          />
        </div>,
      )}
      <Dialog
        open={kickTarget !== null}
        onCancel={() => setKickTarget(null)}
        onConfirm={confirmKick}
        title={t(
          leaving ? "panels.guild.leave.title" : "panels.guild.kick.title",
        )}
        description={t(
          leaving ? "panels.guild.leave.text" : "panels.guild.kick.text",
          { name: kickTarget ?? "" },
        )}
        confirmLabel={t(
          leaving ? "panels.guild.menu.leave" : "panels.guild.menu.kick",
        )}
        tone="danger"
      />
      {spellSheet !== null && spellDetail !== undefined && (
        <SpellSheetWindow
          key={spellSheet.id}
          spellId={spellSheet.id}
          name={spellSheet.name}
          level={spellSheet.level}
          maxLevel={GUILD_SPELL_MAX_LEVEL}
          detailOf={spellDetail}
          icon={spellIcon?.(spellSheet.id)}
          initialPosition={{ x: 560, y: 80 }}
          onClose={() => setSpellSheet(null)}
        />
      )}
    </>
  );
}
