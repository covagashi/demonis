import { parseArgs } from "node:util";
import { diff } from "./diff";
import { publish } from "./publish";
import { findPackages, scanPackage } from "./scan";
import { parseFailRule, startServer } from "./serve";

const USAGE = `Uso:
  release publish --out <dir> [--assets assets-out] [--app apps/desktop/dist] [--channel stable] [--min-app 0.0.0]
  release diff --from <manifest> --to <manifest> [--assets <dir>]
  release scan-package (--dir <carpeta> | --all [--dist apps/desktop/dist])
  release serve --dir <dir> [--port 8080] [--fail <patrón>:<n>[:500|cut]]... [--slow <ms>]`;

function need(value: string | undefined, name: string): string {
  if (!value) throw new Error(`falta --${name}\n${USAGE}`);
  return value;
}

async function main(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  const { values } = parseArgs({
    args: rest,
    allowPositionals: false,
    options: {
      assets: { type: "string" },
      app: { type: "string" },
      out: { type: "string" },
      channel: { type: "string" },
      "min-app": { type: "string" },
      from: { type: "string" },
      to: { type: "string" },
      dir: { type: "string" },
      port: { type: "string" },
      fail: { type: "string", multiple: true },
      slow: { type: "string" },
      all: { type: "boolean" },
      dist: { type: "string" },
    },
  });
  switch (command) {
    case "publish": {
      const result = await publish({
        assets: values.assets ?? "assets-out",
        app: values.app ?? "apps/desktop/dist",
        out: need(values.out, "out"),
        channel: values.channel ?? "stable",
        minApp: values["min-app"] ?? "0.0.0",
        log: (line) => console.log(line),
      });
      console.log(`versión de assets ${result.manifestVersion}`);
      return;
    }
    case "diff": {
      const result = await diff({
        from: need(values.from, "from"),
        to: need(values.to, "to"),
        ...(values.assets ? { assets: values.assets } : {}),
      });
      for (const p of result.added) console.log(`+ ${p}`);
      for (const p of result.changed) console.log(`~ ${p}`);
      for (const p of result.removed) console.log(`- ${p}`);
      console.log(
        `${result.added.length} nuevas, ${result.changed.length} cambiadas, ${result.removed.length} borradas; ` +
          `${result.objectsToDownload} objetos, ${result.bytesToDownload} bytes a descargar`,
      );
      return;
    }
    case "serve": {
      const server = await startServer({
        dir: need(values.dir, "dir"),
        port: Number.parseInt(values.port ?? "8080", 10),
        fail: (values.fail ?? []).map(parseFailRule),
        ...(values.slow ? { slow: Number.parseInt(values.slow, 10) } : {}),
      });
      console.log(
        `sirviendo ${values.dir} en ${server.url} (estadísticas en /_stats)`,
      );
      return;
    }
    case "scan-package": {
      const dirs = values.all
        ? await findPackages(values.dist ?? "apps/desktop/dist")
        : [need(values.dir, "dir")];
      if (dirs.length === 0)
        throw new Error("no hay paquetes desempaquetados en dist/");
      let failed = false;
      for (const dir of dirs) {
        const result = await scanPackage(dir);
        console.log(`${dir}: ${result.asar}`);
        for (const v of result.violations) console.log(`  PROHIBIDO ${v}`);
        if (result.violations.length > 0) failed = true;
        else console.log(`OK ${result.files} ficheros, ${result.bytes} bytes`);
      }
      if (failed) throw new Error("el paquete contiene ficheros prohibidos");
      return;
    }
    default:
      throw new Error(USAGE);
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
