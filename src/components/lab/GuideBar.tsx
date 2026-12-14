import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useT } from '../../i18n/useLang'
import { concordance } from '../../sim/diagnosis'
import { useLab } from '../../store/lab'

const STEPS = ['prep', 'initial', 'titrate', 'final', 'repeat'] as const

/** "What to do next" bar: shows the real titration order and highlights the current step. */
export default function GuideBar({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const prep = useLab((s) => s.prep)
  const initial = useLab((s) => s.initial)
  const final = useLab((s) => s.final)
  const flow = useLab((s) => s.flow)
  const reading = useLab((s) => s.reading)
  const results = useLab((s) => s.results)

  const current =
    prep !== 'ready' ? 0 : !initial ? 1 : !final && (flow !== 'closed' || reading === 0) ? 2 : !final ? 3 : 4
  const step = STEPS[current]
  const activeRef = useRef<HTMLLIElement>(null)
  useEffect(() => {
    // keep the current step visible when the bar scrolls sideways on phones
    const li = activeRef.current
    const list = li?.parentElement
    if (li && list) list.scrollTo({ left: li.offsetLeft - 8, behavior: 'smooth' })
  }, [current])
  const conc = concordance(results)

  let tip = t(`guide.${step}.tip`)
  if (step === 'titrate' && flow === 'closed' && reading === 0) tip = t('guide.titrate.start')
  if (step === 'repeat') tip = conc.concordant ? t('guide.repeat.done') : t('guide.repeat.tip')

  return (
    <div className={`rounded-3xl bg-white ring-1 ring-line ${compact ? 'px-3 py-2.5' : 'px-4 py-3 lg:col-span-2'}`}>
      <ol className="relative flex items-center gap-1 overflow-x-auto pb-1" aria-label={t('guide.label')}>
        {STEPS.map((s, i) => {
          const done = i < current || (i === 4 && conc.concordant)
          const active = i === current
          return (
            <li
              key={s}
              ref={active ? activeRef : undefined}
              className="flex shrink-0 items-center gap-1"
              aria-current={active ? 'step' : undefined}
            >
              <span
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
                  active ? 'bg-ink text-white' : done ? 'bg-mint/40 text-ink' : 'text-ink-soft'
                }`}
              >
                <span
                  className={`grid h-5 w-5 place-items-center rounded-full text-xs ${
                    active ? 'bg-butter text-ink' : done ? 'bg-[#1f8a5b] text-white' : 'bg-paper-2 text-ink-soft'
                  }`}
                >
                  {done ? '✓' : i + 1}
                </span>
                {t(`guide.${s}`)}
              </span>
              {i < STEPS.length - 1 && <span className="text-ink-soft/60" aria-hidden="true">→</span>}
            </li>
          )
        })}
      </ol>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-1">
        <p className="font-pen text-xl leading-snug font-semibold text-[#24408e]">→ {tip}</p>
        {step === 'repeat' && conc.concordant && (
          <Link to="/report" className="rounded-full bg-gold px-3 py-1 text-sm font-semibold text-white hover:bg-gold/90">
            {t('read.viewReport')} →
          </Link>
        )}
      </div>
    </div>
  )
}
