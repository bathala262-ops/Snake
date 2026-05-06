# 🐍 Snake – AI Meeting Assistant

Silent. Smart. Always listening.

## Setup

### 1. Install dependencies
```bash
npm install
electron-rebuild
```

### 2. Add your Groq API key
Get a **free** key at https://console.groq.com/keys

Then either:
- Set env var: `export GROQ_API_KEY=gsk_xxxx`
- Or replace `'YOUR_GROQ_API_KEY_HERE'` in `main.js` line 19

### 3. Add Google Speech credentials
Place your Google Cloud service account JSON at:
```
lazy-job-seeker-4b29b-eb0b308d0ba7.json
```

### 4. Run
```bash
npm start
```
downloade .exe (for desktop version)
npm run build-win

---

## Features
- 🎙 **Manual mic** – click button or press `Space`
- 🔄 **Auto-listen** – click the AUTO pill; silence detection auto-sends after 2.2s
- ⌨️ **Type questions** – text input bar at the bottom
- 👁 **Hide from screen capture** – toggle the HIDE switch
- 🪟 **Frameless glass** – draggable, transparent overlay
- ⚡ **Groq LLaMA 3.3 70B** – ultra-fast inference

## Build
```bash
# macOS Apple Silicon
npm run build-macarm

# Windows
npm run build-win
```

## Models used
- **Groq**: `llama-3.3-70b-versatile` (fast, free tier available)
- **Speech**: Google Cloud Speech-to-Text streaming
