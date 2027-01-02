import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useT } from '../../i18n/useLang'
import { ANSWER, CHOICES, FILTER_COLOUR, PS_LEVELS, type Filter, type PsLevel } from '../../sim/photo'
import { currentLevel, levelProgress, NEED_VALUES, settling,
  warmingUp, totalStars, unlockedLevel, usePhoto, type PsRun } from '../../store/photo'
import StepGuide from '../StepGuide'
import { LumiFace } from './PhotoZoom'

export const LEVEL_ICON: Record<PsLevel, string> = { light: '💡', co2: '🫧', temp: '🌡️', colour: '🌈' }
const VAR_OF: Record<PsLevel, (r: PsRun) => string> = {
  light: (r) => `${r.d} cm`,
  co2: (r) => `${r.spoons} 🥄`,
  temp: (r) => `${r.bath} °C`,
  colour: (r) => r.filter,
}

/* =====================================================================
   Lumi the chloroplast: says what to do next
   ===================================================================== */

function nextTip(s: ReturnType<typeof usePhoto.getState>) {
  if (s.askLevel) return 'ask'
  if (s.counting) return 'counting'
  const level = currentLevel(s)
  if (!level) return 'done'
  const { values } = levelProgress(s.runs, level)
  if (!s.shield && s.d < 25) return 'heat'
  if (warmingUp(s)) return 'waitTemp'
  if (settling(s)) return 'wait'
  if (values.length === 0) return `start.${level}`
  return `more.${level}`
}

export function Lumi() {
  const t = useT()
  const s = usePhoto()
  const [, tick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 1000)
    return () => window.clearInterval(id)
  }, [])
  if (!s.guessDone) return null
  const n = s.notice
  const fresh = n && Date.now() - n.at < 4000
  const level = currentLevel(s)
  const have = level ? levelProgress(s.runs, level).values.length : 0
  const text = fresh
    ? n!.key === 'missionDone'
      ? t('ps.n.missionDone').replace('{v}', t(`g.ps.m.${n!.value}`))
      : t(`ps.n.${n!.key}`).replace('{v}', n!.value ?? '')
    : t(`ps.tip.${nextTip(s)}`).replace('{n}', String(level ? Math.max(0, NEED_VALUES[level] - have) : 0))
  const mood = s.water > 38 ? 'hot' : 'happy'
  return (
    <div className="pointer-events-none absolute top-[7.5rem] right-3 z-20 flex max-w-[min(19rem,85%)] items-start gap-1.5 md:top-16">
      <div key={text} className="ika-pop pointer-events-auto rounded-2xl rounded-tr-sm bg-white px-3 py-2 text-[15px] leading-snug font-semibold text-ink shadow-md">
        {text}
      </div>
      <LumiFace className="ika-bob h-11 w-14 shrink-0 drop-shadow" mood={mood} />
    </div>
  )
}

/* =====================================================================
   Guess first, and the question at the end of each level
   ===================================================================== */

export function PsGuessCard({ waiting = false }: { waiting?: boolean }) {
  const t = useT()
  const guess = usePhoto((s) => s.guess)
  const done = usePhoto((s) => s.guessDone)
  const setGuess = usePhoto((s) => s.setGuess)
  const finish = usePhoto((s) => s.finishGuess)
  if (done || waiting) return null
  return (
    <div className="absolute inset-0 z-[25] grid place-items-center bg-[#1f2547]/30 p-3" role="dialog" aria-modal="true" aria-label={t('ps.guess.title')}>
      <div className="w-full max-w-md rounded-[2rem] bg-white p-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <LumiFace className="ika-bob h-12 w-16 shrink-0" />
          <div>
            <h3 className="text-xl font-bold text-ink">{t('ps.guess.title')}</h3>
            <p className="text-sm text-ink-soft">{t('ps.guess.help')}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {(['red', 'green', 'blue'] as Filter[]).map((f) => (
            <button
              key={f}
              onClick={() => setGuess(f)}
              aria-pressed={guess === f}
              className={`h-20 rounded-2xl text-base font-bold text-ink ring-2 ${guess === f ? 'ring-[#1f2547]' : 'ring-transparent'}`}
              style={{ background: FILTER_COLOUR[f] + (guess === f ? '' : '99') }}
            >
              {t(`ps.filter.${f}`)}
            </button>
          ))}
        </div>
        <button onClick={finish} disabled={!guess} className="mt-4 h-12 w-full rounded-full bg-[#1f8a5b] text-base font-bold text-white disabled:opacity-40">
          🔬 {t('ra.guess.go')}
        </button>
      </div>
    </div>
  )
}

export function PsAskCard() {
  const t = useT()
  const level = usePhoto((s) => s.askLevel)
  const runs = usePhoto((s) => s.runs)
  const answer = usePhoto((s) => s.answer)
  const guess = usePhoto((s) => s.guess)
  if (!level) return null
  const { good } = levelProgress(runs, level)
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-[#1f2547]/30 p-3" role="dialog" aria-modal="true" aria-label={t(`ps.ask.${level}`)}>
      <div className="w-full max-w-sm rounded-[2rem] bg-white p-5 shadow-2xl">
        <div className="flex items-center gap-3">
          <LumiFace className="h-11 w-14 shrink-0" />
          <h3 className="text-lg font-bold text-ink">{t(`ps.ask.${level}`)}</h3>
        </div>
        <LevelChart runs={good} level={level} />
        {level === 'colour' && guess && <p className="mt-2 text-sm text-ink-soft">{t('ps.ask.yourGuess').replace('{g}', t(`ps.filter.${guess}`))}</p>}
        <div className="mt-3 grid gap-2">
          {CHOICES[level].map((c) => (
            <button key={c} onClick={() => answer(c)} className="min-h-12 rounded-2xl bg-paper px-4 text-left text-sm font-bold text-ink ring-1 ring-line hover:bg-[#eaf7e6]">
              {t(`ps.choice.${level}.${c}`)}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/** a simple bar chart of a level's counts, in order of the variable */
export function LevelChart({ runs, level }: { runs: PsRun[]; level: PsLevel }) {
  const t = useT()
  // one bar per value (the latest count for it)
  const byVal = new Map<string, PsRun>()
  for (const r of runs) byVal.set(String(level === 'colour' ? r.filter : level === 'light' ? r.d : level === 'co2' ? r.spoons : r.bath), r)
  const list = [...byVal.values()].sort((a, b) =>
    level === 'light' ? b.d - a.d : level === 'co2' ? a.spoons - b.spoons : level === 'temp' ? a.bath - b.bath : 0,
  )
  const max = Math.max(5, ...list.map((r) => r.bubbles))
  if (list.length === 0) return null
  return (
    <div className="mt-3 rounded-2xl bg-paper p-3">
      <div className="flex h-28 items-end gap-2">
        {list.map((r) => (
          <div key={r.id} className="flex flex-1 flex-col items-center gap-1">
            <span className="text-xs font-bold text-ink tabular-nums">{r.bubbles}</span>
            <div
              className="w-full rounded-t-lg"
              style={{ height: `${(r.bubbles / max) * 80 + 2}px`, background: level === 'colour' ? FILTER_COLOUR[r.filter] : '#2f9e44' }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-2">
        {list.map((r) => (
          <span key={r.id} className="flex-1 text-center text-[11px] font-semibold text-ink-soft">
            {level === 'colour' ? t(`ps.filter.${r.filter}`) : VAR_OF[level](r)}
          </span>
        ))}
      </div>
      <p className="mt-1 text-center text-[11px] text-ink-soft">{t('ps.chart.y')}</p>
    </div>
  )
}

/* =====================================================================
   On-screen bar
   ===================================================================== */

export function PsHud() {
  const t = useT()
  const s = usePhoto()
  return (
    <div className="pointer-events-auto absolute right-3 bottom-3 left-3 z-20 flex flex-col items-start gap-2 md:right-auto md:max-w-[calc(100%-7rem)]">
      <div className="flex flex-wrap items-center gap-1.5 rounded-[1.75rem] bg-white/95 p-1.5 shadow-lg">
        {PS_LEVELS.map((l, i) => {
          const open = unlockedLevel(s, l)
          const done = s.missions[l]
          const here = currentLevel(s) === l
          return (
            <span
              key={l}
              title={t(`ps.level.${l}`)}
              className={`flex h-11 items-center gap-1 rounded-full px-3 text-base font-bold ${here ? 'bg-[#1f6b35] text-white' : done ? 'bg-mint/50 text-ink' : 'bg-paper text-ink-soft'}`}
            >
              {open ? (
                <>
                  {i + 1} {LEVEL_ICON[l]}
                  {done && ' ✓'}
                </>
              ) : (
                '🔒'
              )}
            </span>
          )
        })}
        <span className="px-1.5 text-base font-bold text-ink tabular-nums">⭐ {totalStars(s.runs)}</span>
        <button onClick={() => s.openZoom(true)} className="h-11 rounded-full bg-[#1f8a5b] px-4 text-base font-bold text-white hover:bg-[#1a774e]">
          🔬 {t('ps.btn.zoom')}
        </button>
        {PS_LEVELS.every((l) => s.missions[l]) && (
          <button onClick={() => s.openGreenhouse(true)} className="h-11 rounded-full bg-[#ffb703] px-4 text-base font-bold text-ink">
            5 🏡 {t('ps.gh.btn')}
            {s.greenDone && ' ✓'}
          </button>
        )}
      </div>
    </div>
  )
}

/* =====================================================================
   Stars, confetti, badge
   ===================================================================== */

export function PsStarBurst() {
  const t = useT()
  const last = usePhoto((s) => s.lastStars)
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
      <p className="mt-1 rounded-full bg-white/90 px-3 py-1 text-sm font-bold text-ink shadow">{t(`ps.stars.${last.stars}`)}</p>
    </div>
  )
}

export function PsConfetti() {
  const at = usePhoto((s) => s.celebrateAt)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!at) return
    const c = canvas.current
    if (!c) return
    const g = c.getContext('2d')!
    const W = (c.width = c.clientWidth)
    const H = (c.height = c.clientHeight)
    const colours = ['#2f9e44', '#8ce99a', '#ffd23f', '#ff8a3d', '#4f8dff', '#ffffff']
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
        // little leaves
        g.beginPath()
        g.ellipse(0, 0, 8, 4, 0, 0, Math.PI * 2)
        g.fill()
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

export function PsBadge() {
  const t = useT()
  const open = usePhoto((s) => s.badgeOpen)
  const close = usePhoto((s) => s.closeBadge)
  const guess = usePhoto((s) => s.guess)
  if (!open) return null
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-[#1f2547]/30 p-3" role="dialog" aria-modal="true" aria-label={t('ps.badge.title')}>
      <div className="ika-pop w-full max-w-sm rounded-[2rem] bg-white p-5 text-center shadow-2xl">
        <div className="text-6xl">🏅</div>
        <h3 className="mt-1 text-xl font-bold text-ink">{t('ps.badge.title')}</h3>
        <p className="mt-1 text-sm text-ink-soft">{t('ps.badge.body')}</p>
        <p className="mt-3 rounded-2xl bg-paper p-3 text-sm font-semibold text-ink">
          {guess === ANSWER.colour ? t('ps.badge.guessRight') : t('ps.badge.guessWrong').replace('{g}', t(`ps.filter.${guess ?? 'red'}`))}
        </p>
        <button
          onClick={() => {
            close()
            usePhoto.getState().openGreenhouse(true)
          }}
          className="mt-3 h-12 w-full rounded-full bg-[#1f8a5b] text-base font-bold text-white"
        >
          🏡 {t('ps.gh.next')}
        </button>
        <button onClick={close} className="mt-2 h-11 w-full rounded-full bg-paper text-sm font-bold text-ink">
          {t('ra.badge.close')}
        </button>
      </div>
    </div>
  )
}

/* =====================================================================
   Notebook, results, guide
   ===================================================================== */

export function PsMissions() {
  const t = useT()
  const missions = usePhoto((s) => s.missions)
  const done = PS_LEVELS.filter((m) => missions[m]).length
  return (
    <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-bold text-ink">{t('el.missions')}</h3>
        <span className="text-sm text-ink-soft">
          {done} / {PS_LEVELS.length}
        </span>
      </div>
      <ul className="mt-3 space-y-2">
        {PS_LEVELS.map((m, i) => (
          <li key={m} className={`flex gap-3 rounded-2xl p-2.5 text-sm ${missions[m] ? 'bg-mint/30' : 'bg-paper'}`}>
            <span className="text-lg leading-none font-bold text-gold">{missions[m] ? '✓' : i + 1}</span>
            <p className={`font-semibold ${missions[m] ? 'text-ink-soft' : 'text-ink'}`}>
              {LEVEL_ICON[m]} {t(`g.ps.m.${m}`)}
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function PsResults({ runs, compact = false }: { runs: PsRun[]; compact?: boolean }) {
  const t = useT()
  const th = 'py-1.5 pr-2 font-semibold'
  if (runs.length === 0) return <p className="text-sm text-ink-soft">{t('ps.nb.empty')}</p>
  return (
    <div className="overflow-x-auto">
      <table className={`w-full ${compact ? 'text-xs' : 'min-w-[30rem] text-sm'}`}>
        <thead>
          <tr className="border-b border-line text-left align-bottom text-ink-soft">
            <th className={th}>{t('ps.col.level')}</th>
            <th className={th}>d (cm)</th>
            <th className={th}>🥄</th>
            <th className={th}>°C</th>
            <th className={th}>{t('ps.col.light')}</th>
            <th className={th}>{t('ps.col.bubbles')}</th>
            <th className={th}>⭐</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r) => (
            <tr key={r.id} className={`border-b border-line/60 ${r.ok ? '' : 'text-ink-soft'}`}>
              <td className="py-1.5 pr-2">{LEVEL_ICON[r.level]}</td>
              <td className="py-1.5 pr-2 tabular-nums">{r.d}</td>
              <td className="py-1.5 pr-2 tabular-nums">{r.spoons}</td>
              <td className="py-1.5 pr-2 tabular-nums">{r.water.toFixed(0)}</td>
              <td className="py-1.5 pr-2">
                <span className="inline-block h-3 w-3 rounded-full align-middle ring-1 ring-line" style={{ background: FILTER_COLOUR[r.filter] }} /> {!compact && t(`ps.filter.${r.filter}`)}
              </td>
              <td className="py-1.5 pr-2 font-semibold tabular-nums">{r.bubbles}</td>
              <td className="py-1.5 pr-2 whitespace-nowrap">
                <span className="text-[#e0a800]">{'★'.repeat(r.stars)}</span> {r.issues.length > 0 && '⚠️'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function PsNotebook() {
  const t = useT()
  const runs = usePhoto((s) => s.runs)
  return (
    <div className="space-y-3">
      <PsMissions />
      <div className="flex items-center gap-3 rounded-3xl bg-[#fff4cf] p-4 ring-1 ring-[#f0d27a]">
        <span className="text-3xl" aria-hidden>
          ⭐
        </span>
        <div>
          <p className="text-2xl font-bold text-ink tabular-nums">{totalStars(runs)}</p>
          <p className="text-xs text-ink-soft">{t('rd.stars.total')}</p>
        </div>
      </div>
      {PS_LEVELS.map((l) => {
        const { good } = levelProgress(runs, l)
        if (good.length === 0) return null
        return (
          <div key={l} className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <h3 className="font-bold text-ink">
              {LEVEL_ICON[l]} {t(`ps.level.${l}`)}
            </h3>
            <LevelChart runs={good} level={l} />
          </div>
        )
      })}
      <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h3 className="font-bold text-ink">{t('rr.nb.title')}</h3>
        <div className="mt-3">
          <PsResults runs={runs} compact />
        </div>
      </div>
      {runs.length > 0 && (
        <Link to="/report/photosynthesis" className="block rounded-full bg-ink px-4 py-3 text-center text-sm font-semibold text-white">
          {t('read.viewReport')} →
        </Link>
      )}
    </div>
  )
}

export function PsGuide() {
  const t = useT()
  const s = usePhoto()
  const steps = [
    { key: 'guess', icon: '🤔', text: t('g.ps.guess'), done: s.guessDone },
    { key: 'count', icon: '⏱', text: t('g.ps.count'), done: s.runs.length > 0 },
    { key: 'light', icon: '💡', text: t('g.ps.light'), done: s.missions.light },
    { key: 'co2', icon: '🫧', text: t('g.ps.co2'), done: s.missions.co2 },
    { key: 'temp', icon: '🌡️', text: t('g.ps.temp'), done: s.missions.temp },
    { key: 'colour', icon: '🌈', text: t('g.ps.colour'), done: s.missions.colour },
    { key: 'zoom', icon: '🔬', text: t('g.ps.zoom'), done: false },
  ]
  const missions = PS_LEVELS.map((m) => ({ key: m, label: t(`g.ps.m.${m}`), hint: t(`ps.m.${m}.hint`), done: s.missions[m] }))
  return (
    <StepGuide
      steps={steps}
      doneText={t('g.ps.done')}
      missions={missions}
      more={
        <>
          <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <summary className="cursor-pointer text-sm font-semibold text-ink">{t('ak.about')}</summary>
            <div className="mt-3 space-y-2 text-sm leading-relaxed">
              <p className="text-ink">{t('ps.aim')}</p>
              <p className="font-mono text-xs text-ink">{t('ps.formula')}</p>
              <p className="text-ink-soft">{t('ps.why')}</p>
            </div>
          </details>
          <PsRealLife />
        </>
      }
    />
  )
}

export function PsRealLife() {
  const t = useT()
  return (
    <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
      <h3 className="font-bold text-ink">🏠 {t('cl.life.title')}</h3>
      <ul className="mt-2 space-y-1.5 text-sm text-ink">
        {['1', '2', '3'].map((k) => (
          <li key={k}>• {t(`ps.life.${k}`)}</li>
        ))}
      </ul>
    </div>
  )
}
