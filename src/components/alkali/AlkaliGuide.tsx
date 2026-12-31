import { useEffect, useRef, type ReactNode } from 'react'
import StepGuide from '../StepGuide'
import { useT } from '../../i18n/useLang'
import { useAlkali } from '../../store/alkali'

export const AK_STEPS = ['goggles', 'water', 'pick', 'takeOut', 'cut', 'dry', 'drop', 'litmus'] as const
export type AkStep = (typeof AK_STEPS)[number]

/** Which steps are done (goggles can be skipped, but the guide still asks). */
export function useAkDone(): boolean[] {
  const goggles = useAlkali((s) => s.goggles)
  const volumeL = useAlkali((s) => s.volumeL)
  const stage = useAlkali((s) => s.stage)
  const litmusDone = useAlkali((s) => stage === 'dropped' && !!s.trials.at(-1)?.litmus)
  const order = ['none', 'inBottle', 'onTile', 'cut', 'dried', 'dropped']
  const at = order.indexOf(stage)
  return [goggles, volumeL > 0, at >= 1, at >= 2, at >= 3, at >= 4, at >= 5, litmusDone]
}

const AK_ICON: Record<AkStep, string> = { goggles: '🥽', water: '💧', pick: '🧴', takeOut: '🥢', cut: '🔪', dry: '📄', drop: '💦', litmus: '🟥' }

/** The alkali-metals Guide for children: one short step at a time. */
export function AlkaliStepGuide({ more }: { more: ReactNode }) {
  const t = useT()
  const done = useAkDone()
  const reacting = useAlkali((s) => s.reacting)
  const trials = useAlkali((s) => s.trials)
  const tested = new Set(trials.filter((x) => x.result).map((x) => x.metal)).size
  const steps = AK_STEPS.map((k, i) => ({ key: k, icon: AK_ICON[k], text: t(`g.ak.${k}`), done: done[i] }))
  return (
    <StepGuide steps={steps} doneText={tested >= 3 ? t('g.ak.allDone') : t('g.ak.next')} more={more}>
      {reacting && <p className="rounded-2xl bg-butter/50 px-4 py-3 text-base font-semibold text-ink">👀 {t('ak.react.watch')}</p>}
    </StepGuide>
  )
}

/** Which guide step comes next (the first one not done yet). Goggles can be skipped, but the guide still asks. */
export function useAkCurrentStep(): number {
  const goggles = useAlkali((s) => s.goggles)
  const volumeL = useAlkali((s) => s.volumeL)
  const stage = useAlkali((s) => s.stage)
  const litmusDone = useAlkali((s) => stage === 'dropped' && !!s.trials.at(-1)?.litmus)
  const order = ['none', 'inBottle', 'onTile', 'cut', 'dried', 'dropped']
  const at = order.indexOf(stage)
  const done = [goggles, volumeL > 0, at >= 1, at >= 2, at >= 3, at >= 4, at >= 5, litmusDone]
  const i = done.findIndex((d) => !d)
  return i === -1 ? AK_STEPS.length : i
}

/** "What to do next" bar. It guides, but every action is done by the student in the panel. */
export default function AlkaliGuide({ compact = false }: { compact?: boolean }) {
  const t = useT()
  const current = useAkCurrentStep()
  const stage = useAlkali((s) => s.stage)
  const trials = useAlkali((s) => s.trials)
  const reacting = useAlkali((s) => s.reacting)
  const goggles = useAlkali((s) => s.goggles)
  const last = trials.at(-1)
  const activeRef = useRef<HTMLLIElement>(null)

  useEffect(() => {
    const li = activeRef.current
    const list = li?.parentElement
    if (li && list) list.scrollTo({ left: li.offsetLeft - 8, behavior: 'smooth' })
  }, [current])

  let tip = current < AK_STEPS.length ? t(`ak.guide.${AK_STEPS[current]}.tip`) : ''
  if (reacting) tip = t('ak.react.watch')
  else if (current >= AK_STEPS.length) {
    const tested = new Set(trials.filter((x) => x.result).map((x) => x.metal)).size
    tip = tested >= 3 ? t('ak.guide.allDone') : t('ak.guide.next')
  }

  return (
    <div className={`rounded-3xl bg-white ring-1 ring-line ${compact ? 'px-3 py-2.5' : 'px-4 py-3 lg:col-span-2'}`}>
      <ol className="relative flex items-center gap-1 overflow-x-auto pb-1" aria-label={t('guide.label')}>
        {AK_STEPS.map((s, i) => {
          // a step the student skipped (e.g. didn't dry the oil) is marked "!", not ✓
          const skipped =
            (s === 'goggles' && !goggles && current > 0) ||
            (s === 'dry' && ((stage === 'dropped' && last && !last.dried) || false))
          const done = !skipped && i < current
          const active = i === current && !reacting
          return (
            <li
              key={s}
              ref={active ? activeRef : undefined}
              className="flex shrink-0 items-center gap-1"
              aria-current={active ? 'step' : undefined}
            >
              <span
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold whitespace-nowrap ${
                  active ? 'bg-ink text-white' : skipped ? 'bg-pink/50 text-ink' : done ? 'bg-mint/40 text-ink' : 'text-ink-soft'
                }`}
              >
                <span
                  className={`grid h-5 w-5 place-items-center rounded-full text-xs ${
                    active
                      ? 'bg-butter text-ink'
                      : skipped
                        ? 'bg-[#c2364d] text-white'
                        : done
                          ? 'bg-[#1f8a5b] text-white'
                          : 'bg-paper-2 text-ink-soft'
                  }`}
                >
                  {skipped ? '!' : done ? '✓' : i + 1}
                </span>
                {t(`ak.guide.${s}`)}
              </span>
              {i < AK_STEPS.length - 1 && (
                <span className="text-ink-soft/60" aria-hidden="true">
                  →
                </span>
              )}
            </li>
          )
        })}
      </ol>
      <p className="mt-1 pl-1 font-pen text-xl leading-snug font-semibold text-ink">→ {tip}</p>
    </div>
  )
}
