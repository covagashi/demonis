import { startUiScale } from "@dc/ui";
import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";

import shell from "../shell/AppShell.module.css";
import { AssetsGate, needsAssetsScreen } from "./AssetsGate";
import type { AssetsSource, UpdatesSource } from "./source";

export interface RunGateOptions {
  source: AssetsSource | null;
  updates: UpdatesSource | null;
  speedOverride?: number | null;
}

function Stage(props: {
  source: AssetsSource;
  updates: UpdatesSource | null;
  speedOverride: number | null | undefined;
  onDone: () => void;
}) {
  useEffect(() => startUiScale(window), []);
  return (
    <div className={shell.viewport}>
      <div className={shell.stage} data-stage="">
        <AssetsGate
          source={props.source}
          updates={props.updates}
          speedOverride={props.speedOverride}
          onDone={props.onDone}
        />
      </div>
    </div>
  );
}

/**
 * Pantalla de recursos antes de arrancar la app (sprint 31, T7). Vuelve al instante si no hay puente
 * de recursos o ya hay una versión instalada; si no, enseña la descarga y vuelve cuando termina.
 */
export async function runAssetsGate(
  rootElement: HTMLElement,
  { source, updates, speedOverride }: RunGateOptions,
): Promise<void> {
  if (source === null) return;
  const first = await source.status().catch(() => null);
  if (first === null || !needsAssetsScreen(first)) return;
  const root = createRoot(rootElement);
  await new Promise<void>((resolve) => {
    root.render(
      <StrictMode>
        <Stage
          source={source}
          updates={updates}
          speedOverride={speedOverride}
          onDone={resolve}
        />
      </StrictMode>,
    );
  });
  root.unmount();
}
