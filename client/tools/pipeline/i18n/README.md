# i18n: tablas de traducción de los datos de Demonis

Sprint 46. Los datos propios de Demonis (catálogo de las clases modernas, bestiario, Gladiatrool) vienen
en francés; cada etapa del pipeline que los genera los pasa al español con una tabla de este directorio.
El lang (`assets-out/lang/es`) se traduce aparte: `../lang-translate/` para las claves que el español no
trae y `../lang-es-fixes.json` para las que trae en francés.

| Fichero | Etapa | Qué traduce |
|---|---|---|
| `demonis-modern.es.json` | `demonis-modern-spells` | Clases, especialidades, nombres y descripciones de hechizo, plantillas de efecto y texto de efecto (`row[n][m][7]`) |
| `demonis-bestiary.es.json` | `demonis-bestiary` | Lo que el lang no resuelve: familias, zonas, nombres de monstruos y objetos que no están en el lang |
| `demonis-gladiatrool.es.json` | `demonis-gladiatrool` | Nombres y descripciones de hechizos, enemigos, recompensas, tónicos y armas que no están en el lang |
| `demonis-achievements.es.json` | `demonis-achievements-texts` (sprint 63, en `data`) | Categorías (`categories`), nombres propios sin lang (`names`) y plantillas (`templates`) de los logros de `02-game/achievements/catalog.json`; salida en `demonis/achievements/texts.es.json`, que el cliente aplica a lo que manda el servidor |
| `french-exceptions.json` | todas y la guardia | Nombres propios con letras del francés (`names`) y textos que no ve el jugador (`texts`) |

## Formato

```json
{ "<sección>": { "<texto francés>": "<texto español>" } }
```

- La clave es el texto francés tal cual (sin espacios al principio ni al final). La sección la fija la
  etapa (por ejemplo `names`, `descriptions`, `effects`).
- Una clave puede ser un patrón: los números del francés pasan a `#1`, `#2`... en orden, y el español
  los coloca donde toque: `"#1 à #2 dommages Feu": "Daños: #1 a #2 (fuego)"`. Los `#1` de las
  plantillas de efecto del juego (`#1{~1~2 à }#2`) no son números y se quedan tal cual.
- Lo que falta en la tabla y el detector marca como francés sale en
  `assets-out/_build/i18n-missing/<tabla>.json` (mismo formato, con el español a `null`) y la etapa
  termina con error. Se traduce, se pega en la tabla y se vuelve a lanzar la etapa.
- Inventario de todo lo que queda en francés: `pnpm pipeline textos-frances` (`docs/textos-frances.md`).

En `demonis-achievements.es.json` las plantillas llevan además huecos de nombre (`{n}`, `{m}`): «Vaincre le {n} dans son donjon.». El hueco se rellena con el nombre español del lang (monstruo, oficio o subárea del objetivo, o por texto), con `names` o con el nombre ya traducido de otro logro; lo que no se resuelve no se adivina y la etapa falla.

## Glosario (español del lang de Ankama)

| Francés | Español |
|---|---|
| dommages, dégâts | daños |
| Dommages : X à Y (feu) | Daños: X a Y (fuego) |
| PA, PM, PO | PA, PM, alcance (la PO de un efecto: «alcance») |
| PV, PDV, points de vie | PDV, puntos de vida |
| Feu, Eau, Terre, Air, neutre | fuego, agua, tierra, aire, neutral |
| lanceur | lanzador |
| cible | objetivo |
| case, cellule | casilla |
| tour (de jeu) | turno |
| relance | intervalo de lanzamiento (el lang: «Núm de turnos entre dos lanzamientos») |
| portée | alcance |
| ligne de vue | línea de visión |
| mêlée / à distance | cuerpo a cuerpo / a distancia |
| coup critique | golpe crítico |
| soin(s), soigne | curación (curaciones), cura |
| vol de vie, vole | robo de vida, roba |
| bouclier | escudo |
| état | estado |
| invoque, invocation | invoca, invocación |
| repousse, pousse / attire / fait avancer / fait reculer | hace retroceder, empuja / atrae / hace avanzar / hace retroceder |
| dommages de poussée | daños de empuje |
| téléporte | teletransporta |
| Fuite, Tacle | Huida, Placaje |
| Puissance, Vitalité, Sagesse, Prospection | Potencia, Vitalidad, Sabiduría, Prospección |
| Érosion | Erosión |
| Résistance(s) | Resistencia(s) |
| dommages finaux | daños finales |
| zone, croix, anneau, demi-cercle, ligne | zona, cruz, anillo, semicírculo, línea |
| glyphe, piège | glifo, trampa |
| ennemi, allié | enemigo, aliado |
| Bombe, Mur, Combo | Bomba, Muro, Combo |
| tourelle, Évolution | torreta, Evolución |
| portail | portal |
| Rage, Proie | Rabia, Presa |
| rune | runa |
| Masque | Máscara |
| Lance Immortelle | Lanza Inmortal |
| état Pesanteur | estado Pesadez |
| salle (de mazmorra) | sala |
| donjon | mazmorra |

Reglas de estilo: español de España, con tildes, signos de apertura (¿ ¡) y comillas «así»; sin guiones
largos (el `—` del francés pasa a dos puntos, coma o paréntesis) ni emojis. Los nombres de monstruo,
objeto, hechizo o lugar que existen en el lang español se toman de ahí; los inventados por Demonis se
traducen si son descriptivos («Bombe à Eau»: «Bomba de Agua») y se dejan si son nombres propios.
