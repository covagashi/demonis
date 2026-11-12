import { type ReactElement, useState } from "react";

import { Dialog } from "../../components/Dialog";
import { t } from "../../i18n";
import styles from "./LeaveButton.module.css";

/**
 * «Abandonar» (sprint 54, maqueta v16b `.fx .ab`): pastilla roja abajo a la izquierda que abre el
 * `Dialog` «¿Abandonar el combate?» y solo al confirmar llama a `onLeave` (`leaveFight`).
 */
export function LeaveButton({
  onLeave,
}: {
  onLeave: () => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={styles.leave}
        title={t("fight.placement.leaveText")}
        data-fight-action="leave"
        onClick={() => setOpen(true)}
      >
        {t("fight.placement.leave")}
      </button>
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
