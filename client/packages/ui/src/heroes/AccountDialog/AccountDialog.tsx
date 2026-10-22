import { CHARACTER_ID_RE } from "@dc/game-core";
import { type ReactElement, useEffect, useState } from "react";

import { Checkbox } from "../../components/Checkbox";
import { Dialog } from "../../components/Dialog";
import { Select } from "../../components/Select";
import { TextField } from "../../components/TextField";
import { t } from "../../i18n";
import styles from "./AccountDialog.module.css";

export interface AccountServer {
  id: number;
  name: string;
}

/** Valores de una cuenta ya guardada (modo edición). La contraseña nunca viaja aquí. */
export interface AccountInitial {
  label: string;
  account: string;
  /** La contraseña está guardada cifrada (`secrets`). */
  remember: boolean;
  serverId?: number | undefined;
  characterId?: string | undefined;
}

export interface AccountSubmit {
  /** Nombre visible (≤ 80); si se deja vacío, la cuenta. */
  label: string;
  account: string;
  /** `null`: no hay contraseña nueva (conservar la guardada o pedirla al conectar). */
  password: string | null;
  remember: boolean;
  serverId: number | null;
  characterId: string | null;
}

export interface AccountDialogProps {
  open: boolean;
  /** Sin `initial` es una cuenta nueva («Añadir»); con él, edición («Guardar»). */
  initial?: AccountInitial | undefined;
  /** `window.dc.secrets` responde algo distinto de `unavailable`. */
  secretsAvailable: boolean;
  /** Servidores conocidos de la principal. */
  servers: readonly AccountServer[];
  onCancel: () => void;
  onSubmit: (value: AccountSubmit) => void;
}

const LABEL_MAX = 80;
const ACCOUNT_MAX = 64;

/**
 * `Dialog` de cuenta de Héroes (sprint 19, T9): nombre visible, cuenta, contraseña, recordarla en
 * este equipo, servidor y personaje opcionales. Al editar, la contraseña nunca se muestra y
 * dejarla vacía conserva la guardada (`password: null`). Sin `secrets` (`secretsAvailable:
 * false`) no se puede recordar. Presentacional: el host guarda con `secrets` y `heroes.roster`.
 */
export function AccountDialog({
  open,
  initial,
  secretsAvailable,
  servers,
  onCancel,
  onSubmit,
}: AccountDialogProps): ReactElement {
  const editing = initial !== undefined;
  const [label, setLabel] = useState("");
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [serverId, setServerId] = useState("");
  const [characterId, setCharacterId] = useState("");
  const [tried, setTried] = useState(false);

  // Cada apertura parte de los valores guardados.
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo al abrir
  useEffect(() => {
    if (!open) return;
    setLabel(initial?.label ?? "");
    setAccount(initial?.account ?? "");
    setPassword("");
    setRemember(secretsAvailable && (initial?.remember ?? true));
    setServerId(
      initial?.serverId === undefined ? "" : String(initial.serverId),
    );
    setCharacterId(initial?.characterId ?? "");
    setTried(false);
  }, [open]);

  const rememberChecked = secretsAvailable && remember;
  const accountError = account.trim() === "";
  const passwordError = !editing && rememberChecked && password === "";
  const characterError =
    characterId.trim() !== "" && !CHARACTER_ID_RE.test(characterId.trim());

  const submit = (): void => {
    setTried(true);
    if (accountError || passwordError || characterError) return;
    const trimmedAccount = account.trim();
    onSubmit({
      label: label.trim().slice(0, LABEL_MAX) || trimmedAccount,
      account: trimmedAccount,
      password: password === "" ? null : password,
      remember: rememberChecked,
      serverId: serverId === "" ? null : Number(serverId),
      characterId: characterId.trim() === "" ? null : characterId.trim(),
    });
  };

  return (
    <Dialog
      open={open}
      onCancel={onCancel}
      onConfirm={submit}
      title={t(
        editing ? "heroes.account.titleEdit" : "heroes.account.titleAdd",
      )}
      confirmLabel={t(editing ? "heroes.account.save" : "heroes.account.add")}
    >
      <form
        className={styles.form}
        data-heroes="account"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <TextField
          label={t("heroes.account.label")}
          value={label}
          maxLength={LABEL_MAX}
          showCounter
          onChange={(event) => setLabel(event.currentTarget.value)}
        />
        <TextField
          label={t("heroes.account.account")}
          value={account}
          maxLength={ACCOUNT_MAX}
          autoComplete="off"
          spellCheck={false}
          {...(tried && accountError
            ? { error: t("heroes.account.errorAccount") }
            : {})}
          onChange={(event) => setAccount(event.currentTarget.value)}
        />
        <TextField
          label={t("heroes.account.password")}
          type="password"
          value={password}
          autoComplete="new-password"
          {...(tried && passwordError
            ? { error: t("heroes.account.errorPassword") }
            : editing
              ? { help: t("heroes.account.passwordKeep") }
              : {})}
          onChange={(event) => setPassword(event.currentTarget.value)}
        />
        <div className={styles.remember}>
          <Checkbox
            label={t("heroes.account.remember")}
            checked={rememberChecked}
            disabled={!secretsAvailable}
            onCheckedChange={setRemember}
          />
          {!secretsAvailable && (
            <p className={styles.note}>
              {t("heroes.account.rememberUnavailable")}
            </p>
          )}
        </div>
        <Select
          label={t("heroes.account.server")}
          value={serverId}
          options={[
            { value: "", label: t("heroes.account.serverAny") },
            ...servers.map((s) => ({ value: String(s.id), label: s.name })),
          ]}
          onValueChange={setServerId}
        />
        <TextField
          label={t("heroes.account.character")}
          value={characterId}
          inputMode="numeric"
          maxLength={10}
          autoComplete="off"
          {...(tried && characterError
            ? { error: t("heroes.account.errorCharacter") }
            : { help: t("heroes.account.characterHelp") })}
          onChange={(event) => setCharacterId(event.currentTarget.value)}
        />
        {/* Intro dentro de los campos confirma el formulario. */}
        <button type="submit" hidden tabIndex={-1} />
      </form>
    </Dialog>
  );
}
