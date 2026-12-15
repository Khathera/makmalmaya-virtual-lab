import { Link } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { useT } from '../../i18n/useLang'
import { IONS, ION_LABEL, REAGENTS, TRUTH, stillPossible, type ExcessObs, type FewObs, type Ion, type Notebook, type Reagent } from '../../sim/salt'
import { diagnoseSalt } from '../../sim/saltDiagnosis'
import { TUBE_COUNT, useSalt } from '../../store/salt'
import Icon from '../Icon'

const FEW: FewObs[] = ['none', 'white', 'blue', 'green', 'brown', 'yellow', 'brownSoln']
const EXCESS: ExcessObs[] = ['insoluble', 'dissolves', 'darkBlue', 'noChange']

/** The case: a real-world reason to identify the ion (no spoilers). */
export function CaseCard() {
  const t = useT()
  const code = useSalt((s) => s.sample.code)
  const ion = useSalt((s) => s.sample.ion)
  const solved = useSalt((s) => s.solved)
  return (
    <div className="relative overflow-hidden rounded-3xl bg-[#f3e6c8] p-4 ring-1 ring-[#e2c58f]">
      <p className="text-xs font-bold tracking-widest text-[#8a5a10] uppercase">
        {t('sl.case')} {code}
      </p>
      <p className="mt-1 text-lg leading-snug font-bold text-ink">
        {t('sl.case.title')} <span className="accent-word">{t('sl.case.accent')}</span>
      </p>
      <p className="mt-2 text-sm leading-relaxed text-ink">{t(`sl.story.${ion}`)}</p>
      {solved && (
        <span className="absolute top-3 right-3 rotate-[-12deg] rounded-md border-2 border-[#1f8a5b] px-2 py-0.5 text-xs font-black tracking-widest text-[#1f8a5b]">
          {t('sl.solved')}
        </span>
      )}
    </div>
  )
}

/** Student writes down what they saw for each reagent. */
function ObservationTable() {
  const t = useT()
  const nb = useSalt((s) => s.notebook)
  const record = useSalt((s) => s.record)
  const sel = 'h-10 w-full rounded-xl bg-white px-2 text-sm text-ink ring-1 ring-line'
  return (
    <div className="space-y-3">
      {REAGENTS.map((r) => (
        <div key={r} className="rounded-2xl bg-paper p-3 ring-1 ring-line">
          <p className="text-sm font-semibold text-ink">{t(`sl.r.long.${r}`)}</p>
          <div className={`mt-2 grid gap-2 ${r === 'KI' ? '' : 'grid-cols-2'}`}>
            <label className="text-xs text-ink-soft">
              {t('sl.few')}
              <select
                className={sel}
                value={nb[r]?.few ?? ''}
                onChange={(e) => record(r, 'few', (e.target.value || undefined) as FewObs | undefined)}
              >
                <option value="">—</option>
                {FEW.map((o) => (
                  <option key={o} value={o}>
                    {t(`sl.obs.${o}`)}
                  </option>
                ))}
              </select>
            </label>
            {r !== 'KI' && (
              <label className="text-xs text-ink-soft">
                {t('sl.excess')}
                <select
                  className={sel}
                  value={nb[r]?.excess ?? ''}
                  onChange={(e) => record(r, 'excess', (e.target.value || undefined) as ExcessObs | undefined)}
                >
                  <option value="">—</option>
                  {EXCESS.map((o) => (
                    <option key={o} value={o}>
                      {t(`sl.ex.${o}`)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

/** The first note that rules this ion out, in words: "with NaOH it gives …, but you saw …". */
function whyOut(ion: Ion, nb: Notebook, t: (k: string) => string): string | null {
  for (const r of REAGENTS) {
    const rec = nb[r]
    if (!rec) continue
    const tr = TRUTH[ion][r]
    if (rec.few && rec.few !== tr.few)
      return t('sl.why.line')
        .replace('{r}', t(`sl.r.${r}`))
        .replace('{stage}', t('sl.few').toLowerCase())
        .replace('{truth}', t(`sl.obs.${tr.few}`).toLowerCase())
        .replace('{saw}', t(`sl.obs.${rec.few}`).toLowerCase())
    if (r !== 'KI' && rec.excess && rec.excess !== tr.excess)
      return t('sl.why.line')
        .replace('{r}', t(`sl.r.${r}`))
        .replace('{stage}', t('sl.excess').toLowerCase())
        .replace('{truth}', t(`sl.ex.${tr.excess}`).toLowerCase())
        .replace('{saw}', t(`sl.ex.${rec.excess}`).toLowerCase())
  }
  return null
}

/** The textbook chart: what each ion does with each reagent. Students compare it with what they saw. */
function ClueChart() {
  const t = useT()
  const [r, setR] = useState<Reagent>('NaOH')
  return (
    <div className="mt-3 rounded-2xl bg-white p-3 ring-1 ring-line">
      <p className="text-xs text-ink-soft">{t('sl.chart.help')}</p>
      <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-paper p-1" role="tablist">
        {REAGENTS.map((x) => (
          <button
            key={x}
            role="tab"
            aria-selected={r === x}
            onClick={() => setR(x)}
            className={`min-h-9 rounded-lg text-sm font-semibold ${r === x ? 'bg-ink text-white' : 'text-ink hover:bg-white'}`}
          >
            {t(`sl.r.${x}`)}
          </button>
        ))}
      </div>
      <table className="mt-2 w-full text-left text-[13px]">
        <thead>
          <tr className="text-xs text-ink-soft">
            <th className="py-1 pr-2 font-semibold">{t('sl.chart.ion')}</th>
            <th className="py-1 pr-2 font-semibold">{t('sl.few')}</th>
            {r !== 'KI' && <th className="py-1 font-semibold">{t('sl.excess')}</th>}
          </tr>
        </thead>
        <tbody>
          {IONS.map((ion) => (
            <tr key={ion} className="border-t border-line">
              <td className="py-1.5 pr-2 font-bold text-ink">{ION_LABEL[ion]}</td>
              <td className="py-1.5 pr-2 text-ink">{t(`sl.obs.${TRUTH[ion][r].few}`)}</td>
              {r !== 'KI' && (
                <td className="py-1.5 text-ink">{TRUTH[ion][r].few === 'none' ? '—' : t(`sl.ex.${TRUTH[ion][r].excess}`)}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Ions that don't fit the student's own records are crossed out; then they name the ion. */
function EliminationBoard() {
  const t = useT()
  const nb = useSalt((s) => s.notebook)
  const solved = useSalt((s) => s.solved)
  const answers = useSalt((s) => s.answers)
  const submit = useSalt((s) => s.submit)
  const [pick, setPick] = useState<Ion | null>(null)
  const possible = stillPossible(nb)
  const last = answers.at(-1)
  const [chart, setChart] = useState(false)
  const outs = IONS.filter((ion) => !possible.includes(ion))
  return (
    <div>
      <p className="text-sm text-ink-soft">{t('sl.board.help')}</p>
      <button
        onClick={() => setChart((c) => !c)}
        aria-expanded={chart}
        className="mt-2 min-h-10 rounded-full bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line hover:bg-paper"
      >
        {chart ? t('sl.chart.hide') : t('sl.chart.show')}
      </button>
      {chart && <ClueChart />}
      <div className="mt-3 grid grid-cols-4 gap-2">
        {IONS.map((ion) => {
          const out = !possible.includes(ion)
          const chosen = pick === ion
          return (
            <button
              key={ion}
              onClick={() => !solved && setPick(ion)}
              aria-pressed={chosen}
              className={`relative grid h-14 place-items-center rounded-2xl text-base font-bold ring-1 transition ${
                chosen ? 'bg-ink text-white ring-ink' : out ? 'bg-paper-2/60 text-ink-soft/50 ring-line' : 'bg-white text-ink ring-line hover:bg-paper'
              }`}
            >
              {ION_LABEL[ion]}
              {out && <span className="absolute inset-x-2 top-1/2 h-0.5 -rotate-12 rounded bg-[#d8343f]/70" aria-hidden="true" />}
            </button>
          )
        })}
      </div>
      {outs.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-xl bg-paper p-3 text-[13px] leading-snug text-ink ring-1 ring-line">
          <li className="text-xs font-semibold text-ink-soft">{t('sl.why.title')}</li>
          {outs.map((ion) => (
            <li key={ion}>
              <b>{ION_LABEL[ion]}</b> ✗ {whyOut(ion, nb, t)}
            </li>
          ))}
        </ul>
      )}
      {possible.length === 0 && <Contradiction />}
      <p className="mt-2 text-xs text-ink-soft">
        {t('sl.board.left')}: {possible.length ? possible.map((i) => ION_LABEL[i]).join(', ') : '—'}
      </p>
      {!solved && (
        <button
          onClick={() => pick && submit(pick)}
          disabled={!pick}
          className="mt-3 min-h-11 rounded-full bg-ink px-5 text-sm font-semibold text-white enabled:hover:bg-ink/90 disabled:opacity-35"
        >
          {pick ? t('sl.submit').replace('{ion}', ION_LABEL[pick]) : t('sl.submitPick')}
        </button>
      )}
      {last && !solved && (
        <p className="mt-3 rounded-xl bg-pink/30 p-3 text-sm text-ink ring-1 ring-pink">
          {t('sl.wrong').replace('{ion}', ION_LABEL[last])}
        </p>
      )}
    </div>
  )
}

/** Every suspect crossed out: one note must be wrong. Point to the test(s) to repeat. */
function Contradiction() {
  const t = useT()
  const nb = useSalt((s) => s.notebook)
  const suspects = REAGENTS.filter((r) => {
    if (!nb[r]) return false
    const rest: Notebook = { ...nb }
    delete rest[r]
    return stillPossible(rest).length > 0
  })
  return (
    <div className="mt-3 rounded-xl bg-butter/40 p-3 text-sm text-ink ring-1 ring-gold/60">
      <p className="font-semibold">{t('sl.board.none')}</p>
      <p className="mt-1">
        {suspects.length
          ? t('sl.board.check').replace('{list}', suspects.map((r) => t(`sl.r.${r}`)).join(' / '))
          : t('sl.board.checkAll')}
      </p>
    </div>
  )
}

/** After solving: the stamp, and a short real-world fact about the ion. */
function SolvedCard() {
  const t = useT()
  const ion = useSalt((s) => s.sample.ion)
  const solved = useSalt((s) => s.solved)
  const ref = useRef<HTMLDivElement>(null)
  // bring the stamp into view the moment the case is solved
  useEffect(() => {
    const el = ref.current
    if (!solved || !el) return
    // scroll only the drawer, not the whole page
    let box = el.parentElement
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement
    if (box) box.scrollTo({ top: box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - 24, behavior: 'smooth' })
  }, [solved])
  if (!solved) return null
  return (
    <div ref={ref} className="relative mt-3 rounded-3xl bg-white p-4 pt-9 ring-2 ring-[#1f8a5b]">
      <span className="stamp-in absolute -top-3 right-4 rotate-[-8deg] rounded-md border-[3px] border-[#1f8a5b] bg-white px-3 py-1 text-sm font-black tracking-[0.2em] text-[#1f8a5b] shadow">
        {t('sl.solved')}
      </span>
      <p className="text-sm font-semibold text-ink">
        {t('sl.itWas')} <span className="text-lg">{ION_LABEL[ion]}</span> · {t(`sl.ion.${ion}`)}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-ink">{t(`sl.fact.${ion}`)}</p>
      <button
        onClick={useSalt.getState().resetAll}
        className="mt-3 min-h-10 rounded-full bg-ink px-4 text-sm font-semibold text-white hover:bg-ink/90"
      >
        {t('sl.newCase')}
      </button>
    </div>
  )
}

function DiagnosisCard() {
  const t = useT()
  const ion = useSalt((s) => s.sample.ion)
  const nb = useSalt((s) => s.notebook)
  const mistakes = useSalt((s) => s.mistakes)
  const answers = useSalt((s) => s.answers)
  const d = diagnoseSalt(ion, nb, mistakes, answers)
  const tone = d.score >= 80 ? 'text-[#1f8a5b]' : d.score >= 50 ? 'text-gold' : 'text-[#d8343f]'
  return (
    <div>
      <div className="flex items-baseline gap-3">
        <span className={`font-pen text-5xl leading-none font-bold ${tone}`}>{d.score}</span>
        <span className="text-sm text-ink-soft">/ 100 · {t('ak.dx.score')}</span>
      </div>
      {d.mistakes.length === 0 ? (
        <p className="mt-3 flex gap-2 text-sm text-ink">
          <Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-[#1f8a5b]" />
          {t('sl.dx.clean')}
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
    </div>
  )
}

/** Everything in the Notebook tab. */
export default function SaltNotebook() {
  const t = useT()
  const solved = useSalt((s) => s.solved)
  const answers = useSalt((s) => s.answers)
  return (
    <div className="space-y-3">
      <CaseCard />
      <SolvedCard />
      <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h3 className="font-bold text-ink">{t('sl.nb.obs')}</h3>
        <p className="mt-1 text-sm text-ink-soft">{t('sl.nb.obsHelp')}</p>
        <div className="mt-3">
          <ObservationTable />
        </div>
      </div>
      <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <h3 className="font-bold text-ink">{t('sl.board.title')}</h3>
        <div className="mt-2">
          <EliminationBoard />
        </div>
      </div>
      {(solved || answers.length > 0) && (
        <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
          <h3 className="font-bold text-ink">{t('ak.dx.title')}</h3>
          <div className="mt-2">
            <DiagnosisCard />
          </div>
          <Link
            to="/report/mystery-salt"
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
   Guide tab: the steps, and buttons that do the same as the 3D objects
   ===================================================================== */

export function useSaltStep(): number {
  const goggles = useSalt((s) => s.goggles)
  const tubes = useSalt((s) => s.tubes)
  const nb = useSalt((s) => s.notebook)
  const solved = useSalt((s) => s.solved)
  const withSample = tubes.filter((x) => x.sampleCm3 > 0).length
  const tested = (r: Reagent, n: number) => tubes.some((x) => x.drops[r] >= n)
  const done = [
    goggles,
    withSample >= 3,
    tested('NaOH', 10),
    tested('NH3', 10),
    tested('KI', 1),
    !!(nb.NaOH?.few && nb.NaOH?.excess && nb.NH3?.few && nb.NH3?.excess && nb.KI?.few),
    solved,
  ]
  const i = done.findIndex((d) => !d)
  return i === -1 ? done.length : i
}

export const SL_STEPS = ['goggles', 'sample', 'naoh', 'nh3', 'ki', 'record', 'solve'] as const

export function SaltGuide() {
  const t = useT()
  const s = useSalt()
  const current = useSaltStep()
  const btn = 'min-h-10 rounded-full px-3 text-xs font-semibold ring-1'
  const holdBtn = (h: typeof s.held, label: string) => (
    <button
      key={label}
      onClick={() => s.hold(h)}
      aria-pressed={s.held === h}
      className={`${btn} ${s.held === h ? 'bg-ink text-white ring-ink' : 'bg-white text-ink ring-line hover:bg-paper'}`}
    >
      {label}
    </button>
  )
  return (
    <div className="space-y-3">
      <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <ol className="space-y-2">
          {SL_STEPS.map((k, i) => {
            const done = i < current
            const active = i === current
            return (
              <li
                key={k}
                className={`flex gap-3 rounded-2xl p-2.5 text-sm ${active ? 'bg-butter/30 ring-2 ring-gold' : done ? 'bg-mint/25' : ''}`}
              >
                <span className="font-pen text-xl leading-none font-bold text-gold">{done ? '✓' : i + 1}</span>
                <span className={done ? 'text-ink-soft' : 'text-ink'}>{t(`sl.step.${k}`)}</span>
              </li>
            )
          })}
        </ol>
      </div>

      <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <summary className="cursor-pointer text-sm font-semibold text-ink">{t('sl.buttons')}</summary>
        <div className="mt-3 space-y-3">
          <button onClick={s.toggleGoggles} className={`${btn} bg-white text-ink ring-line hover:bg-paper`}>
            {s.goggles ? t('ak.goggles.off') : t('ak.goggles.on')}
          </button>
          <div className="flex flex-wrap gap-2">
            {holdBtn('sample', t('sl.sampleShort'))}
            {holdBtn('NaOH', 'NaOH')}
            {holdBtn('NH3', 'NH₃')}
            {holdBtn('KI', 'KI')}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: TUBE_COUNT }, (_, i) => (
              <div key={i} className="rounded-2xl bg-paper p-2 ring-1 ring-line">
                <p className="text-xs font-semibold text-ink">
                  {t('sl.tube')} {i + 1}
                </p>
                <div className="mt-1 flex gap-1.5">
                  <button
                    onClick={() => s.addToTube(i, 1)}
                    disabled={!s.held}
                    className={`${btn} bg-ink text-white ring-ink disabled:opacity-35`}
                  >
                    {s.held === 'sample' ? '+1 cm³' : '+1'}
                  </button>
                  <button onClick={() => s.shake(i)} className={`${btn} bg-white text-ink ring-line hover:bg-paper`}>
                    {t('sl.shakeShort')}
                  </button>
                </div>
              </div>
            ))}
          </div>
          <button onClick={s.rinse} className={`${btn} bg-white text-ink ring-line hover:bg-paper`}>
            {t('sl.rinse')}
          </button>
        </div>
      </details>

      <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
        <summary className="cursor-pointer text-sm font-semibold text-ink">{t('ak.about')}</summary>
        <div className="mt-3 space-y-2 text-sm leading-relaxed">
          <p className="text-ink">{t('sl.aim')}</p>
          <p className="text-ink-soft">
            <span className="font-semibold text-ink">{t('ak.safety.title')}.</span> {t('sl.why')}
          </p>
        </div>
      </details>
    </div>
  )
}
