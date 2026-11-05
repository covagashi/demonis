import type { SessionState } from "@dc/game-core";
import { Button, t, useActiveSession } from "@dc/ui";
import { type ReactElement, useEffect, useState } from "react";

import styles from "./DonationNotice.module.css";

const selectState = (s: SessionState | null): SessionState | null => s;

/** Cuánto se queda el aviso en pantalla. */
export const DONATION_NOTICE_MS = 12000;

/**
 * Aviso al llegar `EYD` (sprint 42, T2): «Gracias por tu apoyo: +N puntos de tienda. Saldo: S.».
 * Cada `EYD` (el contador `lastDonation.count`) vuelve a enseñarlo; se cierra solo o con «Vale».
 */
export function DonationNotice(): ReactElement | null {
  const state = useActiveSession(selectState);
  const last = state?.demonis.donations.lastDonation ?? null;
  const count = last?.count ?? 0;
  const [dismissed, setDismissed] = useState(0);
  useEffect(() => {
    if (count === 0) return;
    const timer = setTimeout(() => setDismissed(count), DONATION_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [count]);
  if (last === null || dismissed >= last.count) return null;
  return (
    <div className={styles.toast} role="status" data-notice="donation">
      <p className={styles.text}>
        {t("donations.thanks", {
          points: last.points,
          balance: last.balance,
        })}
      </p>
      <div className={styles.actions}>
        <Button
          variant="primary"
          size="s"
          onClick={() => setDismissed(last.count)}
        >
          {t("donations.dismiss")}
        </Button>
      </div>
    </div>
  );
}
