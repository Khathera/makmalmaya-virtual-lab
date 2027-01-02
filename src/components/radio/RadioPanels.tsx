import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useT } from '../../i18n/useLang'
import {
  HALF_LIFE,
  ISOTOPES,
  NEED,
  RA_MISSIONS,
  RAY_COLOUR,
  RAY_SYMBOL,
  RAYS,
  SHIELDS,
  STOPPED_BY,
  type Shield,
} from '../../sim/radio'
import { levelReadings, totalStars, unlocked, useRadio, type RaRun } from '../../store/radio'
import Icon from '../Icon'
import StepGuide from '../StepGuide'

/** how many counts the half-life level needs before choosing the substance */
const MYS_COUNTS = 6

export const SHIELD_ICON: Record<Shield, string> = { none: '—', paper: '📄', aluminium: '🥫', lead: '🧱' }

/* =====================================================================
   Rado the safety robot: tells you what to do next
   ===================================================================== */

function nextTip(s: ReturnType<typeof useRadio.getState>) {
  if (s.askRay) return 'ask'
  if (s.background === null) return s.source ? 'bgNoSource' : 'bg'
  for (const ray of RAYS) {
    if (s.missions[ray]) continue
    if (s.source !== ray) return s.source ? `swap.${ray}` : s.tongs ? `take.${ray}` : 'tongs'
    const { got } = levelReadings(s.runs, ray)
    const missing = NEED[ray].find((n) => !got.includes(n))
    if (missing === 'none') return ray === 'alpha' ? 'noneAlpha' : 'none'
    return `need.${missing}`
  }
  if (!s.missions.mystery) {
    if (s.source !== 'mystery') return s.source ? 'swap.mystery' : s.tongs ? 'take.mystery' : 'tongs'
    if (!s.mystery.running && s.mystery.logs.length === 0) return 'clock'
    if (s.mystery.logs.length < MYS_COUNTS) return s.mystery.running ? 'logMore' : 'resume'
    return 'guessIso'
  }
  return 'done'
}

export function RadoFace({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <line x1="32" y1="4" x2="32" y2="12" stroke="#1f2547" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="32" cy="4" r="3.2" fill="#e63946" />
      <rect x="8" y="12" width="48" height="34" rx="14" fill="#ffd23f" stroke="#1f2547" strokeWidth="2" />
      <rect x="15" y="19" width="34" height="18" rx="9" fill="#1f2547" />
      <circle cx="25" cy="28" r="4" fill="#7dffb0" />
      <circle cx="39" cy="28" r="4" fill="#7dffb0" />
      <path d="M26 40 q6 4 12 0" stroke="#1f2547" strokeWidth="2" fill="none" strokeLinecap="round" />
      <rect x="18" y="46" width="28" height="14" rx="6" fill="#ffd23f" stroke="#1f2547" strokeWidth="2" />
      <circle cx="32" cy="53" r="2" fill="#1f2547" />
      {[0, 1, 2].map((i) => (
        <path key={i} d="M32 53 l0 -5 a5 5 0 0 1 4.3 2.5 z" fill="#1f2547" transform={`rotate(${i * 120 + 30} 32 53)`} />
      ))}
      <rect x="3" y="24" width="6" height="12" rx="3" fill="#ff8a3d" />
      <rect x="55" y="24" width="6" height="12" rx="3" fill="#ff8a3d" />
    </svg>
  )
}

export function Rado() {
  const t = useT()
  const s = useRadio()
  const [, tick] = useState(0)
  useEffect(() => {
    if (!s.notice) return
    const tm = window.setTimeout(() => tick((n) => n + 1), 4200)
    return () => window.clearTimeout(tm)
  }, [s.notice])
  if (!s.guessDone) return null
  const n = s.notice
  const fresh = n && Date.now() - n.at < 4000
  const text = fresh
    ? n!.key === 'missionDone'
      ? t('ra.n.missionDone').replace('{v}', t(`g.ra.m.${n!.value}`))
      : t(`ra.n.${n!.key}`).replace('{v}', n!.value ?? '')
    : t(`ra.tip.${nextTip(s)}`)
  return (
    <div className="pointer-events-none absolute top-[7.5rem] right-3 z-20 flex max-w-[min(18rem,85%)] items-start gap-1.5 md:top-16">
      <div key={text} className="ika-pop pointer-events-auto rounded-2xl rounded-tr-sm bg-white px-3 py-2 text-[15px] leading-snug font-semibold text-ink shadow-md">
        {text}
      </div>
      <RadoFace className="ika-bob h-12 w-12 shrink-0 drop-shadow" />
    </div>
  )
}

/* =====================================================================
   Before the lab: guess which shield stops each ray
   ===================================================================== */

export function GuessCard({ waiting = false }: { waiting?: boolean }) {
  const t = useT()
  const guess = useRadio((s) => s.guess)
  const done = useRadio((s) => s.guessDone)
  const setGuess = useRadio((s) => s.setGuess)
  const finish = useRadio((s) => s.finishGuess)
  // wait until the "about this lab" card is closed, so the two never show together
  if (done || waiting) return null
  const all = RAYS.every((r) => guess[r])
  return (
    <div className="absolute inset-0 z-[25] grid place-items-center bg-[#1f2547]/30 p-3" role="dialog" aria-modal="true" aria-label={t('ra.guess.title')}>
      <div className="w-full max-w-md overflow-y-auto rounded-[2rem] bg-white p-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <RadoFace className="ika-bob h-14 w-14 shrink-0" />
          <div>
            <h3 className="text-xl font-bold text-ink">{t('ra.guess.title')}</h3>
            <p className="text-sm text-ink-soft">{t('ra.guess.help')}</p>
          </div>
        </div>
        <div className="mt-4 space-y-2.5">
          {RAYS.map((r) => (
            <div key={r} className="flex items-center gap-2 rounded-2xl bg-paper p-2">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-lg font-black text-white" style={{ background: RAY_COLOUR[r] }}>
                {RAY_SYMBOL[r]}
              </span>
              <div className="flex flex-1 flex-wrap gap-1.5">
                {SHIELDS.map((sh) => (
                  <button
                    key={sh}
                    onClick={() => setGuess(r, sh)}
                    aria-pressed={guess[r] === sh}
                    className={`h-10 rounded-full px-3 text-sm font-bold ${guess[r] === sh ? 'bg-[#1f2547] text-white' : 'bg-white text-ink ring-1 ring-line'}`}
                  >
                    {SHIELD_ICON[sh]} {t(`ra.shield.${sh}`)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <button onClick={finish} disabled={!all} className="mt-4 h-12 w-full rounded-full bg-[#1f8a5b] text-base font-bold text-white disabled:opacity-40">
          🔬 {t('ra.guess.go')}
        </button>
      </div>
    </div>
  )
}

/* =====================================================================
   After a count: the student works out the corrected count
   ===================================================================== */

export function CountCard() {
  const t = useT()
  const s = useRadio()
  const [val, setVal] = useState('')
  const [wrong, setWrong] = useState(false)
  const [done, setDone] = useState<RaRun | null>(null)
  useEffect(() => {
    if (!s.readOpen) {
      setVal('')
      setWrong(false)
      setDone(null)
    }
  }, [s.readOpen])
  if (!s.readOpen || !s.pending) return null
  const bg = s.background ?? 0
  const check = () => {
    const v = Number(val)
    if (val === '' || Number.isNaN(v)) return
    const before = useRadio.getState().runs.length
    if (s.submitCorrected(v)) setDone(useRadio.getState().runs[before] ?? null)
    else setWrong(true)
  }
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-[#1f2547]/30 p-3" role="dialog" aria-modal="true" aria-label={t('ra.read.title')}>
      <div className="relative w-full max-w-sm rounded-[2rem] bg-white p-5 shadow-2xl">
        <button onClick={s.closeRead} aria-label={t('lab.restart.no')} className="absolute top-3 right-3 grid h-10 w-10 place-items-center rounded-full bg-paper text-ink">
          <Icon name="close" className="h-4 w-4" />
        </button>
        {!done ? (
          <>
            <h3 className="pr-12 text-xl font-bold text-ink">🧮 {t('ra.read.title')}</h3>
            <div className="mt-3 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-2xl bg-[#10261c] p-3">
                <p className="text-xs font-semibold text-[#7dffb0]">{t('ra.read.count')}</p>
                <p className="font-mono text-3xl font-bold text-[#7dffb0]">{s.pending.count}</p>
              </div>
              <div className="rounded-2xl bg-paper p-3">
                <p className="text-xs font-semibold text-ink-soft">{t('ra.read.bg')}</p>
                <p className="font-mono text-3xl font-bold text-ink">{bg}</p>
              </div>
            </div>
            <p className="mt-3 text-sm text-ink">{t('ra.read.help')}</p>
            <div className="mt-2 flex items-center gap-2">
              <input
                inputMode="numeric"
                value={val}
                onChange={(e) => setVal(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && check()}
                aria-label={t('ra.read.title')}
                placeholder="?"
                className="h-12 min-w-0 flex-1 rounded-2xl bg-paper px-4 text-lg font-bold text-ink outline-none focus:ring-2 focus:ring-gold"
              />
              <button onClick={check} className="h-12 rounded-full bg-[#1f8a5b] px-5 text-base font-bold text-white">
                ✔ {t('rd.read.check')}
              </button>
            </div>
            {wrong && (
              <p className="ika-pop mt-2 rounded-2xl bg-[#fff0f0] p-2.5 text-sm font-semibold text-ink">
                {s.pending.tries >= 2 ? t('ra.read.hint').replace('{a}', String(s.pending.count)).replace('{b}', String(bg)) : t('ra.read.again')}
              </p>
            )}
          </>
        ) : (
          <>
            <h3 className="pr-12 text-xl font-bold text-ink">{'⭐'.repeat(done.stars)}</h3>
            <p className="mt-3 rounded-2xl bg-paper p-4 font-mono text-lg text-ink">
              {done.count} − {done.background} = <b>{done.corrected}</b>
            </p>
            <p className="mt-2 text-sm text-ink">
              {SHIELD_ICON[done.shield]} {t(`ra.shield.${done.shield}`)} · {done.d} cm
            </p>
            <button onClick={s.closeRead} className="mt-3 h-12 w-full rounded-full bg-[#ffb703] text-base font-bold text-ink">
              {t('rd.read.next')} ➜
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/** when all the readings for a ray are in: which shield stopped it? */
export function AskCard() {
  const t = useT()
  const ray = useRadio((s) => s.askRay)
  const readOpen = useRadio((s) => s.readOpen)
  const answer = useRadio((s) => s.answer)
  const runs = useRadio((s) => s.runs)
  if (!ray || readOpen) return null
  const { base } = levelReadings(runs, ray)
  const mine = runs.filter((r) => r.source === ray && base && Math.abs(r.d - base.d) < 0.6)
  const last = (sh: Shield) => [...mine].reverse().find((r) => r.shield === sh)
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-[#1f2547]/30 p-3" role="dialog" aria-modal="true" aria-label={t('ra.ask.title')}>
      <div className="w-full max-w-sm rounded-[2rem] bg-white p-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <RadoFace className="h-12 w-12 shrink-0" />
          <h3 className="text-lg font-bold text-ink">{t('ra.ask.title').replace('{r}', t(`ra.ray.${ray}`))}</h3>
        </div>
        <ul className="mt-3 space-y-1 rounded-2xl bg-paper p-3 text-sm text-ink">
          {NEED[ray].map((sh) => (
            <li key={sh} className="flex justify-between">
              <span>
                {SHIELD_ICON[sh]} {t(`ra.shield.${sh}`)}
              </span>
              <b className="font-mono">{last(sh)?.corrected ?? '—'}</b>
            </li>
          ))}
        </ul>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {SHIELDS.map((sh) => (
            <button key={sh} onClick={() => answer(sh)} className="h-14 rounded-2xl bg-paper text-sm font-bold text-ink ring-1 ring-line hover:bg-[#fff4cf]">
              {SHIELD_ICON[sh]}
              <br />
              {t(`ra.shield.${sh}`)}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/* =====================================================================
   On-screen bar: levels, stars, the tongs, and the mystery stopwatch
   ===================================================================== */

const LEVELS = ['alpha', 'beta', 'gamma', 'mystery'] as const

export function RaHud() {
  const t = useT()
  const s = useRadio()
  return (
    <div className="pointer-events-auto absolute right-3 bottom-3 left-3 z-20 flex flex-col items-start gap-2 md:right-auto md:max-w-[calc(100%-7rem)]">
      {s.source === 'mystery' && <MysteryPanel />}
      <div className="flex flex-wrap items-center gap-1.5 rounded-[1.75rem] bg-white/95 p-1.5 shadow-lg">
        {LEVELS.map((l, i) => {
          const open = unlocked(s, l)
          const done = s.missions[l]
          const here = s.source === l
          return (
            <span
              key={l}
              title={t(`ra.level.${l}`)}
              className={`flex h-11 items-center gap-1 rounded-full px-3 text-base font-bold ${
                here ? 'bg-[#1f2547] text-white' : done ? 'bg-mint/50 text-ink' : open ? 'bg-paper text-ink' : 'bg-paper text-ink-soft'
              }`}
            >
              {open ? (
                <>
                  {i + 1} <span style={{ color: here ? '#fff' : l === 'mystery' ? '#b07800' : RAY_COLOUR[l] }}>{l === 'mystery' ? '?' : RAY_SYMBOL[l]}</span>
                  {done && ' ✓'}
                </>
              ) : (
                '🔒'
              )}
            </span>
          )
        })}
        <span className="px-1.5 text-base font-bold text-ink tabular-nums">⭐ {totalStars(s.runs)}</span>
        {s.tongs && (
          <button onClick={s.toggleTongs} title={t('ra.hand.dropTongs')} className="rounded-full bg-[#fff4cf] px-3 py-2 text-sm font-bold text-ink hover:bg-[#ffe9a8]">
            🗜️ {t('ra.hud.tongs')} ✕
          </button>
        )}
        {s.background !== null && <span className="rounded-full bg-paper px-3 py-2 text-sm font-semibold text-ink">{t('ra.hud.bg').replace('{v}', String(s.background))}</span>}
      </div>
    </div>
  )
}

/** Level 4: the stopwatch, the counts so far, and which substance it is */
function MysteryPanel() {
  const t = useT()
  const m = useRadio((s) => s.mystery)
  const start = useRadio((s) => s.startClock)
  const pause = useRadio((s) => s.pauseClock)
  const reset = useRadio((s) => s.resetMystery)
  const counting = useRadio((s) => !!s.counting)
  const guess = useRadio((s) => s.guessIsotope)
  const solved = useRadio((s) => s.missions.mystery)
  const max = Math.max(50, ...m.logs.map((l) => l.corrected))
  const tMax = Math.max(120, ...m.logs.map((l) => l.t), m.t)
  return (
    <div className="ika-pop w-[min(26rem,100%)] rounded-3xl bg-[#fffaf0] p-3 shadow-lg ring-2 ring-[#ffb703]">
      <div className="flex items-center gap-2">
        <p className="text-sm font-bold text-ink">🕵️ {t('ra.mys.title')}</p>
        <span className="ml-auto font-mono text-lg font-bold text-ink">⏱ {Math.floor(m.t)} s</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {m.running ? (
          <button onClick={pause} disabled={counting} className="h-10 rounded-full bg-white px-4 text-sm font-bold text-ink ring-1 ring-line disabled:opacity-40">
            ⏸ {t('ra.mys.pause')}
          </button>
        ) : (
          <button onClick={start} className="h-10 rounded-full bg-[#1f8a5b] px-4 text-sm font-bold text-white">
            ▶ {m.t > 0 ? t('ra.mys.resume') : t('ra.mys.start')}
          </button>
        )}
        {(m.t > 0 || m.logs.length > 0) && (
          <button onClick={reset} disabled={counting} className="h-10 rounded-full bg-white px-4 text-sm font-bold text-ink ring-1 ring-line disabled:opacity-40">
            ↺ {t('ra.mys.reset')}
          </button>
        )}
        <span className="ml-auto rounded-full bg-[#fff4cf] px-3 py-1.5 text-sm font-bold text-ink">
          🔢 {Math.min(m.logs.length, MYS_COUNTS)} / {MYS_COUNTS}
        </span>
      </div>
      <p className="mt-1 text-xs text-ink-soft">{m.logs.length >= MYS_COUNTS ? t('ra.mys.enough') : t('ra.mys.how').replace('{n}', String(MYS_COUNTS))}</p>
      {m.logs.length > 0 && (
        <svg viewBox="0 0 260 106" className="mt-2 w-full rounded-2xl bg-white">
          <line x1="28" y1="90" x2="252" y2="90" stroke="#1f2547" strokeWidth="1" />
          <line x1="28" y1="8" x2="28" y2="90" stroke="#1f2547" strokeWidth="1" />
          <text x="250" y="86" fontSize="8" textAnchor="end" fill="#1f2547">
            {t('ra.mys.time')}
          </text>
          <text x="32" y="14" fontSize="8" fill="#1f2547">
            {t('ra.mys.counts')}
          </text>
          {m.logs.map((l, i) => (
            <circle key={i} cx={28 + (l.t / tMax) * 222} cy={90 - (l.corrected / max) * 80} r="3.5" fill="#e63946" />
          ))}
          {Array.from({ length: Math.floor(tMax / 60) + 1 }, (_, i) => i * 60).map((tt) => (
            <g key={tt}>
              <line x1={28 + (tt / tMax) * 222} x2={28 + (tt / tMax) * 222} y1="90" y2="93" stroke="#1f2547" />
              <text x={28 + (tt / tMax) * 222} y="100" fontSize="8" textAnchor="middle" fill="#1f2547">
                {tt}
              </text>
            </g>
          ))}
          {[0, Math.round(max / 2), max].map((v) => (
            <text key={v} x="25" y={93 - (v / max) * 80} fontSize="8" textAnchor="end" fill="#1f2547">
              {v}
            </text>
          ))}
          {m.logs.length > 0 && (
            <>
              <line x1="28" x2="252" y1={90 - (m.logs[0].corrected / 2 / max) * 80} y2={90 - (m.logs[0].corrected / 2 / max) * 80} stroke="#ffb703" strokeDasharray="4 3" />
              <text x="32" y={100 - (m.logs[0].corrected / 2 / max) * 80} fontSize="8" fill="#b07800">
                {t('ra.mys.half')}
              </text>
            </>
          )}
        </svg>
      )}
      {m.logs.length >= MYS_COUNTS && !solved && (
        <div className="mt-2">
          <p className="text-xs font-semibold text-ink">{t('ra.mys.which')}</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {ISOTOPES.map((iso) => (
              <button
                key={iso}
                onClick={() => guess(iso)}
                className={`h-10 rounded-full px-3 text-xs font-bold ring-1 ${m.guessed === iso ? 'bg-[#e63946] text-white ring-[#e63946]' : 'bg-white text-ink ring-line'}`}
              >
                {t(`ra.iso.${iso}`)} · {HALF_LIFE[iso]} s
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/* =====================================================================
   The end: the safety officer badge, and how the first guesses did
   ===================================================================== */

export function BadgeCard() {
  const t = useT()
  const open = useRadio((s) => s.badgeOpen)
  const close = useRadio((s) => s.closeBadge)
  const guess = useRadio((s) => s.guess)
  if (!open) return null
  const right = RAYS.filter((r) => guess[r] === STOPPED_BY[r]).length
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-[#1f2547]/30 p-3" role="dialog" aria-modal="true" aria-label={t('ra.badge.title')}>
      <div className="ika-pop w-full max-w-sm rounded-[2rem] bg-white p-5 text-center shadow-2xl">
        <div className="text-6xl">🏅</div>
        <h3 className="mt-1 text-xl font-bold text-ink">{t('ra.badge.title')}</h3>
        <p className="mt-1 text-sm text-ink-soft">{t('ra.badge.body')}</p>
        <div className="mt-3 space-y-1.5 rounded-2xl bg-paper p-3 text-left text-sm">
          {RAYS.map((r) => (
            <p key={r} className="flex items-center justify-between gap-2 text-ink">
              <span>
                <b style={{ color: RAY_COLOUR[r] }}>{RAY_SYMBOL[r]}</b> {t('ra.badge.guess')} {SHIELD_ICON[guess[r] ?? 'none']}
              </span>
              <span>
                {t('ra.badge.real')} {SHIELD_ICON[STOPPED_BY[r]]} {guess[r] === STOPPED_BY[r] ? '✅' : '❌'}
              </span>
            </p>
          ))}
        </div>
        <p className="mt-2 font-semibold text-ink">{t('ra.badge.score').replace('{n}', String(right))}</p>
        <button onClick={close} className="mt-3 h-12 w-full rounded-full bg-[#ffb703] text-base font-bold text-ink">
          🎉 {t('ra.badge.close')}
        </button>
      </div>
    </div>
  )
}

/* =====================================================================
   Stars and confetti
   ===================================================================== */

export function RaStarBurst() {
  const t = useT()
  const last = useRadio((s) => s.lastStars)
  const [, tick] = useState(0)
  useEffect(() => {
    if (!last) return
    const tm = window.setTimeout(() => tick((n) => n + 1), 1700)
    return () => window.clearTimeout(tm)
  }, [last])
  if (!last || Date.now() - last.at > 1600) return null
  return (
    <div key={last.at} className="star-burst pointer-events-none absolute inset-x-0 top-[22%] z-50 flex flex-col items-center">
      <div className="flex gap-1 text-5xl drop-shadow-lg sm:text-6xl">
        {[1, 2, 3].map((i) => (
          <span key={i} className={i <= last.stars ? '' : 'opacity-25 grayscale'}>
            ⭐
          </span>
        ))}
      </div>
      <p className="mt-1 rounded-full bg-white/90 px-3 py-1 text-sm font-bold text-ink shadow">{t(`ra.stars.${last.stars}`)}</p>
    </div>
  )
}

export function RaConfetti() {
  const at = useRadio((s) => s.celebrateAt)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!at) return
    const c = canvas.current
    if (!c) return
    const g = c.getContext('2d')!
    const W = (c.width = c.clientWidth)
    const H = (c.height = c.clientHeight)
    const colours = ['#ffb703', '#fb8500', '#2a7fd0', '#e63946', '#2fbf71', '#ffd23f']
    const bits = Array.from({ length: 140 }, () => ({
      x: W / 2 + (Math.random() - 0.5) * W * 0.5,
      y: H * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 11 - 4,
      r: Math.random() * Math.PI,
      c: colours[Math.floor(Math.random() * colours.length)],
    }))
    let raf = 0
    const t0 = performance.now()
    const frame = (now: number) => {
      const k = (now - t0) / 1000
      g.clearRect(0, 0, W, H)
      for (const b of bits) {
        b.vy += 0.32
        b.x += b.vx
        b.y += b.vy
        b.r += 0.2
        g.save()
        g.translate(b.x, b.y)
        g.rotate(b.r)
        g.globalAlpha = Math.max(0, 1 - k / 2.6)
        g.fillStyle = b.c
        g.fillRect(-7, -4, 14, 8)
        g.restore()
      }
      if (k < 2.6) raf = requestAnimationFrame(frame)
      else g.clearRect(0, 0, W, H)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [at])
  return <canvas ref={canvas} className="pointer-events-none absolute inset-0 z-50 h-full w-full" aria-hidden />
}

/* =====================================================================
   Missions, results, notebook, guide
   ===================================================================== */

export function RaMissions() {
  const t = useT()
  const missions = useRadio((s) => s.missions)
  const done = RA_MISSIONS.filter((m) => missions[m]).length
  return (
    <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-bold text-ink">{t('el.missions')}</h3>
        <span className="text-sm text-ink-soft">
          {done} / {RA_MISSIONS.length}
        </span>
      </div>
      <ul className="mt-3 space-y-2">
        {RA_MISSIONS.map((m, i) => (
          <li key={m} className={`flex gap-3 rounded-2xl p-2.5 text-sm ${missions[m] ? 'bg-mint/30' : 'bg-paper'}`}>
            <span className="text-lg leading-none font-bold text-gold">{missions[m] ? '✓' : i + 1}</span>
            <p className={`font-semibold ${missions[m] ? 'text-ink-soft' : 'text-ink'}`}>{t(`g.ra.m.${m}`)}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function RaResults({ runs, compact = false }: { runs: RaRun[]; compact?: boolean }) {
  const t = useT()
  const th = 'py-1.5 pr-2 font-semibold'
  if (runs.length === 0) return <p className="text-sm text-ink-soft">{t('ra.nb.empty')}</p>
  return (
    <div className="overflow-x-auto">
      <table className={`w-full ${compact ? 'text-xs' : 'min-w-[28rem] text-sm'}`}>
        <thead>
          <tr className="border-b border-line text-left align-bottom text-ink-soft">
            <th className={th}>{t('ra.col.source')}</th>
            <th className={th}>{t('ra.col.shield')}</th>
            <th className={th}>d (cm)</th>
            <th className={th}>{t('ra.col.count')}</th>
            <th className={th}>{t('ra.col.corrected')}</th>
            <th className={th}>⭐</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r) => (
            <tr key={r.id} className="border-b border-line/60">
              <td className="py-1.5 pr-2 font-bold" style={{ color: RAY_COLOUR[r.source] }}>
                {RAY_SYMBOL[r.source]}
              </td>
              <td className="py-1.5 pr-2">
                {SHIELD_ICON[r.shield]} {!compact && t(`ra.shield.${r.shield}`)}
              </td>
              <td className="py-1.5 pr-2 tabular-nums">{r.d}</td>
              <td className="py-1.5 pr-2 tabular-nums">{r.count}</td>
              <td className="py-1.5 pr-2 font-semibold tabular-nums">{r.corrected}</td>
              <td className="py-1.5 pr-2 whitespace-nowrap text-[#e0a800]">{'★'.repeat(r.stars)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function MysteryLogTable() {
  const t = useT()
  const logs = useRadio((s) => s.mystery.logs)
  if (logs.length === 0) return null
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-line text-left text-ink-soft">
          <th className="py-1.5 pr-2 font-semibold">{t('ra.mys.time')}</th>
          <th className="py-1.5 pr-2 font-semibold">{t('ra.col.corrected')}</th>
        </tr>
      </thead>
      <tbody>
        {logs.map((l, i) => (
          <tr key={i} className="border-b border-line/60">
            <td className="py-1.5 pr-2 tabular-nums">{l.t}</td>
            <td className="py-1.5 pr-2 tabular-nums">{l.corrected}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function RaNotebook() {
  const t = useT()
  const runs = useRadio((s) => s.runs)
  const bg = useRadio((s) => s.background)
  return (
    <div className="space-y-3">
      <RaMissions />
      <div className="flex items-center gap-3 rounded-3xl bg-[#fff4cf] p-4 ring-1 ring-[#f0d27a]">
        <span className="text-3xl" aria-hidden>
          ⭐
        </span>
        <div>
          <p className="text-2xl font-bold text-ink tabular-nums">{totalStars(runs)}</p>
          <p className="text-xs text-ink-soft">{t('rd.stars.total')}</p>
        </div>
      </div>
      <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h3 className="font-bold text-ink">{t('rr.nb.title')}</h3>
        <p className="mt-1 text-sm text-ink-soft">{bg === null ? t('ra.nb.noBg') : t('ra.hud.bg').replace('{v}', String(bg))}</p>
        <div className="mt-3">
          <RaResults runs={runs} compact />
        </div>
        <div className="mt-3">
          <MysteryLogTable />
        </div>
      </div>
      {runs.length > 0 && (
        <Link to="/report/radioactivity" className="block rounded-full bg-ink px-4 py-3 text-center text-sm font-semibold text-white">
          {t('read.viewReport')} →
        </Link>
      )}
    </div>
  )
}

export function RaGuide() {
  const t = useT()
  const s = useRadio()
  const steps = [
    { key: 'guess', icon: '🤔', text: t('g.ra.guess'), done: s.guessDone },
    { key: 'bg', icon: '🔴', text: t('g.ra.bg'), done: s.background !== null },
    { key: 'tongs', icon: '🗜️', text: t('g.ra.tongs'), done: s.tongs || s.runs.length > 0 },
    { key: 'place', icon: '☢️', text: t('g.ra.place'), done: s.source !== null || s.runs.length > 0 },
    { key: 'count', icon: '🔢', text: t('g.ra.count'), done: s.runs.length > 0 },
    { key: 'shield', icon: '📄', text: t('g.ra.shield'), done: s.missions.alpha },
    { key: 'beta', icon: 'β', text: t('g.ra.beta'), done: s.missions.beta },
    { key: 'gamma', icon: 'γ', text: t('g.ra.gamma'), done: s.missions.gamma },
    { key: 'mystery', icon: '🕵️', text: t('g.ra.mystery'), done: s.missions.mystery },
  ]
  const missions = RA_MISSIONS.map((m) => ({ key: m, label: t(`g.ra.m.${m}`), hint: t(`ra.m.${m}.hint`), done: s.missions[m] }))
  return (
    <StepGuide
      steps={steps}
      doneText={t('g.ra.done')}
      missions={missions}
      more={
        <>
          <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <summary className="cursor-pointer text-sm font-semibold text-ink">{t('ak.about')}</summary>
            <div className="mt-3 space-y-2 text-sm leading-relaxed">
              <p className="text-ink">{t('ra.aim')}</p>
              <p className="font-mono text-xs text-ink">{t('ra.formula')}</p>
              <p className="text-ink-soft">{t('ra.why')}</p>
            </div>
          </details>
          <RaRealLife />
        </>
      }
    />
  )
}

export function RaRealLife() {
  const t = useT()
  return (
    <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
      <h3 className="font-bold text-ink">🏠 {t('cl.life.title')}</h3>
      <ul className="mt-2 space-y-1.5 text-sm text-ink">
        {['1', '2', '3'].map((k) => (
          <li key={k}>• {t(`ra.life.${k}`)}</li>
        ))}
      </ul>
    </div>
  )
}
