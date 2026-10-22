import { type ReactElement, useEffect, useState } from "react";

import { Button } from "../../components/Button";
import { Checkbox } from "../../components/Checkbox";
import { Collapsible } from "../../components/Collapsible";
import { Dialog } from "../../components/Dialog";
import { Tooltip } from "../../components/Tooltip";
import { t } from "../../i18n";
import styles from "./ConnectionsSection.module.css";

export interface ConnectionsSectionProps {
  /** Modo Héroes activo (`snapshot.enabled`). */
  enabled: boolean;
  autoSwitch: boolean;
  locked: boolean;
  /** Filas del gestor (contando la principal) y su límite (8). */
  sessions: number;
  limit: number;
  /** Hay perfiles guardados desconectados que «Conectar el equipo» puede abrir. */
  teamConnectable: boolean;
  /** Al marcar, directo; al desmarcar, tras confirmar en el diálogo. */
  onSetEnabled: (enabled: boolean) => void;
  /** Abre `AccountDialog` (T9). */
  onAddAccount: () => void;
  onSetAutoSwitch: (value: boolean) => void;
  onSetLocked: (value: boolean) => void;
  onConnectTeam: () => void;
}

/**
 * «Conexiones y ajustes» del panel Héroes (sprint 19, T8): activar el modo (con confirmación al
 * apagarlo), añadir una cuenta, cambio automático, bloqueo de la vista y conectar el equipo.
 * Abierta mientras el modo está apagado; al apagarse, se vuelve a abrir.
 */
export function ConnectionsSection({
  enabled,
  autoSwitch,
  locked,
  sessions,
  limit,
  teamConnectable,
  onSetEnabled,
  onAddAccount,
  onSetAutoSwitch,
  onSetLocked,
  onConnectTeam,
}: ConnectionsSectionProps): ReactElement {
  const [open, setOpen] = useState(!enabled);
  const [confirmDisable, setConfirmDisable] = useState(false);
  useEffect(() => {
    if (!enabled) setOpen(true);
  }, [enabled]);

  const full = sessions >= limit;
  const addReason = !enabled
    ? t("heroes.connections.addDisabled")
    : full
      ? t("heroes.connections.addFull", { limit })
      : null;

  return (
    <Collapsible
      title={t("heroes.connections.title")}
      open={open}
      onOpenChange={setOpen}
    >
      <div className={styles.body} data-heroes="connections">
        <Checkbox
          label={t("heroes.connections.enable")}
          checked={enabled}
          onCheckedChange={(checked) => {
            if (checked) onSetEnabled(true);
            else setConfirmDisable(true);
          }}
        />
        <Tooltip
          content={addReason ?? ""}
          disabled={addReason === null}
          side="bottom"
        >
          <Button
            size="s"
            variant="primary"
            disabled={addReason !== null}
            aria-description={addReason ?? undefined}
            onClick={onAddAccount}
          >
            {t("heroes.connections.add")}
          </Button>
        </Tooltip>
        <Checkbox
          label={t("heroes.connections.autoSwitch")}
          checked={autoSwitch}
          disabled={!enabled}
          onCheckedChange={onSetAutoSwitch}
        />
        <Checkbox
          label={t("heroes.connections.locked")}
          checked={locked}
          disabled={!enabled}
          onCheckedChange={onSetLocked}
        />
        <Tooltip
          content={t("heroes.connections.connectTeamNone")}
          disabled={!enabled || teamConnectable}
          side="bottom"
        >
          <Button
            size="s"
            disabled={!enabled || !teamConnectable}
            onClick={onConnectTeam}
          >
            {t("heroes.connections.connectTeam")}
          </Button>
        </Tooltip>
      </div>
      <Dialog
        open={confirmDisable}
        title={t("heroes.disable.title")}
        description={t("heroes.disable.description")}
        confirmLabel={t("heroes.disable.confirm")}
        tone="danger"
        onCancel={() => setConfirmDisable(false)}
        onConfirm={() => {
          setConfirmDisable(false);
          onSetEnabled(false);
        }}
      />
    </Collapsible>
  );
}
