import { Asset } from 'expo-asset';
import { bank, type Sound } from './soundBank';

let context: AudioContext | undefined;
const buffers = new Map<Sound, Promise<AudioBuffer>>();
const voices = new Set<AudioBufferSourceNode>();
let generation = 0;

function load(ctx: AudioContext, sound: Sound) {
  const cached = buffers.get(sound);
  if (cached) return cached;
  const buffer = fetch(Asset.fromModule(bank[sound]).uri)
    .then(response => response.arrayBuffer())
    .then(bytes => ctx.decodeAudioData(bytes))
    .catch(error => { buffers.delete(sound); throw error; });
  buffers.set(sound, buffer);
  return buffer;
}

async function unlock() {
  const ctx = context ??= new AudioContext();
  if (ctx.state !== 'running') await ctx.resume();
  return ctx;
}

export function listen(enabled: () => boolean) {
  const events = ['pointerdown', 'touchend', 'keydown', 'click'];
  const gesture = () => {
    if (!enabled() || context?.state === 'running') return;
    // Retry blocked activation on the next gesture; play reports persistent failures.
    void unlock().catch(() => undefined);
  };
  events.forEach(event => document.addEventListener(event, gesture, true));
  return () => {
    events.forEach(event => document.removeEventListener(event, gesture, true));
    stop();
  };
}

export function stop() {
  generation++;
  voices.forEach(node => node.stop());
  voices.clear();
}

export async function play(sound: Sound) {
  const token = generation;
  const ctx = await unlock();
  const buffer = await load(ctx, sound);
  if (token !== generation) return;
  if (voices.size >= 4) {
    const oldest = voices.values().next().value;
    if (oldest) { oldest.stop(); voices.delete(oldest); }
  }
  const node = ctx.createBufferSource();
  node.buffer = buffer;
  node.connect(ctx.destination);
  node.onended = () => voices.delete(node);
  node.start();
  voices.add(node);
}
