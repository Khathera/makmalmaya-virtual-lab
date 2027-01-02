import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ReportSwitch from '../components/ReportSwitch'
import { PerformanceBox, ReportBackBar, REPORT_NAME_ID, ReportActions } from '../components/ReportParts'
import { MysteryLogTable, RaRealLife, RaResults, SHIELD_ICON } from '../components/radio/RadioPanels'
import { useLangStore, useT } from '../i18n/useLang'
import { HALF_LIFE, RA_MISSIONS, RAYS, STOPPED_BY } from '../sim/radio'
import { diagnoseRadio } from '../sim/radioDiagnosis'
import { REPORT } from '../sim/reportContent'
import { useRadio } from '../store/radio'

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

export default function RadioReport() {
  const t = useT()
  const lang = useLangStore((s) => s.lang)
  const C = REPORT[lang]
  const runs = useRadio((s) => s.runs)
  const mistakes = useRadio((s) => s.mistakes)
  const missions = useRadio((s) => s.missions)
  const startedAt = useRadio((s) => s.startedAt)
  const background = useRadio((s) => s.background)
  const mystery = useRadio((s) => s.mystery)
  const guess = useRadio((s) => s.guess)
  const [name, setName] = useState('')
  const [klass, setKlass] = useState('')
  const articleRef = useRef<HTMLElement>(null)
  const d = useMemo(() => diagnoseRadio(runs, mistakes), [runs, mistakes])

  if (runs.length === 0 && background === null) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <ReportBackBar to="/lab/radioactivity" />
        <ReportSwitch />
        <div className="py-12 text-center">
          <p className="text-lg text-ink-soft">{t('ra.rep.empty')}</p>
          <Link to="/lab/radioactivity" className="mt-6 inline-block rounded-full bg-ink px-5 py-2.5 font-semibold text-white">
            {t('sl.rep.goToLab')}
          </Link>
        </div>
      </div>
    )
  }

  const done = RA_MISSIONS.filter((m) => missions[m])
  const personal: string[] = []
  if (background !== null) personal.push(fill(t('ra.disc.bg'), { b: background }))
  for (const r of RAYS) if (missions[r]) personal.push(fill(t(`ra.disc.${r}`), { s: t(`ra.shield.${STOPPED_BY[r]}`).toLowerCase() }))
  if (missions.mystery) personal.push(fill(t('ra.disc.mystery'), { i: t(`ra.iso.${mystery.iso}`), h: HALF_LIFE[mystery.iso] }))
  const right = RAYS.filter((r) => guess[r] === STOPPED_BY[r]).length
  if (useRadio.getState().guessDone) personal.push(fill(t('ra.disc.guess'), { n: right }))

  const conclusion = done.length === RA_MISSIONS.length ? t('ra.conc.all') : fill(t('ra.conc.some'), { n: done.length, total: RA_MISSIONS.length })

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 print:max-w-none print:p-0">
      <ReportBackBar to="/lab/radioactivity" />
      <ReportSwitch />
      <ReportActions name={name} labTitle={t('exp.radioactivity.title')} articleRef={articleRef} note={C.template} printBlocked={C.printBlocked} />

      <article ref={articleRef} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-line md:p-10 print:rounded-none print:shadow-none print:ring-0">
        <header>
          <div className="text-sm font-semibold text-gold">{t('subject.physics')} · MakmalMaya</div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-ink">{t('ra.rep.title')}</h1>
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
            [t('el.perf.missions'), `${done.length} / ${RA_MISSIONS.length}`],
            [t('ra.perf.bg'), background === null ? '—' : String(background)],
            [t('pd.perf.score'), `${d.score} / 100`],
            [t('perf.mistakes'), String(d.mistakes.length)],
          ]}
        />

        <div className="mt-2">
          <Section n={1} title={t('sl.rep.aim')}>
            {t('ra.aim')}
          </Section>
          <Section n={2} title={t('el.rep.hyp')}>
            {t('ra.rep.hyp')}
          </Section>
          <Section n={3} title={t('rr.rep.vars')}>
            <p>
              <span className="font-semibold">{t('rr.rep.manip')}:</span> {t('ra.rep.manip')}
            </p>
            <p>
              <span className="font-semibold">{t('rr.rep.resp')}:</span> {t('ra.rep.resp')}
            </p>
            <p>
              <span className="font-semibold">{t('rr.rep.fixed')}:</span> {t('ra.rep.fixed')}
            </p>
          </Section>
          <Section n={4} title={t('sl.rep.materials')}>
            {t('ra.rep.materials')}
          </Section>
          <Section n={5} title={t('el.rep.results')}>
            <p className="mb-2 text-sm">{background === null ? t('ra.nb.noBg') : t('ra.hud.bg').replace('{v}', String(background))}</p>
            <RaResults runs={runs} />
            {mystery.logs.length > 0 && (
              <div className="mt-4 max-w-sm">
                <p className="text-sm font-semibold">{t('ra.rep.halfTable')}</p>
                <MysteryLogTable />
              </div>
            )}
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
              {['1', '2', '3'].map((k) => (
                <li key={k}>{t(`ra.theory${k}`)}</li>
              ))}
            </ul>
            <p className="mt-3 text-sm">
              {RAYS.map((r) => (
                <span key={r} className="mr-3">
                  {t(`ra.ray.${r}`)}: {SHIELD_ICON[STOPPED_BY[r]]}
                </span>
              ))}
            </p>
          </Section>
          <Section n={7} title={t('sl.rep.errors')}>
            {d.mistakes.length === 0 ? (
              <p>{t('ra.dx.clean')}</p>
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
          <Section n={8} title={t('sl.rep.precautions')}>
            <ul className="list-disc space-y-1 pl-5">
              {['1', '2', '3', '4'].map((k) => (
                <li key={k}>{t(`ra.prec${k}`)}</li>
              ))}
            </ul>
          </Section>
          <Section n={9} title={t('sl.rep.conclusion')}>
            <p>{conclusion}</p>
          </Section>
          <div className="break-inside-avoid border-t border-line pt-5">
            <RaRealLife />
          </div>
        </div>
        <footer className="mt-4 border-t border-line pt-4 text-xs text-ink-soft">{C.template}</footer>
      </article>
    </div>
  )
}
