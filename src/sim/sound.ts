/**
 * Tiny synthesized lab sounds (no audio files): fizz, hiss, crackle and a pop.
 * Everything is wrapped in try/catch: if audio isn't available the lab still works silently.
 */
let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null
let muted = false

export function setMuted(m: boolean) {
  muted = m
}

/** Call from a click handler so browsers allow audio. */
export function unlockAudio() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx ??= new AC()
    if (ctx.state === 'suspended') void ctx.resume()
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
  } catch {
    ctx = null
  }
}

export interface Hiss {
  set: (level: number) => void
  stop: () => void
}

const SILENT: Hiss = { set: () => {}, stop: () => {} }

export function startHiss(kind: 'fizz' | 'hiss' | 'crackle', level: number): Hiss {
  if (muted || !ctx || !noise) return SILENT
  try {
    const c = ctx
    const src = c.createBufferSource()
    src.buffer = noise
    src.loop = true
    const filter = c.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = kind === 'fizz' ? 6500 : kind === 'hiss' ? 3800 : 2200
    filter.Q.value = kind === 'crackle' ? 1.2 : 0.6
    const gain = c.createGain()
    const base = kind === 'fizz' ? 0.08 : kind === 'hiss' ? 0.16 : 0.2
    gain.gain.value = 0
    gain.gain.linearRampToValueAtTime(base * level, c.currentTime + 0.15)
    src.connect(filter).connect(gain).connect(c.destination)
    src.start()

    // crackle: random little bursts
    let timer = 0
    if (kind === 'crackle') {
      timer = window.setInterval(() => {
        const g = gain.gain
        g.cancelScheduledValues(c.currentTime)
        g.setValueAtTime(base * level * (0.4 + Math.random() * 1.6), c.currentTime)
      }, 45)
    }
    let current = level
    return {
      set: (l) => {
        current = l
        if (kind !== 'crackle') gain.gain.setTargetAtTime(base * current, c.currentTime, 0.1)
        else level = l
      },
      stop: () => {
        window.clearInterval(timer)
        try {
          gain.gain.cancelScheduledValues(c.currentTime)
          gain.gain.setTargetAtTime(0, c.currentTime, 0.08)
          src.stop(c.currentTime + 0.4)
        } catch {
          /* already stopped */
        }
      },
    }
  } catch {
    return SILENT
  }
}

/** A short pop / bang for an explosion. */
export function pop(strength = 1) {
  if (muted || !ctx || !noise) return
  try {
    const c = ctx
    const t = c.currentTime
    const src = c.createBufferSource()
    src.buffer = noise
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 1800
    const g = c.createGain()
    g.gain.setValueAtTime(0.7 * strength, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35)
    src.connect(lp).connect(g).connect(c.destination)
    src.start(t)
    src.stop(t + 0.4)

    const osc = c.createOscillator()
    osc.frequency.setValueAtTime(140, t)
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.25)
    const og = c.createGain()
    og.gain.setValueAtTime(0.6 * strength, t)
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.3)
    osc.connect(og).connect(c.destination)
    osc.start(t)
    osc.stop(t + 0.32)
  } catch {
    /* no audio */
  }
}

/** A short click (a crocodile clip snapping on, a switch). */
export function click(strength = 1) {
  if (muted || !ctx || !noise) return
  try {
    const c = ctx
    const t = c.currentTime
    const src = c.createBufferSource()
    src.buffer = noise
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 2500
    const g = c.createGain()
    g.gain.setValueAtTime(0.35 * strength, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05)
    src.connect(hp).connect(g).connect(c.destination)
    src.start(t)
    src.stop(t + 0.06)
  } catch {
    /* no audio */
  }
}

/** A soft fizz for a moment (filter paper soaking up the salt solution, sandpaper). */
export function brush(kind: 'soak' | 'sand' = 'soak') {
  if (muted || !ctx) return
  const h = startHiss(kind === 'soak' ? 'fizz' : 'hiss', kind === 'soak' ? 1.4 : 0.8)
  window.setTimeout(() => h.stop(), kind === 'soak' ? 700 : 450)
}

/** Two happy notes (a mission done, the LED lights). */
export function chime(high = false) {
  if (muted || !ctx) return
  try {
    const c = ctx
    const t = c.currentTime
    const notes = high ? [784, 1175] : [523, 784]
    notes.forEach((f, i) => {
      const o = c.createOscillator()
      o.type = 'sine'
      o.frequency.value = f
      const g = c.createGain()
      g.gain.setValueAtTime(0.0001, t + i * 0.12)
      g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.12 + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.4)
      o.connect(g).connect(c.destination)
      o.start(t + i * 0.12)
      o.stop(t + i * 0.12 + 0.45)
    })
  } catch {
    /* no audio */
  }
}

export interface Tone {
  set: (freq: number, level: number) => void
  stop: () => void
}
const SILENT_TONE: Tone = { set: () => {}, stop: () => {} }

/** A steady tone: a buzzer ('square') or a little motor humming ('motor'). */
export function startTone(kind: 'buzzer' | 'motor', freq: number, level: number): Tone {
  if (muted || !ctx) return SILENT_TONE
  try {
    const c = ctx
    const o = c.createOscillator()
    o.type = kind === 'buzzer' ? 'square' : 'sawtooth'
    o.frequency.value = freq
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = kind === 'buzzer' ? 2400 : 900
    const g = c.createGain()
    const base = kind === 'buzzer' ? 0.05 : 0.06
    g.gain.value = 0
    g.gain.setTargetAtTime(base * level, c.currentTime, 0.05)
    o.connect(lp).connect(g).connect(c.destination)
    o.start()
    return {
      set: (f, l) => {
        o.frequency.setTargetAtTime(f, c.currentTime, 0.08)
        g.gain.setTargetAtTime(base * l, c.currentTime, 0.08)
      },
      stop: () => {
        try {
          g.gain.setTargetAtTime(0, c.currentTime, 0.05)
          o.stop(c.currentTime + 0.3)
        } catch {
          /* already stopped */
        }
      },
    }
  } catch {
    return SILENT_TONE
  }
}

export const isMuted = () => muted

/** A short electronic beep (a light gate). */
export function beep(freq = 1400) {
  if (muted || !ctx) return
  try {
    const c = ctx
    const t = c.currentTime
    const o = c.createOscillator()
    o.type = 'sine'
    o.frequency.value = freq
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08)
    o.connect(g).connect(c.destination)
    o.start(t)
    o.stop(t + 0.1)
  } catch {
    /* no audio */
  }
}

/** Water being poured (a soft gurgle for a moment). */
export function pour(ms = 900) {
  if (muted || !ctx || !noise) return
  try {
    const c = ctx
    const t = c.currentTime
    const src = c.createBufferSource()
    src.buffer = noise
    src.loop = true
    const lp = c.createBiquadFilter()
    lp.type = 'bandpass'
    lp.frequency.value = 900
    lp.Q.value = 0.8
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.08)
    g.gain.setValueAtTime(0.25, t + ms / 1000 - 0.15)
    g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000)
    // the gurgle: wobble the pitch
    const lfo = c.createOscillator()
    lfo.frequency.value = 9
    const lg = c.createGain()
    lg.gain.value = 350
    lfo.connect(lg).connect(lp.frequency)
    src.connect(lp).connect(g).connect(c.destination)
    src.start(t)
    lfo.start(t)
    src.stop(t + ms / 1000 + 0.05)
    lfo.stop(t + ms / 1000 + 0.05)
  } catch {
    /* no audio */
  }
}

/** A drop into water: plop, or a big splash. */
export function plop(big = false) {
  if (muted || !ctx) return
  try {
    const c = ctx
    const t = c.currentTime
    const o = c.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(big ? 500 : 900, t)
    o.frequency.exponentialRampToValueAtTime(big ? 90 : 220, t + 0.18)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(big ? 0.3 : 0.18, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25)
    o.connect(g).connect(c.destination)
    o.start(t)
    o.stop(t + 0.3)
    if (big && noise) {
      const h = startHiss('hiss', 1.2)
      window.setTimeout(() => h.stop(), 350)
    }
  } catch {
    /* no audio */
  }
}

/** A short happy fanfare (a level done). */
export function fanfare() {
  if (muted || !ctx) return
  try {
    const c = ctx
    const t = c.currentTime
    const notes = [523, 659, 784, 1047]
    notes.forEach((f, i) => {
      const o = c.createOscillator()
      o.type = 'triangle'
      o.frequency.value = f
      const g = c.createGain()
      const at = t + i * 0.11
      g.gain.setValueAtTime(0.0001, at)
      g.gain.exponentialRampToValueAtTime(0.2, at + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, at + (i === notes.length - 1 ? 0.7 : 0.25))
      o.connect(g).connect(c.destination)
      o.start(at)
      o.stop(at + 0.75)
    })
  } catch {
    /* no audio */
  }
}

/** A soft twinkle (stars for a good reading). */
export function twinkle(stars = 3) {
  if (muted || !ctx) return
  try {
    const c = ctx
    const t = c.currentTime
    for (let i = 0; i < stars; i++) {
      const o = c.createOscillator()
      o.type = 'sine'
      o.frequency.value = 1200 + i * 300
      const g = c.createGain()
      const at = t + i * 0.09
      g.gain.setValueAtTime(0.0001, at)
      g.gain.exponentialRampToValueAtTime(0.12, at + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22)
      o.connect(g).connect(c.destination)
      o.start(at)
      o.stop(at + 0.25)
    }
  } catch {
    /* no audio */
  }
}

/** One Geiger counter tick: a very short, sharp crack. */
export function geiger() {
  if (muted || !ctx || !noise) return
  try {
    const c = ctx
    const t = c.currentTime
    const src = c.createBufferSource()
    src.buffer = noise
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 3200
    bp.Q.value = 0.8
    const g = c.createGain()
    g.gain.setValueAtTime(0.5, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.012)
    src.connect(bp).connect(g).connect(c.destination)
    src.start(t)
    src.stop(t + 0.02)
  } catch {
    /* no audio */
  }
}
