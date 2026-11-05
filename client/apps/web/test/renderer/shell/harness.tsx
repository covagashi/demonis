import {
  type AccountState,
  createAccountState,
  createActorLang,
  createInitialState,
  type Intent,
  type IntentResult,
  type Session,
  type SessionState,
} from "@dc/game-core";
import type { SessionSource } from "@dc/ui";
import { act, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { vi } from "vitest";

import { AppShell } from "../../../src/renderer/shell/AppShell";
import type { ShellServices } from "../../../src/renderer/shell/ShellContext";

/** Fuente de sesión de prueba: un estado que el test cambia y una `do` espía. */
export interface FakeSource extends SessionSource {
  set(state: SessionState): void;
  intents: Intent[];
}

export function fakeSource(initial: SessionState): FakeSource {
  let state = initial;
  const listeners = new Set<() => void>();
  const intents: Intent[] = [];
  const session = {
    id: initial.sessionId,
    getState: () => state,
    subscribe: () => () => {},
    do: (intent: Intent): IntentResult => {
      intents.push(intent);
      return { ok: true };
    },
    dispose: () => {},
  } as unknown as Session;
  return {
    intents,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    activeState: () => state,
    active: () => session,
    set(next) {
      state = next;
      for (const l of [...listeners]) l();
    },
  };
}

export function stateWith(
  phase: SessionState["phase"],
  account: Partial<AccountState> | null = {},
  extra: Partial<SessionState> = {},
): SessionState {
  const base = createInitialState("main");
  return {
    ...base,
    phase,
    account:
      account === null
        ? null
        : {
            ...createAccountState("dctest1", "es", {
              serverId: null,
              characterId: null,
            }),
            ...account,
          },
    ...extra,
  };
}

export function fakeServices(
  overrides: Partial<ShellServices> = {},
): ShellServices {
  return {
    version: "0.15.0",
    lang: {
      servers: {
        SR: {
          "2": { n: "Demonis", d: "" },
          "601": { n: "Eratz", d: "Bandido de Cania." },
        },
      },
    },
    assets: {
      loginSlides: [],
      serverArt: (id) => `art/${id}.webp`,
      classPortrait: (id, sex) => `classes/${id}${sex === 1 ? "f" : ""}.webp`,
    },
    actorLang: createActorLang({}),
    mountPreview: vi.fn(() => ({
      update: vi.fn(),
      setDirection: vi.fn(),
      destroy: vi.fn(),
    })),
    serverOverrides: {
      2: { name: "Pippop", description: "Servidor de pruebas." },
    },
    loginEndpoint: "127.0.0.1:1135",
    web: { register: null, recover: null, support: null },
    register: null,
    loadLoginSettings: vi.fn(async () => ({ rememberedAccount: null })),
    saveLoginSettings: vi.fn(),
    openExternal: vi.fn(),
    ...overrides,
  };
}

export async function renderShell(
  source: FakeSource,
  services: ShellServices = fakeServices(),
  world: ReactElement = <div data-testid="world" />,
  hud: {
    hudLeft?: ReactElement;
    hudBottom?: ReactElement;
    hudWindows?: ReactElement;
  } = {},
) {
  const result = render(
    <AppShell
      source={source}
      services={services}
      world={world}
      fixedScale
      {...hud}
    />,
  );
  // Deja resolver la carga de ajustes del login.
  await act(async () => {});
  return result;
}
