// Genera docs/decisions.md a partir de la tabla "Preguntas abiertas" de cada sprint.
// La fuente son las tablas de los sprints: una fila nueva o cambiada se escribe allí y después se
// regenera; decisions.md no se edita a mano (se perdería en la siguiente regeneración).
// Uso: node sprints/_decisiones.cjs .            reescribe docs/decisions.md
//      node sprints/_decisiones.cjs . --check    sale con código 1 si decisions.md no coincide
const fs = require("fs");
const root = process.argv[2];
const dir = root + "/sprints";
const files = fs.readdirSync(dir).filter((f) => /^sprint-\d+/.test(f)).sort();
const hi = [], lo = [], res = [], signed = [];
const PIPE = String.fromCharCode(124);
const BS = String.fromCharCode(92);
function splitRow(line) {
  const cells = [];
  let cur = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === PIPE && line[i - 1] !== BS) { cells.push(cur.trim()); cur = ""; } else cur += ch;
  }
  cells.push(cur.trim());
  return cells.slice(1, -1);
}
for (const f of files) {
  const s = fs.readFileSync(dir + "/" + f, "utf8");
  const a = s.indexOf("## Preguntas abiertas");
  if (a < 0) continue;
  const b = s.indexOf("\n## ", a + 5);
  const sec = s.slice(a, b < 0 ? undefined : b);
  for (const line of sec.split("\n")) {
    if (!/^\| \d+ \| /.test(line)) continue;
    const c = splitRow(line);
    const row = { sprint: f.match(/sprint-(\d+)/)[1], num: c[0], q: c[1], imp: c[2] || "", opt: c.slice(3).join(" / ") };
    if (/Firmada/.test(row.imp)) signed.push(row);
    else if (/Resuelta/.test(row.imp)) res.push(row);
    else if (/alto/i.test(row.imp)) hi.push(row);
    else lo.push(row);
  }
}
let out = "# Decisiones\n\nGenerado el 10-oct-2026 a partir de la sección \"Preguntas abiertas\" de cada sprint. Cuando el usuario firma una decisión, se anota en \"Firmadas\" con fecha y se actualiza la fila del sprint.\n\n## Pendientes de firma del usuario (impacto alto)\n\nBloquean solo las tareas que dependen de ellas; el resto del trabajo sigue.\n\n| # | Sprint | Pregunta | Impacto | Opción provisional |\n|---|---|---|---|---|\n";
hi.forEach((r, i) => (out += `| ${i + 1} | ${r.sprint} | ${r.q} | ${r.imp} | ${r.opt} |\n`));
out += "\n## Resueltas por el orquestador (coordinación entre sprints)\n\n| Sprint | Pregunta | Decisión |\n|---|---|---|\n";
res.forEach((r) => (out += `| ${r.sprint} | ${r.q} | ${r.opt} |\n`));
out += "\n## Impacto bajo (se aplica la opción provisional)\n\nNo necesitan firma. El usuario puede cambiar cualquiera anotándolo en \"Firmadas\".\n\n| Sprint | # | Pregunta | Opción provisional |\n|---|---|---|---|\n";
lo.forEach((r) => (out += `| ${r.sprint} | ${r.num} | ${r.q} | ${r.opt} |\n`));
out += "\n## Firmadas\n\n| Sprint | Pregunta | Decisión |\n|---|---|---|\n";
signed.forEach((r) => (out += `| ${r.sprint} | ${r.q} | ${r.opt} |\n`));
const target = root + "/docs/decisions.md";
// Las firmadas que no son de ningún sprint (columna «-», por ejemplo herramientas) solo viven en
// decisions.md: se conservan tal cual al regenerar.
const prev = fs.existsSync(target) ? fs.readFileSync(target, "utf8").replace(/\r\n/g, "\n") : "";
const prevSigned = prev.slice(prev.indexOf("\n## Firmadas") + 1);
for (const line of prevSigned.split("\n")) if (line.startsWith("| - | ")) out += line + "\n";
if (process.argv.includes("--check")) {
  const cur = fs.existsSync(target) ? fs.readFileSync(target, "utf8").replace(/\r\n/g, "\n") : "";
  if (cur !== out) {
    console.error("docs/decisions.md no coincide con las tablas de los sprints: edita la fila del sprint y regenera");
    process.exit(1);
  }
  console.log("docs/decisions.md al día");
  process.exit(0);
}
fs.writeFileSync(target, out);
console.log(hi.length, res.length, lo.length);
hi.forEach((r, i) => console.log(i + 1, r.sprint, r.q.slice(0, 170)));
