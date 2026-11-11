/**
 * Bienvenida tras crear personaje (sprint 53, H75; `AskGameBegin` del Flash): título, subtítulo y
 * tres párrafos (Incarnam, el Templo de las Almas y el compañero Bun) y el botón Aceptar. Los
 * textos son los `POPUP_GAME_BEGINNING_*` del lang; el que falte cae al texto del cliente.
 */

import type { ReactElement } from "react";

import { Button } from "../../components/Button";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import styles from "./GameBeginWindow.module.css";

export interface GameBeginWindowProps {
  title: string;
  subtitle: string;
  /** Incarnam, el templo y el don (`PARAGRAPH1` a `PARAGRAPH3`). */
  paragraphs: readonly string[];
  /** `OK` del lang; sin él, el texto del cliente. */
  okLabel?: string;
  onOk: () => void;
}

export function GameBeginWindow({
  title,
  subtitle,
  paragraphs,
  okLabel,
  onOk,
}: GameBeginWindowProps): ReactElement {
  return (
    <Window
      id="gameBegin"
      title={title}
      width={460}
      onClose={onOk}
      footer={
        <div className={styles.footer}>
          <Button variant="primary" onClick={onOk}>
            {okLabel ?? t("gameBegin.ok")}
          </Button>
        </div>
      }
    >
      <div className={styles.body} data-testid="game-begin">
        <h2 className={styles.subtitle}>{subtitle}</h2>
        {paragraphs.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
    </Window>
  );
}
