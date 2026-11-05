/** Falsos de Web Audio y reloj para los tests del sprint 30 T2. */

import type { AudioIndex } from "@dc/game-core";

import type {
  AudioClock,
  AudioContextLike,
  AudioNodeLike,
  AudioParamLike,
  BufferSourceLike,
  GainNodeLike,
  MediaElementLike,
} from "../../src/renderer/audio/types";

export interface ParamEvent {
  kind: "set" | "ramp";
  value: number;
  time: number;
  /** `currentTime` en el momento de programarlo. */
  at: number;
}

export class FakeParam implements AudioParamLike {
  value = 1;
  events: ParamEvent[] = [];
  constructor(private readonly ctx: FakeContext) {}
  setValueAtTime(value: number, time: number): void {
    this.events.push({ kind: "set", value, time, at: this.ctx.currentTime });
  }
  linearRampToValueAtTime(value: number, time: number): void {
    this.events.push({ kind: "ramp", value, time, at: this.ctx.currentTime });
  }
  cancelScheduledValues(): void {
    this.events = [];
  }
}

export class FakeNode implements AudioNodeLike {
  outputs: AudioNodeLike[] = [];
  connect(to: AudioNodeLike): void {
    this.outputs.push(to);
  }
  disconnect(): void {
    this.outputs = [];
  }
}

export class FakeGain extends FakeNode implements GainNodeLike {
  readonly gain: FakeParam;
  constructor(ctx: FakeContext) {
    super();
    this.gain = new FakeParam(ctx);
  }
}

export class FakeSource extends FakeNode implements BufferSourceLike {
  buffer: unknown = null;
  loop = false;
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  start(): void {
    this.started = true;
  }
  stop(): void {
    this.stopped = true;
  }
}

export class FakeContext implements AudioContextLike {
  currentTime = 0;
  readonly destination = new FakeNode();
  gains: FakeGain[] = [];
  sources: FakeSource[] = [];
  createGain(): FakeGain {
    const g = new FakeGain(this);
    this.gains.push(g);
    return g;
  }
  createBufferSource(): FakeSource {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
  createMediaElementSource(): FakeNode {
    return new FakeNode();
  }
  resumes = 0;
  async resume(): Promise<void> {
    this.resumes += 1;
  }
}

export class FakeClock implements AudioClock {
  time = 0;
  private seq = 0;
  private timers = new Map<number, { at: number; cb: () => void }>();
  constructor(private readonly ctx?: FakeContext) {}
  now(): number {
    return this.time;
  }
  setTimeout(cb: () => void, ms: number): number {
    const id = ++this.seq;
    this.timers.set(id, { at: this.time + ms, cb });
    return id;
  }
  clearTimeout(h: unknown): void {
    this.timers.delete(h as number);
  }
  advance(ms: number): void {
    const target = this.time + ms;
    for (;;) {
      let next: [number, { at: number; cb: () => void }] | null = null;
      for (const entry of this.timers) {
        if (
          entry[1].at <= target &&
          (next === null || entry[1].at < next[1].at)
        )
          next = entry;
      }
      if (next === null) break;
      this.timers.delete(next[0]);
      this.time = Math.max(this.time, next[1].at);
      if (this.ctx !== undefined) this.ctx.currentTime = this.time / 1000;
      next[1].cb();
    }
    this.time = target;
    if (this.ctx !== undefined) this.ctx.currentTime = target / 1000;
  }
}

export class FakeMedia implements MediaElementLike {
  loop = false;
  currentTime = 0;
  plays = 0;
  paused = false;
  constructor(readonly url: string) {}
  async play(): Promise<void> {
    this.plays += 1;
  }
  pause(): void {
    this.paused = true;
  }
}

/** Índice con N efectos, 3 músicas y 2 ambientes. */
export function makeIndex(effects = 40): AudioIndex {
  const fx: AudioIndex["effects"] = {};
  const names: Record<string, number> = { TURN_START: 69, CLICK: 627 };
  for (let i = 1; i <= effects; i += 1)
    fx[String(i)] = { file: `fx/fx_${i}.mp3`, volume: 100, loop: false };
  fx["69"] = { file: "fx/fx_69.mp3", volume: 100, loop: false };
  fx["150"] = { file: "fx/fx_150.mp3", volume: 150, loop: false };
  fx["627"] = { file: "fx/fx_627.mp3", volume: 100, loop: false };
  fx["900"] = { file: "fx/fx_900.mp3", volume: 100, loop: false };
  fx["901"] = { file: "fx/fx_901.mp3", volume: 100, loop: false };
  return {
    version: 1,
    effects: fx,
    effectNames: names,
    musics: {
      "3": { file: "music/loc_a.mp3", volume: 100, loop: true },
      "4": { file: "music/loc_b.mp3", volume: 120, loop: true },
    },
    musicNames: {},
    ambiances: {
      "1": {
        noises: [900],
        backgrounds: [901],
        minDelaySec: 10,
        maxDelaySec: 10,
      },
      "2": { noises: [], backgrounds: [901], minDelaySec: 1, maxDelaySec: 2 },
    },
    ambianceNames: {},
    missing: [],
  };
}
