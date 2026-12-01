/**
 * Web Speech API wrapper for PocketPilot J.A.R.V.I.S.
 * Handles browser-native SpeechRecognition (push-to-talk + opt-in wake phrase)
 * and SpeechSynthesis (natural voice feedback, interruption, rate & voice selection),
 * with cumulative interim transcript flushing, multi-accent language support,
 * and defensive error handling.
 */

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export const SPEECH_RECOGNITION_LANGUAGES = [
  { code: 'en-IN', label: 'English (India)' },
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
] as const;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function getSpeechVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  const voices = window.speechSynthesis.getVoices() || [];
  return [...voices].sort((a, b) => {
    const aEn = a.lang.toLowerCase().startsWith('en') ? 0 : 1;
    const bEn = b.lang.toLowerCase().startsWith('en') ? 0 : 1;
    if (aEn !== bEn) return aEn - bEn;
    return a.name.localeCompare(b.name);
  });
}

export function subscribeToVoicesChanged(
  callback: (voices: SpeechSynthesisVoice[]) => void
): () => void {
  if (!isSpeechSynthesisSupported()) return () => {};
  const handler = () => callback(getSpeechVoices());
  window.speechSynthesis.addEventListener('voiceschanged', handler);
  return () => {
    window.speechSynthesis.removeEventListener('voiceschanged', handler);
  };
}

export function stripMarkdownForSpeech(rawText: string): string {
  return rawText
    .replace(/₹\s*([\d,]+(?:\.\d+)?)/g, '$1 rupees')
    .replace(/\$\s*([\d,]+(?:\.\d+)?)/g, '$1 dollars')
    .replace(/€\s*([\d,]+(?:\.\d+)?)/g, '$1 euros')
    .replace(/£\s*([\d,]+(?:\.\d+)?)/g, '$1 pounds')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-•*]\s+/gm, '')
    .replace(/->|→/g, ' to ')
    .replace(/\n+/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function mapSpeechErrorToMessage(errorCode: string): {
  message: string;
  permissionDenied: boolean;
} {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        message:
          'Microphone permission was denied. Enable mic permissions in your browser settings or type your command below.',
        permissionDenied: true,
      };
    case 'audio-capture':
      return {
        message: 'No working microphone device was detected or another listener is active.',
        permissionDenied: false,
      };
    case 'network':
      return {
        message:
          'Speech recognition network service is unavailable. Verify your internet connection or use text commands.',
        permissionDenied: false,
      };
    case 'no-speech':
      return {
        message: 'No speech detected. Tap the microphone and speak clearly.',
        permissionDenied: false,
      };
    case 'aborted':
      return {
        message: '',
        permissionDenied: false,
      };
    default:
      return {
        message: `Voice input encountered an issue (${errorCode}). Please try again or type your command.`,
        permissionDenied: false,
      };
  }
}

export interface RecognitionSession {
  stop: () => void;
  abort: () => void;
}

export function startSingleVoiceCapture(callbacks: {
  lang?: string;
  onStart?: () => void;
  onInterim?: (transcript: string) => void;
  onFinal: (transcript: string) => void;
  onError?: (errorMsg: string, permissionDenied: boolean) => void;
  onEnd?: () => void;
}): RecognitionSession | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    callbacks.onError?.(
      'Voice recognition is not supported in this browser. Chrome, Edge, or Safari is recommended.',
      false
    );
    callbacks.onEnd?.();
    return null;
  }

  let settledFinal = false;
  let abortedByUser = false;
  let latestTranscript = '';

  const recognition = new Ctor();
  recognition.lang = callbacks.lang || 'en-IN';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 3;

  recognition.onstart = () => {
    callbacks.onStart?.();
  };

  recognition.onresult = (event) => {
    // Accumulate across ALL results (0..length-1) so earlier finalized words are never dropped
    const parts: string[] = [];
    let allFinal = event.results.length > 0;

    for (let i = 0; i < event.results.length; i += 1) {
      const result = event.results[i];
      const text = (result[0]?.transcript || '').trim();
      if (text) parts.push(text);
      if (!result.isFinal) allFinal = false;
    }

    const fullText = parts.join(' ').replace(/\s+/g, ' ').trim();
    if (!fullText) return;

    latestTranscript = fullText;
    callbacks.onInterim?.(fullText);

    if (allFinal && !settledFinal) {
      settledFinal = true;
      callbacks.onFinal(fullText);
    }
  };

  recognition.onerror = (event) => {
    // If browser already captured usable interim transcript, let onend flush it instead of losing it
    if (event.error === 'no-speech' && latestTranscript.trim()) {
      return;
    }
    if (event.error === 'aborted' && abortedByUser) {
      return;
    }
    const mapped = mapSpeechErrorToMessage(event.error);
    if (mapped.message) {
      callbacks.onError?.(mapped.message, mapped.permissionDenied);
    }
  };

  recognition.onend = () => {
    // Flush interim speech if browser ended recognition without marking final chunk as isFinal
    if (!settledFinal && !abortedByUser && latestTranscript.trim()) {
      settledFinal = true;
      callbacks.onFinal(latestTranscript.trim());
    }
    callbacks.onEnd?.();
  };

  try {
    recognition.start();
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : 'Unable to start microphone capture.';
    callbacks.onError?.(msg, false);
    callbacks.onEnd?.();
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // ignore if already stopped
      }
    },
    abort: () => {
      abortedByUser = true;
      try {
        recognition.abort();
      } catch {
        // ignore
      }
    },
  };
}

/**
 * Opt-in wake phrase listener ("Hey PocketPilot").
 * Never started unless user explicitly toggles Wake Phrase ON in voice settings.
 */
export function startWakePhraseListener(callbacks: {
  wakePhrase?: string;
  lang?: string;
  onWakeTriggered: (inlineCommand: string) => void;
  onError?: (errorMsg: string, fatalPermissionDenied: boolean) => void;
}): RecognitionSession | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    callbacks.onError?.(
      'Wake phrase is unavailable because Speech Recognition is unsupported in this browser.',
      true
    );
    return null;
  }

  let active = true;
  let recognition: SpeechRecognitionLike | null = null;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;
  const wakeTarget = (callbacks.wakePhrase || 'hey pocketpilot').toLowerCase();

  const spinUp = () => {
    if (!active) return;
    recognition = new Ctor();
    recognition.lang = callbacks.lang || 'en-IN';
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        if (!res.isFinal) continue;
        const transcript = (res[0]?.transcript || '').trim();
        const normalized = transcript
          .toLowerCase()
          .replace(/pocket\s+pilot/g, 'pocketpilot')
          .replace(/hey\s+jarvis/g, 'hey pocketpilot');
        const idx = normalized.indexOf(wakeTarget);
        if (idx !== -1) {
          const remainder = normalized
            .slice(idx + wakeTarget.length)
            .replace(/^[,.\s]+/, '')
            .trim();
          callbacks.onWakeTriggered(remainder);
        }
      }
    };

    recognition.onerror = (event) => {
      if (!active) return;
      if (
        event.error === 'not-allowed' ||
        event.error === 'service-not-allowed' ||
        event.error === 'audio-capture'
      ) {
        active = false;
        const mapped = mapSpeechErrorToMessage(event.error);
        callbacks.onError?.(mapped.message, true);
      }
    };

    recognition.onend = () => {
      if (!active) return;
      restartTimer = setTimeout(() => {
        if (active) spinUp();
      }, 650);
    };

    try {
      recognition.start();
    } catch {
      if (active) {
        restartTimer = setTimeout(() => {
          if (active) spinUp();
        }, 1000);
      }
    }
  };

  spinUp();

  return {
    stop: () => {
      active = false;
      if (restartTimer) clearTimeout(restartTimer);
      try {
        recognition?.stop();
      } catch {
        // ignore
      }
    },
    abort: () => {
      active = false;
      if (restartTimer) clearTimeout(restartTimer);
      try {
        recognition?.abort();
      } catch {
        // ignore
      }
    },
  };
}

let safetySpeechTimer: ReturnType<typeof setTimeout> | null = null;

export function stopSpeaking(): void {
  if (safetySpeechTimer) {
    clearTimeout(safetySpeechTimer);
    safetySpeechTimer = null;
  }
  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore synthesis cancel issues
    }
  }
}

export function speakText(
  text: string,
  options?: {
    rate?: number;
    voiceURI?: string;
    muted?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  }
): void {
  if (options?.muted || !isSpeechSynthesisSupported()) {
    options?.onEnd?.();
    return;
  }

  const spoken = stripMarkdownForSpeech(text);
  if (!spoken) {
    options?.onEnd?.();
    return;
  }

  stopSpeaking();

  try {
    const utterance = new SpeechSynthesisUtterance(spoken);
    const rate = Math.min(1.6, Math.max(0.65, options?.rate ?? 1.0));
    utterance.rate = rate;
    utterance.pitch = 1.0;

    if (options?.voiceURI) {
      const voices = getSpeechVoices();
      const matched = voices.find((v) => v.voiceURI === options.voiceURI);
      if (matched) {
        utterance.voice = matched;
      }
    }

    let finished = false;
    const finishOnce = (isError = false) => {
      if (finished) return;
      finished = true;
      if (safetySpeechTimer) {
        clearTimeout(safetySpeechTimer);
        safetySpeechTimer = null;
      }
      if (isError) options?.onError?.();
      options?.onEnd?.();
    };

    utterance.onstart = () => {
      options?.onStart?.();
    };

    utterance.onend = () => {
      finishOnce(false);
    };

    utterance.onerror = () => {
      finishOnce(true);
    };

    const estimatedMs = Math.min(25000, Math.max(3500, Math.round((spoken.length * 75) / rate)));
    safetySpeechTimer = setTimeout(() => {
      if (!window.speechSynthesis.speaking) {
        finishOnce(false);
      }
    }, estimatedMs);

    window.speechSynthesis.speak(utterance);
  } catch {
    options?.onError?.();
    options?.onEnd?.();
  }
}
