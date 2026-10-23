HECHO

# Sprint 20: Héroes II

Estado: **HECHO** (23-oct-2026). Hechas T1 a T13, el cableado de los orquestadores en la app (`s20_wire`) y
la revisión final con revisión cruzada de T6 a T9 (`s20_final`, Opus 5.5) en una ronda. Los cuatro criterios
de aceptación pasan.

Queda pendiente del usuario la aprobación del diseño de las formaciones (pregunta abierta 2, firmada:
«el usuario lo aprueba con las capturas de T11 antes de cerrar el sprint»). El usuario pidió el 22-oct-2026
avanzar sin parar y decidir por heurística, así que el sprint se cierra con el diseño propio de T7. Si no lo
aprueba, el cambio está aislado en `formation.ts` y en `docs/heroes-formations.md`.

**Dependencias.** 17 y 19 en `HECHO`; 18 en `PARCIAL` solo por la comparación con el cliente Flash.

| Tarea | Ejecutor | Commits | Estado |
|---|---|---|---|
| T1 contrato y vista de pelea por sesión | `s20_t1` (Opus 5.5) | `main`, `bfe684f` | HECHO |
| T2 capturas | `s20_t2` (Sonnet 5.5) | worktree, `0d24a23` (merge `587a337`) | HECHO |
| T3 `YHT`/`YHQ`, `TeamClient` y foto | `s20_t3` (Sonnet 5.5) | worktree, `5d66c53` (merge `87223d9`) | HECHO |
| T4 grupo, intercambio e inventario | `s20_t4` (Sonnet 5.5) | worktree, `8f2eeb5` (merge `91cb7e6`) | HECHO |
| T5 eventos de pelea y aviso | `s20_t5` (Sonnet 5.5) | worktree, `e71c4e1` (merge `7478d40`) | HECHO |
| T6 planificador | `s20_t6` (Opus 5.5) | worktree, `1740efc` (merge `d477c34`) | HECHO |
| T7 formaciones | `s20_t7` (Opus 5.5) | worktree, `cd9693b` (merge `aaae1a8`) | HECHO (aprobación del usuario pendiente) |
| T8 seguimiento a pie | `s20_t8` (Opus 5.5) | worktree, `6332c02` (merge `ffe9f22`) | HECHO |
| T9 transferencia | `s20_t9` (Opus 5.5) | worktree, `3adab1b` (merge `f6dbd92`) | HECHO |
| T10 misiones y comandos | `s20_t10` (Sonnet 5.5) | worktree, `c38b1fb` (merge `2a11fe2`) | HECHO |
| T11 panel Equipo, seguimiento y cola | `s20_t11` (Opus 5.5) | worktree, `5a70128` (merge `64fcf58`) | HECHO |
| T12 pestaña Inventarios | `s20_t12` (Sonnet 5.5) | worktree, `1735e61` (merge `a21a5cc`) | HECHO |
| Cableado en la app | `s20_wire` (Opus 5.5) | `main`, `65f3ea4` | HECHO |
| T13 e2e | `s20_t13` (Sonnet 5.5) | `main`, `55118b5` | HECHO |
| Revisión final y cruzada de T6 a T9 | `s20_final` (Opus 5.5); orquestador | `main`, `6a79917` y el commit de este informe | HECHO |

La revisión cruzada de T6 a T9 la hizo `s20_final` en lugar de un revisor por tarea. A mitad del sprint se
agotó el límite de uso y se cortaron T2, T8 y T11; se reanudaron desde donde iban, sin perder trabajo.

## T2: capturas

Hay 14 ficheros grabados contra el Docker con `tools/bot/scripts/record-sprint20.ts`; las notas completas
están en `sprints/reports/sprint-20-t2.md`.

- PNJ de misión: mapa 10305, celda 277, plantilla 876, pregunta 3772 y respuesta 3400 (misión 188).
- Monstruo: Larve Bleue (31, nivel 2), con `SPAWN 31,2,2`.
- Entrada de los esclavos en la pelea: reciben `GJK` solos entre 3 y 12 ms tras el ataque de la
  principal, antes que ella; en T13 fueron 29 y 96 ms.
- `.controlinvo`: el dueño recibe `AI-2` y `Aa-2` en el turno de la invocación. Confirma la pregunta 1:
  ese turno es controlable.
- Novedad: el servidor Kotlin mezcla textos en español y en francés. `messages.ts` cubre los dos idiomas.

## Test primero (rojo antes de implementar)

| Tarea | Rojo contra el esqueleto | Verde |
|---|---|---|
| T5 | 10 de 10 (`not implemented`; el escenario con `expected [] to deeply equal`) | 10 de 10 |
| T6 | 11 de 11 `not implemented` | 11 de 11 (13 tras la revisión) |
| T7 | 9 de 9 `not implemented` | 9 de 9 |
| T8 | 13 de 13 (los `diffWorld` con el otro héroe aún caminando) | 13 de 13 (16 tras la revisión) |
| T9 | 9 de 9 `not implemented` | 9 de 9 (10 tras la revisión) |

## Formaciones (T7)

Dibujos generados con `tools/bot/scripts/print-formations.ts` a partir de la función real (`M` es el
maestro; `1..9` y `a..z`, el orden de asignación):

```text
compact               circle                    cross
.   .   .   .         .   .   .   .   .         .   .   .   .   .
  b   6   c             j   k   9   a             b   .   .   c
.   3   4   .         .   8   1   2   .         .   7   .   8   .
  8   M   7             i   .   .   b             .   3   4   .
.   2   1   .         .   7   M   3   .         .   .   M   .   .
  a   5   9             h   .   .   c             .   2   1   .
.   .   .   .         .   6   5   4   .         .   6   .   5   .
                        g   f   e   d             a   .   .   9
                      .   .   .   .   .         .   .   .   .   .

line (sin último paso)
.   .   .   .   .   .
  8   .   .   .   .
.   7   .   .   .   .
  .   6   .   .   .
.   .   5   .   .   .
  .   .   4   .   .
.   .   .   3   .   .
  .   .   .   2   .
.   .   .   .   1   .
  .   .   .   .   M
```

`spread` (ejes y diagonales a 2 y a 4) está entero en `docs/heroes-formations.md`.

## Cableado y e2e

- `controller.ts` crea, con el modo Héroes activo, un `TeamClient` por conexión, el panel, el
  planificador, el seguimiento, la preparación por comandos, la transferencia y la sincronización de
  misiones. Lo cierra todo al desactivarlo.
- `YHQE1` sale antes de cualquier `YHT`.
- `WorldHost` recibe los gráficos del seguimiento.
- El atajo `leader` usa el maestro confirmado.

T13, cuatro e2e de bot y uno de Electron:

- **team:** `prepare` deja todas las acciones en `confirmed`. Las secundarias terminan en las celdas
  340 y 339 (destino 325) y cruzan la salida al mapa 9921.
- **fight:** en cada turno de héroe la vista salta a su sesión entre 0 y 40 ms tras el `GTS`, y vuelve a
  `h1` tras `GE`.
- **transfer:** dos pilas en unos 184 ms. Con los personajes en mapas distintos, el rechazo es local y no
  sale ningún paquete.
- **quest:** «Misión sincronizada en 2 héroes».

**¿Hizo falta `ENDFIGHT`?** A veces: no hay ataque determinista. Se manda pasada la ronda 5, en 2 de 5
peleas grabadas; en la revisión final no hizo falta.

Los e2e restauran el mundo por SQL (`tools/bot/src/flows/worldSnapshot.ts`) cuando la pelea cambia XP,
kamas o botín.

## Revisión final

1. **Bug en `transfer.ts`.** Un intercambio terminado antes de empezar se tomaba como respuesta de la
   transferencia nueva. Test `transfer: ignores a finished exchange left from before`, en rojo antes.
2. **Carrera en `HeroesHost.tsx`.** `savePreferences` llegaba tarde al controlador.
3. **Nombres de los tests de T5.** Ahora son los exactos.
4. **Tests añadidos para reglas sin cubrir:**
   - en el planificador, «Detener» y el cambio de identidad a mitad del plan;
   - en el seguimiento, trayecto interrumpido, `legacy` y «Reunir a pie» con el seguimiento apagado.
5. **Duda de impacto alto, decidida por el orquestador** (decisión 20.7). Una respuesta `YHT` con `error`
   a una acción pasa a `uncertain`, como en `team-actions.cjs`, porque la acción pudo ejecutarse. Test
   `TeamClient: rejects error and foreign character replies` cambiado y visto en rojo
   (`expected 'refused' to be 'uncertain'`) antes del arreglo en `team-client.ts`.

## Comandos y salida

```
pnpm check                                             # 257 ficheros, 1786 tests, exit 0
pnpm exec vitest run --project e2e sprint20            # 4 passed
pnpm exec playwright test --project=ui sprint20        # 1 passed
pnpm exec playwright test --project=ui heroes          # 15 passed (6 del 19 y 9 de heroes-ii)
pnpm exec vitest run --project e2e sprint19            # 2 passed
oracle-proxy lint fixtures                             # OK 52 ficheros, 3470 registros
node sprints/_decisiones.cjs . --check                 # al día
```

Con la máquina cargada por varios agentes, algunas pasadas de `pnpm check` dieron timeouts de 5 s en tests
de UI ajenos. Repetidos solos pasan, y la pasada final da 1786 de 1786.

`docker inspect demonis-game` marca `OOMKilled=true` tras las paradas del propio e2e (exit 143), sin fallos
durante las pruebas.

## Capturas

`apps/desktop/e2e/visual/heroes-ii.spec.ts-snapshots/` (Linux):
- `heroes-ready`, `heroes-ready-empty`, `heroes-plan-running` y `heroes-plan-results`;
- `heroes-follow` y `heroes-follow-card`;
- `heroes-turn-queue`;
- `heroes-inventories` y `heroes-inventories-progress`.

Las tres extra (`ready-empty`, `plan-running` y `follow-card`) cubren estados del paso 5 de T11 que no
caben juntos en el panel de 800.

## Desviaciones

Están en `docs/heroes.md` §15, D10 a D27. Las principales:

- `Ow` sigue siendo `inventory.pods` (no hay `item.weight`).
- `turnSerial` y `controlledId` ya existían desde el sprint 17.
- `travel` en la 1.8.102 exige el mismo grupo y ya no se rechaza en mazmorra.
- Los reducers están en `reducers/` y no en `state/`.
- Un turno de invocación controlada emite otro `turn-start` controlable al llegar `AI`.
- `--c-success` y `--c-warning` no existen: se usan `--c-ok` y `--c-accent-gold`.

## Dudas abiertas

Decisiones provisionales de impacto bajo en la tabla del sprint y en `docs/decisions.md` (20.7 a 20.10):
- 20.7: `uncertain` ante una respuesta con `error`;
- 20.8: textos de suspensión por ocupación;
- 20.9: categoría por tipo de objeto;
- 20.10: marcador de icono de objeto.

Para el usuario:

- Aprobar las formaciones (`heroes-follow.png` y `docs/heroes-formations.md`).
- Aprobar los textos propios de la UI: nombres de formación (Compacta, Círculo, Abierta, Fila, Cruz) y
  mensajes de la transferencia.

## Pendiente

- Capturas de Windows y macOS (regla 10).
- `OM` de equipar sin efecto en el servidor con personajes de nivel bajo; lo necesita el sprint 21
  (`docs/server-issues.md` y backlog).
- Resolutor de iconos de objeto y paginación de Inventarios sin test (backlog).
