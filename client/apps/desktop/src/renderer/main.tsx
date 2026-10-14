import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App";
import "./app.css";
import { createElectronTransport } from "./net/electronTransport";
import { bootReplaySession, parseBootQuery } from "./session/boot";
import { loadLang } from "./session/lang";
import { createSessionRegistry } from "./session/registry";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("missing #root element");
}
const root = rootElement;

const version = window.dc?.version ?? "desconocida";
const boot = parseBootQuery(window.location.search);
const registry = createSessionRegistry();
const assetsBaseUrl = window.dc?.assetsBaseUrl ?? "dca://assets/";

async function start(): Promise<void> {
  // El lang (nombres, accesorios, monturas) antes de abrir la sesión (sprint 13, T6).
  const lang = await loadLang(assetsBaseUrl);

  // Sin pantallas de login hasta el sprint 15: solo el modo réplica abre una sesión.
  const replaySession = bootReplaySession(
    boot,
    createElectronTransport(),
    lang,
  );
  if (replaySession !== null) registry.add(replaySession);

  createRoot(root).render(
    <StrictMode>
      <App
        registry={registry}
        version={version}
        assetsBaseUrl={assetsBaseUrl}
        lang={lang}
        showPerf={import.meta.env.DEV || boot.perf}
      />
    </StrictMode>,
  );
}

void start();
