# Sprint 32, T8: traducción del lote trb

Agente: `s32_t8-trb` (Haiku). Rama `s32-trb`, worktree `pippop-wt/s32-trb`.

## Ficheros traducidos

Todos en `client/tools/pipeline/lang-translate/batches/`. Solo cambia el campo `es`.

| Fichero | Cadenas |
|---|---|
| `dialog-2.json` | 399 |
| `dialog-3.json` | 397 |
| `items-2.json` | 388 |
| `items-3.json` | 388 |
| `effects-1.json` | 121 |
| `itemsets-1.json` | 42 |
| `maps-1.json` | 64 |
| **Total** | **1.799** |

Ningún `es` queda en `null`. Se conservan `k`, `fr` y el orden de todos los items. El formato es el de los lotes originales (una línea por item y glosario en líneas compactas), así que el diff de cada fichero es de una línea por cadena.

## Comprobación de marcadores

Un script comprueba para cada item:

- Que `es` tenga los mismos marcadores que `fr` (`%1`, `#1`, `{nombre}`, `{~…}`, etiquetas `<…>`, `[NO_TRAD]` y `\n`), en el mismo número y con el mismo orden de aparición.
- Que los espacios del principio y del final coincidan.
- Que cada nombre del glosario presente en `fr` aparezca en `es` con la forma española obligatoria.

Resultado: 1.799 items revisados, 0 marcadores perdidos o cambiados, 0 espacios distintos. El único aviso es un falso positivo: `Astrub` aparece dentro de «Astrubien» en `items-3`, y la traducción usa «astrubiano», que es lo correcto.

Dos correcciones de nombres del glosario tras la primera pasada: «Pioufe la Maquillée» pasó a «Pido el Greñas» en `items-2`, y «Marquis» y «Scorbute» pasaron a «Marquís» y «Scorbuto» en `dialog-3`.

## Caso a revisar en merge

En `effects-1`, las cadenas con `{~1~2 à }` se han traducido como `{~1~2 a }`, siguiendo la regla 4 del README (el código tras `{~` se queda y el texto dentro se traduce). Si `merge` compara los marcadores de forma estricta, esas cuatro cadenas (ítems 0 a 3) se rechazarán. Conviene confirmarlo antes de cerrar T8.

## Diez ejemplos elegidos al azar

1. `items-2`. FR: Ce vaccin protège efficacement contre le rube, mais ses effets se dissipent très vite. Il faut donc le renouveler toutes les semaines. ES: Esta vacuna protege eficazmente contra la rabia, pero sus efectos se disipan muy pronto. Hay que renovarla, por tanto, cada semana.
2. `dialog-2`. FR: Parler à Gormor l'Équarrisseur. ES: Hablar con Gormor el Desollador.
3. `items-2`. FR: Cette vieille peluche doit bien appartenir à quelqu'un, mais qui ? Demonis : accepte la recherche auprès du destinataire avant de combattre, puis rapporte-lui cet objet personnel. ES: Esta vieja peluche debe de pertenecer a alguien, pero ¿a quién? Demonis: acepta la búsqueda con el destinatario antes de combatir, luego entrégale este objeto personal.
4. `items-3`. FR: Troisième Fragment de Terre. ES: Tercer Fragmento de Tierra.
5. `dialog-2`. FR: Faire consigner : Finir la quête Monarchie parlementaire. ES: Registrar: Terminar la misión Monarquía parlamentaria.
6. `dialog-2`. FR: Rapporter 1 Echantillon de sang de La Bête à Albert Paisse. ES: Entregar 1 Muestra de sangre de La Bestia a Albert Paisse.
7. `items-3`. FR: Résidu d'alchillusion. ES: Residuo de alquilusión.
8. `effects-1`. FR: Dommages Air : 28 à 30. ES: Daños de Aire: 28 a 30.
9. `items-2`. FR: Ce coupon indique à quand remonte votre dernier combat dans la cave de la taverne du Paradis Frigostien. Demonis : renouvelé lors du traitement persistant de l'entrée au combat du Fight club, même perdu. Sept jours complets depuis cette date ; une reprise serveur différée peut retarder la prochaine tentative, jamais l'avancer. ES: Este cupón indica cuándo fue vuestro último combate en el sótano de la taberna del Paraíso Frigostiano. Demonis: se renueva durante el tratamiento persistente de la entrada al combate del Fight club, aunque se pierda. Siete días completos desde esa fecha; una reanudación diferida del servidor puede retrasar el próximo intento, nunca adelantarlo.
10. `items-2`. FR: Avec ces crampons aux pieds, impossible de glisser. Par contre, ils n'empêchent pas de marcher dans une crotte de mansot ni de se lever du mauvais pied. Vous voilà prévenu. ES: Con estos crampones en los pies, es imposible resbalar. En cambio, no impiden pisar una caca de mansot ni levantarse con el pie izquierdo. Quedáis advertido.

## Notas

- Se usa español de España con «vosotros» en los textos de juego. Los nombres propios inventados (Laurent Part, Brokkeitri, Givrefoux, Mansot, etc.) se dejan en francés, según la regla 7. Los nombres del glosario se usan en su forma española.
- Los textos de receta y de Demonis conservan sus términos técnicos (PV máx., PA, PM), en línea con la regla 8.
