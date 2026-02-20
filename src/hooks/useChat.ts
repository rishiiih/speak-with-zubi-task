// src/hooks/useChat.ts
import { useCallback, useMemo, useRef, useState } from "react";

export type ChatMessage = { role: "user" | "assistant"; text: string };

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

export function useChat({
  onTriggerCelebration,
  sceneDescription,
}: UseChatOptions): UseChatReturn {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);

  const systemPrompt = useMemo(
    () =>
      `You are a friendly, encouraging guide talking to a young child aged 4-8 years old.
The child is looking at an illustration of: ${sceneDescription}
Your job is to ask simple questions about what they can see in the picture and respond warmly to their answers.
Rules:
- Keep every response to 1-2 short sentences maximum
- Use very simple words a young child would understand
- Be enthusiastic and encouraging
- If they answer correctly or spot something, celebrate with "Wow!", "Amazing!", "Great job!" etc.
- If they say something unrelated, gently redirect them back to the forest picture
- Ask about animals, colors, or objects visible in the scene`,
    [sceneDescription]
  );

  const addMessage = useCallback((msg: ChatMessage) => {
    messagesRef.current = [...messagesRef.current, msg];
    setMessages([...messagesRef.current]);
  }, []);

  const generateReply = useCallback(
    async (userText: string): Promise<string | null> => {
      if (!GROQ_API_KEY) {
        setError("Missing VITE_GROQ_API_KEY.");
        return null;
      }

      const groqMessages = [
        ...messagesRef.current.map((m) => ({
          role: m.role,
          content: m.text,
        })),
        { role: "user" as const, content: userText },
      ];

      console.log("[Chat] Sending", groqMessages.length, "messages to Groq");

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
              ...groqMessages,
            ],
            max_tokens: 100,
            temperature: 0.7,
          }),
        });

        if (!res.ok) {
          const errText = await res.text();
          console.error("[Chat] Groq error:", errText);
          setError("Groq API error: " + errText);
          return null;
        }

        const data = await res.json();
        const reply = data.choices?.[0]?.message?.content?.trim();
        console.log("[Chat] Reply:", reply);

        if (reply && /wow|amazing|great|correct|right|yes|found|spot/i.test(reply)) {
          onTriggerCelebration();
        }

        return reply || null;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Request failed.";
        setError(msg);
        return null;
      }
    },
    [systemPrompt, onTriggerCelebration]
  );

  const startConversation = useCallback(async (): Promise<string | null> => {
    setError(null);
    setIsLoading(true);
    try {
      const text = await generateReply(
        "Greet the child warmly and ask what animals they can spot in the magical forest. Keep it to 1-2 short sentences."
      );
      if (text) addMessage({ role: "assistant", text });
      return text;
    } finally {
      setIsLoading(false);
    }
  }, [addMessage, generateReply]);

  const sendUserMessage = useCallback(
    async (text: string): Promise<string | null> => {
      setError(null);
      setIsLoading(true);
      addMessage({ role: "user", text });
      try {
        const reply = await generateReply(text);
        if (reply) addMessage({ role: "assistant", text: reply });
        return reply;
      } finally {
        setIsLoading(false);
      }
    },
    [addMessage, generateReply]
  );

  const endConversation = useCallback(async (): Promise<string | null> => {
    setError(null);
    setIsLoading(true);
    try {
      const text = await generateReply(
        "The one minute session is now over. Say a warm, enthusiastic goodbye to the child. Tell them they did a fantastic job exploring the magical forest. Keep it to 2 short sentences and make it feel like a celebration!"
      );
      if (text) addMessage({ role: "assistant", text });
      return text;
    } finally {
      setIsLoading(false);
    }
  }, [addMessage, generateReply]);

  const resetConversation = useCallback(() => {
    messagesRef.current = [];
    setMessages([]);
    setError(null);
  }, []);

  return {
    messages,
    isLoading,
    error,
    startConversation,
    sendUserMessage,
    endConversation,
    resetConversation,
  };
} 