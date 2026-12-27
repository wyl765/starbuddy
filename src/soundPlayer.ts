import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { bank, type Sound } from './soundBank';

const voices = new Set<() => void>();
let mode: Promise<void> | undefined;
let generation = 0;

export function needsGesture() { return false; }

export function stop() {
  generation++;
  voices.forEach(release => release());
}

export async function play(sound: Sound) {
  const request = generation;
  mode ??= setAudioModeAsync({ playsInSilentMode: true }).catch(error => {
    mode = undefined;
    throw error;
  });
  await mode;
  if (request !== generation) return;
  if (voices.size >= 4) voices.values().next().value?.();
  const player = createAudioPlayer(bank[sound]);
  const release = () => {
    if (!voices.delete(release)) return;
    clearTimeout(timer);
    subscription.remove();
    player.remove();
  };
  const subscription = player.addListener('playbackStatusUpdate', status => {
    if (status.didJustFinish) release();
  });
  const timer = setTimeout(release, 5000);
  voices.add(release);
  try { player.play(); }
  catch (error) { release(); throw error; }
}

export function listen(_enabled: () => boolean) {
  return stop;
}
