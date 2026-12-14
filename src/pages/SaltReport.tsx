import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import ReportSwitch from '../components/ReportSwitch'
import { PerformanceBox, ReportBackBar } from '../components/ReportParts'
import { useLangStore, useT } from '../i18n/useLang'
import { IONS, ION_LABEL, REAGENTS, stillPossible, type Ion, type Notebook, type Reagent } from '../sim/salt'
import { diagnoseSalt } from '../sim/saltDiagnosis'
import { REPORT } from '../sim/reportContent'
import { useSalt } from '../store/salt'

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid border-t border-line py-5">
      <h2 className="text-lg font-bold text-ink">
        <span className="mr-2 font-pen text-2xl text-gold">{n}.</span>
        {title}
      </h2>
      <div className="mt-2 leading-relaxed text-ink">{children}</div>
    </section>
  )
}

function todayLocal() {
  const d = new Date()
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

const fill = (str: string, v: Record<string, string | number>) =>
  Object.entries(v).reduce((acc, [k, x]) => acc.split(`{${k}}`).join(String(x)), str)

/** Which ions each of the student's own records ruled out, in the order they did the tests. */
function eliminationSteps(nb: Notebook): { r: Reagent; out: Ion[] }[] {
  const steps: { r: Reagent; out: Ion[] }[] = []
  let partial: Notebook = {}
  let before = IONS
  for (const r of REAGENTS) {
    if (!nb[r]?.few) continue
    partial = { ...partial, [r]: nb[r] }
    const now = stillPossible(partial)
    steps.push({ r, out: before.filter((i) => !now.includes(i)) })
    before = now
  }
  return steps
}

export default function SaltReport() {
  const t = useT()
  const lang = useLangStore((s) => s.lang)
  const C = REPORT[lang]
  const sample = useSalt((s) => s.sample)
  const nb = useSalt((s) => s.notebook)
  const mistakes = useSalt((s) => s.mistakes)
  const answers = useSalt((s) => s.answers)
  const solved = useSalt((s) => s.solved)
  const startedAt = useSalt((s) => s.startedAt)
  const [name, setName] = useState('')
  const [klass, setKlass] = useState('')
  const inFrame = typeof window !== 'undefined' && window.self !== window.top
  const d = useMemo(() => diagnoseSalt(sample.ion, nb, mistakes, answers), [sample.ion, nb, mistakes, answers])

  const print = () => {
    try {
      window.print()
    } catch {
      // blocked in some previews
    }
  }

  if (d.recorded.length === 0 && answers.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <ReportBackBar to="/lab/mystery-salt" />
        <ReportSwitch />
        <div className="py-12 text-center">
          <p className="text-lg text-ink-soft">{t('sl.rep.empty')}</p>
          <Link to="/lab/mystery-salt" className="mt-6 inline-block rounded-full bg-ink px-5 py-2.5 font-semibold text-white">
            {t('sl.rep.goToLab')}
          </Link>
        </div>
      </div>
    )
  }

  const wrong = answers.filter((a) => a !== sample.ion)
  const final = answers.at(-1)
  const personal: string[] = []
  for (const s of eliminationSteps(nb)) {
    personal.push(
      s.out.length
        ? fill(t('sl.disc.ruled'), { r: t(`sl.r.${s.r}`), list: s.out.map((i) => ION_LABEL[i]).join(', ') })
        : fill(t('sl.disc.noRule'), { r: t(`sl.r.${s.r}`) }),
    )
  }
  const left = stillPossible(nb)
  if (d.recorded.length) personal.push(fill(t('sl.disc.left'), { list: left.map((i) => ION_LABEL[i]).join(', ') || '—' }))
  for (const r of d.wrongRecords) personal.push(fill(t('sl.disc.wrongRec'), { r: t(`sl.r.${r}`) }))
  if (wrong.length) personal.push(fill(t('sl.disc.guesses'), { n: wrong.length, list: wrong.map((i) => ION_LABEL[i]).join(', ') }))
  if (mistakes.includes('slMixed')) personal.push(t('sl.disc.mixed'))
  if (mistakes.includes('slNoShake')) personal.push(t('sl.disc.noShake'))

  let conclusion = t('sl.conc.incomplete')
  if (solved) conclusion = fill(t('sl.conc.ok'), { ion: ION_LABEL[sample.ion], name: t(`sl.ion.${sample.ion}`), code: sample.code })
  else if (final) conclusion = fill(t('sl.conc.wrong'), { ion: ION_LABEL[final] })

  const fewLabel = (r: Reagent) => (nb[r]?.few ? t(`sl.obs.${nb[r]!.few}`) : '—')
  const exLabel = (r: Reagent) => (r === 'KI' ? '' : nb[r]?.excess ? t(`sl.ex.${nb[r]!.excess}`) : '—')

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 print:max-w-none print:p-0">
      <ReportBackBar to="/lab/mystery-salt" />
      <ReportSwitch />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-ink-soft">{C.template}</p>
        <div className="text-right">
          <button onClick={print} className="min-h-11 rounded-full bg-ink px-5 font-semibold text-white hover:bg-ink/90">
            {C.print}
          </button>
          {inFrame && <p className="mt-1 max-w-xs text-xs text-ink-soft">{C.printBlocked}</p>}
        </div>
      </div>

      <article className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-line md:p-10 print:rounded-none print:shadow-none print:ring-0">
        <header>
          <div className="text-sm font-semibold text-gold">
            {t('subject.chemistry')} · {t('home.form')} 4 · MakmalMaya
          </div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">
            {t('sl.rep.title')} · {t('sl.case')} {sample.code}
          </h1>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <label className="text-sm text-ink-soft">
              {C.name}
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 block w-full border-b border-ink/40 bg-transparent font-hand text-xl text-[#24408e] outline-none focus:border-gold"
              />
            </label>
            <label className="text-sm text-ink-soft">
              {C.className}
              <input
                value={klass}
                onChange={(e) => setKlass(e.target.value)}
                className="mt-1 block w-full border-b border-ink/40 bg-transparent font-hand text-xl text-[#24408e] outline-none focus:border-gold"
              />
            </label>
            <div className="text-sm text-ink-soft">
              {C.date}
              <div className="mt-1 border-b border-ink/40 font-hand text-xl text-[#24408e]">{todayLocal()}</div>
            </div>
          </div>
        </header>

        <PerformanceBox
          rows={[
            [t('perf.started'), new Date(startedAt).toLocaleString(lang === 'ms' ? 'ms-MY' : 'en-GB')],
            [t('sl.perf.case'), sample.code],
            [t('sl.perf.answer'), solved ? `${ION_LABEL[sample.ion]} ✓` : final ? `${ION_LABEL[final]} ✗` : '—'],
            [t('sl.perf.guesses'), String(answers.length)],
            [t('perf.safety'), `${d.score} / 100`],
            [t('perf.mistakes'), String(d.mistakes.length)],
          ]}
        />

        <div className="mt-2">
          <Section n={1} title={t('sl.rep.aim')}>{t('sl.aim')}</Section>
          <Section n={2} title={t('sl.rep.case')}>{t(`sl.story.${sample.ion}`)}</Section>
          <Section n={3} title={t('sl.rep.materials')}>{t('sl.rep.materialsList')}</Section>
          <Section n={4} title={t('sl.rep.procedure')}>
            <ol className="list-decimal space-y-1 pl-5">
              {['1', '2', '3', '4', '5'].map((k) => (
                <li key={k}>{t(`sl.rep.proc${k}`)}</li>
              ))}
            </ol>
          </Section>
          <Section n={5} title={t('sl.rep.results')}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[28rem] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-ink-soft">
                    <th className="py-2 pr-3 font-semibold">{t('sl.rep.reagent')}</th>
                    <th className="py-2 pr-3 font-semibold">{t('sl.few')}</th>
                    <th className="py-2 pr-3 font-semibold">{t('sl.excess')}</th>
                    <th className="py-2 font-semibold">{t('sl.rep.check')}</th>
                  </tr>
                </thead>
                <tbody>
                  {REAGENTS.map((r) => (
                    <tr key={r} className="border-b border-line/60">
                      <td className="py-2 pr-3 font-semibold">{t(`sl.r.long.${r}`)}</td>
                      <td className="py-2 pr-3 font-hand text-lg text-[#24408e]">{fewLabel(r)}</td>
                      <td className="py-2 pr-3 font-hand text-lg text-[#24408e]">{exLabel(r)}</td>
                      <td className="py-2">
                        {!nb[r]?.few ? '—' : d.wrongRecords.includes(r) ? (
                          <span className="text-[#b0283a]">{t('sl.rep.recheck')}</span>
                        ) : (
                          <span className="text-[#1f8a5b]">✓</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
          <Section n={6} title={t('sl.rep.discussion')}>
            {personal.length > 0 && (
              <ul className="mb-3 list-disc space-y-1 pl-5">
                {personal.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
            <ul className="list-disc space-y-1 pl-5 text-ink-soft">
              {['1', '2', '3'].map((k) => (
                <li key={k}>{t(`sl.theory${k}`)}</li>
              ))}
            </ul>
            {solved && <p className="mt-3 text-ink">{t(`sl.fact.${sample.ion}`)}</p>}
          </Section>
          <Section n={7} title={t('sl.rep.errors')}>
            {d.mistakes.length === 0 ? (
              <p>{t('sl.dx.clean')}</p>
            ) : (
              <ul className="space-y-2">
                {d.mistakes.map((m) => (
                  <li key={m}>
                    <span className="font-semibold text-[#b0283a]">{t(`err.${m}.title`)}</span>
                    <br />
                    {t(`err.${m}.body`)} <span className="text-[#24408e]">→ {t(`err.${m}.fix`)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section n={8} title={t('sl.rep.precautions')}>
            <ul className="list-disc space-y-1 pl-5">
              {['1', '2', '3', '4'].map((k) => (
                <li key={k}>{t(`sl.prec${k}`)}</li>
              ))}
            </ul>
          </Section>
          <Section n={9} title={t('sl.rep.conclusion')}>
            <p>{conclusion}</p>
          </Section>
        </div>
        <footer className="mt-4 border-t border-line pt-4 text-xs text-ink-soft">{C.template}</footer>
      </article>
    </div>
  )
}
