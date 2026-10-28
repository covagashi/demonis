# `@dc/oracle-proxy`: oráculo de capturas (solo desarrollo)

Proxy grabador del sprint 01: se pone entre el cliente Flash de Demonis y el servidor, y guarda cada paquete en
`fixtures/raw/<fecha>-<id>.jsonl` (formato C9). De esas capturas salen los goldens de `fixtures/golden/`.

## Estado tras la retirada del Flash (sprint 32, T7)

- **Es solo una herramienta de desarrollo.** Sirve para grabar goldens nuevos cuando un paquete nuevo necesite un
  ejemplo real (regla 9 de `client/AGENTS.md`) o para comparar con el Flash una conducta dudosa. No forma parte de
  ningún runtime ni instalador: ningún paquete de `apps/` ni de `packages/` depende de `@dc/oracle-proxy`, y
  `scan-package` (`docs/release.md`) falla si el paquete de la app lleva `.swf`, `pepflashplayer*`, `ruffle*`,
  `flash*.dll` o `fixtures`.
- **El cliente Flash** (`../Demonis/03-retro`) queda igual: solo se usa con este proxy o para las capturas de
  referencia de `docs/visual-capture.md`. No se distribuye desde este repo ni se modifica (regla 3; `../Demonis`
  es de solo lectura sin permiso del usuario). `flash-config --enable --apply` cambia su `config.json` y deja una
  copia `config.json.oracle-backup`; `--disable --apply` la restaura.
- **`fixtures/golden` es una referencia congelada.** Las líneas existentes no se reescriben; se añaden ficheros o
  líneas reales nuevas cuando hace falta, y `index` regenera `fixtures/golden/INDEX.md`.
- El plan de retirada completo está en `docs/flash-retirement.md`.

## Órdenes

```bash
pnpm --filter @dc/oracle-proxy start record --name <captura> [--login-listen h:p] [--game-listen h:p] [--login-target h:p] [--game-target h:p] [--secrets a,b]
pnpm --filter @dc/oracle-proxy start cut <raw.jsonl> (--session s | --sessions s1,s2) [--from n] [--to n] [--ch login|game] --out <ruta>
pnpm --filter @dc/oracle-proxy start lint <ruta...>
pnpm --filter @dc/oracle-proxy start flash-config (--enable|--disable) [--file <ruta>] [--login-listen h:p|p] [--game-listen h:p|p] [--apply]
pnpm --filter @dc/oracle-proxy start probe-gd [--account dctest8] [--pass dctest] [--char-name Dcocho] [--maps 10298,7423,...] [--db <rows.json>] [--login h:p]
pnpm --filter @dc/oracle-proxy start index <dir>
```

La guía paso a paso para grabar (servidor de pruebas, cuentas `dctest*`, apuntar el Flash al proxy, cortar y
revisar la captura) está en `CAPTURAS.md`. Tras añadir un golden, `pnpm parity` lo cuenta en
`docs/parity/protocol.md`.
