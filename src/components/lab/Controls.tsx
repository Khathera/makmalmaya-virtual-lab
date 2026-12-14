import { useT } from '../../i18n/useLang'
import { flaskColor, phAfter, pinkness, type Flow } from '../../sim/titration'
import { apparentVolume } from '../../sim/errors'
import { useLab } from '../../store/lab'

const FLOWS: { id: Flow; key: string; icon: string }[] = [
  { id: 'closed', key: 'ctl.flow.closed', icon: '■' },
  { id: 'drop', key: 'ctl.flow.drop', icon: '•' },
  { id: 'slow', key: 'ctl.flow.slow', icon: '••' },
  { id: 'fast', key: 'ctl.flow.fast', icon: '•••' },
]

function PrepCard() {
  const t = useT()
  const prep = useLab((s) => s.prep)
  const alkaliFill = useLab((s) => s.alkaliFill)
  const addAlkali = useLab((s) => s.addAlkali)
  const addIndicator = useLab((s) => s.addIndicator)
  const alkaliDone = prep !== 'empty' && alkaliFill >= 1

  const steps = [
    {
      n: 1,
      text: t('prep.step1'),
      action: t('prep.step1.btn'),
      done: prep !== 'empty',
      busy: prep === 'alkali' && alkaliFill < 1,
      enabled: prep === 'empty',
      onClick: addAlkali,
    },
    {
      n: 2,
      text: t('prep.step2'),
      action: t('prep.step2.btn'),
      done: prep === 'ready',
      busy: false,
      enabled: alkaliDone && prep === 'alkali',
      onClick: addIndicator,
    },
  ]

  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
      <h2 className="font-bold text-ink">{t('prep.title')}</h2>
      <p className="mt-1 text-sm text-ink-soft">{t('prep.sub')}</p>
      <ol className="mt-4 space-y-3">
        {steps.map((st) => (
          <li key={st.n} className={`rounded-2xl p-3 ring-1 ${st.done ? 'bg-mint/30 ring-mint' : 'bg-paper ring-line'}`}>
            <div className="flex items-start gap-3">
              <span className="font-pen text-2xl leading-none font-bold text-gold">{st.done ? '✓' : st.n}</span>
              <p className="text-sm text-ink">{st.text}</p>
            </div>
            {!st.done && (
              <button
                onClick={st.onClick}
                disabled={!st.enabled}
                className="mt-3 min-h-11 w-full rounded-full bg-ink px-4 text-sm font-semibold text-white enabled:hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-35"
              >
                {st.busy ? t('prep.filling') : st.action}
              </button>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function Controls() {
  const prep = useLab((s) => s.prep)
  if (prep !== 'ready') return <PrepCard />
  return <TapControls />
}

function TapControls() {
  const t = useT()
  const initial = useLab((s) => s.initial)
  const final = useLab((s) => s.final)
  const locked = !initial || !!final
  const flow = useLab((s) => s.flow)
  const setFlow = useLab((s) => s.setFlow)
  const swirl = useLab((s) => s.swirl)
  const resetTrial = useLab((s) => s.resetTrial)
  const reading = useLab((s) => s.reading)
  const unmixed = useLab((s) => s.addedSinceSwirl)
  const pH = phAfter(apparentVolume(reading, unmixed))
  const color = flaskColor(pinkness(pH))

  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-ink">{t('ctl.tap')}</h2>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            flow === 'closed' ? 'bg-paper-2 text-ink-soft' : 'bg-butter text-ink'
          }`}
        >
          {flow === 'closed' ? t('ctl.state.closed') : t('ctl.state.open')}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-1.5 rounded-2xl bg-paper p-1.5" role="radiogroup" aria-label={t('ctl.tap')}>
        {FLOWS.map((f) => (
          <button
            key={f.id}
            role="radio"
            aria-checked={flow === f.id}
            onClick={() => setFlow(f.id)}
            disabled={locked}
            className={`flex disabled:cursor-not-allowed disabled:opacity-40 min-h-12 flex-col items-center justify-center rounded-xl px-1 py-2 text-xs font-semibold transition ${
              flow === f.id ? 'bg-ink text-white shadow' : 'text-ink hover:bg-white'
            }`}
          >
            <span className="text-base leading-none tracking-tighter">{f.icon}</span>
            <span className="mt-1 leading-tight">{t(f.key)}</span>
          </button>
        ))}
      </div>

      {locked && (
        <p className="mt-2 text-xs text-ink-soft">{!initial ? t('ctl.lockedInitial') : t('ctl.lockedDone')}</p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          onClick={swirl}
          className="min-h-11 rounded-full bg-pink/60 px-4 font-semibold text-ink ring-1 ring-pink hover:bg-pink"
        >
          ↻ {t('ctl.swirl')}
        </button>
        <button
          onClick={resetTrial}
          className="min-h-11 rounded-full bg-white px-4 font-semibold text-ink ring-1 ring-line hover:bg-paper"
        >
          {t('ctl.reset')}
        </button>
      </div>

      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-paper p-3">
        <span className="h-9 w-9 shrink-0 rounded-full ring-2 ring-white" style={{ background: color }} aria-hidden="true" />
        <div className="text-sm">
          <div className="font-semibold text-ink">{t('ctl.colour')}</div>
          <div className="text-ink-soft">
            {pinkness(pH) > 0.6 ? t('ctl.colour.pink') : pinkness(pH) > 0.05 ? t('ctl.colour.pale') : t('ctl.colour.clear')}
          </div>
        </div>
      </div>
    </div>
  )
}
