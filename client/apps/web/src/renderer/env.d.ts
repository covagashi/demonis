/// <reference types="vite/client" />
import type { DcBridge } from "../contract/api";

declare global {
  interface Window {
    /** Puente C2 instalado por `src/install.ts`. */
    dc: DcBridge;
  }
}
