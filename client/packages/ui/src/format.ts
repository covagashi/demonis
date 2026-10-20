// Separador de miles de espacio fino (U+202F), como «1 176» en la ficha del Flash.
const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Formatea un entero con espacio fino como separador de miles: `1176` → `1 176`. */
export function formatNumber(value: number): string {
  return integer.format(value);
}

/** Opciones de `Intl` que usa `NumberInput` para el mismo formato. */
export const NUMBER_LOCALE = "fr-FR";
