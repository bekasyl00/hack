import { ref, onBeforeUnmount } from "vue";
import type { Locale } from "./i18n";
const tags = { ru: "ru-RU", kk: "kk-KZ", en: "en-US" };
interface Recognition {
  lang: string;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
export function useSpeech(
  language: () => Locale,
  append: (s: string) => void,
  fail: (s: string) => void,
) {
  const recording = ref(false),
    speaking = ref("");
  let recognition: Recognition | undefined;
  const host = window as Window & {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  function dictate() {
    if (recording.value) {
      recognition?.stop();
      return;
    }
    const Engine = host.SpeechRecognition || host.webkitSpeechRecognition;
    if (!Engine) {
      fail("micError");
      return;
    }
    stopReading();
    recognition = new Engine();
    recognition.lang = tags[language()];
    recognition.onresult = (e) => {
      const text = Array.from(e.results, (r) => r[0]?.transcript)
        .filter(Boolean)
        .join(" ");
      if (text) append(text);
    };
    recognition.onerror = () => fail("micError");
    recognition.onend = () => {
      recording.value = false;
    };
    try {
      recognition.start();
      recording.value = true;
    } catch {
      recording.value = false;
      fail("micError");
    }
  }
  function stopReading() {
    speaking.value = "";
    window.speechSynthesis?.cancel();
  }
  function read(id: string, text: string) {
    const was = speaking.value === id;
    stopReading();
    if (was) return;
    if (!window.speechSynthesis) {
      fail("ttsError");
      return;
    }
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = tags[language()];
    speaking.value = id;
    speech.onend = () => {
      if (speaking.value === id) speaking.value = "";
    };
    speech.onerror = () => {
      if (speaking.value === id) {
        speaking.value = "";
        fail("ttsError");
      }
    };
    window.speechSynthesis.speak(speech);
  }
  function reset() {
    if (recognition) {
      recognition.onresult = recognition.onerror = recognition.onend = null;
      recognition.abort();
      recognition = undefined;
    }
    recording.value = false;
    stopReading();
  }
  onBeforeUnmount(reset);
  return { dictate, read, recording, speaking, reset };
}
