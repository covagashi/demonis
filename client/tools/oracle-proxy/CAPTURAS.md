# Guía de capturas del oráculo (sprint 01, T4/T5)

Pasos manuales para grabar las sesiones del cliente Flash de Demonis a traves del
proxy grabador. Cada captura produce un fichero `fixtures/raw/<fecha>-<id>.jsonl`
en formato C9 (un registro JSON por paquete). Esos ficheros son la materia prima
de los goldens curados de `fixtures/golden/` (T6).

## 0. Preparación (una sola vez por sesión de capturas)

1. Arranca el servidor Demonis:

   ```bash
   cd ..\Demonis
   docker compose up -d
   ```

   Espera a que el game diga `Server is ready ! Waiting for connection..`
   (unos 95 s tras arrancar `demonis-game`).

2. Crea las cuentas de test (idempotente; se puede repetir sin miedo):

   ```bash
   cd ..\demonis-cliente-a
   pnpm db:test-accounts
   ```

   Debe imprimir 8 filas `dctest1`…`dctest8` con `logged` = 0.

3. Si T3 se ejecutó con el game ya arrancado, reinicia el game para que el rango
   MJ de `dctest1` haga efecto (el game cachea cuentas al cargarlas):

   ```bash
   docker restart demonis-game
   ```

4. Apunta el cliente Flash al proxy:

   ```bash
   pnpm --filter @dc/oracle-proxy start flash-config --enable --apply
   ```

   Esto crea `config.json.oracle-backup` junto al `config.json` del Flash y cambia
   `login.port` a 11135 y `server.ports` a [25555]. Sin `--apply` solo simula.

## 1. Cómo se graba una captura

Para cada captura de la tabla:

1. En un terminal, desde la raíz del repo, lanza el proxy (un proceso por
   captura, `--name` = id de la captura):

   ```bash
   pnpm --filter @dc/oracle-proxy start record --name C01
   ```

   Debe imprimir `REC fixtures\raw\<fecha>-C01.jsonl` y los puertos en escucha.
   Déjalo corriendo.

2. Lanza el cliente Flash (`..\Demonis\03-retro\Dofus.exe` o `Lancer-Heros.bat`
   en las capturas de varias cuentas) y haz los pasos de la captura.

3. Comprueba que en el terminal del proxy aparecen líneas `+ login h1 desde …` /
   `+ game h1 desde …` cuando el Flash conecta. Si no aparece nada, el Flash no
   está pasando por el proxy: revisa el paso 0.4.

4. Al terminar los pasos, vuelve al terminal y pulsa `Ctrl+C`. El proxy imprime
   un resumen (`h1: 312 in, 41 out`) y cierra el fichero.

5. Verifica los paquetes grabados. Dos opciones:

   - Comprobar que el fichero es C9 válido:

     ```bash
     pnpm --filter @dc/oracle-proxy start lint fixtures/raw
     ```

     Debe imprimir `OK <n> ficheros, <m> registros`.

   - Buscar un prefijo concreto (ejemplo: `AYK`) con `findstr`:

     ```bash
     findstr /C:"\"line\":\"AYK" fixtures\raw\*-C01.jsonl
     ```

## 2. Capturas

En la columna "debe aparecer" van los prefijos que tienen que estar en el
fichero raw (búscalos con `findstr /C:"\"line\":\"<prefijo>"`). Los paquetes `out`
con `#1` aparecen ya anonimizados como `#1<REDACTED>`.

### C01 (P1) Login y lista de personajes vacía

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C01`
- Cuenta: `dctest1` / `dctest`
- Pasos:
  1. Abre el Flash, escribe cuenta `dctest1` y contraseña `dctest`.
  2. Elige el servidor Demonis.
  3. Espera a la lista de personajes (vacía si C02 aún no se hizo).
  4. Cierra el cliente.
- Debe aparecer: `HC`, `#1<REDACTED>`, `Af`, `Ad`, `Ac`, `AH`, `AlK`, `AQ`,
  `Ax`, `AxK`, `AX`, `AYK`, `HG`, `AT`, `ATK0`, `AV`, `AV0`, `Ag`, `AL`, `ALK`.

### C02 (P1) Crear el personaje Dcuno

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C02`
- Cuenta: `dctest1` / `dctest`
- Pasos:
  1. Entra con `dctest1` hasta la lista de personajes.
  2. Crea el personaje `Dcuno`, clase 8 (Yopuka), sexo masculino, colores por
     defecto.
  3. Cuando vuelva la lista con 1 personaje, cierra el cliente.
- Debe aparecer: `AA`, `AAK`, `ALK` con 1 personaje.

### C03 (P1) Entrar al mundo con Dcuno

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C03`
- Cuenta: `dctest1` / `dctest` (necesita `Dcuno` creado en C02)
- Pasos:
  1. Entra con `dctest1`, selecciona `Dcuno` y entra al mundo.
  2. Espera 5 s quieto en el mapa.
  3. Cierra el cliente.
- Debe aparecer: `AS`, `Rx`, `ASK`, `SL`, `Im189`, `GC1`, `GCK`, `As`, `GDM`,
  `GI`, `GM`, `GDK`.

### C04 (P1) Movimiento en el mismo mapa

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C04`
- Cuenta: `dctest1` / `dctest`
- Pasos:
  1. Entra al mundo con `Dcuno`.
  2. Anda 3 veces a celdas distintas del mismo mapa (sin salir del mapa).
  3. Una cuarta vez: pulsa una celda y, a mitad de camino, pulsa otra distinta.
  4. Cierra el cliente.
- Debe aparecer: `GA001`, `GA<n>;1;`, `GKK`, `BN`, `GKE`.

### C07 (P1) Contraseña incorrecta

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C07`
- Cuenta: `dctest1` / `malamala` (contraseña mala a propósito)
- Pasos:
  1. Abre el Flash, escribe cuenta `dctest1` y contraseña `malamala`.
  2. Cuando salga el error de identificación, cierra.
- Debe aparecer: `#1<REDACTED>`, `AlEf`.

### C12 (P1) Cambiar de personaje

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C12`
- Cuenta: `dctest1` / `dctest`
- Pasos:
  1. Entra al mundo con `Dcuno`.
  2. Usa "cambiar de personaje" del cliente.
  3. Vuelve a entrar con `Dcuno` y cierra.
- Debe aparecer: `HS`, `#S` (en el socket de login), `AlK`, `ALK`, `ASK`.

### C13 (P1) Dos cuentas a la vez (Héroes)

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C13`
- Cuentas: `dctest1` y `dctest2` / `dctest`
- Pasos:
  1. Lanza `Lancer-Heros.bat` con las dos cuentas configuradas.
  2. Conecta ambas a la vez (crea `Dcdos` en `dctest2` si hace falta).
  3. Cierra los dos clientes.
- Debe aparecer: dos sesiones `h1` y `h2` intercaladas en el mismo fichero.
- Nota: `Lancer-Heros.bat` usa los recursos de `resources/app/retroclient`
  (`heroes/installation-paths.cjs:9`); se supone (INFERIDO) que lee el mismo
  `config.json`. Si el proxy no ve conexiones al usarlo, salta esta captura y
  anótalo en el informe.

### C15 (P1) Consola de administrador

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C15`
- Cuenta: `dctest1` / `dctest` (necesita el game reiniciado tras T3 y `Dcuno` creado)
- Pasos:
  1. Entra al mundo con `Dcuno` (es MJ/Fondateur).
  2. Abre la consola admin y ejecuta `TP 10298 314`.
  3. Ejecuta `LIFE 100`.
  4. Cierra el cliente.
- Debe aparecer: `BATP…`, `BAT0|0||…`, `GDM`.

### C05 (P2) Cambio de mapa

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C05`
- Cuenta: `dctest1` / `dctest`
- Pasos:
  1. Entra al mundo con `Dcuno`.
  2. Sal del mapa por un borde y entra en el mapa vecino.
  3. Cierra el cliente.
- Debe aparecer: un segundo `GDM`, `GI`, `GDK`.

### C06 (P2) Chat

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C06`
- Cuentas: `dctest1` y `dctest2` / `dctest` (dos clientes, o uno basta para el
  chat general; para el privado hace falta `Dcdos` conectado)
- Pasos:
  1. Entra al mundo con `Dcuno` (y `Dcdos` en otro cliente si está).
  2. En el chat general escribe `hola mundo`.
  3. En el chat general escribe `où où où` (tres letras ù: es la trampa del
     formato `ù` del protocolo).
  4. Manda un privado a `Dcdos`.
  5. Ejecuta el comando `.infos`.
  6. Cierra los clientes.
- Debe aparecer: `BM*`, `cMK`, `BM<nombre>`.

### C08 (P2) Pelea PvM completa

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C08`
- Cuenta: `dctest1` / `dctest`
- Pasos:
  1. Entra al mundo con `Dcuno` y busca un grupo de monstruos débil cerca del
     inicio (o telepórtate con `TP` de admin).
  2. Empieza la pelea: colócate, pulsa listo.
  3. Lanza un hechizo, muévete, pasa turno.
  4. Termina la pelea y cierra.
- Debe aparecer: `GJK`, `GP`, `Gp`, `GR1`, `GS`, `GTL`, `GTS`, `GA300`, `GA001`,
  `Gt`, `GE`.

### C09 (P2) Intercambio

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C09`
- Cuentas: `dctest1` y `dctest2` / `dctest`
- Pasos:
  1. Entra con `Dcuno` y `Dcdos` en el mismo mapa.
  2. `Dcuno` invita a intercambio; `Dcdos` acepta.
  3. Añade un objeto y kamas.
  4. Valida el intercambio en los dos clientes y cierra.
- Debe aparecer: `ER1`, `ERK`, `EA`, `ECK1`, `EMO+`, `EK`, `EV`.

### C10 (P2) Invitación a grupo

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C10`
- Cuentas: `dctest1` y `dctest2` / `dctest`
- Pasos:
  1. Entra con `Dcuno` y `Dcdos` en el mismo mapa.
  2. `Dcuno` invita a grupo; `Dcdos` acepta.
  3. Cierra los clientes.
- Debe aparecer: `PI`, `PIK`, `PA`, `PCK`, `PL`, `PM+`.

### C11 (P2) Protocolo Héroes `YHT`

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C11`
- Cuentas: `dctest1`, `dctest2`, `dctest3` / `dctest`
- Pasos:
  1. Lanza `Lancer-Heros.bat` con las tres cuentas.
  2. Abre el panel Héroes (`Alt+H`).
  3. Pulsa "Preparar la selección" con `Dcuno` de maestro y botín al maestro.
  4. Cierra.
- Debe aparecer: `YHQE1`, `YHT|<uuid>|read`, `YHT|…|grant|`, respuestas
  `YHT|<uuid>|{...}`, `PCK`, `PM`.
- Si `Lancer-Heros.bat` no pasa por el proxy (ver C13), salta esta captura y
  anótalo.

### C14 (P2) Auto-rejoin en pelea

- Proxy: `pnpm --filter @dc/oracle-proxy start record --name C14`
- Cuenta: `dctest1` / `dctest`
- Pasos:
  1. Entra al mundo con `Dcuno` y empieza una pelea.
  2. Cierra el cliente a mitad de pelea (ventana, no desconectar).
  3. Vuelve a abrir el cliente y entra con la misma cuenta: el servidor te
     reinserta en la pelea.
  4. Cierra.
- Debe aparecer: `AL` respondido con `ASK` sin `ALK` (auto-rejoin,
  `GameClient.java:2103-2115`) y después paquetes de pelea (`GJK`, `GTL`…).

## 3. Cierre de la sesión de capturas

Cuando hayas terminado todas las capturas:

1. Para cada proxy aún vivo, `Ctrl+C` en su terminal.
2. Restaura el `config.json` del Flash:

   ```bash
   pnpm --filter @dc/oracle-proxy start flash-config --disable --apply
   ```

   Esto restaura el original byte a byte desde `config.json.oracle-backup` y
   borra la copia.
3. Lint de todo lo grabado:

   ```bash
   pnpm --filter @dc/oracle-proxy start lint fixtures
   ```

4. Los `.jsonl` de `fixtures/raw/` no se commitean (están en `.gitignore`); el
   curado a `fixtures/golden/` es la tarea T6.

## Avisos

- Antiflood: más de 16 conexiones desde una IP en 1 s (game) u 8 s (login)
  banean la IP hasta reiniciar el servidor. No abras y cierres el Flash en
  bucle; espera unos segundos entre capturas.
- Las cuentas `sl1`…`sl8` y `test` no se tocan.

## 4. Linux (Bazzite, Proton) sin Windows

Probado el 28-oct-2026 en la ROG Ally (sprint 32): el Flash de `Demonis/03-retro` funciona con Proton
y se puede manejar con `xdotool` dentro de un Xvfb, sin tocar el escritorio. Diferencias con Windows:

1. `config.json` del Flash: en esta copia solo hay `config.json.example`. Se crea temporalmente
   `resources/app/retroclient/config.json` desde el ejemplo con `login.port` 11135 y `server.ports`
   `[25555]`, y se borra al acabar (`Demonis/` es de solo lectura).
2. Pantalla virtual y lanzamiento (GNOME en Wayland no deja inyectar clics en Xwayland):

   ```bash
   Xvfb :77 -screen 0 1280x900x24 -nolisten tcp &
   cd ../Demonis/03-retro
   env -u WAYLAND_DISPLAY DISPLAY=:77 WINEPREFIX=$HOME/.local/share/demonis-flash-prefix GAMEID=0 \
     PROTONPATH="$HOME/.local/share/Steam/steamapps/common/Proton - Experimental" \
     setsid umu-run "./Dofus Retro.exe" &
   ```

   La ventana sale a 742x556 en (269,185) de la pantalla y las coordenadas de Flash del mapa coinciden
   con las de la ventana (celda `c` en `cellToScreen(c, ancho, nivel)` + (269,185)).
3. Almacenamiento local: los datos del juego ocupan unos 200 KB y Flash pide permiso una y otra vez
   (sus paneles salen sin texto en Wine) y el login no conecta. Con el Flash cerrado, se sube el límite
   a 1 GB cambiando el doble `klimit` (y `defaultklimit`) de 100 a 1000000 en
   `AppData/Roaming/Dofus Retro/Pepper Data/Shockwave Flash/WritableRoot/#SharedObjects/*/macromedia.com/support/flashplayer/sys/{settings.sol,#local/settings.sol}`.
4. El cliente de Demonis envía cada paquete como `ù<firma>ù<paquete>`; el game solo usa la tercera
   parte (`GameHandler.kt:41-47`). Al curar un golden se deja la tercera parte, que es el paquete real.
5. Teletransporte entre capturas con el bot (desconecta al Flash, que vuelve a entrar con «Yes»):
   `pnpm bot admin "TP <mapa> <celda> Dcuno" --account dctest1`.

`fixtures/golden/move/flash-oracle.jsonl` salió así: 28 `GA001` del Flash en los mapas 10000, 7411 y 6,
sin las líneas `YMP|` (precarga de mapa de Demonis 1.8.102, que el Flash pide con `YMP|HELLO` y este
cliente no usa; en el backlog) ni las 3 líneas vacías que el game manda tras un `GM`.
