/** Lector de bits MSB primero sobre un buffer, como Bits de swflib.py. */
export class Bits {
  private bitPos: number;

  constructor(
    private readonly data: Uint8Array,
    byteOffset = 0,
  ) {
    this.bitPos = byteOffset * 8;
  }

  /** unsigned bits */
  ub(n: number): number {
    let v = 0;
    for (let i = 0; i < n; i++) {
      const byte = this.data[this.bitPos >> 3] ?? 0;
      v = v * 2 + ((byte >> (7 - (this.bitPos & 7))) & 1);
      this.bitPos++;
    }
    return v;
  }

  /** signed bits, con extensión de signo */
  sb(n: number): number {
    if (n === 0) return 0;
    const v = this.ub(n);
    return v >= 2 ** (n - 1) ? v - 2 ** n : v;
  }

  /** signed fixed 16.16 */
  fb(n: number): number {
    return this.sb(n) / 65536;
  }

  align(): void {
    this.bitPos = (this.bitPos + 7) & ~7;
  }

  /** siguiente posición de byte (redondeando hacia arriba) */
  get byte(): number {
    return (this.bitPos + 7) >> 3;
  }
}
