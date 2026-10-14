export function run(item: { i: number; delay: number }): Promise<number> {
  return new Promise((resolve) =>
    setTimeout(() => resolve(item.i * 2), item.delay),
  );
}
