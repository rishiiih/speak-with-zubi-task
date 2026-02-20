import { useCallback, useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { useChat } from "./hooks/useChat";
import { useSpeech } from "./hooks/useSpeech";

const TOTAL_SECONDS = 60;
const WARNING_SECONDS = 10;

function Sparkles() {
  const items = useRef(
    Array.from({ length: 18 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 7,
      duration: 6 + Math.random() * 7,
      size: 12 + Math.random() * 16,
      emoji: ["✨", "⭐", "🌟", "💫", "🍃", "🌸"][Math.floor(Math.random() * 6)],
    }))
  ).current;

  return (
    <div style={{ pointerEvents: "none", position: "fixed", inset: 0, overflow: "hidden", zIndex: 5 }}>
      {items.map((s) => (
        <div key={s.id} style={{
          position: "absolute", left: `${s.left}%`, bottom: -40,
          fontSize: s.size, animation: `floatUp ${s.duration}s ${s.delay}s linear infinite`, opacity: 0,
        }}>
          {s.emoji}
        </div>
      ))}
    </div>
  );
}

function CircularTimer({ remaining, total }: { remaining: number; total: number }) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - remaining / total);
  const isWarning = remaining <= WARNING_SECONDS && remaining > 0;
  return (
    <div style={{ position: "relative", width: 56, height: 56, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <svg width="56" height="56" viewBox="0 0 56 56" style={{ position: "absolute" }}>
        <circle cx="28" cy="28" r={radius} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="5" />
        <circle cx="28" cy="28" r={radius} fill="none"
          stroke={isWarning ? "#ff6b6b" : "#6ee7b7"} strokeWidth="5" strokeLinecap="round"
          strokeDasharray={circumference} strokeDashoffset={strokeDashoffset}
          transform="rotate(-90 28 28)" style={{ transition: "stroke-dashoffset 0.9s linear, stroke 0.3s" }}
        />
      </svg>
      <span style={{ fontSize: 14, fontWeight: 900, fontFamily: "Nunito,sans-serif", color: isWarning ? "#ff6b6b" : "white", zIndex: 1 }}>
        {String(remaining).padStart(2, "0")}
      </span>
    </div>
  );
}

function SoundWave() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 3, height: 18 }}>
      {[1,2,3,4,5].map(i => (
        <div key={i} style={{ width: 3, height: "100%", borderRadius: 999, background: "#6ee7b7", animation: `soundBar 0.7s ease-in-out infinite alternate`, animationDelay: `${i * 0.12}s` }} />
      ))}
    </div>
  );
}

export default function App() {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(TOTAL_SECONDS);
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const [transcriptError, setTranscriptError] = useState(false);
  const [lastRecordingUrl, setLastRecordingUrl] = useState<string | null>(null);
  const [isEnding, setIsEnding] = useState(false);

  const isSessionActiveRef = useRef(isSessionActive);
  const isEndingRef = useRef(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { isSessionActiveRef.current = isSessionActive; }, [isSessionActive]);
  useEffect(() => { chatBottomRef.current?.scrollIntoView({ behavior: "smooth" }); });

  const handleTriggerCelebration = useCallback(() => {
    confetti({ particleCount: 120, spread: 70, origin: { y: 0.6 } });
  }, []);

  const { messages, isLoading, error, startConversation, sendUserMessage, endConversation, resetConversation } = useChat({
    onTriggerCelebration: handleTriggerCelebration,
    sceneDescription: "A bright, colorful magical forest with tall trees, sparkling lights, and friendly animals like rabbits, deer, owls, and birds hiding among the leaves. There is also a girl in a red hood carrying a basket.",
  });

  const handleTranscriptFailed = useCallback(() => {
    setTranscriptError(true); setCanSpeak(true);
    setTimeout(() => setTranscriptError(false), 4000);
  }, []);

  const handleRecordingReady = useCallback((url: string) => { setLastRecordingUrl(url); }, []);

  const { isListening, canUseSpeech, audioLevel, startListening, stopListening, speak } = useSpeech({
    onTranscription: async (text) => { await boundHandleUserTranscription(text); },
    onTranscriptFailed: handleTranscriptFailed,
    onRecordingReady: handleRecordingReady,
  });

  const boundHandleUserTranscription = useCallback(async (text: string) => {
    if (!isSessionActiveRef.current) return;
    setCanSpeak(false); setTranscriptError(false); setLastRecordingUrl(null);
    const reply = await sendUserMessage(text);
    if (reply) {
      setIsSpeaking(true);
      speak(reply, () => { setIsSpeaking(false); setTimeout(() => setCanSpeak(true), 1500); });
    } else { setCanSpeak(true); }
  }, [sendUserMessage, speak]);

  const handleTimeUp = useCallback(async () => {
    setIsEnding(true); setCanSpeak(false); stopListening();
    confetti({ particleCount: 200, spread: 120, origin: { y: 0.5 } });
    setTimeout(() => confetti({ particleCount: 100, spread: 80, origin: { x: 0.2, y: 0.6 } }), 300);
    setTimeout(() => confetti({ particleCount: 100, spread: 80, origin: { x: 0.8, y: 0.6 } }), 600);
    const goodbye = await endConversation();
    if (goodbye) {
      setIsSpeaking(true);
      speak(goodbye, () => { setIsSpeaking(false); setIsEnding(false); setIsSessionActive(false); });
    } else { setIsEnding(false); setIsSessionActive(false); }
  }, [endConversation, speak, stopListening]);

  const endSession = useCallback(() => {
    isEndingRef.current = false;
    setIsSessionActive(false); setIsSpeaking(false); setCanSpeak(false);
    setTranscriptError(false); setLastRecordingUrl(null); setIsEnding(false);
    stopListening();
  }, [stopListening]);

  useEffect(() => {
    let interval: number | undefined;
    if (isSessionActive) {
      interval = window.setInterval(() => {
        setRemainingSeconds(prev => {
          if (prev <= 1) {
            window.clearInterval(interval);
            if (!isEndingRef.current) { isEndingRef.current = true; handleTimeUp(); }
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => { if (interval) window.clearInterval(interval); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSessionActive]);

  const handleStart = useCallback(async () => {
    isEndingRef.current = false;
    resetConversation(); setRemainingSeconds(TOTAL_SECONDS);
    setIsSessionActive(true); setCanSpeak(false);
    setTranscriptError(false); setLastRecordingUrl(null); setIsEnding(false);
    const opening = await startConversation();
    if (opening) {
      setIsSpeaking(true);
      speak(opening, () => { setIsSpeaking(false); setTimeout(() => setCanSpeak(true), 1500); });
    } else { setIsSessionActive(false); }
  }, [resetConversation, speak, startConversation]);

  const isWarning = remainingSeconds <= WARNING_SECONDS && remainingSeconds > 0 && isSessionActive && !isEnding;

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fredoka+One&family=Nunito:wght@400;600;700;800;900&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        html, body, #root { width: 100vw; height: 100vh; overflow: hidden; font-family: 'Nunito', sans-serif; background: #0a1a0f; }

        @keyframes floatUp {
          0%   { transform: translateY(0) rotate(0deg); opacity: 0; }
          10%  { opacity: 0.85; }
          90%  { opacity: 0.85; }
          100% { transform: translateY(-110vh) rotate(400deg); opacity: 0; }
        }
        @keyframes soundBar { from { transform: scaleY(0.12); } to { transform: scaleY(1); } }
        @keyframes micRing {
          0%   { box-shadow: 0 0 0 0 rgba(239,68,68,0.8); }
          70%  { box-shadow: 0 0 0 16px rgba(239,68,68,0); }
          100% { box-shadow: 0 0 0 0 rgba(239,68,68,0); }
        }
        @keyframes warningPulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.05); } }
        @keyframes shimmer {
          0%   { background-position: -300% center; }
          100% { background-position: 300% center; }
        }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes glowPulse {
          0%,100% { box-shadow: 0 0 20px rgba(16,185,129,0.4), 0 4px 20px rgba(0,0,0,0.5); }
          50%     { box-shadow: 0 0 42px rgba(16,185,129,0.7), 0 8px 30px rgba(0,0,0,0.5); }
        }
        @keyframes imageFloat {
          0%,100% { transform: translateY(0px); }
          50%     { transform: translateY(-5px); }
        }

        .fredoka { font-family: 'Fredoka One', cursive; }
        .shimmer-text {
          background: linear-gradient(90deg, #6ee7b7, #a78bfa, #fde68a, #6ee7b7);
          background-size: 300% auto;
          -webkit-background-clip: text; -webkit-text-fill-color: transparent;
          background-clip: text; animation: shimmer 4s linear infinite;
        }
        .app-bg {
          background:
            radial-gradient(ellipse at 15% 50%, rgba(34,197,94,0.13) 0%, transparent 55%),
            radial-gradient(ellipse at 85% 30%, rgba(168,85,247,0.10) 0%, transparent 55%),
            radial-gradient(ellipse at 50% 90%, rgba(16,185,129,0.08) 0%, transparent 50%),
            linear-gradient(160deg, #061409 0%, #0d2010 40%, #061409 100%);
        }
        .glass-dark {
          background: rgba(6,18,8,0.75);
          backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px);
          border: 1px solid rgba(255,255,255,0.10);
        }
        .glass-panel {
          background: rgba(8,22,12,0.70);
          backdrop-filter: blur(22px); -webkit-backdrop-filter: blur(22px);
          border: 1px solid rgba(255,255,255,0.09);
        }

        /* The star of the show */
        .image-card {
          border-radius: 24px; overflow: hidden;
          border: 3px solid rgba(110,231,183,0.3);
          box-shadow:
            0 0 0 1px rgba(0,0,0,0.5),
            0 24px 64px rgba(0,0,0,0.75),
            0 0 50px rgba(34,197,94,0.18),
            inset 0 1px 0 rgba(255,255,255,0.12);
          animation: imageFloat 5s ease-in-out infinite;
        }
        .image-card img { display: block; width: 100%; height: 100%; object-fit: cover; }

        .chat-scroll { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.1) transparent; }
        .chat-scroll::-webkit-scrollbar { width: 4px; }
        .chat-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 4px; }

        .bubble-ai {
          background: rgba(255,255,255,0.07); border: 1px solid rgba(255,255,255,0.12);
          color: #d4edda; animation: fadeUp 0.2s ease;
          font-size: 13px; font-weight: 700; line-height: 1.55;
        }
        .bubble-user {
          background: linear-gradient(135deg, #6d28d9, #4338ca); color: white;
          animation: fadeUp 0.2s ease; box-shadow: 0 4px 18px rgba(109,40,217,0.4);
          font-size: 13px; font-weight: 700; line-height: 1.55;
        }
        .btn-start {
          background: linear-gradient(135deg, #059669, #10b981);
          border: none; cursor: pointer; color: white;
          font-family: 'Fredoka One', cursive; letter-spacing: 0.03em;
          animation: glowPulse 2.5s ease-in-out infinite;
          transition: transform 0.15s;
        }
        .btn-start:hover:not(:disabled) { transform: translateY(-3px) scale(1.02); }
        .btn-start:active:not(:disabled) { transform: scale(0.97); }
        .btn-start:disabled { opacity: 0.35; cursor: not-allowed; background: rgba(255,255,255,0.08); box-shadow: none; animation: none; }

        .btn-mic {
          background: linear-gradient(135deg, #7c3aed, #4f46e5);
          box-shadow: 0 0 24px rgba(124,58,237,0.5), 0 4px 16px rgba(0,0,0,0.4);
          border: none; cursor: pointer; color: white;
          font-family: 'Fredoka One', cursive; letter-spacing: 0.02em;
          transition: transform 0.15s, box-shadow 0.15s;
        }
        .btn-mic:hover { transform: translateY(-2px); box-shadow: 0 0 36px rgba(124,58,237,0.7), 0 8px 24px rgba(0,0,0,0.5); }
        .btn-mic:active { transform: scale(0.96); }

        .btn-done {
          background: linear-gradient(135deg, #059669, #10b981);
          box-shadow: 0 0 14px rgba(16,185,129,0.4);
          border: none; cursor: pointer; color: white;
          font-family: 'Nunito', sans-serif; font-weight: 900;
          transition: transform 0.12s;
        }
        .btn-done:active { transform: scale(0.94); }

        .mic-ring { animation: micRing 1.1s infinite; }
        .warning-pop { animation: warningPulse 0.5s ease infinite; }
        .level-fill { transition: width 0.08s ease, background 0.2s; }
        .avatar { width: 30px; height: 30px; border-radius: 50%; flex-shrink: 0; display: flex; align-items: center; justify-content: center; font-size: 15px; }
      `}</style>

      <div className="app-bg" style={{ width: "100vw", height: "100vh", overflow: "hidden", position: "relative" }}>
        <Sparkles />

        <div style={{ position: "relative", zIndex: 10, width: "100%", height: "100%", display: "flex", flexDirection: "column", padding: 18, gap: 14 }}>

          {/* TOP BAR */}
          <div className="glass-dark" style={{ borderRadius: 18, padding: "10px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
            <h1 className="fredoka shimmer-text" style={{ fontSize: 28, lineHeight: 1 }}>🌲 Magical Forest Chat</h1>
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <div style={{
                display: "flex", alignItems: "center", gap: 7, padding: "5px 14px", borderRadius: 999,
                background: isEnding ? "rgba(251,191,36,0.12)" : isSessionActive ? "rgba(52,211,153,0.1)" : "rgba(255,255,255,0.06)",
                border: `1px solid ${isEnding ? "rgba(251,191,36,0.35)" : isSessionActive ? "rgba(52,211,153,0.3)" : "rgba(255,255,255,0.1)"}`,
              }}>
                <div style={{ width: 7, height: 7, borderRadius: "50%", background: isEnding ? "#fbbf24" : isSessionActive ? "#34d399" : "rgba(255,255,255,0.25)", boxShadow: isSessionActive && !isEnding ? "0 0 8px rgba(52,211,153,0.8)" : "none" }} />
                <span style={{ fontSize: 11, fontWeight: 900, letterSpacing: "0.08em", textTransform: "uppercase", color: isEnding ? "#fbbf24" : isSessionActive ? "#34d399" : "rgba(255,255,255,0.3)" }}>
                  {isEnding ? "FINISHING" : isSessionActive ? "LIVE" : "READY"}
                </span>
              </div>
              <CircularTimer remaining={remainingSeconds} total={TOTAL_SECONDS} />
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={endSession} disabled={!isSessionActive && !isEnding} style={{ padding: "5px 13px", borderRadius: 9, fontFamily: "Nunito,sans-serif", border: "1px solid rgba(239,68,68,0.3)", background: "rgba(239,68,68,0.08)", color: isSessionActive || isEnding ? "#f87171" : "rgba(255,255,255,0.15)", fontSize: 12, fontWeight: 800, cursor: isSessionActive || isEnding ? "pointer" : "not-allowed" }}>End</button>
                <button onClick={resetConversation} style={{ padding: "5px 13px", borderRadius: 9, fontFamily: "Nunito,sans-serif", border: "1px solid rgba(255,255,255,0.09)", background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.3)", fontSize: 12, fontWeight: 800, cursor: "pointer" }}>Clear</button>
              </div>
            </div>
          </div>

          {/* CONTENT ROW */}
          <div style={{ flex: 1, display: "flex", gap: 16, minHeight: 0 }}>

            {/* LEFT: Image card + controls */}
            <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "50%", flexShrink: 0 }}>

              {/* The illustration — fixed card, crisp, never stretched */}
              <div className="image-card" style={{ flex: 1, minHeight: 0 }}>
                <img src="/magical-forest.jpg" alt="A magical forest with friendly animals" />
              </div>

              {/* Caption */}
              <div className="glass-dark" style={{ borderRadius: 14, padding: "10px 16px", textAlign: "center" }}>
                <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 13, fontWeight: 700 }}>
                  🌿 Look carefully — what animals and colors can you spot?
                </p>
              </div>

              {/* Banners */}
              {isWarning && (
                <div className="glass-dark warning-pop" style={{ borderRadius: 14, padding: "10px 16px", textAlign: "center", border: "1px solid rgba(239,68,68,0.4)", background: "rgba(239,68,68,0.1)" }}>
                  <span style={{ color: "#fca5a5", fontWeight: 900, fontSize: 15 }}>⏰ Only {remainingSeconds} second{remainingSeconds !== 1 ? "s" : ""} left!</span>
                </div>
              )}
              {isEnding && (
                <div className="glass-dark" style={{ borderRadius: 14, padding: "10px 16px", textAlign: "center", border: "1px solid rgba(251,191,36,0.4)", background: "rgba(251,191,36,0.08)" }}>
                  <span style={{ color: "#fde68a", fontWeight: 900, fontSize: 15 }}>🎉 Amazing job exploring the forest!</span>
                </div>
              )}

              {/* Start button */}
              <button className="btn-start" onClick={handleStart} disabled={isSessionActive || isLoading || isEnding}
                style={{ borderRadius: 16, padding: "15px 24px", fontSize: 18, width: "100%" }}>
                {isEnding ? "✨ Finishing up…" : isSessionActive ? "🌟 Session is Running!" : "🚀 Start 1-Minute Chat!"}
              </button>

              {!canUseSpeech && <p style={{ color: "#f87171", fontSize: 11, fontWeight: 700, textAlign: "center" }}>⚠️ Allow microphone access in your browser</p>}
              {error && <div style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 10, padding: "7px 12px", color: "#f87171", fontSize: 12, fontWeight: 700 }}>{error}</div>}
            </div>

            {/* RIGHT: Conversation panel */}
            <div className="glass-panel" style={{ flex: 1, borderRadius: 24, display: "flex", flexDirection: "column", overflow: "hidden", minHeight: 0 }}>

              {/* Header */}
              <div style={{ padding: "14px 18px 10px", borderBottom: "1px solid rgba(255,255,255,0.07)", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <h2 className="fredoka" style={{ fontSize: 20, color: "rgba(255,255,255,0.85)" }}>💬 Conversation</h2>
                {isSpeaking && !isLoading && (
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <SoundWave />
                    <span style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", fontWeight: 700 }}>{isEnding ? "Saying goodbye…" : "Speaking…"}</span>
                  </div>
                )}
              </div>

              {/* Messages */}
              <div className="chat-scroll" style={{ flex: 1, overflowY: "auto", padding: "14px", display: "flex", flexDirection: "column", gap: 10, minHeight: 0 }}>
                {messages.length === 0 && (
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, textAlign: "center" }}>
                    <span style={{ fontSize: 50 }}>🦉</span>
                    <p style={{ color: "rgba(255,255,255,0.28)", fontSize: 13, fontWeight: 700, lineHeight: 1.6 }}>Press Start and I'll ask you<br />about the magical forest!</p>
                  </div>
                )}
                {messages.map((m, idx) => (
                  <div key={idx} style={{ display: "flex", gap: 7, justifyContent: m.role === "user" ? "flex-end" : "flex-start", alignItems: "flex-end" }}>
                    {m.role === "assistant" && <div className="avatar" style={{ background: "rgba(52,211,153,0.12)", border: "1px solid rgba(52,211,153,0.25)" }}>🦉</div>}
                    <div className={m.role === "user" ? "bubble-user" : "bubble-ai"}
                      style={{ maxWidth: "78%", borderRadius: 16, padding: "9px 13px", borderBottomRightRadius: m.role === "user" ? 4 : 16, borderBottomLeftRadius: m.role === "assistant" ? 4 : 16 }}>
                      {m.text}
                    </div>
                    {m.role === "user" && <div className="avatar" style={{ background: "rgba(124,58,237,0.15)", border: "1px solid rgba(124,58,237,0.25)" }}>🧒</div>}
                  </div>
                ))}
                {isLoading && (
                  <div style={{ display: "flex", gap: 7, alignItems: "flex-end" }}>
                    <div className="avatar" style={{ background: "rgba(52,211,153,0.12)", border: "1px solid rgba(52,211,153,0.25)" }}>🦉</div>
                    <div className="bubble-ai" style={{ borderRadius: 16, borderBottomLeftRadius: 4, padding: "11px 14px", display: "flex", gap: 5, alignItems: "center" }}>
                      {[0,1,2].map(i => <div key={i} style={{ width: 7, height: 7, borderRadius: "50%", background: "rgba(255,255,255,0.3)", animation: `soundBar 0.6s ease-in-out infinite alternate`, animationDelay: `${i * 0.2}s` }} />)}
                    </div>
                  </div>
                )}
                <div ref={chatBottomRef} />
              </div>

              {/* Controls */}
              <div style={{ padding: "10px 14px 14px", flexShrink: 0, borderTop: "1px solid rgba(255,255,255,0.06)", display: "flex", flexDirection: "column", gap: 9 }}>

                {lastRecordingUrl && !isEnding && (
                  <div style={{ background: "rgba(251,191,36,0.07)", border: "1px solid rgba(251,191,36,0.18)", borderRadius: 12, padding: "9px 12px" }}>
                    <p style={{ color: "#fcd34d", fontSize: 11, fontWeight: 800, marginBottom: 5 }}>🎧 Playback — can you hear your voice?</p>
                    <audio controls src={lastRecordingUrl} style={{ width: "100%", height: 26 }} />
                  </div>
                )}

                {transcriptError && (
                  <div style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 12, padding: "9px 12px", textAlign: "center", color: "#fca5a5", fontSize: 12, fontWeight: 800 }}>
                    ⚠️ Couldn't hear you — speak louder and try again!
                  </div>
                )}

                {isSessionActive && canSpeak && !isLoading && !isEnding && (
                  !isListening ? (
                    <button type="button" onPointerDown={(e) => { e.preventDefault(); startListening(); }}
                      className="btn-mic" style={{ width: "100%", padding: "14px", borderRadius: 14, fontSize: 16 }}>
                      🎤 Tap to Speak!
                    </button>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ display: "flex", gap: 8 }}>
                        <div style={{ flex: 1, padding: "11px 13px", borderRadius: 12, background: "rgba(239,68,68,0.09)", border: "1px solid rgba(239,68,68,0.28)", display: "flex", alignItems: "center", justifyContent: "center", gap: 9 }}>
                          <div className="mic-ring" style={{ width: 9, height: 9, borderRadius: "50%", background: "#ef4444", flexShrink: 0 }} />
                          <span style={{ color: "#fca5a5", fontSize: 13, fontWeight: 800 }}>Listening… speak now!</span>
                        </div>
                        <button type="button" onPointerDown={(e) => { e.preventDefault(); stopListening(); }}
                          className="btn-done" style={{ padding: "11px 16px", borderRadius: 12, fontSize: 13 }}>
                          Done ✓
                        </button>
                      </div>
                      <div style={{ background: "rgba(255,255,255,0.07)", borderRadius: 999, height: 9, overflow: "hidden" }}>
                        <div className="level-fill" style={{ height: "100%", borderRadius: 999, width: `${Math.max(2, audioLevel)}%`, background: audioLevel > 30 ? "linear-gradient(90deg,#10b981,#6ee7b7)" : audioLevel > 10 ? "linear-gradient(90deg,#f59e0b,#fcd34d)" : "rgba(255,255,255,0.15)" }} />
                      </div>
                      <p style={{ textAlign: "center", fontSize: 11, fontWeight: 800, color: audioLevel > 30 ? "#6ee7b7" : audioLevel > 10 ? "#fcd34d" : "rgba(255,255,255,0.28)" }}>
                        {audioLevel > 30 ? "✅ Voice detected — click Done!" : audioLevel > 10 ? "⚠️ Speak louder!" : "❌ No voice — check mic"}
                      </p>
                    </div>
                  )
                )}

                {isSessionActive && isSpeaking && !isEnding && !isListening && (
                  <div style={{ padding: "11px 13px", borderRadius: 12, background: "rgba(52,211,153,0.07)", border: "1px solid rgba(52,211,153,0.18)", textAlign: "center", color: "#6ee7b7", fontSize: 13, fontWeight: 800 }}>
                    🔊 Wait for the guide to finish speaking…
                  </div>
                )}
                {isSessionActive && isLoading && (
                  <div style={{ padding: "11px 13px", borderRadius: 12, background: "rgba(124,58,237,0.08)", border: "1px solid rgba(124,58,237,0.18)", textAlign: "center", color: "#c4b5fd", fontSize: 13, fontWeight: 800 }}>
                    ⏳ Thinking of a response…
                  </div>
                )}
                {isEnding && (
                  <div style={{ padding: "11px 13px", borderRadius: 12, background: "rgba(253,230,138,0.08)", border: "1px solid rgba(251,191,36,0.25)", textAlign: "center", color: "#fde68a", fontSize: 14, fontWeight: 900 }}>
                    🌟 What a wonderful forest adventure! 🌟
                  </div>
                )}
                {!isSessionActive && !isEnding && (
                  <p style={{ textAlign: "center", color: "rgba(255,255,255,0.2)", fontSize: 11, fontWeight: 700 }}>Press Start to begin your forest adventure!</p>
                )}
                <p style={{ textAlign: "center", color: "rgba(255,255,255,0.1)", fontSize: 10, fontWeight: 700 }}>Groq Whisper · LLaMA 3.3 · ElevenLabs</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}