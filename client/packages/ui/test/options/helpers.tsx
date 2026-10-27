import { createFakeClock } from "@dc/game-core";
import { act, render } from "@testing-library/react";
import type { ReactElement } from "react";

import { memoryStore, WindowManager } from "../../src/components/Window";
import {
  createSettingsStore,
  installSettingsStore,
  type SettingsBridge,
  type SettingsStore,
} from "../../src/index";
import {
  OptionsWindow,
  type OptionsWindowProps,
} from "../../src/panels/options";

/** Almacén de ajustes cargado sobre un puente en memoria (o con lectura corrupta). */
export async function loadedStore(
  options: { corrupt?: boolean } = {},
): Promise<SettingsStore> {
  const bridge: SettingsBridge = {
    store: {
      get: async <T,>(): Promise<T | undefined> => {
        if (options.corrupt) throw new Error("corrupt");
        return undefined;
      },
      set: async () => undefined,
    },
  };
  const store = createSettingsStore(bridge, createFakeClock());
  await store.load();
  act(() => installSettingsStore(store));
  return store;
}

export function renderOptions(props: Partial<OptionsWindowProps> = {}) {
  const ui: ReactElement = (
    <WindowManager store={memoryStore()}>
      <OptionsWindow onClose={() => undefined} {...props} />
    </WindowManager>
  );
  return render(ui);
}
