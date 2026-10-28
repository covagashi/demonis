import { Button, Dialog, t } from "@dc/ui";
import { type ReactElement, useState } from "react";
import type { UpdatesSource } from "./source";
import styles from "./UpdateNotice.module.css";
import { useUpdateStatus } from "./useSource";

export interface UpdateNoticeProps {
  /** `window.dc.updates`; sin él (dobles de test, navegador) no se pinta nada. */
  source: UpdatesSource | null;
}

/**
 * Tostada de actualización de la app (sprint 31, T7). `auto` con la descarga lista: «Reiniciar
 * ahora» / «Más tarde»; con sesiones conectadas, «Reiniciar ahora» pide confirmación. `notify`:
 * «Descargar» abre la descarga y nunca reinicia nada. El reinicio es siempre acción del usuario.
 */
export function UpdateNotice({
  source,
}: UpdateNoticeProps): ReactElement | null {
  const status = useUpdateStatus(source);
  const [confirming, setConfirming] = useState<number | null>(null);
  if (source === null || status === null) return null;
  const auto = status.mode === "auto" && status.state === "ready";
  const notify = status.mode === "notify" && status.state === "available";
  if ((!auto && !notify) || status.dismissed) return null;
  const version = status.version ?? t("update.versionUnknown");

  const restart = async (): Promise<void> => {
    // `sessionsConnected` no se empuja al cambiar: se relee justo antes de decidir.
    let sessions = status.sessionsConnected;
    try {
      sessions = (await source.status()).sessionsConnected;
    } catch {
      // se queda la última cifra conocida
    }
    if (sessions > 0) setConfirming(sessions);
    else source.restartNow(0);
  };

  return (
    <>
      <div
        className={styles.toast}
        role="status"
        aria-live="polite"
        data-update-mode={status.mode}
      >
        <p className={styles.title}>
          {auto
            ? t("update.ready", { version })
            : t("update.available", { version })}
        </p>
        {auto && status.sessionsConnected > 0 && (
          <p className={styles.note}>
            {t("update.sessions", { count: status.sessionsConnected })}
          </p>
        )}
        <div className={styles.actions}>
          {auto ? (
            <Button variant="primary" size="s" onClick={() => void restart()}>
              {t("update.restart")}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="s"
              onClick={() => source.openDownload()}
            >
              {t("update.download")}
            </Button>
          )}
          <Button variant="ghost" size="s" onClick={() => source.later()}>
            {t("update.later")}
          </Button>
        </div>
      </div>
      <Dialog
        open={confirming !== null}
        title={t("update.confirm.title")}
        description={t("update.confirm.text", { count: confirming ?? 0 })}
        confirmLabel={t("update.restart")}
        tone="danger"
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          const confirmed = confirming ?? 0;
          setConfirming(null);
          source.restartNow(confirmed);
        }}
      />
    </>
  );
}
