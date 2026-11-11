import {
  type CharacterListItem,
  characterLook,
  classOfGfx,
  itemTemplateOf,
  type SessionState,
  selectCharacterList,
} from "@dc/game-core";
import {
  Button,
  Dialog,
  ItemSlot,
  t,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import {
  type KeyboardEvent,
  type ReactElement,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useItemIconResolver } from "../panels/itemIcons";
import { useShell } from "../shell/ShellContext";
import { ActorPreviewCanvas } from "./ActorPreviewCanvas";
import { CharacterCreateScreen } from "./CharacterCreateScreen";
import styles from "./CharacterSelectScreen.module.css";
import { className } from "./classes";
import { DeleteDialog } from "./DeleteDialog";
import { PreGameFrame } from "./PreGameFrame";
import shared from "./preGame.module.css";
import { SafeImage } from "./SafeImage";

/** Máximo de personajes por cuenta (`GameClient.java:1934`). */
export const MAX_CHARACTERS = 5;

const selectState = (s: SessionState | null): SessionState | null => s;

function CharacterSlot({
  item,
  selected,
  classLabel,
  onSelect,
  onPlay,
}: {
  item: CharacterListItem;
  selected: boolean;
  classLabel: string;
  onSelect: () => void;
  onPlay: () => void;
}): ReactElement {
  const { actorLang } = useShell();
  const look = useMemo(() => characterLook(item, actorLang), [item, actorLang]);
  const label = t(item.dead ? "characters.slotDead" : "characters.slot", {
    name: item.name,
    class: classLabel,
    level: item.level,
  });
  return (
    // biome-ignore lint/a11y/useSemanticElements: ranura con el muñeco; el papel de radio va en ARIA
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      tabIndex={selected ? 0 : -1}
      data-character-id={item.id}
      data-dead={item.dead || undefined}
      className={styles.slot}
      onClick={onSelect}
      onDoubleClick={onPlay}
    >
      <div className={styles.badges}>
        {item.merchant && (
          <span className={styles.badge}>{t("characters.merchant")}</span>
        )}
        {item.dead && (
          <span className={`${styles.badge} ${styles.badgeDead}`}>
            {t("characters.dead")}
          </span>
        )}
      </div>
      <div className={styles.stand}>
        <ActorPreviewCanvas look={look} className={styles.preview} />
      </div>
      <div className={styles.name}>{item.name}</div>
      <div className={styles.level}>
        {t("characters.level", { level: item.level })}
      </div>
      <div className={styles.class}>{classLabel}</div>
    </button>
  );
}

/** Retrato redondo del servidor; sin arte, su inicial. */
function ServerBadge({
  src,
  name,
}: {
  src: string;
  name: string;
}): ReactElement {
  return (
    <SafeImage
      src={src}
      fallback={
        <i className={styles.serverInitial} aria-hidden="true">
          {name.slice(0, 1)}
        </i>
      }
    />
  );
}

/** Personajes de la cuenta (maqueta v6): cinco ranuras, borrado, creación y «Jugar». */
export function CharacterSelectScreen(): ReactElement {
  const services = useShell();
  const send = useActiveSessionDo();
  const state = useActiveSession(selectState);
  const account = state?.account ?? null;
  const characters = account?.characters ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: deriva de la lista de ALK
  const list = useMemo(
    () => (state === null ? [] : selectCharacterList(state)),
    [characters],
  );
  const [selected, setSelected] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<CharacterListItem | null>(null);
  // Sprint 52 (H51): «Reiniciar» de un personaje muerto del modo heroico (`AR`).
  const [resetting, setResetting] = useState<CharacterListItem | null>(null);
  // Regalos (`Ag`): la ventana se abre al llegar y se puede reabrir mientras queden.
  const [giftsOpen, setGiftsOpen] = useState(true);
  const giftIcon = useItemIconResolver(
    services.lang,
    services.assets.baseUrl ?? "/assets/",
  );
  const rowRef = useRef<HTMLDivElement>(null);
  const loading = characters === null;

  const current = list.find((c) => c.id === selected) ?? list[0] ?? null;
  // La selección sigue al primero si el elegido desaparece (borrado o lista nueva).
  useEffect(() => {
    if (current !== null && current.id !== selected) setSelected(current.id);
  }, [current, selected]);

  const classLabel = (item: CharacterListItem): string => {
    const cls = classOfGfx(item.gfx);
    return (
      (cls === null ? null : className(services.lang, cls.classId)) ??
      t("characters.unknownClass")
    );
  };

  const play = (item: CharacterListItem | null): void => {
    if (item === null || item.dead) return;
    send({ type: "selectCharacter", characterId: item.id });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const index = list.findIndex((c) => c.id === current?.id);
    if (
      event.key === "Enter" &&
      (event.target as HTMLElement).getAttribute("role") === "radio"
    ) {
      event.preventDefault();
      play(current);
      return;
    }
    const delta =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (delta === 0 || index < 0) return;
    event.preventDefault();
    const next = list[Math.max(0, Math.min(list.length - 1, index + delta))];
    if (next === undefined) return;
    setSelected(next.id);
    requestAnimationFrame(() =>
      rowRef.current
        ?.querySelector<HTMLElement>(`[data-character-id="${next.id}"]`)
        ?.focus(),
    );
  };

  if (creating) {
    return <CharacterCreateScreen onDone={() => setCreating(false)} />;
  }

  const serverId = account?.selectedServerId ?? 2;
  const serverName =
    services.serverOverrides[serverId]?.name ??
    `${t("characters.server")} ${serverId}`;
  const free = Math.max(0, MAX_CHARACTERS - list.length);

  return (
    <PreGameFrame
      title={t("characters.title")}
      state={loading ? "loading" : list.length === 0 ? "empty" : "ready"}
    >
      <div className={styles.top}>
        <div className={styles.server}>
          <ServerBadge
            src={services.assets.serverArt(serverId)}
            name={serverName}
          />
          <b>{serverName}</b>
          <span>{t("characters.server")}</span>
        </div>
        <div className={styles.count}>
          {loading
            ? t("characters.loadingCount")
            : t("characters.count", { count: list.length })}
        </div>
      </div>

      <div
        ref={rowRef}
        className={styles.row}
        role="radiogroup"
        aria-label={t("characters.title")}
        onKeyDown={onKeyDown}
      >
        {loading
          ? [0, 1, 2].map((i) => (
              <div
                key={i}
                className={`${styles.slot} ${styles.skeleton}`}
                aria-hidden="true"
              >
                <i className={styles.skelBody} />
                <i className={styles.skelName} />
                <i className={styles.skelLevel} />
                <i className={styles.skelClass} />
              </div>
            ))
          : [
              ...list.map((item) => (
                <CharacterSlot
                  key={item.id}
                  item={item}
                  selected={item.id === current?.id}
                  classLabel={classLabel(item)}
                  onSelect={() => setSelected(item.id)}
                  onPlay={() => play(item)}
                />
              )),
              ...Array.from({ length: free }, (_, i) => (
                <button
                  // biome-ignore lint/suspicious/noArrayIndexKey: ranuras libres sin identidad
                  key={`free-${i}`}
                  type="button"
                  className={`${styles.slot} ${styles.free}`}
                  data-highlight={(list.length === 0 && i === 0) || undefined}
                  onClick={() => setCreating(true)}
                >
                  <span className={styles.plus} aria-hidden="true">
                    +
                  </span>
                  <b>{t("characters.create")}</b>
                </button>
              )),
            ]}
      </div>

      {account?.gifts != null && current !== null && (
        <>
          {/* Sprint 53 (E8): ventana propia como el `Gifts` del Flash; en el flujo normal las
              fichas absolutas tapaban la lista. */}
          <Dialog
            open={giftsOpen}
            onCancel={() => setGiftsOpen(false)}
            onConfirm={() => setGiftsOpen(false)}
            title={account.gifts.title || t("characters.gifts.title")}
            description={
              account.gifts.text === "" ? undefined : account.gifts.text
            }
            confirmLabel={t("characters.gifts.close")}
            hideConfirm
            cancelLabel={t("characters.gifts.close")}
            width={520}
          >
            <ul className={styles.giftList}>
              {account.gifts.items.map((gift, i) => {
                const name = itemTemplateOf(services.lang, gift.templateId)?.n;
                const icon = giftIcon(gift.templateId);
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: un mismo objeto puede repetirse
                  <li key={`${gift.templateId}-${i}`}>
                    <ItemSlot
                      size="s"
                      item={{
                        icon: icon ?? "",
                        marker: "?",
                        quantity: gift.quantity,
                      }}
                      disabled
                    />
                    <span className={styles.giftName}>
                      {typeof name === "string" && name !== ""
                        ? name
                        : t("characters.gifts.item", { id: gift.templateId })}
                      {gift.quantity > 1 ? ` ×${gift.quantity}` : ""}
                    </span>
                    <Button
                      size="s"
                      onClick={() =>
                        send({
                          type: "attributeGift",
                          templateId: gift.templateId,
                          characterId: current.id,
                        })
                      }
                    >
                      {t("characters.gifts.give", { name: current.name })}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </Dialog>
        </>
      )}

      {account?.lastSelectError === true && (
        <div className={styles.error} role="alert">
          {t("characters.selectError")}
        </div>
      )}

      <div className={shared.foot}>
        <Button
          className={shared.secondary}
          onClick={() => send({ type: "disconnect" })}
        >
          {t("characters.changeServer")}
        </Button>
        {account?.gifts != null && (
          <Button
            className={shared.secondary}
            data-testid="character-gifts"
            onClick={() => setGiftsOpen(true)}
          >
            {t("characters.gifts.open")}
          </Button>
        )}
        <div className={shared.hint}>{t("characters.hint")}</div>
        <Button
          variant="danger"
          className={shared.danger}
          disabled={current === null}
          onClick={() => setDeleting(current)}
        >
          {t("characters.delete")}
        </Button>
        {current?.dead === true && (
          <Button
            className={shared.secondary}
            data-testid="character-reset"
            onClick={() => setResetting(current)}
          >
            {t("characters.reset")}
          </Button>
        )}
        <Button
          className={shared.primary}
          disabled={current === null || current.dead}
          onClick={() => play(current)}
        >
          {t("characters.play")}
        </Button>
      </div>

      <Dialog
        open={resetting !== null}
        title={t("characters.reset")}
        description={t("characters.resetQuestion")}
        confirmLabel={t("characters.reset")}
        tone="danger"
        onCancel={() => setResetting(null)}
        onConfirm={() => {
          if (resetting !== null) {
            send({ type: "resetCharacter", characterId: resetting.id });
          }
          setResetting(null);
        }}
      />

      {deleting !== null && (
        <DeleteDialog
          item={deleting}
          classLabel={classLabel(deleting)}
          question={account?.secretQuestion ?? null}
          onClose={() => setDeleting(null)}
        />
      )}
    </PreGameFrame>
  );
}
