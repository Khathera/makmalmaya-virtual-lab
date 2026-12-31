import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useT } from '../../i18n/useLang'
import { AMPS, AMP_MAX_OK, G, MISSIONS, PLANETS, rulerReading, type Eye, type MeasurePoint, type Planet } from '../../sim/pendulum'
import { diagnosePendulum, type PdFit } from '../../sim/pendulumDiagnosis'
import { phys, usePendulum, type PdRun } from '../../store/pendulum'
import Icon from '../Icon'
import StepGuide from '../StepGuide'

const PLANET_ICON: Record<Planet, string> = { earth: '🌍', moon: '🌙', mars: '🔴', jupiter: '🪐' }

/* =====================================================================
   Missions
   ===================================================================== */

export function Missions() {
  const t = useT()
  const missions = usePendulum((s) => s.missions)
  const done = MISSIONS.filter((m) => missions[m]).length
  const allDone = done === MISSIONS.length
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (allDone) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [allDone])
  return (
    <div ref={ref} className={`relative rounded-3xl bg-white p-4 ring-1 ring-line ${allDone ? 'pt-12' : ''}`}>
      {allDone && (
        <span className="stamp-in absolute top-3 right-4 rotate-[-8deg] rounded-md border-[3px] border-[#1f8a5b] bg-white px-3 py-1 text-sm font-black tracking-[0.2em] text-[#1f8a5b] shadow">
          {t('el.allDone')}
        </span>
      )}
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-bold text-ink">{t('el.missions')}</h3>
        <span className="text-sm text-ink-soft">
          {done} / {MISSIONS.length}
        </span>
      </div>
      <ul className="mt-3 space-y-2">
        {MISSIONS.map((m, i) => (
          <li key={m} className={`flex gap-3 rounded-2xl p-2.5 text-sm ${missions[m] ? 'bg-mint/30' : 'bg-paper'}`}>
            <span className="text-lg leading-none font-bold text-gold">{missions[m] ? '✓' : i + 1}</span>
            <p className={`font-semibold ${missions[m] ? 'text-ink-soft' : 'text-ink'}`}>{t(`g.pd.m.${m}`)}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* =====================================================================
   Results table and graph
   ===================================================================== */

export function ResultsTable({ runs, compact = false }: { runs: PdRun[]; compact?: boolean }) {
  const t = useT()
  const th = 'py-1.5 pr-2 font-semibold'
  return (
    <div className="overflow-x-auto">
      <table className={`w-full ${compact ? 'text-xs' : 'min-w-[32rem] text-sm'}`}>
        <thead>
          <tr className="border-b border-line text-left align-bottom text-ink-soft">
            <th className={th}>#</th>
            {!compact && <th className={th}>{t('pd.col.planet')}</th>}
            <th className={th}>l (cm)</th>
            <th className={th}>{t('pd.col.t')}</th>
            <th className={th}>T (s)</th>
            <th className={th}>T² (s²)</th>
            {!compact && <th className={th}>{t('pd.col.gate')}</th>}
            <th className="py-1.5 font-semibold">{t('cl.col.note')}</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r, i) => (
            <tr key={r.id} className="border-b border-line/60 align-top">
              <td className="py-1.5 pr-2 whitespace-nowrap">
                {i + 1}
                {compact && <span className="ml-1">{PLANET_ICON[r.planet]}</span>}
              </td>
              {!compact && <td className="py-1.5 pr-2">{PLANET_ICON[r.planet]} {t(`pd.planet.${r.planet}`)}</td>}
              <td className="py-1.5 pr-2 tabular-nums">{r.l.toFixed(1)}</td>
              <td className="py-1.5 pr-2 tabular-nums">
                {r.t.toFixed(2)} <span className="text-ink-soft">({r.n})</span>
              </td>
              <td className="py-1.5 pr-2 font-semibold tabular-nums">{r.T.toFixed(3)}</td>
              <td className="py-1.5 pr-2 tabular-nums">{r.T2.toFixed(3)}</td>
              {!compact && <td className="py-1.5 pr-2 tabular-nums">{r.gateT != null ? r.gateT.toFixed(3) : '—'}</td>}
              <td className="py-1.5 text-ink-soft">
                {r.issues.map((m) => (
                  <span key={m} className="mr-1 text-[#b0283a]">
                    {t(`pd.short.${m}`)}
                  </span>
                ))}
                {r.issues.length === 0 && '✓'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const PLANET_COLOUR: Record<Planet, string> = { earth: '#2f7fd0', moon: '#6b7280', mars: '#c1522f', jupiter: '#b07a4f' }

/** T² against l: a straight line through the origin; its gradient gives g. */
export function T2Graph({ runs, fits }: { runs: PdRun[]; fits: PdFit[] }) {
  const t = useT()
  const W = 330
  const H = 220
  const L = 36
  const B = 30
  const pw = W - L - 12
  const ph = H - B - 12
  const good = runs.filter((r) => r.issues.length === 0)
  const bad = runs.filter((r) => r.issues.length > 0)
  const maxT2 = Math.max(2, ...runs.map((r) => r.T2)) * 1.1
  const maxL = 110
  const X = (l: number) => L + (l / maxL) * pw
  const Y = (v: number) => 12 + ph - (Math.min(v, maxT2) / maxT2) * ph
  const step = maxT2 > 10 ? 5 : maxT2 > 4 ? 1 : 0.5
  const ticks: number[] = []
  for (let v = 0; v <= maxT2; v += step) ticks.push(v)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t('pd.chart')}>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - 12} y1={Y(v)} y2={Y(v)} stroke="#ece6da" />
          <text x={L - 4} y={Y(v) + 3} fontSize="9" textAnchor="end" fill="#4d5370">
            {v}
          </text>
        </g>
      ))}
      {[0, 20, 40, 60, 80, 100].map((l) => (
        <text key={l} x={X(l)} y={H - 16} fontSize="9" textAnchor="middle" fill="#4d5370">
          {l}
        </text>
      ))}
      <text x={L + pw / 2} y={H - 3} fontSize="10" textAnchor="middle" fill="#1f2547" fontWeight="600">
        l (cm)
      </text>
      <text x={10} y={12 + ph / 2} fontSize="10" textAnchor="middle" fill="#1f2547" fontWeight="600" transform={`rotate(-90 10 ${12 + ph / 2})`}>
        T² (s²)
      </text>
      {fits.map((f) => (
        <line
          key={f.planet}
          x1={X(0)}
          y1={Y(0)}
          x2={X(Math.min(maxL, (maxT2 / f.k) * 100))}
          y2={Y((f.k * Math.min(maxL, (maxT2 / f.k) * 100)) / 100)}
          stroke={PLANET_COLOUR[f.planet]}
          strokeWidth="2"
          strokeDasharray="5 3"
        />
      ))}
      {good.map((r) => (
        <circle key={r.id} cx={X(r.l)} cy={Y(r.T2)} r="4" fill={PLANET_COLOUR[r.planet]} />
      ))}
      {bad.map((r) => (
        <g key={r.id} stroke="#b0283a" strokeWidth="2">
          <line x1={X(r.l) - 4} y1={Y(r.T2) - 4} x2={X(r.l) + 4} y2={Y(r.T2) + 4} />
          <line x1={X(r.l) - 4} y1={Y(r.T2) + 4} x2={X(r.l) + 4} y2={Y(r.T2) - 4} />
        </g>
      ))}
    </svg>
  )
}

export function GResults({ fits }: { fits: PdFit[] }) {
  const t = useT()
  if (fits.length === 0) return <p className="text-sm text-ink-soft">{t('pd.g.need')}</p>
  return (
    <ul className="space-y-1.5 text-sm">
      {fits.map((f) => (
        <li key={f.planet} className="flex flex-wrap items-baseline gap-x-2 rounded-xl bg-paper p-2.5">
          <span className="font-semibold text-ink">
            {PLANET_ICON[f.planet]} {t(`pd.planet.${f.planet}`)}
          </span>
          <span className="text-ink">
            g = <span className="font-bold">{f.g.toFixed(2)}</span> m s⁻²
          </span>
          <span className="text-ink-soft">
            ({t('pd.g.real')} {G[f.planet].toFixed(2)} · {f.errPct.toFixed(1)}%)
          </span>
        </li>
      ))}
    </ul>
  )
}

export function PendulumNotebook() {
  const t = useT()
  const runs = usePendulum((s) => s.runs)
  const mistakes = usePendulum((s) => s.mistakes)
  const d = diagnosePendulum(runs, mistakes)
  const tone = d.score >= 80 ? 'text-[#1f8a5b]' : d.score >= 50 ? 'text-gold' : 'text-[#d8343f]'
  return (
    <div className="space-y-3">
      <Missions />
      <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h3 className="font-bold text-ink">{t('rr.nb.title')}</h3>
        <p className="mt-1 text-sm text-ink-soft">{t('pd.nb.help')}</p>
        {runs.length === 0 ? (
          <p className="mt-3 text-sm text-ink-soft">{t('pd.nb.empty')}</p>
        ) : (
          <div className="mt-3">
            <ResultsTable runs={runs} compact />
          </div>
        )}
      </div>
      {runs.length > 0 && (
        <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
          <h3 className="font-bold text-ink">{t('pd.chart')}</h3>
          <p className="mt-1 text-xs text-ink-soft">{t('pd.chartKey')}</p>
          <T2Graph runs={runs} fits={d.fits} />
          <div className="mt-2">
            <GResults fits={d.fits} />
          </div>
        </div>
      )}
      {runs.length > 0 && (
        <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
          <h3 className="font-bold text-ink">{t('ak.dx.title')}</h3>
          <div className="mt-2 flex items-baseline gap-3">
            <span className={`text-5xl leading-none font-bold ${tone}`}>{d.score}</span>
            <span className="text-sm text-ink-soft">/ 100 · {t('pd.dx.score')}</span>
          </div>
          {d.mistakes.length === 0 ? (
            <p className="mt-3 flex gap-2 text-sm text-ink">
              <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-[#1f8a5b]" />
              {t('pd.dx.clean')}
            </p>
          ) : (
            <ul className="mt-3 space-y-2 text-sm">
              {d.mistakes.map((m) => (
                <li key={m} className="rounded-xl bg-pink/20 p-2.5 ring-1 ring-pink/60">
                  <p className="font-semibold text-[#b0283a]">{t(`err.${m}.title`)}</p>
                  <p className="mt-0.5 text-ink">→ {t(`err.${m}.fix`)}</p>
                </li>
              ))}
            </ul>
          )}
          <Link to="/report/pendulum" className="mt-4 inline-block rounded-full bg-gold px-4 py-2 text-sm font-semibold text-white hover:bg-gold/90">
            {t('read.viewReport')} →
          </Link>
        </div>
      )}
    </div>
  )
}

/* =====================================================================
   Guide
   ===================================================================== */

export function PendulumGuide() {
  const t = useT()
  const s = usePendulum()
  const earthLengths = new Set(s.runs.filter((r) => r.planet === 'earth').map((r) => r.l)).size
  const steps = [
    { key: 'length', icon: '📏', text: t('g.pd.length'), done: !!s.measured && s.measured.stringCm === s.stringCm },
    { key: 'pull', icon: '👉', text: t('g.pd.pull'), done: s.bob !== 'rest' || s.runs.length > 0 },
    { key: 'release', icon: '🪀', text: t('g.pd.release'), done: s.bob === 'swinging' || s.runs.length > 0 },
    { key: 'time', icon: '⏱️', text: t('g.pd.time'), done: s.watch.value > 0 || s.runs.length > 0 },
    { key: 'record', icon: '📝', text: t('g.pd.record'), done: s.runs.length > 0 },
    { key: 'more', icon: '🔁', text: `${t('g.pd.more')} (${Math.min(5, earthLengths)}/5)`, done: earthLengths >= 5 },
    { key: 'graph', icon: '📈', text: t('g.pd.graph'), done: s.missions.g },
    { key: 'planet', icon: '🚀', text: t('g.pd.planet'), done: s.missions.planet },
  ]
  const missions = MISSIONS.map((m) => ({ key: m, label: t(`g.pd.m.${m}`), hint: t(`pd.m.${m}.hint`), done: s.missions[m] }))
  const btn = 'min-h-10 rounded-full px-3 text-xs font-semibold ring-1 bg-white text-ink ring-line hover:bg-paper disabled:opacity-40'
  return (
    <StepGuide
      steps={steps}
      doneText={t('g.pd.done')}
      missions={missions}
      more={
        <>
          <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <summary className="cursor-pointer text-sm font-semibold text-ink">{t('sl.buttons')}</summary>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => s.openMeasure(true)} className={btn}>
                📏 {t('pd.btn.measure')}
              </button>
              <button onClick={s.clickBob} className={btn}>
                {s.bob === 'rest' ? t('pd.btn.pull') : s.bob === 'pulled' ? t('pd.btn.release') : t('pd.btn.catch')}
              </button>
              <button onClick={s.clickWatch} className={btn}>
                ⏱️ {s.watch.running ? t('pd.btn.stop') : t('pd.btn.start')}
              </button>
              <button onClick={s.toggleGate} className={btn}>
                {s.gate ? t('pd.hand.gateOff') : t('pd.hand.gateOn')}
              </button>
              {PLANETS.map((p) => (
                <button key={p} onClick={() => s.setPlanet(p)} disabled={s.planet === p} className={btn}>
                  {PLANET_ICON[p]} {t(`pd.planet.${p}`)}
                </button>
              ))}
            </div>
          </details>
          <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <summary className="cursor-pointer text-sm font-semibold text-ink">{t('ak.about')}</summary>
            <div className="mt-3 space-y-2 text-sm leading-relaxed">
              <p className="text-ink">{t('pd.aim')}</p>
              <p className="font-mono text-xs text-ink">T = 2π √(l / g)   ⇒   T² = (4π² / g) l</p>
              <p className="text-ink-soft">{t('pd.why')}</p>
            </div>
          </details>
          <RealLife />
        </>
      }
    />
  )
}

export function RealLife() {
  const t = useT()
  return (
    <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
      <h3 className="font-bold text-ink">🏠 {t('cl.life.title')}</h3>
      <ul className="mt-2 space-y-1.5 text-sm text-ink">
        {['1', '2', '3'].map((k) => (
          <li key={k}>• {t(`pd.life.${k}`)}</li>
        ))}
      </ul>
    </div>
  )
}

/* =====================================================================
   On-screen controls: length, pull angle, stopwatch, speed
   ===================================================================== */

function WatchText() {
  const [, tick] = useState(0)
  const running = usePendulum((s) => s.watch.running)
  const value = usePendulum((s) => s.watch.value)
  const start = usePendulum((s) => s.watch.start)
  useEffect(() => {
    if (!running) return
    let raf = 0
    const loop = () => {
      tick((n) => n + 1)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [running])
  const v = running ? phys.t - start : value
  return <span className="font-mono text-2xl font-bold text-ink tabular-nums">{v.toFixed(2)}</span>
}

export function PendulumHud() {
  const t = useT()
  const s = usePendulum()
  const chip = (on: boolean) =>
    `min-h-9 rounded-full px-2.5 text-xs font-semibold ring-1 ${on ? 'bg-ink text-white ring-ink' : 'bg-white text-ink ring-line hover:bg-paper'}`
  const icon = 'grid h-9 w-9 place-items-center rounded-full bg-white text-lg font-bold text-ink ring-1 ring-line hover:bg-paper disabled:opacity-40'
  // on a phone the settings fold away so the pendulum stays visible
  const [more, setMore] = useState(false)
  const fold = more ? 'flex' : 'max-md:hidden flex'
  return (
    <div className="pointer-events-auto absolute bottom-14 left-3 z-20 flex max-w-[calc(100%-7rem)] flex-col items-start gap-2 md:bottom-3">
      <button onClick={() => setMore((m) => !m)} aria-expanded={more} className={`${chip(more)} md:hidden`}>
        ⚙️ {t('pd.hud.settings')} · {s.stringCm} cm · {s.amp}°
      </button>
      <div className={`${fold} flex-wrap items-center gap-2 rounded-2xl bg-white/95 p-2 shadow ring-1 ring-line`}>
        <span className="px-1 text-xs font-semibold text-ink-soft">{t('pd.hud.string')}</span>
        <button onClick={() => s.changeLength(-1)} className={icon} aria-label={t('pd.hand.up')}>
          −
        </button>
        <span className="min-w-[3.5rem] text-center font-bold text-ink tabular-nums">{s.stringCm} cm</span>
        <button onClick={() => s.changeLength(1)} className={icon} aria-label={t('pd.hand.down')}>
          +
        </button>
        <span className="ml-1 px-1 text-xs font-semibold text-ink-soft">{t('pd.hud.pull')}</span>
        {AMPS.map((a) => (
          <button key={a} onClick={() => s.setAmp(a)} className={`${chip(s.amp === a)} ${a > AMP_MAX_OK && s.amp !== a ? '!text-[#b0283a]' : ''}`}>
            {a}°
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/95 p-2.5 shadow ring-1 ring-line">
        <span className="text-lg" aria-hidden>
          ⏱️
        </span>
        <WatchText />
        <span className="text-sm text-ink-soft">s</span>
        <span className="rounded-full bg-paper px-2.5 py-1 text-sm font-semibold text-ink tabular-nums">
          {t('pd.hud.swings')}: {s.watch.running ? s.count : s.watch.n}
        </span>
        <button onClick={s.clickWatch} className={`min-h-10 rounded-full px-4 text-sm font-semibold text-white ${s.watch.running ? 'bg-[#d8343f]' : 'bg-[#1f8a5b]'}`}>
          {s.watch.running ? t('pd.btn.stop') : t('pd.btn.start')}
        </button>
        <button onClick={s.record} className="min-h-10 rounded-full bg-ink px-4 text-sm font-semibold text-white">
          {t('cl.record')}
        </button>
        {s.gate && (
          <span className="text-xs font-semibold text-ink">
            {t('pd.part.gate')}: T = {s.gatePeriod > 0 ? s.gatePeriod.toFixed(3) : '…'} s
          </span>
        )}
      </div>
      <div className={`${fold} flex-wrap items-center gap-1.5`}>
        <button onClick={() => s.openMeasure(true)} className={chip(false)}>
          📏 {t('pd.btn.measure')}
          {s.measured && s.measured.stringCm === s.stringCm ? ` · ${s.measured.reading.toFixed(1)} cm` : ''}
        </button>
        {[0.25, 1, 2].map((v) => (
          <button key={v} onClick={() => s.setSpeed(v)} className={chip(s.speed === v)}>
            {v === 0.25 ? `🐢 ${t('pd.slow')}` : `×${v}`}
          </button>
        ))}
        <span className="rounded-full bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-ink ring-1 ring-line">
          {PLANET_ICON[s.planet]} {t(`pd.planet.${s.planet}`)}
        </span>
      </div>
    </div>
  )
}

/* =====================================================================
   Measuring the length: where to read, where to put your eye
   ===================================================================== */

export function MeasurePanel() {
  const t = useT()
  const open = usePendulum((s) => s.measureOpen)
  const stringCm = usePendulum((s) => s.stringCm)
  const setOpen = usePendulum((s) => s.openMeasure)
  const measure = usePendulum((s) => s.measure)
  const [point, setPoint] = useState<MeasurePoint>('top')
  const [eye, setEye] = useState<Eye>('above')
  if (!open) return null
  const reading = rulerReading(stringCm, point, eye)
  // drawing: a 6 cm window of the ruler around the bob
  const W = 300
  const H = 240
  const top = stringCm - 2
  const pxPerCm = 34
  const yOf = (cm: number) => 20 + (cm - top) * pxPerCm
  const bobTop = yOf(stringCm)
  const bobC = yOf(stringCm + 1.25)
  const bobBot = yOf(stringCm + 2.5)
  const markY = point === 'top' ? bobTop : point === 'bottom' ? bobBot : bobC
  const eyeY = markY + (eye === 'above' ? -60 : eye === 'below' ? 60 : 0)
  const seg = 'rounded-full px-3 py-2 text-sm font-semibold ring-1'
  const pick = (on: boolean) => `${seg} ${on ? 'bg-ink text-white ring-ink' : 'bg-white text-ink ring-line hover:bg-paper'}`
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-ink/30 p-3" role="dialog" aria-modal="true" aria-label={t('pd.measure.title')}>
      <div className="relative max-h-full w-full max-w-lg overflow-y-auto rounded-3xl bg-paper p-4 shadow-xl ring-1 ring-line sm:p-5">
        <button onClick={() => setOpen(false)} aria-label={t('lab.restart.no')} className="absolute top-3 right-3 grid h-9 w-9 place-items-center rounded-full text-ink-soft hover:bg-paper-2">
          <Icon name="close" className="h-4 w-4" />
        </button>
        <p className="text-xs font-bold tracking-widest text-gold uppercase">{t('pd.measure.kicker')}</p>
        <h3 className="mt-1 pr-10 text-lg font-bold text-ink">{t('pd.measure.title')}</h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-[1fr_auto]">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-2xl bg-white ring-1 ring-line">
            {/* ruler */}
            <rect x="120" y="0" width="46" height={H} fill="#f3e3b5" />
            {Array.from({ length: 70 }, (_, i) => top - 1 + i * 0.1).map((cm) => {
              const y = yOf(cm)
              if (y < 0 || y > H) return null
              const whole = Math.abs(cm - Math.round(cm)) < 0.01
              const half = Math.abs(cm * 2 - Math.round(cm * 2)) < 0.02
              return (
                <g key={cm.toFixed(1)}>
                  <line x1="120" x2={120 + (whole ? 22 : half ? 15 : 9)} y1={y} y2={y} stroke="#1f2547" strokeWidth={whole ? 1.6 : 0.8} />
                  {whole && (
                    <text x="148" y={y + 4} fontSize="12" fill="#1f2547" fontWeight="700">
                      {Math.round(cm)}
                    </text>
                  )}
                </g>
              )
            })}
            {/* string and bob */}
            <line x1="90" x2="90" y1="0" y2={bobTop} stroke="#8a8f9c" strokeWidth="1.5" />
            <circle cx="90" cy={bobC} r={(bobBot - bobTop) / 2} fill="#9aa3b2" stroke="#5b6170" />
            {/* the line you read along */}
            <line x1="40" x2="175" y1={eyeY} y2={markY} stroke="#c98b2b" strokeWidth="1.5" strokeDasharray="4 3" />
            <line x1="90" x2="170" y1={markY} y2={markY} stroke="#c98b2b" strokeWidth="1" />
            <text x="22" y={eyeY + 6} fontSize="20">
              👁️
            </text>
          </svg>
          <div className="space-y-3 text-sm">
            <div>
              <p className="font-semibold text-ink">{t('pd.measure.where')}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(['top', 'centre', 'bottom'] as MeasurePoint[]).map((p) => (
                  <button key={p} onClick={() => setPoint(p)} className={pick(point === p)}>
                    {t(`pd.point.${p}`)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="font-semibold text-ink">{t('pd.measure.eye')}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(['above', 'level', 'below'] as Eye[]).map((e) => (
                  <button key={e} onClick={() => setEye(e)} className={pick(eye === e)}>
                    {t(`pd.eye.${e}`)}
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-2xl bg-white p-3 ring-1 ring-line">
              <p className="text-ink-soft">{t('pd.measure.reading')}</p>
              <p className="text-3xl font-bold text-ink tabular-nums">{reading.toFixed(1)} cm</p>
            </div>
            <button onClick={() => measure(point, eye)} className="min-h-11 w-full rounded-full bg-ink px-4 font-semibold text-white">
              {t('pd.measure.use')}
            </button>
          </div>
        </div>
        <p className="mt-3 text-sm text-ink-soft">{t('pd.measure.tip')}</p>
      </div>
    </div>
  )
}
