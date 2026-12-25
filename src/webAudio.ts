import type { Sound } from './soundBank';

export function playbackSession(device: object) {
  try {
    if (!('audioSession' in device)) return;
    const session = device.audioSession;
    if (session && typeof session === 'object' && 'type' in session) session.type = 'playback';
  } catch (error) {
    console.warn('无法切换媒体会话，继续使用音频元素', error);
  }
}

export async function routeCue(state: string | undefined, preferMedia: boolean,
  media: () => Promise<void>, web: () => boolean) {
  if (!preferMedia && state === 'running' && web()) return;
  try {
    await media();
  } catch (error) {
    if (!web()) throw error;
  }
}

export function audioUrl(uri: string, base: string) {
  const url = new URL(uri, base);
  const page = new URL(base);
  if (page.pathname.startsWith('/starbuddy/') && url.origin === page.origin && url.pathname.startsWith('/assets/')) {
    url.pathname = '/starbuddy' + url.pathname;
  }
  return url.href;
}

export function activate<Buffer, Output>(ctx: {
  state: string; sampleRate: number; destination: Output; resume(): Promise<void>;
  createBuffer(channels: number, length: number, rate: number): Buffer;
  createBufferSource(): { buffer: Buffer | null; connect(output: Output): void; start(): void };
}) {
  // Start a source in the gesture itself, even if WebKit hasn't resolved resume yet.
  const resumed = ctx.state === 'running' ? Promise.resolve() : ctx.resume();
  const pulse = ctx.createBufferSource();
  pulse.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
  pulse.connect(ctx.destination);
  pulse.start();
  return resumed;
}

const tones: Record<Sound, number[]> = {
  combo1: [330, 392], combo2: [392, 494], combo3: [440, 523], combo4: [494, 587],
  combo5: [523, 659], combo6: [587, 740], combo7: [659, 784], combo8: [784, 988],
  chirp: [740, 988], cheer: [523, 659, 880], purr: [330, 294, 330], flight: [494, 659, 988],
  jar: [1047, 784], victory: [392, 523, 659, 784, 1047], stamp: [392, 262],
  tab: [440, 587], tap: [523], undo: [440, 330],
  timerStart: [523, 659, 784], timerSoft: [494, 392], timerTick: [660],
  timerEnd: [523, 659, 784, 1047, 988, 1047],
};

export function synth(ctx: AudioContext, sound: Sound) {
  const notes = tones[sound];
  const tick = sound === 'timerTick';
  const duration = tick ? .09 : .24;
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(((notes.length - 1) * .115 + duration) * rate), rate);
  const samples = buffer.getChannelData(0);
  notes.forEach((hz, index) => {
    const offset = Math.floor(index * .115 * rate);
    for (let i = 0; i < duration * rate; i++) {
      const t = i / rate;
      const envelope = Math.min(1, t * 200) * (1 - t / duration) ** 3;
      samples[offset + i] += (tick ? .08 : .2) * envelope * Math.sin(2 * Math.PI * hz * t);
    }
  });
  return buffer;
}
