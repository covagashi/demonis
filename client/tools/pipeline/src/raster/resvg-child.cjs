// Proceso hijo de `rasterize` (src/raster/resvg.ts): pinta con resvg el SVG de stdin y escribe el
// PNG en stdout. Existe porque resvg-js 2.6.2 hace `panic` (aborta el proceso entero) con algunos
// filtros; aquí el panic solo mata al hijo y `rasterize` repite sin esos filtros.
const { Resvg } = require("@resvg/resvg-js");

const chunks = [];
process.stdin.on("data", (c) => chunks.push(c));
process.stdin.on("end", () => {
  const scale = Number(process.argv[2]);
  const img = new Resvg(Buffer.concat(chunks).toString("utf8"), {
    fitTo: { mode: "zoom", value: scale },
    font: { loadSystemFonts: false },
  }).render();
  process.stdout.write(img.asPng());
});
