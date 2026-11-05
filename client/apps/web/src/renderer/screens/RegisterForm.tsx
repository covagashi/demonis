import { Button, Checkbox, TextField, t } from "@dc/ui";
import {
  type FormEvent,
  type ReactElement,
  useMemo,
  useRef,
  useState,
} from "react";

import type { RegisterApi } from "../../contract/api";
import { ErrorBand } from "./ErrorBand";
import shared from "./preGame.module.css";
import styles from "./RegisterForm.module.css";
import {
  ACCOUNT_MAX,
  DONATIONS_PATH,
  EMAIL_MAX,
  PASSWORD_MAX,
  PRIVACY_PATH,
  PSEUDO_MAX,
  type RegisterField,
  type RegisterForm as RegisterValues,
  submitRegister,
  validateRegister,
} from "./register";
import { Turnstile } from "./Turnstile";

export interface RegisterFormProps {
  config: RegisterApi;
  /** Vuelve al login sin crear nada. */
  onCancel: () => void;
  /** Cuenta creada: el login se rellena con ella (en minúsculas, como la guarda el servidor). */
  onDone: (account: string) => void;
  /** Para los tests; por defecto `fetch`. */
  doFetch?: typeof fetch;
}

const EMPTY: RegisterValues = {
  account: "",
  pseudo: "",
  password: "",
  password2: "",
  email: "",
  terms: false,
  captcha: null,
};

/** Formulario «Crear cuenta» (sprint 43, T2): sustituye a la tarjeta del login. */
export function RegisterForm({
  config,
  onCancel,
  onDone,
  doFetch,
}: RegisterFormProps): ReactElement {
  const captchaRequired = config.turnstileSiteKey !== undefined;
  const [form, setForm] = useState<RegisterValues>(EMPTY);
  const [touched, setTouched] = useState<ReadonlySet<RegisterField>>(
    () => new Set(),
  );
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  // Error que devolvió el servidor: sale en su campo (o en la banda) hasta que se edita.
  const [server, setServer] = useState<{
    field: RegisterField | null;
    key: string;
  } | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const firstInvalid = useRef<HTMLFormElement>(null);

  const errors = useMemo(
    () => validateRegister(form, { captchaRequired }),
    [form, captchaRequired],
  );

  const edit = <K extends keyof RegisterValues>(
    key: K,
    value: RegisterValues[K],
  ): void => {
    setForm((now) => ({ ...now, [key]: value }));
    setServer((now) => (now?.field === key ? null : now));
  };
  const touch = (field: RegisterField) => () =>
    setTouched((now) => new Set(now).add(field));
  const shown = (field: RegisterField): string | undefined => {
    if (server?.field === field) return t(server.key);
    const key = errors[field];
    if (key === undefined) return undefined;
    if (!attempted && !touched.has(field)) return undefined;
    // Sin haber tocado el campo de confirmación, no se avisa de que no coincide.
    if (field === "password2" && form.password2 === "" && !attempted)
      return undefined;
    return t(key);
  };

  const submit = async (event?: FormEvent): Promise<void> => {
    event?.preventDefault();
    if (busy) return;
    setAttempted(true);
    if (Object.keys(errors).length > 0) {
      firstInvalid.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"], [role="checkbox"]')
        ?.focus();
      return;
    }
    setBusy(true);
    setServer(null);
    const outcome = await submitRegister(config.url, form, doFetch);
    setBusy(false);
    if (outcome.ok) {
      onDone(outcome.account);
      return;
    }
    setServer({ field: outcome.field, key: outcome.key });
    // Un token de Turnstile vale una sola vez.
    if (captchaRequired) {
      setForm((now) => ({ ...now, captcha: null }));
      setCaptchaReset((n) => n + 1);
    }
  };

  const band = server !== null && server.field === null ? t(server.key) : null;
  const termsError = shown("terms");

  return (
    <form
      ref={firstInvalid}
      className={`${shared.card} ${styles.form}`}
      noValidate
      aria-label={t("register.title")}
      onSubmit={(e) => void submit(e)}
    >
      <h2 className={shared.cardTitle}>{t("register.title")}</h2>
      {band !== null && <ErrorBand>{band}</ErrorBand>}
      <div className={styles.body}>
        <TextField
          label={t("register.account")}
          value={form.account}
          maxLength={ACCOUNT_MAX}
          autoComplete="username"
          spellCheck={false}
          autoCapitalize="off"
          disabled={busy}
          help={t("register.accountHelp")}
          {...(shown("account") === undefined
            ? {}
            : { error: shown("account") })}
          onBlur={touch("account")}
          onChange={(e) => edit("account", e.currentTarget.value)}
        />
        <TextField
          label={t("register.pseudo")}
          value={form.pseudo}
          maxLength={PSEUDO_MAX}
          autoComplete="nickname"
          spellCheck={false}
          autoCapitalize="off"
          disabled={busy}
          help={t("register.pseudoHelp")}
          {...(shown("pseudo") === undefined ? {} : { error: shown("pseudo") })}
          onBlur={touch("pseudo")}
          onChange={(e) => edit("pseudo", e.currentTarget.value)}
        />
        <div className={styles.pair}>
          <TextField
            type="password"
            label={t("register.password")}
            value={form.password}
            maxLength={PASSWORD_MAX}
            autoComplete="new-password"
            disabled={busy}
            help={t("register.passwordHelp")}
            {...(shown("password") === undefined
              ? {}
              : { error: shown("password") })}
            onBlur={touch("password")}
            onChange={(e) => edit("password", e.currentTarget.value)}
          />
          <TextField
            type="password"
            label={t("register.password2")}
            value={form.password2}
            maxLength={PASSWORD_MAX}
            autoComplete="new-password"
            disabled={busy}
            {...(shown("password2") === undefined
              ? {}
              : { error: shown("password2") })}
            onBlur={touch("password2")}
            onChange={(e) => edit("password2", e.currentTarget.value)}
          />
        </div>
        <TextField
          label={t("register.email")}
          value={form.email}
          maxLength={EMAIL_MAX}
          autoComplete="email"
          spellCheck={false}
          autoCapitalize="off"
          disabled={busy}
          help={t("register.emailHelp")}
          {...(shown("email") === undefined ? {} : { error: shown("email") })}
          onBlur={touch("email")}
          onChange={(e) => edit("email", e.currentTarget.value)}
        />
        <div className={styles.terms}>
          <Checkbox
            label={
              <>
                {t("register.terms.accept")}{" "}
                <a href={PRIVACY_PATH} target="_blank" rel="noopener">
                  {t("register.terms.privacy")}
                </a>{" "}
                {t("register.terms.and")}{" "}
                <a href={DONATIONS_PATH} target="_blank" rel="noopener">
                  {t("register.terms.donations")}
                </a>
              </>
            }
            checked={form.terms}
            disabled={busy}
            onCheckedChange={(value) => {
              edit("terms", value);
              touch("terms")();
            }}
          />
          {termsError !== undefined && (
            <p className={styles.fieldError} role="alert">
              {termsError}
            </p>
          )}
        </div>
        {config.turnstileSiteKey !== undefined && (
          <div className={styles.captcha}>
            <Turnstile
              siteKey={config.turnstileSiteKey}
              resetKey={captchaReset}
              onToken={(token) => edit("captcha", token)}
            />
            {shown("captcha") !== undefined && (
              <p className={styles.fieldError} role="alert">
                {shown("captcha")}
              </p>
            )}
          </div>
        )}
        <div className={styles.actions}>
          <Button
            type="button"
            className={`${shared.secondary} ${styles.act}`}
            disabled={busy}
            onClick={onCancel}
          >
            {t("register.back")}
          </Button>
          <Button
            type="submit"
            className={`${shared.primary} ${styles.act}`}
            loading={busy}
          >
            {busy ? t("register.sending") : t("register.submit")}
          </Button>
        </div>
      </div>
    </form>
  );
}
