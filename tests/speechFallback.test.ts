import { describe, expect, it, vi } from 'vitest';
import {
  createSpeechController,
  mapSpeechError,
  type SpeechRecognitionLike,
} from '../src/lib/speech.js';

describe('Speech-to-Text Graceful Fallback', () => {
  it('falls back cleanly when Web Speech API is unsupported', () => {
    const onFallback = vi.fn();
    const onStateChange = vi.fn();
    const onTranscript = vi.fn();

    const ctrl = createSpeechController({
      windowRef: {} as Window,
      onFallback,
      onStateChange,
      onTranscript,
    });

    expect(ctrl.isSupported()).toBe(false);
    const started = ctrl.start();
    expect(started).toBe(false);
    expect(onStateChange).toHaveBeenCalledWith(false);
    expect(onFallback).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'unsupported',
        message: expect.stringContaining('text editor'),
      })
    );
  });

  it('falls back gracefully when microphone permission is denied', () => {
    let instanceRef: SpeechRecognitionLike | null = null;
    class MockSpeechRecognition implements SpeechRecognitionLike {
      continuous = false;
      interimResults = false;
      lang = 'en-US';
      onresult = null;
      onerror: ((event: { error?: string }) => void) | null = null;
      onend = null;
      start() {
        instanceRef = this;
      }
      stop() {
        this.onend?.();
      }
    }

    const onFallback = vi.fn();
    const onStateChange = vi.fn();

    const ctrl = createSpeechController({
      windowRef: { SpeechRecognition: MockSpeechRecognition } as unknown as Window,
      onFallback,
      onStateChange,
      onTranscript: vi.fn(),
    });

    expect(ctrl.isSupported()).toBe(true);
    expect(ctrl.start()).toBe(true);
    expect(onStateChange).toHaveBeenLastCalledWith(true);

    // Simulate user denying mic permission
    instanceRef!.onerror?.({ error: 'not-allowed' });
    expect(onStateChange).toHaveBeenLastCalledWith(false);
    expect(onFallback).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'permission-denied',
        message: expect.stringContaining('Microphone permission was denied'),
      })
    );
  });

  it('maps speech errors to helpful non-blocking messages', () => {
    expect(mapSpeechError('audio-capture').reason).toBe('audio-capture');
    expect(mapSpeechError('no-speech').reason).toBe('no-speech');
    expect(mapSpeechError('network').reason).toBe('network');
    expect(mapSpeechError('something-else').reason).toBe('unknown');
  });

  it('delivers finalized transcript chunks and average confidence when speech works', () => {
    let instanceRef: SpeechRecognitionLike | null = null;
    class MockSpeechRecognition implements SpeechRecognitionLike {
      continuous = false;
      interimResults = false;
      lang = 'en-US';
      onresult: SpeechRecognitionLike['onresult'] = null;
      onerror = null;
      onend = null;
      start() {
        instanceRef = this;
      }
      stop() {
        this.onend?.();
      }
    }

    const onTranscript = vi.fn();
    const ctrl = createSpeechController({
      windowRef: { webkitSpeechRecognition: MockSpeechRecognition } as unknown as Window,
      onFallback: vi.fn(),
      onStateChange: vi.fn(),
      onTranscript,
    });

    ctrl.start();
    instanceRef!.onresult?.({
      resultIndex: 0,
      results: [
        { isFinal: true, 0: { transcript: 'I reduced latency by 40 percent', confidence: 0.92 } },
      ],
    });

    expect(onTranscript).toHaveBeenCalledWith('I reduced latency by 40 percent', '', 0.92);
  });
});
