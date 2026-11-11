# Sprint 53, T1 (cierre): comparación con el Flash y estado final (`s53_t1c`)

Fecha: 11-nov-2026. Ejecutor: `s53_t1c` (Opus, high). Sin Docker ni Flash: solo lectura de los 43 pares nuevos (imágenes a
tamaño completo y recortes de las capturas en vivo), del AS2 (`AS2/` = `client/.pipeline-cache/loader_as/scripts/__Packages/dofus/`;
el código propio del loader de Demonis está en `client/.pipeline-cache/loader_as/scripts/frame_1/`), del Java
(`Demonis/02-game/src`) y del cliente. Rutas del cliente relativas a `client/`.

Ficheros cambiados: `docs/parity/panels-map.json`, `docs/parity/panels.md` (regenerado con `renderPanelsMd` de
`tools/pipeline/src/ui/panels-map.ts`, la misma función que usa `pnpm pipeline panels-map`), `docs/parity/review.md` y este
informe. No se ha tocado código, backlog ni capturas.

## Recuentos

- **`panels-map.json` (185 clases): 133 hecho, 7 parcial, 0 falta, 45 noAplica** (sprint 32: 84, 19, 38, 44; la auditoría
  estática `s53_t1a` proponía 131, 6, 3, 45 antes de resolver H73 a H79). Las 7 `parcial`: Inventory (H81), FightsInfos y
  `fightsinfos.FightsInfosFightItem` (H82), SecureCraft (H83), Guild (H84), PlayerShop y PlayerShopModifier (H85). Con
  H80 a H85 arreglados: 140 hecho y 45 noAplica. Buff y BuffInfos apuntan a `hud/BuffBar` (H76). PopupText pasa a
  `noAplica` (el Java no atiende `gER`). `screenshot` apunta al par nuevo en las 53 filas que lo tienen.
- **Comparación con el Flash (43 pares; la captura 44, `gm-menu`, es solo del Flash): 75 diferencias**: 47 `diseño`,
  7 `hueco` (6 nuevos, H80 a H85), 10 `error` (9 distintos, E6 a E14), 9 `extra`, 2 `noAplica`. Ningún P0.
- **Huecos de `review.md`:** 85 (H01 a H85); cerrados 79 (H45 no aplica); abiertos 6: **2 P1 (H84, H85) y 4 P2 (H80 a
  H83)**. Errores abiertos: 9, **2 P1 (E8, E9) y 7 P2**.
- Pantallas sin captura en el sprint 53: 8, con su motivo en `review.md` («Pantallas sin captura en el sprint 53»).

Correcciones al informe de capturas (`sprint-53-capturas.md`): la barra de bonificaciones está arriba a la derecha en
los dos clientes (no a la izquierda); la confirmación al saltar la cinemática también existe en el Flash
(`AS2/graphics/gapi/ui/Cinematic.as:118-123`, `LEAVE_CINEMATIC` con `CAUTION_YESNO`); la tabla Requis/Sac/Banque/Total
existe en la nuestra al elegir receta (`packages/ui/src/panels/craft/BankCraftWindow.tsx:208-241`); las cuatro opciones de
«Confort de jeu» del Flash están en nuestra sección Combate (`options.row.combat.hideFightResult`, `hideLevelPopup`,
`lightEndFight`, `selfCastKey`), pero la captura nuestra es de la pestaña General y conviene repetirla en Combate.

## Huecos nuevos

Tamaños: XS (menos de dos horas con test), S (medio día), M (un día).

### H80 (P2, XS). Menú propio sin «Dar bofetada»

- **Flash:** primera entrada del menú del personaje propio: `HIT_HIMSELF` («Dar bofetada» en `assets-out/lang/es/lang.json`)
  manda por el chat `SLAP_SENTENCE` («¡Ay!») al canal `*` (`AS2/managers/GameManager.as:1330-1332`). El Java lo trata como
  un mensaje normal del canal general (`game/GameClient.java:2292`, con el antiflood de 500 ms).
- **Nosotros:** `selfMenu` (`packages/game-core/src/selectors/actorMenu.ts:92-141`) tiene tienda, modo mercante,
  orientación o «Liberar mi alma» y los gestos; no la bofetada.
- **Arreglo:** entrada `{ id: "slap", label: langText(ctx.lang, "HIT_HIMSELF") ?? "Dar bofetada", intent: { type: "say",
  channel: "*", text: langText(ctx.lang, "SLAP_SENTENCE") ?? "¡Ay!" } }` al principio de `own` cuando no hay tumba ni
  pelea (el Flash la pone siempre que el actor es uno mismo; en pelea el chat va igual, pero la entrada no tiene sentido
  sin mapa: mantenerla fuera de pelea como la orientación). `SayIntent` está en `packages/game-core/src/intents/types.ts:495-500`.
  Test en `packages/game-core/test/selectors/actorMenu.test.ts`: la entrada existe y su intención es `say` en `*`.

### H81 (P2, S). Ficha del objeto vivo sin estado, nivel ni XP

- **Flash:** `LivingItemsViewer` (panel «Manage item» al pulsar un objeto vivo) enseña el estado (`mood` 0 delgado,
  1 satisfecho, 2 gordo; textos `LEAN`, `SATISFIED_WORD`, `FAT`), el nivel `maxSkin / nbSkin`, la barra de XP y la fecha
  de la última comida (`AS2/graphics/gapi/controls/LivingItemsViewer.as:47-70`). Los datos salen de los efectos del objeto:
  971 estado, 972 apariencia, 973 tipo real, 974 XP, 975 número de apariencias (`AS2/datacenter/Item.as:900-935`); nivel
  y límites de XP con `LEVEL_STEP = [0,10,21,33,46,60,75,91,108,126,145,165,186,208,231,255,280,306,333,361]`
  (`Item.as:68`, `maxSkin` en `Item.as:652-664`; sin 975, `nbSkin` = 20, `Item.as:958-961`).
- **Java:** los manda en el objeto como `<hex id>#0#0#<hex valor>` (`object/GameObject.java:1155-1167`); la XP sube al
  alimentar (`GameObject.java:1389-1419`, tope 500).
- **Nosotros:** el detalle del inventario (`packages/ui/src/panels/inventory/InventoryPanel.tsx`) no los interpreta;
  hoy salen como líneas «null» (E10).
- **Arreglo:** selector puro `livingItemInfo(item)` en `packages/game-core/src/items/` (nuevo `living.ts`, exportado
  desde el índice) que lee `p3` en hexadecimal de 971, 972, 974 y 975 y devuelve `{ mood, skin, level, maxLevel, xp,
  xpMin, xpMax }`; bloque «Objeto vivo» en la columna de detalle de `InventoryPanel.tsx` (estado, «Nivel x / y» y una
  `ProgressBar` del sistema de diseño) cuando `isLivingItem(item)`. Textos del lang (`STATE`, `LEVEL`, `EXPERIMENT` y los
  tres estados). Test del selector con un objeto real de `fixtures/golden/item/obvi.jsonl` y test de componente.

### H82 (P2, XS). Lista de peleas sin duración

- **Flash:** columna «Duración» en la lista de peleas del mapa: `fL` trae el inicio, el Flash lo resta de la hora del
  servidor (`AS2/aks/Fights.as:83-86`, `NightManager.getDiffDate`) y lo pinta (`AS2/graphics/gapi/ui/fightsinfos/FightsInfosFightItem.as:26`,
  `AS2/datacenter/FightInfos.as:23-26`); «-» en la colocación.
- **Java:** `parseFightInfos` manda `startTime + TimeZone.getRawOffset()` o `-1` (`fight/Fight.java:7038-7042`).
- **Nosotros:** `parseFightList` guarda `startedAt` (`packages/protocol/src/packets/fight.ts:788-801`) y
  `FightsWindow.tsx:59-61` solo dice «Empezada» o «En colocación».
- **Arreglo:** en `packages/ui/src/panels/fights/FightsWindow.tsx`, junto a «Empezada», la duración `mm:ss` calculada con
  la hora del servidor que ya usa el ciclo día y noche (buscar el desfase de `BT` en `game-core`; si no se guarda, guardar
  `serverTimeOffset` al llegar `BT`) y refrescada cada segundo mientras la ventana esté abierta. Ojo: el valor ya lleva el
  desfase horario del servidor, igual que `BT`. Test de componente con un `startedAt` fijo y reloj falso.

### H83 (P2, S). Taller con cliente sin «Recetas»

- **Flash:** botón «Recetas» (`RECEIPTS`) que abre el libro de recetas del oficio de la skill (`RECEIPTS_FROM_JOB`,
  `AS2/graphics/gapi/ui/SecureCraft.as:284-289`). Sale del lang con la skill de `ECK13|<casillas>;<skill>`.
- **Nosotros:** `packages/ui/src/panels/secure-craft/SecureCraftWindow.tsx` no lo tiene; el taller normal sí
  (`packages/ui/src/panels/craft/CraftWindow.tsx:126` `recipesForSkill`, panel `recipesPane` en `:467`).
- **Arreglo:** extraer el panel de recetas de `CraftWindow.tsx` a un componente compartido (`panels/craft/RecipesPane.tsx`)
  y añadirlo como pestaña o botón en `SecureCraftWindow.tsx` (solo lectura para el cliente; para el artesano, clic coloca
  los ingredientes como en el taller). Test de componente: la pestaña lista las recetas de la skill 27.

### H84 (P1, S). Gremio sin «Poner un recaudador»

- **Flash:** botón «Poner un recaudador» (`HIRE_TAXCOLLECTOR`) en la pestaña de recaudadores, activo con el derecho y
  sitio libre (`AS2/graphics/gapi/controls/TaxCollectorsViewer.as:41-49`), con el coste en el globo y confirmación
  `DO_YOU_HIRE_TAXCOLLECTOR` o el aviso `NOT_ENOUGTH_RICH_TO_HIRE_TAX` (`:51-78`), que manda `gH` (`AS2/aks/Guild.as:86-89`).
- **Java:** `case 'H'` → `placeTaxCollector` (`game/GameClient.java:7666-7667, 7926-7960`): exige derecho
  `G_POSPERCO`, diez miembros, mapa con sitio y kamas (1000 + 10 × nivel); los rechazos van por `Im113`, `Im182`,
  `Im1168;1` o en silencio.
- **Nosotros:** el emisor existe (`out.guild.placeCollector`, `packages/protocol/src/emit/guild.ts:48, 87`) pero no hay
  intención ni botón (`packages/ui/src/panels/guild/GuildCollectorsPane.tsx` solo lista, defiende y retira).
- **Arreglo:** intención `placeCollector` en `packages/game-core/src/intents/guild.ts` (fuera de pelea, con gremio y
  derecho «Poner un recaudador»; registrar en `AVAILABLE_INTENTS`); botón en `GuildCollectorsPane.tsx` con el coste ya
  pintado en la cabecera y `Dialog` de confirmación; deshabilitado sin derecho o con el cupo lleno. Tests de la intención
  y de componente. Prueba real con `record-sprint49.ts` (gremio 2 de nivel 10) si hay diez miembros; si no, anotar que el
  Java lo ignora en silencio con menos de diez.

### H85 (P1, S). Tienda de mercante sin iconos ni ficha

- **Flash:** al elegir un artículo del mercante se abre su ficha con efectos y condiciones (`AS2/graphics/gapi/ui/PlayerShop.as:289-300`,
  `_itvItemViewer.itemData`); igual en la tienda propia (`PlayerShopModifier`). Los artículos van en cuadrícula con icono.
- **Java:** el `EL` del mercante trae los efectos del ejemplar: `<guid>;<cantidad>;<plantilla>;<efectos>;<precio>`
  (`client/Player.java:6364-6377`).
- **Nosotros:** `MerchantEntry.effects` se guarda sin interpretar (`packages/protocol/src/packets/exchange.ts:180-188,
  498-511`) y `packages/ui/src/panels/merchant/MerchantWindow.tsx` pinta solo nombre, precio y cantidad, sin `ItemSlot`.
  Se compra un ejemplar concreto (con sus características tiradas) sin verlas.
- **Arreglo:** en `MerchantWindow.tsx`, `ItemSlot` con el icono en cada fila (como `StorageWindow.tsx:231`) y clic que
  abre la ficha con `showItemSheet` (`packages/ui/src/panels/item-sheet/store`) pasando los efectos del ejemplar
  (`parseItemEffects(entry.effects)`); en la tienda propia, igual con los objetos de la bolsa y los puestos a la venta.
  Test de componente: la ficha enseña un efecto del `EL` y no el de la plantilla.

## Errores nuevos

### E6 (P2, XS). Textos del banco en recaudador, cofre y montura

`packages/ui/src/panels/storage/StorageWindow.tsx`: la etiqueta de kamas usa `kamasBank` salvo en el cofre (`:391-397`),
la nota del pie es siempre `panels.storage.cost` («Abrir el banco cuesta…», `:473`) y «Transferir todo →» queda activo en
el recaudador aunque `transferAll("bag")` sale sin hacer nada (`:164-166`, botón en `:482-489`). Arreglo: claves nuevas
`panels.storage.kamasCollector` («Kamas del recaudador») y `kamasMount` en `packages/ui/src/i18n/es.json` y `fr.json`; la
nota del coste solo con `kind === "bank"`; «Transferir todo →» y «Guardar» deshabilitados (u ocultos) con `collector`.
Test de componente con `kind: "collector"`.

### E7 (P2, XS). Taller con banco: recetas que no caben

El Flash solo lista las recetas con `cases <= _nMaxItem` (`.pipeline-cache/loader_as/scripts/frame_1/DoAction_63.as:305-316`):
a nivel 3, con 2 casillas, 3 panes. Nosotros, las 24 del `YCF` (`packages/game-core/src/selectors/bankCraft.ts:77-82` y
`packages/ui/src/panels/craft/BankCraftWindow.tsx:71-73`), y solo se deshabilita «Fabricar» (`:81-87`). Arreglo: filtrar
en `selectBankCraftView` con `r.cases <= craft.slots`. Test del selector con `fixtures/golden/job/bank-craft.jsonl`.

### E8 (P1, S). Regalos tapados por las fichas de personaje

En `apps/web/src/renderer/screens/CharacterSelectScreen.tsx:259-293` el bloque `.gifts` va en el flujo normal, pero las
fichas (`.row`) son absolutas (`CharacterSelectScreen.module.css:64-72`); el bloque queda detrás de ellas
(`CharacterSelectScreen.module.css:310-318`) y los nombres de los regalos no se ven, solo los botones «Dar a …». Arreglo:
sacar los regalos a un `Dialog` propio al llegar `Ag` (más cerca del `Gifts` del Flash, que es una ventana), con una
fila por objeto (icono con `ItemSlot`, nombre, cantidad) y «Dar a <personaje>» con el personaje elegido; o, si se
prefiere el bloque, posicionarlo en el hueco libre bajo `.row`. Captura de `test:ui` con dos regalos (`GIFTS Dcuno 311 5 0`
en el escenario de réplica). Tamaño S por la captura.

### E9 (P1, XS). Menú contextual cortado por abajo

`packages/ui/src/components/ContextMenu/ContextMenu.module.css:10-18` (`.popup`) no tiene alto máximo ni desplazamiento:
el menú propio con todos los gestos (unas 25 entradas) se sale de una ventana de 800 px y los últimos gestos no se
alcanzan. Arreglo: `max-height: var(--available-height); overflow-y: auto;` en `.popup` (Base UI pone
`--available-height` en el posicionador; comprobar el nombre en la versión fijada) y lo mismo en los submenús. Captura
del menú propio en `test:ui` o test de componente que compruebe el estilo.

### E10 (P2, XS). Efectos «null» en la ficha de objeto

34 efectos del lang tienen `d: "null"` (970 a 974 entre ellos) y `describeItemEffects` solo salta los que no tienen
plantilla (`packages/game-core/src/items/effectText.ts:117`), así que un objeto vivo enseña cinco líneas «null». El Flash
los trata como vacíos (`AS2/datacenter/Effect.as:83-90`, `isNothing`). Arreglo: `if (typeof pattern !== "string" ||
pattern === "null") continue;`. Test en `packages/game-core/test/items/` con un objeto vivo.

### E11 (P2, XS). Objeto vivo: alimentar sin filtro y apariencia sin límite

- Alimentar (`packages/ui/src/panels/inventory/InventoryPanel.tsx:773-790`) ofrece toda la bolsa. El Flash solo objetos
  del mismo tipo que el objeto vivo, no vivos, en la bolsa e intercambiables (`AS2/graphics/gapi/ui/ChooseFeed.as:62-80`,
  abierto con `itemsType: [type]` en `AS2/graphics/gapi/controls/LivingItemsViewer.as:84`), y el Java rechaza el resto con
  un mensaje (`object/GameObject.java:1396`). Filtro: `templateType(i) === templateType(obvi) && !isLivingItem(i) &&
  i.position === -1` y sin el efecto de objeto ligado a la cuenta.
- Apariencia (`InventoryPanel.tsx:764-771`) ofrece 1 a 20; el Flash, de 1 al nivel del objeto (`AS2/datacenter/Item.as:652-664`).
  El Java acepta cualquier valor de 1 a 20 (`game/GameClient.java:9516-9517`), así que el límite es solo del cliente:
  usar `max = livingItemInfo(item).level` de H81.
- Test de componente: la lista de alimentar con un amuleto vivo solo enseña amuletos.

### E12 (P2, XS). Ilustración de turno rota

`packages/ui/src/fight/TurnIllustration/TurnIllustration.tsx:32-50`: si falla el artwork cambia al retrato, pero si el
retrato también falla el `<img>` se queda con el icono de imagen rota. Arreglo: un segundo estado de fallo que pase a
las iniciales (`styles.initials`). Test de componente con dos `onError`.

### E13 (P2, M). Subtítulos de la cinemática 8 en francés y cortados

La etapa `cinematics` (`tools/pipeline/src/data/cinematics.ts`) rasteriza los fotogramas del SWF con ffdec y el texto del
subtítulo queda quemado en francés, en una sola línea y cortado por los dos lados («Jans ce Monde, il existe 6
talismansporteurs…»). El Flash sustituye el texto del campo por el del lang en cada llamada `onSubtitle`
(`AS2/graphics/gapi/ui/Cinematic.as:166-179`, `getSubtitle(8, n)`), y `assets-out/lang/es/subtitles.json` tiene `SUB.8`
con los ocho textos en español. Arreglo: en la etapa, localizar en las acciones del SWF los fotogramas que llaman a
`onSubtitle(<campo>, n)`, exportar los fotogramas sin el campo de texto (quitar su `PlaceObject` o vaciar el
`DefineEditText` antes de ffdec) y escribir en `index.json` `subtitles: [{ frame, n }]`; `hud/CinematicOverlay` pinta el
`SUB.<id>.<n>` vigente sobre el vídeo con `\n` como salto. Comprobar si las 3 y 4 también tienen subtítulos. Test de la
etapa con el SWF 8 y test de componente del subtítulo.

### E14 (P2, XS). «1 disponibles»

`merchant.stock` (`packages/ui/src/i18n/es.json:2216`, usos en `packages/ui/src/panels/merchant/MerchantWindow.tsx:55, 102, 204`)
no tiene singular. Arreglo: pasar a `count` con `merchant.stock_one` («{count} disponible») como ya hacen las claves de
la liga (`es.json:2427`), en `es.json` y `fr.json`.

## `diseño` que conviene enseñar al usuario

1. Documentos y bienvenida sin las ilustraciones del Flash (pergamino con el retrato del buscado, cartel de madera,
   libro abierto; isla, templo y Bouftou en `AskGameBegin`).
2. Ventana de nivel con «Cerrar» y «Genial», que hacen lo mismo; el Flash tiene un solo «Ok».
3. Creación de personaje: la ilustración de la clase tapa parte de la descripción y asoma por la derecha de la tarjeta;
   la ficha del hechizo nuevo (H77) queda encima.
4. La cinemática de bienvenida deja ver el HUD; el Flash va a pantalla completa y oculta el banner (`Cinematic.as:160-163`).
5. El Flash de Demonis deja elegir mapa del mundo e Incarnam clásicos o modernos; nosotros solo el esquemático.
6. Olvidar un hechizo en un solo paso con tono de peligro; el Flash pide una segunda confirmación (`SpellForget.as:67-70`).
7. Tienda de mercante, alimentar y apariencia como listas de texto en vez de cuadrículas con iconos (los iconos de la
   tienda van con H85; los de alimentar y apariencia serían diseño).

## Para el orquestador

- Abrir H80 a H85 y E6 a E14 en `docs/backlog.md` (apartado del sprint 53). Ningún P0. Los P1 son H84, H85, E8 y E9.
- Tamaño total: 9 XS (H80, H82, E6, E7, E9, E10, E11, E12 y E14), 5 S (H81, H83, H84,
  H85, E8) y 1 M (E13). E11 depende de H81 para el nivel del objeto vivo.
- Capturas propias pendientes del criterio `hecho` (no son huecos): olvidar hechizo, crear gremio, regalos (va con E8),
  libro y cartel, tienda de mercante (va con H85), botín del recaudador (va con E6), objetos vivos (va con H81),
  «Ignorar a este jugador», derechos de casa de gremio y ventana de nivel. Repetir la captura nuestra de
  `options-comfort` en la sección Combate.
