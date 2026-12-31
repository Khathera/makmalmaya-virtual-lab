import StepGuide, { Chip } from '../StepGuide'
import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useT } from '../../i18n/useLang'
import { ELECTRODES, MATERIAL, MISSIONS, PRODUCTS, SOLUTIONS, type MissionId, type Product, type Side } from '../../sim/electro'
import { diagnoseElectro } from '../../sim/electroDiagnosis'
import { FILL_OK, TIME_SCALE, useElectro, type ElHeld, type ElRun } from '../../store/electro'
import Icon from '../Icon'

/** Simulated minutes for a run (the lab runs faster than real life). */
export function simMinutes(seconds: number) {
  return Math.max(0, Math.round((seconds * TIME_SCALE) / 60))
}

/* =====================================================================
   Missions (shown in both tabs)
   ===================================================================== */

export function Missions({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const missions = useElectro((s) => s.missions)
  const quality = useElectro((s) => s.plateQuality)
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
      {quality && !missions.plate && (
        <p className="mt-3 rounded-xl bg-butter/40 p-3 text-sm text-ink ring-1 ring-gold/60">{t(`el.quality.${quality}`)}</p>
      )}
    </div>
  )
}

/**
 * How far the student is with a mission in the set-up they are running now (0..1),
 * or null when the set-up is not the one for this mission.
 */
function useMissionProgress(m: MissionId): { k: number; what: string } | null {
  const s = useElectro()
  const r = s.runs.find((x) => x.id === s.runId)
  if (!r) return null
  const passed = (side: Side, res: string) => r.tests.some((x) => x.side === side && x.result === res)
  const carbonBoth = MATERIAL[r.anode] === 'carbon' && MATERIAL[r.cathode] === 'carbon'
  if (m === 'water' && (r.solution === 'H2SO4' || r.solution === 'NaClDil') && carbonBoth)
    return { k: ((passed('anode', 'relights') ? 1 : 0) + (passed('cathode', 'pop') ? 1 : 0)) / 2, what: 'el.prog.water' }
  if (m === 'chlorine' && r.solution === 'NaClConc' && MATERIAL[r.anode] === 'carbon')
    return { k: Math.min(0.9, (s.tubes.anode?.fill ?? 0) / 0.3 * 0.9), what: 'el.prog.chlorine' }
  if (m === 'blue' && r.solution === 'CuSO4' && r.anode === 'copper') return { k: Math.min(1, s.deposit[r.cathode] / 0.6), what: 'el.prog.coat' }
  if (m === 'plate' && r.solution === 'CuSO4' && r.cathode === 'key') return { k: Math.min(1, s.deposit.key), what: 'el.prog.coat' }
  return null
}

function MissionRow({ m, n, done, compact }: { m: MissionId; n: number; done: boolean; compact: boolean }) {
  const t = useT()
  const prog = useMissionProgress(m)
  return (
    <li className={`flex gap-3 rounded-2xl p-2.5 text-sm ${done ? 'bg-mint/30' : 'bg-paper'}`}>
      <span className="font-pen text-xl leading-none font-bold text-gold">{done ? '✓' : n}</span>
      <div>
        <p className={`font-semibold ${done ? 'text-ink-soft' : 'text-ink'}`}>{t(`el.m.${m}`)}</p>
        {!compact && !done && <p className="mt-0.5 text-ink-soft">{t(`el.m.${m}.hint`)}</p>}
        {!done && prog && (
          <div className="mt-1.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white ring-1 ring-line">
              <div className="h-full rounded-full bg-gold transition-[width]" style={{ width: `${Math.round(prog.k * 100)}%` }} />
            </div>
            <p className="mt-0.5 text-xs text-ink-soft">{t(prog.what)}</p>
          </div>
        )}
      </div>
    </li>
  )
}

/* =====================================================================
   Notebook: one card per set-up the student ran
   ===================================================================== */

function RunCard({ r, n }: { r: ElRun; n: number }) {
  const t = useT()
  const record = useElectro((s) => s.record)
  const sel = 'h-10 w-full rounded-xl bg-white px-2 text-sm text-ink ring-1 ring-line'
  return (
    <div className="rounded-2xl bg-paper p-3 ring-1 ring-line">
      <p className="text-xs font-bold tracking-widest text-gold uppercase">
        {t('el.run')} {n} · {simMinutes(r.seconds)} min{r.highCurrent ? ` · ${t('el.highShort')}` : ''}
      </p>
      <p className="mt-1 text-sm font-semibold text-ink">{t(`el.s.${r.solution}`)}</p>
      <p className="text-sm text-ink-soft">
        (+) {t(`el.e.${r.anode}`)} · (−) {t(`el.e.${r.cathode}`)}
      </p>
      {r.tests.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-sm text-ink">
          {r.tests.map((x, i) => (
            <li key={i}>
              • {t(`el.tester.${x.tester}`)} ({x.side === 'anode' ? '+' : '−'}): {t(`el.result.${x.result}`)}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2">
        {(['anode', 'cathode'] as Side[]).map((side) => (
          <label key={side} className="text-xs text-ink-soft">
            {side === 'anode' ? t('el.atAnode') : t('el.atCathode')}
            <select
              className={sel}
              value={r.records[side] ?? ''}
              onChange={(e) => record(r.id, side, (e.target.value || undefined) as Product | undefined)}
            >
              <option value="">—</option>
              {PRODUCTS.map((p) => (
                <option key={p} value={p}>
                  {t(`el.p.${p}`)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </div>
  )
}

export function ElectroNotebook() {
  const t = useT()
  const runs = useElectro((s) => s.runs)
  const mistakes = useElectro((s) => s.mistakes)
  const d = diagnoseElectro(runs, mistakes)
  const tone = d.score >= 80 ? 'text-[#1f8a5b]' : d.score >= 50 ? 'text-gold' : 'text-[#d8343f]'
  return (
    <div className="space-y-3">
      <Missions compact />
      <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h3 className="font-bold text-ink">{t('el.nb.title')}</h3>
        <p className="mt-1 text-sm text-ink-soft">{t('el.nb.help')}</p>
        {runs.length === 0 ? (
          <p className="mt-3 text-sm text-ink-soft">{t('el.nb.empty')}</p>
        ) : (
          <div className="mt-3 space-y-3">
            {[...runs].reverse().map((r) => (
              <RunCard key={r.id} r={r} n={runs.indexOf(r) + 1} />
            ))}
          </div>
        )}
      </div>
      {runs.length > 0 && (
        <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
          <h3 className="font-bold text-ink">{t('ak.dx.title')}</h3>
          <div className="mt-2 flex items-baseline gap-3">
            <span className={`font-pen text-5xl leading-none font-bold ${tone}`}>{d.score}</span>
            <span className="text-sm text-ink-soft">/ 100 · {t('ak.dx.score')}</span>
          </div>
          {d.mistakes.length === 0 ? (
            <p className="mt-3 flex gap-2 text-sm text-ink">
              <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-[#1f8a5b]" />
              {t('el.dx.clean')}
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
            to="/report/electrolysis"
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
   Guide: steps, missions, and buttons that do the same as the 3D objects
   ===================================================================== */

export function ElectroGuide() {
  const t = useT()
  const s = useElectro()
  const btn = 'min-h-10 rounded-full px-3 text-xs font-semibold ring-1'
  const filled = s.cellFill >= FILL_OK[0] && s.cellFill <= FILL_OK[1]
  const holdBtn = (h: ElHeld, label: string) => (
    <button
      key={String(h)}
      onClick={() => s.hold(h)}
      aria-pressed={s.held === h}
      className={`${btn} ${s.held === h ? 'bg-ink text-white ring-ink' : 'bg-white text-ink ring-line hover:bg-paper'}`}
    >
      {label}
    </button>
  )
  const tested = s.runs.some((r) => r.tests.length > 0)
  const recorded = s.runs.some((r) => Object.keys(r.records).length > 0)
  const steps = [
    { key: 'goggles', icon: '🥽', text: t('g.el.goggles'), done: s.goggles },
    {
      key: 'fill',
      icon: '🧪',
      text: t('g.el.fill'),
      done: filled || s.runs.length > 0,
      extra: <Chip ok={filled}>{Math.round(s.cellFill)} / 80 cm³</Chip>,
    },
    { key: 'electrodes', icon: '🔩', text: t('g.el.electrodes'), done: (!!s.anode && !!s.cathode) || s.runs.length > 0 },
    { key: 'switch', icon: '⚡', text: t('g.el.switch'), done: s.on || s.runs.length > 0 },
    { key: 'test', icon: '🔥', text: t('g.el.test'), done: tested },
    { key: 'record', icon: '📝', text: t('g.el.record'), done: recorded },
  ]
  const missions = MISSIONS.map((m) => ({ key: m, label: t(`g.el.m.${m}`), hint: t(`el.m.${m}.hint`), done: s.missions[m] }))
  return (
    <StepGuide
      steps={steps}
      doneText={t('g.el.done')}
      missions={missions}
      more={
        <>
      <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <summary className="cursor-pointer text-sm font-semibold text-ink">{t('sl.buttons')}</summary>
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button onClick={s.toggleGoggles} className={`${btn} bg-white text-ink ring-line hover:bg-paper`}>
              {s.goggles ? t('ak.goggles.off') : t('ak.goggles.on')}
            </button>
            <button onClick={s.toggleSwitch} className={`${btn} ${s.on ? 'bg-[#d8343f] text-white ring-[#d8343f]' : 'bg-white text-ink ring-line'}`}>
              {s.on ? t('el.hand.off') : t('el.hand.on')}
            </button>
            <button onClick={() => s.setHigh(!s.high)} className={`${btn} bg-white text-ink ring-line hover:bg-paper`}>
              {s.high ? t('el.hand.low') : t('el.hand.high')}
            </button>
          </div>
          <div>
            <p className="text-xs font-semibold text-ink-soft">{t('el.part.bottles')}</p>
            <div className="mt-1 flex flex-wrap gap-2">
              <button onClick={s.emptyCell} disabled={!s.solution} className={`${btn} bg-white text-ink ring-line hover:bg-paper disabled:opacity-40`}>
                {t('el.empty')}
              </button>
              {SOLUTIONS.map((x) => (
                <button
                  key={x}
                  onClick={() => s.pour(x)}
                  className={`${btn} ${s.solution === x ? 'bg-ink text-white ring-ink' : 'bg-white text-ink ring-line hover:bg-paper'}`}
                >
                  {t(`el.s.${x}`)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold text-ink-soft">{t('el.part.tray')}</p>
            <div className="mt-1 flex flex-wrap gap-2">{ELECTRODES.map((e) => holdBtn(e, t(`el.e.${e}`)))}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            {holdBtn('tube', t('el.tube'))}
            {holdBtn('glowing', t('el.tester.glowing'))}
            {holdBtn('lighted', t('el.tester.lighted'))}
            {holdBtn('litmus', t('el.tester.litmus'))}
            {holdBtn('sandpaper', t('el.sandpaper'))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(['anode', 'cathode'] as Side[]).map((side) => (
              <button key={side} onClick={() => s.clickPost(side)} className={`${btn} bg-ink text-white ring-ink`}>
                {side === 'anode' ? t('el.anodePlus') : t('el.cathodeMinus')}
              </button>
            ))}
          </div>
          <button onClick={() => s.clickTray('key')} className={`${btn} bg-white text-ink ring-line hover:bg-paper`}>
            {t('el.sandKey')}
          </button>
        </div>
      </details>

      <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <summary className="cursor-pointer text-sm font-semibold text-ink">{t('ak.about')}</summary>
        <div className="mt-3 space-y-2 text-sm leading-relaxed">
          <p className="text-ink">{t('el.aim')}</p>
          <p className="text-ink-soft">
            <span className="font-semibold text-ink">{t('ak.safety.title')}.</span> {t('el.why')}
          </p>
        </div>
      </details>
        </>
      }
    />
  )
}
