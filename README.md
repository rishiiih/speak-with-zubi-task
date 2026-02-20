# 🌲 Magical Forest Chat

A real-time, voice-driven AI conversation web app designed for young children. Users explore a magical forest illustration while an AI guide asks questions about what they see. Built for student assignments with a 1-minute timed session, confetti celebrations, and a child-friendly interface.


---

## Overview

**Magical Forest Chat** is a React + Vite single-page application that enables hands-free voice interaction between a child and an AI guide. The AI "sees" a static forest illustration, asks questions about animals and objects in the scene, responds to the child's spoken answers, and triggers confetti when they answer correctly. The session runs for 60 seconds with a visible countdown timer.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Framework** | React 19 |
| **Build Tool** | Vite 7 |
| **Language** | TypeScript |
| **Styling** | Tailwind CSS 3, custom CSS (inline + keyframes) |
| **AI Chat** | Groq API — LLaMA 3.3 70B Versatile |
| **Speech-to-Text** | Groq Whisper (`whisper-large-v3-turbo`) |
| **Text-to-Speech** | ElevenLabs API (`eleven_turbo_v2_5`) |
| **Voice Input** | MediaRecorder API (browser-native audio capture) |
| **Effects** | canvas-confetti |
| **State** | React `useState` + `useRef` |


**Note:** This project uses **only Groq** for AI (chat + Whisper). No Google GenAI SDKs are in use. Any `@google/genai` or `@google/generative-ai` packages in `package.json` are legacy and can be removed.

---

## Project Structure

```
Speak-with-Zubi/
├── public/
│   └── magical-forest.jpg      # Static forest illustration
├── src/
│   ├── App.tsx                 # Main UI component, orchestration
│   ├── main.tsx                # React entry point
│   ├── index.css               # Tailwind directives
│   └── hooks/
│       ├── useChat.ts          # Groq chat API, message history, celebration logic
│       └── useSpeech.ts        # Mic recording, Whisper STT, ElevenLabs TTS
├── index.html
├── vite.config.ts
├── tailwind.config.js
├── tsconfig.json
├── package.json
└── .env                        # API keys (create from .env.example)
```

### Core Components & Hooks

| File | Responsibility |
|------|----------------|
| **App.tsx** | Timer, session state, Tap-to-speak UI, confetti, glass-style layout, sparkles, circular timer, sound-wave and mic-level visuals |
| **useChat.ts** | Groq chat completions, system prompt, message history, `startConversation`, `sendUserMessage`, `endConversation`, celebration trigger |
| **useSpeech.ts** | MediaRecorder capture, Groq Whisper transcription, ElevenLabs TTS, audio-level metering, `onTranscriptFailed`, `onRecordingReady` callbacks |

---

## Features

- **1-minute timer** — Countdown from 60 seconds; when it hits 0, the AI says goodbye and confetti plays
- **Tap to speak** — User taps the mic button, speaks, then taps "Done" to send the recording
- **Audio level meter** — Visual feedback (color-coded bar) to show mic input level
- **Recording playback** — Optional playback of the recorded audio for debugging
- **Transcript failure handling** — If Whisper returns nothing or a hallucination, a retry message is shown
- **Confetti celebration** — Triggered when the AI detects a correct or enthusiastic answer
- **Child-friendly prompts** — System prompt tuned for 4–8 year olds, short responses, simple vocabulary
- **Glass-style UI** — Dark theme with gradients, backdrop blur, and floating sparkles
- **Circular progress timer** — SVG countdown with warning state in the last 10 seconds

---

## Getting Started

### Prerequisites

- **Node.js** 20+ (recommended for Vite and modern tooling)
- **npm** or **yarn**

### Installation

```bash
# Clone the repository
git clone <repo-url>
cd Speak-with-Zubi

# Install dependencies
npm install
```

### Configuration

Create a `.env` file in the project root with your API keys

### Run the App

```bash
# Development
npm run dev

# Production build
npm run build

# Preview production build
npm run preview
```

Open the URL shown in the terminal (typically `http://localhost:5173`).

---

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `VITE_GROQ_API_KEY` | Groq API key for chat (LLaMA) and Whisper transcription | Yes |
| `VITE_ELEVENLABS_API_KEY` | ElevenLabs API key for text-to-speech | Yes |

**Note:** All client-side env vars must be prefixed with `VITE_` so Vite exposes them via `import.meta.env`.

---

## How It Works

### Session Flow

1. **Start** — User clicks "Start 1-Minute Chat!"; the AI greets the child and asks what animals they can spot.
2. **Listen** — When it’s the user’s turn, they tap "Tap to Speak!" and speak into the mic.
3. **Record** — MediaRecorder captures audio in WebM/Opus; an audio level meter shows input.
4. **Transcribe** — On "Done", audio is sent to Groq Whisper for transcription.
5. **Respond** — Transcribed text is sent to Groq LLaMA; the AI replies.
6. **Speak** — ElevenLabs synthesizes the reply and plays it through the browser.
7. **Celebrate** — If the reply includes celebratory phrases, confetti is triggered.
8. **Repeat** — Steps 2–7 repeat until the timer reaches 0.
9. **End** — The AI says goodbye, confetti plays, and the session ends.

### AI Behavior

The `useChat` hook uses a system prompt that:

- Describes the forest scene to the model
- Instructs it to ask simple questions about animals, colors, and objects
- Limits responses to 1–2 short sentences
- Encourages celebration ("Wow!", "Amazing!") when the child answers correctly
- Redirects off-topic answers back to the forest

### Speech Pipeline

- **Input:** MediaRecorder → WebM blob → Groq Whisper
- **Output:** Text → ElevenLabs TTS → ArrayBuffer → Web Audio API playback

Hallucination phrases (e.g. "thank you", "okay", empty) are filtered out before invoking `onTranscription`.

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server |
| `npm run build` | Type-check + production build |
| `npm run preview` | Serve production build locally |
| `npm run lint` | Run ESLint |

---

## Browser Support

- **Chrome/Edge** — Recommended for MediaRecorder, getUserMedia, and Web Audio API
- **Firefox** — Supported; WebM/Opus behavior may vary
- **Safari** — Partial; MediaRecorder formats can differ

Microphone permission is required. The app shows a message if the browser does not support `navigator.mediaDevices.getUserMedia`.

---
