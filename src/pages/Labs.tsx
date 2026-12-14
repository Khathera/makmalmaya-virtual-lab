import { useState } from 'react'
import ExperimentCardView from '../components/ExperimentCardView'
import { EXPERIMENTS, SUBJECTS, type Subject } from '../config/app'
import { useT } from '../i18n/useLang'

const SUBJECT_EMOJI: Record<Subject, string> = { chemistry: '🧪', physics: '⚛️', biology: '🦠' }

export default function Labs() {
  const t = useT()
  const [subject, setSubject] = useState<Subject | 'all'>('all')
  const shown = SUBJECTS.filter((s) => subject === 'all' || s === subject)

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-14">
      <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-ink-soft ring-1 ring-line">
        <span className="h-2 w-2 rounded-full bg-gold" />
        {t('labs.label')}
      </span>
      <h1 className="mt-4 text-4xl font-bold tracking-tight text-ink md:text-5xl">{t('labs.title')}</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-soft">{t('labs.intro')}</p>

      {/* Subject filter */}
      <div className="mt-8 flex flex-wrap gap-2" role="tablist">
        {(['all', ...SUBJECTS] as const).map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={subject === s}
            onClick={() => setSubject(s)}
            className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-line ${
              subject === s ? 'bg-ink text-white' : 'bg-white text-ink hover:bg-paper-2'
            }`}
          >
            {s === 'all' ? `${t('labs.all')}` : `${SUBJECT_EMOJI[s]} ${t(`subject.${s}`)}`}
          </button>
        ))}
      </div>

      {shown.map((s) => {
        const list = EXPERIMENTS.filter((e) => e.subject === s)
        return (
          <section key={s} className="mt-10">
            <div className="flex items-baseline gap-3 border-b border-line pb-2">
              <h2 className="text-2xl font-bold text-ink">
                {SUBJECT_EMOJI[s]} {t(`subject.${s}`)}
              </h2>
              <span className="font-pen text-xl text-ink-soft">
                {t('labs.count').replace('{n}', String(list.length))}
              </span>
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {list.map((exp) => (
                <ExperimentCardView key={exp.id} exp={exp} />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
