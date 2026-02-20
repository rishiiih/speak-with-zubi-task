import { useCallback, useRef, useState } from "react";

interface UseSpeechOptions {
  onTranscription: (text: string) => void;
  onTranscriptFailed?: () => void;
  onRecordingReady?: (url: string) => void; // debug: play back what mic captured
}

interface UseSpeechReturn {
  isListening: boolean;
  canUseSpeech: boolean;
  audioLevel: number;
  startListening: () => void;
  stopListening: () => void;
  speak: (text: string, onEnd?: () => void) => void;
}

const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY as string;
const ELEVEN_API_KEY = import.meta.env.VITE_ELEVENLABS_API_KEY as string;
const VOICE_ID = "21m00Tcm4TlvDq8ikWAM";

const HALLUCINATIONS = new Set([
  "thank you.", "thank you", "thanks.", "thanks",
  "thank you for watching.", "thanks for watching.",
  "you", "you.", ".", "", "bye.", "bye",
  "okay.", "okay", "oh.", "um.", "um",
  "hmm.", "hmm", "uh.", "uh",
]);

async function transcribeAudio(audioBlob: Blob): Promise<string | null> {
  if (audioBlob.size < 5000) {
    console.warn("[STT] Audio too short:", audioBlob.size);
    return null;
  }

  const formData = new FormData();
  formData.append("file", audioBlob, "recording.webm");
  formData.append("model", "whisper-large-v3-turbo");
  formData.append("language", "en");
  formData.append("response_format", "json");

  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${GROQ_API_KEY}` },
    body: formData,
  });

  if (!res.ok) {
    console.error("[STT] Groq error:", await res.text());
    return null;
  }

  const data = await res.json();
  const text = data.text?.trim() ?? "";
  console.log("[STT] Raw transcript:", `"${text}"`, "| Size:", audioBlob.size);

  if (HALLUCINATIONS.has(text.toLowerCase())) {
    console.warn("[STT] Hallucination detected:", text);
    return null;
  }

  return text || null;
}

async function synthesizeSpeech(text: string): Promise<ArrayBuffer | null> {
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": ELEVEN_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text,
        model_id: "eleven_turbo_v2_5",
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
    }
  );

  if (!res.ok) {
    console.error("[TTS] ElevenLabs error:", await res.text());
    return null;
  }

  return await res.arrayBuffer();
}

export function useSpeech({
  onTranscription,
  onTranscriptFailed,
  onRecordingReady,
}: UseSpeechOptions): UseSpeechReturn {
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

  const currentSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const levelCtxRef = useRef<AudioContext | null>(null);

  const canUseSpeech =
    typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

  const stopLevelMonitor = useCallback(() => {
    if (levelRafRef.current) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (levelCtxRef.current && levelCtxRef.current.state !== "closed") {
      levelCtxRef.current.close().catch(() => {});
    }
    levelCtxRef.current = null;
    setAudioLevel(0);
  }, []);

  const startLevelMonitor = useCallback((stream: MediaStream) => {
    try {
      const ctx = new AudioContext();
      levelCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.3;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const rms = Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
        const level = Math.min(100, Math.round((rms / 128) * 200));
        setAudioLevel(level);
        levelRafRef.current = requestAnimationFrame(tick);
      };
      levelRafRef.current = requestAnimationFrame(tick);
      console.log("[Level] Monitor started, track:", stream.getAudioTracks()[0]?.label);
    } catch (e) {
      console.warn("[Level] Could not start:", e);
    }
  }, []);

  const startListening = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      console.log("[Speech] Mic:", stream.getAudioTracks()[0]?.label);

      startLevelMonitor(stream);
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : {});
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        stopLevelMonitor();
        setIsListening(false);

        await new Promise((r) => setTimeout(r, 100));

        if (chunksRef.current.length === 0) {
          console.warn("[Speech] No audio chunks captured");
          onTranscriptFailedRef.current?.();
          return;
        }

        const audioBlob = new Blob(chunksRef.current, {
          type: mimeType || "audio/webm",
        });
        console.log("[Speech] Blob:", audioBlob.size, "bytes");

        // Create playback URL so App can render a play button for debugging
        const url = URL.createObjectURL(audioBlob);
        onRecordingReadyRef.current?.(url);

        const transcript = await transcribeAudio(audioBlob);
        if (transcript) {
          console.log("[Speech] Transcribed:", transcript);
          onTranscriptionRef.current(transcript);
        } else {
          console.warn("[Speech] No valid transcript");
          onTranscriptFailedRef.current?.();
        }
      };

      recorder.start(250);
      setIsListening(true);
      console.log("[Speech] Recording started, mimeType:", mimeType || "default");
    } catch (e) {
      console.error("[Speech] Mic error:", e);
      setIsListening(false);
      onTranscriptFailedRef.current?.();
    }
  }, [startLevelMonitor, stopLevelMonitor]);

  const stopListening = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
  }, []);

  const speak = useCallback((text: string, onEnd?: () => void) => {
    try {
      currentSourceRef.current?.stop();
      currentSourceRef.current = null;
    } catch {}

    synthesizeSpeech(text).then((buffer) => {
      if (!buffer) { onEnd?.(); return; }

      const prevCtx = audioCtxRef.current;
      if (prevCtx && prevCtx.state !== "closed") {
        prevCtx.close().catch(() => {});
      }

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;

      audioCtx.decodeAudioData(buffer, (decoded) => {
        const source = audioCtx.createBufferSource();
        source.buffer = decoded;
        source.connect(audioCtx.destination);
        source.onended = () => {
          if (audioCtx.state !== "closed") audioCtx.close().catch(() => {});
          onEnd?.();
        };
        source.start(0);
        currentSourceRef.current = source;
      }, (err) => {
        console.error("[TTS] Decode error:", err);
        onEnd?.();
      });
    });
  }, []);

  return { isListening, canUseSpeech, audioLevel, startListening, stopListening, speak };
}