/**
 * Catálogo del sistema de diseño (sprint 15, T4). El Provider global (tokens, base, escala 1 y
 * WindowManager) está en .ladle/components.tsx, que es donde Ladle lo busca.
 * @type {import("@ladle/react").UserConfig}
 */
export default {
  stories: "src/**/*.stories.tsx",
  defaultStory: "componentes--button--variants",
  outDir: "build",
  port: 61000,
  previewPort: 61001,
  addons: {
    a11y: { enabled: true },
    action: { enabled: false },
    control: { enabled: false },
    ladle: { enabled: true },
    mode: { enabled: true },
    rtl: { enabled: false },
    source: { enabled: true },
    theme: { enabled: false, defaultState: "light" },
    width: { enabled: false },
    msw: { enabled: false },
  },
};
