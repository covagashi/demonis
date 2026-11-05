import { t } from "@dc/ui";
import { type ReactElement, useEffect, useRef, useState } from "react";

import styles from "./RegisterForm.module.css";

export const TURNSTILE_SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
  render(
    el: HTMLElement,
    opts: {
      sitekey: string;
      theme: "light";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ): string;
  remove(widgetId: string): void;
  reset(widgetId?: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

/** Carga `api.js` de Cloudflare una sola vez (solo si el build lleva clave: ver `vite/csp.ts`). */
function loadTurnstile(doc: Document): Promise<TurnstileApi> {
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    if (window.turnstile !== undefined) {
      resolve(window.turnstile);
      return;
    }
    const script = doc.createElement("script");
    script.src = TURNSTILE_SCRIPT;
    script.async = true;
    script.onload = () => {
      if (window.turnstile !== undefined) resolve(window.turnstile);
      else reject(new Error("turnstile"));
    };
    script.onerror = () => reject(new Error("turnstile"));
    doc.head.append(script);
  }).catch((err: unknown) => {
    scriptPromise = null;
    throw err;
  });
  return scriptPromise;
}

export interface TurnstileProps {
  siteKey: string;
  /** Token al resolverse el reto; `null` al caducar o fallar. */
  onToken: (token: string | null) => void;
  /** Cambia para pedir un reto nuevo (un token vale una sola vez). */
  resetKey: number;
}

/** Widget de Cloudflare Turnstile (sprint 43, T2). */
export function Turnstile({
  siteKey,
  onToken,
  resetKey,
}: TurnstileProps): ReactElement {
  const host = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const callback = useRef(onToken);
  callback.current = onToken;
  const [failed, setFailed] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: un reto nuevo por cada resetKey
  useEffect(() => {
    let alive = true;
    const el = host.current;
    if (el === null) return;
    loadTurnstile(document).then(
      (api) => {
        if (!alive) return;
        setFailed(false);
        widget.current = api.render(el, {
          sitekey: siteKey,
          theme: "light",
          callback: (token) => callback.current(token),
          "expired-callback": () => callback.current(null),
          "error-callback": () => callback.current(null),
        });
      },
      () => {
        if (alive) setFailed(true);
      },
    );
    return () => {
      alive = false;
      if (widget.current !== null) {
        window.turnstile?.remove(widget.current);
        widget.current = null;
      }
    };
  }, [siteKey, resetKey]);

  return (
    <div>
      <div ref={host} data-part="turnstile" />
      {failed && (
        <p className={styles.fieldError} role="alert">
          {t("register.captchaFailed")}
        </p>
      )}
    </div>
  );
}
