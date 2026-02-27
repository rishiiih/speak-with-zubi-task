import { useCallback, useRef, useState } from "react";

interface UseSpeechOptions {
  onTranscription: (text: string) => void;
  onTranscriptFailed?: () => void;
  onRecordingReady?: (url: string) => void;
}

interface UseSpeechReturn {
  isListening: boolean;
  canUseSpeech: boolean;
  audioLevel: number;
  startListening: () => void;
  stopListening: () => void;
  speak: (text: string, onEnd?: () => void) => void;
  prewarm: (text: string) => void;
}

const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY as string;
const SARVAM_API_KEY = import.meta.env.VITE_SARVAM_API_KEY as string;

const HALLUCINATIONS = new Set([
  "thank you.", "thank you", "thanks.", "thanks",
  "thank you for watching.", "you", "you.", ".", "",
  "bye.", "bye", "okay.", "okay", "oh.", "um.", "um", "hmm.", "hmm", "uh.", "uh",
]);

// ── WHISPER STT ───────────────────────────────────────────────────────────────
async function transcribeAudio(audioBlob: Blob): Promise<string | null> {
  if (audioBlob.size < 5000) { console.warn("[STT] too short"); return null; }

  const formData = new FormData();
  formData.append("file", audioBlob, "recording.webm");
  formData.append("model", "whisper-large-v3-turbo");
  formData.append("response_format", "json");
  formData.append("language", "en");

  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${GROQ_API_KEY}` },
    body: formData,
  });

  if (!res.ok) { console.error("[STT] error:", await res.text()); return null; }
  const data = await res.json();
  const text = data.text?.trim() ?? "";
  console.log("[STT]", `"${text}"`);
  if (HALLUCINATIONS.has(text.toLowerCase())) return null;
  return text || null;
}

// ── SARVAM AI TTS ─────────────────────────────────────────────────────────────
async function fetchSarvamAudio(text: string): Promise<ArrayBuffer | null> {
  const clean = text.replace(/[\u0900-\u097F]/g, "").replace(/\s+/g, " ").trim();
  if (!clean) return null;
  console.log("[TTS] Sarvam AI request:", clean.substring(0, 80));

  try {
    const response = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "API-Subscription-Key": SARVAM_API_KEY,
      },
      body: JSON.stringify({
        inputs: [clean],
        target_language_code: "en-IN",
        speaker: "priya",
        pace: 1.0,
        speech_sample_rate: 8000,
        enable_preprocessing: true,
        model: "bulbul:v3",
      }),
    });

    if (!response.ok) {
      console.error("[TTS] Sarvam AI error:", response.status, await response.text());
      return null;
    }

    const data = await response.json();
    if (!data.audios || data.audios.length === 0) {
      console.error("[TTS] no audio in response");
      return null;
    }

    // Sarvam AI returns base64 encoded audio
    const base64Audio = data.audios[0];
    const binaryString = atob(base64Audio);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    console.log("[TTS] Sarvam AI audio bytes:", bytes.buffer.byteLength);
    return bytes.buffer;
  } catch (err) {
    console.error("[TTS] Sarvam AI error:", err);
    return null;
  }
}

// ── HOOK ──────────────────────────────────────────────────────────────────────
export function useSpeech({ onTranscription, onTranscriptFailed, onRecordingReady }: UseSpeechOptions): UseSpeechReturn {
  const [isListening, setIsListening] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const onTranscriptionRef = useRef(onTranscription);
  const onTranscriptFailedRef = useRef(onTranscriptFailed);
  const onRecordingReadyRef = useRef(onRecordingReady);
  onTranscriptionRef.current = onTranscription;
  onTranscriptFailedRef.current = onTranscriptFailed;
  onRecordingReadyRef.current = onRecordingReady;

  const audioCtxRef = useRef<AudioContext | null>(null);
  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const levelCtxRef = useRef<AudioContext | null>(null);

  // Cache for pre-fetched audio buffers (key = text)
  const audioCacheRef = useRef<Map<string, ArrayBuffer>>(new Map());

  const canUseSpeech = typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

  const getAudioCtx = useCallback((): AudioContext => {
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      audioCtxRef.current = new AudioContext();
    }
    return audioCtxRef.current;
  }, []);

  const stopLevelMonitor = useCallback(() => {
    if (levelRafRef.current) { cancelAnimationFrame(levelRafRef.current); levelRafRef.current = null; }
    if (levelCtxRef.current?.state !== "closed") levelCtxRef.current?.close().catch(() => {});
    levelCtxRef.current = null;
    setAudioLevel(0);
  }, []);

  const startLevelMonitor = useCallback((stream: MediaStream) => {
    try {
      const ctx = new AudioContext();
      levelCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512; analyser.smoothingTimeConstant = 0.3;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const rms = Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length);
        setAudioLevel(Math.min(100, Math.round((rms / 128) * 200)));
        levelRafRef.current = requestAnimationFrame(tick);
      };
      levelRafRef.current = requestAnimationFrame(tick);
    } catch (e) { console.warn("[Level]", e); }
  }, []);

  const startListening = useCallback(async () => {
    try { currentSourceRef.current?.stop(); currentSourceRef.current = null; } catch {}

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      console.log("[STT] mic:", stream.getAudioTracks()[0]?.label);
      startLevelMonitor(stream);
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {});
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };

      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        stopLevelMonitor();
        setIsListening(false);
        await new Promise(r => setTimeout(r, 100));

        if (!chunksRef.current.length) { onTranscriptFailedRef.current?.(); return; }

        const blob = new Blob(chunksRef.current, { type: mimeType || "audio/webm" });
        console.log("[STT] blob size:", blob.size);
        onRecordingReadyRef.current?.(URL.createObjectURL(blob));

        const transcript = await transcribeAudio(blob);
        if (transcript) onTranscriptionRef.current(transcript);
        else onTranscriptFailedRef.current?.();
      };

      recorder.start(250);
      setIsListening(true);
    } catch (e) {
      console.error("[STT] mic error:", e);
      setIsListening(false);
      onTranscriptFailedRef.current?.();
    }
  }, [startLevelMonitor, stopLevelMonitor]);

  const stopListening = useCallback(() => {
    const r = mediaRecorderRef.current;
    if (r && r.state !== "inactive") r.stop();
  }, []);

  // ── prewarm: fetch + cache audio before it's needed ──────────────────────
  // Call this with the opening greeting on mount so it plays instantly on Start
  const prewarm = useCallback((text: string) => {
    const clean = text.replace(/[\u0900-\u097F]/g, "").replace(/\s+/g, " ").trim();
    if (!clean || audioCacheRef.current.has(clean)) return;
    console.log("[TTS] Prewarming:", clean.substring(0, 60));
    fetchSarvamAudio(clean).then(buffer => {
      if (buffer) {
        audioCacheRef.current.set(clean, buffer);
        console.log("[TTS] Prewarm cached:", clean.substring(0, 40));
      }
    });
  }, []);

  // ── speak via Sarvam AI → Web Audio API ───────────────────────────────────
  const speak = useCallback((text: string, onEnd?: () => void) => {
    try { currentSourceRef.current?.stop(); currentSourceRef.current = null; } catch {}

    const clean = text.replace(/[\u0900-\u097F]/g, "").replace(/\s+/g, " ").trim();

    const playBuffer = (buffer: ArrayBuffer) => {
      const ctx = getAudioCtx();
      ctx.decodeAudioData(buffer.slice(0), decoded => {
        try { currentSourceRef.current?.stop(); } catch {}
        const source = ctx.createBufferSource();
        source.buffer = decoded;
        source.connect(ctx.destination);
        currentSourceRef.current = source;
        source.onended = () => {
          console.log("[TTS] playback ended");
          currentSourceRef.current = null;
          onEnd?.();
        };
        ctx.resume().then(() => {
          source.start(0);
          console.log("[TTS] playing, duration:", decoded.duration.toFixed(1), "s");
        }).catch(err => { console.error("[TTS] resume error:", err); onEnd?.(); });
      }, err => { console.error("[TTS] decode error:", err); onEnd?.(); });
    };

    // Use cached buffer if available (from prewarm)
    const cached = audioCacheRef.current.get(clean);
    if (cached) {
      console.log("[TTS] Using cached audio for:", clean.substring(0, 40));
      playBuffer(cached);
      return;
    }

    // Otherwise fetch fresh
    fetchSarvamAudio(clean).then(buffer => {
      if (!buffer) { console.warn("[TTS] no buffer"); onEnd?.(); return; }
      playBuffer(buffer);
    }).catch(err => { console.error("[TTS] fetch error:", err); onEnd?.(); });
  }, [getAudioCtx]);

  return { isListening, canUseSpeech, audioLevel, startListening, stopListening, speak, prewarm };
}