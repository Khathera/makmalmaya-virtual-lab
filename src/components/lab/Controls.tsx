import { useT } from '../../i18n/useLang'
import { flaskColor, phAfter, pinkness, type Flow } from '../../sim/titration'
import { useLab } from '../../store/lab'

const FLOWS: { id: Flow; key: string; icon: string }[] = [
  { id: 'closed', key: 'ctl.flow.closed', icon: '■' },
  { id: 'drop', key: 'ctl.flow.drop', icon: '•' },
  { id: 'slow', key: 'ctl.flow.slow', icon: '••' },
  { id: 'fast', key: 'ctl.flow.fast', icon: '•••' },
]

export default function Controls() {
  const t = useT()
  const flow = useLab((s) => s.flow)
  const setFlow = useLab((s) => s.setFlow)
  const swirl = useLab((s) => s.swirl)
  const resetTrial = useLab((s) => s.resetTrial)
  const reading = useLab((s) => s.reading)
  const pH = phAfter(reading)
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
            className={`flex min-h-12 flex-col items-center justify-center rounded-xl px-1 py-2 text-xs font-semibold transition ${
              flow === f.id ? 'bg-ink text-white shadow' : 'text-ink hover:bg-white'
            }`}
          >
            <span className="text-base leading-none tracking-tighter">{f.icon}</span>
            <span className="mt-1 leading-tight">{t(f.key)}</span>
          </button>
        ))}
      </div>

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
