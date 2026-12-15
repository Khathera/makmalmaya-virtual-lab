import { Link } from 'react-router-dom'
import { useT } from '../../i18n/useLang'
import { takeReading } from '../../sim/reading'
import { useLab } from '../../store/lab'
import { eyePoint } from './BuretteCloseUp'

/**
 * Record the initial or final reading from where the student's eye is in the burette close-up
 * (above, level with or below the meniscus). Used by the close-up, the 3D burette and the Guide.
 * Returns false if nothing was recorded.
 */
export function recordFromEye(): boolean {
  const s = useLab.getState()
  const canInitial = s.prep === 'ready' && !s.initial
  const canFinal = !!s.initial && !s.final && s.flow === 'closed' && s.reading > 0
  if (!canInitial && !canFinal) return false
  const res = takeReading(s.reading, eyePoint(s.reading, s.eye))
  if (res.status === 'tooFar') {
    s.pushAlert('tooFar')
    return false
  }
  s.recordReading({ value: res.value, trueValue: res.trueValue, eye: res.eye })
  return true
}

/** Record the initial / final burette reading from where the student's "eye" (camera) is. */
export default function ReadingCard() {
  const t = useT()
  const prep = useLab((s) => s.prep)
  const initial = useLab((s) => s.initial)
  const final = useLab((s) => s.final)
  const flow = useLab((s) => s.flow)
  const reading = useLab((s) => s.reading)
  const trialNo = useLab((s) => s.trialNo)
  const showTrue = useLab((s) => s.showTrue)
  const toggleShowTrue = useLab((s) => s.toggleShowTrue)
  const eye = useLab((s) => s.eye)
  const setEye = useLab((s) => s.setEye)

  const trialName = trialNo === 0 ? t('trial.rough') : `${t('trial.trial')} ${trialNo}`
  const canRecordInitial = prep === 'ready' && !initial
  const canRecordFinal = !!initial && !final && flow === 'closed' && reading > 0
  const waitingToPour = !!initial && !final && reading === 0

  const record = () => void recordFromEye()

  let instruction = t('read.prepFirst')
  if (canRecordInitial) instruction = t('read.recordInitial')
  else if (waitingToPour) instruction = t('read.nowTitrate')
  else if (initial && !final && flow !== 'closed') instruction = t('read.closeTap')
  else if (canRecordFinal) instruction = t('read.recordFinal')
  else if (final) instruction = t('read.done')

  const row = (label: string, v: string | null) => (
    <div className="flex items-baseline justify-between border-b border-ink/15 py-1.5">
      <span className="text-sm text-ink-soft">{label}</span>
      <span className="font-hand text-2xl text-[#24408e]">{v ?? '—'}</span>
    </div>
  )

  return (
    <div className="grid-paper rounded-3xl p-5 ring-1 ring-line">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-ink">{t('read.title')}</h2>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-ink ring-1 ring-line">{trialName}</span>
      </div>

      <div className="mt-2">
        {row(t('read.initial'), initial ? `${initial.value.toFixed(2)} cm³` : null)}
        {row(t('read.final'), final ? `${final.value.toFixed(2)} cm³` : null)}
        {row(t('read.used'), final && initial ? `${(final.value - initial.value).toFixed(2)} cm³` : null)}
      </div>

      <p className="mt-3 text-sm leading-snug text-ink">{instruction}</p>

      {(canRecordInitial || canRecordFinal) && (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <button
            onClick={record}
            className="min-h-11 rounded-full bg-ink px-4 text-sm font-semibold text-white hover:bg-ink/90"
          >
            {canRecordInitial ? t('read.btnInitial') : t('read.btnFinal')}
          </button>
          <button
            onClick={() => setEye('level')}
            aria-pressed={eye === 'level'}
            className={`min-h-11 rounded-full px-3 text-sm font-semibold ring-1 ${
              eye === 'level' ? 'bg-mint/50 text-ink ring-mint' : 'bg-white text-ink ring-line hover:bg-paper'
            }`}
            title={t('read.eyeLevelTip')}
          >
            {eye === 'level' ? '✓ ' : ''}
            {t('read.eyeLevel')}
          </button>
        </div>
      )}

      {final && (
        <Link
          to="/report"
          className="mt-3 flex min-h-11 items-center justify-center rounded-full bg-gold px-4 text-sm font-semibold text-white hover:bg-gold/90"
        >
          {t('read.viewReport')} →
        </Link>
      )}

      <button onClick={toggleShowTrue} className="mt-3 text-xs font-semibold text-ink-soft underline underline-offset-2">
        {showTrue ? t('read.hideTrue') : t('read.showTrue')}
      </button>
      {showTrue && <div className="mt-1 text-xs text-ink-soft">{t('read.trueIs')} {reading.toFixed(2)} cm³</div>}
    </div>
  )
}
