import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useT } from '../../i18n/useLang'
import { apparentDepth, CANDIDATE_N, DEPTHS_NEEDED, JAR_H, CANDIDATES, FISH_TO_WIN, LIQUIDS, MISSIONS, N, type Liquid } from '../../sim/depth'
import { diagnoseDepth, type RdFit } from '../../sim/depthDiagnosis'
import { plop } from '../../sim/sound'
import { nFrom, settling, totalStars, unlocked, useDepth, type RdRun } from '../../store/depth'
import Icon from '../Icon'
import StepGuide from '../StepGuide'

export const LIQ_ICON: Record<Liquid, string> = { water: '💧', oil: '🫒', mystery: '🕵️' }
const LIQ_COLOUR: Record<Liquid, string> = { water: '#2f7fd0', oil: '#c99a16', mystery: '#7b4bb3' }

/* =====================================================================
   Missions, results, graph
   ===================================================================== */

export function Missions() {
  const t = useT()
  const missions = useDepth((s) => s.missions)
  const done = MISSIONS.filter((m) => missions[m]).length
  const allDone = done === MISSIONS.length
  return (
    <div className={`relative rounded-3xl bg-white p-4 ring-1 ring-line ${allDone ? 'pt-12' : ''}`}>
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
            <p className={`font-semibold ${missions[m] ? 'text-ink-soft' : 'text-ink'}`}>{t(`g.rd.m.${m}`)}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ResultsTable({ runs, compact = false }: { runs: RdRun[]; compact?: boolean }) {
  const t = useT()
  const th = 'py-1.5 pr-2 font-semibold'
  return (
    <div className="overflow-x-auto">
      <table className={`w-full ${compact ? 'text-xs' : 'min-w-[28rem] text-sm'}`}>
        <thead>
          <tr className="border-b border-line text-left align-bottom text-ink-soft">
            <th className={th}>#</th>
            {!compact && <th className={th}>{t('rd.col.liquid')}</th>}
            <th className={th}>H (cm)</th>
            <th className={th}>h (cm)</th>
            <th className={th}>n = H/h</th>
            <th className={th}>⭐</th>
            <th className="py-1.5 font-semibold">{t('cl.col.note')}</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r, i) => (
            <tr key={r.id} className="border-b border-line/60 align-top">
              <td className="py-1.5 pr-2 whitespace-nowrap">
                {i + 1}
                {compact && <span className="ml-1">{LIQ_ICON[r.liquid]}</span>}
              </td>
              {!compact && <td className="py-1.5 pr-2">{LIQ_ICON[r.liquid]} {t(`rd.liquid.${r.liquid}`)}</td>}
              <td className="py-1.5 pr-2 tabular-nums">{r.H.toFixed(1)}</td>
              <td className="py-1.5 pr-2 tabular-nums">{r.h.toFixed(1)}</td>
              <td className="py-1.5 pr-2 font-semibold tabular-nums">{r.n.toFixed(2)}</td>
              <td className="py-1.5 pr-2 whitespace-nowrap text-[#e0a800]">{'★'.repeat(r.stars)}</td>
              <td className="py-1.5 text-ink-soft">
                {r.issues.map((m) => (
                  <span key={m} className="mr-1 text-[#b0283a]">
                    {t(`rd.short.${m}`)}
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

/** h against H: a straight line through the origin; n = 1 / gradient. */
export function DepthGraph({ runs, fits }: { runs: RdRun[]; fits: RdFit[] }) {
  const t = useT()
  const W = 330
  const H = 220
  const L = 34
  const B = 30
  const pw = W - L - 12
  const ph = H - B - 12
  const maxH = 18
  const maxh = 14
  const X = (v: number) => L + (v / maxH) * pw
  const Y = (v: number) => 12 + ph - (Math.min(v, maxh) / maxh) * ph
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t('rd.chart')}>
      {[0, 2, 4, 6, 8, 10, 12, 14].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - 12} y1={Y(v)} y2={Y(v)} stroke="#ece6da" />
          <text x={L - 4} y={Y(v) + 3} fontSize="9" textAnchor="end" fill="#4d5370">
            {v}
          </text>
        </g>
      ))}
      {[0, 4, 8, 12, 16].map((v) => (
        <text key={v} x={X(v)} y={H - 16} fontSize="9" textAnchor="middle" fill="#4d5370">
          {v}
        </text>
      ))}
      <text x={L + pw / 2} y={H - 3} fontSize="10" textAnchor="middle" fill="#1f2547" fontWeight="600">
        H (cm)
      </text>
      <text x={10} y={12 + ph / 2} fontSize="10" textAnchor="middle" fill="#1f2547" fontWeight="600" transform={`rotate(-90 10 ${12 + ph / 2})`}>
        h (cm)
      </text>
      {fits.map((f) => (
        <line key={f.liquid} x1={X(0)} y1={Y(0)} x2={X(maxH)} y2={Y(f.m * maxH)} stroke={LIQ_COLOUR[f.liquid]} strokeWidth="2" strokeDasharray="5 3" />
      ))}
      {runs.map((r) =>
        r.issues.length === 0 ? (
          <circle key={r.id} cx={X(r.H)} cy={Y(r.h)} r="4" fill={LIQ_COLOUR[r.liquid]} />
        ) : (
          <g key={r.id} stroke="#b0283a" strokeWidth="2">
            <line x1={X(r.H) - 4} y1={Y(r.h) - 4} x2={X(r.H) + 4} y2={Y(r.h) + 4} />
            <line x1={X(r.H) - 4} y1={Y(r.h) + 4} x2={X(r.H) + 4} y2={Y(r.h) - 4} />
          </g>
        ),
      )}
    </svg>
  )
}

export function NResults({ fits }: { fits: RdFit[] }) {
  const t = useT()
  const guessed = useDepth((s) => s.missions.mystery)
  const mysteryIs = useDepth((s) => s.mysteryIs)
  if (fits.length === 0) return <p className="text-sm text-ink-soft">{t('rd.n.need')}</p>
  return (
    <ul className="space-y-1.5 text-sm">
      {fits.map((f) => {
        const hidden = f.liquid === 'mystery' && !guessed
        const real = f.liquid === 'mystery' ? CANDIDATE_N[mysteryIs] : N[f.liquid]
        return (
          <li key={f.liquid} className="flex flex-wrap items-baseline gap-x-2 rounded-xl bg-paper p-2.5">
            <span className="font-semibold text-ink">
              {LIQ_ICON[f.liquid]} {t(`rd.liquid.${f.liquid}`)}
            </span>
            <span className="text-ink">
              n = <span className="font-bold">{f.n.toFixed(2)}</span>
            </span>
            {hidden ? (
              <span className="text-ink-soft">{t('rd.mys.who')}</span>
            ) : (
              <span className="text-ink-soft">
                ({f.liquid === 'mystery' ? `${t(`rd.cand.${mysteryIs}`)} · ` : ''}
                {t('pd.g.real')} {real.toFixed(2)} · {f.errPct.toFixed(1)}%)
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function DepthNotebook() {
  const t = useT()
  const runs = useDepth((s) => s.runs)
  const mistakes = useDepth((s) => s.mistakes)
  const mysteryIs = useDepth((s) => s.mysteryIs)
  const d = diagnoseDepth(runs, mistakes, mysteryIs)
  const tone = d.score >= 80 ? 'text-[#1f8a5b]' : d.score >= 50 ? 'text-gold' : 'text-[#d8343f]'
  return (
    <div className="space-y-3">
      <Missions />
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
        <p className="mt-1 text-sm text-ink-soft">{t('rd.nb.help')}</p>
        {runs.length === 0 ? (
          <p className="mt-3 text-sm text-ink-soft">{t('rd.nb.empty')}</p>
        ) : (
          <div className="mt-3">
            <ResultsTable runs={runs} compact />
          </div>
        )}
      </div>
      {runs.length > 0 && (
        <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
          <h3 className="font-bold text-ink">{t('rd.chart')}</h3>
          <p className="mt-1 text-xs text-ink-soft">{t('pd.chartKey')}</p>
          <DepthGraph runs={runs} fits={d.fits} />
          <div className="mt-2">
            <NResults fits={d.fits} />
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
              {t('rd.dx.clean')}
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
          <Link to="/report/real-depth" className="mt-4 inline-block rounded-full bg-gold px-4 py-2 text-sm font-semibold text-white hover:bg-gold/90">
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

export function DepthGuide() {
  const t = useT()
  const s = useDepth()
  const waterDepths = new Set(s.runs.filter((r) => r.liquid === 'water').map((r) => r.H)).size
  const steps = [
    { key: 'pour', icon: '💧', text: t('g.rd.pour'), done: s.depth > 0 || s.runs.length > 0 },
    { key: 'look', icon: '👁️', text: t('g.rd.look'), done: s.view === 'top' || s.runs.length > 0 },
    { key: 'pin', icon: '🚩', text: t('g.rd.pin'), done: s.runs.length > 0 },
    { key: 'record', icon: '⭐', text: t('g.rd.record'), done: s.runs.length > 0 },
    { key: 'more', icon: '🔁', text: `${t('g.rd.more')} (${Math.min(DEPTHS_NEEDED, waterDepths)}/${DEPTHS_NEEDED})`, done: waterDepths >= DEPTHS_NEEDED },
    { key: 'graph', icon: '📈', text: t('g.rd.graph'), done: s.missions.n },
    { key: 'liquid', icon: '🫒', text: t('g.rd.liquid'), done: s.missions.liquid },
    { key: 'mystery', icon: '🕵️', text: t('g.rd.mystery'), done: s.missions.mystery },
    { key: 'fish', icon: '🐟', text: t('g.rd.fish'), done: s.missions.fish },
  ]
  const missions = MISSIONS.map((m) => ({ key: m, label: t(`g.rd.m.${m}`), hint: t(`rd.m.${m}.hint`), done: s.missions[m] }))
  const btn = 'min-h-10 rounded-full px-3 text-xs font-semibold ring-1 bg-white text-ink ring-line hover:bg-paper disabled:opacity-40'
  return (
    <StepGuide
      steps={steps}
      doneText={t('g.rd.done')}
      missions={missions}
      more={
        <>
          <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <summary className="cursor-pointer text-sm font-semibold text-ink">{t('sl.buttons')}</summary>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => s.changeDepth(1)} className={btn}>
                💧 {t('rd.btn.more')}
              </button>
              <button onClick={() => s.changeDepth(-1)} className={btn}>
                {t('rd.btn.less')}
              </button>
              <button onClick={() => s.openEye(true)} className={btn}>
                👁️ {t('rd.btn.look')}
              </button>
              <button onClick={s.toggleRays} className={btn}>
                🔦 {s.rays ? t('rd.btn.raysOff') : t('rd.btn.raysOn')}
              </button>
              {LIQUIDS.map((l) => (
                <button key={l} onClick={() => s.setLiquid(l)} disabled={s.liquid === l || !unlocked(s, l)} className={btn}>
                  {LIQ_ICON[l]} {t(`rd.liquid.${l}`)}
                </button>
              ))}
            </div>
          </details>
          <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <summary className="cursor-pointer text-sm font-semibold text-ink">{t('ak.about')}</summary>
            <div className="mt-3 space-y-2 text-sm leading-relaxed">
              <p className="text-ink">{t('rd.aim')}</p>
              <p className="font-mono text-xs text-ink">n = real depth / apparent depth = H / h</p>
              <p className="text-ink-soft">{t('rd.why')}</p>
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
          <li key={k}>• {t(`rd.life.${k}`)}</li>
        ))}
      </ul>
    </div>
  )
}

/* =====================================================================
   Ika the fish: tells you what to do next
   ===================================================================== */

function nextTip(s: ReturnType<typeof useDepth.getState>) {
  if (!s.fishWarm) return 'tryFish'
  if (s.view === 'top') return 'align'
  if (s.depth <= 0) return 'pour'
  if (settling(s)) return 'wait'
  if (s.runs.length === 0) return 'look'
  const water = new Set(s.runs.filter((r) => r.liquid === 'water').map((r) => r.H)).size
  if (water < DEPTHS_NEEDED) return 'more'
  if (!s.missions.n) return 'graph'
  if (!s.missions.liquid) return 'oil'
  if (!s.missions.mystery) return nFrom(s.runs, 'mystery') ? 'guess' : 'mystery'
  if (!s.missions.fish) return 'fish'
  return 'done'
}

export function Ika() {
  const t = useT()
  const s = useDepth()
  const [, tick] = useState(0)
  useEffect(() => {
    if (!s.notice) return
    const tm = window.setTimeout(() => tick((n) => n + 1), 4200)
    return () => window.clearTimeout(tm)
  }, [s.notice])
  const fresh = s.notice && Date.now() - s.notice.at < 4000
  const n = s.notice
  const text = fresh
    ? n!.key === 'missionDone'
      ? t('rd.n.missionDone').replace('{v}', t(`g.rd.m.${n!.value}`))
      : t(`rd.n.${n!.key}`).replace('{v}', n!.value ?? '')
    : t(`rd.ika.${nextTip(s)}`)
  return (
    <div className="pointer-events-none absolute top-[7.5rem] right-3 z-20 flex max-w-[min(17rem,85%)] md:top-16 items-start gap-1.5">
      <div key={text} className="ika-pop pointer-events-auto rounded-2xl rounded-tr-sm bg-white px-3 py-2 text-[15px] leading-snug font-semibold text-ink shadow-md">
        {text}
      </div>
      <svg viewBox="0 0 80 60" className="ika-bob h-11 w-14 shrink-0 drop-shadow" aria-hidden>
        <path d="M60 30 L78 14 L76 30 L78 46 Z" fill="#ff9f1c" />
        <ellipse cx="36" cy="30" rx="30" ry="22" fill="#ffbf47" />
        <path d="M22 12 Q34 0 46 12" fill="#ff9f1c" />
        <path d="M26 48 Q34 58 42 48" fill="#ff9f1c" />
        <path d="M36 9 Q32 30 36 51" stroke="#ff9f1c" strokeWidth="3" fill="none" />
        <circle cx="20" cy="25" r="7" fill="#fff" />
        <circle cx="18.5" cy="25" r="3.6" fill="#1f2547" />
        <circle cx="17.5" cy="23.5" r="1.2" fill="#fff" />
        <path d="M10 35 Q15 40 21 36" stroke="#1f2547" strokeWidth="2" fill="none" strokeLinecap="round" />
        <circle cx="25" cy="34" r="3" fill="#ff8fa3" opacity="0.6" />
      </svg>
    </div>
  )
}

/* =====================================================================
   Stars after each reading, and confetti when a level is done
   ===================================================================== */

export function StarBurst() {
  const t = useT()
  const last = useDepth((s) => s.lastStars)
  const [, tick] = useState(0)
  useEffect(() => {
    if (!last) return
    const tm = window.setTimeout(() => tick((n) => n + 1), 1700)
    return () => window.clearTimeout(tm)
  }, [last])
  if (!last || Date.now() - last.at > 1600) return null
  return (
    <div key={last.at} className="star-burst pointer-events-none absolute inset-x-0 top-[28%] z-50 flex flex-col items-center">
      <div className="flex gap-1 text-5xl drop-shadow-lg sm:text-6xl">
        {[1, 2, 3].map((i) => (
          <span key={i} className={i <= last.stars ? '' : 'opacity-25 grayscale'} style={{ animationDelay: `${i * 90}ms` }}>
            ⭐
          </span>
        ))}
      </div>
      <p className="mt-1 rounded-full bg-white/90 px-3 py-1 text-sm font-bold text-ink shadow">{t(`rd.stars.${last.stars}`)}</p>
    </div>
  )
}

export function Confetti() {
  const at = useDepth((s) => s.celebrateAt)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!at) return
    const c = canvas.current
    if (!c) return
    const g = c.getContext('2d')!
    const W = (c.width = c.clientWidth)
    const H = (c.height = c.clientHeight)
    const colours = ['#ffb703', '#fb8500', '#5fb8ef', '#e63946', '#2a9d8f', '#b48cf0']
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
   On-screen controls: levels, depth, the big buttons
   ===================================================================== */

export function DepthHud() {
  const t = useT()
  const s = useDepth()
  const canGuess = s.liquid === 'mystery' && !s.missions.mystery && !!nFrom(s.runs, 'mystery')
  const fishReady = !s.fishWarm || s.missions.mystery || s.missions.fish
  if (s.view === 'top') return null
  return (
    <div className="pointer-events-auto absolute right-3 bottom-3 left-3 z-20 flex flex-col items-start gap-2 md:right-auto md:max-w-[calc(100%-7rem)]">
      {canGuess && <MysteryGuess />}
      <div className="flex flex-wrap items-center gap-1.5 rounded-[1.75rem] bg-white/95 p-1.5 shadow-lg">
        <div className="flex items-center gap-1.5">
        {LIQUIDS.map((l, i) => {
          const open = unlocked(s, l)
          const here = s.liquid === l
          return (
            <button
              key={l}
              onClick={() => s.setLiquid(l)}
              aria-pressed={here}
              aria-label={t(`rd.level.${l}`)}
              title={t(`rd.level.${l}`)}
              className={`flex h-11 items-center gap-1 rounded-full px-3 text-base font-bold ${
                here ? 'bg-[#2a5d9f] text-white' : open ? 'bg-[#eaf7ff] text-ink hover:bg-[#d6efff]' : 'bg-paper text-ink-soft'
              }`}
            >
              {open ? `${i + 1} ${LIQ_ICON[l]}` : '🔒'}
            </button>
          )
        })}
        <span className="px-1.5 text-base font-bold text-ink tabular-nums">⭐ {totalStars(s.runs)}</span>
        </div>
        <span className="h-7 w-px bg-line" aria-hidden />
        <div className="flex items-center gap-1.5">
        <button
          onClick={s.toggleRays}
          aria-pressed={s.rays}
          aria-label={t('rd.btn.rays')}
          title={t('rd.btn.rays')}
          className={`grid h-11 w-11 place-items-center rounded-full text-xl ${s.rays ? 'bg-[#ffd23f]' : 'bg-[#eaf7ff] hover:bg-[#d6efff]'}`}
        >
          🔦
        </button>
        {fishReady && (
          <button onClick={() => s.openFish(true)} className={`ika-pop h-11 rounded-full bg-[#fb8500] px-4 text-base font-bold text-white ${s.fishWarm ? '' : 'animate-pulse'}`}>
            🎣 {t('rd.btn.fish')}
          </button>
        )}
        </div>
      </div>
    </div>
  )
}

/** Level 3: which liquid is it? Pick from the n values. */
export function MysteryGuess() {
  const t = useT()
  const guessed = useDepth((s) => s.guessed)
  const guess = useDepth((s) => s.guessMystery)
  const runs = useDepth((s) => s.runs)
  const fit = nFrom(runs, 'mystery')
  return (
    <div className="ika-pop rounded-3xl bg-[#f3ecff] p-3 shadow-lg ring-2 ring-[#b48cf0]">
      <p className="text-sm font-bold text-ink">
        🕵️ {t('rd.mys.title')} {fit && <span className="text-[#7b4bb3]">n = {fit.n.toFixed(2)}</span>}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {CANDIDATES.map((c) => (
          <button
            key={c}
            onClick={() => guess(c)}
            className={`min-h-10 rounded-full px-3 text-xs font-bold ring-2 ${guessed === c ? 'bg-[#e63946] text-white ring-[#e63946]' : 'bg-white text-ink ring-[#b48cf0]/50 hover:bg-[#faf6ff]'}`}
          >
            {t(`rd.cand.${c}`)} · {CANDIDATE_N[c].toFixed(2)}
          </button>
        ))}
      </div>
    </div>
  )
}

/* =====================================================================
   Eye view: look down into the tank and line the flag pin up with the treasure
   ===================================================================== */

/* =====================================================================
   Looking down: the helper bar, and reading the pin on the ruler yourself
   ===================================================================== */

export function TopBar() {
  const t = useT()
  const view = useDepth((s) => s.view)
  const setView = useDepth((s) => s.setView)
  const openRead = useDepth((s) => s.openRead)
  const readOpen = useDepth((s) => s.readOpen)
  const pin = useDepth((s) => s.pin)
  if (view !== 'top' || readOpen) return null
  return (
    <>
    {/* where the pin is: moves while you drag, no numbers (reading the ruler is the student's job) */}
    <div className="pointer-events-none absolute top-1/2 left-4 z-20 h-56 w-3 -translate-y-1/2 rounded-full bg-white/70 shadow" aria-hidden>
      <span className="absolute -left-1.5 text-xl transition-[bottom] duration-75" style={{ bottom: `calc(${(pin / JAR_H) * 100}% - 12px)` }}>
        🚩
      </span>
    </div>
    <div className="pointer-events-auto absolute right-3 bottom-3 left-3 z-20 flex flex-col items-center gap-2">
      <p className="rounded-full bg-[#123a5e]/85 px-4 py-2 text-center text-sm font-semibold text-white">
        ↕ {t('rd.top.pin')} &nbsp;·&nbsp; ↔ {t('rd.top.head')}
      </p>
      <div className="flex gap-2">
        <button onClick={() => setView('overview')} className="h-12 rounded-full bg-white px-5 text-base font-bold text-ink shadow-lg">
          ↩ {t('rd.top.back')}
        </button>
        <button onClick={() => openRead(true)} className="h-12 rounded-full bg-[#ffb703] px-6 text-base font-bold text-ink shadow-lg">
          📏 {t('rd.top.read')}
        </button>
      </div>
    </div>
    </>
  )
}

/** A close-up of the ruler next to the pin: the student reads it and types the number. */
export function ReadCard() {
  const t = useT()
  const s = useDepth()
  const [val, setVal] = useState('')
  const [tries, setTries] = useState(0)
  const [done, setDone] = useState<RdRun | null>(null)
  useEffect(() => {
    if (!s.readOpen) {
      setVal('')
      setTries(0)
      setDone(null)
    }
  }, [s.readOpen])
  if (!s.readOpen) return null
  const pin = done ? null : s.pin
  // the ruler window: 5 cm around the pin
  const from = Math.max(0, Math.floor((pin ?? 0) - 2))
  const to = from + 5
  const Y = (cm: number) => 200 - ((cm - from) / (to - from)) * 180
  const check = () => {
    const v = Number(val.replace(',', '.'))
    if (!val || Number.isNaN(v)) return
    const before = useDepth.getState().runs.length
    if (s.record(v)) {
      setDone(useDepth.getState().runs[before] ?? null)
    } else setTries((n) => n + 1)
  }
  const close = () => {
    s.openRead(false)
    if (done) s.setView('overview')
  }
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-[#0b3c66]/40 p-3" role="dialog" aria-modal="true" aria-label={t('rd.read.title')}>
      <div className="relative max-h-full w-full max-w-sm overflow-y-auto rounded-[2rem] bg-white p-5 shadow-2xl">
        <button onClick={close} aria-label={t('lab.restart.no')} className="absolute top-3 right-3 grid h-10 w-10 place-items-center rounded-full bg-[#eaf7ff] text-ink">
          <Icon name="close" className="h-4 w-4" />
        </button>
        {!done ? (
          <>
            <h3 className="pr-12 text-xl font-bold text-ink">📏 {t('rd.read.title')}</h3>
            <p className="mt-1 text-sm text-ink-soft">{t('rd.read.help')}</p>
            <svg viewBox="0 0 220 215" className="mx-auto mt-3 w-56">
              <rect x="70" y="10" width="70" height="200" rx="6" fill="#ffe9a8" stroke="#e0c06a" />
              {Array.from({ length: (to - from) * 10 + 1 }, (_, i) => {
                const cm = from + i / 10
                const big = i % 10 === 0
                const mid = i % 5 === 0
                return (
                  <g key={i}>
                    <line x1="70" x2={big ? 104 : mid ? 94 : 86} y1={Y(cm)} y2={Y(cm)} stroke="#1f2547" strokeWidth={big ? 2.2 : 1} />
                    {big && (
                      <text x="110" y={Y(cm) + 6} fontSize="17" fontWeight="800" fill="#1f2547">
                        {cm}
                      </text>
                    )}
                  </g>
                )
              })}
              {/* the pin, level with the ruler */}
              <line x1="4" x2="82" y1={Y(s.pin)} y2={Y(s.pin)} stroke="#e63946" strokeWidth="3" />
              <circle cx="82" cy={Y(s.pin)} r="4" fill="#e63946" />
              <path d={`M8 ${Y(s.pin) - 3} l0 -16 l16 6 l-16 6`} fill="#e63946" />
            </svg>
            <p className="mt-1 text-center text-xs text-ink-soft">{t('rd.read.mm')}</p>
            <div className="mt-3 flex items-center gap-2">
              <input
                inputMode="decimal"
                value={val}
                onChange={(e) => setVal(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && check()}
                placeholder={t('rd.read.placeholder')}
                aria-label={t('rd.read.title')}
                className="h-12 min-w-0 flex-1 rounded-2xl bg-[#eaf7ff] px-4 text-lg font-bold text-ink outline-none focus:ring-2 focus:ring-[#5fb8ef]"
              />
              <span className="font-bold text-ink">cm</span>
              <button onClick={check} className="h-12 rounded-full bg-[#1f8a5b] px-5 text-base font-bold text-white">
                ✔ {t('rd.read.check')}
              </button>
            </div>
            {tries > 0 && (
              <p className="ika-pop mt-2 rounded-2xl bg-[#fff0f0] p-2.5 text-sm font-semibold text-ink">
                {tries >= 2 ? t('rd.read.hint').replace('{a}', String(Math.floor(s.pin))).replace('{b}', String(Math.floor(s.pin) + 1)) : t('rd.read.again')}
              </p>
            )}
          </>
        ) : (
          <>
            <h3 className="pr-12 text-xl font-bold text-ink">{'⭐'.repeat(done.stars)}</h3>
            <div className="mt-3 space-y-2 rounded-3xl bg-[#eaf7ff] p-4 text-base text-ink">
              <p>
                {t('rd.read.H')} <b>H = {done.H.toFixed(1)} cm</b>
              </p>
              <p>
                {t('rd.read.h')} <b>h = {done.H.toFixed(1)} − {(done.H - done.h).toFixed(1)} = {done.h.toFixed(1)} cm</b>
              </p>
              <p>
                n = H ÷ h = <b>{done.n.toFixed(2)}</b>
              </p>
            </div>
            {done.issues.length > 0 && <p className="mt-2 rounded-2xl bg-[#fff0f0] p-2.5 text-sm font-semibold text-ink">{t(`err.${done.issues[0]}.title`)}</p>}
            <button onClick={close} className="mt-3 h-12 w-full rounded-full bg-[#ffb703] text-base font-bold text-ink">
              {t('rd.read.next')} ➜
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/* =====================================================================
   Spear the fish: 3 rounds, aim where the fish really is
   ===================================================================== */

const FW = 560
const FH = 340
const SURF = 140
const HAND = { x: 72, y: 56 }

function newFish() {
  return { x: 270 + Math.random() * 190, depth: 80 + Math.random() * 90, colour: ['#ff8a3d', '#ffd23f', '#ff6b9a', '#8ce99a'][Math.floor(Math.random() * 4)] }
}

function FishShape({ x, y, colour, flip = false, opacity = 1 }: { x: number; y: number; colour: string; flip?: boolean; opacity?: number }) {
  const s = flip ? -1 : 1
  return (
    <g opacity={opacity} transform={`translate(${x} ${y}) scale(${s} 1)`}>
      <path d="M18 0 L34 -11 L31 0 L34 11 Z" fill={colour} />
      <ellipse cx="0" cy="0" rx="22" ry="12" fill={colour} />
      <path d="M-4 -11 Q4 -20 12 -10" fill={colour} />
      <circle cx="-12" cy="-3" r="4" fill="#fff" />
      <circle cx="-13" cy="-3" r="2" fill="#1f2547" />
    </g>
  )
}

export function FishGame() {
  const t = useT()
  const open = useDepth((s) => s.fishOpen)
  const setOpenRaw = useDepth((s) => s.openFish)
  const caught = useDepth((s) => s.fishCaught)
  const hits = useDepth((s) => s.fishHits)
  const warm = !useDepth((s) => s.fishWarm)
  const warmDone = useDepth((s) => s.warmDone)
  const setOpen = (o: boolean) => (!o && warm ? warmDone() : setOpenRaw(o))
  const [fish, setFish] = useState(newFish)
  const [shot, setShot] = useState<{ x: number; y: number; hit: boolean } | null>(null)
  const [spear, setSpear] = useState(0)
  const [tick, setTick] = useState(0)
  const raf = useRef(0)
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  // the fish swims gently on the spot (only while you aim)
  useEffect(() => {
    if (!open) return
    let id = 0
    const loop = () => {
      setTick((n) => n + 1)
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [open])
  if (!open) return null
  const sway = shot ? 0 : Math.sin(tick / 25) * 4
  const angle = (Math.atan2(fish.x - HAND.x, SURF - HAND.y) * 180) / Math.PI
  const seen = apparentDepth(fish.depth, N.water, Math.min(45, angle))
  const real = { x: fish.x + sway, y: SURF + fish.depth }
  const looks = { x: fish.x + sway, y: SURF + seen }

  const throwAt = (ev: React.MouseEvent<SVGSVGElement>) => {
    if (shot) return
    const r = (ev.currentTarget as SVGSVGElement).getBoundingClientRect()
    const x = ((ev.clientX - r.left) / r.width) * FW
    const y = ((ev.clientY - r.top) / r.height) * FH
    const dx = x - HAND.x
    const dy = y - HAND.y
    const len = Math.hypot(dx, dy) || 1
    const dist = Math.abs((real.x - HAND.x) * dy - (real.y - HAND.y) * dx) / len
    const along = ((real.x - HAND.x) * dx + (real.y - HAND.y) * dy) / len
    const hit = dist < 16 && along > 0
    setShot({ x: HAND.x + (dx / len) * 600, y: HAND.y + (dy / len) * 600, hit })
    const t0 = performance.now()
    const anim = (now: number) => {
      const k = Math.min(1, (now - t0) / 500)
      setSpear(k)
      if (k < 1) raf.current = requestAnimationFrame(anim)
      else {
        plop(true)
        if (hit && !warm) caught()
      }
    }
    raf.current = requestAnimationFrame(anim)
  }
  const again = (same = false) => {
    setShot(null)
    setSpear(0)
    if (!same) setFish(newFish())
  }
  const tip = shot ? { x: HAND.x + (shot.x - HAND.x) * spear * 0.6, y: HAND.y + (shot.y - HAND.y) * spear * 0.6 } : null
  const done = !!shot && spear >= 1
  const entry = { x: real.x - (real.x - HAND.x) * 0.2, y: SURF }
  const won = hits >= FISH_TO_WIN
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-[#0b3c66]/40 p-3" role="dialog" aria-modal="true" aria-label={t('rd.fish.title')}>
      <div className="relative max-h-full w-full max-w-2xl overflow-y-auto rounded-[2rem] bg-white p-4 shadow-2xl ring-4 ring-[#ffb347]/60 sm:p-5">
        <button onClick={() => setOpen(false)} aria-label={t('lab.restart.no')} className="absolute top-3 right-3 grid h-10 w-10 place-items-center rounded-full bg-[#fff3e0] text-ink hover:bg-[#ffe6c2]">
          <Icon name="close" className="h-4 w-4" />
        </button>
        <div className="flex flex-wrap items-center gap-3 pr-12">
          <h3 className="text-xl font-bold text-ink">🎣 {t('rd.fish.title')}</h3>
{!warm && (
          <span className="rounded-full bg-[#fff4cf] px-3 py-1 text-sm font-bold text-ink ring-2 ring-[#f0d27a]">
            🐟 {Math.min(hits, FISH_TO_WIN)} / {FISH_TO_WIN}
          </span>
          )}
        </div>
        <svg viewBox={`0 0 ${FW} ${FH}`} className="mt-3 w-full cursor-crosshair rounded-3xl" onClick={throwAt}>
          <defs>
            <linearGradient id="fgSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7cd4ff" />
              <stop offset="100%" stopColor="#d8f3ff" />
            </linearGradient>
            <linearGradient id="fgSea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3fa9e6" />
              <stop offset="100%" stopColor="#15609e" />
            </linearGradient>
          </defs>
          <rect width={FW} height={SURF} fill="url(#fgSky)" />
          <circle cx="500" cy="40" r="22" fill="#ffe066" />
          <g fill="#ffffff" opacity="0.9">
            <ellipse cx={(200 + tick * 0.15) % 640 - 40} cy="38" rx="34" ry="12" />
            <ellipse cx={(380 + tick * 0.1) % 640 - 40} cy="62" rx="26" ry="9" />
          </g>
          <rect y={SURF} width={FW} height={FH - SURF} fill="url(#fgSea)" />
          <path d={`M0 ${SURF} ${Array.from({ length: 29 }, (_, i) => `L${i * 20} ${SURF + Math.sin(i + tick / 20) * 2}`).join(' ')} L${FW} ${SURF}`} stroke="#bdeaff" strokeWidth="3" fill="none" />
          <rect y={FH - 22} width={FW} height="22" fill="#f0d9a2" />
          {[150, 230, 470, 520].map((x, i) => (
            <path key={x} d={`M${x} ${FH - 20} q ${6 + Math.sin(tick / 30 + i) * 6} -30 0 -60 q ${-6 + Math.sin(tick / 30 + i) * 6} -25 4 -50`} stroke="#2f9e5b" strokeWidth="6" fill="none" strokeLinecap="round" />
          ))}
          {/* grass bank and the hunter */}
          <path d={`M0 ${SURF - 6} Q60 ${SURF - 18} 110 ${SURF - 4} L 110 ${FH} L 0 ${FH} Z`} fill="#6cc24a" />
          <circle cx={HAND.x - 16} cy={HAND.y - 30} r="13" fill="#f1c27d" />
          <path d={`M${HAND.x - 30} ${HAND.y - 36} q14 -16 28 0`} fill="#1f2547" />
          <rect x={HAND.x - 27} y={HAND.y - 17} width="22" height="44" rx="8" fill="#2a5d9f" />
          <rect x={HAND.x - 26} y={HAND.y + 26} width="8" height="24" rx="3" fill="#1f2547" />
          <rect x={HAND.x - 14} y={HAND.y + 26} width="8" height="24" rx="3" fill="#1f2547" />
          {/* the fish as the hunter sees it */}
          <FishShape x={looks.x} y={looks.y} colour={fish.colour} opacity={done ? 0.3 : 1} />
          {done && !warm && (
            <g>
              <FishShape x={real.x} y={real.y} colour={shot?.hit ? '#2fbf71' : fish.colour} />
              <line x1={HAND.x} y1={HAND.y} x2={entry.x} y2={entry.y} stroke="#ffe066" strokeWidth="2.5" />
              <line x1={entry.x} y1={entry.y} x2={real.x} y2={real.y} stroke="#ffe066" strokeWidth="2.5" />
              <line x1={entry.x} y1={entry.y} x2={looks.x} y2={looks.y} stroke="#ffe066" strokeWidth="2" strokeDasharray="5 4" />
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <circle key={i} cx={(shot?.hit ? real.x : entry.x) + Math.cos(i) * 18} cy={(shot?.hit ? real.y : entry.y) - 6 + Math.sin(i * 2) * 10} r="4" fill="#ffffff" opacity="0.8" />
              ))}
            </g>
          )}
          {tip && <line x1={HAND.x} y1={HAND.y} x2={tip.x} y2={tip.y} stroke="#6b4226" strokeWidth="5" strokeLinecap="round" />}
          {!shot && (
            <g>
              <rect x="180" y="12" width="300" height="30" rx="15" fill="#ffffff" opacity="0.9" />
              <text x="330" y="32" fontSize="14" textAnchor="middle" fontWeight="800" fill="#1f2547">
                {t('rd.fish.aim')}
              </text>
            </g>
          )}
        </svg>
        {done && (
          <div className={`ika-pop mt-3 rounded-3xl p-3 text-sm ring-2 ${shot?.hit ? 'bg-[#e6f9ef] ring-[#2fbf71]' : 'bg-[#fff0f0] ring-[#ff9b9b]'}`}>
            <p className="text-base font-bold text-ink">
              {warm ? (shot?.hit ? t('rd.fish.warmHit') : t('rd.fish.warmMiss')) : shot?.hit ? (won ? t('rd.fish.won') : t('rd.fish.hit')) : t('rd.fish.miss')}
            </p>
            <p className="mt-1 text-ink">{warm ? t('rd.fish.warmWhy') : t('rd.fish.why')}</p>
          </div>
        )}
        {warm ? (
          done && (
            <button onClick={warmDone} className="mt-3 min-h-12 rounded-full bg-gradient-to-b from-[#34c38f] to-[#1f8a5b] px-6 font-bold text-white shadow">
              🔍 {t('rd.fish.startLab')}
            </button>
          )
        ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {done && !shot?.hit && (
            <button onClick={() => again(true)} className="min-h-12 rounded-full bg-gradient-to-b from-[#34c38f] to-[#1f8a5b] px-5 font-bold text-white shadow">
              🎯 {t('rd.fish.retry')}
            </button>
          )}
          <button onClick={() => again()} className="min-h-12 rounded-full bg-gradient-to-b from-[#ffb347] to-[#fb8500] px-5 font-bold text-white shadow">
            🐟 {t('rd.fish.again')}
          </button>
        </div>
        )}
      </div>
    </div>
  )
}
