import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ReportSwitch from '../components/ReportSwitch'
import { PerformanceBox, ReportBackBar, REPORT_NAME_ID, ReportActions } from '../components/ReportParts'
import { DepthGraph, NResults, RealLife, ResultsTable } from '../components/depth/DepthPanels'
import { useLangStore, useT } from '../i18n/useLang'
import { MISSIONS } from '../sim/depth'
import { diagnoseDepth } from '../sim/depthDiagnosis'
import { REPORT } from '../sim/reportContent'
import { useDepth } from '../store/depth'

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid border-t border-line py-5">
      <h2 className="text-lg font-bold text-ink">
        <span className="mr-2 text-2xl text-gold">{n}.</span>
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

export default function DepthReport() {
  const t = useT()
  const lang = useLangStore((s) => s.lang)
  const C = REPORT[lang]
  const runs = useDepth((s) => s.runs)
  const mistakes = useDepth((s) => s.mistakes)
  const missions = useDepth((s) => s.missions)
  const startedAt = useDepth((s) => s.startedAt)
  const [name, setName] = useState('')
  const [klass, setKlass] = useState('')
  const articleRef = useRef<HTMLElement>(null)
  const d = useMemo(() => diagnoseDepth(runs, mistakes), [runs, mistakes])

  if (runs.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <ReportBackBar to="/lab/real-depth" />
        <ReportSwitch />
        <div className="py-12 text-center">
          <p className="text-lg text-ink-soft">{t('rd.rep.empty')}</p>
          <Link to="/lab/real-depth" className="mt-6 inline-block rounded-full bg-ink px-5 py-2.5 font-semibold text-white">
            {t('sl.rep.goToLab')}
          </Link>
        </div>
      </div>
    )
  }

  const done = MISSIONS.filter((m) => missions[m])
  const water = d.fits.find((f) => f.liquid === 'water')
  const others = d.fits.filter((f) => f.liquid !== 'water')

  const personal: string[] = []
  if (water) personal.push(fill(t('rd.disc.water'), { m: water.m.toFixed(3), n: water.n.toFixed(2), e: water.errPct.toFixed(1) }))
  for (const f of others) personal.push(fill(t('rd.disc.other'), { l: t(`rd.liquid.${f.liquid}`).toLowerCase(), n: f.n.toFixed(2) }))
  if (missions.fish) personal.push(t('rd.disc.fish'))
  if (runs.some((r) => r.issues.length > 0)) personal.push(t('pd.disc.flagged'))

  const conclusion = done.length === MISSIONS.length ? t('rd.conc.all') : fill(t('rd.conc.some'), { n: done.length, total: MISSIONS.length })

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 print:max-w-none print:p-0">
      <ReportBackBar to="/lab/real-depth" />
      <ReportSwitch />
      <ReportActions name={name} labTitle={t('exp.real-depth.title')} articleRef={articleRef} note={C.template} printBlocked={C.printBlocked} />

      <article ref={articleRef} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-line md:p-10 print:rounded-none print:shadow-none print:ring-0">
        <header>
          <div className="text-sm font-semibold text-gold">{t('subject.physics')} · MakmalMaya</div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">{t('rd.rep.title')}</h1>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <label className="text-sm text-ink-soft">
              {C.name}
              <input
                id={REPORT_NAME_ID}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 block w-full border-b border-ink/40 bg-transparent text-xl text-ink outline-none focus:border-gold"
              />
            </label>
            <label className="text-sm text-ink-soft">
              {C.className}
              <input value={klass} onChange={(e) => setKlass(e.target.value)} className="mt-1 block w-full border-b border-ink/40 bg-transparent text-xl text-ink outline-none focus:border-gold" />
            </label>
            <div className="text-sm text-ink-soft">
              {C.date}
              <div className="mt-1 border-b border-ink/40 text-xl text-ink">{todayLocal()}</div>
            </div>
          </div>
        </header>

        <PerformanceBox
          rows={[
            [t('perf.started'), new Date(startedAt).toLocaleString(lang === 'ms' ? 'ms-MY' : 'en-GB')],
            [t('pd.perf.runs'), String(runs.length)],
            [t('el.perf.missions'), `${done.length} / ${MISSIONS.length}`],
            [t('rd.perf.n'), water ? water.n.toFixed(2) : '—'],
            [t('pd.perf.score'), `${d.score} / 100`],
            [t('perf.mistakes'), String(d.mistakes.length)],
          ]}
        />

        <div className="mt-2">
          <Section n={1} title={t('sl.rep.aim')}>
            {t('rd.aim')}
          </Section>
          <Section n={2} title={t('el.rep.hyp')}>
            {t('rd.rep.hyp')}
          </Section>
          <Section n={3} title={t('rr.rep.vars')}>
            <p>
              <span className="font-semibold">{t('rr.rep.manip')}:</span> {t('rd.rep.manip')}
            </p>
            <p>
              <span className="font-semibold">{t('rr.rep.resp')}:</span> {t('rd.rep.resp')}
            </p>
            <p>
              <span className="font-semibold">{t('rr.rep.fixed')}:</span> {t('rd.rep.fixed')}
            </p>
          </Section>
          <Section n={4} title={t('sl.rep.materials')}>
            {t('rd.rep.materials')}
          </Section>
          <Section n={5} title={t('el.rep.results')}>
            <ResultsTable runs={runs} />
            <div className="mt-4 max-w-md">
              <p className="text-sm font-semibold">{t('rd.chart')}</p>
              <p className="text-xs text-ink-soft">{t('pd.chartKey')}</p>
              <DepthGraph runs={runs} fits={d.fits} />
            </div>
          </Section>
          <Section n={6} title={t('rd.rep.g')}>
            <p className="font-mono text-sm">n = H / h ⇒ h = (1 / n) H ⇒ n = 1 / gradient</p>
            <div className="mt-2">
              <NResults fits={d.fits} />
            </div>
          </Section>
          <Section n={7} title={t('sl.rep.discussion')}>
            {personal.length > 0 && (
              <ul className="mb-3 list-disc space-y-1 pl-5">
                {personal.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            )}
            <ul className="list-disc space-y-1 pl-5 text-ink-soft">
              {['1', '2', '3'].map((k) => (
                <li key={k}>{t(`rd.theory${k}`)}</li>
              ))}
            </ul>
          </Section>
          <Section n={8} title={t('sl.rep.errors')}>
            {d.mistakes.length === 0 ? (
              <p>{t('rd.dx.clean')}</p>
            ) : (
              <ul className="space-y-2">
                {d.mistakes.map((m) => (
                  <li key={m}>
                    <span className="font-semibold text-[#b0283a]">{t(`err.${m}.title`)}</span>
                    <br />
                    {t(`err.${m}.body`)} <span className="text-ink">→ {t(`err.${m}.fix`)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section n={9} title={t('sl.rep.precautions')}>
            <ul className="list-disc space-y-1 pl-5">
              {['1', '2', '3', '4'].map((k) => (
                <li key={k}>{t(`rd.prec${k}`)}</li>
              ))}
            </ul>
          </Section>
          <Section n={10} title={t('sl.rep.conclusion')}>
            <p>{conclusion}</p>
          </Section>
          <div className="break-inside-avoid border-t border-line pt-5">
            <RealLife />
          </div>
        </div>
        <footer className="mt-4 border-t border-line pt-4 text-xs text-ink-soft">{C.template}</footer>
      </article>
    </div>
  )
}
