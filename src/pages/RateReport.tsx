import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ReportSwitch from '../components/ReportSwitch'
import { PerformanceBox, ReportBackBar, REPORT_NAME_ID, ReportActions } from '../components/ReportParts'
import { RateGraph, ResultsTable } from '../components/rate/RatePanels'
import { useLangStore, useT } from '../i18n/useLang'
import { MISSIONS, round } from '../sim/rate'
import { diagnoseRate } from '../sim/rateDiagnosis'
import { REPORT } from '../sim/reportContent'
import { useRate } from '../store/rate'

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

export default function RateReport() {
  const t = useT()
  const lang = useLangStore((s) => s.lang)
  const C = REPORT[lang]
  const runs = useRate((s) => s.runs)
  const mistakes = useRate((s) => s.mistakes)
  const missions = useRate((s) => s.missions)
  const startedAt = useRate((s) => s.startedAt)
  const [name, setName] = useState('')
  const [klass, setKlass] = useState('')
  const articleRef = useRef<HTMLElement>(null)
  const d = useMemo(() => diagnoseRate(runs, mistakes), [runs, mistakes])

  if (d.recorded.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <ReportBackBar to="/lab/rate-of-reaction" />
        <ReportSwitch />
        <div className="py-12 text-center">
          <p className="text-lg text-ink-soft">{t('rr.rep.empty')}</p>
          <Link to="/lab/rate-of-reaction" className="mt-6 inline-block rounded-full bg-ink px-5 py-2.5 font-semibold text-white">
            {t('sl.rep.goToLab')}
          </Link>
        </div>
      </div>
    )
  }

  const done = MISSIONS.filter((m) => missions[m])
  const recorded = d.recorded
  // personal discussion from the student's own numbers
  const personal: string[] = []
  // use the careful runs for the discussion when there are enough of them
  const careful = (pts: typeof d.concPoints) => (pts.filter((p) => !p.doubtful).length >= 2 ? pts.filter((p) => !p.doubtful) : pts)
  const cp = [...careful(d.concPoints)].sort((a, b) => a.x - b.x)
  if (cp.length >= 2) {
    const lo = cp[0]
    const hi = cp[cp.length - 1]
    personal.push(
      fill(t('rr.disc.conc'), {
        c1: round(lo.x, 3),
        t1: round(1 / lo.y, 1),
        c2: round(hi.x, 3),
        t2: round(1 / hi.y, 1),
      }),
    )
  }
  const tp = [...careful(d.tempPoints)].sort((a, b) => a.x - b.x)
  if (tp.length >= 2) {
    const lo = tp[0]
    const hi = tp[tp.length - 1]
    personal.push(fill(t('rr.disc.temp'), { T1: round(lo.x, 1), t1: round(1 / lo.y, 1), T2: round(hi.x, 1), t2: round(1 / hi.y, 1) }))
  }
  if (recorded.some((r) => r.issues.length > 0)) personal.push(t('rr.disc.flagged'))

  const conclusion =
    done.length === MISSIONS.length
      ? t('rr.conc.all')
      : done.length === 0
        ? t('rr.conc.none')
        : t(missions.conc ? 'rr.conc.onlyConc' : 'rr.conc.onlyTemp')

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 print:max-w-none print:p-0">
      <ReportBackBar to="/lab/rate-of-reaction" />
      <ReportSwitch />
      <ReportActions name={name} labTitle={t('exp.rate-of-reaction.title')} articleRef={articleRef} note={C.template} printBlocked={C.printBlocked} />

      <article ref={articleRef} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-line md:p-10 print:rounded-none print:shadow-none print:ring-0">
        <header>
          <div className="text-sm font-semibold text-gold">{t('subject.chemistry')} · MakmalMaya</div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">{t('rr.rep.title')}</h1>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <label className="text-sm text-ink-soft">
              {C.name}
              <input
                id={REPORT_NAME_ID}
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
            [t('rr.perf.runs'), String(recorded.length)],
            [t('el.perf.missions'), `${done.length} / ${MISSIONS.length}`],
            [t('rr.perf.fromTop'), `${recorded.filter((r) => r.fromTop).length} / ${recorded.length}`],
            [t('perf.safety'), `${d.score} / 100`],
            [t('perf.mistakes'), String(d.mistakes.length)],
          ]}
        />

        <div className="mt-2">
          <Section n={1} title={t('sl.rep.aim')}>
            {t('rr.aim')}
          </Section>
          <Section n={2} title={t('el.rep.hyp')}>
            <ul className="list-disc space-y-1 pl-5">
              <li>{t('rr.rep.hyp1')}</li>
              <li>{t('rr.rep.hyp2')}</li>
            </ul>
          </Section>
          <Section n={3} title={t('rr.rep.vars')}>
            <div className="grid gap-3 sm:grid-cols-2">
              {(['1', '2'] as const).map((k) => (
                <div key={k} className="rounded-2xl bg-paper p-3 text-sm">
                  <p className="font-semibold">{t(`rr.rep.exp${k}`)}</p>
                  <p className="mt-1">
                    <span className="font-semibold">{t('rr.rep.manip')}:</span> {t(`rr.rep.manip${k}`)}
                  </p>
                  <p>
                    <span className="font-semibold">{t('rr.rep.resp')}:</span> {t('rr.rep.respText')}
                  </p>
                  <p>
                    <span className="font-semibold">{t('rr.rep.fixed')}:</span> {t(`rr.rep.fixed${k}`)}
                  </p>
                </div>
              ))}
            </div>
          </Section>
          <Section n={4} title={t('sl.rep.materials')}>
            {t('rr.rep.materials')}
          </Section>
          <Section n={5} title={t('el.rep.results')}>
            <ResultsTable runs={recorded} />
            <p className="mt-2 text-sm text-ink-soft">{t('rr.rep.calc')}</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {d.concPoints.length >= 2 && (
                <div>
                  <p className="text-sm font-semibold">{t('rr.graph.conc')}</p>
                  <RateGraph points={d.concPoints} xLabel={t('rr.graph.xConc')} xMin={0} xMax={0.2} through0 unit={(x) => x.toFixed(2)} />
                </div>
              )}
              {d.tempPoints.length >= 2 && (
                <div>
                  <p className="text-sm font-semibold">
                    {t('rr.graph.temp')} ({round(d.tempConc ?? 0, 3)} mol dm⁻³)
                  </p>
                  <RateGraph
                    points={d.tempPoints}
                    xLabel={t('rr.graph.xTemp')}
                    xMin={Math.floor(Math.min(...d.tempPoints.map((p) => p.x)) / 5) * 5}
                    xMax={Math.max(
                      Math.floor(Math.min(...d.tempPoints.map((p) => p.x)) / 5) * 5 + 10,
                      Math.ceil(Math.max(...d.tempPoints.map((p) => p.x)) / 5) * 5,
                    )}
                    through0={false}
                    unit={(x) => String(Math.round(x))}
                  />
                </div>
              )}
            </div>
          </Section>
          <Section n={6} title={t('sl.rep.discussion')}>
            {personal.length > 0 && (
              <ul className="mb-3 list-disc space-y-1 pl-5">
                {personal.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            )}
            <ul className="list-disc space-y-1 pl-5 text-ink-soft">
              {['1', '2', '3', '4'].map((k) => (
                <li key={k}>{t(`rr.theory${k}`)}</li>
              ))}
            </ul>
          </Section>
          <Section n={7} title={t('sl.rep.errors')}>
            {d.mistakes.length === 0 ? (
              <p>{t('rr.dx.clean')}</p>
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
                <li key={k}>{t(`rr.prec${k}`)}</li>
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
