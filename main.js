const { File } = require('buffer')
globalThis.File = File
const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const fs   = require('fs')
const os   = require('os')

// ─── GLOBALS ──────────────────────────────────────────────────────────────────
let mainWindow        = null
let isInHideMode      = false
let windowState       = { width: 420, height: 560, x: null, y: null }
const isWindows       = process.platform === 'win32'

// ─── GROQ CLIENT ──────────────────────────────────────────────────────────────
let groq = null
try {
  const Groq = require('groq-sdk')
  groq = new Groq({
    apiKey: process.env.GROQ_API_KEY || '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'
  })
  console.log('✓ Groq loaded')
} catch (e) {
  console.error('✗ groq-sdk not found. Run: npm install groq-sdk', e.message)
}

// ─── CREATE WINDOW ────────────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 420,
    height: 560,
    minWidth: 380,
    minHeight: 480,
    alwaysOnTop: true,
    transparent: true,
    frame: false,
    hasShadow: true,
    skipTaskbar: false,
    icon: path.join(__dirname, isWindows ? 'assets/icons/icon.ico' : 'assets/icons/icon.png'),
    backgroundColor: '#00000000',
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      backgroundThrottling: false
    }
  })

  mainWindow.loadFile('index.html')

  if (process.platform === 'darwin') {
    mainWindow.once('ready-to-show', () => {
      mainWindow.show()
      mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
      app.dock.show()
      mainWindow.moveTop()
    })
  }

  mainWindow.on('closed', () => { mainWindow = null })
  console.log('✓ Snake window created')
}

// ─── GROQ WHISPER: Speech-to-Text ─────────────────────────────────────────────
async function transcribeAudio(audioData, mimeType) {
  if (!groq) throw new Error('Groq not loaded')

  // Write audio to a temp file (Groq SDK needs a file path or stream)
  const ext      = mimeType.includes('ogg') ? 'ogg' : 'webm'
  const tmpPath  = path.join(os.tmpdir(), `snake_audio_${Date.now()}.${ext}`)
  const buffer   = Buffer.from(audioData)
  fs.writeFileSync(tmpPath, buffer)

  try {
    const transcription = await groq.audio.transcriptions.create({
      file: fs.createReadStream(tmpPath),
      model: 'whisper-large-v3-turbo',  // fastest Whisper on Groq
      language: 'en',
      response_format: 'text'
    })
    fs.unlinkSync(tmpPath) // cleanup
    // response_format:'text' returns a plain string
    return typeof transcription === 'string' ? transcription : transcription.text || ''
  } catch (err) {
    try { fs.unlinkSync(tmpPath) } catch(e) {}
    throw err
  }
}

// ─── GROQ LLM: Get Answer ─────────────────────────────────────────────────────
async function getGroqAnswer(question) {
  if (!question || !question.trim()) {
    if (mainWindow) mainWindow.webContents.send('answer', "I couldn't hear anything. Please try again.")
    return
  }
  if (!groq) {
    if (mainWindow) mainWindow.webContents.send('answer', 'Groq SDK not loaded. Run: npm install groq-sdk')
    return
  }

  console.log('→ Groq LLM query:', question)
  if (mainWindow) mainWindow.webContents.send('answer-status', 'Thinking…')

  try {
    const completion = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: [
        {
          role: 'system',
          content: `You are Snake, a silent AI meeting assistant.
Provide brief, direct, actionable answers — 2-3 sentences max.
No preamble, no filler. Just the key insight or answer.`
        },
        { role: 'user', content: question }
      ],
      temperature: 0.4,
      max_tokens: 200
    })

    const answer = completion.choices?.[0]?.message?.content
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('answer', answer || 'No answer generated.')
    }
  } catch (err) {
    console.error('Groq LLM error:', err)
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('answer', `Error: ${err.message}`)
    }
  }
}

// ─── IPC: TRANSCRIBE AUDIO (Whisper) ──────────────────────────────────────────
ipcMain.on('transcribe-audio', async (event, { data, mimeType }) => {
  console.log(`▶ Transcribing audio — ${data.length} bytes, type: ${mimeType}`)

  try {
    const transcript = await transcribeAudio(data, mimeType)
    console.log('✓ Whisper transcript:', transcript)

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('transcript-result', transcript)
    }
  } catch (err) {
    console.error('Whisper error:', err)
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('transcription-error', err.message)
    }
  }
})

// ─── IPC: TEXT MESSAGE (direct text → LLM) ────────────────────────────────────
ipcMain.on('text-message', async (event, text) => {
  console.log('→ Text message:', text)
  await getGroqAnswer(text)
})

// ─── IPC: RESET ───────────────────────────────────────────────────────────────
ipcMain.on('reset-transcript', () => {
  console.log('↺ Reset')
})

// ─── IPC: HIDE MODE (screen capture + taskbar) ────────────────────────────────
ipcMain.on('toggle-hide-mode', (event, hide) => {
  if (!mainWindow) return
  isInHideMode = hide

  try {
    if (hide) {
      // 1. Exclude from screen capture
      mainWindow.setContentProtection(true)

      // 2. Hide from taskbar / dock
      mainWindow.setSkipTaskbar(true)
      if (process.platform === 'darwin') {
        app.dock.hide()
        mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
        mainWindow.setAlwaysOnTop(true, 'floating', 1)
      } else if (isWindows) {
        mainWindow.setAlwaysOnTop(true, 'screen-saver', 1)
      }

      console.log('✓ Hide mode ON — invisible to capture & taskbar')
    } else {
      // Restore everything
      mainWindow.setContentProtection(false)
      mainWindow.setSkipTaskbar(false)

      if (process.platform === 'darwin') {
        app.dock.show()
        mainWindow.setVisibleOnAllWorkspaces(false)
        mainWindow.setAlwaysOnTop(true)
      } else if (isWindows) {
        mainWindow.setAlwaysOnTop(true)
      }

      console.log('✓ Hide mode OFF — visible again')
    }
  } catch (err) {
    console.error('Hide mode toggle error:', err)
  }
})

// ─── IPC: WINDOW CONTROLS ─────────────────────────────────────────────────────
ipcMain.on('window-minimize', () => { if (mainWindow) mainWindow.minimize() })
ipcMain.on('window-close',    () => { if (mainWindow) mainWindow.close() })

// ─── APP LIFECYCLE ────────────────────────────────────────────────────────────
app.whenReady().then(createWindow)

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

process.on('uncaughtException',  err => console.error('Uncaught:', err))
process.on('unhandledRejection', err => console.error('Rejection:', err))