import { type ReactElement, useState } from "react";

import { Dialog } from "../../components/Dialog";
import { Tooltip } from "../../components/Tooltip";
import { isTouchDevice, useDeviceMode } from "../../device";
import { t } from "../../i18n";
import { HudTip } from "../HudTip";
import { HudIcon, RoundButton } from "../RoundButton";
import styles from "./SystemButtons.module.css";

export interface SystemButtonsProps {
  /** Abre y cierra la ventana Opciones (atajo `O`). */
  onToggleOptions: () => void;
  /** Silencio general: música y sonidos apagados (los dos ajustes de Opciones, sección Sonido). */
  muted: boolean;
  onToggleMute: () => void;
  /** Desconectar (con el diálogo de confirmación de Opciones); sin él, el botón no se pinta. */
  onExit?: () => void;
}

/**
 * Grupo de sistema arriba a la derecha (sprint 54, T4; maqueta v16b `.sys`): Opciones, Sonido y
 * Salir en una píldora clara. «Salir» pide la misma confirmación que «Desconectar» de Opciones.
 */
export function SystemButtons({
  onToggleOptions,
  muted,
  onToggleMute,
  onExit,
}: SystemButtonsProps): ReactElement {
  // Sprint 55 (T1): sin ratón no hay «pasar por encima»; los nombres no salen al tocar.
  const touch = isTouchDevice(useDeviceMode());
  const [askExit, setAskExit] = useState(false);
  return (
    <div
      className={styles.group}
      role="toolbar"
      aria-label={t("hud.system")}
      data-hud="system"
    >
      <Tooltip
        disabled={touch}
        side="bottom"
        content={
          <HudTip
            title={t("hud.menu.options")}
            detail={t("hud.menu.key", { key: "O" })}
          />
        }
      >
        <RoundButton
          size="s"
          aria-label={t("hud.menu.options")}
          aria-keyshortcuts="O"
          data-panel="options"
          onClick={onToggleOptions}
        >
          <HudIcon name="wrench" />
        </RoundButton>
      </Tooltip>
      <Tooltip
        disabled={touch}
        side="bottom"
        content={
          <HudTip
            title={t("hud.system.sound")}
            detail={t(
              muted ? "hud.system.soundMuted" : "hud.system.soundActive",
            )}
          />
        }
      >
        <RoundButton
          size="s"
          aria-label={t("hud.system.sound")}
          aria-pressed={muted}
          data-panel="sound"
          onClick={onToggleMute}
        >
          <HudIcon name={muted ? "soundOff" : "sound"} />
        </RoundButton>
      </Tooltip>
      {onExit !== undefined && (
        <>
          <Tooltip
            disabled={touch}
            side="bottom"
            content={<HudTip title={t("hud.system.exit")} />}
          >
            <RoundButton
              size="s"
              aria-label={t("hud.system.exit")}
              data-panel="exit"
              onClick={() => setAskExit(true)}
            >
              <HudIcon name="power" />
            </RoundButton>
          </Tooltip>
          <Dialog
            open={askExit}
            title={t("options.disconnectTitle")}
            description={t("options.disconnectDescription")}
            confirmLabel={t("options.disconnect")}
            tone="danger"
            onConfirm={() => {
              setAskExit(false);
              onExit();
            }}
            onCancel={() => setAskExit(false)}
          />
        </>
      )}
    </div>
  );
}
