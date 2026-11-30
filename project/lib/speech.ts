// Browser-only helpers around the Web Speech API (speechSynthesis). Only call these from effects / event handlers.

const KEY = 'ea:voice'

export type VoicePrefs = { voiceURI: string | null; rate: number }
const DEFAULTS: VoicePrefs = { voiceURI: null, rate: 1 }

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
}

export function loadVoicePrefs(): VoicePrefs {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    const rate = Number(j?.rate)
    return {
      voiceURI: typeof j?.voiceURI === 'string' ? j.voiceURI : null,
      rate: Number.isFinite(rate) ? Math.min(1.5, Math.max(0.6, rate)) : 1,
    }
  } catch {
    return DEFAULTS
  }
}

export function saveVoicePrefs(p: VoicePrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {}
}

export function listVoices(): SpeechSynthesisVoice[] {
  if (!speechSupported()) return []
  const lang = (navigator.language || 'en').slice(0, 2).toLowerCase()
  return [...window.speechSynthesis.getVoices()].sort((a, b) => {
    const am = a.lang.toLowerCase().startsWith(lang) ? 0 : 1
    const bm = b.lang.toLowerCase().startsWith(lang) ? 0 : 1
    return am - bm || a.name.localeCompare(b.name)
  })
}

/** Voices load asynchronously in some browsers: call back when the list changes. Returns an unsubscribe. */
export function onVoicesChanged(cb: () => void): () => void {
  if (!speechSupported()) return () => {}
  window.speechSynthesis.addEventListener('voiceschanged', cb)
  return () => window.speechSynthesis.removeEventListener('voiceschanged', cb)
}

// Long utterances get cut off in some browsers, so read sentence by sentence.
function chunks(text: string): string[] {
  const out: string[] = []
  for (const para of text.split(/\n+/)) {
    const sentences = para.match(/[^.!?]+[.!?]*\s*/g) ?? [para]
    let cur = ''
    for (const s of sentences) {
      if ((cur + s).length > 180 && cur) {
        out.push(cur.trim())
        cur = s
      } else cur += s
    }
    if (cur.trim()) out.push(cur.trim())
  }
  return out
}

export function stopSpeaking() {
  if (speechSupported()) window.speechSynthesis.cancel()
}

/** Reads `text` aloud with the saved voice and rate. `onEnd` fires when it finishes, fails or is stopped. */
export function speak(text: string, onEnd?: () => void): boolean {
  if (!speechSupported() || !text.trim()) return false
  const synth = window.speechSynthesis
  synth.cancel()
  const prefs = loadVoicePrefs()
  const voice = prefs.voiceURI ? synth.getVoices().find((v) => v.voiceURI === prefs.voiceURI) : undefined
  const parts = chunks(text)
  parts.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part)
    if (voice) {
      u.voice = voice
      u.lang = voice.lang
    }
    u.rate = prefs.rate
    if (i === parts.length - 1) u.onend = () => onEnd?.()
    u.onerror = () => onEnd?.()
    synth.speak(u)
  })
  return true
}
