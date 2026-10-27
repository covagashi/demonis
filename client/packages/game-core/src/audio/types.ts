/** Índice de audio (`assets-out/audio/index.json`, ampliación de C6 del sprint 30). Rutas relativas a `audio/`. */
export interface AudioIndex {
  version: 1;
  effects: Record<string, AudioEntry>;
  effectNames: Record<string, number>;
  musics: Record<string, AudioEntry>;
  musicNames: Record<string, number>;
  ambiances: Record<string, AudioAmbiance>;
  ambianceNames: Record<string, number>;
  /** Ids de efecto sin fichero (o sin sonido real, como `EVENT`). */
  missing: number[];
}

export interface AudioEntry {
  file: string;
  /** Porcentaje; puede pasar de 100 (hasta 150). */
  volume: number;
  loop: boolean;
}

export interface AudioAmbiance {
  noises: number[];
  backgrounds: number[];
  minDelaySec: number;
  maxDelaySec: number;
}
