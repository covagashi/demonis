/**
 * Crear un gremio (sprint 47, H11; `CreateGuild` y `PopupHexa` del Flash). El servidor la abre con
 * `gn` (guildalogema o PNJ) y la cierra con `gV`; el jugador elige nombre, fondo y símbolo del
 * emblema con sus colores y manda `gC<fondo>|<color>|<símbolo>|<color>|<nombre>` (decimal,
 * `server/game/src/game/handler/GuildPackets.kt` `createGuild`). Cerrar manda `gV`.
 *
 * Emblemas: `icons/emblems/back/<1-17>.svg` y `icons/emblems/up/<1-104>.svg` como máscara, rellenos
 * con el color elegido (el Flash tiñe la pieza entera con el mismo color).
 */

import type { Intent, IntentResult, SessionState } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Button } from "../../components/Button";
import { NumberInput } from "../../components/NumberInput";
import { TextField } from "../../components/TextField";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import styles from "./GuildCreateWindow.module.css";

const BACKS = 17;
const SYMBOLS = 104;
const NAME_MAX = 20;

export interface GuildCreateWindowProps {
  state: SessionState;
  onIntent: (intent: Intent) => IntentResult;
  /** URL base de los assets (`<base>icons/emblems/...`). */
  assetsBaseUrl: string;
}

const toHex = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;
const fromHex = (s: string): number => Number.parseInt(s.slice(1), 16);

function Piece({
  url,
  color,
  className,
}: {
  url: string;
  color: number;
  className: string | undefined;
}): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={className}
      style={{
        backgroundColor: toHex(color),
        maskImage: `url(${url})`,
        WebkitMaskImage: `url(${url})`,
      }}
    />
  );
}

export function GuildCreateWindow({
  state,
  onIntent,
  assetsBaseUrl,
}: GuildCreateWindowProps): ReactElement | null {
  const create = state.social.guildCreate;
  const [name, setName] = useState("");
  const [bg, setBg] = useState(1);
  const [bgColor, setBgColor] = useState(0xe3dfbd);
  const [symbol, setSymbol] = useState(1);
  const [symbolColor, setSymbolColor] = useState(0x4a2e14);
  const [refused, setRefused] = useState(false);
  if (!create.open) return null;
  const trimmed = name.trim();
  const error =
    create.error !== null
      ? t(`panels.guild.create.error.${create.error}`)
      : refused
        ? t("panels.guild.create.error.invalid")
        : null;
  const submit = (): void => {
    const result = onIntent({
      type: "createGuild",
      bg,
      bgColor,
      symbol,
      symbolColor,
      name: trimmed,
    });
    setRefused(!result.ok);
  };
  const emblem = `${assetsBaseUrl}icons/emblems/`;
  return (
    <Window
      id="guildCreate"
      title={t("panels.guild.create.title")}
      width={460}
      height={420}
      onClose={() => void onIntent({ type: "closeGuildCreate" })}
      footer={
        <div className={styles.footer}>
          <Button onClick={() => void onIntent({ type: "closeGuildCreate" })}>
            {t("panels.guild.create.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={trimmed === "" || trimmed.length > NAME_MAX}
            onClick={submit}
          >
            {t("panels.guild.create.confirm")}
          </Button>
        </div>
      }
    >
      <div className={styles.body}>
        <div className={styles.preview} data-testid="guild-create-emblem">
          <Piece
            url={`${emblem}back/${bg}.svg`}
            color={bgColor}
            className={styles.back}
          />
          <Piece
            url={`${emblem}up/${symbol}.svg`}
            color={symbolColor}
            className={styles.symbol}
          />
        </div>
        <div className={styles.fields}>
          <TextField
            label={t("panels.guild.create.name")}
            value={name}
            maxLength={NAME_MAX}
            showCounter
            onChange={(e) => {
              setName(e.currentTarget.value);
              setRefused(false);
            }}
            {...(error === null ? {} : { error })}
          />
          <NumberInput
            label={t("panels.guild.create.back")}
            value={bg}
            min={1}
            max={BACKS}
            onValueChange={(v) => setBg(v ?? 1)}
          />
          <label className={styles.color}>
            {t("panels.guild.create.backColor")}
            <input
              type="color"
              value={toHex(bgColor)}
              onChange={(e) => setBgColor(fromHex(e.currentTarget.value))}
            />
          </label>
          <NumberInput
            label={t("panels.guild.create.symbol")}
            value={symbol}
            min={1}
            max={SYMBOLS}
            onValueChange={(v) => setSymbol(v ?? 1)}
          />
          <label className={styles.color}>
            {t("panels.guild.create.symbolColor")}
            <input
              type="color"
              value={toHex(symbolColor)}
              onChange={(e) => setSymbolColor(fromHex(e.currentTarget.value))}
            />
          </label>
        </div>
      </div>
    </Window>
  );
}
