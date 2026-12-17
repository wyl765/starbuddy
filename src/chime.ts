import { Platform } from 'react-native';

const key = '@little-stars/muted';
let audio: AudioContext | undefined;

export function isMuted() {
  try { return Platform.OS !== 'web' || localStorage.getItem(key) === 'yes'; }
  catch (error) { console.warn('无法读取声音设置', error); return true; }
}

export function mute(value: boolean) {
  localStorage.setItem(key, value ? 'yes' : 'no');
  if (value && audio) {
    void audio.close().catch(console.warn);
    audio = undefined;
  }
}

export function chime(celebrate = false) {
  if (isMuted() || typeof AudioContext === 'undefined') return;
  try {
    const ctx = audio ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume().catch(console.warn);
    (celebrate ? [523,659,784,1047] : [659,880]).forEach((frequency, index) => {
      const tone = ctx.createOscillator();
      const volume = ctx.createGain();
      const start = ctx.currentTime + index * .105;
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(.052, start + .018);
      volume.gain.exponentialRampToValueAtTime(.0001, start + .52);
      tone.connect(volume).connect(ctx.destination);
      tone.start(start);
      tone.stop(start + .55);
    });
  } catch (error) { console.warn('无法播放提示音', error); }
}
