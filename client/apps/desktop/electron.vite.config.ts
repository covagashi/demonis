import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";

import { devCspPlugin } from "./electron.vite.csp";

export default defineConfig({
  main: {},
  preload: {
    build: {
      rollupOptions: {
        output: {
          format: "cjs",
          entryFileNames: "[name].cjs",
        },
      },
    },
  },
  renderer: {
    plugins: [react(), devCspPlugin()],
  },
});
