import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ReportSwitch from '../components/ReportSwitch'
import { PerformanceBox, ReportBackBar, REPORT_NAME_ID, ReportActions } from '../components/ReportParts'
import { RealLife, ResultsTable, SeriesBars } from '../components/cell/CellPanels'
import { useLangStore, useT } from '../i18n/useLang'
import { halfEquations, MISSIONS } from '../sim/cell'
import { diagnoseCell } from '../sim/cellDiagnosis'
import { REPORT } from '../sim/reportContent'
import { useCell } from '../store/cell'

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

export default function CellReport() {
  const t = useT()
  const lang = useLangStore((s) => s.lang)
  const C = REPORT[lang]
  const runs = useCell((s) => s.runs)
  const mistakes = useCell((s) => s.mistakes)
  const missions = useCell((s) => s.missions)
  const startedAt = useCell((s) => s.startedAt)
  const [name, setName] = useState('')
  const [klass, setKlass] = useState('')
  const articleRef = useRef<HTMLElement>(null)
  const d = useMemo(() => diagnoseCell(runs, mistakes), [runs, mistakes])

  if (runs.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <ReportBackBar to="/lab/voltaic-cell" />
        <ReportSwitch />
        <div className="py-12 text-center">
          <p className="text-lg text-ink-soft">{t('cl.rep.empty')}</p>
          <Link to="/lab/voltaic-cell" className="mt-6 inline-block rounded-full bg-ink px-5 py-2.5 font-semibold text-white">
            {t('sl.rep.goToLab')}
          </Link>
        </div>
      </div>
    )
  }

  const done = MISSIONS.filter((m) => missions[m])
  const best = d.good.slice().sort((a, b) => b.volts - a.volts)[0]
  const ex = d.good.find((r) => r.minus === 'Zn' && r.plus === 'Cu') ?? d.good[0]
  const eq = ex ? halfEquations(ex.minus, ex.plus) : null

  const personal: string[] = []
  const daniell = d.good.find((r) => r.minus === 'Zn' && r.plus === 'Cu')
  if (daniell) personal.push(fill(t('cl.disc.daniell'), { v: daniell.volts.toFixed(2) }))
  if (d.ranking.length >= 2) personal.push(fill(t('cl.disc.rank'), { list: [...d.ranking, 'Cu'].join(' > ') }))
  if (missions.led) personal.push(t('cl.disc.led'))
  if (missions.flat) personal.push(t('cl.disc.flat'))
  if (runs.some((r) => r.issues.some((m) => m !== 'clNoGoggles'))) personal.push(t('cl.disc.flagged'))

  const conclusion = done.length === MISSIONS.length ? t('cl.conc.all') : fill(t('cl.conc.some'), { n: done.length, total: MISSIONS.length })

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 print:max-w-none print:p-0">
      <ReportBackBar to="/lab/voltaic-cell" />
      <ReportSwitch />
      <ReportActions name={name} labTitle={t('exp.voltaic-cell.title')} articleRef={articleRef} note={C.template} printBlocked={C.printBlocked} />

      <article ref={articleRef} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-line md:p-10 print:rounded-none print:shadow-none print:ring-0">
        <header>
          <div className="text-sm font-semibold text-gold">{t('subject.chemistry')} · MakmalMaya</div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">{t('cl.rep.title')}</h1>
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
            [t('cl.perf.runs'), String(runs.length)],
            [t('el.perf.missions'), `${done.length} / ${MISSIONS.length}`],
            [t('cl.perf.best'), best ? `${best.minus} | ${best.plus} · ${best.volts.toFixed(2)} V` : '—'],
            [t('perf.safety'), `${d.score} / 100`],
            [t('perf.mistakes'), String(d.mistakes.length)],
          ]}
        />

        <div className="mt-2">
          <Section n={1} title={t('sl.rep.aim')}>
            {t('cl.aim')}
          </Section>
          <Section n={2} title={t('el.rep.hyp')}>
            {t('cl.rep.hyp')}
          </Section>
          <Section n={3} title={t('rr.rep.vars')}>
            <p>
              <span className="font-semibold">{t('rr.rep.manip')}:</span> {t('cl.rep.manip')}
            </p>
            <p>
              <span className="font-semibold">{t('rr.rep.resp')}:</span> {t('cl.rep.resp')}
            </p>
            <p>
              <span className="font-semibold">{t('rr.rep.fixed')}:</span> {t('cl.rep.fixed')}
            </p>
          </Section>
          <Section n={4} title={t('sl.rep.materials')}>
            {t('cl.rep.materials')}
          </Section>
          <Section n={5} title={t('el.rep.results')}>
            <ResultsTable runs={runs} />
            {d.bars.some((b) => b.measured != null) && (
              <div className="mt-4 max-w-md">
                <p className="text-sm font-semibold">{t('cl.chart')}</p>
                <p className="text-xs text-ink-soft">{t('cl.chartKey')}</p>
                <SeriesBars bars={d.bars} />
              </div>
            )}
          </Section>
          {eq && ex && (
            <Section n={6} title={t('cl.rep.eq')}>
              <p className="text-sm text-ink-soft">{fill(t('cl.rep.eqFor'), { pair: `${ex.minus} | ${ex.plus}` })}</p>
              <ul className="mt-2 space-y-1 font-mono text-sm">
                <li>
                  (−) {eq.neg}: {eq.anode}
                </li>
                <li>
                  (+) {eq.pos}: {eq.cathode}
                </li>
                <li>{eq.overall}</li>
              </ul>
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
                <li key={k}>{t(`cl.theory${k}`)}</li>
              ))}
            </ul>
          </Section>
          <Section n={8} title={t('sl.rep.errors')}>
            {d.mistakes.length === 0 ? (
              <p>{t('cl.dx.clean')}</p>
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
                <li key={k}>{t(`cl.prec${k}`)}</li>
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
