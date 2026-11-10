/**
 * Panel Oficios con la sesión activa (sprint 21, T8). `@dc/ui` es presentacional; aquí se leen los
 * selectores de `@dc/game-core` (`selectJobsOverview`, `selectJobDetail`) y «Guardar» despacha la
 * intención `setJobOptions` (`JO`). Cambiar de héroe cambia los datos del panel abierto.
 */

import {
  type LangData,
  type SessionState,
  selectJobDetail,
  selectJobsOverview,
} from "@dc/game-core";
import { type JobOptionsValue, JobsPanel, t, useActiveSessionDo } from "@dc/ui";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { JobItemIcon, JobMedallion } from "./jobIcons";
import { setPanelOpen } from "./panelStore";

type Notice = { kind: "info" | "error"; text: string };

export function JobsHost({
  state,
  lang,
  assetsBaseUrl,
}: {
  state: SessionState;
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement {
  const send = useActiveSessionDo();
  const overview = useMemo(
    () => selectJobsOverview(state, lang),
    [state, lang],
  );
  const detailOf = useCallback(
    (jobId: number) => selectJobDetail(state, lang, jobId),
    [state, lang],
  );
  const [notice, setNotice] = useState<Notice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  const save = (value: JobOptionsValue): void => {
    const result = send({ type: "setJobOptions", ...value });
    if (timer.current !== null) clearTimeout(timer.current);
    setNotice(
      result.ok
        ? { kind: "info", text: t("panels.jobs.options.saved") }
        : { kind: "error", text: t("panels.jobs.options.refused") },
    );
    timer.current = setTimeout(() => setNotice(null), 4000);
  };
  return (
    <JobsPanel
      overview={overview}
      detailOf={detailOf}
      renderMedallion={(gfx) => (
        <JobMedallion baseUrl={assetsBaseUrl} gfx={gfx} />
      )}
      renderItemIcon={(itemId, size) => (
        <JobItemIcon
          baseUrl={assetsBaseUrl}
          lang={lang}
          itemId={itemId}
          size={size}
        />
      )}
      inFight={state.fight != null}
      notice={notice}
      publicMode={{
        enabled: state.world.publicMode,
        onToggle: (enabled) => void send({ type: "setPublicMode", enabled }),
      }}
      onSaveOptions={save}
      onClose={() => setPanelOpen("jobs", false)}
    />
  );
}
