import {
  CLASS_IDS,
  creationLook,
  type SessionState,
  validateCharacterName,
} from "@dc/game-core";
import {
  Button,
  TextField,
  Tooltip,
  t,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import {
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useShell } from "../shell/ShellContext";
import { ActorPreviewCanvas } from "./ActorPreviewCanvas";
import styles from "./CharacterCreateScreen.module.css";
import {
  classInfo,
  className,
  hexColor,
  isModernClass,
  PALETTES,
} from "./classes";
import { PreGameFrame } from "./PreGameFrame";
import shared from "./preGame.module.css";
import { SafeImage } from "./SafeImage";

const selectAccount = (s: SessionState | null) => s?.account ?? null;

/** Clase con la que abre la creación (la de la maqueta aprobada). */
export const DEFAULT_CLASS = 8;
const NAME_MAX = 20;

/** Encuadre de la cara en el medallón por clase clásica (maqueta `FOCUS`). */
const FOCUS: Readonly<Record<number, string>> = {
  1: "50% 14%",
  2: "45% 18%",
  3: "50% 20%",
  4: "52% 12%",
  5: "50% 28%",
  6: "50% 18%",
  7: "48% 22%",
  8: "46% 14%",
  9: "50% 14%",
  10: "52% 16%",
  11: "48% 16%",
  12: "50% 16%",
};

type Colors = [number | null, number | null, number | null];

function Portrait({
  src,
  initial,
  className: cls,
  focus,
}: {
  src: string;
  initial: string;
  className: string | undefined;
  /** Punto de la ilustración que queda en el centro del medallón. */
  focus?: string;
}): ReactElement {
  return (
    <SafeImage
      className={cls}
      src={src}
      style={
        focus === undefined
          ? undefined
          : { objectPosition: focus, transformOrigin: focus }
      }
      fallback={
        <span
          className={`${cls ?? ""} ${styles.initial ?? ""}`}
          aria-hidden="true"
        >
          {initial}
        </span>
      }
    />
  );
}

export interface CharacterCreateScreenProps {
  /** Vuelve a la lista (al cerrar o cuando el servidor confirma la creación). */
  onDone: () => void;
}

/** Creación de personaje (maqueta v3, aprobada 10/10). */
export function CharacterCreateScreen({
  onDone,
}: CharacterCreateScreenProps): ReactElement {
  const services = useShell();
  const send = useActiveSessionDo();
  const account = useActiveSession(selectAccount);
  const [classId, setClassId] = useState(DEFAULT_CLASS);
  const [sex, setSex] = useState(0);
  const [colors, setColors] = useState<Colors>([null, null, null]);
  const [dir, setDir] = useState(1);
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const askedRandom = useRef(false);
  const startCount = useRef(account?.characters?.length ?? 0);
  const startError = useRef(account?.lastCreateError ?? null);
  const gridRefs = useRef<HTMLDivElement>(null);

  const info = classInfo(classId);
  // H44 (sprint 47; `SpellViewerOnCreate` del Flash): hechizos de la clase, de `lang.classes.G[id].s`.
  const classSpells = useMemo(() => {
    const lang = services.lang as {
      classes?: { G?: Record<string, { s?: unknown }> };
      spells?: { S?: Record<string, { n?: unknown }> };
    };
    const ids = lang.classes?.G?.[String(classId)]?.s;
    if (!Array.isArray(ids)) return [];
    return ids
      .map((id) => lang.spells?.S?.[String(id)]?.n)
      .filter((n): n is string => typeof n === "string" && n !== "");
  }, [services.lang, classId]);
  const label = className(services.lang, classId) ?? info?.name ?? "";
  const look = useMemo(
    () => creationLook(classId, sex, colors),
    [classId, sex, colors],
  );
  const check = validateCharacterName(name);
  const nameError =
    !touched || name === ""
      ? null
      : check.ok
        ? null
        : t(`create.name.${check.reason}`);

  // El servidor confirma con `AAK` y una `ALK` con un personaje más: vuelta a la lista.
  const count = account?.characters?.length ?? 0;
  useEffect(() => {
    if (count > startCount.current) onDone();
  }, [count, onDone]);

  // `AAE<c>`: se acaba el envío y se enseña bajo el nombre.
  const lastError = account?.lastCreateError ?? null;
  useEffect(() => {
    if (lastError === null || lastError === startError.current) return;
    startError.current = lastError;
    setSending(false);
    setServerError(
      ["a", "f", "F"].includes(lastError)
        ? t(`create.error.${lastError}`)
        : t("create.error.other", { code: lastError }),
    );
  }, [lastError]);

  // `APK<nombre>` tras pulsar el dado.
  const randomName = account?.randomName ?? null;
  useEffect(() => {
    if (randomName === null || !askedRandom.current) return;
    askedRandom.current = false;
    setName(randomName.slice(0, NAME_MAX));
    setTouched(true);
    setServerError(null);
  }, [randomName]);

  const submit = (event?: FormEvent): void => {
    event?.preventDefault();
    setTouched(true);
    if (!check.ok || sending) return;
    setServerError(null);
    // La intención borra el error anterior: el mismo código vuelve a contar como nuevo.
    startError.current = null;
    const result = send({
      type: "createCharacter",
      name,
      classId,
      sex,
      colors: [colors[0] ?? -1, colors[1] ?? -1, colors[2] ?? -1],
    });
    if (result.ok) setSending(true);
    else if (result.reason === "limit") setServerError(t("create.error.f"));
  };

  const setColor = (zone: number, value: number | null): void => {
    setColors((c) => {
      const next: Colors = [c[0], c[1], c[2]];
      next[zone] = value;
      return next;
    });
  };

  const onGridKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 5, ArrowUp: -5 }[
      event.key
    ];
    if (delta === undefined) return;
    event.preventDefault();
    const index = CLASS_IDS.indexOf(classId);
    const next =
      CLASS_IDS[Math.max(0, Math.min(CLASS_IDS.length - 1, index + delta))] ??
      classId;
    setClassId(next);
    requestAnimationFrame(() =>
      gridRefs.current
        ?.querySelector<HTMLElement>(`[data-class-id="${next}"]`)
        ?.focus(),
    );
  };

  const medallion = (id: number): ReactElement => {
    const nm =
      className(services.lang, id) ?? classInfo(id)?.name ?? String(id);
    const on = id === classId;
    return (
      <Tooltip key={id} content={nm} side="bottom">
        {/* biome-ignore lint/a11y/useSemanticElements: medallón con retrato; el papel de radio va en ARIA */}
        <button
          type="button"
          role="radio"
          aria-checked={on}
          aria-label={nm}
          tabIndex={on ? 0 : -1}
          data-class-id={id}
          className={styles.medallion}
          data-modern={isModernClass(id) || undefined}
          onClick={() => setClassId(id)}
        >
          <Portrait
            key={`${id}-${sex}`}
            className={styles.face}
            src={services.assets.classPortrait(id, sex)}
            initial={nm.slice(0, 1)}
            focus={isModernClass(id) ? "50% 22%" : (FOCUS[id] ?? "50% 18%")}
          />
        </button>
      </Tooltip>
    );
  };

  return (
    <PreGameFrame
      title={t("create.title")}
      state="create"
      onClose={onDone}
      closeLabel={t("create.close")}
    >
      <section className={styles.left} aria-label={t("create.title")}>
        {/* biome-ignore lint/a11y/useSemanticElements: grupo de dos botones de alternar, sin formulario */}
        <div className={styles.sex} role="group" aria-label={t("create.sex")}>
          {[0, 1].map((s) => (
            <button
              key={s}
              type="button"
              className={styles.sexButton}
              data-sex={s}
              aria-pressed={sex === s}
              aria-label={t(s === 0 ? "create.male" : "create.female")}
              onClick={() => setSex(s)}
            >
              {s === 0 ? "♂" : "♀"}
            </button>
          ))}
        </div>
        {/* biome-ignore lint/a11y/noStaticElementInteractions: flechas entre los medallones de los dos grupos de radios */}
        <div ref={gridRefs} className={styles.groups} onKeyDown={onGridKey}>
          <div className={styles.group}>{t("create.classesDofus")}</div>
          <div
            className={styles.grid}
            role="radiogroup"
            aria-label={t("create.classesDofus")}
          >
            {CLASS_IDS.filter((id) => !isModernClass(id)).map(medallion)}
          </div>
          <div className={styles.group}>{t("create.classesDemonis")}</div>
          <div
            className={styles.grid}
            role="radiogroup"
            aria-label={t("create.classesDemonis")}
          >
            {CLASS_IDS.filter(isModernClass).map(medallion)}
          </div>
        </div>
      </section>

      <div className={styles.center}>
        <div className={styles.pedestal} />
        <ActorPreviewCanvas
          look={look}
          dir={dir}
          className={styles.preview}
          label={t("create.preview")}
        />
        <button
          type="button"
          className={`${shared.turn} ${styles.turnLeft}`}
          aria-label={t("create.turnLeft")}
          onClick={() => setDir((d) => (d + 7) % 8)}
        >
          ↶
        </button>
        <button
          type="button"
          className={`${shared.turn} ${styles.turnRight}`}
          aria-label={t("create.turnRight")}
          onClick={() => setDir((d) => (d + 1) % 8)}
        >
          ↷
        </button>
        <div className={styles.dirs} aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((d) => (
            <i key={d} data-on={d === dir || undefined} />
          ))}
        </div>
        <div className={styles.className}>{label}</div>
      </div>

      <section className={styles.right}>
        <div className={`${shared.card} ${styles.classCard}`}>
          <Portrait
            className={styles.bust}
            src={services.assets.classPortrait(classId, sex)}
            initial=""
          />
          <div className={styles.classHead}>
            <div className={styles.classTitle}>{label}</div>
            <span className={styles.origin}>
              {t(
                isModernClass(classId)
                  ? "create.origin.demonis"
                  : "create.origin.dofus",
              )}
            </span>
          </div>
          <div className={styles.role}>{info?.role}</div>
          <p className={styles.desc}>{info?.description}</p>
          {classSpells.length > 0 && (
            <details className={styles.desc} data-testid="create-spells">
              <summary>{t("create.spells", { n: classSpells.length })}</summary>
              <p>{classSpells.join(" · ")}</p>
            </details>
          )}
          <div className={styles.difficulty}>
            {t("create.difficulty")}
            {[1, 2, 3].map((n) => (
              <i
                key={n}
                data-on={
                  (info !== undefined && n <= info.difficulty) || undefined
                }
              />
            ))}
          </div>
        </div>
        <div className={`${shared.card} ${styles.colors}`}>
          <h2 className={shared.cardTitle}>{t("create.colors")}</h2>
          {PALETTES.map((palette, zone) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: las tres zonas de color son fijas
            <div key={zone} className={styles.colorRow}>
              <span>{t("create.color", { n: zone + 1 })}</span>
              {/* biome-ignore lint/a11y/useSemanticElements: muestras de color, sin formulario */}
              <div
                className={styles.swatches}
                role="group"
                aria-label={t("create.color", { n: zone + 1 })}
              >
                <button
                  type="button"
                  className={styles.original}
                  aria-label={t("create.colorOriginal")}
                  aria-pressed={colors[zone] === null}
                  onClick={() => setColor(zone, null)}
                />
                {palette.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={hexColor(color)}
                    aria-pressed={colors[zone] === color}
                    style={{ background: hexColor(color) }}
                    onClick={() => setColor(zone, color)}
                  />
                ))}
              </div>
              <button
                type="button"
                className={styles.reset}
                aria-label={t("create.colorReset", { n: zone + 1 })}
                onClick={() => setColor(zone, null)}
              >
                ↺
              </button>
            </div>
          ))}
          <p className={styles.note}>{t("create.colorNote")}</p>
        </div>
      </section>

      <form className={shared.foot} noValidate onSubmit={submit}>
        <Button className={shared.secondary} onClick={onDone}>
          {t("create.back")}
        </Button>
        <TextField
          appearance="large"
          className={styles.name}
          label={t("create.name")}
          value={name}
          maxLength={NAME_MAX}
          autoComplete="off"
          spellCheck={false}
          {...(serverError !== null
            ? { error: serverError }
            : nameError !== null
              ? { error: nameError }
              : {})}
          onChange={(e) => {
            setName(e.currentTarget.value);
            setTouched(true);
            setServerError(null);
          }}
          action={
            <button
              type="button"
              className={styles.dice}
              aria-label={t("create.random")}
              onClick={() => {
                askedRandom.current = true;
                send({ type: "requestRandomName" });
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="4" />
                <circle cx="8" cy="8" r="1.6" />
                <circle cx="16" cy="8" r="1.6" />
                <circle cx="12" cy="12" r="1.6" />
                <circle cx="8" cy="16" r="1.6" />
                <circle cx="16" cy="16" r="1.6" />
              </svg>
            </button>
          }
        />
        <Button
          type="submit"
          className={shared.primary}
          disabled={!check.ok}
          loading={sending}
        >
          {t("create.submit")}
        </Button>
      </form>
    </PreGameFrame>
  );
}
