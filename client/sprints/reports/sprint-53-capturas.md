# Sprint 53, T1 fase 2: capturas del Flash y del navegador (`s53_t1b`)

Fecha: 11-nov-2026. Flash 1.43.7 por Proton (`umu-run`, Xvfb :77, `xdotool`) contra el Docker de `server/`, y el cliente web
(build con `PIPPOP_SW=0`, Chromium 1280x800) contra la misma pasarela. Cuenta `dctest1`/`Dcuno` (MJ) en Astrub (mapa 7411, celda 295);
el Flash en francés/inglés del lang de Demonis, el cliente en español. Flash en `fixtures/visual/flash/panels/<id>.png` (742x556),
nuestra en `fixtures/visual/parity/live/<id>.png`, pares en `fixtures/visual/parity/<id>.jpg` y `pairs.json` (campo `sprint53: true`).
`parityPairs.test.ts` en verde (4 tests).

## Cómo se hizo

- `tools/bot/scripts/parity/flash-mitm.mjs`: pasarela TCP entre el Flash y el login/game que reenvía todo (cambia el puerto del `AYK`) y deja
  INYECTAR líneas del servidor al Flash (`echo 'dCK61_...' > /dev/tcp/127.0.0.1/25556`). Así se enseñan estados que el servidor de pruebas
  no produce: documentos `dCK`, `TB`, objetos `OAKO` en las posiciones 23 y 25, `AN201`, `SF+`, `ECK4/ECK6/ECK8/ECK13/ECK14/ECK3` con sus `EL`/`EJ`,
  `YCF` (copiado de `fixtures/golden/job/bank-craft.jsonl`) y `gn`.
- `tools/bot/scripts/parity/live-s53.mjs`: el equivalente del navegador (Playwright con `routeWebSocket` que reenvía a la pasarela e inyecta las
  mismas líneas). `node tools/bot/scripts/parity/live-s53.mjs [id,...]` (necesita el build servido en `PIPPOP_LIVE_ORIGIN`, por defecto :5190).
  Sustituye al `live.spec.ts` del sprint 33, que se fue con Electron. `hold-fight.ts`: Dcdos ataca un grupo y espera, para `fights`.
- Lo inyectado es el mismo paquete en los dos lados (salvo en `fights`, `gifts`, `guild-*`, `mount-ancestors`, `merchant-own`, `direction`, `chat-bubbles`,
  `movable-bar`, `main-menu`, `gm-tools`, `fight-*`, que son estados reales del servidor). Mundo restaurado: Dcuno en 10298/314 (vida, energía
  y XP de los combates de captura quedan algo distintos de la partida inicial: Dcuno nivel 200 con 96 013 3xx kamas, pocos cientos más), regalos de
  Dcuno vaciados, Dcdos teletransportado a Incarnam. Docker, Flash, Xvfb, mitm y preview parados; `config.json` del Flash borrado.

## Tabla

Clase = clase del Flash. Flash sí en todas las filas hechas.

| id | clase del Flash | nuestra | diferencias funcionales a simple vista |
|---|---|---|---|
| document-parchment (H73) | DocumentParchment | sí | El Flash dibuja el pergamino con la ilustración del buscado a la derecha y el enlace «Search for ...» subrayado; nosotros el texto en ventana normal sin ilustración y el enlace sí aparece como enlace («Ir en busca de Noai»). Falta la imagen `##swf,N##`. |
| document-sign | DocumentRoadSign | sí | El Flash es un cartel de madera grande con el título; nosotros un diálogo con el texto (sin imagen de cartel). |
| document-book | DocumentBook | sí | El Flash enseña un libro abierto con título y autor centrados en la página derecha; nosotros una ventana con título, subtítulo, autor y paginador «Página 1 de 14» (el Flash no muestra el número de páginas total ni botones visibles). Contenido de páginas vacío en los dos (`<br/>`). |
| game-begin (H75) | AskGameBegin | sí | El Flash: ventana con tres párrafos, imagen de Incarnam/templo y del Bouftou compañero y botón Ok; nosotros: diálogo de texto con los mismos tres párrafos y Ok, sin ilustraciones. |
| game-begin-cinematic (H75) | Cinematic 8 | sí | El Flash reproduce el SWF con subtítulo en pantalla; nosotros imagen fija con subtítulo y botón «Pasar la animación» con confirmación (el Flash no pide confirmación al saltar con Escape). Texto en francés en la nuestra (subtítulos del vídeo). |
| buff-bar (H76) | Buff | sí | El Flash coloca la barra Buff arriba a la derecha del mapa (iconos de caramelo y bendición pequeños sobre el mapa); nosotros una barra de huecos arriba a la izquierda del mapa. Los dos aparecen y muestran el mismo número de objetos. |
| buff-infos (H76) | BuffInfos | sí | El Flash: ventana «Ultra-Powerful Red Candy» con categoría, descripción y botón Close; nosotros la ficha de objeto completa con pestañas Efectos, Condiciones y Recetas (más datos, la descripción se ve igual). |
| level-up | (ventana de nivel) | sí | El Flash: pequeña «Information» con «You level up to 201, 5 points ... 1 point for spells» y Ok; nosotros «¡Nivel 201!» con botones Cerrar y Genial (Genial no existe en el Flash; el Flash solo tiene Ok). |
| spell-forget | SpellForget | sí | El Flash: tabla Hechizo / Nivel con Cancel y Validate, un hechizo; nosotros un diálogo con casilla por hechizo y Cancelar / Olvidar. Equivalente; el Flash pide una segunda confirmación que no hemos capturado. |
| collector-loot | TaxCollectorStorage | sí | El Flash: lista del recaudador (objetos y kamas) a la izquierda y la bolsa a la derecha con botón Recover; nosotros ventana «Recaudador» con buscador, filtros, ordenar y la bolsa; falta el recuento «7 500 kamas» del recaudador en el Flash, que lo pone en el pie. |
| secure-craft | SecureCraft | sí | El Flash: dos mesas (tuya y del otro) con botones Payment, Private message, Recipes y Combine y habilidad «Bake bread»; nosotros una ventana con ingredientes, ingredientes del otro, bolsa y Pago / Cancelar / Confirmar. El Flash tiene «Recipes», nosotros no. |
| crafter-book | CrafterList | sí | Mismas columnas (nombre, nivel, territorio, coordenadas, taller, pago, mínimo); el Flash con iconos de clase y filas rayadas, nosotros sin icono y con el filtro «Leñador» por defecto (el Flash «Sword Smith»). |
| crafter-card | CrafterCard | sí | El Flash: retrato del artesano, categoría de oficio y opciones con casillas (Must pay, Free upon failure, Does not provide resources); nosotros lista en texto sin retrato ni casillas visibles. Los dos tienen Localizar y Mensaje privado. |
| decraft | Decraft | sí | El Flash tiene cuadro «Item gained» con flecha y el contenedor de 8 huecos y «Items to destroy 0/8»; nosotros solo la mesa de 8 y el aviso «Objetos a destruir 0/8»; falta el recuadro del objeto ganado (runas) a la vista antes de aceptar. |
| bank-craft (YCF) | (Demonis) | sí | El Flash: ventana «Fabrication» con recetas a la izquierda, tabla Requis/Sac/Banque/Total y «Signer (niv. 100)», e inventario y banco a un lado; nosotros ventana «Fabricación con bolsa y banco» con lista de recetas y «Banco (solo lectura)», sin tabla de columnas visible hasta elegir receta ni inventario a un lado. |
| merchant-buy | PlayerShop | sí | El Flash enseña el inventario del mercante en cuadrícula con iconos y botones Previous/Next; nosotros una lista con nombre, precio unitario, cantidad y «Comprar». Sin iconos en la lista. |
| merchant-own | PlayerShopModifier | sí | El Flash: tienda con iconos y precio; nosotros dos columnas (bolsa y a la venta) con campos de precio. El Flash tiene botón «Modificar», nosotros no (decisión documentada). |
| guild-create | CreateGuild, PopupHexa | sí | Mismas piezas (nombre, fondo y símbolo con color); el Flash usa cuadro hexadecimal con espectro de color, nosotros selector nativo. |
| gifts | Gifts | sí | El Flash: ventana propia «You got a GIFT!» con descripción, caducidad, contenido y elección de personaje; nosotros un aviso encima de la lista con «Dar a Dcuno» por regalo. Falta la ficha del contenido (iconos) y la caducidad. El Flash muestra «NaN/NaN/NaN» porque el servidor manda fecha -1 distinta a la que espera. |
| main-menu | MainMenu, AskMainMenu | sí | El Flash: menú Principal con Options, Character selection, Logout, Quit y Cancel; nosotros el pie de Opciones con «Cambiar de personaje» y «Desconectar» (no hay «Salir» ni menú aparte). |
| options-comfort | Options | sí | El Flash enseña la pestaña de comodidad con «movable bar», «hide out of combat» y más; la nuestra es la pestaña General (la captura no está en la misma pestaña). Pendiente de alinear. |
| movable-bar | MovableContainerBar | sí | El Flash: barra móvil de 7 huecos sobre el mapa con borde; nosotros una barra de huecos en la esquina superior izquierda, plegable. |
| chat-bubbles | Chat (`cMK`, `BS`) | sí | Los dos con bocadillo sobre el personaje con «Hola a todos :)». El Flash sin la carita convertida a icono. |
| gm-tools | Debug, ItemSummoner, MonsterAndLookSelector | sí | El Flash: consola de texto superpuesta en el mapa (X, C, 0); nosotros ventana «Herramientas de MJ» con pestañas Consola, Objetos, Monstruos y Apariencia. Nosotros enseñamos más (selectores) que el Flash. |
| direction | DirectionChooser | sí | Flash y nuestra enseñan flechas en las ocho direcciones alrededor del personaje. |
| actor-menu-own | GameManager (menú) | sí (sin par en el informe) | El Flash enseña «Mi tienda» además de las poses; nuestro menú es una lista larga con emotes con nombre «Gesto 17/18/20». |
| item-sheet | ItemViewer, ItemUtility | sí | El Flash: «Pink Piwi Sandals» con receta de creación y «Recipes containing this item» con desplegable de categoría; nosotros la ficha con pestañas Efectos, Condiciones, Panoplia, Recetas asociadas. |
| living-feed | ChooseFeed | sí | El Flash: cuadrícula de objetos para alimentar y botón Validate; nosotros diálogo «¿Con qué alimentas?» con lista de nombres, sin iconos. |
| living-skin | ChooseItemSkin | sí | El Flash: cuadrícula de apariencias y Validate; nosotros diálogo con número de apariencia y Aplicar (sin iconos de previsualización). |
| guild-houses | Guild | sí | El Flash: tabla de casas con zona, coordenadas y derechos; nosotros solo el texto «Tu gremio no tiene casas» (sin datos que comparar). |
| guild-farms | Guild | sí | Igual: sin cercados en el gremio. |
| guild-collectors | Guild | sí | Los dos con lista vacía y botón de colocación; el Flash enseña el contador de recaudadores. |
| guild-boosts | Guild | sí | Mismos conceptos (vida, bonus de daño, pods, prospección, sabiduría, recaudadores y hechizos con nivel x de 5); el Flash los pinta en filas con botones + y -, nosotros en dos columnas con puntos de mejora arriba. |
| guild-member | GuildMemberInfos | sí | El Flash: rango, XP dada y casillas de derechos; nosotros menú «Ver rango y derechos» con las mismas casillas. |
| fights | FightsInfos | sí | El Flash: lista de peleas con iconos de equipos y duración y detalle de luchadores por bando con nivel; nosotros tarjeta «Pelea 1» «En colocación» con «Ver luchadores» y «Espectar». Sin duración ni nivel de equipo en la lista. |
| fight-options-turn (H74) | FightOptionButtons | sí | Nuestro menú en el turno ya trae «Bloquear espectadores» (también «Modo criaturas», «Modo táctico» y «Resultado compacto»); el Flash en el turno enseña solo los botones de la barra. |
| challenge | FightChallenge | sí | Los dos: ficha con objetivo, bonus de XP y botín (+50 %) y estado «en curso». |
| fighter-info | PlayerInfos | sí | El Flash: ficha del luchador con resistencias y estados; nosotros «Efectos de Larva Azul» con pestañas Resistencias y Estados. |
| turn-illustration | StringCourse | sí | El Flash enseña la ilustración del luchador al empezar el turno; nosotros pastilla «Dcuno, nivel 200» con el texto «¡Que empiece el combate!». |
| fight-result-challenges (H79) | GameResult, GameResultLight | sí | Los dos con «Bonus de retos» con el icono del reto cumplido; el Flash lo enseña en la misma línea que el tiempo, nosotros como fila aparte. |
| mount-ancestors | MountAncestorsViewer | sí | Árbol de antepasados desde «Árbol genealógico» (el Flash, desde la lupa del retrato). |
| world-map-places | MapExplorer | sí | El Flash enseña zonas y los filtros de capas y zoom; nosotros el mapa del mundo con la leyenda de lugares. |
| create-spells (H77) | SpellViewerOnCreate | sí | El Flash: ventana «Class spells» con los tres hechizos de la clase, icono, alcance, PA y descripción; nosotros rejilla de iconos de los 21 hechizos con el resumen del hechizo elegido (alcance, PA, descripción). Nosotros enseñamos más hechizos (todos) y el Flash solo tres iniciales. |

## Saltadas o sin captura

| id | clase | motivo |
|---|---|---|
| cinematic (teleférico, `GA;2`) | Cinematic | El Flash se queda en «Loading map...» con pantalla negra tras `GA;2;38;3` y `;4` (las cinemáticas 3 y 4 no se reproducen en este entorno) tras 25 s: se descartó el intento. La cinemática 8 sí (game-begin-cinematic). |
| marriage (`GA;617`) | (boda) | Necesita dos personajes ante el sacerdote y un flujo de ambos clientes; pasaba de los 20 minutos y el servidor no lo da sin montar la boda. |
| tutorial | Tutorial | PNJ de pago con minijuego: necesita BD/kamas y el motor de guiones; no se montó. |
| fight-placement (H74 en colocación) | FightOptionButtons | Ya hay `fight-placement` del 33; se grabó la nuestra del turno. |
| hdv, trueque con PNJ (H60), certificado de montura (H67) | NpcShop... | Fuera de la tabla de la fase 1 o con captura del 33; no se repitieron. |
| decorado de montura, casa de gremio (`guild-house-rights`) | GuildHouseRights | Requiere casa compartida en BD (`hG641`) con el game parado; no se hizo por tiempo. |
| dos pantallas del pie de pelea (resultado compacto) | GameResultLight | Misma captura que fight-result-challenges; sin variante compacta. |
| gm-menu | (menú de Dcuno MJ) | Captura del Flash sin par: solo sirve de referencia (queda en `panels/`, sin entrada en `pairs.json`). |

## Diferencias más llamativas

1. Documentos: el Flash usa ilustraciones (pergamino con el retrato, cartel de madera, libro abierto); nosotros diálogos de texto sin imagen.
2. Bienvenida (H75): el Flash lleva imagen de Incarnam y del Bouftou y no pide confirmación al saltar la cinemática; nosotros añadimos una confirmación.
3. Regalos (Gifts): ventana propia con contenido y caducidad en el Flash; nosotros un aviso con botones «Dar a ...» sin icono del contenido.
4. Mercante, alimentar y apariencia de objeto vivo: el Flash usa cuadrículas con iconos; nosotros listas de texto sin icono.
5. Taller con banco (YCF), artesano y triturador: faltan el retrato del artesano, las casillas de opciones, el botón «Recipes» del taller con cliente y la tabla Requis/Sac/Banque/Total hasta elegir receta.
6. Lista de peleas: sin duración ni nivel de bando en la lista.
7. Barra de bonificaciones (H76) y barra móvil: posición distinta (el Flash arriba a la derecha y centrada en el mapa; nosotros arriba a la izquierda).
8. `options-comfort`: la captura del Flash es de otra pestaña que la nuestra; hay que repetirla.
9. Ventana de nivel: nuestro botón «Genial» no existe en el Flash.
