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
| **Text-to-Speech** | Sarvam AI (`bulbul:v3` model with `priya` speaker) |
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
| **App.tsx** | Timer, session state, Tap-to-speak UI, confetti, keyword-based scene detection & focus system, CSS transforms for zoom/pan, glass-style layout, sparkles, circular timer, sound-wave and mic-level visuals |
| **useChat.ts** | Groq chat completions, system prompt, message history, `startConversation`, `sendUserMessage`, `endConversation`, celebration trigger |
| **useSpeech.ts** | MediaRecorder capture, Groq Whisper transcription, Sarvam AI TTS, audio-level metering, `onTranscriptFailed`, `onRecordingReady` callbacks |

---

## Features

- **1-minute timer** — Countdown from 60 seconds; when it hits 0, the AI says goodbye and confetti plays
- **Tap to speak** — User taps the mic button, speaks, then taps "Done" to send the recording
- **Audio level meter** — Visual feedback (color-coded bar) to show mic input level
- **Recording playback** — Optional playback of the recorded audio for debugging
- **Transcript failure handling** — If Whisper returns nothing or a hallucination, a retry message is shown
- **Confetti celebration** — Triggered when the AI detects a correct or enthusiastic answer
- **Dynamic scene focus** — Image automatically zooms and pans to highlighted objects based on conversation keywords
- **Intelligent keyword detection** — Recognizes animals (rabbit, deer, fox, bird, squirrel), flora (flower, mushroom, tree), environment (sky, path), colors, and the girl with her accessories (basket, hood, cape)
- **Negation awareness** — Avoids focusing on objects when child says "don't see" or similar negative phrases
- **Visual emphasis** — Adds colored overlay matching the focused element with smooth CSS transitions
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
| `VITE_SARVAM_API_KEY` | Sarvam AI API key for text-to-speech | Yes |

**Note:** All client-side env vars must be prefixed with `VITE_` so Vite exposes them via `import.meta.env`.

---

## How It Works

### Session Flow

1. **Start** — User clicks "Start 1-Minute Chat!"; the AI greets the child and asks what animals they can spot.
2. **Listen** — When it’s the user’s turn, they tap "Tap to Speak!" and speak into the mic.
3. **Record** — MediaRecorder captures audio in WebM/Opus; an audio level meter shows input.
4. **Transcribe** — On "Done", audio is sent to Groq Whisper for transcription.
5. **Focus (Child)** — If the child mentions an object (e.g., "rabbit"), the image zooms and highlights it immediately.
6. **Respond** — Transcribed text is sent to Groq LLaMA; the AI replies.
7. **Focus (AI)** — If the AI's reply mentions an object, the camera shifts to guide the child's attention there.
8. **Speak** — Sarvam AI synthesizes the reply and plays it through the browser.
9. **Celebrate** — If the reply includes celebratory phrases, confetti is triggered.
10. **Repeat** — Steps 2–9 repeat until the timer reaches 0.
11. **End** — The AI says goodbye, confetti plays, and the session ends.

### AI Behavior

The `useChat` hook uses a system prompt that:

- Describes the forest scene to the model
- Instructs it to ask simple questions about animals, colors, and objects
- Limits responses to 1–2 short sentences
- Encourages celebration ("Wow!", "Amazing!") when the child answers correctly
- Redirects off-topic answers back to the forest

### Dynamic Scene Focus System

The app features an intelligent **scene detection system** that automatically zooms and highlights parts of the forest illustration based on what the child and AI say. This creates an engaging, interactive experience where the visual focus follows the conversation.

#### How Scene Detection Works

1. **Keyword Extraction** — When the child or AI mentions an object (e.g., "rabbit", "fox", "flower"), the system extracts keywords using whole-word matching with a prioritized keyword map.

2. **CSS Transform Application** — Each detected keyword triggers a smooth CSS transition that:
   - **Zooms** the image using `scale(1.2-2.0)` 
   - **Pans** using `translate()` to center the object
   - Applies a **colored overlay** (e.g., green for rabbit, orange for fox) for visual emphasis
   - Displays a **scene label** (e.g., "🔍 rabbit") showing what's in focus

3. **Priority System** — Keywords are prioritized to avoid conflicts:
   - Girl/accessories first (girl, hood, cape, basket)
   - Animals (fox, rabbit, deer, bird, squirrel)
   - Flora (flower, mushroom, tree)
   - Environment (sky, path, leaf)
   - Colors last (green, yellow, pink, purple, blue, orange)

4. **Negation Detection** — Smart filtering prevents focusing when the child says negative phrases like:
   - "I **don't see** any rabbits"
   - "There's **no** fox"
   - The system checks the 4 words before each keyword for negation terms

5. **Focus Hierarchy** — The AI's detected scene **always wins** after a brief delay:
   - Child's speech → immediate focus (to acknowledge their discovery)
   - AI's response → overrides child's focus after 400ms (to guide attention to what the AI is asking about)

6. **Smooth Transitions** — All transforms and overlays use `cubic-bezier(0.4,0,0.2,1)` easing with 0.7s duration for fluid, natural camera movements.

#### Supported Keywords

| Category | Keywords | Transform Example |
|----------|----------|-------------------|
| **Animals** | rabbit, bunny, deer, stag, fox, bird, squirrel | `scale(1.7-2.0) translate(...)` |
| **Girl** | girl, hood, cape, basket, wicker | `scale(1.7-1.9) translate(-20%,20%)` |
| **Flora** | flower, flowers, mushroom, tree, trees, leaf, leaves | `scale(1.3-2.0) translate(...)` |
| **Environment** | path, sky | `scale(1.5) translate(...)` |
| **Colors** | green, yellow, pink, purple, blue, orange | `scale(1.2-1.4) translate(...)` |

The default scene (`scale(1) translate(0%,0%)`) shows the full forest when no keywords are detected.

### Speech Pipeline

- **Input:** MediaRecorder → WebM blob → Groq Whisper
- **Output:** Text → Sarvam AI TTS → ArrayBuffer → Web Audio API playback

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
