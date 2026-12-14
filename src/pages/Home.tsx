import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import { EXPERIMENTS } from '../config/app'
import { useT } from '../i18n/useLang'

// Loaded separately so the text shows instantly, even on slow connections
const HeroGlassware = lazy(() => import('../components/HeroGlassware'))

function Label({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink-soft ring-1 ring-line">
      <span className="h-2 w-2 rounded-full bg-gold" />
      {children}
    </span>
  )
}

const steps = [
  { n: '1', color: 'bg-mint', key: 'home.how.1' },
  { n: '2', color: 'bg-pink', key: 'home.how.2' },
  { n: '3', color: 'bg-butter', key: 'home.how.3' },
]

export default function Home() {
  const t = useT()

  return (
    <div>
      {/* Hero */}
      <section className="mx-auto grid max-w-7xl items-center gap-6 px-4 pt-10 pb-6 md:grid-cols-2 md:px-8 md:pt-16">
        <div>
          <Label>{t('home.kicker')}</Label>
          <h1 className="mt-5 text-5xl leading-[1.02] font-bold tracking-tight text-ink md:text-7xl">
            {t('home.title1')} <span className="accent-word">{t('home.titleAccent')}</span>.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">{t('home.sub')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/lab/titration"
              className="rounded-full bg-ink px-6 py-3 font-semibold text-white shadow hover:bg-ink/90"
            >
              {t('home.cta')}
            </Link>
            <a
              href="#how"
              onClick={(e) => {
                e.preventDefault()
                document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' })
              }}
              className="rounded-full px-6 py-3 font-semibold text-ink ring-2 ring-ink hover:bg-white"
            >
              {t('home.cta2')}
            </a>
          </div>
          <p className="mt-5 text-sm text-ink-soft">{t('home.trust')}</p>
        </div>
        <div className="h-[360px] md:h-[520px]">
          <Suspense fallback={<div className="h-full w-full" />}>
            <HeroGlassware />
          </Suspense>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-14 md:px-8">
        <Label>{t('home.how.label')}</Label>
        <h2 className="mt-4 max-w-2xl text-3xl font-bold tracking-tight text-ink md:text-4xl">
          {t('home.how.title')}
        </h2>
        <div className="grid-paper mt-8 grid gap-4 rounded-3xl p-4 ring-1 ring-line md:grid-cols-3 md:p-6">
          {steps.map((s) => (
            <div key={s.key} className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-line">
              <div className={`grid h-11 w-11 place-items-center rounded-full ${s.color} text-lg font-bold text-ink`}>
                {s.n}
              </div>
              <h3 className="mt-4 text-xl font-bold text-ink">{t(`${s.key}.title`)}</h3>
              <p className="mt-2 leading-relaxed text-ink-soft">{t(`${s.key}.body`)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Experiments */}
      <section className="mx-auto max-w-7xl px-4 py-14 md:px-8">
        <Label>{t('home.experiments.label')}</Label>
        <h2 className="mt-4 text-3xl font-bold tracking-tight text-ink md:text-4xl">{t('home.experiments.title')}</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {EXPERIMENTS.map((exp) => (
            <div
              key={exp.id}
              className={`flex flex-col justify-between gap-6 rounded-3xl p-6 ring-1 ring-line ${
                exp.available ? 'bg-white shadow-sm' : 'bg-paper-2/60'
              }`}
            >
              <div>
                <div className="text-sm font-semibold text-gold">
                  {t(`subject.${exp.subject}`)} · {t('home.form')} {exp.form}
                </div>
                <h3 className="mt-1 text-2xl font-bold text-ink">{t(`exp.${exp.id}.title`)}</h3>
                <p className="mt-2 text-ink-soft">{t(`exp.${exp.id}.desc`)}</p>
              </div>
              {exp.available ? (
                <Link
                  to={`/lab/${exp.id}`}
                  className="self-start rounded-full bg-ink px-5 py-2.5 font-semibold text-white hover:bg-ink/90"
                >
                  {t('home.start')} →
                </Link>
              ) : (
                <span className="self-start rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink-soft ring-1 ring-line">
                  {t('home.comingSoon')}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Teachers */}
      <section className="mx-auto max-w-7xl px-4 pt-4 pb-16 md:px-8">
        <div className="rounded-3xl bg-ink p-8 text-white md:p-12">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/80">
            <span className="h-2 w-2 rounded-full bg-butter" />
            {t('home.teachers.label')}
          </span>
          <h2 className="mt-4 max-w-2xl text-3xl font-bold tracking-tight md:text-4xl">{t('home.teachers.title')}</h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-white/80">{t('home.teachers.body')}</p>
        </div>
      </section>
    </div>
  )
}
