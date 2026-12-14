import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { SAMPLE, TITRATION } from '../config/titration'
import { useLangStore, useT } from '../i18n/useLang'
import { diagnose } from '../sim/diagnosis'
import { REPORT } from '../sim/reportContent'
import { analyseTitration } from '../sim/titrationAnalysis'
import { useLab, type TrialResult } from '../store/lab'
import ReportSwitch from '../components/ReportSwitch'
import { PerformanceBox, ReportBackBar } from '../components/ReportParts'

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

const fill = (s: string, v: Record<string, string | number>) =>
  Object.entries(v).reduce((acc, [k, x]) => acc.split(`{${k}}`).join(String(x)), s)

/** Why a trial was left out of the average, from its own mistakes. */
function whyLeftOut(r: TrialResult): string {
  if (r.mistakes.includes('overshoot')) return 'disc.why.overshoot'
  if (r.mistakes.includes('stoppedEarly')) return 'disc.why.stoppedEarly'
  if (r.initial.eye !== 'level' || r.final.eye !== 'level') return 'disc.why.parallax'
  return 'disc.why.none'
}

export default function Report() {
  const t = useT()
  const lang = useLangStore((s) => s.lang)
  const R = REPORT[lang]
  const results = useLab((s) => s.results)
  const answerViewed = useLab((s) => s.answerViewed)
  const startedAt = useLab((s) => s.startedAt)
  const [name, setName] = useState('')
  const [klass, setKlass] = useState('')
  const inFrame = typeof window !== 'undefined' && window.self !== window.top

  const analysis = useMemo(() => analyseTitration(results), [results])

  // Unique mistakes from accurate trials (rough-trial speed/overshoot is allowed)
  const errorList = useMemo(() => {
    const seen = new Map<string, number[]>()
    for (const r of results) {
      if (r.n === 0) continue
      for (const f of diagnose(r).findings) {
        if (f.allowedInRough) continue
        seen.set(f.id, [...(seen.get(f.id) ?? []), r.n])
      }
    }
    return [...seen.entries()]
  }, [results])

  // technique score over the accurate trials
  const technique = useMemo(() => {
    const acc = results.filter((r) => r.n > 0).map(diagnose)
    const score = acc.reduce((a, d) => a + d.score, 0)
    const outOf = acc.reduce((a, d) => a + d.outOf, 0)
    return outOf ? `${score} / ${outOf}` : '—'
  }, [results])

  // the accuracy is shown once the work is finished (concordant) or the answer was opened
  const showAccuracy = !!analysis && (analysis.concordant || answerViewed)

  // discussion written from this student's own trials
  const discussion = useMemo(() => {
    const lines: string[] = []
    const rough = results.find((r) => r.n === 0)
    if (rough) lines.push(fill(t('disc.rough'), { v: rough.volume.toFixed(2) }))
    if (!analysis) return lines
    if (analysis.concordant) {
      const [a, b] = analysis.used
      lines.push(fill(t('disc.conc'), { a: a.n, b: b.n, d: Math.abs(a.volume - b.volume).toFixed(2) }))
      for (const r of analysis.accurate) {
        if (analysis.used.includes(r)) continue
        lines.push(`${fill(t('disc.excluded'), { n: r.n, v: r.volume.toFixed(2) })} ${t(whyLeftOut(r))}`)
      }
    } else if (analysis.accurate.length > 1) {
      lines.push(t('disc.notConc'))
    } else {
      lines.push(t('disc.oneTrial'))
    }
    for (const r of analysis.used) {
      const bad = diagnose(r).findings.filter((f) => !f.allowedInRough)
      if (bad.length) lines.push(fill(t('disc.usedErr'), { n: r.n, m: bad.map((f) => t(`dx.${f.id}.title`)).join(', ') }))
    }
    if (showAccuracy) {
      lines.push(
        fill(t('disc.acc'), {
          mine: analysis.Mb.toFixed(3),
          true: analysis.trueConc.toFixed(3),
          e: analysis.percentError.toFixed(1),
          verdict: t(`ans.acc.${analysis.accuracy}`),
        }),
      )
    }
    return lines
  }, [results, analysis, showAccuracy, t])

  const print = () => {
    try {
      window.print()
    } catch {
      // blocked in some previews
    }
  }

  if (results.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <ReportBackBar to="/lab/titration" />
        <ReportSwitch />
        <div className="py-12 text-center">
          <p className="text-lg text-ink-soft">{R.empty}</p>
          <Link to="/lab/titration" className="mt-6 inline-block rounded-full bg-ink px-5 py-2.5 font-semibold text-white">
            {R.goToLab}
          </Link>
        </div>
      </div>
    )
  }

  const hypothesisOk = !!analysis && analysis.concordant && analysis.percentError <= 3

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 print:max-w-none print:p-0">
      <ReportBackBar to="/lab/titration" />
      <ReportSwitch />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-ink-soft">{R.template}</p>
        <div className="text-right">
          <button onClick={print} className="min-h-11 rounded-full bg-ink px-5 font-semibold text-white hover:bg-ink/90">
            {R.print}
          </button>
          {inFrame && <p className="mt-1 max-w-xs text-xs text-ink-soft">{R.printBlocked}</p>}
        </div>
      </div>

      <article className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-line md:p-10 print:rounded-none print:shadow-none print:ring-0">
        <header>
          <div className="text-sm font-semibold text-gold">
            {t('subject.chemistry')} · {t('home.form')} 4 · MakmalMaya
          </div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">{R.title}</h1>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <label className="text-sm text-ink-soft">
              {R.name}
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 block w-full border-b border-ink/40 bg-transparent font-hand text-xl text-[#24408e] outline-none focus:border-gold"
              />
            </label>
            <label className="text-sm text-ink-soft">
              {R.className}
              <input
                value={klass}
                onChange={(e) => setKlass(e.target.value)}
                className="mt-1 block w-full border-b border-ink/40 bg-transparent font-hand text-xl text-[#24408e] outline-none focus:border-gold"
              />
            </label>
            <div className="text-sm text-ink-soft">
              {R.date}
              <div className="mt-1 border-b border-ink/40 font-hand text-xl text-[#24408e]">{todayLocal()}</div>
            </div>
          </div>
        </header>

        <PerformanceBox
          rows={[
            [t('perf.sample'), `${SAMPLE.code} (NaOH, ${t('tt.unknown')})`],
            [t('perf.started'), new Date(startedAt).toLocaleString(lang === 'ms' ? 'ms-MY' : 'en-GB')],
            [
              t('perf.trials'),
              fill(t('perf.trialsVal'), {
                rough: results.some((r) => r.n === 0) ? 1 : 0,
                acc: results.filter((r) => r.n > 0).length,
              }),
            ],
            [t('perf.concordant'), analysis?.concordant ? t('perf.yes') : t('perf.no')],
            [t('perf.technique'), technique],
            [t('perf.mistakes'), String(errorList.length)],
            [t('perf.answer'), answerViewed ? t('perf.yesViewed') : t('perf.no')],
          ]}
        />

        <div className="mt-2">
          <Section n={1} title={R.aim[0]}>{R.aim[1]}</Section>
          <Section n={2} title={R.problem[0]}>{R.problem[1]}</Section>
          <Section n={3} title={R.hypothesis[0]}>{R.hypothesis[1]}</Section>
          <Section n={4} title={R.variables.title}>
            <ul className="space-y-1">
              {[R.variables.manipulated, R.variables.responding, R.variables.fixed].map(([k, v]) => (
                <li key={k}>
                  <b>{k}:</b> {v}
                </li>
              ))}
            </ul>
          </Section>
          <Section n={5} title={`${R.materials[0]} / ${R.apparatus[0]}`}>
            <div className="grid gap-4 sm:grid-cols-2">
              <ul className="list-disc pl-5">{R.materials[1].map((m) => <li key={m}>{m}</li>)}</ul>
              <ul className="list-disc pl-5">{R.apparatus[1].map((m) => <li key={m}>{m}</li>)}</ul>
            </div>
          </Section>
          <Section n={6} title={R.procedure[0]}>
            <ol className="list-decimal space-y-1 pl-5">{R.procedure[1].map((p) => <li key={p}>{p}</li>)}</ol>
          </Section>

          <Section n={7} title={R.results}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-left">
                <thead>
                  <tr className="border-b-2 border-ink/60 text-sm">
                    <th className="py-2 pr-3">{t('nb.col.trial')}</th>
                    <th className="py-2 pr-3">{t('nb.col.initial')}</th>
                    <th className="py-2 pr-3">{t('nb.col.final')}</th>
                    <th className="py-2">{t('nb.col.volume')}</th>
                  </tr>
                </thead>
                <tbody className="font-hand text-xl text-[#24408e]">
                  {results.map((r) => (
                    <tr key={r.n} className="border-b border-ink/15">
                      <td className="py-2 pr-3">{r.n === 0 ? t('trial.rough') : r.n}</td>
                      <td className="py-2 pr-3">{r.initial.value.toFixed(2)}</td>
                      <td className="py-2 pr-3">{r.final.value.toFixed(2)}</td>
                      <td className="py-2">{r.volume.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section n={8} title={R.analysis}>
            {!analysis ? (
              <p className="text-ink-soft">{R.needAccurate}</p>
            ) : (
              <div className="space-y-2">
                {!analysis.concordant && <p className="rounded-xl bg-paper p-3 text-sm text-ink-soft">{R.notConcordant}</p>}
                <ol className="list-decimal space-y-2 pl-5">
                  <li>
                    {lang === 'ms' ? 'Purata isi padu HCl' : 'Average volume of HCl'} ={' '}
                    ({analysis.used.map((r) => r.volume.toFixed(2)).join(' + ')}) ÷ {analysis.used.length} ={' '}
                    <b>{analysis.avg.toFixed(2)} cm³</b>
                  </li>
                  <li>
                    {lang === 'ms' ? 'Bilangan mol HCl' : 'Moles of HCl'} = MV ÷ 1000 = (
                    {TITRATION.acid.concentration.toFixed(3)} × {analysis.avg.toFixed(2)}) ÷ 1000 ={' '}
                    <b>{analysis.molAcid.toFixed(6)} mol</b>
                  </li>
                  <li>
                    HCl + NaOH → NaCl + H₂O. {lang === 'ms' ? 'Nisbah mol' : 'Mole ratio'} HCl : NaOH = 1 : 1 →{' '}
                    {lang === 'ms' ? 'bilangan mol NaOH' : 'moles of NaOH'} = <b>{analysis.molAlkali.toFixed(6)} mol</b>
                  </li>
                  <li>
                    {lang === 'ms' ? 'Kepekatan NaOH' : 'Concentration of NaOH'} = {analysis.molAlkali.toFixed(6)} ÷ (
                    {TITRATION.alkali.volume.toFixed(2)} ÷ 1000) = <b>{analysis.Mb.toFixed(3)} mol dm⁻³</b>
                  </li>
                </ol>
              </div>
            )}
          </Section>

          <Section n={9} title={t('disc.title')}>
            {discussion.length === 0 ? (
              <p className="text-ink-soft">{R.needAccurate}</p>
            ) : (
              <ul className="list-disc space-y-1.5 pl-5">
                {discussion.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            )}
          </Section>

          <Section n={10} title={R.errors}>
            {errorList.length === 0 ? (
              <p>{R.noErrors}</p>
            ) : (
              <ul className="space-y-3">
                {errorList.map(([id, trials]) => (
                  <li key={id}>
                    <div className="font-pen text-xl font-bold text-[#d8343f]">
                      {t(`dx.${id}.title`)}{' '}
                      <span className="text-base font-semibold text-ink-soft">
                        ({t('trial.trial')} {trials.join(', ')})
                      </span>
                    </div>
                    <div className="text-sm text-ink">{t(`dx.${id}.effect`)}</div>
                    <div className="font-pen text-lg text-[#24408e]">→ {t(`dx.${id}.fix`)}</div>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section n={11} title={R.precautions[0]}>
            <ul className="list-disc space-y-1 pl-5">{R.precautions[1].map((p) => <li key={p}>{p}</li>)}</ul>
          </Section>

          <Section n={12} title={R.conclusion}>
            {analysis ? (
              <p>
                {fill(t('conc.tt'), { code: SAMPLE.code, v: analysis.avg.toFixed(2), c: analysis.Mb.toFixed(3) })}{' '}
                {!analysis.concordant
                  ? t('conc.tt.notConc')
                  : hypothesisOk
                    ? t('conc.tt.ok')
                    : t('conc.tt.notOk')}
              </p>
            ) : (
              <p className="text-ink-soft">{R.needAccurate}</p>
            )}
          </Section>
        </div>

        <footer className="mt-4 border-t border-line pt-4 text-xs text-ink-soft">{R.template}</footer>
      </article>
    </div>
  )
}
