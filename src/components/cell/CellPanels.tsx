import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useT } from '../../i18n/useLang'
import { E0, METALS, MISSIONS, theoryV } from '../../sim/cell'
import { diagnoseCell, type ClBar } from '../../sim/cellDiagnosis'
import { startTone, type Tone } from '../../sim/sound'
import { circuitOk, emfOf, fanSpeed, useCell, voltsOf, type ClRun } from '../../store/cell'
import Icon from '../Icon'
import StepGuide from '../StepGuide'

/* =====================================================================
   Missions
   ===================================================================== */

export function Missions() {
  const t = useT()
  const missions = useCell((s) => s.missions)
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
            <p className={`font-semibold ${missions[m] ? 'text-ink-soft' : 'text-ink'}`}>{t(`g.cl.m.${m}`)}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* =====================================================================
   Results
   ===================================================================== */

export function ResultsTable({ runs, compact = false }: { runs: ClRun[]; compact?: boolean }) {
  const t = useT()
  const th = 'py-1.5 pr-2 font-semibold'
  return (
    <div className="overflow-x-auto">
      <table className={`w-full ${compact ? 'text-xs' : 'min-w-[30rem] text-sm'}`}>
        <thead>
          <tr className="border-b border-line text-left align-bottom text-ink-soft">
            <th className={th}>#</th>
            <th className={th}>{t('cl.col.black')}</th>
            <th className={th}>{t('cl.col.red')}</th>
            <th className={th}>{t('cl.col.volts')}</th>
            {!compact && <th className={th}>{t('cl.col.theory')}</th>}
            <th className="py-1.5 font-semibold">{t('cl.col.note')}</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r, i) => (
            <tr key={r.id} className="border-b border-line/60 align-top">
              <td className="py-1.5 pr-2">{i + 1}</td>
              <td className="py-1.5 pr-2">{r.minus}</td>
              <td className="py-1.5 pr-2">{r.plus}</td>
              <td className={`py-1.5 pr-2 font-semibold tabular-nums ${r.volts < 0 ? 'text-[#b0283a]' : 'text-ink'}`}>{r.volts.toFixed(2)}</td>
              {!compact && <td className="py-1.5 pr-2 tabular-nums">{r.minus === r.plus ? '0.00' : theoryV(r.minus, r.plus).toFixed(2)}</td>}
              <td className="py-1.5 text-ink-soft">
                {r.series && <span className="mr-1">🔋×2</span>}
                {r.hours > 0 && <span className="mr-1">⏩ {r.hours} h</span>}
                {r.issues.filter((m) => m !== 'clNoGoggles').map((m) => (
                  <span key={m} className="mr-1 text-[#b0283a]">
                    {t(`cl.short.${m}`)}
                  </span>
                ))}
                {validRun(r) && !r.series && r.hours === 0 && '✓'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const validRun = (r: ClRun) => r.issues.length === 0 && r.volts > 0

/** The electrochemical series from the student's own data: voltage of each metal against copper. */
export function SeriesBars({ bars }: { bars: ClBar[] }) {
  const t = useT()
  const W = 320
  const H = 180
  const L = 30
  const B = 34
  const ph = H - B - 10
  const max = 3
  const bw = (W - L - 10) / bars.length
  const Y = (v: number) => 10 + ph - (v / max) * ph
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t('cl.chart')}>
      {[0, 1, 2, 3].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - 10} y1={Y(v)} y2={Y(v)} stroke="#ece6da" />
          <text x={L - 4} y={Y(v) + 3} fontSize="9" textAnchor="end" fill="#4d5370">
            {v} V
          </text>
        </g>
      ))}
      {bars.map((b, i) => {
        const x = L + i * bw + bw * 0.15
        const w = bw * 0.32
        return (
          <g key={b.metal}>
            <rect x={x} y={Y(b.theory)} width={w} height={ph + 10 - Y(b.theory)} fill="#e4ddd1" rx="3" />
            {b.measured != null && <rect x={x + w + 3} y={Y(Math.min(max, b.measured))} width={w} height={ph + 10 - Y(Math.min(max, b.measured))} fill="#c8743f" rx="3" />}
            <text x={x + w} y={H - 20} fontSize="10" textAnchor="middle" fill="#1f2547" fontWeight="700">
              {b.metal} | Cu
            </text>
            <text x={x + w} y={H - 8} fontSize="8.5" textAnchor="middle" fill="#4d5370">
              {b.measured != null ? `${b.measured.toFixed(2)} / ${b.theory.toFixed(2)}` : `— / ${b.theory.toFixed(2)}`}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export function CellNotebook() {
  const t = useT()
  const runs = useCell((s) => s.runs)
  const mistakes = useCell((s) => s.mistakes)
  const d = diagnoseCell(runs, mistakes)
  const tone = d.score >= 80 ? 'text-[#1f8a5b]' : d.score >= 50 ? 'text-gold' : 'text-[#d8343f]'
  return (
    <div className="space-y-3">
      <Missions />
      <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h3 className="font-bold text-ink">{t('rr.nb.title')}</h3>
        <p className="mt-1 text-sm text-ink-soft">{t('cl.nb.help')}</p>
        {runs.length === 0 ? <p className="mt-3 text-sm text-ink-soft">{t('cl.nb.empty')}</p> : <div className="mt-3"><ResultsTable runs={runs} compact /></div>}
      </div>
      {d.bars.some((b) => b.measured != null) && (
        <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
          <h3 className="font-bold text-ink">{t('cl.chart')}</h3>
          <p className="mt-1 text-xs text-ink-soft">{t('cl.chartKey')}</p>
          <SeriesBars bars={d.bars} />
        </div>
      )}
      {runs.length > 0 && (
        <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
          <h3 className="font-bold text-ink">{t('ak.dx.title')}</h3>
          <div className="mt-2 flex items-baseline gap-3">
            <span className={`text-5xl leading-none font-bold ${tone}`}>{d.score}</span>
            <span className="text-sm text-ink-soft">/ 100 · {t('ak.dx.score')}</span>
          </div>
          {d.mistakes.length === 0 ? (
            <p className="mt-3 flex gap-2 text-sm text-ink">
              <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-[#1f8a5b]" />
              {t('cl.dx.clean')}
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
          <Link to="/report/voltaic-cell" className="mt-4 inline-block rounded-full bg-gold px-4 py-2 text-sm font-semibold text-white hover:bg-gold/90">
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

export function CellGuide() {
  const t = useT()
  const s = useCell()
  const btn = 'min-h-10 rounded-full px-3 text-xs font-semibold ring-1'
  const off = `${btn} bg-white text-ink ring-line hover:bg-paper disabled:opacity-40`
  const both = !!s.beakers.L && !!s.beakers.R
  // name the metals the student is really using (zinc and copper only as the starting suggestion)
  const L = s.beakers.L?.metal
  const R = s.beakers.R?.metal
  const heldM = s.held?.kind === 'strip' ? s.held.metal : undefined
  const leftM = L ?? heldM ?? (R === 'Zn' ? 'Cu' : 'Zn')
  const rightM = R ?? (L && heldM ? heldM : L === 'Cu' ? 'Zn' : 'Cu')
  const neg = L && R && L !== R ? (E0[L] < E0[R] ? L : R) : 'Zn'
  const pos = L && R && L !== R ? (E0[L] < E0[R] ? R : L) : 'Cu'
  const name = (m: string) => t(`cl.name.${m}`)
  const steps = [
    { key: 'goggles', icon: '🥽', text: t('g.cl.goggles'), done: s.goggles },
    { key: 'left', icon: '🧽', text: t('g.cl.left').replace('{m}', name(leftM)), done: !!s.beakers.L },
    { key: 'right', icon: '🧽', text: t('g.cl.right').replace('{m}', name(rightM)), done: !!s.beakers.R },
    { key: 'bridge', icon: '🌉', text: t('g.cl.bridge'), done: s.bridgeOn && s.paperWet },
    { key: 'wires', icon: '🔌', text: t('g.cl.wires').replace('{neg}', name(neg)).replace('{pos}', name(pos)), done: !!s.leads.red && !!s.leads.black },
    { key: 'record', icon: '📝', text: t('g.cl.record'), done: s.runs.length > 0 },
    { key: 'power', icon: '💡', text: t('g.cl.power'), done: s.missions.led },
    { key: 'clean', icon: '🚰', text: t('g.cl.clean'), done: false },
  ]
  const missions = MISSIONS.map((m) => ({ key: m, label: t(`g.cl.m.${m}`), hint: t(`cl.m.${m}.hint`), done: s.missions[m] }))
  return (
    <StepGuide
      steps={steps}
      doneText={t('g.cl.done')}
      missions={missions}
      more={
        <>
          <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <summary className="cursor-pointer text-sm font-semibold text-ink">{t('sl.buttons')}</summary>
            <div className="mt-3 space-y-3">
              <div className="flex flex-wrap gap-2">
                <button onClick={s.toggleGoggles} className={off}>
                  {s.goggles ? t('ak.goggles.off') : t('ak.goggles.on')}
                </button>
              </div>
              {(['L', 'R'] as const).map((side) => (
                <div key={side}>
                  <p className="text-xs font-semibold text-ink-soft">{t(side === 'L' ? 'cl.part.beakerL' : 'cl.part.beakerR')}</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {METALS.map((m) => (
                      <button key={m} onClick={() => s.quickHalf(side, m)} disabled={!!s.beakers[side]} className={off}>
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    if (s.held?.kind !== 'bridge') s.clickPaper()
                    useCell.getState().clickKno3()
                    useCell.getState().clickBridge()
                  }}
                  disabled={!both || s.bridgeOn}
                  className={off}
                >
                  {t('cl.btn.bridge')}
                </button>
                {(['red', 'black'] as const).map((l) => (
                  <span key={l} className="flex gap-1">
                    {(['L', 'R'] as const).map((side) => (
                      <button
                        key={side}
                        disabled={!s.beakers[side]}
                        onClick={() => {
                          if (!(s.held?.kind === 'lead' && s.held.lead === l)) useCell.getState().clickLead(l)
                          useCell.getState().clickBeaker(side)
                        }}
                        className={off}
                      >
                        {t(`cl.btn.${l}`)} → {s.beakers[side]?.metal ?? (side === 'L' ? t('cl.left') : t('cl.right'))}
                      </button>
                    ))}
                  </span>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={s.record} className={`${btn} bg-ink text-white ring-ink`}>
                  {t('cl.record')}
                </button>
                <button onClick={s.clickSink} className={off}>
                  {t('cl.hand.sink')}
                </button>
              </div>
            </div>
          </details>
          <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <summary className="cursor-pointer text-sm font-semibold text-ink">{t('ak.about')}</summary>
            <div className="mt-3 space-y-2 text-sm leading-relaxed">
              <p className="text-ink">{t('cl.aim')}</p>
              <p className="font-mono text-xs text-ink">Zn(s) + Cu²⁺(aq) → Zn²⁺(aq) + Cu(s)   E = 1.10 V</p>
              <p className="text-ink-soft">
                <span className="font-semibold text-ink">{t('ak.safety.title')}.</span> {t('cl.why')}
              </p>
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
          <li key={k}>• {t(`cl.life.${k}`)}</li>
        ))}
      </ul>
    </div>
  )
}

/* =====================================================================
   On-screen voltmeter with the tools
   ===================================================================== */

export function CellHud() {
  const t = useT()
  const v = useCell((s) => Math.round(voltsOf(s) * 100) / 100)
  const connected = useCell((s) => !!s.leads.red && !!s.leads.black)
  const ok = useCell((s) => circuitOk(s))
  const working = useCell((s) => emfOf(s) > 0)
  const hours = useCell((s) => s.hours)
  const series = useCell((s) => s.series)
  const record = useCell((s) => s.record)
  const ff = useCell((s) => s.fastForward)
  const toggleSeries = useCell((s) => s.toggleSeries)
  const openZoom = useCell((s) => s.setZoomOpen)
  const pill = 'rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-ink shadow ring-1 ring-line disabled:opacity-40'
  return (
    <div className="pointer-events-auto absolute bottom-14 left-3 z-20 flex flex-col items-start gap-2 md:bottom-3">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => openZoom(true)} className={pill}>
          🔍 {t('cl.zoomBtn')}
        </button>
        <button onClick={toggleSeries} disabled={!working && !series} aria-pressed={series} className={`${pill} ${series ? '!bg-[#3b6fd8] !text-white !ring-[#3b6fd8]' : ''}`}>
          🔋 {series ? t('cl.seriesOff') : t('cl.seriesOn')}
        </button>
        <button onClick={ff} disabled={!working} className={pill}>
          ⏩ {t('cl.ff')}
          {hours > 0 && ` · ${hours} h`}
        </button>
      </div>
      {connected && (
        <div className="flex items-center gap-3 rounded-2xl bg-white/95 p-2.5 shadow ring-1 ring-line">
          <span className={`font-mono text-2xl font-bold tabular-nums ${v < 0 ? 'text-[#b0283a]' : 'text-ink'}`}>{v.toFixed(2)}</span>
          <span className="text-sm text-ink-soft">V</span>
          <button onClick={record} className="min-h-10 rounded-full bg-ink px-4 text-sm font-semibold text-white">
            {t('cl.record')}
          </button>
          {!ok && <span className="max-w-[9rem] text-xs leading-tight text-ink-soft">{t('cl.notComplete')}</span>}
        </div>
      )}
    </div>
  )
}

/* =====================================================================
   Sound: the buzzer sings higher with more voltage, the fan's motor hums
   ===================================================================== */

export function CellSound() {
  const soundOn = useCell((s) => s.soundOn)
  const buzz = useCell((s) => (s.buzzer ? Math.round(emfOf(s) * 20) / 20 : 0))
  const fan = useCell((s) => Math.round(fanSpeed(s) * 20) / 20)
  const buzzer = useRef<Tone | null>(null)
  const motor = useRef<Tone | null>(null)
  useEffect(() => {
    if (!soundOn || buzz <= 0.05) {
      buzzer.current?.stop()
      buzzer.current = null
      return
    }
    const f = 220 + buzz * 260
    if (!buzzer.current) buzzer.current = startTone('buzzer', f, Math.min(1, 0.4 + buzz / 3))
    else buzzer.current.set(f, Math.min(1, 0.4 + buzz / 3))
  }, [buzz, soundOn])
  useEffect(() => {
    if (!soundOn || fan <= 0) {
      motor.current?.stop()
      motor.current = null
      return
    }
    const f = 60 + fan * 90
    if (!motor.current) motor.current = startTone('motor', f, Math.min(1, 0.3 + fan / 2))
    else motor.current.set(f, Math.min(1, 0.3 + fan / 2))
  }, [fan, soundOn])
  useEffect(
    () => () => {
      buzzer.current?.stop()
      motor.current?.stop()
    },
    [],
  )
  return null
}

