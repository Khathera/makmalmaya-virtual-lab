import StepGuide from '../StepGuide'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useT } from '../../i18n/useLang'
import { CUPS, heatQ, MISSIONS, REAGENTS, thermalColour, type MissionId } from '../../sim/heat'
import { diagnoseHeat, type HnBar } from '../../sim/heatDiagnosis'
import { isActive, useHeat, type HnRun } from '../../store/heat'
import Icon from '../Icon'

const NAME: Record<string, string> = { HCl: 'HCl', CH3COOH: 'CH₃COOH', NaOH: 'NaOH', NH3: 'NH₃' }

/* =====================================================================
   Missions
   ===================================================================== */

function MissionRow({ m, n, done, compact }: { m: MissionId; n: number; done: boolean; compact: boolean }) {
  const t = useT()
  return (
    <li className={`flex gap-3 rounded-2xl p-2.5 text-sm ${done ? 'bg-mint/30' : 'bg-paper'}`}>
      <span className="font-pen text-xl leading-none font-bold text-gold">{done ? '✓' : n}</span>
      <div className="min-w-0 flex-1">
        <p className={`font-semibold ${done ? 'text-ink-soft' : 'text-ink'}`}>{t(`hn.m.${m}`)}</p>
        {!compact && !done && <p className="mt-0.5 text-ink-soft">{t(`hn.m.${m}.hint`)}</p>}
      </div>
    </li>
  )
}

export function Missions({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const missions = useHeat((s) => s.missions)
  const done = MISSIONS.filter((m) => missions[m]).length
  const allDone = done === MISSIONS.length
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (allDone && !compact) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [allDone, compact])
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
          <MissionRow key={m} m={m} n={i + 1} done={missions[m]} compact={compact} />
        ))}
      </ul>
    </div>
  )
}

/* =====================================================================
   Results
   ===================================================================== */

export function ResultsTable({ runs, compact = false }: { runs: HnRun[]; compact?: boolean }) {
  const t = useT()
  const th = 'py-1.5 pr-2 font-semibold'
  return (
    <div className="overflow-x-auto">
      <table className={`w-full ${compact ? 'text-xs' : 'min-w-[34rem] text-sm'}`}>
        <thead>
          <tr className="border-b border-line text-left align-bottom text-ink-soft">
            <th className={th}>#</th>
            <th className={th}>{t('hn.col.pair')}</th>
            <th className={th}>{t('hn.col.cup')}</th>
            <th className={th}>
              {t('hn.col.initial')}
              <br />
              (°C)
            </th>
            <th className={th}>
              {t('hn.col.highest')}
              <br />
              (°C)
            </th>
            <th className={th}>
              θ<br />
              (°C)
            </th>
            {!compact && (
              <th className={th}>
                Q<br />
                (kJ)
              </th>
            )}
            <th className="py-1.5 font-semibold">
              ΔH
              <br />
              (kJ mol⁻¹)
            </th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r, i) => {
            const init = r.initAcid != null && r.initAlkali != null ? (r.initAcid + r.initAlkali) / 2 : null
            const theta = init != null && r.recorded != null ? r.recorded - init : null
            const flagged = r.issues.length > 0
            return (
              <tr key={r.id} className="border-b border-line/60 align-top">
                <td className="py-1.5 pr-2">{i + 1}</td>
                <td className="py-1.5 pr-2">
                  {NAME[r.acid]} + {NAME[r.alkali]}
                  <br />
                  <span className="text-ink-soft">
                    {r.vAcid} + {r.vAlkali} cm³
                  </span>
                </td>
                <td className="py-1.5 pr-2">
                  {t(`hn.cupShort.${r.cup}`)}
                  {r.lid ? ` + ${t('hn.lidShort')}` : ''}
                </td>
                <td className="py-1.5 pr-2">{init != null ? init.toFixed(1) : '—'}</td>
                <td className="py-1.5 pr-2 font-hand text-base text-ink">{r.recorded != null ? r.recorded.toFixed(1) : '…'}</td>
                <td className="py-1.5 pr-2">{theta != null ? theta.toFixed(1) : '—'}</td>
                {!compact && <td className="py-1.5 pr-2">{theta != null ? (heatQ(theta, r.vAcid + r.vAlkali) / 1000).toFixed(2) : '—'}</td>}
                <td className="py-1.5 font-semibold">
                  {r.dh != null ? r.dh.toFixed(1) : '—'}
                  {flagged && r.recorded != null && <span className="ml-1 text-xs text-[#b0283a]">!</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Bar chart: the student's ΔH for each pair next to the value in the textbook. */
export function DhBars({ bars }: { bars: HnBar[] }) {
  const t = useT()
  const W = 320
  const H = 190
  const L = 34
  const B = 40
  const ph = H - B - 10
  const max = 60
  const bw = (W - L - 10) / bars.length
  const Y = (v: number) => 10 + ph - (v / max) * ph
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t('hn.chart')}>
      {[0, 20, 40, 60].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - 10} y1={Y(v)} y2={Y(v)} stroke="#ece6da" />
          <text x={L - 4} y={Y(v) + 3} fontSize="9" textAnchor="end" fill="#4d5370">
            {v ? `−${v}` : 0}
          </text>
        </g>
      ))}
      {bars.map((b, i) => {
        const x = L + i * bw + bw * 0.15
        const w = bw * 0.32
        return (
          <g key={b.pair}>
            <rect x={x} y={Y(-b.theory)} width={w} height={ph + 10 - Y(-b.theory)} fill="#e4ddd1" rx="3" />
            {b.measured != null && (
              <rect x={x + w + 3} y={Y(Math.min(max, -b.measured))} width={w} height={ph + 10 - Y(Math.min(max, -b.measured))} fill="#24408e" rx="3" />
            )}
            <text x={x + w} y={H - 26} fontSize="9" textAnchor="middle" fill="#1f2547" fontWeight="700">
              {t(`hn.pairShort.${b.pair}`)}
            </text>
            <text x={x + w} y={H - 14} fontSize="8.5" textAnchor="middle" fill="#4d5370">
              {b.measured != null ? `${b.measured.toFixed(1)} / ${b.theory}` : `— / ${b.theory}`}
            </text>
          </g>
        )
      })}
      <text x={W - 10} y={H - 2} fontSize="8.5" textAnchor="end" fill="#4d5370">
        {t('hn.chartKey')}
      </text>
    </svg>
  )
}

export function HeatNotebook() {
  const t = useT()
  const runs = useHeat((s) => s.runs)
  const mistakes = useHeat((s) => s.mistakes)
  const d = diagnoseHeat(runs, mistakes)
  const tone = d.score >= 80 ? 'text-[#1f8a5b]' : d.score >= 50 ? 'text-gold' : 'text-[#d8343f]'
  return (
    <div className="space-y-3">
      <Missions compact />
      <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h3 className="font-bold text-ink">{t('rr.nb.title')}</h3>
        <p className="mt-1 text-sm text-ink-soft">{t('hn.nb.help')}</p>
        {runs.length === 0 ? (
          <p className="mt-3 text-sm text-ink-soft">{t('hn.nb.empty')}</p>
        ) : (
          <div className="mt-3">
            <ResultsTable runs={runs} compact />
          </div>
        )}
      </div>
      {d.recorded.length > 0 && (
        <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
          <h3 className="font-bold text-ink">{t('hn.chart')}</h3>
          <DhBars bars={d.bars} />
        </div>
      )}
      {d.recorded.length > 0 && (
        <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
          <h3 className="font-bold text-ink">{t('ak.dx.title')}</h3>
          <div className="mt-2 flex items-baseline gap-3">
            <span className={`font-pen text-5xl leading-none font-bold ${tone}`}>{d.score}</span>
            <span className="text-sm text-ink-soft">/ 100 · {t('ak.dx.score')}</span>
          </div>
          {d.mistakes.length === 0 ? (
            <p className="mt-3 flex gap-2 text-sm text-ink">
              <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-[#1f8a5b]" />
              {t('hn.dx.clean')}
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
          <Link to="/report/neutralisation" className="mt-4 inline-block rounded-full bg-gold px-4 py-2 text-sm font-semibold text-white hover:bg-gold/90">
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

export function HeatGuide() {
  const t = useT()
  const s = useHeat()
  const btn = 'min-h-10 rounded-full px-3 text-xs font-semibold ring-1'
  const off = `${btn} bg-white text-ink ring-line hover:bg-paper disabled:opacity-40`
  const inRun = s.runId != null
  const r = s.runs.find((x) => x.id === s.runId)
  const steps = [
    { key: 'goggles', icon: '🥽', text: t('g.hn.goggles'), done: s.goggles },
    { key: 'cup', icon: '🥤', text: t('g.hn.cup'), done: !!s.cup },
    { key: 'alkali', icon: '🧪', text: t('g.hn.alkali'), done: s.cal.vol > 0 || inRun },
    { key: 'acid', icon: '🧪', text: t('g.hn.acid'), done: s.beaker.vol > 0 || inRun },
    { key: 'measure', icon: '🌡️', text: t('g.hn.measure'), done: (s.initAcid != null && s.initAlkali != null) || inRun },
    { key: 'mix', icon: '🥄', text: t('g.hn.mix'), done: inRun },
    { key: 'record', icon: '📈', text: t('g.hn.record'), done: !!r && r.recorded != null },
    { key: 'clean', icon: '🚰', text: t('g.hn.clean'), done: false },
  ]
  const missions = MISSIONS.map((m) => ({ key: m, label: t(`g.hn.m.${m}`), hint: t(`hn.m.${m}.hint`), done: s.missions[m] }))
  return (
    <StepGuide
      steps={steps}
      doneText={t('g.hn.done')}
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
            {CUPS.map((c) => (
              <button key={c} onClick={() => s.chooseCup(c)} className={`${btn} ${s.cup === c ? 'bg-ink text-white ring-ink' : 'bg-white text-ink ring-line hover:bg-paper'}`}>
                {t(`hn.cup.${c}`)}
              </button>
            ))}
            <button onClick={s.toggleLid} className={off}>
              {s.lid ? t('hn.hand.lidOff') : t('hn.hand.lidOn')}
            </button>
          </div>
          <div>
            <p className="text-xs font-semibold text-ink-soft">{t('hn.pour50')}</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {REAGENTS.map((r) => (
                <button key={r} onClick={() => s.pourExact(r, 50)} className={off}>
                  {NAME[r]} 50
                </button>
              ))}
              {(['HCl', 'NaOH'] as const).map((r) => (
                <button key={`${r}100`} onClick={() => s.pourExact(r, 100)} className={off}>
                  {NAME[r]} 100
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={s.clickThermo} className={off}>
              {s.thermo === 'hand' ? t('hn.hand.thermoBack') : t('hn.hand.thermo')}
            </button>
            <button onClick={s.clickCal} disabled={s.thermo !== 'hand'} className={off}>
              {t('hn.hand.measureCal')}
            </button>
            <button onClick={s.clickBeaker} disabled={s.thermo !== 'hand'} className={off}>
              {t('hn.hand.measureAcid')}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={s.mix} className={`${btn} bg-ink text-white ring-ink`}>
              {t('hn.hand.mix')}
            </button>
            <button onClick={s.stir} className={off}>
              {t('hn.hand.stir')}
            </button>
            <button onClick={s.clickSink} className={off}>
              {t('hn.hand.sink')}
            </button>
          </div>
        </div>
      </details>

      <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <summary className="cursor-pointer text-sm font-semibold text-ink">{t('ak.about')}</summary>
        <div className="mt-3 space-y-2 text-sm leading-relaxed">
          <p className="text-ink">{t('hn.aim')}</p>
          <p className="font-mono text-xs text-ink">H⁺(aq) + OH⁻(aq) → H₂O(l)   ΔH = −57 kJ mol⁻¹</p>
          <p className="text-ink-soft">
            <span className="font-semibold text-ink">{t('ak.safety.title')}.</span> {t('hn.why')}
          </p>
        </div>
      </details>
      <RealLife />
        </>
      }
    />
  )
}

/** Where you see this outside the lab. */
export function RealLife() {
  const t = useT()
  return (
    <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
      <h3 className="font-bold text-ink">🏠 {t('hn.life.title')}</h3>
      <ul className="mt-2 space-y-1.5 text-sm text-ink">
        {['1', '2', '3'].map((k) => (
          <li key={k}>• {t(`hn.life.${k}`)}</li>
        ))}
      </ul>
    </div>
  )
}

/* =====================================================================
   On-screen thermometer with the live graph, heat vision and zoom
   ===================================================================== */

export function ThermoHud() {
  const t = useT()
  const reading = useHeat((s) => s.reading)
  const thermo = useHeat((s) => s.thermo)
  const trace = useHeat((s) => s.trace)
  const active = useHeat(isActive)
  const record = useHeat((s) => s.recordHighest)
  const thermal = useHeat((s) => s.thermal)
  const toggleThermal = useHeat((s) => s.toggleThermal)
  const openZoom = useHeat((s) => s.setZoomOpen)
  const W = 200
  const H = 70
  const tmax = Math.max(30, trace.length ? trace[trace.length - 1][0] : 0)
  const temps = trace.map(([, v]) => v)
  const lo = Math.floor(Math.min(26, ...temps))
  const hi = Math.ceil(Math.max(lo + 6, ...temps) + 0.5)
  const pts = trace.map(([x, v]) => `${(x / tmax) * W},${H - ((v - lo) / (hi - lo)) * H}`).join(' ')
  const show = thermo === 'cal' || thermo === 'beaker' || thermo === 'hand'
  return (
    <div className="pointer-events-auto absolute bottom-14 left-3 z-20 flex flex-col items-start gap-2 md:bottom-3">
      <div className="flex gap-2">
        <button
          onClick={toggleThermal}
          aria-pressed={thermal}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold shadow ring-1 ${thermal ? 'bg-[#ff7a2a] text-white ring-[#ff7a2a]' : 'bg-white/95 text-ink ring-line'}`}
        >
          🔥 {thermal ? t('hn.thermalOff') : t('hn.thermalOn')}
        </button>
        <button onClick={() => openZoom(true)} className="rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-ink shadow ring-1 ring-line">
          🔍 {t('hn.zoomBtn')}
        </button>
      </div>
      {show && (
        <div className="rounded-2xl bg-white/95 p-2.5 shadow ring-1 ring-line">
          <div className="flex items-center gap-3">
            <span className="font-mono text-2xl font-bold text-ink tabular-nums">{reading.toFixed(1)}</span>
            <span className="text-sm text-ink-soft">°C</span>
            {active && (
              <button onClick={record} className="min-h-10 rounded-full bg-ink px-4 text-sm font-semibold text-white">
                {t('hn.record')}
              </button>
            )}
          </div>
          {trace.length > 1 && (
            <svg viewBox={`0 0 ${W} ${H}`} className="mt-1.5 h-[70px] w-[200px] rounded-lg bg-paper">
              <polyline points={pts} fill="none" stroke="#d8343f" strokeWidth="2" />
              <text x={3} y={10} fontSize="8" fill="#4d5370">
                {hi} °C
              </text>
              <text x={3} y={H - 3} fontSize="8" fill="#4d5370">
                {lo} °C
              </text>
            </svg>
          )}
        </div>
      )}
    </div>
  )
}

/** Colour scale of the heat-vision camera. */
export function ThermalLegend() {
  const t = useT()
  const on = useHeat((s) => s.thermal)
  if (!on) return null
  const stops = [26, 30, 34, 38, 42, 46]
  return (
    <div className="pointer-events-none absolute top-16 right-3 z-20 rounded-xl bg-[#0b1030]/85 p-2 text-white shadow md:top-16">
      <p className="text-[11px] font-semibold">{t('hn.thermalTitle')}</p>
      <div className="mt-1 flex h-2.5 w-40 overflow-hidden rounded-full">
        {stops.map((v) => (
          <div key={v} className="flex-1" style={{ background: thermalColour(v) }} />
        ))}
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] opacity-80">
        <span>26 °C</span>
        <span>46 °C</span>
      </div>
    </div>
  )
}

/** Predict first: asked the first time a weak acid or alkali is used. */
export function PredictCard() {
  const t = useT()
  const ask = useHeat((s) => s.askPrediction)
  const predict = useHeat((s) => s.predict)
  if (!ask) return null
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-ink/20 p-3">
      <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-3xl bg-paper p-5 shadow-xl ring-1 ring-line">
        <p className="text-xs font-bold tracking-widest text-gold uppercase">🎯 {t('hn.predict.kicker')}</p>
        <h3 className="mt-1 text-lg font-bold text-ink">{t('hn.predict.q')}</h3>
        <p className="mt-1 text-sm text-ink-soft">{t('hn.predict.help')}</p>
        <div className="mt-4 grid gap-2">
          {(['more', 'same', 'less'] as const).map((p) => (
            <button key={p} onClick={() => predict(p)} className="rounded-2xl bg-white px-4 py-3 text-left text-sm font-semibold text-ink ring-1 ring-line hover:bg-paper-2">
              {t(`hn.predict.${p}`)}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

