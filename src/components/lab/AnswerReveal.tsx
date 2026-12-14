import { SAMPLE } from '../../config/titration'
import { useT } from '../../i18n/useLang'
import { analyseTitration } from '../../sim/titrationAnalysis'
import { useLab } from '../../store/lab'

/**
 * The true answer for this session's unknown NaOH, folded away at the end of the Guide.
 * It only unlocks after one accurate trial, and the report notes that it was opened.
 */
export default function AnswerReveal() {
  const t = useT()
  const results = useLab((s) => s.results)
  const viewed = useLab((s) => s.answerViewed)
  const view = useLab((s) => s.viewAnswer)
  const a = analyseTitration(results)
  const unlocked = results.some((r) => r.n > 0)

  return (
    <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
      <summary className="cursor-pointer text-sm font-semibold text-ink">{t('ans.title')}</summary>
      <div className="mt-3 text-sm leading-relaxed">
        {!unlocked ? (
          <p className="text-ink-soft">{t('ans.locked')}</p>
        ) : !viewed ? (
          <div>
            <p className="text-ink-soft">{t('ans.warn')}</p>
            <button
              onClick={view}
              className="mt-3 min-h-11 rounded-full bg-ink px-5 text-sm font-semibold text-white hover:bg-ink/90"
            >
              {t('ans.show')}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-ink">
              {t('tt.sample')} {SAMPLE.code}: <b>{SAMPLE.concentration.toFixed(3)} mol dm⁻³</b> NaOH
            </p>
            <p className="text-ink">
              {t('ans.trueEnd')}: <b>{a?.trueEnd.toFixed(2)} cm³</b>
            </p>
            {a && (
              <div className="rounded-2xl bg-paper p-3">
                <p className="text-ink">
                  {t('ans.yours')}: <b>{a.Mb.toFixed(3)} mol dm⁻³</b> ({t('ans.fromAvg')} {a.avg.toFixed(2)} cm³)
                </p>
                <p className="mt-1 text-ink">
                  {t('ans.error')}: <b>{a.percentError.toFixed(1)} %</b> · {t(`ans.acc.${a.accuracy}`)}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </details>
  )
}
