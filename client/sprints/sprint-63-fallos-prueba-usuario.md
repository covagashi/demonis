# Sprint 63: fallos de la primera prueba del usuario

**Estado:** HECHO (24-nov-2026; informe en `reports/sprint-63.md`). **Depende de:** nada. **Ejecutor:** orquestador con
SONNET por tarea (pantallas React con referencia clara y checks por comando) y OPUS en la T5 y la T8
(tocan el render del mundo y las capturas del oráculo).

## Por qué

El 21-nov-2026 el usuario jugó por primera vez el cliente web de punta a punta, a través de un Worker
de pruebas de Cloudflare, ya retirado (primero contra oracle-1 y después contra el Docker de la Ally), y
fue anotando lo que falla o sobra. Son dieciséis puntos, casi todos de interfaz. Este sprint los arregla todos
antes de seguir con otra cosa. La lista original está en `docs/backlog.md`, «Informes del usuario
(21-nov-2026)»; las capturas que mandó no están en el repo, así que cada tarea describe lo que se ve.

Regla para todo el sprint: Dofus Retro tal cual (`AGENTS.md`, regla 5). Donde el Flash hace algo (la
vista previa del mapa del mundo, los atajos, el retrato), se copia el Flash; donde el cliente nuevo
añadió algo que no está en el Flash y molesta (la pista del doble clic, los atajos siempre a la vista),
se quita.

## Tareas

### Pantallas previas al juego

- **T1. Pantalla de servidores** (`apps/web/src/renderer/screens/ServerSelectScreen.tsx`). SONNET.
  - Al estrechar la ventana del navegador no se redimensiona: el panel se corta por la derecha y quedan
    fuera el apodo, «Cuenta …», la tarjeta «Tus personajes aquí» y el botón «Jugar». Tiene que caber de
    1024x640 en adelante sin barra horizontal, como las demás pantallas previas (`PreGameFrame`).
  - «Tus personajes aquí» enseña un círculo vacío por personaje (hasta 5, `styles.portraits`). El
    servidor no manda los personajes hasta elegir servidor (`AxK` solo trae el número), así que se quitan
    los círculos y queda el texto con el número.
  - El doble clic sobre la tarjeta del servidor (`onDoubleClick`) no entra: averiguar por qué (el primer
    clic puede rehacer la tarjeta y perder el segundo) y arreglarlo. La pista «Doble clic o Intro sobre un
    servidor para entrar» (`servers.hint`) se quita; queda la nota de apoyo si hay Ko-fi.
- **T2. Creación de personaje** (`CharacterCreateScreen.tsx`, `ClassSpells.tsx`, `classes.ts`). SONNET.
  - La descripción del hechizo elegido se pinta dentro de la tarjeta de la clase, debajo del texto de la
    clase (recuadro «Teleportación, 5 PA, Alcance 1 a 3»), y empuja todo. Tiene que salir como aviso
    flotante (el `HudTip` o el tooltip del sistema de diseño) al pasar o pulsar el icono, sin mover nada.
  - El personaje de la vista previa (`ActorPreviewCanvas`) es demasiado grande y queda cortado detrás de
    la tarjeta: más pequeño, entero y sin tapar el texto.
  - No se separan las clases en «Dofus» y «Demonis»: una sola lista, sin la etiqueta de origen
    («Dofus») en la tarjeta.
  - Al elegir una clase de Demonis (moderna) no salen sus 21 hechizos: `classSpellIds` lee
    `lang.classes.G[id].s`, que para las clases modernas no existe o viene corto. Sacarlos de donde los
    tenga el pipeline (`tools/pipeline/i18n/demonis-modern.es.json` o el registro de clases modernas del
    servidor, `demonis_modern_class_registry`) y enseñar los 21 con sus iconos.

### HUD y mundo

- **T3. Retrato del HUD sin cara** (`packages/ui/src/hud/Portrait/Portrait.tsx`). SONNET.
  El círculo del retrato sale vacío (fondo oscuro, sin la cara del personaje), con la vida, los PA, los
  PM y el nivel alrededor bien. Comprobar de dónde sale la imagen (artwork de la clase y el sexo, o la
  cabeza del sprite) y por qué no llega en el build web: ruta de assets, carga diferida o un fallo del
  `SafeImage`.
- **T4. Atajos de teclado siempre a la vista** (`QuickBar`, `SideMenu`, `SystemButtons`). SONNET.
  Las etiquetas de tecla (I, S, C, M, Q, «Intro» en la columna de botones y 1 a 0 en la barra de
  accesos) salen siempre. Se enseñan solo al pasar el ratón (en el aviso del botón) o mientras se
  mantiene una tecla de ayuda, y nunca en táctil. Opción en la configuración para dejarlas fijas.
- **T5. La barra inferior bloquea el mapa** (`QuickBar`, `MovableBar`, `FloatingHud`). OPUS.
  La barra de accesos de abajo tapa las celdas del borde inferior del mapa y no se puede caminar ni pulsar
  ahí (ni cambiar de mapa por abajo). Opciones, por este orden: que la franja vacía de la barra deje
  pasar los clics al mundo (`pointer-events: none` salvo en los huecos), que el mundo reserve la altura
  de la barra, o que la barra se pueda plegar. Comprobar con un e2e de `test:ui` que un clic en una
  celda de la última fila mueve al personaje y que el borde inferior cambia de mapa.
- **T6. Subir el nivel de los hechizos** (`packages/ui/src/panels/spells/SpellsPanel.tsx`,
  `SpellSheetWindow.tsx`). SONNET. El usuario no encuentra cómo subir un hechizo. La intención existe
  (`upgradeSpellIntent`, `SB`, regla `canUpgrade`) pero no se ve en la interfaz o no está donde la pone
  el Flash (botón «Subir» con el coste en puntos de hechizo en la ficha del hechizo). Hacerla visible con
  los puntos disponibles y el coste, deshabilitada con el motivo cuando no se puede.
- **T7. Mapa del mundo sin vista previa** (`packages/ui/src/panels/worldMap/WorldMapWindow.tsx`).
  OPUS. El Flash enseña la vista previa de cada mapa (la imagen pequeña del mapa) al pasar el ratón por
  él en el mapa del mundo; aquí no sale. Copiar el comportamiento del Flash con su captura del oráculo
  (`CAPTURAS.md`).

### Logros

- **T8. Ventana de logros con la interfaz antigua y en francés**
  (`packages/ui/src/panels/achievements/AchievementsWindow.tsx`). OPUS.
  - La ventana no sigue el sistema de diseño de la W12 (cabecera, pestañas, botones naranjas
    grandes): pasarla al estilo de las demás ventanas de la v9.
  - Categorías y logros salen en francés («Progression», «Donjons / Boss», «Monstres», «Méta-succès»,
    «Métiers», «Exploration»; «Débutant», «Atteindre le niveau 10.»). Traducirlos al español en el pipeline
    (`tools/pipeline/i18n`, como el bestiario y las clases modernas del sprint 46) para los 238 logros de
    la 1.14.8, y sin dejar ningún texto francés en la ventana.
- **T9. «Recuperar todo» de las recompensas no funciona** (`AchievementDialogs.tsx`, intención
  `achievementClaimAll`). SONNET. El botón no recoge nada. Ver qué paquete manda y qué contesta el
  servidor (e2e del bot contra el Docker, como `sprint27-achievements`), y arreglar el lado que falle.

### Servidor

- **T10. Mensajes automáticos en francés** (servidor). SONNET. Cada 20 minutos el game manda a todos
  «(Message Auto) : Si vous avez des questions sur Demonis, n'hesitez pas a allez voir le wiki sur le
  site.» (`WorldPub.kt`, textos de la tabla `demonis_login.pubs`, que cargan los volcados). Los tres
  textos de la tabla son de Demonis y no valen para Pippop (hablan de un wiki y de un canal de Discord
  que no son los nuestros, y de `.fightdeblo`). Cambiar el prefijo a «(Mensaje automático)» y poner
  textos en español de Pippop con una migración del servidor (el Discord es
  `https://discord.gg/3XDhuAxR9V`), o vaciar la tabla si el usuario prefiere no tener anuncios. Commit
  con prefijo `server:`.

### Cierre

- **T11.** Capturas de `test:ui` regeneradas por tarea (no al final) y revisadas, `pnpm check` y
  `pnpm test:ui -- --trace off` en verde, e2e del bot afectados (`sprint27-achievements` y los de la T9 y
  la T10) contra el Docker, informe en `reports/sprint-63.md`, sección de `docs/backlog.md` marcada
  RESUELTO, commit y push.

## Comprobaciones

- La pantalla de servidores cabe entera a 1024x640 y a 1920x1080 (captura de cada una).
- Ninguna cadena en francés en la creación de personaje, la ventana de logros ni el chat del sistema.
- Las clases modernas enseñan 21 hechizos en la creación.
- Un clic en la última fila del mapa mueve al personaje con la barra de accesos abierta.
- «Recuperar todo» deja el contador de recompensas en 0 (e2e contra el Docker).
- `pnpm check` y `pnpm test:ui -- --trace off` en verde.
