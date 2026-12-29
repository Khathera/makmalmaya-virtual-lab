import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ReportSwitch from '../components/ReportSwitch'
import { PerformanceBox, ReportBackBar, REPORT_NAME_ID, ReportActions } from '../components/ReportParts'
import { DhBars, RealLife, ResultsTable } from '../components/heat/HeatPanels'
import { useLangStore, useT } from '../i18n/useLang'
import { heatQ, MISSIONS, molesWater, pairOf } from '../sim/heat'
import { diagnoseHeat } from '../sim/heatDiagnosis'
import { REPORT } from '../sim/reportContent'
import { useHeat, validRun } from '../store/heat'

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

export default function HeatReport() {
  const t = useT()
  const lang = useLangStore((s) => s.lang)
  const C = REPORT[lang]
  const runs = useHeat((s) => s.runs)
  const mistakes = useHeat((s) => s.mistakes)
  const missions = useHeat((s) => s.missions)
  const prediction = useHeat((s) => s.prediction)
  const startedAt = useHeat((s) => s.startedAt)
  const [name, setName] = useState('')
  const [klass, setKlass] = useState('')
  const articleRef = useRef<HTMLElement>(null)
  const d = useMemo(() => diagnoseHeat(runs, mistakes), [runs, mistakes])

  if (d.recorded.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <ReportBackBar to="/lab/neutralisation" />
        <ReportSwitch />
        <div className="py-12 text-center">
          <p className="text-lg text-ink-soft">{t('hn.rep.empty')}</p>
          <Link to="/lab/neutralisation" className="mt-6 inline-block rounded-full bg-ink px-5 py-2.5 font-semibold text-white">
            {t('sl.rep.goToLab')}
          </Link>
        </div>
      </div>
    )
  }

  const done = MISSIONS.filter((m) => missions[m])
  const good = d.recorded.filter(validRun)
  // worked example from the student's first trustworthy run
  const ex = good[0]
  const exInit = ex ? ((ex.initAcid as number) + (ex.initAlkali as number)) / 2 : 0
  const exTheta = ex ? (ex.recorded as number) - exInit : 0
  const exV = ex ? ex.vAcid + ex.vAlkali : 0
  const exN = ex ? molesWater(ex.vAcid, ex.vAlkali) : 0

  const personal: string[] = []
  for (const b of d.bars)
    if (b.measured != null) personal.push(fill(t('hn.disc.pair'), { pair: t(`hn.pair.${b.pair}`), m: b.measured.toFixed(1), th: b.theory }))
  if (prediction) personal.push(fill(t('hn.disc.pred'), { p: t(`hn.predict.${prediction}`).toLowerCase() }) + ' ' + t(prediction === 'less' ? 'hn.disc.predRight' : 'hn.disc.predWrong'))
  const ss = good.filter((r) => pairOf(r.acid, r.alkali) === 'ss')
  const small = ss.find((r) => r.vAcid + r.vAlkali === 100)
  const big = ss.find((r) => r.vAcid + r.vAlkali === 200)
  if (small && big) {
    const th = (r: typeof small) => (r.recorded as number) - ((r.initAcid as number) + (r.initAlkali as number)) / 2
    personal.push(
      fill(t('hn.disc.heatTemp'), {
        t1: th(small).toFixed(1),
        t2: th(big).toFixed(1),
        q1: (heatQ(th(small), 100) / 1000).toFixed(2),
        q2: (heatQ(th(big), 200) / 1000).toFixed(2),
      }),
    )
  }
  const cupsUsed = new Set(d.recorded.map((r) => r.cup))
  if (cupsUsed.size > 1) personal.push(t('hn.disc.cups'))
  if (d.recorded.some((r) => r.issues.length > 0)) personal.push(t('hn.disc.flagged'))

  const conclusion = done.length === MISSIONS.length ? t('hn.conc.all') : fill(t('hn.conc.some'), { n: done.length, total: MISSIONS.length })

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 print:max-w-none print:p-0">
      <ReportBackBar to="/lab/neutralisation" />
      <ReportSwitch />
      <ReportActions name={name} labTitle={t('exp.neutralisation.title')} articleRef={articleRef} note={C.template} printBlocked={C.printBlocked} />

      <article ref={articleRef} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-line md:p-10 print:rounded-none print:shadow-none print:ring-0">
        <header>
          <div className="text-sm font-semibold text-gold">{t('subject.chemistry')} · MakmalMaya</div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">{t('hn.rep.title')}</h1>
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
            [t('rr.perf.runs'), String(d.recorded.length)],
            [t('el.perf.missions'), `${done.length} / ${MISSIONS.length}`],
            [t('hn.perf.pred'), prediction ? t(`hn.predict.${prediction}`) : '—'],
            [t('perf.safety'), `${d.score} / 100`],
            [t('perf.mistakes'), String(d.mistakes.length)],
          ]}
        />

        <div className="mt-2">
          <Section n={1} title={t('sl.rep.aim')}>
            {t('hn.aim')}
          </Section>
          <Section n={2} title={t('el.rep.hyp')}>
            {t('hn.rep.hyp')}
          </Section>
          <Section n={3} title={t('rr.rep.vars')}>
            <p>
              <span className="font-semibold">{t('rr.rep.manip')}:</span> {t('hn.rep.manip')}
            </p>
            <p>
              <span className="font-semibold">{t('rr.rep.resp')}:</span> {t('hn.rep.resp')}
            </p>
            <p>
              <span className="font-semibold">{t('rr.rep.fixed')}:</span> {t('hn.rep.fixed')}
            </p>
          </Section>
          <Section n={4} title={t('sl.rep.materials')}>
            {t('hn.rep.materials')}
          </Section>
          <Section n={5} title={t('el.rep.results')}>
            <ResultsTable runs={d.recorded} />
            <div className="mt-4 max-w-md">
              <p className="text-sm font-semibold">{t('hn.chart')}</p>
              <DhBars bars={d.bars} />
            </div>
          </Section>
          {ex && (
            <Section n={6} title={t('hn.rep.calc')}>
              <p className="text-sm text-ink-soft">{fill(t('hn.rep.calcFor'), { n: d.recorded.indexOf(ex) + 1, pair: t(`hn.pair.${pairOf(ex.acid, ex.alkali)}`) })}</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 font-mono text-sm">
                <li>
                  θ = {(ex.recorded as number).toFixed(1)} − {exInit.toFixed(2)} = {exTheta.toFixed(2)} °C
                </li>
                <li>
                  Q = m c θ = {exV} × 4.2 × {exTheta.toFixed(2)} = {heatQ(exTheta, exV).toFixed(0)} J
                </li>
                <li>
                  n(H₂O) = 2.0 × {Math.min(ex.vAcid, ex.vAlkali)} ÷ 1000 = {exN.toFixed(3)} mol
                </li>
                <li>
                  ΔH = − {heatQ(exTheta, exV).toFixed(0)} ÷ {exN.toFixed(3)} = {(-(heatQ(exTheta, exV) / exN) / 1000).toFixed(1)} kJ mol⁻¹
                </li>
              </ol>
            </Section>
          )}
          <Section n={7} title={t('sl.rep.discussion')}>
            {personal.length > 0 && (
              <ul className="mb-3 list-disc space-y-1 pl-5">
                {personal.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            )}
            <ul className="list-disc space-y-1 pl-5 text-ink-soft">
              {['1', '2', '3', '4'].map((k) => (
                <li key={k}>{t(`hn.theory${k}`)}</li>
              ))}
            </ul>
          </Section>
          <Section n={8} title={t('sl.rep.errors')}>
            {d.mistakes.length === 0 ? (
              <p>{t('hn.dx.clean')}</p>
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
          <Section n={9} title={t('sl.rep.precautions')}>
            <ul className="list-disc space-y-1 pl-5">
              {['1', '2', '3', '4'].map((k) => (
                <li key={k}>{t(`hn.prec${k}`)}</li>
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
