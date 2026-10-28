import {
  type Composition,
  type CompositionMember,
  deleteComposition,
  type HeroesPreferences,
  type HeroesRoster,
  type HeroesSnapshot,
  putComposition,
} from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Button } from "../../components/Button";
import { Collapsible } from "../../components/Collapsible";
import { Dialog } from "../../components/Dialog";
import { List } from "../../components/List";
import { TextField } from "../../components/TextField";
import { t } from "../../i18n";
import styles from "./CompositionsSection.module.css";
import {
  HeroesFlashImport,
  type HeroesFlashImportFlow,
} from "./HeroesFlashImport";

export interface CompositionsSectionProps {
  /** `heroes.roster`: de aquí salen las composiciones guardadas. */
  roster: HeroesRoster;
  /** Sesiones conectadas con personaje = miembros; `autoSwitch` actual. */
  snapshot: HeroesSnapshot;
  /** Maestro previsto y `loot` actuales. */
  preferences: HeroesPreferences;
  /** Roster nuevo ya validado con `putComposition` o `deleteComposition`; el host lo guarda. */
  onRosterChange: (next: HeroesRoster) => void;
  /** «Conectar este equipo»: el host conecta sus perfiles con el lanzador. */
  onConnectComposition: (composition: Composition) => void;
  /** Sprint 32, T5: con él sale «Importar desde el Héroes anterior». */
  importFlow?: HeroesFlashImportFlow;
  /** Sección abierta de partida. */
  defaultOpen?: boolean;
}

const ROW_HEIGHT = 64;
const MAX_VISIBLE_ROWS = 4;

/** Equipo actual: una entrada por sesión conectada con personaje, en orden de hueco. */
function currentMembers(snapshot: HeroesSnapshot): CompositionMember[] {
  const members: CompositionMember[] = [];
  for (const session of snapshot.sessions) {
    if (session.status === "disconnected" || session.character === null)
      continue;
    members.push({
      profileKey: session.profileKey,
      character: session.character.id,
      label: session.character.name,
    });
  }
  return members;
}

/**
 * «Herramientas → Equipos guardados» (sprint 19, T9), bajo las tarjetas de la pestaña Equipo:
 * lista de composiciones con «Conectar este equipo» y «Borrar» (con confirmación) y un campo para
 * guardar el equipo actual. Valida con `putComposition` (por ejemplo, la principal tiene que
 * estar incluida) y enseña su error; presentacional, no conoce el almacén ni el lanzador.
 */
export function CompositionsSection({
  roster,
  snapshot,
  preferences,
  onRosterChange,
  onConnectComposition,
  importFlow,
  defaultOpen,
}: CompositionsSectionProps): ReactElement {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Composition | null>(null);

  const save = (): void => {
    const trimmed = name.trim();
    if (trimmed === "" || trimmed.length > 60) {
      setError(t("heroes.compositions.errorName"));
      return;
    }
    const members = currentMembers(snapshot);
    const master =
      preferences.master === null
        ? null
        : (members.find(
            (m) =>
              m.profileKey === preferences.master?.profile &&
              m.character === preferences.master.character,
          ) ?? null);
    const result = putComposition(roster, {
      name: trimmed,
      members,
      master,
      loot: preferences.loot,
      autoSwitch: snapshot.autoSwitch,
    });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setName("");
    onRosterChange(result.value);
  };

  const rows = roster.compositions;
  return (
    <Collapsible
      title={t("heroes.compositions.title")}
      {...(defaultOpen === undefined ? {} : { defaultOpen })}
    >
      <div className={styles.body} data-heroes="compositions">
        <List
          ariaLabel={t("heroes.compositions.list")}
          items={rows}
          getKey={(c) => c.name}
          rowHeight={ROW_HEIGHT}
          height={
            Math.max(1, Math.min(rows.length, MAX_VISIBLE_ROWS)) * ROW_HEIGHT +
            2
          }
          selectionMode="none"
          emptyText={t("heroes.compositions.empty")}
          renderRow={(composition) => (
            <div className={styles.row}>
              <div className={styles.info}>
                <span className={styles.name}>{composition.name}</span>
                <span className={styles.count}>
                  {composition.members.length === 1
                    ? t("heroes.compositions.members1")
                    : t("heroes.compositions.members", {
                        count: composition.members.length,
                      })}
                </span>
              </div>
              <div className={styles.actions}>
                <Button
                  variant="secondary"
                  size="s"
                  onClick={() => onConnectComposition(composition)}
                >
                  {t("heroes.compositions.connect")}
                </Button>
                <Button
                  variant="secondary"
                  size="s"
                  onClick={() => setDeleting(composition)}
                >
                  {t("heroes.compositions.delete")}
                </Button>
              </div>
            </div>
          )}
        />
        <TextField
          label={t("heroes.compositions.name")}
          value={name}
          maxLength={60}
          autoComplete="off"
          {...(error === null ? {} : { error })}
          onChange={(event) => {
            setName(event.currentTarget.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") save();
          }}
        />
        <Button variant="primary" size="s" onClick={save}>
          {t("heroes.compositions.save")}
        </Button>
        {importFlow === undefined ? null : (
          <HeroesFlashImport flow={importFlow} />
        )}
      </div>
      <Dialog
        open={deleting !== null}
        tone="danger"
        title={t("heroes.compositions.deleteTitle", {
          name: deleting?.name ?? "",
        })}
        description={t("heroes.compositions.deleteDescription")}
        confirmLabel={t("heroes.compositions.delete")}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting !== null)
            onRosterChange(deleteComposition(roster, deleting.name));
          setDeleting(null);
        }}
      />
    </Collapsible>
  );
}
