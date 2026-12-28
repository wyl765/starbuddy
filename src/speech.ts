import { getLanguage } from './i18n';

export function narration(title: string, note: string) {
  const parts = [title.trim(), note.trim()].filter(Boolean);
  const chinese = getLanguage() === 'zh';
  const language = chinese ? 'zh-CN' : 'en-US';
  const separator = /[.!?。！？]$/.test(parts[0] ?? '') ? ' ' : chinese ? '。' : '. ';
  return { text: parts.join(separator), language, rate: 0.92 };
}

type Reading = ReturnType<typeof narration>;
// Expo 58 exposes the Android voice identifier, but not isNetworkConnectionRequired.
// Use explicitly local voices only; never fall back to an unknown system default.
type Voice = { identifier: string; language: string };
function androidVoice(voices: readonly Voice[], language: string) {
  const tag = language.toLowerCase();
  return voices.find(v => v.language.replace('_', '-').toLowerCase().replace(/^cmn-/, 'zh-') === tag &&
    /(?:^|[-_#])local$/i.test(v.identifier))?.identifier;
}

type Engine = {
  stop(): void | Promise<void>;
  speak(reading: Reading, finish: () => void): void;
};

type NativeSpeech = Pick<typeof import('expo-speech'), 'stop' | 'speak'> & {
  getAvailableVoicesAsync(): Promise<Voice[]>;
};

export function platformSpeech(platform: string, load: () => Promise<NativeSpeech> = () => import('expo-speech')) {
  if (platform === 'web') return createSpeech(webSpeech());
  let native: NativeSpeech;
  let voices: Voice[] = [];
  return createSpeech({
    async stop() {
      native ??= await load();
      await native.stop();
      if (platform === 'android' && !voices.length) voices = await native.getAvailableVoicesAsync();
    },
    speak({ text, language, rate }, finish) {
      const voice = androidVoice(voices, language);
      if (platform === 'android' && !voice) return finish();
      native.speak(text, { language, voice, rate, onDone: finish, onStopped: finish, onError: finish });
    },
  });
}

export function createSpeech(engine: Engine) {
  let active: (() => void) | undefined;
  let stopping: Promise<void> | undefined;

  function cancel() {
    if (!stopping) {
      const pending = engine.stop();
      if (pending) stopping = pending.finally(() => { stopping = undefined; });
    }
    return stopping;
  }

  return function read(reading: Reading, onFinish: () => void) {
    active?.();
    const finish = () => {
      if (active !== finish) return;
      active = undefined;
      onFinish();
    };
    active = finish;
    const start = () => {
      if (active === finish) engine.speak(reading, finish);
    };
    try {
      const pending = cancel();
      if (pending) void pending.then(start).catch(finish);
      else start(); // Keep Web Speech inside the click gesture.
    } catch {
      finish();
    }
    if (active !== finish) return;
    return () => {
      if (active !== finish) return;
      finish();
      try { void cancel()?.catch(finish); }
      catch { finish(); }
    };
  };
}

export function webSpeech(): Engine {
  let clearWait: (() => void) | undefined;
  return {
    stop() {
      clearWait?.();
      globalThis.speechSynthesis?.cancel();
    },
    speak({ text, language, rate }, finish) {
      const synth = globalThis.speechSynthesis;
      if (!synth || !globalThis.SpeechSynthesisUtterance) return finish();
      function play() {
        clearWait?.();
        try {
          const voices = synth.getVoices().filter(v => v.localService);
          const tag = language.toLowerCase();
          const voice = voices.find(v => v.lang.toLowerCase().replace('_', '-') === tag)
            ?? voices.find(v => v.lang.toLowerCase().split(/[-_]/)[0] === tag.slice(0, 2));
          if (!voice) return finish();
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.voice = voice;
          utterance.lang = language;
          utterance.rate = rate;
          utterance.onend = utterance.onerror = finish;
          synth.speak(utterance);
        } catch {
          finish();
        }
      }
      if (synth.getVoices().length || !synth.addEventListener) return play();
      const timer = setTimeout(play, 1500);
      clearWait = () => {
        clearTimeout(timer);
        synth.removeEventListener('voiceschanged', play);
        clearWait = undefined;
      };
      synth.addEventListener('voiceschanged', play);
    },
  };
}
