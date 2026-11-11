/**
 * Herramientas de MJ (sprint 52, H30), solo para cuentas de MJ: la consola (`Debug.as`: las
 * respuestas `BAT` y un campo para mandar `BA<comando>`, con historial), invocar objetos
 * (`ItemSummoner.as`), invocar monstruos y cambiar de apariencia (`MonsterAndLookSelector.as`).
 * Presentacional: las listas salen de `selectGmItems` y `selectGmMonsters` y los comandos de
 * `gmCommands`; `onCommand` los manda con la intención `adminCommand`.
 */

import type {
  GmConsoleLine,
  GmItemRow,
  GmMonsterRow,
  IntentResult,
} from "@dc/game-core";
import { gmCommands } from "@dc/game-core";
import {
  type ReactElement,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { Button } from "../../components/Button";
import { Tabs } from "../../components/Tabs";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import styles from "./GmToolsWindow.module.css";

export interface GmToolsWindowProps {
  lines: readonly GmConsoleLine[];
  searchItems: (query: string) => readonly GmItemRow[];
  searchMonsters: (query: string) => readonly GmMonsterRow[];
  /** Manda `BA<comando>`. */
  onCommand: (command: string) => IntentResult;
  /** Retrato de un sprite (`artworks`), o `null` sin imagen. */
  artworkUrl?: (gfx: number) => string | null;
  onClose: () => void;
}

/** `BAT` trae HTML del Flash (`<u>`, `<b>`, `<font>`): la consola lo enseña como texto. */
function plainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/giu, "\n")
    .replace(/<[^>]*>/gu, "")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&amp;/gu, "&");
}

/** Comandos recordados por la consola (`Debug.as`, flechas arriba y abajo). */
const HISTORY = 50;

function Console({
  lines,
  onCommand,
}: Pick<GmToolsWindowProps, "lines" | "onCommand">): ReactElement {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const history = useRef<string[]>([]);
  const cursor = useRef(-1);
  const logRef = useRef<HTMLOListElement>(null);
  const lastSeq = lines[lines.length - 1]?.seq ?? 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: baja al final con cada línea nueva
  useEffect(() => {
    const log = logRef.current;
    if (log !== null) log.scrollTop = log.scrollHeight;
  }, [lastSeq]);
  const send = (): void => {
    const command = value.trim();
    if (command === "") return;
    const result = onCommand(command);
    if (!result.ok) {
      setError(t("gm.console.refused"));
      return;
    }
    setError(null);
    history.current = [command, ...history.current].slice(0, HISTORY);
    cursor.current = -1;
    setValue("");
  };
  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (e.key === "Enter") {
      e.preventDefault();
      send();
      return;
    }
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const step = e.key === "ArrowUp" ? 1 : -1;
    const next = Math.max(
      -1,
      Math.min(history.current.length - 1, cursor.current + step),
    );
    cursor.current = next;
    setValue(next === -1 ? "" : (history.current[next] ?? ""));
  };
  return (
    <div className={styles.console}>
      <ol className={styles.log} ref={logRef} data-testid="gm-console-log">
        {lines.length === 0 ? (
          <li className={styles.empty}>{t("gm.console.empty")}</li>
        ) : (
          lines.map((line) => (
            <li key={line.seq} data-level={line.level}>
              {plainText(line.text)}
            </li>
          ))
        )}
      </ol>
      <div className={styles.row}>
        <input
          className={styles.input}
          value={value}
          aria-label={t("gm.console.input")}
          placeholder={t("gm.console.placeholder")}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <Button size="s" onClick={send}>
          {t("gm.console.send")}
        </Button>
      </div>
      {error !== null && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function Items({
  searchItems,
  onCommand,
}: Pick<GmToolsWindowProps, "searchItems" | "onCommand">): ReactElement {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<GmItemRow | null>(null);
  const [quantity, setQuantity] = useState("1");
  const rows = searchItems(query);
  const n = Number(quantity);
  const valid =
    selected !== null && Number.isInteger(n) && n >= 1 && n <= 100000;
  return (
    <div className={styles.picker}>
      <input
        className={styles.input}
        value={query}
        aria-label={t("gm.items.search")}
        placeholder={t("gm.items.search")}
        onChange={(e) => setQuery(e.target.value)}
      />
      <ul className={styles.list} data-testid="gm-items">
        {rows.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className={styles.pick}
              aria-pressed={selected?.id === row.id}
              onClick={() => setSelected(row)}
            >
              <b>{row.name}</b>
              <small>
                {t("gm.items.detail", {
                  id: row.id,
                  type: row.typeName,
                  level: row.level,
                })}
              </small>
            </button>
          </li>
        ))}
      </ul>
      <div className={styles.row}>
        <input
          className={styles.quantity}
          inputMode="numeric"
          value={quantity}
          aria-label={t("gm.items.quantity")}
          onChange={(e) => setQuantity(e.target.value)}
        />
        <Button
          size="s"
          disabled={!valid}
          onClick={() => {
            if (selected !== null && valid) {
              onCommand(gmCommands.item(selected.id, n));
            }
          }}
        >
          {t("gm.items.summon")}
        </Button>
      </div>
    </div>
  );
}

function Monsters({
  searchMonsters,
  onCommand,
  artworkUrl,
  mode,
}: Pick<GmToolsWindowProps, "searchMonsters" | "onCommand" | "artworkUrl"> & {
  mode: "spawn" | "look";
}): ReactElement {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<GmMonsterRow | null>(null);
  const [grade, setGrade] = useState(1);
  const rows = searchMonsters(query);
  const art =
    selected === null || artworkUrl === undefined
      ? null
      : artworkUrl(selected.gfx);
  return (
    <div className={styles.picker}>
      <input
        className={styles.input}
        value={query}
        aria-label={t("gm.monsters.search")}
        placeholder={t("gm.monsters.search")}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className={styles.split}>
        <ul className={styles.list} data-testid={`gm-${mode}`}>
          {rows.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                className={styles.pick}
                aria-pressed={selected?.id === row.id}
                onClick={() => {
                  setSelected(row);
                  setGrade(row.grades[0]?.grade ?? 1);
                }}
              >
                <b>{row.name}</b>
                <small>
                  {mode === "look"
                    ? t("gm.look.detail", { gfx: row.gfx })
                    : t("gm.monsters.detail", { id: row.id })}
                </small>
              </button>
            </li>
          ))}
        </ul>
        <div className={styles.preview}>
          {art !== null && <img src={art} alt="" className={styles.art} />}
        </div>
      </div>
      <div className={styles.row}>
        {mode === "spawn" && selected !== null && (
          <select
            className={styles.quantity}
            value={grade}
            aria-label={t("gm.monsters.grade")}
            onChange={(e) => setGrade(Number(e.target.value))}
          >
            {selected.grades.map((g) => (
              <option key={g.grade} value={g.grade}>
                {t("gm.monsters.gradeOption", {
                  grade: g.grade,
                  level: g.level,
                })}
              </option>
            ))}
          </select>
        )}
        <Button
          size="s"
          disabled={selected === null}
          onClick={() => {
            if (selected === null) return;
            onCommand(
              mode === "spawn"
                ? gmCommands.spawn(selected.id, grade)
                : gmCommands.morph(selected.gfx),
            );
          }}
        >
          {mode === "spawn" ? t("gm.monsters.summon") : t("gm.look.apply")}
        </Button>
      </div>
    </div>
  );
}

export function GmToolsWindow({
  lines,
  searchItems,
  searchMonsters,
  onCommand,
  artworkUrl,
  onClose,
}: GmToolsWindowProps): ReactElement {
  const shared = {
    onCommand,
    ...(artworkUrl === undefined ? {} : { artworkUrl }),
  };
  return (
    <Window
      id="gmTools"
      title={t("gm.title")}
      width={560}
      height={460}
      initialPosition={{ x: 360, y: 80 }}
      onClose={onClose}
      initialFocus="input"
    >
      <Tabs
        defaultValue="console"
        items={[
          {
            value: "console",
            label: t("gm.tab.console"),
            content: <Console lines={lines} onCommand={onCommand} />,
          },
          {
            value: "items",
            label: t("gm.tab.items"),
            content: <Items searchItems={searchItems} onCommand={onCommand} />,
          },
          {
            value: "monsters",
            label: t("gm.tab.monsters"),
            content: (
              <Monsters
                {...shared}
                searchMonsters={searchMonsters}
                mode="spawn"
              />
            ),
          },
          {
            value: "look",
            label: t("gm.tab.look"),
            content: (
              <Monsters
                {...shared}
                searchMonsters={searchMonsters}
                mode="look"
              />
            ),
          },
        ]}
      />
    </Window>
  );
}
