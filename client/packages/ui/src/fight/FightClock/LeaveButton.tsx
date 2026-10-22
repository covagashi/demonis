import { type ReactElement, useState } from "react";

import { Dialog } from "../../components/Dialog";
import { Tooltip } from "../../components/Tooltip";
import { HudTip } from "../../hud/HudTip";
import { t } from "../../i18n";
import styles from "./LeaveButton.module.css";

/**
 * Bandera «Abandonar» de las opciones de combate (maqueta v10, `.cb-flags`): abre el `Dialog`
 * «¿Abandonar el combate?» y solo al confirmar llama a `onLeave` (`leaveFight`).
 */
export function LeaveButton({
  onLeave,
}: {
  onLeave: () => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Tooltip
        content={
          <HudTip
            title={t("fight.placement.leave")}
            detail={t("fight.placement.leaveText")}
          />
        }
      >
        <button
          type="button"
          className={styles.flag}
          aria-label={t("fight.placement.leave")}
          data-fight-action="leave"
          onClick={() => setOpen(true)}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true" className={styles.icon}>
            <path className={styles.pole} d="M5 18V3" />
            <path className={styles.cloth} d="M5 4h10l-2 3.5L15 11H5" />
          </svg>
        </button>
      </Tooltip>
      <Dialog
        open={open}
        title={t("fight.placement.leaveTitle")}
        description={t("fight.placement.leaveText")}
        confirmLabel={t("fight.placement.leave")}
        tone="danger"
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setOpen(false);
          onLeave();
        }}
      />
    </>
  );
}
