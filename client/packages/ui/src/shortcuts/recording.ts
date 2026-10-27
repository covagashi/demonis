/**
 * Bandera de «grabando un atajo» (sprint 30, T9). Mientras la pestaña Atajos de Opciones espera
 * una combinación, el despachador de atajos del juego y el listener de Héroes no deben actuar:
 * la pulsación es solo para la grabación. Es una bandera de módulo porque quien graba (`@dc/ui`)
 * y quienes la leen (el renderer) no comparten árbol de React.
 */

let recording = false;

export function setShortcutRecording(value: boolean): void {
  recording = value;
}

export function isShortcutRecording(): boolean {
  return recording;
}
