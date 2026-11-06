/**
 * Ventana «Kolizeum» (sprints 44 y 45; `docs/pvp-fantasma.md`): el Kolizeum con fantasmas y la
 * liga mensual. Tres pestañas: «Combatir» (mi división, la cola y las defensas de mi fantasma),
 * «Mi fantasma» (perfil de IA y hechizos prioritarios) y «Clasificación» (general, por división y
 * por clase, con el perfil de cada jugador).
 *
 * Presentacional: recibe la vista de `selectLeague` y avisa con `onJoin`, `onLeave`, `onSaveGhost`,
 * `onRanking`, `onProfile` y `onClose` (el host manda las intenciones `league*`). Los nombres de
 * clase y hechizo los resuelve el host con el lang.
 */

import {
  LEAGUE_MAX_PRIORITY_SPELLS,
  LEAGUE_PAGE_SIZE,
  type LeagueView,
} from "@dc/game-core";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { Button } from "../../components/Button";
import { Select } from "../../components/Select";
import { Tabs } from "../../components/Tabs";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import { formatDate, formatNumber } from "../../i18n/format";
import styles from "./Kolizeum.module.css";
import {
  CLASS_FILTER_IDS,
  DIVISION_IDS,
  divisionName,
  formatChange,
  seasonTitle,
} from "./model";

export interface KolizeumResolvers {
  className: (classId: number) => string;
  spellName: (spellId: number) => string;
}

export type GhostProfileId = "a" | "d" | "r";
export type RankingScope = "g" | "d" | "c";

export interface KolizeumWindowProps {
  view: LeagueView;
  resolve: KolizeumResolvers;
  onJoin: () => void;
  onLeave: () => void;
  onSaveGhost: (profile: GhostProfileId, spells: readonly number[]) => void;
  onRanking: (scope: RankingScope, filter: number | null, page: number) => void;
  onProfile: (playerId: number) => void;
  onClose: () => void;
}

const PROFILES: readonly GhostProfileId[] = ["a", "d", "r"];

function Outcome({
  won,
  change,
}: {
  won: boolean;
  change: number;
}): ReactElement {
  return (
    <b className={styles.outcome} data-won={won || undefined}>
      {won ? t("league.result.win") : t("league.result.loss")},{" "}
      {formatChange(change)} {t("league.elo")}
    </b>
  );
}

function CombatTab({
  view,
  resolve,
  onJoin,
  onLeave,
}: Pick<
  KolizeumWindowProps,
  "view" | "resolve" | "onJoin" | "onLeave"
>): ReactElement {
  const { score, queue, match, result } = view;
  const queued = queue.status !== "idle";
  const joinBlock = view.inFight
    ? t("league.joinFight")
    : view.attacksLeft === 0
      ? t("league.joinLimit")
      : null;
  return (
    <div className={styles.tab}>
      {score === null ? (
        <p className={styles.muted} role="status" data-part="loading">
          {t("league.loading")}
        </p>
      ) : (
        <section
          className={styles.card}
          aria-label={t("league.summary")}
          data-part="summary"
        >
          <div className={styles.division}>
            <b data-part="division">{divisionName(score.division)}</b>
            <span data-part="rating">
              {t("league.rating", { n: formatNumber(score.rating) })}
            </span>
          </div>
          <p className={styles.line}>
            <span data-part="record">
              {t("league.wins", { count: score.wins })},{" "}
              {t("league.losses", { count: score.losses })}
            </span>
            <span data-part="position">
              {score.position === 0
                ? t("league.noPosition")
                : t("league.position", { n: score.position })}
            </span>
          </p>
          <p className={styles.line}>
            <span data-part="attacks">
              {t("league.attacks", {
                used: score.attacksToday,
                max: score.attacksMax,
              })}
            </span>
            <span className={styles.muted}>
              {view.nextDivisionRating === null
                ? t("league.topDivision")
                : t("league.nextDivision", { n: view.nextDivisionRating })}
            </span>
          </p>
          <p className={styles.muted}>
            {t("league.season", {
              season: seasonTitle(score.division, score.season),
            })}
          </p>
        </section>
      )}

      <section
        className={styles.card}
        aria-label={t("league.queue.title")}
        data-part="queue"
      >
        <p className={styles.queueText} role="status" aria-live="polite">
          {queue.status === "idle"
            ? t("league.queue.idle")
            : queue.status === "live"
              ? t("league.queue.live", { seconds: queue.seconds })
              : t("league.queue.ghost", { seconds: queue.seconds })}
        </p>
        {queue.status === "live" && (
          <p className={styles.muted} data-part="ghostWait">
            {queue.secondsToGhost === 0
              ? t("league.queue.ghostSoon")
              : t("league.queue.liveWait", {
                  seconds: queue.secondsToGhost ?? 0,
                })}
          </p>
        )}
        <div className={styles.actions}>
          {queued ? (
            <Button variant="danger" size="m" onClick={onLeave}>
              {t("league.leave")}
            </Button>
          ) : (
            <Button
              variant="confirm"
              size="m"
              disabled={joinBlock !== null || score === null}
              {...(joinBlock === null ? {} : { title: joinBlock })}
              onClick={onJoin}
            >
              {t("league.join")}
            </Button>
          )}
        </div>
        {!queued && joinBlock !== null && (
          <p className={styles.muted} role="note">
            {joinBlock}
          </p>
        )}
      </section>

      {match !== null && (
        <section
          className={styles.card}
          aria-label={t("league.match.title")}
          data-part="match"
        >
          <b>{t("league.match.title")}</b>
          <p className={styles.line}>
            {t("league.match.rival", {
              name: match.name,
              mode: t(`league.mode.${match.mode}`),
              class: resolve.className(match.classId),
              level: match.level,
              rating: match.rating,
            })}
          </p>
        </section>
      )}

      {result !== null && match === null && (
        <section
          className={styles.card}
          aria-label={t("league.result.title")}
          data-part="result"
        >
          <span className={styles.muted}>{t("league.result.title")}</span>
          <p className={styles.line}>
            <Outcome won={result.won} change={result.change} />
            <span>
              {t(`league.mode.${result.mode}`)},{" "}
              {t("league.rating", { n: result.rating })}
            </span>
          </p>
        </section>
      )}

      <section
        className={styles.card}
        aria-label={t("league.defenses.title")}
        data-part="defenses"
      >
        <b>{t("league.defenses.title")}</b>
        {view.defenses.length === 0 ? (
          <p className={styles.muted}>{t("league.defenses.empty")}</p>
        ) : (
          <ul className={styles.list}>
            {view.defenses.map((d) => (
              <li
                key={`${d.at ?? "now"}-${d.attacker}-${d.level}-${d.change}`}
                className={styles.defense}
                data-won={d.won || undefined}
              >
                <span className={styles.defenseWho}>
                  <b>{d.attacker}</b>
                  <small>
                    {t("league.classLevel", {
                      class: resolve.className(d.classId),
                      level: d.level,
                    })}
                    {d.at === null
                      ? ""
                      : ` · ${formatDate(d.at * 1000, { dateStyle: "short", timeStyle: "short" })}`}
                  </small>
                </span>
                <span>
                  {d.won ? t("league.defense.won") : t("league.defense.lost")},{" "}
                  {formatChange(d.change)} {t("league.elo")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function sameSpells(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function GhostTab({
  view,
  resolve,
  onSaveGhost,
}: Pick<
  KolizeumWindowProps,
  "view" | "resolve" | "onSaveGhost"
>): ReactElement {
  const saved = view.ghost;
  const [profile, setProfile] = useState<GhostProfileId>(saved?.profile ?? "a");
  const [spells, setSpells] = useState<readonly number[]>(saved?.spells ?? []);
  // El servidor confirma con `YKZ|C`: el formulario se pone a su valor cuando cambia.
  const savedProfile = saved?.profile;
  const savedSpells = saved?.spells;
  useEffect(() => {
    if (savedProfile !== undefined) setProfile(savedProfile);
    if (savedSpells !== undefined) setSpells(savedSpells);
  }, [savedProfile, savedSpells]);

  const unchanged =
    saved !== null &&
    saved.profile === profile &&
    sameSpells(saved.spells, spells);
  const toggle = (id: number): void => {
    setSpells((current) =>
      current.includes(id)
        ? current.filter((s) => s !== id)
        : current.length >= LEAGUE_MAX_PRIORITY_SPELLS
          ? current
          : [...current, id],
    );
  };
  return (
    <div className={styles.tab}>
      <p className={styles.text}>{t("league.ghost.intro")}</p>
      <fieldset className={styles.fieldset}>
        <legend>{t("league.ghost.profile")}</legend>
        {PROFILES.map((id) => (
          <label
            key={id}
            className={styles.option}
            data-checked={profile === id || undefined}
          >
            <input
              type="radio"
              name="league-ghost-profile"
              value={id}
              checked={profile === id}
              onChange={() => setProfile(id)}
            />
            <span>
              <b>{t(`league.ghost.profile.${id}`)}</b>
              <small>{t(`league.ghost.profile.${id}.desc`)}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className={styles.fieldset}>
        <legend>{t("league.ghost.spells")}</legend>
        <p className={styles.muted}>
          {t("league.ghost.spellsHelp", { max: LEAGUE_MAX_PRIORITY_SPELLS })}
        </p>
        {view.ownSpells.length === 0 ? (
          <p className={styles.muted}>{t("league.ghost.noSpells")}</p>
        ) : (
          <ul className={styles.spells}>
            {view.ownSpells.map((id) => {
              const index = spells.indexOf(id);
              const chosen = index >= 0;
              const full =
                !chosen && spells.length >= LEAGUE_MAX_PRIORITY_SPELLS;
              return (
                <li key={id}>
                  <label
                    className={styles.spell}
                    data-checked={chosen || undefined}
                    data-disabled={full || undefined}
                  >
                    <input
                      type="checkbox"
                      checked={chosen}
                      disabled={full}
                      onChange={() => toggle(id)}
                    />
                    <span>{resolve.spellName(id)}</span>
                    {chosen && (
                      <em className={styles.priority} data-part="priority">
                        {t("league.ghost.priority", { n: index + 1 })}
                      </em>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>
      <div className={styles.actions}>
        <span className={styles.muted} role="status" data-part="saved">
          {saved === null
            ? t("league.loading")
            : unchanged
              ? t("league.ghost.saved")
              : t("league.ghost.unsaved")}
        </span>
        <Button
          variant="confirm"
          size="m"
          disabled={unchanged || saved === null}
          onClick={() => onSaveGhost(profile, spells)}
        >
          {t("league.ghost.save")}
        </Button>
      </div>
    </div>
  );
}

function RankingTab({
  view,
  resolve,
  onRanking,
  onProfile,
}: Pick<
  KolizeumWindowProps,
  "view" | "resolve" | "onRanking" | "onProfile"
>): ReactElement {
  const [scope, setScope] = useState<RankingScope>("g");
  const [division, setDivision] = useState<number>(view.score?.division ?? 0);
  const [classId, setClassId] = useState(CLASS_FILTER_IDS[0] ?? 1);
  const [page, setPage] = useState(0);
  const [opened, setOpened] = useState<number | null>(null);
  const request = useRef(onRanking);
  request.current = onRanking;
  const filter = scope === "g" ? null : scope === "d" ? division : classId;
  useEffect(() => {
    request.current(scope, filter, page);
  }, [scope, filter, page]);

  const loaded = view.ranking;
  const current =
    loaded !== null &&
    loaded.scope === scope &&
    loaded.filter === filter &&
    loaded.page === page
      ? loaded
      : null;
  const pages = Math.max(
    1,
    Math.ceil((current?.total ?? 0) / LEAGUE_PAGE_SIZE),
  );

  if (opened !== null) {
    const profile =
      view.profile !== null && view.profile.playerId === opened
        ? view.profile
        : null;
    return (
      <div className={styles.tab}>
        <div className={styles.actions}>
          <Button size="s" onClick={() => setOpened(null)}>
            {t("league.profile.back")}
          </Button>
        </div>
        {profile === null ? (
          <p className={styles.muted} role="status">
            {t(
              view.profileLoading
                ? "league.profile.loading"
                : "league.profile.missing",
            )}
          </p>
        ) : (
          <section
            className={styles.card}
            aria-label={profile.name}
            data-part="profile"
          >
            <div className={styles.division}>
              <b>{profile.name}</b>
              <span>
                {divisionName(profile.division)},{" "}
                {t("league.rating", { n: formatNumber(profile.rating) })}
              </span>
            </div>
            <p className={styles.line}>
              {t("league.classLevel", {
                class: resolve.className(profile.classId),
                level: profile.level,
              })}
              {" · "}
              {t("league.wins", { count: profile.wins })},{" "}
              {t("league.losses", { count: profile.losses })}
            </p>
            <b>{t("league.profile.history")}</b>
            {profile.history.length === 0 ? (
              <p className={styles.muted}>{t("league.profile.noHistory")}</p>
            ) : (
              <ul className={styles.list} data-part="history">
                {profile.history.map((h) => (
                  <li key={h.season} className={styles.historyRow}>
                    <b>{seasonTitle(h.division, h.season)}</b>
                    <span>
                      {t("league.profile.position", { n: h.position })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    );
  }

  const scopes: readonly RankingScope[] = ["g", "d", "c"];
  return (
    <div className={styles.tab}>
      <div
        className={styles.scopes}
        role="toolbar"
        aria-label={t("league.ranking.scope")}
      >
        {scopes.map((id) => (
          <Button
            key={id}
            size="s"
            variant={scope === id ? "primary" : "secondary"}
            aria-pressed={scope === id}
            onClick={() => {
              setScope(id);
              setPage(0);
            }}
          >
            {t(`league.scope.${id}`)}
          </Button>
        ))}
      </div>
      {scope === "d" && (
        <Select
          label={t("league.ranking.division")}
          value={String(division)}
          options={DIVISION_IDS.map((id) => ({
            value: String(id),
            label: divisionName(id),
          }))}
          onValueChange={(next) => {
            setDivision(Number(next));
            setPage(0);
          }}
        />
      )}
      {scope === "c" && (
        <Select
          label={t("league.ranking.class")}
          value={String(classId)}
          options={CLASS_FILTER_IDS.map((id) => ({
            value: String(id),
            label: resolve.className(id) || String(id),
          }))}
          onValueChange={(next) => {
            setClassId(Number(next));
            setPage(0);
          }}
        />
      )}
      {current === null ? (
        <p className={styles.muted} role="status" data-part="loading">
          {t("league.ranking.loading")}
        </p>
      ) : current.rows.length === 0 ? (
        <p className={styles.muted} data-part="empty">
          {t("league.ranking.empty")}
        </p>
      ) : (
        <ol
          className={styles.ranking}
          aria-label={t("league.ranking.list")}
          data-part="rows"
        >
          {current.rows.map((row) => (
            <li key={row.playerId}>
              <button
                type="button"
                className={styles.rankRow}
                data-player={row.playerId}
                aria-label={t("league.ranking.open", { name: row.name })}
                onClick={() => {
                  setOpened(row.playerId);
                  onProfile(row.playerId);
                }}
              >
                <b className={styles.rankPos}>{row.position}</b>
                <span className={styles.rankName}>
                  <b>{row.name}</b>
                  <small>
                    {t("league.classLevel", {
                      class: resolve.className(row.classId),
                      level: row.level,
                    })}
                  </small>
                </span>
                <span className={styles.rankElo}>
                  <b>{formatNumber(row.rating)}</b>
                  <small>{divisionName(row.division)}</small>
                </span>
                <span className={styles.rankRecord}>
                  {row.wins}/{row.losses}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className={styles.pager}>
        <Button
          size="s"
          disabled={page === 0}
          onClick={() => setPage(page - 1)}
        >
          {t("league.ranking.prev")}
        </Button>
        <span data-part="page">
          {t("league.ranking.page", { page: page + 1, pages })}
        </span>
        <Button
          size="s"
          disabled={page + 1 >= pages}
          onClick={() => setPage(page + 1)}
        >
          {t("league.ranking.next")}
        </Button>
      </div>
    </div>
  );
}

export function KolizeumWindow({
  view,
  resolve,
  onJoin,
  onLeave,
  onSaveGhost,
  onRanking,
  onProfile,
  onClose,
}: KolizeumWindowProps): ReactElement {
  return (
    <Window
      id="league"
      title={t("league.window")}
      width={620}
      height={600}
      initialPosition={{ x: 330, y: 30 }}
      onClose={onClose}
      initialFocus="button"
    >
      <Tabs
        className={styles.tabs ?? ""}
        items={[
          {
            value: "fight",
            label: t("league.tab.fight"),
            content: (
              <CombatTab
                view={view}
                resolve={resolve}
                onJoin={onJoin}
                onLeave={onLeave}
              />
            ),
          },
          {
            value: "ghost",
            label: t("league.tab.ghost"),
            content: (
              <GhostTab
                view={view}
                resolve={resolve}
                onSaveGhost={onSaveGhost}
              />
            ),
          },
          {
            value: "ranking",
            label: t("league.tab.ranking"),
            content: (
              <RankingTab
                view={view}
                resolve={resolve}
                onRanking={onRanking}
                onProfile={onProfile}
              />
            ),
          },
        ]}
      />
    </Window>
  );
}
