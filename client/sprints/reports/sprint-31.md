HECHO

# Sprint 31: empaquetado y actualización para Windows, macOS y Linux

Estado: **HECHO** (28-oct-2026). Especificación reescrita para las tres plataformas (`s31_plan`, Opus 5.5,
`95031223`), hechas T1 a T8 y la revisión final (`s31_final`, Opus 5.5) con una sola ronda. T9 (Windows y macOS en su
máquina) queda pendiente de plataforma y no bloquea el cierre (pregunta 10). Capturas `sprint31-*` revisadas por el
ejecutor y el orquestador, aprobadas por delegación del usuario (24-oct-2026). Sin CI de GitHub (`[skip ci]`); verificado
en local en Linux. La revisión final se cortó por el límite de sesión y se retomó desde su trabajo guardado.

**Dependencias.** 00, 03, 05, 12, 19 y 30 en `HECHO`.

| Tarea | Ejecutor | Commit (merge) | Estado |
|---|---|---|---|
| Especificación multiplataforma | `s31_plan` (Opus 5.5) | `95031223` (en `main`) | HECHO |
| T1 electron-builder y construcción de Linux | `s31_t1` (Sonnet 5.5) | `6ca81d49` (`e860303e`) | HECHO |
| T2 almacén por contenido y `dca://` | `s31_t2` (Sonnet 5.5) | `34cdb977` (`c92c03e6`) | HECHO |
| T3 descarga diferencial | `s31_t3` (Sonnet 5.5) | `bc6e3029` (`c51e7bf2`) | HECHO |
| T4 publicación y servidor de pruebas | `s31_t4` (Sonnet 5.5) | `5b49975c` (`d9c5e561`) | HECHO |
| T5 actualizador por plataforma | `s31_t5` (Sonnet 5.5) | `86be7b0b` (`9da9e577`) | HECHO |
| T6 escáner del paquete y flujo manual | `s31_t6` (Sonnet 5.5) | `5eddcd0a` (`c0abeb5e`) | HECHO |
| T7 pantalla de recursos y aviso de actualización | `s31_t7` (Sonnet 5.5) | `d0646054` (`8132f870`) | HECHO |
| T8 e2e con la AppImage | `s31_t8` (Sonnet 5.5) | `7ae4b89d` (en `main`) | HECHO |
| Revisión final, ronda 1 | `s31_final` (Opus 5.5) | `dd177682` (en `main`) | HECHO, sin ronda 2 |
| T9 Windows y macOS | | | Pendiente de plataforma |

La revisión por tarea de T7 la cubrió la revisión final. Detalle en `sprint-31-t1.md` a `sprint-31-t8.md` y
`sprint-31-final.md`.

## Qué hay

- `pnpm release:build` construye en Linux la AppImage x64 (126 MB), el `deb` y `latest-linux.yml` con fusibles
  (`RunAsNode` apagado, `OnlyLoadAppFromAsar` encendido); NSIS, `zip` y `dmg` están configurados para su máquina.
- Assets en un almacén por contenido (`sha1`) en `userData/assets`, servidos por `dca://` según el manifiesto, con
  cambio de versión atómico; la descarga solo baja los objetos que faltan, reanuda con `Range` y verifica `sha1`.
- `tools/release` (`@dc/release`): `publish`, `diff`, `serve` y `scan-package`. Flujo de GitHub Actions solo manual,
  sin lanzar.
- Actualizador: automático en NSIS, AppImage escribible y macOS firmado; en macOS sin firma y en `deb` avisa y abre la
  descarga de `downloads.json`. Nunca reinicia con sesiones conectadas sin confirmarlo (también en el proceso principal).

## Revisión final

Ocho hallazgos arreglados con test: confirmación de reinicio solo en la interfaz; argumentos de `dc:updates:*` sin
validar; `--remote-debugging-*` y `--update-base-url` aceptados en paquetes normales (ahora solo en los construidos con
`--e2e`); la ventana podía navegar o abrir otras; `dca://` sin `nosniff` ni CSP; los datos de `pnpm dev` quedaban en
`~/.config/@dc/desktop` tras el cambio de nombre (migración única que copia sin borrar); y dos e2e (`smoke` y
`sprint03`) rotos por la versión del preload y la superficie nueva de `window.dc`.

## Verificación final (en `main`, tras `dd177682`)

```
$ pnpm check
fr: 2069/2069 claves
 Test Files  441 passed (441)
      Tests  3591 passed (3591)

$ xvfb-run -a pnpm test:ui -- sprint31 --grep @release        (T8, dos veces)
  7 passed (159.9s) / 7 passed (159.8s)

$ xvfb-run -a pnpm test:ui -- sprint31                        (revisión final)
  catálogo 93 passed; Electron 12 passed (173s)

$ cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui    (revisión final)
  140 passed, 6 skipped, 2 failed (smoke y sprint03, arreglados después y en verde sueltos)

$ pnpm exec tsx tools/release/src/cli.ts scan-package --all
OK

$ node sprints/_decisiones.cjs . --check
docs/decisions.md al día
```

`second instance focuses existing window` falló una vez de tres bajo `xvfb` con la máquina cargada y pasó suelto tres
de tres; queda vigilado.

## Desviaciones

- `assets-out/manifest.json` estaba desfasado (índice de audio del sprint 30 y decorados del 29): se regeneró con
  `pnpm pipeline publish` (versión `97ef6f7362ec`, 4003 entradas distintas).
- El e2e publica 152 ficheros reales (lo que necesita el login) en vez de los 40 000.
- `userData` pasa a `Demonis` (`productName`), también en desarrollo; las contraseñas guardadas pueden pedirse de nuevo
  si no se descifran con el nombre nuevo (backlog).
- Versiones fijadas de hace más de dos semanas: `electron-builder` 26.17.0 y `electron-updater` 6.8.10.
- El fusible `GrantFileProtocolExtraPrivileges` sigue encendido: el renderer carga módulos desde `file://`.

## Preguntas abiertas (en `docs/decisions.md`)

Todas de impacto bajo y aplicadas, salvo la 3 (importar assets desde una carpeta o un USB), que el sprint condiciona a
la aprobación del usuario: diferida al backlog. La 11 se decidió en la revisión final (depuración remota solo en
paquetes de e2e).

## Pendiente

- T9: construir y pasar `pnpm test:ui -- sprint31 --grep @release` y `scan-package` en Windows y en macOS.
- Firma de Windows y notarización de macOS cuando el usuario tenga cuentas.
- Pregunta 3, a la espera del usuario.
