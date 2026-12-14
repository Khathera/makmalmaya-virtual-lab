import { Link } from 'react-router-dom'
import { EXPERIMENTS } from '../config/app'
import { useT } from '../i18n/useLang'

const features = [
  { key: 'home.feature1', emoji: '⚠️' },
  { key: 'home.feature2', emoji: '🩺' },
  { key: 'home.feature3', emoji: '📄' },
]

export default function Home() {
  const t = useT()

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <section className="grid items-center gap-8 md:grid-cols-2">
        <div>
          <h1 className="text-3xl font-extrabold leading-tight text-slate-900 md:text-4xl">
            {t('home.tagline')}
          </h1>
          <p className="mt-4 text-slate-600">{t('home.sub')}</p>
          <Link
            to="/lab/titration"
            className="mt-6 inline-block rounded-xl bg-lab-600 px-5 py-3 font-semibold text-white shadow hover:bg-lab-700"
          >
            {t('home.cta')} →
          </Link>
        </div>
        <div className="rounded-2xl bg-gradient-to-br from-lab-100 to-pink-100 p-8 text-center shadow-inner">
          <div className="text-7xl">🧪</div>
          <div className="mt-3 text-sm font-medium text-lab-700">HCl + NaOH → NaCl + H₂O</div>
        </div>
      </section>

      <section className="mt-12 grid gap-4 md:grid-cols-3">
        {features.map((f) => (
          <div key={f.key} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="text-2xl">{f.emoji}</div>
            <h3 className="mt-2 font-semibold text-slate-900">{t(`${f.key}.title`)}</h3>
            <p className="mt-1 text-sm text-slate-600">{t(`${f.key}.body`)}</p>
          </div>
        ))}
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-bold text-slate-900">{t('home.experiments')}</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {EXPERIMENTS.map((exp) => (
            <div
              key={exp.id}
              className={`flex items-start justify-between rounded-xl border bg-white p-5 shadow-sm ${
                exp.available ? 'border-lab-500/40' : 'border-slate-200 opacity-70'
              }`}
            >
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-lab-600">
                  {t(`subject.${exp.subject}`)} • {t('home.form')} {exp.form}
                </div>
                <h3 className="mt-1 text-lg font-semibold text-slate-900">{t(`exp.${exp.id}.title`)}</h3>
                <p className="mt-1 text-sm text-slate-600">{t(`exp.${exp.id}.desc`)}</p>
              </div>
              {exp.available ? (
                <Link
                  to={`/lab/${exp.id}`}
                  className="shrink-0 rounded-lg bg-lab-600 px-4 py-2 text-sm font-semibold text-white hover:bg-lab-700"
                >
                  {t('home.start')}
                </Link>
              ) : (
                <span className="shrink-0 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-500">
                  {t('home.comingSoon')}
                </span>
              )}
            </div>
          ))}
        </div>
      </section>

      <p className="mt-12 text-center text-sm text-slate-500">{t('home.footer')}</p>
    </div>
  )
}
