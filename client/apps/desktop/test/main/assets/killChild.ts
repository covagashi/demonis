/**
 * Proceso hijo de `kill mid download keeps current version`: descarga hasta que el test lo mata
 * con SIGKILL. Argumentos: <dir del almacén> <url base>. Imprime `PROGRESS <n>` por cada fichero.
 */
import { createAssetStore } from "../../../src/main/assets/AssetStore";
import { createDownloader } from "../../../src/main/assets/Downloader";

const [dir, baseUrl] = process.argv.slice(2);
if (dir === undefined || baseUrl === undefined)
  throw new Error("faltan argumentos");

const downloader = createDownloader({
  store: createAssetStore({ dir }),
  baseUrl,
  appVersion: "1.0.0",
  freeBytes: async () => Number.MAX_SAFE_INTEGER,
  progressIntervalMs: 0,
});
downloader.onProgress((status) => {
  if (status.state === "downloading") {
    process.stdout.write(`PROGRESS ${status.progress.doneFiles}\n`);
  }
});
void downloader.start().then(() => {
  process.stdout.write("DONE\n");
});
