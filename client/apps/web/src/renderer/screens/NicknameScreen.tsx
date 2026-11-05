import { type SessionState, selectLoginError } from "@dc/game-core";
import {
  Button,
  TextField,
  t,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import { type FormEvent, type ReactElement, useMemo, useState } from "react";

import styles from "./NicknameScreen.module.css";
import { PreGameFrame } from "./PreGameFrame";
import shared from "./preGame.module.css";

// ChooseNickName.java: de 3 a 40 y sin separadores (las mismas reglas que la intención).
const MIN = 3;
const MAX = 40;

const selectState = (s: SessionState | null): SessionState | null => s;

/** Apodo (sprint 15 T6, paso 6): lo pide el login con `AlEr` y lo rechaza con `AlEs`. */
export function NicknameScreen(): ReactElement {
  const send = useActiveSessionDo();
  const state = useActiveSession(selectState);
  const lastError = state?.account?.lastError ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: el error se deriva de lastError
  const error = useMemo(
    () => (state === null ? null : selectLoginError(state)),
    [lastError],
  );
  const [nickname, setNickname] = useState("");
  // Error que había al enviar: solo se enseña uno que llegue después (el `AlEr` inicial no).
  const [before, setBefore] = useState<object | null | undefined>(undefined);
  const valid = nickname.length >= MIN && !/[|\r\n\0]/.test(nickname);
  const shownError =
    error !== null && before !== undefined && lastError !== before
      ? t(error.i18nKey, error.params)
      : undefined;

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!valid) return;
    setBefore(lastError);
    send({ type: "submitNickname", nickname });
  };

  return (
    <PreGameFrame title={t("nickname.title")} state="nickname">
      <form
        className={`${shared.card} ${styles.card}`}
        noValidate
        onSubmit={submit}
      >
        <p className={styles.intro}>{t("nickname.intro")}</p>
        <TextField
          appearance="large"
          label={t("nickname.field")}
          value={nickname}
          maxLength={MAX}
          autoFocus
          spellCheck={false}
          {...(shownError === undefined ? {} : { error: shownError })}
          onChange={(e) => {
            setNickname(e.currentTarget.value);
            setBefore(undefined);
          }}
        />
        <div className={styles.actions}>
          <Button
            className={shared.secondary}
            onClick={() => send({ type: "disconnect" })}
          >
            {t("nickname.cancel")}
          </Button>
          <Button type="submit" className={shared.primary} disabled={!valid}>
            {t("nickname.submit")}
          </Button>
        </div>
      </form>
    </PreGameFrame>
  );
}
