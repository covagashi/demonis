# Informe del sprint 48: comercio y oficios

**Estado:** HECHO (10-nov-2026). Ejecutor: Opus 5.5 (orquestador e implementación de las cinco tareas,
sin subagentes: las tareas tocan los mismos ficheros de intercambio, taller e i18n).

## Qué se hizo

Capturas reales con el bot contra el Docker (`tools/bot/scripts/record-sprint48.ts`, pasos `public`,
`book`, `secure`, `ask`, `bank` y `decraft`; foto del mundo al empezar y restauración al acabar):
`fixtures/golden/job/{public-mode,crafter-book,bank-craft,decraft}.jsonl` y
`fixtures/golden/exchange/{secure-craft,secure-craft-ask}.jsonl`.

- **T1. Taller con cliente (H23).** Paquetes `Ep` (pago, `exchange.payMove`) y `ErK` (casilla común,
  `exchange.coopMove`); `EcK;<plantilla>;T<cliente>|B<artesano>;<efectos>` ya no rompe el parser de `Ec`
  (`peer`). Emisores `ER12|<id>|<skill>`, `ER13|<id>|<skill>`, `EP<1|2>O±<guid>|<n>` y `EP<1|2>G<kamas>`.
  Estado `exchange.secureCraft` (`state/secureCraft.ts`): papel (12 artesano, 13 cliente), casillas,
  skill, las dos barras de pago, objeto creado y resultado; el `Ec` vacía mesa y pago (el servidor no
  manda `EMKO-`). Intenciones `requestCraft`, `payItem`, `payKamas`; `withdrawOffer` acepta los tipos 12 y
  13. Ventana `SecureCraftPanel`/`SecureCraftWindow`: petición entrante y enviada con los textos del
  Flash, vista de ingredientes (los míos, los del otro, objeto creado, «Combinar») y vista de pago
  («Pago» y «Prima si se consigue», editables solo por el cliente).
  Prueba real: Dcuno invita, Dcdos pone harina y agua, paga 100 + 50 kamas y trigo, los dos validan,
  el pan 468 va a la bolsa de Dcdos y Dcuno gana XP de panadero. Con `ER13` el servidor manda el tipo
  12 a los dos y el `EV` de quien rechaza no le llega a él: ya lo cubría `leaveExchange`.
- **T2. Libro de artesanos y modo público (H39).** `EJ±` (`job.crafter`), `Ej±` (`job.crafterReference`),
  `EW+`/`EW-` sin id (`job.publicMode`); el `EW+<id>|` del modo público trae huecos vacíos entre skills.
  Emisores `EJF<oficio>` y `EW±`. Estado `world.crafterBook` (abierto con `ECK14`, skill 170) y
  `world.publicMode`; selector `selectCrafterBook` con zona y coordenadas como `Crafter.as`. Ventana
  `CrafterBook` (desplegable, tabla y ficha con «Mensaje privado» y «Localizar», que pone la bandera
  del minimapa). Fila «Modo público (activo/inactivo)» con su botón en la ficha del oficio.
- **T3. Artesano sobre el actor (H28).** El Flash no dibuja icono (decisión 48-1): el `EW` del mapa
  da «Preguntar a <habilidad>» (`ER13`) en el menú de un artesano o «Invitar a <habilidad>» (`ER12`) si
  lo es uno mismo. `EW+<id>|` sin skills quita al actor.
- **T4. Fabricación con el banco (H58).** `YCF|<json>` (`demonis.bankCraft`), emisores `YCF|S`,
  `YCF|C|…` y `YCF|X|…`. Estado `world.craft.bank` (`state/bankCraft.ts`) con sesión, `seq`, espera,
  bloqueo, existencias y recetas; intenciones `bankCraftRead` y `bankCraftMake`; `leaveExchange` manda
  `YCF|X` antes del `EV`. `BankCraftWindow` (recetas con buscador, cantidad 1 a 100, firma a nivel 100,
  tabla de bolsa y banco, banco en solo lectura, 10 s sin respuesta = bloqueado) es la vista por
  defecto cuando el servidor la ofrece; «Taller clásico» y «Bolsa y banco» alternan (decisión 48-6).
  Filas `YCF` S→C y C→S en `docs/parity/protocol.md`.
  Prueba real: con el marcador `server/game/craft-bank/enabled` apagado, `refused` sin sesión; encendido,
  2 panes con la harina de la bolsa (23 a 21) y el agua del banco (12 a 10), pan a la bolsa; cantidad
  500 rechazada; marcador retirado al acabar.
- **T5. Rotura y ficha de objeto (H48).** Ventana `DecraftWindow` para la skill 181 (Triturador:
  bolsa de equipamiento, mesa local de 8, intención `decraft` que manda los `EMO+` y el `EK` de una vez,
  fragmento mágico con sus runas; decisión 48-7). Ficha `ItemSheetWindow` con efectos, condiciones
  (`items/conditions.ts`, decisión 48-8), características de arma, panoplia y recetas asociadas (la que
  lo crea y las que lo usan, `recipeFor`/`recipesUsing`); se abre con el clic derecho en banco, tienda
  de PNJ, intercambio, taller con cliente, Triturador y mercadillo, con «Ver la ficha» en el menú del
  inventario y con el clic en un objeto del chat (decisión 48-9).
  Prueba real del Triturador: amuleta 39 rota, fragmento 8378 a la bolsa.

## Comprobaciones

```
pnpm exec tsx tools/bot/scripts/record-sprint48.ts public book secure ask bank decraft
  6 capturas grabadas, restauración del mundo en cada tanda (~22 s)
pnpm check
  Test Files 468 passed (468), Tests 3929 passed (3929)
pnpm test:golden
  11 passed
pnpm parity
  432 filas; 269 ok, 50 sinGolden, 0 falta, 113 excluido, 0 desconocido
pnpm test:ui
  catálogo: 93 passed; Playwright: todo en verde tras los arreglos de abajo
  (sprint48-crafts 4/4; las specs en vivo, sprint15, 18, 19, 20, 30 y 43-register, con el Docker)
```

Tests nuevos: `packages/protocol/test/packets/sprint48.test.ts`, `packages/game-core/test/state/sprint48.test.ts`,
`packages/game-core/test/items/conditions.test.ts`, `packages/ui/test/panels/Sprint48.test.tsx` y un caso
más en `JobsPanel.test.tsx`. Instantáneas regeneradas tras mirar el diff: `bot-enter` (campos nuevos
`crafterBook` y `publicMode`) y `golden.test.ts.snap` (capturas nuevas).

## Capturas

`apps/web/e2e/visual/sprint48-crafts.spec.ts` (réplica sin servidor): libro y ficha del artesano, taller con
cliente (ingredientes y pago), ficha de objeto, fabricación con bolsa y banco y Triturador.

## Arreglado de paso

- `test:ui`: la ventana de subida de nivel del sprint 47 (`87babdac`) tapaba las ventanas de las specs
  que reproducen una subida (sprint21 inventario y oficios, sprint22 banco, tienda y diálogo). El arnés
  (`apps/web/e2e/harness.ts`) empieza ahora sin ajustes guardados con `combat.hideLevelPopup`;
  `DC_UI_LEVEL_POPUP=1` la deja como en el juego.
- Capturas `sprint24-mount` y `preGame` (creación) regeneradas tras revisarlas: eran cambios legítimos
  del sprint 47 (botón «Inventario» y reproducciones de la montura) y de la maqueta de creación.
- La bolsa del taller con cliente no abría la ficha con el clic derecho: lo encontró la spec visual.

## Desviaciones

- H28: sin icono sobre el actor porque el Flash no lo tiene (decisión 48-1).
- H39: «Ir a su lado» no existe en el Flash; la ficha trae «Localizar» (decisión 48-4).
- Los 33 `Ej` del modo público se resumen en una línea de chat (decisión 48-3).

## Pendiente

Nada del sprint.
