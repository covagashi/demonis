HECHO

# Sprint 22: PNJ, diálogos, tiendas, intercambio y banco

Estado: **HECHO** (23-oct-2026). Hechas T1 a T10, la revisión final (`s22_final`, Opus 5.5) con una ronda y el
arreglo de precios que decidió el usuario. Los tres criterios de aceptación pasan.

**Dependencias.** 21 en `HECHO`.

| Tarea | Ejecutor | Commits | Estado |
|---|---|---|---|
| T1 capturas | `s22_t1` (Sonnet 5.5) | worktree, `61cc5198` (merge `f83eedb6`) | HECHO |
| T2 diálogo en el núcleo | `s22_t2` (Sonnet 5.5) | worktree, `20e6c46d` (merge `0e5dc42f`) | HECHO |
| T3 intercambio, tienda y banco | `s22_t3` (Sonnet 5.5) | worktree, `060f4eda` (merge `8e1c7179`) | HECHO |
| T4 Transferir todo y Ordenar | `s22_t4` (Sonnet 5.5) | worktree, `9a1f5f1c` (merge `5f9e7dad`) | HECHO |
| T5 menú de PNJ | `s22_t5` (Sonnet 5.5); test, orquestador | worktree, `21a7fbd6` (merge `79ccfb42`); `3d4dc24c` | HECHO |
| T6 ventana de diálogo | `s22_t6` (Sonnet 5.5) | worktree, `81d2914d` (merge `b3c8546c`) | HECHO |
| T7 tienda de PNJ | `s22_t7` (Sonnet 5.5) | worktree, `6910575b` (merge `27dc6fad`) | HECHO |
| T8 intercambio con jugador | `s22_t8` (Sonnet 5.5) | worktree, `66a463d1` (merge `eaff4978`) | HECHO |
| T9 banco y cofre | `s22_t9` (Sonnet 5.5) | worktree, `5647d1c6` (merge `0119d233`) | HECHO |
| T10 e2e con dos cuentas | `s22_t10` (Sonnet 5.5) | `main`, `5d7536b1` | HECHO |
| Revisión final y visual de T6 a T9 | `s22_final` (Opus 5.5) | `main`, `dea3a322` | HECHO |
| Precios del servidor (decisión 5) | `s22_prices` (Sonnet 5.5) | `main`, `9cb4fea5` | HECHO |

T4, T7 y T8 se cortaron por el límite de uso y se reanudaron desde donde iban. La revisión visual de T6 a T9
la hizo `s22_final`.

## T1: capturas

Notas completas en `sprint-22-t1.md`.

| Uso | Mapa | Plantilla | Detalle |
|---|---|---|---|
| Banco | 1674 [2,-2] | 100 | La respuesta 259 abre el banco |
| Tendero | 464 [2,-1] | 464 | |
| Diálogo con argumentos | 10298 | 875 | `DQ3766;<nombre>|3397` |

- **Formatos reales de la 1.8.102:**
  - el `EL` de una tienda no termina en `|` ni trae precio;
  - el `EL` del banco es `ELO…;;G<kamas>`;
  - `Im020` solo llega si el coste es mayor que 0;
  - un depósito parcial crea un guid nuevo.
- **Rachet & B(l)ank:** está en el mapa 7411 y su `EL` llega vacío. La recompra va por `ER19`.
- **20 `EMO+` y 20 `EMO-` seguidos:** se confirmaron todos, en orden y sin antiflood. Por eso
  `MAX_IN_FLIGHT = 4` (pregunta 4).
- **`EREO` espurio:** `ER19`, `ER17` y `ER20` mandan un `EREO` tras el `ECK`. Es así también en el Java y el
  cliente lo ignora.

## Test primero (T2)

`dialog.test.ts` dio 5 de 5 en rojo (sin parser de `DCK`, `DQ` ni `DV`). El test del núcleo no cargaba,
porque faltaba el selector.

## Núcleo y ventanas

- **Diálogo:** `DialogState`, `selectDialogView` con el lang real (`dialog.D.q` y `dialog.D.a`,
  comprobados) y las intenciones `talkTo`, `answer` y `leaveDialog`.
- **Tienda, banco e intercambio:** `ParseContext.exchangeType` fija el tipo. Se amplió `ExchangeState`
  con `shop`, `storage`, `npcId` y `shopResult`, sin romper la transferencia entre héroes del sprint 20.
- **Lotes:** `planTransfer`, `createBatchRunner` (`MAX_IN_FLIGHT = 4`, confirmación leída del estado),
  `sortView` y el orden por sesión en memoria (pregunta 3).
- **Menú de PNJ:** sigue el orden del lang y el doble clic es «Hablar».
- **Ventanas:** cuatro, todas según las maquetas v11 y v14.

| Ventana | Captura (Linux) |
|---|---|
| Diálogo | `sprint22-dialog` |
| Tienda | `sprint22-shop` |
| Intercambio | `sprint22-trade` |
| Banco | `sprint22-bank` |

Diferencias aceptadas:
- **Diálogo:** las respuestas no llevan las etiquetas «Fin», «Oficio», «Boda» ni el coste, porque ni el
  `DQ` ni el lang las traen (backlog). El retrato de la captura es el del PNJ del escenario.
- **Tienda:** es una lista con pestañas, como la maqueta, y no tres columnas.
- **Intercambio:**
  - la bolsa es la tercera columna de la ventana;
  - el botón es «Validar» y no «Listo»;
  - las casillas miden 40.
- **Banco:**
  - añade búsqueda, categoría, orden y «Transferir todo», que pide el sprint;
  - «Cofre» no se distingue en el protocolo: los dos son `ECK5`.

## Revisión final

1. **Retirada parcial de una oferta.** El `EmKO+` de 4 campos se rechazaba. Ahora se acepta y conserva la
   rareza. Test en rojo antes.
2. **«Rechazar» o cancelar una petición pendiente.** El servidor no contesta a quien la rechaza, así que
   `leaveExchange` limpia el estado en local. Test en rojo antes.
3. **Acciones 5 y 6 del menú de PNJ.** Abren el mercadillo (`ER10`/`ER11`, sprint 25), no la tienda: salen
   deshabilitadas.
4. **Capturas inestables.** El modo réplica seguía mandando líneas del escenario con el reloj real. Se
   cortan en `REPLAY_CUT_T = 5000`.
5. **Iconos de la tienda.** Salían al 50 %; corregido.

## Precios de PNJ (decisión del usuario, 23-oct-2026)

El servidor cobra `item_template.prix` (`GameClient.java:3519`) y paga `prix / 10` al vender
(`Player.java:3379`). El Flash mostraba el `p` del lang, que difiere de `prix` en 1.802 plantillas. El usuario
eligió que el cliente lea `prix` (pregunta 5).

- **Etapa del pipeline:** `pnpm pipeline item-prices` lee el dump
  `Demonis/00-kit/db-1.43.7/demonis_game.sql` y escribe `assets-out/data/item-prices.json`, con 12.216
  plantillas.
- **Tienda:** usa ese precio. Si una plantilla falta, cae al del lang y lo marca «Precio sin confirmar».

## Comandos y salida

```
pnpm check                                          # 286 ficheros, 2059 tests, exit 0
pnpm exec playwright test --project=ui sprint22     # 4 passed (tres pasadas seguidas tras la revisión)
pnpm exec vitest run --project e2e sprint22         # 1 passed (dos ejecuciones de T10 y una de la revisión)
pnpm pipeline item-prices                           # 12216 precios
node sprints/_decisiones.cjs . --check              # al día
```

El e2e cubre:
- un intercambio de un objeto y 10 kamas con `EVa` en los dos lados;
- el banquero hasta `ECK5`;
- 3 objetos al banco y de vuelta con `BatchRunner`;
- compra y venta en el tendero.

Restaura el mundo por SQL. Con varios agentes a la vez, algunas pasadas de `pnpm check` dieron timeouts de UI
ajenos, que pasan al repetirlos.

## Desviaciones

- Los reducers y selectores están en `reducers/` y `selectors/` (no en `state/`).
- Las ventanas están en `packages/ui/src/panels/{dialog,shop,trade,storage}`.
- No hay `fixtures/scenarios/sprint22-*.jsonl`: las specs montan el escenario en memoria a partir de
  `sprint21-character.jsonl` y de líneas de los goldens.
- El test `parses npc shop EL with trailing pipe` conserva su nombre, pero prueba el formato real sin `|`
  final.

## Pendiente

- La etapa `item-prices` no forma parte de `pnpm pipeline all`: hay que lanzarla en cada checkout (backlog).
- Capturas de Windows y macOS (regla 10).
- No hay golden real del `EmKO+` de 4 campos ni del `EV` sobre una petición pendiente.
- Mejoras opcionales de la revisión: foco y alto de los botones de la tienda, y aviso de error que no se
  borra al cambiar de pestaña.
