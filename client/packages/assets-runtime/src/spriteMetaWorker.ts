/**
 * Worker de las metas de sprites (sprint 57, T3): descomprime `meta.json.gz`, la lee y la adapta
 * fuera del hilo principal, y devuelve las tablas empaquetadas con sus buffers transferidos. La
 * carga en el hilo principal costaba unos 13 ms por meta (50 con la CPU a 4x) y más de 75 ms en
 * las de 12 MB.
 */

import { decodeSpriteMeta, type SpriteMetaReply } from "./spriteMetaDecode";

interface Request {
  id: number;
  bytes: Uint8Array;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Request>) => void) | null;
  postMessage(message: SpriteMetaReply, transfer: Transferable[]): void;
};

scope.onmessage = (event) => {
  const { id, bytes } = event.data;
  void decodeSpriteMeta(bytes).then(({ reply, transfer }) =>
    scope.postMessage({ ...reply, id }, transfer),
  );
};
