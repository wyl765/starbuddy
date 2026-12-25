import { createAudioPlayer } from 'expo-audio';
import { bank, type Sound } from './soundBank';

const voices = new Set<() => void>();

export function needsGesture() { return false; }

export function stop() {
  voices.forEach(release => release());
}

export async function play(sound: Sound) {
  if (voices.size >= 4) voices.values().next().value?.();
  const player = createAudioPlayer(bank[sound]);
  const release = () => {
    clearTimeout(timer);
    voices.delete(release);
    player.remove();
  };
  const timer = setTimeout(release, 1800);
  voices.add(release);
  player.play();
}

export function listen(_enabled: () => boolean) {
  return stop;
}
