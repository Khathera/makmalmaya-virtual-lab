import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useT } from '../../i18n/useLang'
import { MISSIONS, ROOM_C, round, TOTAL_CM3, type MissionId } from '../../sim/rate'
import { diagnoseRate, type RrPoint } from '../../sim/rateDiagnosis'
import { useRate, volumeOk, type RrRun } from '../../store/rate'
import Icon from '../Icon'

export const fmtVol = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

/* =====================================================================
   Missions
   ===================================================================== */

function useMissionProgress(m: MissionId): { k: number; text: string } {
  const t = useT()
  const runs = useRate((s) => s.runs)
  const good = runs.filter((r) => r.recorded != null && volumeOk(r))
  if (m === 'conc') {
    const room = good.filter((r) => Math.abs(r.tempC - ROOM_C) <= 2)
    const concs: number[] = []
    for (const r of room) if (!concs.some((c) => Math.abs(c - r.conc) < 0.015)) concs.push(r.conc)
    return { k: Math.min(1, concs.length / 3), text: t('rr.prog.conc').replace('{n}', String(Math.min(3, concs.length))) }
  }
  let best = 0
  const groups: RrRun[][] = []
  for (const r of good) {
    const g = groups.find((x) => Math.abs(x[0].conc - r.conc) < 0.005)
    if (g) g.push(r)
    else groups.push([r])
  }
  for (const g of groups) {
    const temps: number[] = []
    for (const r of g) if (!temps.some((x) => Math.abs(x - r.tempC) < 4)) temps.push(r.tempC)
    best = Math.max(best, temps.length)
  }
  return { k: Math.min(1, best / 3), text: t('rr.prog.temp').replace('{n}', String(Math.min(3, best))) }
}

function MissionRow({ m, n, done, compact }: { m: MissionId; n: number; done: boolean; compact: boolean }) {
  const t = useT()
  const prog = useMissionProgress(m)
  return (
    <li className={`flex gap-3 rounded-2xl p-2.5 text-sm ${done ? 'bg-mint/30' : 'bg-paper'}`}>
      <span className="font-pen text-xl leading-none font-bold text-gold">{done ? '✓' : n}</span>
      <div className="min-w-0 flex-1">
        <p className={`font-semibold ${done ? 'text-ink-soft' : 'text-ink'}`}>{t(`rr.m.${m}`)}</p>
        {!compact && !done && <p className="mt-0.5 text-ink-soft">{t(`rr.m.${m}.hint`)}</p>}
        {!done && (
          <div className="mt-1.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white ring-1 ring-line">
              <div className="h-full rounded-full bg-gold transition-[width]" style={{ width: `${Math.round(prog.k * 100)}%` }} />
            </div>
            <p className="mt-0.5 text-xs text-ink-soft">{prog.text}</p>
          </div>
        )}
      </div>
    </li>
  )
}

export function Missions({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const missions = useRate((s) => s.missions)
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
   Graph: 1/time against concentration or temperature
   ===================================================================== */

export function RateGraph({
  points,
  xLabel,
  xMin,
  xMax,
  through0,
  unit,
}: {
  points: RrPoint[]
  xLabel: string
  xMin: number
  xMax: number
  /** draw a best-fit straight line through the origin (concentration) instead of joining the points */
  through0: boolean
  unit: (x: number) => string
}) {
  const t = useT()
  const W = 300
  const H = 190
  const L = 46
  const B = 34
  const pw = W - L - 10
  const ph = H - B - 12
  const yMaxRaw = Math.max(0.01, ...points.map((p) => p.y))
  const yStep = yMaxRaw > 0.2 ? 0.05 : yMaxRaw > 0.08 ? 0.02 : 0.01
  const yMax = Math.ceil((yMaxRaw * 1.1) / yStep) * yStep
  const X = (x: number) => L + ((x - xMin) / (xMax - xMin)) * pw
  const Y = (y: number) => 12 + ph - (y / yMax) * ph
  // lines are drawn through the careful runs only (when there are at least 2)
  const good = points.filter((p) => !p.doubtful)
  const fitPts = good.length >= 2 ? good : points
  const sorted = [...fitPts].sort((a, b) => a.x - b.x)
  // least squares through the origin: y = m x
  const m = fitPts.reduce((s, p) => s + p.x * p.y, 0) / Math.max(1e-9, fitPts.reduce((s, p) => s + p.x * p.x, 0))
  const xTicks = 5
  const yTicks = Math.round(yMax / yStep)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${t('rr.graph.y')} / ${xLabel}`}>
      <rect x={L} y={12} width={pw} height={ph} fill="#fbfaf6" stroke="#e4ddd1" />
      {Array.from({ length: yTicks + 1 }, (_, i) => {
        const v = i * yStep
        return (
          <g key={`y${i}`}>
            <line x1={L} x2={L + pw} y1={Y(v)} y2={Y(v)} stroke="#ece6da" />
            <text x={L - 5} y={Y(v) + 3} fontSize="9" textAnchor="end" fill="#4d5370">
              {round(v, 3)}
            </text>
          </g>
        )
      })}
      {Array.from({ length: xTicks + 1 }, (_, i) => {
        const v = xMin + ((xMax - xMin) * i) / xTicks
        return (
          <g key={`x${i}`}>
            <line x1={X(v)} x2={X(v)} y1={12} y2={12 + ph} stroke="#ece6da" />
            <text x={X(v)} y={12 + ph + 12} fontSize="9" textAnchor="middle" fill="#4d5370">
              {unit(v)}
            </text>
          </g>
        )
      })}
      <text x={L + pw / 2} y={H - 4} fontSize="10" textAnchor="middle" fill="#1f2547" fontWeight="700">
        {xLabel}
      </text>
      <text x={10} y={12 + ph / 2} fontSize="10" textAnchor="middle" fill="#1f2547" fontWeight="700" transform={`rotate(-90 10 ${12 + ph / 2})`}>
        {t('rr.graph.y')}
      </text>
      {points.length >= 2 &&
        (through0 ? (
          <line x1={X(xMin)} y1={Y(m * xMin)} x2={X(xMax)} y2={Y(Math.min(yMax, m * xMax))} stroke="#c98b2b" strokeWidth="2" />
        ) : (
          <polyline points={sorted.map((p) => `${X(p.x)},${Y(p.y)}`).join(' ')} fill="none" stroke="#c98b2b" strokeWidth="2" />
        ))}
      {points.map((p) => (
        <circle
          key={p.runId}
          cx={X(p.x)}
          cy={Y(p.y)}
          r={4}
          fill={p.doubtful ? '#fff' : '#24408e'}
          stroke={p.doubtful ? '#d8343f' : '#24408e'}
          strokeWidth="2"
        />
      ))}
    </svg>
  )
}

export function Graphs() {
  const t = useT()
  const runs = useRate((s) => s.runs)
  const mistakes = useRate((s) => s.mistakes)
  const d = diagnoseRate(runs, mistakes)
  if (d.concPoints.length < 2 && d.tempPoints.length < 2) return null
  const temps = d.tempPoints.map((p) => p.x)
  return (
    <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
      <h3 className="font-bold text-ink">{t('rr.graphs')}</h3>
      {d.concPoints.length >= 2 && (
        <div className="mt-2">
          <p className="text-sm font-semibold text-ink">{t('rr.graph.conc')}</p>
          <RateGraph points={d.concPoints} xLabel={t('rr.graph.xConc')} xMin={0} xMax={0.2} through0 unit={(x) => x.toFixed(2)} />
        </div>
      )}
      {d.tempPoints.length >= 2 && (
        <div className="mt-3">
          <p className="text-sm font-semibold text-ink">
            {t('rr.graph.temp')} ({round(d.tempConc ?? 0, 3)} mol dm⁻³)
          </p>
          <RateGraph
            points={d.tempPoints}
            xLabel={t('rr.graph.xTemp')}
            xMin={Math.floor(Math.min(...temps) / 5) * 5}
            xMax={Math.max(Math.floor(Math.min(...temps) / 5) * 5 + 10, Math.ceil(Math.max(...temps) / 5) * 5)}
            through0={false}
            unit={(x) => String(Math.round(x))}
          />
        </div>
      )}
      <p className="mt-2 text-xs text-ink-soft">{t('rr.graph.key')}</p>
    </div>
  )
}

/* =====================================================================
   Notebook
   ===================================================================== */

export function ResultsTable({ runs, compact = false }: { runs: RrRun[]; compact?: boolean }) {
  const t = useT()
  return (
    <div className="overflow-x-auto">
      <table className={`w-full ${compact ? 'text-xs' : 'min-w-[26rem] text-sm'}`}>
        <thead>
          <tr className="border-b border-line text-left text-ink-soft">
            <th className="py-1.5 pr-2 font-semibold">#</th>
            <th className="py-1.5 pr-2 font-semibold">
              Na₂S₂O₃
              <br />
              (cm³)
            </th>
            <th className="py-1.5 pr-2 font-semibold">
              {t('rr.waterShort')}
              <br />
              (cm³)
            </th>
            <th className="py-1.5 pr-2 font-semibold">
              {t('rr.col.conc')}
              <br />
              (mol dm⁻³)
            </th>
            <th className="py-1.5 pr-2 font-semibold">
              {t('rr.col.temp')}
              <br />
              (°C)
            </th>
            <th className="py-1.5 pr-2 font-semibold">
              {t('rr.col.time')}
              <br />
              (s)
            </th>
            <th className="py-1.5 font-semibold">
              1/t
              <br />
              (s⁻¹)
            </th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r, i) => {
            const flagged = r.issues.length > 0
            return (
              <tr key={r.id} className="border-b border-line/60">
                <td className="py-1.5 pr-2">{i + 1}</td>
                <td className="py-1.5 pr-2">{fmtVol(r.vThio)}</td>
                <td className="py-1.5 pr-2">{fmtVol(r.vWater)}</td>
                <td className="py-1.5 pr-2">{r.conc.toFixed(3)}</td>
                <td className="py-1.5 pr-2">{r.tempC.toFixed(1)}</td>
                <td className="py-1.5 pr-2 font-hand text-base text-[#24408e]">
                  {r.recorded != null ? r.recorded.toFixed(1) : '…'}
                  {flagged && r.recorded != null && <span className="ml-1 font-sans text-xs text-[#b0283a]">!</span>}
                </td>
                <td className="py-1.5">{r.recorded ? (1 / r.recorded).toFixed(4) : '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function RateNotebook() {
  const t = useT()
  const runs = useRate((s) => s.runs)
  const mistakes = useRate((s) => s.mistakes)
  const d = diagnoseRate(runs, mistakes)
  const tone = d.score >= 80 ? 'text-[#1f8a5b]' : d.score >= 50 ? 'text-gold' : 'text-[#d8343f]'
  return (
    <div className="space-y-3">
      <Missions compact />
      <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h3 className="font-bold text-ink">{t('rr.nb.title')}</h3>
        <p className="mt-1 text-sm text-ink-soft">{t('rr.nb.help')}</p>
        {runs.length === 0 ? <p className="mt-3 text-sm text-ink-soft">{t('rr.nb.empty')}</p> : <div className="mt-3"><ResultsTable runs={runs} compact /></div>}
      </div>
      <Graphs />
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
              {t('rr.dx.clean')}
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
          <Link
            to="/report/rate-of-reaction"
            className="mt-4 inline-block rounded-full bg-gold px-4 py-2 text-sm font-semibold text-white hover:bg-gold/90"
          >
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

/** The KSSM set of volumes: thiosulphate + water = 50 cm³. */
export const CONC_SET: [number, number][] = [
  [50, 0],
  [40, 10],
  [30, 20],
  [20, 30],
  [10, 40],
]

export function RateGuide() {
  const t = useT()
  const s = useRate()
  const btn = 'min-h-10 rounded-full px-3 text-xs font-semibold ring-1'
  const v = s.cyl.thio + s.cyl.water
  return (
    <div className="space-y-3">
      <Missions />
      <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h3 className="font-bold text-ink">{t('el.how')}</h3>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-ink">
          {['1', '2', '3', '4', '5', '6'].map((k) => (
            <li key={k}>
              {t(`rr.step${k}`)}
              {k === '2' && (
                <span
                  className={`ml-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                    v === TOTAL_CM3 ? 'bg-mint/50 text-ink' : 'bg-paper text-ink-soft'
                  }`}
                >
                  {v === TOTAL_CM3 ? `✓ ${TOTAL_CM3} cm³` : `${fmtVol(v)} / ${TOTAL_CM3} cm³`}
                </span>
              )}
            </li>
          ))}
        </ol>
        <div className="mt-3 rounded-2xl bg-paper p-3 text-sm">
          <p className="font-semibold text-ink">{t('rr.setTitle')}</p>
          <p className="mt-0.5 text-ink-soft">{t('rr.setHelp')}</p>
          <table className="mt-2 w-full text-xs">
            <thead>
              <tr className="text-left text-ink-soft">
                <th className="py-0.5 font-semibold">Na₂S₂O₃</th>
                <th className="py-0.5 font-semibold">{t('rr.waterShort')}</th>
                <th className="py-0.5 font-semibold">{t('rr.col.conc')}</th>
              </tr>
            </thead>
            <tbody>
              {CONC_SET.map(([a, b]) => (
                <tr key={a}>
                  <td>{a} cm³</td>
                  <td>{b} cm³</td>
                  <td>{((0.2 * a) / 50).toFixed(2)} mol dm⁻³</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <summary className="cursor-pointer text-sm font-semibold text-ink">{t('sl.buttons')}</summary>
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button onClick={s.toggleGoggles} className={`${btn} bg-white text-ink ring-line hover:bg-paper`}>
              {s.goggles ? t('ak.goggles.off') : t('ak.goggles.on')}
            </button>
            <button onClick={s.emptyCylinder} disabled={v === 0} className={`${btn} bg-white text-ink ring-line hover:bg-paper disabled:opacity-40`}>
              {t('rr.emptyCyl')}
            </button>
          </div>
          <div>
            <p className="text-xs font-semibold text-ink-soft">{t('rr.measure')}</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {CONC_SET.map(([a, b]) => (
                <button key={a} onClick={() => s.measure(a, b)} className={`${btn} bg-white text-ink ring-line hover:bg-paper`}>
                  {a} + {b}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={s.clickCylinder} className={`${btn} bg-ink text-white ring-ink`}>
              {t('rr.hand.pourCyl')}
            </button>
            <button onClick={s.clickAcid} className={`${btn} bg-ink text-white ring-ink`}>
              {t('rr.hand.addAcid')}
            </button>
            <button onClick={s.clickFlask} className={`${btn} bg-white text-ink ring-line hover:bg-paper`}>
              {s.held === 'flask' ? t('rr.holding') : t('rr.hand.swirlOrTake')}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => s.placeFlask('paper')} disabled={s.held !== 'flask'} className={`${btn} bg-white text-ink ring-line hover:bg-paper disabled:opacity-40`}>
              {t('rr.hand.putOnPaper')}
            </button>
            <button onClick={() => s.placeFlask('plate')} disabled={s.held !== 'flask'} className={`${btn} bg-white text-ink ring-line hover:bg-paper disabled:opacity-40`}>
              {t('rr.hand.putOnPlate')}
            </button>
            <button onClick={s.togglePlate} className={`${btn} ${s.plateOn ? 'bg-[#d8343f] text-white ring-[#d8343f]' : 'bg-white text-ink ring-line hover:bg-paper'}`}>
              {s.plateOn ? t('rr.hand.plateOff') : t('rr.hand.plateOn')}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={s.clickSink} disabled={s.held !== 'flask'} className={`${btn} bg-white text-ink ring-line hover:bg-paper disabled:opacity-40`}>
              {t('rr.hand.sink')}
            </button>
            <button onClick={s.clickWash} className={`${btn} bg-white text-ink ring-line hover:bg-paper`}>
              {t('rr.hand.wash')}
            </button>
          </div>
        </div>
      </details>

      <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <summary className="cursor-pointer text-sm font-semibold text-ink">{t('ak.about')}</summary>
        <div className="mt-3 space-y-2 text-sm leading-relaxed">
          <p className="text-ink">{t('rr.aim')}</p>
          <p className="font-mono text-xs text-ink">Na₂S₂O₃ + H₂SO₄ → Na₂SO₄ + S + SO₂ + H₂O</p>
          <p className="text-ink-soft">
            <span className="font-semibold text-ink">{t('ak.safety.title')}.</span> {t('rr.why')}
          </p>
        </div>
      </details>
    </div>
  )
}
