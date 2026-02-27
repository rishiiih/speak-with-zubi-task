import { useCallback, useMemo, useRef, useState } from "react";

export type ChatMessage = { role: "user" | "assistant"; text: string };

// Exported so App.tsx can prewarm TTS for this exact string before Start is pressed
export const OPENING_GREETING = "Namaste dost! Hello friend! Look at this jadui jungle — which jaanwar can you spot? Which animals can you see?";

interface UseChatOptions {
  onTriggerCelebration: () => void;
  sceneDescription: string;
}

interface UseChatReturn {
  messages: ChatMessage[];
  isLoading: boolean;
  error: string | null;
  startConversation: () => Promise<string | null>;
  sendUserMessage: (text: string) => Promise<string | null>;
  endConversation: () => Promise<string | null>;
  resetConversation: () => void;
}

const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY as string;
const MODEL = "llama-3.3-70b-versatile";

function isHindi(text: string): boolean {
  if (/[\u0900-\u097F]/.test(text)) return true;
  const HINDI_WORDS = new Set(["haan","nahi","nahin","kya","hai","mujhe","mere","mera",
    "yeh","woh","aur","bahut","accha","theek","dekho","bolo","batao","kuch","sab","kaun","kahan","kaise"]);
  return text.toLowerCase().split(/\s+/).some(w => HINDI_WORDS.has(w));
}

export function useChat({ onTriggerCelebration, sceneDescription }: UseChatOptions): UseChatReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);

  const systemPrompt = useMemo(() => `You are Zubi — a warm, friendly guide with a natural Indian English accent talking to a child aged 4-8 years old in India.

The child is looking at: ${sceneDescription}

CRITICAL RULES:
- NEVER use Devanagari script. ONLY English letters.
- Write Hindi words in English letters only: "Namaste", "Shabash", "Wah", "Arre waah", "Bahut accha", "dost", "jadui", "jaanwar".
- All responses: English only with occasional warm Indian expressions like "Wah!", "Shabash!", "Arre waah!"
- If child speaks Hindi: warmly acknowledge and encourage English. "Wah! Now can you try saying that in English too?"
- KEEP EVERY RESPONSE TO EXACTLY 1 SHORT SENTENCE. Never more. Short = fast.
- Celebrate correct answers: "Wah!", "Shabash!", "Arre waah, you found it!"
- Ask about specific things you can see in the forest scene.`, [sceneDescription]);

  const addMessage = useCallback((msg: ChatMessage) => {
    messagesRef.current = [...messagesRef.current, msg];
    setMessages([...messagesRef.current]);
  }, []);

  const getReply = useCallback(async (userText: string): Promise<string | null> => {
    if (!GROQ_API_KEY) { setError("Missing VITE_GROQ_API_KEY"); return null; }

    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: "system", content: systemPrompt },
            ...messagesRef.current.map(m => ({ role: m.role, content: m.text })),
            { role: "user", content: userText },
          ],
          max_tokens: 80,
          temperature: 0.75,
        }),
      });

      if (!res.ok) { const e = await res.text(); setError("Groq: " + e); return null; }

      const data = await res.json();
      let reply = data.choices?.[0]?.message?.content?.trim() ?? "";
      reply = reply.replace(/[\u0900-\u097F]/g, "").replace(/\s+/g, " ").trim();
      console.log("[Chat] reply:", reply);

      if (/wow|amazing|great|correct|right|yes|found|spot|shabash|wah|accha/i.test(reply)) {
        onTriggerCelebration();
      }

      return reply || null;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed");
      return null;
    }
  }, [systemPrompt, onTriggerCelebration]);

  const startConversation = useCallback(async (): Promise<string | null> => {
    setError(null); setIsLoading(true);
    try {
      // Return the fixed opening greeting directly — no LLM call needed,
      // which means it plays instantly from the prewarm cache
      addMessage({ role: "assistant", text: OPENING_GREETING });
      return OPENING_GREETING;
    } finally { setIsLoading(false); }
  }, [addMessage]);

  const sendUserMessage = useCallback(async (text: string): Promise<string | null> => {
    setError(null); setIsLoading(true);
    addMessage({ role: "user", text });
    const prompt = isHindi(text)
      ? `[Child spoke Hindi. Warmly acknowledge with a romanized Hindi word, encourage English. ONE sentence. No Devanagari.] Child said: "${text}"`
      : text;
    try {
      const reply = await getReply(prompt);
      if (reply) addMessage({ role: "assistant", text: reply });
      return reply;
    } finally { setIsLoading(false); }
  }, [addMessage, getReply]);

  const endConversation = useCallback(async (): Promise<string | null> => {
    setError(null); setIsLoading(true);
    try {
      const reply = await getReply("Say a warm goodbye with one romanized Hindi praise word. ONE sentence only. No Devanagari.");
      if (reply) addMessage({ role: "assistant", text: reply });
      return reply;
    } finally { setIsLoading(false); }
  }, [addMessage, getReply]);

  const resetConversation = useCallback(() => {
    messagesRef.current = []; setMessages([]); setError(null);
  }, []);

  return { messages, isLoading, error, startConversation, sendUserMessage, endConversation, resetConversation };
}