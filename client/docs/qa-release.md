# QA de publicación (pruebas a mano antes de publicar)

Lo que las pruebas automáticas no pueden comprobar y hay que mirar a mano, en una ventana de verdad
y con el build que se va a publicar. Se recorre en las comprobaciones del sprint 43 y en cada
publicación posterior. Cada punto dice de qué sprint viene.

## Navegadores

Chromium (Chrome o Edge), Firefox y Safari recientes, en Windows, macOS y Linux según se pueda.

- [ ] **Audio tras el primer gesto (sprint 39, T2).** Entrar al mundo sin tocar nada: no suena. Al
      primer clic o tecla empieza la música del mapa. Playwright da la activación de usuario por
      hecha al navegar, así que esto no tiene prueba automática.
- [ ] **Teclas de cambiar de pestaña (sprint 39, T1).** Con el mundo enfocado, `Ctrl+1` a `Ctrl+0`
      usan la segunda fila de la barra rápida y `Alt+1` a `Alt+8` cambian de héroe, sin cambiar
      de pestaña del navegador. En macOS no aplica (las pestañas van con `Cmd`).
- [ ] **Safari en un Mac (sprint 39, T6).** El pase automático usó WebKit en Linux. Repetir en
      Safari: login, mundo, clic derecho, copiar del chat, `Ctrl+F`, aviso al cerrar con partida
      abierta y el audio del primer punto.
- [ ] **Aviso al cerrar o recargar (sprint 39, T1).** Con una partida abierta, cerrar la pestaña o
      pulsar `F5` pide confirmación; en la pantalla de login, no.

## Electron

- [ ] **`sprint31 release @release`** falla en `release-build` en la Ally (sprint 39). Si el sprint
      43 retira Electron, el test se borra con él; si no, mirarlo antes de publicar el exe.
