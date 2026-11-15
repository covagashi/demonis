/**
 * Worker de las páginas de atlas (sprint 58): decodifica la imagen, la pasa a bytes RGBA y los
 * premultiplica aquí. WebGL sube esos bytes de 5 a 7 veces más rápido que el `ImageBitmap` que
 * subía Pixi premultiplicando al vuelo (página de 4064×4052: de 48 a 7 ms de hilo bloqueado).
 */

import { premultiply } from "./premultiply";

interface Request {
  id: number;
  blob: Blob;
}

export type PageReply =
  | { id: number; width: number; height: number; buffer: ArrayBuffer }
  | { id: number; error: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Request>) => void) | null;
  postMessage(message: PageReply, transfer?: Transferable[]): void;
};

async function decode(
  blob: Blob,
): Promise<{ width: number; height: number; buffer: ArrayBuffer }> {
  const bitmap = await createImageBitmap(blob);
  const { width, height } = bitmap;
  const context = new OffscreenCanvas(width, height).getContext("2d", {
    willReadFrequently: true,
  });
  if (context === null) throw new Error("sin contexto 2D en el worker");
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const data = context.getImageData(0, 0, width, height).data;
  premultiply(data);
  return { width, height, buffer: data.buffer as ArrayBuffer };
}

scope.onmessage = (event) => {
  const { id, blob } = event.data;
  decode(blob).then(
    (page) => scope.postMessage({ ...page, id }, [page.buffer]),
    (error: unknown) =>
      scope.postMessage({
        id,
        error: error instanceof Error ? error.message : String(error),
      }),
  );
};
