import { type SessionState, selectLoginError } from "@dc/game-core";
import {
  Button,
  Checkbox,
  TextField,
  t,
  useActiveSession,
  useActiveSessionDo,
  useSetting,
} from "@dc/ui";
import {
  type FormEvent,
  type ReactElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useShell } from "../shell/ShellContext";
import { ErrorBand } from "./ErrorBand";
import { LoginCarousel } from "./LoginCarousel";
import styles from "./LoginScreen.module.css";
import { PreGameFrame } from "./PreGameFrame";
import shared from "./preGame.module.css";
import { RegisterForm } from "./RegisterForm";
import { DONATIONS_PATH, PRIVACY_PATH } from "./register";

// Cuenta: `[a-zA-Z0-9_@.-]`, de 3 a 40 (P §2.1, PacketHandler.java:50-63). Contraseña de 3 a 32:
// el cifrado `#1` indexa la clave `HC` de 32 (P §2.2), así que el campo no deja escribir más.
const ACCOUNT_CHARS = /^[a-zA-Z0-9_@.-]*$/;
const MIN_LENGTH = 3;
const ACCOUNT_MAX = 40;
const PASSWORD_MAX = 32;

export type LoginView = "normal" | "connecting" | "error" | "queue" | "down";

/** Estado de la tarjeta según la sesión (sprint 15 T6, paso 4). */
export function loginView(state: SessionState | null): LoginView {
  if (state === null) return "normal";
  if (state.phase === "queue") return "queue";
  // El error se enseña en cuanto llega el `AlE*`, sin esperar a que el login cierre el enlace.
  if (state.phase === "login")
    return state.account?.lastError ? "error" : "connecting";
  if (state.account?.lastError) return "error";
  // Sin respuesta del login antes de `HC`: el enlace se cierra por error sin datos de cuenta.
  const neverAnswered = (state.account?.servers.length ?? 0) === 0;
  if (
    state.phase === "closed" &&
    state.link.role === "login" &&
    state.link.detail === "error" &&
    neverAnswered
  ) {
    return "down";
  }
  return "normal";
}

const selectState = (s: SessionState | null): SessionState | null => s;

/** Inicio de sesión (maqueta v4): carrusel a la izquierda, logo y tarjeta «Conéctate» a la derecha. */
export function LoginScreen(): ReactElement {
  const services = useShell();
  // Sprint 30 (T6a): idioma del login (`1.43.7e|<idioma>`); solo afecta a conexiones nuevas.
  const language = useSetting("general.language");
  const send = useActiveSessionDo();
  const state = useActiveSession(selectState);
  const view = loginView(state);
  const queue = state?.account?.queuePosition ?? null;
  const lastError = state?.account?.lastError ?? null;
  // Mismo objeto mientras no llegue otro error: el efecto de foco solo salta con uno nuevo.
  // biome-ignore lint/correctness/useExhaustiveDependencies: el error se deriva de lastError
  const errorView = useMemo(
    () => (state === null ? null : selectLoginError(state)),
    [lastError],
  );
  const errorKey = lastError;

  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [dismissed, setDismissed] = useState(false);
  const [notice, setNotice] = useState<{ title: string; text: string } | null>(
    null,
  );
  // Sprint 43, T2: el formulario de registro sustituye a la tarjeta de conexión.
  const [registering, setRegistering] = useState(false);
  const [queueMax, setQueueMax] = useState(0);
  const passwordRef = useRef<HTMLInputElement>(null);
  const accountRef = useRef<HTMLInputElement>(null);

  // La cuenta recordada (solo el nombre) rellena el campo al abrir.
  useEffect(() => {
    let alive = true;
    void services.loadLoginSettings().then((settings) => {
      if (!alive) return;
      if (settings.rememberedAccount !== null) {
        setAccount((now) =>
          now === "" ? (settings.rememberedAccount ?? "") : now,
        );
        passwordRef.current?.focus();
      } else {
        accountRef.current?.focus();
      }
    });
    return () => {
      alive = false;
    };
  }, [services]);

  // Tras un error, el foco vuelve a la contraseña con el texto seleccionado.
  useEffect(() => {
    if (errorKey === null) return;
    setDismissed(false);
    passwordRef.current?.focus();
    passwordRef.current?.select();
  }, [errorKey]);

  useEffect(() => {
    if (queue !== null && queue > 0) setQueueMax((m) => Math.max(m, queue));
    if (view !== "queue") setQueueMax(0);
  }, [queue, view]);

  useEffect(() => {
    if (notice === null) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const accountCharsOk = ACCOUNT_CHARS.test(account);
  const valid =
    account.length >= MIN_LENGTH &&
    accountCharsOk &&
    password.length >= MIN_LENGTH;
  const connecting = view === "connecting";
  const shownView =
    (view === "error" || view === "down") && dismissed ? "normal" : view;

  const submit = (event?: FormEvent): void => {
    event?.preventDefault();
    if (!valid || connecting) return;
    services.saveLoginSettings({
      rememberedAccount: remember ? account : null,
    });
    setDismissed(false);
    send({ type: "login", account, password, language });
  };

  const edit = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    if (view === "error") setDismissed(true);
  };

  const openWeb = (url: string | null, label: string): void => {
    if (url !== null) services.openExternal(url);
    else setNotice({ title: label, text: t("login.webUnavailable") });
  };

  const openRegister = (): void => {
    if (services.register !== null) setRegistering(true);
    else openWeb(services.web.register, t("login.createAccount"));
  };

  let band: string | null = null;
  if (shownView === "error" && errorView !== null)
    band = t(errorView.i18nKey, errorView.params);
  if (shownView === "down")
    band = t("login.down", { endpoint: services.loginEndpoint });
  const down = shownView === "down";

  return (
    <PreGameFrame
      title={t("login.title")}
      state={registering ? "register" : shownView}
      footer={
        <>
          <a href={PRIVACY_PATH} target="_blank" rel="noopener">
            {t("login.legal.privacy")}
          </a>
          <a href={DONATIONS_PATH} target="_blank" rel="noopener">
            {t("login.legal.donations")}
          </a>
        </>
      }
    >
      <LoginCarousel slides={services.assets.loginSlides} />
      <section className={styles.side} aria-label={t("login.card")}>
        {!registering && (
          <div className={styles.logo}>
            <b>{t("login.brand")}</b>
            <span>{t("login.subtitle")}</span>
          </div>
        )}
        {registering && services.register !== null ? (
          <RegisterForm
            config={services.register}
            onCancel={() => setRegistering(false)}
            onDone={(created) => {
              setRegistering(false);
              setAccount(created);
              setPassword("");
              setNotice({
                title: t("register.done.title"),
                text: t("register.done.text"),
              });
              // Con la cuenta escrita, el foco va a la contraseña.
              setTimeout(() => passwordRef.current?.focus(), 0);
            }}
          />
        ) : view === "queue" ? (
          <div className={`${shared.card} ${styles.form}`}>
            <h2 className={shared.cardTitle}>{t("login.queue.title")}</h2>
            <div className={styles.queue}>
              <div className={styles.queuePos}>
                {t("login.queue.position")}
                <b data-testid="queue-position">{queue ?? 0}</b>
              </div>
              <div className={styles.queueBar}>
                <i
                  style={{
                    width: `${queueMax > 0 && queue !== null ? ((queueMax - queue) / queueMax) * 100 : 0}%`,
                  }}
                />
              </div>
              <p>{t("login.queue.hint")}</p>
              <Button
                className={shared.secondary}
                onClick={() => send({ type: "disconnect" })}
              >
                {t("login.queue.cancel")}
              </Button>
            </div>
          </div>
        ) : (
          <form
            className={`${shared.card} ${styles.form}`}
            noValidate
            onSubmit={submit}
          >
            <h2 className={shared.cardTitle}>{t("login.card")}</h2>
            {band !== null && <ErrorBand>{band}</ErrorBand>}
            <div className={styles.body}>
              <TextField
                ref={accountRef}
                appearance="large"
                label={t("login.account")}
                value={account}
                maxLength={ACCOUNT_MAX}
                autoComplete="username"
                spellCheck={false}
                autoCapitalize="off"
                disabled={connecting}
                {...(accountCharsOk ? {} : { error: t("login.accountHint") })}
                onChange={(e) => edit(setAccount)(e.currentTarget.value)}
              />
              <TextField
                ref={passwordRef}
                appearance="large"
                type="password"
                label={t("login.password")}
                value={password}
                maxLength={PASSWORD_MAX}
                autoComplete="current-password"
                disabled={connecting}
                onChange={(e) => edit(setPassword)(e.currentTarget.value)}
              />
              <Checkbox
                size="l"
                label={t("login.remember")}
                checked={remember}
                disabled={connecting}
                onCheckedChange={setRemember}
              />
              <Button
                type="submit"
                block
                className={`${shared.primary} ${down ? styles.retry : ""}`}
                disabled={!valid}
                loading={connecting}
              >
                {connecting
                  ? t("login.connecting")
                  : down
                    ? t("login.retry")
                    : t("login.submit")}
              </Button>
            </div>
          </form>
        )}
        {!registering && (
          <div className={styles.links}>
            <button type="button" onClick={openRegister}>
              {t("login.createAccount")}
            </button>
            <button
              type="button"
              onClick={() => openWeb(services.web.recover, t("login.forgot"))}
            >
              {t("login.forgot")}
            </button>
          </div>
        )}
        <div
          className={styles.status}
          data-down={down || undefined}
          role="status"
        >
          <i />
          <span>
            {down ? t("login.status.down") : t("login.status.online")}
          </span>
          <code>{services.loginEndpoint}</code>
        </div>
      </section>
      {notice !== null && (
        <div className={shared.toast} role="status">
          <b>{notice.title}</b>
          <span>{notice.text}</span>
        </div>
      )}
    </PreGameFrame>
  );
}
