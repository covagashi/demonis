// Iconos del HUD de Pippop: glifos de pergamino sobre el botón naranja. Luz arriba a la izquierda.
pal({
  k: "#3b2414",
  w: "#fff4dc",
  p: "#f3dfb4",
  P: "#d9b97f",
  o: "#f0913a",
  O: "#c4651f",
  r: "#c8443a",
  b: "#5a8fd0",
  g: "#6fae4a",
  y: "#ffd35c",
  s: "#9aa3ad",
});
const S = { w: 48, h: 48, outline: "k", ow: 2.5 };
const hi = { fill: "w", opacity: 0.8 };

// Personaje: busto con capucha
sprite(
  "character",
  S,
  blob([24, 6, 33, 10, 35, 20, 31, 27, 24, 29, 17, 27, 13, 20, 15, 10], {
    fill: rad(["w", "p"], { cx: 0.35, cy: 0.3 }),
  }),
  blob([8, 44, 12, 33, 24, 29, 36, 33, 40, 44], { fill: lin(["p", "P"], 90) }),
  circle(19, 13, 2, hi),
);

// Hechizos: libro abierto con chispa
sprite(
  "spells",
  S,
  poly([6, 14, 23, 18, 23, 42, 6, 38], { fill: lin(["w", "p"], 90) }),
  poly([42, 14, 25, 18, 25, 42, 42, 38], { fill: lin(["p", "P"], 90) }),
  star(33, 9, 4, 7, 3, { fill: "y" }),
  line([10, 23, 19, 25], { stroke: "P", sw: 1.6 }),
  line([10, 29, 19, 31], { stroke: "P", sw: 1.6 }),
);

// Inventario: bolsa atada
sprite(
  "inventory",
  S,
  blob([24, 15, 35, 19, 41, 31, 37, 42, 24, 44, 11, 42, 7, 31, 13, 19], {
    fill: rad(["w", "p", "P"], { cx: 0.35, cy: 0.3 }),
  }),
  poly([17, 8, 31, 8, 27, 16, 21, 16], { fill: "p" }),
  rect(18, 15, 12, 3, { fill: "O", r: 1.5 }),
  circle(17, 25, 2.5, hi),
);

// Oficios: martillo cruzado sobre yunque
sprite(
  "jobs",
  S,
  poly([8, 34, 40, 34, 36, 40, 12, 40], { fill: lin(["s", "#6b737c"], 90) }),
  tf(
    { rot: -35, origin: [24, 22] },
    rect(22, 14, 4, 22, { fill: "P", r: 1.5 }),
    rect(14, 9, 20, 8, { fill: lin(["w", "s"], 90), r: 2 }),
  ),
  circle(17, 12, 1.6, hi),
);

// Misiones: pergamino con sello
sprite(
  "quests",
  S,
  rect(10, 8, 28, 32, { fill: lin(["w", "p"], 90), r: 3 }),
  rect(7, 6, 34, 6, { fill: "P", r: 3 }),
  rect(7, 36, 34, 6, { fill: "P", r: 3 }),
  line([15, 18, 33, 18], { stroke: "P", sw: 1.6 }),
  line([15, 24, 30, 24], { stroke: "P", sw: 1.6 }),
  circle(30, 31, 4.5, { fill: "r" }),
);

// Mapa: plano plegado con ruta
sprite(
  "worldMap",
  S,
  poly([6, 12, 17, 8, 31, 12, 42, 8, 42, 38, 31, 42, 17, 38, 6, 42], {
    fill: lin(["w", "p"], 90),
  }),
  poly([17, 8, 31, 12, 31, 42, 17, 38], { fill: "P", opacity: 0.55 }),
  curve([11, 33, 18, 25, 27, 29, 36, 17], {
    stroke: "r",
    sw: 2,
    dash: [3, 2.5],
  }),
  circle(36, 17, 2.6, "r"),
);

// Amigos: dos siluetas
sprite(
  "friends",
  S,
  circle(31, 15, 6.5, { fill: "P" }),
  blob([20, 40, 23, 27, 31, 24, 39, 27, 42, 40], { fill: "P" }),
  circle(18, 17, 7, { fill: rad(["w", "p"], { cx: 0.35, cy: 0.3 }) }),
  blob([5, 42, 8, 29, 18, 26, 28, 29, 31, 42], { fill: lin(["w", "p"], 90) }),
);

// Gremio: escudo con estandarte
sprite(
  "guild",
  S,
  path("M24 5 L40 11 L38 28 Q35 38 24 44 Q13 38 10 28 L8 11 Z", {
    fill: lin(["w", "p"], 90),
  }),
  path("M24 5 L40 11 L38 28 Q35 38 24 44 Z", { fill: "P", opacity: 0.5 }),
  star(24, 23, 5, 8, 3.6, { fill: "o" }),
);

// Montura: herradura con clavos (sprint 51)
sprite(
  "mount",
  S,
  path(
    "M12 40 L10 22 Q10 7 24 7 Q38 7 38 22 L36 40 L29 40 L31 22 Q31 14 24 14 Q17 14 17 22 L19 40 Z",
    {
      fill: lin(["w", "p", "P"], 90),
    },
  ),
  circle(14, 24, 1.6, { fill: "O" }),
  circle(15, 32, 1.6, { fill: "O" }),
  circle(34, 24, 1.6, { fill: "O" }),
  circle(33, 32, 1.6, { fill: "O" }),
  circle(18, 12, 2, hi),
);

// Opciones: engranaje
sprite(
  "options",
  S,
  radial(8, 24, 24, rect(21, 4, 6, 9, { fill: "p", r: 1.5 })),
  circle(24, 24, 14, { fill: rad(["w", "p", "P"], { cx: 0.35, cy: 0.3 }) }),
  circle(24, 24, 5.5, { fill: "O" }),
);

// Héroes: tres cabezas, la del centro delante
sprite(
  "heroes",
  S,
  sym(
    24,
    circle(12, 19, 6.5, { fill: "P" }),
    blob([2, 40, 5, 30, 12, 27, 19, 30, 21, 40], { fill: "P" }),
  ),
  circle(24, 16, 8, { fill: rad(["w", "p"], { cx: 0.35, cy: 0.3 }) }),
  blob([11, 44, 14, 31, 24, 27, 34, 31, 37, 44], { fill: lin(["w", "p"], 90) }),
  circle(21, 13, 2, hi),
);

sheet(
  "hud-icons",
  [
    "character",
    "spells",
    "inventory",
    "jobs",
    "quests",
    "worldMap",
    "friends",
    "guild",
    "mount",
    "options",
    "heroes",
  ],
  { pad: 6, scale: 2 },
);

// Vista previa: los diez iconos sobre el botón naranja del HUD (no se exporta al juego).
const NAMES = [
  "character",
  "spells",
  "inventory",
  "jobs",
  "quests",
  "worldMap",
  "friends",
  "guild",
  "mount",
  "options",
  "heroes",
];
scene(
  "preview_bar",
  { w: 11 * 60 + 20, h: 80, bg: "#e8dcc0" },
  ...NAMES.map((n, i) =>
    tf(
      { x: 10 + i * 60, y: 10 },
      circle(30, 30, 27, {
        fill: rad(["#f7a54c", "o", "O"], { cx: 0.4, cy: 0.3 }),
        stroke: "k",
        sw: 2.5,
      }),
      stamp(n, 30, 30, { anchor: "center", scale: 0.85 }),
    ),
  ),
);

// Indicadores del banner (llevan el número de PA o PM encima, en blanco): fondo oscuro en el centro.
pal({
  b0: "#1f3f78",
  b1: "#2f63b8",
  b2: "#5d9be8",
  b3: "#b9dcff",
  m0: "#1f5a3a",
  m1: "#2f8a55",
  m2: "#5cbf7e",
  m3: "#bfeccb",
  f: "#f6efe0",
});
// PA: cristal tallado de ocho caras
sprite(
  "apBadge",
  { w: 48, h: 48, outline: "k", ow: 2.5 },
  ngon(24, 24, 8, 21, {
    fill: rad(["b2", "b1", "b0"], { cx: 0.4, cy: 0.3 }),
    rot: 22.5,
  }),
  ngon(24, 24, 8, 13, {
    fill: rad(["b1", "b0"], { cx: 0.45, cy: 0.35 }),
    rot: 22.5,
  }),
  poly([24, 6, 31, 11, 24, 12, 17, 11], { fill: "b3", opacity: 0.55 }),
  poly([5, 24, 11, 16, 11, 24], { fill: "b3", opacity: 0.35 }),
  circle(15, 13, 2.2, { fill: "f", opacity: 0.85 }),
);
// PM: medallón con dos alas
sprite(
  "mpBadge",
  { w: 48, h: 48, outline: "k", ow: 2.5 },
  sym(
    24,
    blob([10, 18, 3, 13, 1, 20, 4, 27, 10, 30], { fill: lin(["f", "m3"], 90) }),
  ),
  circle(24, 24, 15, { fill: rad(["m2", "m1", "m0"], { cx: 0.4, cy: 0.3 }) }),
  circle(24, 24, 10.5, { fill: rad(["m1", "m0"], { cx: 0.45, cy: 0.35 }) }),
  circle(18, 15, 2.2, { fill: "f", opacity: 0.85 }),
);
