import { Link } from 'react-router-dom'
import { type ExperimentCard, isPlayable } from '../config/app'
import { useT } from '../i18n/useLang'

const WHY_DOT: Record<ExperimentCard['why'], string> = {
  noLab: 'bg-sky',
  dangerous: 'bg-pink',
  impossible: 'bg-butter',
  slow: 'bg-mint',
}

export default function ExperimentCardView({ exp }: { exp: ExperimentCard }) {
  const t = useT()
  const playable = isPlayable(exp)
  return (
    <div
      className={`flex flex-col justify-between gap-5 rounded-3xl p-6 ring-1 ring-line ${
        playable ? 'bg-white shadow-sm' : 'bg-paper-2/60'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="text-sm font-semibold text-gold">
            {t(`subject.${exp.subject}`)} · {t('home.form')} {exp.form}
          </div>
          <span className="text-3xl leading-none" aria-hidden>
            {exp.emoji}
          </span>
        </div>
        <h3 className="mt-1 text-2xl font-bold text-ink">{t(`exp.${exp.id}.title`)}</h3>
        <p className="mt-2 text-ink-soft">{t(`exp.${exp.id}.desc`)}</p>
        <p className="mt-3 flex items-center gap-2 text-sm text-ink-soft">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${WHY_DOT[exp.why]}`} />
          {t(`why.${exp.why}`)}
        </p>
      </div>
      {playable ? (
        <div className="flex items-center gap-3">
          <Link
            to={`/lab/${exp.id}`}
            className="rounded-full bg-ink px-5 py-2.5 font-semibold text-white hover:bg-ink/90"
          >
            {t('home.start')} →
          </Link>
          {exp.status === 'building' && (
            <span className="font-pen text-xl text-gold">{t('home.building')}</span>
          )}
        </div>
      ) : (
        <span className="self-start rounded-full bg-white px-4 py-2 text-sm font-semibold text-ink-soft ring-1 ring-line">
          {t('home.comingSoon')}
        </span>
      )}
    </div>
  )
}
