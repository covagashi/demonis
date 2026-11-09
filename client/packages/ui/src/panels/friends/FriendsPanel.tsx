/**
 * Ventana de amigos y enemigos (sprint 23, T8). Maqueta v13 aprobada
 * (`docs/maquetas/capturas/23-amigos.webp`, `fuente/menu/menus.js` `renderF`): pestañas Amigos
 * (`conectados/total`), Enemigos e Ignorados, campo de alta, filas con cara, nombre, clase y nivel,
 * estado y acciones, y la casilla de avisos de conexión.
 *
 * Presentacional: lee `state.social` y `state.party` y solo llama a `onIntent` (`refreshFriends`,
 * `refreshEnemies`, `addFriend`, `addFriendByAccount`, `addEnemy`, `addEnemyByAccount`, `removeFriend`,
 * `removeEnemy`, `setFriendNotify`, `partyInvite`). El mensaje privado lo resuelve el llamador
 * (`onWhisper`). Desviaciones de la maqueta, porque el servidor no da el dato: no hay lista de
 * Ignorados (pestaña deshabilitada), `FL` no trae mapa ni «hace N» (estado «Conectado» o
 * «Desconectado») y «Unirse» sale deshabilitado.
 *
 * Particularidades del servidor (`docs/server-issues.md`): los errores de `iA`/`iD` llegan como
 * `FDEf` y el reducer los marca como del lado Amigos, así que el panel recuerda el lado y la
 * operación de la última orden enviada y atribuye el error a ese lado. `iAK` guarda el login de la
 * cuenta como clave y `iD*<clave>` no lo encuentra; tras añadir un enemigo se pide `iL` una vez
 * (cuando cambia la lista) para recuperar la clave canónica.
 */

import type {
  FriendEntry,
  Intent,
  IntentResult,
  SessionState,
} from "@dc/game-core";
import { type ReactElement, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { Tabs } from "../../components/Tabs";
import { Tooltip } from "../../components/Tooltip";
import { Window } from "../../components/Window";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import styles from "./FriendsPanel.module.css";

export interface FriendsPanelProps {
  state: SessionState;
  onIntent: (intent: Intent) => IntentResult;
  /** Nombre de la clase por id (`lang.classes`). */
  classNameOf?: ((classId: number) => string) | undefined;
  /** URL de la cara de un gfx de personaje; sin ella se pinta la inicial. */
  faceFor?: ((gfx: number) => string | null) | undefined;
  /** Mensaje privado a un jugador (rellena el chat con `/w nombre `). */
  onWhisper?: ((name: string) => void) | undefined;
  onClose: () => void;
  initialPosition?: { x: number; y: number };
}

type Side = "friend" | "enemy";
type Tab = Side | "ignored";

interface Row {
  account: string;
  entry: FriendEntry;
  title: string;
}

function rowsOf(map: ReadonlyMap<string, FriendEntry>): Row[] {
  const rows: Row[] = [...map].map(([account, entry]) => ({
    account,
    entry,
    title: entry.online && entry.name !== undefined ? entry.name : account,
  }));
  return [
    ...rows.filter((r) => r.entry.online),
    ...rows.filter((r) => !r.entry.online),
  ];
}

function errorText(side: Side, op: "add" | "remove", code: string): string {
  const key =
    op === "remove"
      ? `panels.friends.error.remove.${code}`
      : `panels.friends.error.${side}.add.${code}`;
  const text = t(key);
  return text === key ? t("panels.friends.error.other") : text;
}

function Face({
  gfx,
  name,
  faceFor,
}: {
  gfx: number | undefined;
  name: string;
  faceFor: FriendsPanelProps["faceFor"];
}): ReactElement {
  const url = gfx === undefined || faceFor === undefined ? null : faceFor(gfx);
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

function IconButton({
  label,
  tip,
  disabled,
  onClick,
  children,
}: {
  label: string;
  tip: string;
  disabled?: boolean;
  onClick?: () => void;
  children: string;
}): ReactElement {
  return (
    <Tooltip side="top" content={<HudTip title={tip} />}>
      <button
        type="button"
        className={styles.action}
        aria-label={label}
        aria-disabled={disabled || undefined}
        data-disabled={disabled || undefined}
        onClick={() => {
          if (!disabled) onClick?.();
        }}
      >
        {children}
      </button>
    </Tooltip>
  );
}

export function FriendsPanel({
  state,
  onIntent,
  classNameOf,
  faceFor,
  onWhisper,
  onClose,
  initialPosition,
}: FriendsPanelProps): ReactElement {
  const social = state.social;
  const [tab, setTab] = useState<Tab>("friend");
  const [text, setText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  // Última orden enviada: lado y operación, para atribuir los errores `FDEf` de enemigos.
  const lastOp = useRef<{ side: Side; op: "add" | "remove" } | null>(null);
  // Hay un alta de enemigo pendiente de confirmar: al cambiar la lista se pide `iL`.
  const resync = useRef(false);

  // Al abrirse se piden las dos listas; el servidor responde con `FL` e `iL`.
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo al montar; onIntent cambia de identidad
  useEffect(() => {
    onIntent({ type: "refreshFriends" });
    onIntent({ type: "refreshEnemies" });
  }, []);

  const friends = useMemo(() => rowsOf(social.friends), [social.friends]);
  const enemies = useMemo(() => rowsOf(social.enemies), [social.enemies]);
  const onlineFriends = friends.filter((r) => r.entry.online).length;
  const partyNames = useMemo(
    () =>
      new Set([...(state.party?.members.values() ?? [])].map((m) => m.name)),
    [state.party],
  );

  const side: Side = tab === "enemy" ? "enemy" : "friend";
  const rows = side === "enemy" ? enemies : friends;
  const loaded =
    side === "enemy" ? social.loaded.enemies : social.loaded.friends;
  const rawError = social.lastError;
  const error =
    rawError === null
      ? null
      : rawError.side === "enemy" || lastOp.current === null
        ? rawError
        : { ...rawError, side: lastOp.current.side, op: lastOp.current.op };

  // `iAK` guarda el login de la cuenta; `iL` devuelve la clave que `iD` sí encuentra.
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo cuando cambia la lista de enemigos
  useEffect(() => {
    if (!resync.current) return;
    resync.current = false;
    onIntent({ type: "refreshEnemies" });
  }, [social.enemies]);
  useEffect(() => {
    if (rawError !== null) resync.current = false;
  }, [rawError]);

  function run(intent: Intent): void {
    switch (intent.type) {
      case "addEnemy":
      case "addEnemyByAccount":
        lastOp.current = { side: "enemy", op: "add" };
        resync.current = true;
        break;
      case "removeEnemy":
        lastOp.current = { side: "enemy", op: "remove" };
        break;
      case "addFriend":
      case "addFriendByAccount":
        lastOp.current = { side: "friend", op: "add" };
        break;
      case "removeFriend":
        lastOp.current = { side: "friend", op: "remove" };
        break;
      default:
        break;
    }
    const result = onIntent(intent);
    setNotice(result.ok ? null : t("panels.friends.refused"));
  }

  function submit(): void {
    const value = text.trim();
    if (value === "") return;
    const byAccount = value.startsWith("*") && value.length > 1;
    if (side === "enemy") {
      run(
        byAccount
          ? { type: "addEnemyByAccount", account: value.slice(1) }
          : { type: "addEnemy", name: value },
      );
    } else if (byAccount) {
      run({ type: "addFriendByAccount", account: value.slice(1) });
    } else run({ type: "addFriend", name: value });
    setText("");
  }

  const banner =
    notice ??
    (error !== null && error.side === side
      ? errorText(error.side, error.op, error.code)
      : null);

  function row(r: Row): ReactElement {
    const { entry } = r;
    const online = entry.online;
    const inParty =
      online && entry.name !== undefined && partyNames.has(entry.name);
    const cls =
      online && entry.classId !== undefined
        ? classNameOf?.(entry.classId)
        : undefined;
    const level =
      entry.level === null || entry.level === undefined
        ? t("panels.friends.levelUnknown")
        : t("panels.friends.level", { level: entry.level });
    const detail = online
      ? [cls, level, inParty ? t("panels.friends.inParty") : null]
          .filter((p): p is string => p !== undefined && p !== null && p !== "")
          .join(" · ")
      : null;
    return (
      <li
        key={r.account}
        className={styles.row}
        data-testid="friends-row"
        data-online={online || undefined}
      >
        <Face
          gfx={online ? entry.gfx : undefined}
          name={r.title}
          faceFor={faceFor}
        />
        <span className={styles.name}>
          <b>{r.title}</b>
          {detail !== null && <small>{detail}</small>}
        </span>
        <span className={styles.status}>
          <i
            className={online ? styles.dotOn : styles.dot}
            aria-hidden="true"
          />
          {online ? t("panels.friends.online") : t("panels.friends.offline")}
        </span>
        <span className={styles.actions}>
          {online && (
            <IconButton
              label={t("panels.friends.whisperTo", { name: r.title })}
              tip={t("panels.friends.whisper")}
              onClick={() => onWhisper?.(r.title)}
            >
              ✉
            </IconButton>
          )}
          {online && side === "friend" && (
            <>
              <IconButton
                label={t("panels.friends.inviteTo", { name: r.title })}
                tip={t("panels.friends.invite")}
                disabled={inParty}
                onClick={() => run({ type: "partyInvite", name: r.title })}
              >
                +
              </IconButton>
            </>
          )}
          <IconButton
            label={t("panels.friends.removeFrom", { name: r.title })}
            tip={t("panels.friends.remove")}
            onClick={() =>
              run(
                side === "enemy"
                  ? { type: "removeEnemy", account: r.account }
                  : { type: "removeFriend", account: r.account },
              )
            }
          >
            ✕
          </IconButton>
        </span>
      </li>
    );
  }

  const body = (
    <div className={styles.body}>
      <form
        className={styles.add}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <input
          className={styles.input}
          value={text}
          maxLength={40}
          aria-label={t("panels.friends.nameLabel")}
          placeholder={t(
            side === "enemy"
              ? "panels.friends.placeholder.enemy"
              : "panels.friends.placeholder.friend",
          )}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" size="s">
          {t("panels.friends.add")}
        </Button>
      </form>
      {banner !== null && (
        <p className={styles.error} role="alert">
          {banner}
        </p>
      )}
      {!loaded ? (
        <p className={styles.empty} role="status">
          {t("panels.friends.loading")}
        </p>
      ) : rows.length === 0 ? (
        <div className={styles.empty}>
          <b>{t("panels.friends.empty")}</b>
          <span>{t("panels.friends.emptyHint")}</span>
        </div>
      ) : (
        <ul className={styles.list} data-testid="friends-list">
          {rows.map(row)}
        </ul>
      )}
      {side === "friend" && (
        <Checkbox
          className={styles.notify ?? ""}
          checked={social.notifyOnConnect}
          onCheckedChange={(on) => run({ type: "setFriendNotify", on })}
          label={t("panels.friends.notify", { count: onlineFriends })}
        />
      )}
    </div>
  );

  return (
    <Window
      id="friends"
      title={t("panels.friends.title")}
      shortcut="F"
      width={620}
      height={540}
      onClose={onClose}
      {...(initialPosition === undefined ? {} : { initialPosition })}
    >
      {social.spouse !== null && (
        <section className={styles.spouse} data-testid="friends-spouse">
          <span>
            {t("panels.friends.spouse", { name: social.spouse.name })}{" "}
            <small>
              {social.spouse.location === null
                ? t("panels.friends.offline")
                : t("panels.friends.spouseWhere", {
                    level: social.spouse.location.level,
                  })}
            </small>
          </span>
          {social.spouse.location !== null && (
            <>
              <Button
                size="s"
                onClick={() => run({ type: "spouse", action: "join" })}
              >
                {t("panels.friends.spouseJoin")}
              </Button>
              <Button
                size="s"
                variant="secondary"
                onClick={() => run({ type: "spouse", action: "follow" })}
              >
                {t("panels.friends.spouseFollow")}
              </Button>
            </>
          )}
        </section>
      )}
      <Tabs
        className={styles.tabs ?? ""}
        value={tab}
        onValueChange={(next) => {
          setTab(next as Tab);
          setText("");
          setNotice(null);
        }}
        items={[
          {
            value: "friend",
            label: (
              <>
                {t("panels.friends.tab.friends")}{" "}
                <small>
                  {onlineFriends}/{friends.length}
                </small>
              </>
            ),
            content: tab === "friend" ? body : null,
          },
          {
            value: "enemy",
            label: (
              <>
                {t("panels.friends.tab.enemies")}{" "}
                <small>{enemies.length}</small>
              </>
            ),
            content: tab === "enemy" ? body : null,
          },
          {
            value: "ignored",
            label: t("panels.friends.tab.ignored"),
            content: (
              <p className={styles.empty}>
                {t("panels.friends.ignoredUnavailable")}
              </p>
            ),
            disabled: true,
          },
        ]}
      />
    </Window>
  );
}
