/**
 * flash-mitm (sprint 53, T1b): pasarela TCP entre el Flash de Demonis y el game del Docker que deja
 * INYECTAR líneas del servidor al Flash para enseñar pantallas que el servidor de pruebas no
 * produce (documentos `dCK`, bienvenida `TB`, objetos de bonificación, ...). No cambia nada más.
 *
 *   node flash-mitm.mjs [--listen 25555] [--target 127.0.0.1:15555] [--control 25556] [--log fichero]
 *
 * Además pasa el login (`--login-listen 11135` hacia `127.0.0.1:1135`) y cambia el puerto del game
 * que anuncia (`AYK<ip>:15555;...`) por el de este proxy: el Flash usa el de ese paquete y no el
 * `server.ports` de su `config.json` (que solo sirve al selector avanzado).
 *   echo 'dCK61_0802081743' > /dev/tcp/127.0.0.1/25556     # inyecta al Flash, una línea por renglón
 *
 * El Flash se apunta aquí con `server.ports: [25555]` en su `config.json`. Las líneas del servidor
 * acaban en `\0`; las del cliente en `\n\0`.
 */
import { appendFileSync } from "node:fs";
import net from "node:net";

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? def : process.argv[i + 1];
};
const LISTEN = Number(arg("listen", "25555"));
const [THOST, TPORT] = arg("target", "127.0.0.1:15555").split(":");
const CONTROL = Number(arg("control", "25556"));
const LOG = arg("log", null);
const log = (s) => {
  if (LOG) appendFileSync(LOG, `${s}\n`);
};

let flash = null;

net
  .createServer((cli) => {
    flash = cli;
    const srv = net.connect(Number(TPORT), THOST);
    cli.on("data", (d) => {
      for (const l of d.toString("utf8").split("\0"))
        if (l.trim()) log(`> ${l.trim()}`);
      srv.write(d);
    });
    srv.on("data", (d) => {
      for (const l of d.toString("utf8").split("\0"))
        if (l.trim()) log(`< ${l.trim()}`);
      cli.write(d);
    });
    const end = () => {
      cli.destroy();
      srv.destroy();
    };
    cli.on("close", end);
    srv.on("close", end);
    cli.on("error", end);
    srv.on("error", end);
  })
  .listen(LISTEN, "127.0.0.1", () =>
    console.log(`mitm ${LISTEN} -> ${THOST}:${TPORT}`),
  );

const LOGIN_LISTEN = Number(arg("login-listen", "11135"));
const [LHOST, LPORT] = arg("login-target", "127.0.0.1:1135").split(":");
net
  .createServer((cli) => {
    const srv = net.connect(Number(LPORT), LHOST);
    cli.on("data", (d) => srv.write(d));
    srv.on("data", (d) => {
      const text = d
        .toString("utf8")
        .replace(new RegExp(`(AYK[^;\\0]*):${TPORT}`, "g"), `$1:${LISTEN}`);
      cli.write(Buffer.from(text, "utf8"));
    });
    const end = () => {
      cli.destroy();
      srv.destroy();
    };
    cli.on("close", end);
    srv.on("close", end);
    cli.on("error", end);
    srv.on("error", end);
  })
  .listen(LOGIN_LISTEN, "127.0.0.1");

net
  .createServer((c) => {
    let buf = "";
    c.on("data", (d) => {
      buf += d.toString("utf8");
    });
    c.on("end", () => {
      let n = 0;
      for (const line of buf.split("\n")) {
        if (!line.trim() || !flash || flash.destroyed) continue;
        flash.write(Buffer.from(`${line}\0`, "utf8"));
        log(`* ${line}`);
        n++;
      }
      console.log(`inyectadas ${n}`);
    });
  })
  .listen(CONTROL, "127.0.0.1");
