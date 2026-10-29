// Texturas del HUD de Pippop: madera del banner y pergamino de los paneles. Discretas: van detrás de texto.
pal({
  w0: "#282620",
  w1: "#3a352b",
  w2: "#47382d",
  w3: "#5c4634",
  p0: "#c5bea0",
  p1: "#d2ceae",
  p2: "#e1d6a7",
  p3: "#e7e2cd",
  ink: "#6b5a3e",
});

// Madera del banner: tablones horizontales oscuros con veta suave y barniz gastado en los cantos.
const pl = planks({ rows: 4, per: 1, gap: 0.005, bevel: 0.012, seed: 8 }).as(
  "planks",
);
const grain = pl.grain.as("grain");
const fine = noise({ scale: 64, octaves: 3, seed: 2 });
const woodH = pl.mul(0.5).add(grain.mul(0.3)).add(fine.mul(0.05));
const wear = woodH
  .convex(0.004, 12)
  .mul(noise({ scale: 6, seed: 9 }).levels(0.3, 0.8, 0, 1))
  .as("wear");
material(
  "hud_wood",
  { size: 512, depth: 0.02 },
  {
    height: woodH,
    color: ramp(pl.id.mix(grain, 0.45), ["w0", "w1", "w2", "w3"])
      .mix("w3", wear.mul(0.35))
      .mix("w0", pl.mask.invert().mul(0.6)),
    rough: grain.levels(0, 1, 0.45, 0.7).mix(0.35, wear),
  },
);

// Pergamino de los paneles: fibras muy finas, manchas suaves y bordes de mancha más oscuros.
const fibers = noise({ scale: 48, octaves: 4, seed: 4 })
  .warp(noise({ scale: 3, seed: 5 }), 0.03)
  .as("fibers");
const blots = noise({ scale: 3, octaves: 3, seed: 11 })
  .levels(0.55, 0.95, 0, 1)
  .as("blots");
const parchH = fibers.mul(0.3).add(blots.mul(0.1));
material(
  "hud_parchment",
  { size: 512, depth: 0.006 },
  {
    height: parchH,
    color: ramp(fibers.mix(noise({ scale: 6, seed: 12 }), 0.5), [
      "p1",
      "p2",
      "p3",
    ])
      .mix("p0", blots.mul(0.25))
      .mix("ink", blots.edge().clamp(0, 1).mul(0.12)),
    rough: fibers.levels(0, 1, 0.8, 0.95),
  },
);
