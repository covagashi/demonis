/**
 * Registro de cuentas desde la web (sprint 43, T2): reglas del formulario y llamada a
 * `POST /register` del login. Las reglas son las de `RegisterValidation.kt`
 * (`server/login/src/org/starloco/locos/login/register/`): el servidor las vuelve a comprobar, el
 * cliente las usa para avisar antes de enviar. Las claves de i18n van en inglés (`register.*`).
 */

export const ACCOUNT_MIN = 3;
export const ACCOUNT_MAX = 20;
export const PSEUDO_MIN = 3;
export const PSEUDO_MAX = 20;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 32;
export const EMAIL_MAX = 100;

/** Páginas legales que sirve el build web (sprint 43, T6). */
export const PRIVACY_PATH = "/privacidad/";
export const DONATIONS_PATH = "/donaciones/";

const ACCOUNT = new RegExp(`^[a-zA-Z0-9_-]{${ACCOUNT_MIN},${ACCOUNT_MAX}}$`);
const PSEUDO = new RegExp(
  `^[a-zA-Z][a-zA-Z0-9]{${PSEUDO_MIN - 1},${PSEUDO_MAX - 1}}$`,
);
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const FORBIDDEN_IN_PSEUDO = ["admin", "modo"];

export interface RegisterForm {
  account: string;
  pseudo: string;
  password: string;
  password2: string;
  email: string;
  terms: boolean;
  /** Token de Turnstile, o `null` si todavía no se resolvió. */
  captcha: string | null;
}

export type RegisterField =
  | "account"
  | "pseudo"
  | "password"
  | "password2"
  | "email"
  | "terms"
  | "captcha";

/** Clave de i18n del error de cada campo; los campos sin clave son válidos. */
export type RegisterErrors = Partial<Record<RegisterField, string>>;

/** Códigos de error que devuelve `POST /register` (`docs/vps.md` §6). */
export const SERVER_ERROR_CODES = [
  "account_taken",
  "pseudo_taken",
  "invalid_account",
  "invalid_password",
  "invalid_pseudo",
  "invalid_email",
  "captcha",
  "rate_limited",
  "server",
] as const;
export type ServerErrorCode = (typeof SERVER_ERROR_CODES)[number];

/** Campo del formulario al que pertenece cada código; los demás van en la banda general. */
const CODE_FIELD: Partial<Record<ServerErrorCode, RegisterField>> = {
  account_taken: "account",
  invalid_account: "account",
  pseudo_taken: "pseudo",
  invalid_pseudo: "pseudo",
  invalid_password: "password",
  invalid_email: "email",
  captcha: "captcha",
};

export function accountError(account: string): string | null {
  return ACCOUNT.test(account) ? null : "register.error.invalid_account";
}

export function pseudoError(pseudo: string, account: string): string | null {
  if (!PSEUDO.test(pseudo)) return "register.error.invalid_pseudo";
  const lower = pseudo.toLowerCase();
  if (lower === account.toLowerCase()) return "register.error.invalid_pseudo";
  if (FORBIDDEN_IN_PSEUDO.some((word) => lower.includes(word)))
    return "register.error.invalid_pseudo";
  return null;
}

export function passwordError(
  password: string,
  account: string,
): string | null {
  const bad = "register.error.invalid_password";
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX)
    return bad;
  for (let i = 0; i < password.length; i++) {
    const code = password.charCodeAt(i);
    if (code < 0x21 || code > 0x7e) return bad;
  }
  if (password.toLowerCase() === account.toLowerCase()) return bad;
  return null;
}

export function emailError(email: string): string | null {
  if (email === "") return null;
  return email.length <= EMAIL_MAX && EMAIL.test(email)
    ? null
    : "register.error.invalid_email";
}

/** Errores del formulario entero (vacío = se puede enviar). */
export function validateRegister(
  form: RegisterForm,
  opts: { captchaRequired: boolean },
): RegisterErrors {
  const errors: RegisterErrors = {};
  const account = accountError(form.account);
  if (account !== null) errors.account = account;
  const pseudo = pseudoError(form.pseudo, form.account);
  if (pseudo !== null) errors.pseudo = pseudo;
  const password = passwordError(form.password, form.account);
  if (password !== null) errors.password = password;
  else if (form.password2 !== form.password)
    errors.password2 = "register.error.mismatch";
  const email = emailError(form.email.trim());
  if (email !== null) errors.email = email;
  if (!form.terms) errors.terms = "register.error.terms";
  if (opts.captchaRequired && form.captcha === null)
    errors.captcha = "register.error.captchaMissing";
  return errors;
}

/** Cuerpo JSON de `POST /register`: cuenta en minúsculas (así la guarda el servidor). */
export function registerBody(form: RegisterForm): string {
  const email = form.email.trim();
  return JSON.stringify({
    account: form.account,
    password: form.password,
    pseudo: form.pseudo,
    ...(email === "" ? {} : { email }),
    ...(form.captcha === null ? {} : { turnstileToken: form.captcha }),
  });
}

export type RegisterOutcome =
  | { ok: true; account: string }
  /** `field`: campo al que va el mensaje; `null`, a la banda general. */
  | { ok: false; field: RegisterField | null; key: string; code: string };

/** Traduce el código de error del servidor (o un fallo de red) a un campo y una clave de i18n. */
export function mapServerError(code: string): {
  field: RegisterField | null;
  key: string;
} {
  if ((SERVER_ERROR_CODES as readonly string[]).includes(code)) {
    return {
      field: CODE_FIELD[code as ServerErrorCode] ?? null,
      key: `register.error.${code}`,
    };
  }
  return { field: null, key: "register.error.server" };
}

/** Envía el registro. Nunca lanza: un fallo de red es `register.error.network`. */
export async function submitRegister(
  url: string,
  form: RegisterForm,
  doFetch: typeof fetch = fetch,
): Promise<RegisterOutcome> {
  let res: Response;
  try {
    res = await doFetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: registerBody(form),
    });
  } catch {
    return {
      ok: false,
      field: null,
      key: "register.error.network",
      code: "network",
    };
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // El cuerpo no es JSON (un 502 de Caddy, por ejemplo): se trata como fallo del servidor.
  }
  const body = (typeof data === "object" && data !== null ? data : {}) as {
    ok?: unknown;
    error?: unknown;
  };
  if (res.ok && body.ok === true)
    return { ok: true, account: form.account.toLowerCase() };
  const code = typeof body.error === "string" ? body.error : "server";
  return { ok: false, ...mapServerError(code), code };
}
