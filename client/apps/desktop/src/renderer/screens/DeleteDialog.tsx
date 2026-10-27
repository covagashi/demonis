import type { CharacterListItem, SessionState } from "@dc/game-core";
import {
  Dialog,
  TextField,
  t,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import { type ReactElement, useEffect, useState } from "react";

import styles from "./DeleteDialog.module.css";
import { ErrorBand } from "./ErrorBand";

/** Desde este nivel el servidor pide la respuesta secreta (`GameClient.java:1978-1992`). */
export const SECRET_FROM_LEVEL = 20;

const selectAccount = (s: SessionState | null) => s?.account ?? null;

export interface DeleteDialogProps {
  item: CharacterListItem;
  classLabel: string;
  /** Pregunta secreta recibida en `AQ` (`AccountQueue.java:137`). */
  question: string | null;
  onClose: () => void;
}

/**
 * Borrado de personaje (maqueta v6): confirmación y, desde el nivel 20, la pregunta secreta con su
 * campo. `ADE` deja la banda «Respuesta incorrecta»; el `ALK` sin el personaje cierra el diálogo.
 */
export function DeleteDialog({
  item,
  classLabel,
  question,
  onClose,
}: DeleteDialogProps): ReactElement {
  const send = useActiveSessionDo();
  const account = useActiveSession(selectAccount);
  const [answer, setAnswer] = useState("");
  const [sending, setSending] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const needsAnswer = item.level >= SECRET_FROM_LEVEL;
  const characters = account?.characters ?? null;
  const failed = attempted && !sending && account?.lastDeleteError === true;

  useEffect(() => {
    if (characters !== null && !characters.some((c) => c.id === item.id))
      onClose();
  }, [characters, item.id, onClose]);

  useEffect(() => {
    if (account?.lastDeleteError === true) setSending(false);
  }, [account?.lastDeleteError]);

  const confirm = (): void => {
    if (sending || (needsAnswer && answer.trim() === "")) return;
    setSending(true);
    setAttempted(true);
    send({
      type: "deleteCharacter",
      characterId: item.id,
      secretAnswer: needsAnswer ? answer.trim() : "",
    });
  };

  return (
    <Dialog
      open
      tone="danger"
      title={t("delete.title")}
      description={t("delete.confirm", {
        name: item.name,
        class: classLabel,
        level: item.level,
      })}
      confirmLabel={t("delete.submit")}
      cancelLabel={t("delete.cancel")}
      confirmDisabled={needsAnswer && answer.trim() === ""}
      confirmLoading={sending}
      onCancel={onClose}
      onConfirm={confirm}
    >
      {failed && !needsAnswer && <ErrorBand>{t("delete.wrong")}</ErrorBand>}
      {needsAnswer && (
        <div className={styles.secret}>
          {failed && <ErrorBand>{t("delete.wrong")}</ErrorBand>}
          <p className={styles.question}>
            {question ?? t("delete.noQuestion")}
          </p>
          <TextField
            appearance="large"
            className={styles.field}
            label={t("delete.answer")}
            value={answer}
            maxLength={60}
            autoComplete="off"
            spellCheck={false}
            autoFocus
            onChange={(e) => setAnswer(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              // Ya atendida aquí: el despachador (`acceptDialog`) no la repite.
              e.preventDefault();
              confirm();
            }}
          />
        </div>
      )}
    </Dialog>
  );
}
