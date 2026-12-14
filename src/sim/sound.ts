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
