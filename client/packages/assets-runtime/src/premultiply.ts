/** Premultiplica bytes RGBA en su sitio (sprint 58): `c * a / 255` redondeado, como la GPU. */
export function premultiply(data: Uint8ClampedArray | Uint8Array): void {
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] ?? 255;
    if (a === 255) continue;
    data[i] = (((data[i] ?? 0) * a + 127) / 255) | 0;
    data[i + 1] = (((data[i + 1] ?? 0) * a + 127) / 255) | 0;
    data[i + 2] = (((data[i + 2] ?? 0) * a + 127) / 255) | 0;
  }
}
