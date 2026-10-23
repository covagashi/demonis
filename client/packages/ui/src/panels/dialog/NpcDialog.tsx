/**
 * Ventana de diálogo con PNJ (sprint 22, T6; maqueta aprobada v11 `22-dialogo-{kelog,sacerdote}`).
 * Arriba a la derecha del nombre del mapa: retrato grande en marco de madera con el nombre en una
 * placa y un bocadillo de pergamino con la pregunta, que aparece poco a poco (clic o Espacio la
 * enseña entera; sin animación con `prefers-reduced-motion`), y las respuestas numeradas debajo.
 * Teclas 1 a 9 eligen la respuesta, `Esc` cierra. Es presentacional: la sesión entra por props.
 */

import {
  type ReactElement,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { t } from "../../i18n";
import styles from "./NpcDialog.module.css";

export interface NpcDialogAnswer {
  id: number;
  text: string;
  /** Etiqueta de lo que hace («Fin», «Oficio», un coste...); sin ella, no se pinta. */
  tag?: string | undefined;
  /** `end` atenúa la fila (cierra la conversación); `do` resalta la etiqueta (acción). */
  kind?: "end" | "do" | undefined;
}

/** Misma forma que `DialogView` de `@dc/game-core`, más las etiquetas opcionales. */
export interface NpcDialogView {
  npcName: string;
  question: string;
  answers: readonly NpcDialogAnswer[];
}

export interface NpcDialogProps {
  view: NpcDialogView;
  /** Retrato grande del PNJ; sin él se pinta la inicial del nombre. */
  portrait?: ReactNode;
  /** `DR` enviado y sin respuesta del servidor: las respuestas se ven en gris y no se aceptan. */
  pending?: boolean;
  /** Elige una respuesta (clic o teclas 1 a 9). */
  onAnswer: (answerId: number) => void;
  /** `Esc`, la «x» o «Terminar la conversación». */
  onClose: () => void;
  /** `false` enseña siempre el texto entero (capturas). Por defecto, aparece poco a poco. */
  typewriter?: boolean;
}

const STEP_MS = 30;
const STEP_CHARS = 3;
const SKIP_HINT_MIN = 120;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function NpcDialog({
  view,
  portrait,
  pending = false,
  onAnswer,
  onClose,
  typewriter = true,
}: NpcDialogProps): ReactElement {
  const { question } = view;
  const animate = typewriter && !prefersReducedMotion();
  const [shown, setShown] = useState(() => (animate ? 0 : question.length));
  // La pregunta cambia con cada `DQ`: el texto vuelve a empezar.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `question` es el disparador
  useEffect(() => {
    setShown(animate ? 0 : question.length);
  }, [question]);
  const typing = shown < question.length;
  useEffect(() => {
    if (!typing) return;
    const timer = setInterval(
      () => setShown((n) => Math.min(question.length, n + STEP_CHARS)),
      STEP_MS,
    );
    return () => clearInterval(timer);
  }, [typing, question]);

  const synthetic = view.answers.length === 0;
  const answers: readonly NpcDialogAnswer[] = synthetic
    ? [{ id: 0, text: t("panels.dialog.endTalk"), kind: "end" }]
    : view.answers;

  const live = useRef({
    typing,
    pending,
    answers,
    synthetic,
    onAnswer,
    onClose,
  });
  live.current = { typing, pending, answers, synthetic, onAnswer, onClose };

  const choose = useCallback((index: number): void => {
    const cur = live.current;
    const answer = cur.answers[index];
    if (answer === undefined) return;
    if (cur.synthetic) {
      cur.onClose();
      return;
    }
    if (cur.pending) return;
    cur.onAnswer(answer.id);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditable(event.target)) return;
      const cur = live.current;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cur.onClose();
        return;
      }
      if (event.key === " " && cur.typing) {
        event.preventDefault();
        event.stopPropagation();
        setShown(Number.MAX_SAFE_INTEGER);
        return;
      }
      if (/^[1-9]$/.test(event.key)) {
        const index = Number(event.key) - 1;
        if (index >= cur.answers.length) return;
        event.preventDefault();
        event.stopPropagation();
        choose(index);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [choose]);

  const skip = (): void => {
    if (typing) setShown(Number.MAX_SAFE_INTEGER);
  };
  const onTextKey = (event: ReactKeyboardEvent): void => {
    if (event.key === "Enter") skip();
  };

  const blocked = pending && !synthetic;
  return (
    <section
      className={styles.dialog}
      role="dialog"
      aria-labelledby="npc-dialog-name"
      data-testid="npc-dialog"
    >
      <div className={styles.face}>
        <div className={styles.art}>
          {portrait ?? (
            <span className={styles.initial} aria-hidden="true">
              {view.npcName.charAt(0)}
            </span>
          )}
        </div>
        <div className={styles.name} id="npc-dialog-name">
          {view.npcName}
        </div>
      </div>
      <div className={styles.talk}>
        <button
          type="button"
          className={styles.close}
          aria-label={t("panels.dialog.close")}
          onClick={onClose}
        >
          ✕
        </button>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: el clic solo adelanta el texto; Espacio lo hace desde el teclado */}
        <div
          className={styles.text}
          aria-live="polite"
          onClick={skip}
          onKeyDown={onTextKey}
        >
          {question.slice(0, shown)}
        </div>
        <div
          className={styles.skip}
          hidden={!typing || question.length < SKIP_HINT_MIN}
        >
          {t("panels.dialog.skip")}
        </div>
        <ol
          className={styles.answers}
          data-ready={!typing}
          aria-label={t("panels.dialog.answers")}
          aria-busy={blocked}
        >
          {answers.map((answer, index) => (
            <li key={answer.id}>
              <button
                type="button"
                className={styles.answer}
                data-kind={answer.kind ?? "ask"}
                data-pending={blocked ? "true" : undefined}
                aria-disabled={blocked ? true : undefined}
                onClick={() => choose(index)}
              >
                <b className={styles.num}>{index + 1}</b>
                <span className={styles.label}>{answer.text}</span>
                {answer.tag !== undefined && (
                  <em className={styles.tag}>{answer.tag}</em>
                )}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
