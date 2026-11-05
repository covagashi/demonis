#!/usr/bin/env node
// Resumen de los logs JSON (sprint 41) para encontrar bugs sin abrir Grafana.
//
//   node tools/telemetria/resumen.mjs                 # últimas 24 h de server/logs/
//   node tools/telemetria/resumen.mjs --horas 2       # ventana más corta
//   node tools/telemetria/resumen.mjs --tipo job.     # solo informes y eventos cuyo tipo empieza así
//   node tools/telemetria/resumen.mjs --detalle job.craftRejected   # cada aparición completa
//   node tools/telemetria/resumen.mjs --dir otra/carpeta --json
//
// Agrupa: errores y avisos del servidor (logger + mensaje sin números), informes del cliente web
// (tipo + mensaje, con sesiones afectadas, versiones, navegadores y el rastro de la última vez),
// oficios (rechazos del servidor por motivo y skill, recolecciones, fabricaciones) y logins.
// Solo lee: no toca los ficheros. Ver docs/telemetria.md en la raíz del monorepo.

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : def;
};
const flag = (name) => args.includes(`--${name}`);
if (flag("help") || flag("ayuda")) {
  console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 13).join("\n"));
  process.exit(0);
}
const dir = path.resolve(opt("dir", path.join(here, "../../logs")));
const hours = Number(opt("horas", "24"));
const since = Date.now() - hours * 3600_000;
const kindFilter = opt("tipo", "");
const detail = opt("detalle", null);
const top = Number(opt("top", "25"));

const norm = (s) =>
  String(s ?? "")
    .replace(/[0-9a-f]{8,}/gi, "#")
    .replace(/\d+/g, "#")
    .replace(/\s+/g, " ")
    .slice(0, 160);

function* lines() {
  let files;
  try {
    files = readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
  } catch {
    console.error(`No hay logs en ${dir}`);
    process.exit(1);
  }
  const day = (f) => /(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(f)?.[1] ?? "";
  const minDay = new Date(since).toISOString().slice(0, 10);
  for (const f of files.sort()) {
    if (day(f) < minDay) continue;
    for (const raw of readFileSync(path.join(dir, f), "utf8").split("\n")) {
      if (raw === "") continue;
      let e;
      try {
        e = JSON.parse(raw);
      } catch {
        continue;
      }
      if (Date.parse(e.ts) < since) continue;
      e._file = f;
      yield e;
    }
  }
}

const groups = (key) => new Map();
const bump = (map, k, init, fn) => {
  let g = map.get(k);
  if (g === undefined) {
    g = init();
    map.set(k, g);
  }
  fn(g);
};

const perService = new Map();
const serverIssues = groups();
const client = groups();
const jobRejects = groups();
const harvests = new Map();
const crafts = new Map();
const logins = new Map();
const details = [];

for (const e of lines()) {
  const svcKey = `${e.service ?? "?"} ${e.level}`;
  perService.set(svcKey, (perService.get(svcKey) ?? 0) + 1);
  if (e.logger === "client.report" && e.report) {
    const r = e.report;
    if (kindFilter && !r.kind.startsWith(kindFilter)) continue;
    if (detail && r.kind === detail) details.push(e);
    bump(client, `${r.kind}|${norm(r.msg)}`, () => ({ kind: r.kind, level: r.level, msg: r.msg, n: 0, sids: new Set(), versions: new Set(), browsers: new Set(), last: null }), (g) => {
      g.n += r.count ?? 1;
      g.sids.add(r.sid);
      if (r.version) g.versions.add(r.version);
      if (r.browser) g.browsers.add(`${r.browser}/${r.os ?? "?"}`);
      g.last = r;
    });
    continue;
  }
  if (e.logger === "game.job") {
    if (kindFilter && !`job.${e.event}`.startsWith(kindFilter)) continue;
    if (detail && `job.${e.event}` === detail) details.push(e);
    if (e.event === "harvest" && e.result === "ok") harvests.set(e.result, (harvests.get(e.result) ?? 0) + 1);
    else if (e.event === "craft" && e.reason === undefined && e.result === undefined) crafts.set(e.ok ? "ok" : "failed", (crafts.get(e.ok ? "ok" : "failed") ?? 0) + (e.repeat ?? 1));
    else
      bump(jobRejects, `${e.event}|${e.reason ?? e.result}|${e.skill}`, () => ({ event: e.event, reason: e.reason ?? e.result, skill: e.skill, n: 0, players: new Set(), last: null }), (g) => {
        g.n += 1;
        if (e.player) g.players.add(e.player);
        g.last = e;
      });
    continue;
  }
  if (e.logger === "login.auth") {
    logins.set(e.result, (logins.get(e.result) ?? 0) + 1);
    continue;
  }
  if ((e.level === "ERROR" || e.level === "WARN") && !kindFilter) {
    const first = String(e.error ?? "").split("\n")[0];
    bump(serverIssues, `${e.service}|${e.level}|${e.logger}|${norm(e.msg)}|${norm(first)}`, () => ({ service: e.service, level: e.level, logger: e.logger, msg: e.msg, error: first, n: 0, players: new Set(), last: null }), (g) => {
      g.n += 1;
      if (e.player) g.players.add(e.player);
      g.last = e;
    });
  }
}

const sorted = (m) => [...m.values()].sort((a, b) => b.n - a.n).slice(0, top);
const out = [];
const say = (s = "") => out.push(s);

if (flag("json")) {
  const plain = (v) => JSON.parse(JSON.stringify(v, (_k, x) => (x instanceof Set ? [...x] : x)));
  console.log(JSON.stringify(plain({ dir, hours, perService: Object.fromEntries(perService), server: sorted(serverIssues), client: sorted(client), jobRejects: sorted(jobRejects), harvests: Object.fromEntries(harvests), crafts: Object.fromEntries(crafts), logins: Object.fromEntries(logins), details }), null, 1));
  process.exit(0);
}

say(`Logs de ${dir}, últimas ${hours} h${kindFilter ? `, tipo ${kindFilter}*` : ""}`);
say(`Líneas por servicio y nivel: ${[...perService].map(([k, v]) => `${k}=${v}`).join(", ") || "ninguna"}`);
if (logins.size) say(`Logins: ${[...logins].map(([k, v]) => `${k}=${v}`).join(", ")}`);
if (crafts.size || harvests.size) {
  say(`Oficios: fabricaciones ${[...crafts].map(([k, v]) => `${k}=${v}`).join(", ") || "0"}; recolecciones ${[...harvests].map(([k, v]) => `${k}=${v}`).join(", ") || "0"}`);
}

if (serverIssues.size) {
  say("\n== Errores y avisos del servidor ==");
  for (const g of sorted(serverIssues)) {
    say(`${String(g.n).padStart(5)}  ${g.service} ${g.level} ${g.logger}: ${g.msg.slice(0, 140)}`);
    if (g.error) say(`        ${g.error.slice(0, 160)}`);
    const l = g.last;
    say(`        última ${l.ts}${l.player ? ` (${l.player}${l.account ? `/${l.account}` : ""})` : ""}${g.players.size > 1 ? `, ${g.players.size} personajes` : ""}`);
  }
}

if (jobRejects.size) {
  say("\n== Oficios: rechazos del servidor (motivo, skill) ==");
  for (const g of sorted(jobRejects)) {
    const l = g.last;
    const extra = [l.recipe && `receta ${l.recipe}`, l.message && `«${l.message}»`, l.map && `mapa ${l.map}`].filter(Boolean).join(", ");
    say(`${String(g.n).padStart(5)}  ${g.event} ${g.reason} skill ${g.skill}: ${g.players.size} personajes; última ${l.ts}${extra ? `, ${extra}` : ""}`);
  }
}

if (client.size) {
  say("\n== Informes del cliente web ==");
  for (const g of sorted(client)) {
    const l = g.last;
    say(`${String(g.n).padStart(5)}  ${g.level} ${g.kind}: ${String(g.msg ?? "").slice(0, 140)}`);
    say(`        ${g.sids.size} pestañas; ${[...g.versions].join(" ")}; ${[...g.browsers].join(", ")}`);
    const where = [l.player && `${l.player}`, l.map != null && `mapa ${l.map}`, l.cell != null && `celda ${l.cell}`, l.phase].filter(Boolean).join(", ");
    say(`        última ${l.at}${where ? ` (${where})` : ""}${l.data ? ` ${JSON.stringify(l.data).slice(0, 200)}` : ""}`);
    if (l.stack) say(`        ${String(l.stack).split("\n").slice(0, 3).join(" | ").slice(0, 240)}`);
    if (l.breadcrumbs?.length) say(`        rastro: ${l.breadcrumbs.slice(-6).join(" > ")}`);
  }
}

if (detail) {
  say(`\n== Detalle de ${detail} (${details.length}) ==`);
  for (const e of details.slice(-top)) say(JSON.stringify(e.report ?? e));
}
if (out.length <= 3) say("\nNada que señalar en esta ventana.");
console.log(out.join("\n"));
