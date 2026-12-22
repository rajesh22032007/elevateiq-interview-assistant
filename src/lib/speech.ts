export type SpeechFallbackReason =
  | 'unsupported'
  | 'permission-denied'
  | 'no-speech'
  | 'network'
  | 'audio-capture'
  | 'unknown';

export interface SpeechFallbackInfo {
  reason: SpeechFallbackReason;
  message: string;
}

export interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string; confidence: number };
  }>;
}

export type SpeechConstructor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionConstructor(
  win: Window | undefined = typeof window !== 'undefined' ? window : undefined
): SpeechConstructor | null {
  if (!win) return null;
  const candidate = win as unknown as {
    SpeechRecognition?: SpeechConstructor;
    webkitSpeechRecognition?: SpeechConstructor;
  };
  return candidate.SpeechRecognition || candidate.webkitSpeechRecognition || null;
}

export function mapSpeechError(errorCode?: string): SpeechFallbackInfo {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        reason: 'permission-denied',
        message:
          'Microphone permission was denied. Switched gracefully to the text editor—your draft is safe and you can continue typing.',
      };
    case 'audio-capture':
      return {
        reason: 'audio-capture',
        message:
          'No microphone was detected on this device. Continue typing your answer in the text editor below.',
      };
    case 'no-speech':
      return {
        reason: 'no-speech',
        message:
          'No speech was detected. Try speaking closer to the microphone or continue typing in the text editor.',
      };
    case 'network':
      return {
        reason: 'network',
        message:
          'Voice transcription lost connectivity. Falling back to the text editor so none of your answer is lost.',
      };
    default:
      return {
        reason: 'unknown',
        message:
          'Voice input is temporarily unavailable. You can seamlessly continue typing your answer below.',
      };
  }
}

export interface SpeechControllerOptions {
  onTranscript: (finalChunk: string, interimText: string, confidence: number | null) => void;
  onFallback: (info: SpeechFallbackInfo) => void;
  onStateChange: (listening: boolean) => void;
  windowRef?: Window;
  lang?: string;
}

/**
 * Pure, testable Web Speech API controller with guaranteed graceful fallback
 * to text mode when unsupported, denied, or failing mid-session.
 */
export function createSpeechController(options: SpeechControllerOptions) {
  let recognition: SpeechRecognitionLike | null = null;
  let active = false;

  const isSupported = (): boolean => getSpeechRecognitionConstructor(options.windowRef) !== null;

  const stop = (): void => {
    active = false;
    options.onStateChange(false);
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        // already stopped
      }
      recognition = null;
    }
  };

  const start = (): boolean => {
    const Ctor = getSpeechRecognitionConstructor(options.windowRef);
    if (!Ctor) {
      options.onStateChange(false);
      options.onFallback({
        reason: 'unsupported',
        message:
          'Voice dictation is not supported in this browser. Falling back smoothly to the rich text editor—all features remain available.',
      });
      return false;
    }

    try {
      const instance = new Ctor();
      instance.continuous = true;
      instance.interimResults = true;
      instance.lang = options.lang || 'en-US';

      instance.onresult = (event: SpeechRecognitionEventLike) => {
        let finalChunk = '';
        let interim = '';
        let confidenceSum = 0;
        let confidenceCount = 0;

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const alt = result[0];
          if (!alt) continue;
          if (result.isFinal) {
            finalChunk += alt.transcript + ' ';
            if (typeof alt.confidence === 'number' && alt.confidence > 0) {
              confidenceSum += alt.confidence;
              confidenceCount++;
            }
          } else {
            interim += alt.transcript;
          }
        }

        const avgConfidence =
          confidenceCount > 0 ? Math.round((confidenceSum / confidenceCount) * 100) / 100 : null;
        options.onTranscript(finalChunk.trim(), interim.trim(), avgConfidence);
      };

      instance.onerror = (event: { error?: string }) => {
        const fallback = mapSpeechError(event.error);
        active = false;
        recognition = null;
        options.onStateChange(false);
        options.onFallback(fallback);
      };

      instance.onend = () => {
        if (active) {
          active = false;
          options.onStateChange(false);
        }
        recognition = null;
      };

      recognition = instance;
      active = true;
      instance.start();
      options.onStateChange(true);
      return true;
    } catch (err) {
      active = false;
      recognition = null;
      options.onStateChange(false);
      const errName = err instanceof Error ? err.name : '';
      options.onFallback(
        errName === 'NotAllowedError'
          ? mapSpeechError('not-allowed')
          : mapSpeechError('unknown')
      );
      return false;
    }
  };

  return { isSupported, start, stop };
}
