import { Asset } from 'expo-asset';
import { bank, type Sound } from './soundBank';
import { activate, audioUrl, playbackSession, routeCue, synth } from './webAudio';

let context: AudioContext | undefined;
const buffers = new Map<Sound, AudioBuffer>();
const loading = new Set<Sound>();
const voices = new Set<AudioBufferSourceNode>();
let generation = 0;
const media: HTMLAudioElement[] = [];
const requests = new WeakMap<HTMLAudioElement, number>();
export function needsGesture() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
const silent = 'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
const url = (sound: Sound) => audioUrl(Asset.fromModule(bank[sound]).uri, document.baseURI);

function primeMedia() {
  if (typeof Audio === 'undefined') return;
  // WebKit grants playback per element. Reuse these same elements after storage commits.
  while (media.length < 2) {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.setAttribute('playsinline', '');
    Object.assign(audio, { playsInline: true });
    audio.src = silent;
    media.push(audio);
    void audio.play().catch(error => {
      if (audio.src !== silent) return;
      const index = media.indexOf(audio);
      if (index >= 0) media.splice(index, 1);
      console.warn('音频预热未获许可，将在下次手势重试', error);
    });
  }
}

async function playMedia(sound: Sound) {
  const index = media.findIndex(a => a.src === silent || a.paused || a.ended);
  const audio = media.splice(Math.max(0, index), 1)[0];
  if (!audio) throw new Error('浏览器不支持媒体播放');
  media.push(audio);
  const request = (requests.get(audio) ?? 0) + 1;
  requests.set(audio, request);
  audio.src = url(sound);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([audio.play(), new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        if (requests.get(audio) === request) audio.pause();
        reject(new Error('媒体播放超时'));
      }, 2500);
    })]);
  } catch (error) {
    if (requests.get(audio) !== request) return;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function load(ctx: AudioContext, sound: Sound) {
  if (buffers.has(sound) || loading.has(sound)) return;
  loading.add(sound);
  try {
    const response = await fetch(url(sound));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    buffers.set(sound, await ctx.decodeAudioData(await response.arrayBuffer()));
  } catch (error) {
    console.warn(`音效 ${sound} 改用合成音`, error);
  } finally {
    loading.delete(sound);
  }
}

export async function unlock() {
  playbackSession(navigator);
  primeMedia();
  if (typeof AudioContext === 'undefined' || context?.state === 'running') return;
  const previous = context;
  const ctx = context = previous && previous.state !== 'closed' ? previous : new AudioContext();
  const resumed = activate(ctx);
  if (ctx !== previous) for (const name of Object.keys(bank) as Sound[]) void load(ctx, name);
  void resumed.catch(error => console.warn('音频上下文未恢复，改用媒体播放', error));
}

export function listen(enabled: () => boolean) {
  const events = ['pointerdown', 'touchend', 'keydown', 'click'];
  const gesture = () => {
    if (!enabled()) return;
    void unlock().catch(error => console.warn('音频初始化失败', error));
  };
  if (enabled()) playbackSession(navigator);
  events.forEach(event => document.addEventListener(event, gesture, true));
  return () => {
    events.forEach(event => document.removeEventListener(event, gesture, true));
    stop();
  };
}

export function stop() {
  generation++;
  media.splice(0).forEach(audio => audio.pause());
  voices.forEach(node => node.stop());
  voices.clear();
}

export async function play(sound: Sound) {
  const token = generation;
  if (!media.length || context?.state !== 'running') {
    void unlock().catch(error => console.warn('音频初始化失败', error));
  }
  return routeCue(context?.state, needsGesture(), () => playMedia(sound), () => {
    if (token !== generation) return true;
    if (context?.state !== 'running') return false;
    playBuffer(context, sound);
    return true;
  });
}

function playBuffer(ctx: AudioContext, sound: Sound) {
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
