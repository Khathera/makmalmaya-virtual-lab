import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import ReportSwitch from '../components/ReportSwitch'
import { PerformanceBox, ReportBackBar } from '../components/ReportParts'
import { ResultsTable } from '../components/alkali/AlkaliResults'
import { useLangStore, useT } from '../i18n/useLang'
import { diagnoseAlkali, rankingCorrect } from '../sim/alkaliDiagnosis'
import { ALKALI_REPORT } from '../sim/alkaliReport'
import { REPORT } from '../sim/reportContent'
import { useAlkali, type MetalId } from '../store/alkali'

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

export default function AlkaliReport() {
  const t = useT()
  const lang = useLangStore((s) => s.lang)
  const R = ALKALI_REPORT[lang]
  const C = REPORT[lang] // shared bits: name, class, date, print
  const trials = useAlkali((s) => s.trials)
  const ranking = useAlkali((s) => s.ranking)
  const checked = useAlkali((s) => s.rankingChecked)
  const startedAt = useAlkali((s) => s.startedAt)
  const [name, setName] = useState('')
  const [klass, setKlass] = useState('')
  const inFrame = typeof window !== 'undefined' && window.self !== window.top
  const d = useMemo(() => diagnoseAlkali(trials), [trials])

  const print = () => {
    try {
      window.print()
    } catch {
      // blocked in some previews
    }
  }

  if (d.testedMetals.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <ReportBackBar to="/lab/alkali-metals" />
        <ReportSwitch />
        <div className="py-12 text-center">
          <p className="text-lg text-ink-soft">{R.empty}</p>
          <Link to="/lab/alkali-metals" className="mt-6 inline-block rounded-full bg-ink px-5 py-2.5 font-semibold text-white">
            {R.goToLab}
          </Link>
        </div>
      </div>
    )
  }

  const ranked = ranking.length === 3 && checked
  const fill = (str: string, v: Record<string, string | number>) =>
    Object.entries(v).reduce((acc, [k, x]) => acc.split(`{${k}}`).join(String(x)), str)
  const metalName = (m: MetalId) => t(`ak.metal.${m}`)
  const done = trials.filter((x) => x.result)
  // latest go for each metal
  const latest = new Map<MetalId, (typeof done)[number]>()
  for (const x of done) latest.set(x.metal, x)
  const first = done[0]
  const cond = first ? `${first.sizeMm} mm, ${first.volumeL.toFixed(1)} L, ${first.tempC} °C` : ''

  const personal: string[] = []
  if (done.length > 1) personal.push(d.fair ? fill(t('disc.ak.fair'), { cond }) : t('disc.ak.unfair'))
  for (const x of latest.values()) {
    const r = x.result!
    personal.push(fill(t('disc.ak.fast'), { m: metalName(x.metal), s: r.durationS }))
    if (r.flame !== 'none') personal.push(fill(t('disc.ak.flame'), { m: metalName(x.metal), c: t(`ak.flame.${r.flame}`) }))
    if (r.exploded) personal.push(fill(t('disc.ak.exploded'), { m: metalName(x.metal), mm: x.sizeMm, t: x.tempC }))
    else if (x.mistakes.includes('akTooBig')) personal.push(fill(t('disc.ak.big'), { m: metalName(x.metal), mm: x.sizeMm }))
    if (x.mistakes.includes('akHotWater')) personal.push(fill(t('disc.ak.hot'), { m: metalName(x.metal), t: x.tempC }))
  }
  const blue = [...latest.values()].filter((x) => x.litmus === 'blue').map((x) => metalName(x.metal))
  if (blue.length) personal.push(fill(t('disc.ak.litmus'), { list: blue.join(', ') }))
  if (ranked) personal.push(fill(t('disc.ak.order'), { order: ranking.join(' > ') }))

  let conclusion = t('conc.ak.incomplete')
  if (d.allTested && ranked) {
    conclusion = rankingCorrect(ranking) ? t('conc.ak.ok') : fill(t('conc.ak.check'), { order: ranking.join(' > ') })
    if (!d.fair) conclusion += ` ${t('conc.ak.unfair')}`
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 print:max-w-none print:p-0">
      <ReportBackBar to="/lab/alkali-metals" />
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
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">{R.title}</h1>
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
            [t('perf.metals'), d.testedMetals.join(', ') || '—'],
            [t('perf.safety'), `${d.score} / 100`],
            [t('perf.mistakes'), String(d.mistakes.length)],
            [t('perf.ranking'), !ranked ? t('perf.rankNone') : rankingCorrect(ranking) ? t('perf.rankRight') : t('perf.rankWrong')],
            [t('perf.conditions'), cond || '—'],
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
                  <span className="font-semibold">{k}:</span> {v}
                </li>
              ))}
            </ul>
          </Section>
          <Section n={5} title={`${R.materials[0]} / ${R.apparatus[0]}`}>
            <p>
              <span className="font-semibold">{R.materials[0]}:</span> {R.materials[1].join(', ')}
            </p>
            <p className="mt-1">
              <span className="font-semibold">{R.apparatus[0]}:</span> {R.apparatus[1].join(', ')}
            </p>
          </Section>
          <Section n={6} title={R.procedure[0]}>
            <ol className="list-decimal space-y-1 pl-5">
              {R.procedure[1].map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ol>
          </Section>
          <Section n={7} title={R.results}>
            <ResultsTable trials={trials} printable />
            <p className="mt-3 text-sm">
              <span className="font-semibold">{R.rankingYour}</span>{' '}
              {ranked ? ranking.join(' > ') : R.rankingNone}
            </p>
          </Section>
          <Section n={8} title={R.equations[0]}>
            <pre className="font-sans whitespace-pre-wrap">{R.equations[1]}</pre>
          </Section>
          <Section n={9} title={R.discussion[0]}>
            {personal.length > 0 && (
              <ul className="mb-3 list-disc space-y-1 pl-5">
                {personal.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
            <ul className="list-disc space-y-1 pl-5 text-ink-soft">
              {R.discussion[1].map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </Section>
          <Section n={10} title={R.errors}>
            {d.mistakes.length === 0 ? (
              <p>{R.noErrors}</p>
            ) : (
              <ul className="space-y-2">
                {d.mistakes.map((m) => (
                  <li key={m.id}>
                    <span className="font-semibold text-[#b0283a]">{t(`err.${m.id}.title`)}</span>{' '}
                    <span className="text-ink-soft">({m.metals.join(', ')})</span>
                    <br />
                    {t(`err.${m.id}.body`)} <span className="text-[#24408e]">→ {t(`err.${m.id}.fix`)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section n={11} title={R.precautions[0]}>
            <ul className="list-disc space-y-1 pl-5">
              {R.precautions[1].map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </Section>
          <Section n={12} title={R.conclusion}>
            <p>{conclusion}</p>
          </Section>
        </div>
        <footer className="mt-4 border-t border-line pt-4 text-xs text-ink-soft">{C.template}</footer>
      </article>
    </div>
  )
}
