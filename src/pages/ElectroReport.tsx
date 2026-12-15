import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import ReportSwitch from '../components/ReportSwitch'
import { PerformanceBox, ReportBackBar } from '../components/ReportParts'
import { simMinutes } from '../components/electro/ElectroPanels'
import { useLangStore, useT } from '../i18n/useLang'
import { halfEquation, MISSIONS, productAt, type Side } from '../sim/electro'
import { diagnoseElectro } from '../sim/electroDiagnosis'
import { REPORT } from '../sim/reportContent'
import { useElectro } from '../store/electro'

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

export default function ElectroReport() {
  const t = useT()
  const lang = useLangStore((s) => s.lang)
  const C = REPORT[lang]
  const runs = useElectro((s) => s.runs)
  const mistakes = useElectro((s) => s.mistakes)
  const missions = useElectro((s) => s.missions)
  const quality = useElectro((s) => s.plateQuality)
  const startedAt = useElectro((s) => s.startedAt)
  const [name, setName] = useState('')
  const [klass, setKlass] = useState('')
  const inFrame = typeof window !== 'undefined' && window.self !== window.top
  const d = useMemo(() => diagnoseElectro(runs, mistakes), [runs, mistakes])

  const print = () => {
    try {
      window.print()
    } catch {
      // blocked in some previews
    }
  }

  if (runs.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <ReportBackBar to="/lab/electrolysis" />
        <ReportSwitch />
        <div className="py-12 text-center">
          <p className="text-lg text-ink-soft">{t('el.rep.empty')}</p>
          <Link to="/lab/electrolysis" className="mt-6 inline-block rounded-full bg-ink px-5 py-2.5 font-semibold text-white">
            {t('sl.rep.goToLab')}
          </Link>
        </div>
      </div>
    )
  }

  const done = MISSIONS.filter((m) => missions[m])
  const personal: string[] = []
  for (const [i, r] of runs.entries()) {
    const pa = productAt('anode', r.solution, r.anode)
    const pc = productAt('cathode', r.solution, r.cathode)
    personal.push(
      fill(t('el.disc.run'), {
        n: i + 1,
        s: t(`el.s.${r.solution}`),
        a: t(`el.e.${r.anode}`),
        c: t(`el.e.${r.cathode}`),
        pa: t(`el.p.${pa}`),
        pc: t(`el.p.${pc}`),
      }),
    )
    for (const x of r.tests) personal.push(fill(t('el.disc.test'), { tester: t(`el.tester.${x.tester}`), result: t(`el.result.${x.result}`), gas: t(`el.p.${x.gas}`) }))
  }
  if (missions.blue) personal.push(t('el.disc.blue'))
  if (quality) personal.push(t(`el.quality.${quality}`))

  const conclusion = done.length === MISSIONS.length ? t('el.conc.all') : fill(t('el.conc.some'), { n: done.length, total: MISSIONS.length })

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 print:max-w-none print:p-0">
      <ReportBackBar to="/lab/electrolysis" />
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
            {t('subject.chemistry')} · {t('home.form')} 5 · MakmalMaya
          </div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">{t('el.rep.title')}</h1>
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
            [t('el.perf.runs'), String(runs.length)],
            [t('el.perf.missions'), `${done.length} / ${MISSIONS.length}`],
            [t('el.perf.key'), quality ? t(`el.q.${quality}`) : '—'],
            [t('perf.safety'), `${d.score} / 100`],
            [t('perf.mistakes'), String(d.mistakes.length)],
          ]}
        />

        <div className="mt-2">
          <Section n={1} title={t('sl.rep.aim')}>{t('el.aim')}</Section>
          <Section n={2} title={t('el.rep.hyp')}>{t('el.rep.hypText')}</Section>
          <Section n={3} title={t('sl.rep.materials')}>{t('el.rep.materials')}</Section>
          <Section n={4} title={t('el.rep.results')}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-ink-soft">
                    <th className="py-2 pr-3 font-semibold">#</th>
                    <th className="py-2 pr-3 font-semibold">{t('el.rep.setup')}</th>
                    <th className="py-2 pr-3 font-semibold">{t('el.atAnode')}</th>
                    <th className="py-2 font-semibold">{t('el.atCathode')}</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r, i) => (
                    <tr key={r.id} className="border-b border-line/60 align-top">
                      <td className="py-2 pr-3">{i + 1}</td>
                      <td className="py-2 pr-3">
                        {t(`el.s.${r.solution}`)}
                        <br />
                        <span className="text-ink-soft">
                          (+) {t(`el.e.${r.anode}`)} · (−) {t(`el.e.${r.cathode}`)} · {simMinutes(r.seconds)} min
                        </span>
                      </td>
                      {(['anode', 'cathode'] as Side[]).map((side) => {
                        const rec = r.records[side]
                        const bad = d.wrong.some((w) => w.runId === r.id && w.side === side)
                        return (
                          <td key={side} className="py-2 pr-3">
                            <span className="font-hand text-lg text-[#24408e]">{rec ? t(`el.p.${rec}`) : '—'}</span>
                            {rec && (bad ? <span className="ml-1 text-[#b0283a]">({t('sl.rep.recheck')})</span> : <span className="ml-1 text-[#1f8a5b]">✓</span>)}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
          <Section n={5} title={t('el.rep.equations')}>
            <ul className="space-y-1">
              {runs.map((r, i) => (
                <li key={r.id}>
                  <span className="font-semibold">{i + 1}.</span> (+) {halfEquation(productAt('anode', r.solution, r.anode), r.anode)} &nbsp;|&nbsp; (−){' '}
                  {halfEquation(productAt('cathode', r.solution, r.cathode), r.cathode)}
                </li>
              ))}
            </ul>
          </Section>
          <Section n={6} title={t('sl.rep.discussion')}>
            <ul className="mb-3 list-disc space-y-1 pl-5">
              {personal.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
            <ul className="list-disc space-y-1 pl-5 text-ink-soft">
              {['1', '2', '3', '4'].map((k) => (
                <li key={k}>{t(`el.theory${k}`)}</li>
              ))}
            </ul>
          </Section>
          <Section n={7} title={t('sl.rep.errors')}>
            {d.mistakes.length === 0 ? (
              <p>{t('el.dx.clean')}</p>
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
                <li key={k}>{t(`el.prec${k}`)}</li>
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
