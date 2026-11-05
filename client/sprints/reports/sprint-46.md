# Informe del sprint 46: todo el juego en español

**Estado:** HECHO (5-nov-2026). Ejecutor: Opus 5.5 (orquestador; revisión de la terminología de combate y
nombres de los hechizos modernos). Traducciones por lotes con Sonnet 5.5: `s46_t2` (catálogo moderno),
`s46_t3` (Gladiatrool y primera pasada del lang), `s46_t3b-1` a `-3` (resto del lang) y `s46_t4` (servidor,
en un worktree propio). Ningún agente escribió en el árbol salvo `s46_t4` en su rama.

## Qué se hizo

- **T1. Inventario.** Detector `tools/pipeline/src/i18n/french.ts` con dos pruebas: palabras, letras y
  elisiones del francés (`è`, `ç`, `-ée`, `l'`), con las palabras españolas restando y umbral de 1 en
  textos de hasta 4 palabras; y un diccionario con los textos del lang francés cuya traducción oficial es
  otra («Larve Bleue»), sin los que en otra clave son el español oficial. Etapa
  `pnpm pipeline textos-frances` que escribe `docs/textos-frances.md`. Excepciones en
  `tools/pipeline/i18n/french-exceptions.json`: `names` (nombres propios con letras francesas, se quitan
  antes de puntuar) y `texts` (notas internas de `tonics.json`, «Inferno»).
- **T2. Clases modernas.** `tools/pipeline/i18n/demonis-modern.es.json`, que aplica la etapa
  `demonis-modern-spells` en origen: clases, especialidades (decisión 28), los 154 nombres de hechizo,
  139 descripciones, 35 plantillas de efecto de `getEffectText` y 100 textos de efecto de `row[n][m][7]`
  (patrones con `#1`: «#1 à #2 dommages Feu» -> «Daños: #1 a #2 (fuego)»). Al traducir la plantilla y no la
  línea formateada, una entrada sirve para todos los rangos.
- **T3. Bestiario, Gladiatrool y lang.**
  - Bestiario (`src/data/bestiary-i18n.ts`): nombres de monstruo y objeto por id del lang español; áreas,
    subáreas, razas y superrazas por el par francés/español del lang; el resto (familias sin raza, zonas,
    contenido de Osavana que no está en el lang, «Non exposée») con `i18n/demonis-bestiary.es.json`.
    Las zonas «X - Salle N» y «Osavane, A, B» se traducen por partes. El texto de búsqueda (`fold`) sale
    del español.
  - Gladiatrool: `i18n/demonis-gladiatrool.es.json` más las traducciones oficiales del lang (monstruos,
    hechizos, objetos, monturas). `nn` se recalcula desde el nombre español.
  - Lang: `tools/pipeline/lang-es-fixes.json` (880 claves), que `data-lang` aplica siempre. Son claves
    que el lang español de Demonis trae en francés y que `lang-translate` no ve porque no son copias de
    `fillMissing`: Koliseo, ornamentos, mimibiote, `INFOS_206`, descripciones con «Adaptation Demonis»,
    misiones y diálogos de Osavana, sets, y el «à» que quedó en 11 plantillas de efecto
    («Roba #1{~1~2 a }#2 PM»).
- **T4. Servidor** (rama `worktree-agent-a69480ab37b945cfc`, commit `2ea020d5`, más un repaso del
  orquestador). Unos 350 literales de 41 ficheros, sin tocar el protocolo: respuestas de MJ
  (`CommandAdmin.kt`), Héroes (`YHT`/`YHQ`), Frigost (`.exploration` y sus 44 zonas), craft, Bouclier
  Runique (mensajes, rarezas y etiquetas de `game/config/rune-shield-policy.json`), Gladiatrool (errores
  que llegan como «Gladiatrool : <mensaje>»), `French.kt`, `EventSmiley`, `.autopilot`, `.edge`, puntos
  de tienda, guardián de Amakna y el mensaje de bienvenida (`options.start.message`, escrito como
  `¡...` porque `Properties.load` lee en ISO-8859-1). Las palabras de comando que el servidor
  compara (`.edge gauche|droite|haut|bas`, `.bouclier ajouter`, `.exploration retour`) se quedan.
  Cliente: `heroes/messages.ts` reconoce los textos nuevos y `resetCharacter` del bot acepta
  «ha sido teletransportado».
- **T5. Guardia.** `tools/pipeline/test/rc/french-guard.rc.test.ts`: `OUT/demonis` y el lang `es` sin
  texto que el detector marque. Tests unitarios en `test/unit/french.test.ts`.

## Comprobaciones

```
pnpm pipeline textos-frances
  textos-frances: 2064 cadenas (demonis 0, lang 0, server 2064)
npx vitest run --project pipeline-rc test/rc/french-guard.rc.test.ts test/rc/demonis-modern-spells.rc.test.ts
  french-guard 2/2, demonis-modern-spells 3/3
pnpm check
  Test Files 456 passed (456), Tests 3760 passed (3760)
pnpm test:ui sprint27-encyclopedia, sprint28-dual-class, sprint46-modern-spells
  7 passed (más los 93 del catálogo)
cd server && ./gradlew build detekt
  BUILD SUCCESSFUL (ver «Servidor»)
```

Las 2064 cadenas del servidor son literales que no llegan al jugador o que la lógica compara: datos de
grados de las clases modernas (`feature/modernclass/**`, unas 1900: `PortalRuntimeCatalog` los analiza
con regex), claves de configuración, SQL, logs, errores de carga del arranque y los `*SelfTest.kt`. La
guardia de la T5 cubre las salidas del pipeline; para el servidor, la lista de lo no tocado y su motivo
está en la entrega de `s46_t4` (resumen en «Pendiente»).

### Servidor

`s46_t4` pasó `./gradlew build detekt` en su rama (`BUILD SUCCESSFUL in 21m 18s`; actualizó dos ids de
`detekt-baseline.xml` que llevan el texto de un `require`). Tras unir la rama y el repaso del orquestador
se volvió a lanzar. El primer intento falló en `:game:detekt` por cuatro ids del baseline con el texto de
un `throw` de Gladiatrool traducido; con el baseline al día:

```
cd server && ./gradlew build detekt
BUILD SUCCESSFUL in 3m 18s
49 actionable tasks: 18 executed, 31 up-to-date
```

### Capturas (revisadas, `-linux`)

- `apps/web/e2e/visual/sprint46-modern-spells.spec.ts` (nuevo): ventana de Hechizos de un Zobal
  (Brincadeira, «Inflige daños de fuego y modifica el alcance...», «Daños: 10 a 12 (fuego)», «-3 de
  alcance») y de un Tymador (Explobomba, Tornabomba, Bomba de Agua, descripción y efectos de combo).
- `sprint28-dual-class` (especialidad «Máscaras - escudos», «Catalepsia»).
- `sprint27-encyclopedia`: bestiario de jefes, drops («Cola de Glourséleste», «No indicada») y ficha de
  objeto.

## Desviaciones

- **Bestiario de 1440 a 1457 monstruos.** Al regenerarlo con el RC actual (XML del 23-oct, con Osavana)
  entran 17 monstruos y 3 jefes nuevos; `assets-out` aún tenía el índice de septiembre. Se actualizan las
  cifras de `game-core/test/bestiary/filter.test.ts` y de `sprint27-encyclopedia.spec.ts`; Glourséleste
  pasa de la página 3 a la 4 de jefes por el orden alfabético en español.
- **Excepciones de texto además de nombres propios:** tres notas internas de `tonics.json` (procedencia y
  reglas, que el cliente no carga) y «Inferno», nombre de hechizo igual en los dos idiomas que el
  diccionario confunde.
- `data-lang.rc.test.ts`: 3 tests fallan («record counts», «json equals python reference», «total size»)
  y ya fallaban antes de este sprint: comparan con las cifras del pack anterior y con el lang sin
  completar (`fillMissing`, sprint 32). No los toca el 46.
- `LoginScreen.test.tsx` y `PlusMenu.test.tsx` fallaron una vez por tiempo con la máquina regenerando el
  bestiario; pasan solos y en el `pnpm check` final.

## Decisiones de impacto bajo

Anotadas en `docs/decisions.md` (sprint 46, 1 a 3): nombres españoles para los 154 hechizos modernos;
criterio para los nombres inventados de Demonis («Supervizhuevo», «Osavana», «Déchireuse» se queda); y
el fichero de correcciones del lang, que cierra la pregunta 4 del sprint 16. `docs/server-issues.md`:
resueltos los textos de MJ y de Héroes en francés.

## Pendiente

- Literales de `feature/modernclass/**` del servidor: no llegan al cliente (el catálogo sale de
  `loader.swf` ya traducido), pero si algún día se muestran hay que cambiar a la vez la lógica que los
  analiza.
- Tres literales que la lógica compara y conviene revisar antes de traducir: `Constant.kt:648` («Pierre
  d'âme»), `GladiaQuests.kt:258` («sakaï») y los errores de carga de Gladiatrool (solo log).
- Las capturas de Firefox y Safari se miran a mano (`docs/qa-release.md`) en la próxima publicación.
