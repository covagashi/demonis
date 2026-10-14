/// <reference types="vite/client" />
import type { DcBridge } from "../preload/api";

declare global {
  interface Window {
    /** Puente C2 expuesto por el preload (`contextBridge`). */
    dc: DcBridge;
  }
}
