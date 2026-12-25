import { Asset } from 'expo-asset';
import { bank, type Sound } from './soundBank';
import { activate, audioUrl, synth } from './webAudio';

let context: AudioContext | undefined;
const buffers = new Map<Sound, AudioBuffer>();
const loading = new Set<Sound>();
const voices = new Set<AudioBufferSourceNode>();
let generation = 0;

async function load(ctx: AudioContext, sound: Sound) {
  if (buffers.has(sound) || loading.has(sound)) return;
  loading.add(sound);
  try {
    const response = await fetch(audioUrl(Asset.fromModule(bank[sound]).uri, document.baseURI));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    buffers.set(sound, await ctx.decodeAudioData(await response.arrayBuffer()));
  } catch (error) {
    console.warn(`音效 ${sound} 改用合成音`, error);
  } finally {
    loading.delete(sound);
  }
}

export async function unlock() {
  const previous = context;
  const ctx = context = previous && previous.state !== 'closed' ? previous : new AudioContext();
  const resumed = activate(ctx);
  if (ctx !== previous) for (const name of Object.keys(bank) as Sound[]) void load(ctx, name);
  await resumed;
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
  const ctx = context?.state === 'running' ? context : await unlock();
  if (token !== generation) return;
  const buffer = buffers.get(sound) ?? synth(ctx, sound);
  void load(ctx, sound);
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
