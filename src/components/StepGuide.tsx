import { useEffect, useState, type ReactNode } from 'react'
import { useT } from '../i18n/useLang'

/**
 * The Guide for every lab, made for children: one short step at a time, big and calm.
 * The current step is the first one not done yet; it ticks itself when the student does it.
 * Back / Next let the student look at the other steps. Everything else waits under "More help".
 */

export interface GuideStep {
  key: string
  icon: string
  text: string
  done: boolean
  /** a small extra line under the step (e.g. "30 / 50 cm³") */
  extra?: ReactNode
}

export interface MissionItem {
  key: string
  label: string
  hint?: string
  done: boolean
}

export function MissionList({ items }: { items: MissionItem[] }) {
  const t = useT()
  const [open, setOpen] = useState<string | null>(null)
  const done = items.filter((m) => m.done).length
  return (
    <div className="rounded-3xl bg-white p-4 ring-1 ring-line">
      <div className="flex items-baseline justify-between">
        <h3 className="text-base font-bold text-ink">{t('el.missions')}</h3>
        <span className="text-sm font-semibold text-ink-soft">
          {done} / {items.length}
        </span>
      </div>
      <ul className="mt-2 space-y-1.5">
        {items.map((m, i) => (
          <li key={m.key}>
            <div className="flex items-start gap-2.5">
              <span
                className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                  m.done ? 'bg-[#1f8a5b] text-white' : 'bg-paper-2 text-ink'
                }`}
              >
                {m.done ? '✓' : i + 1}
              </span>
              <span className={`flex-1 text-[15px] leading-snug ${m.done ? 'text-ink-soft line-through decoration-1' : 'text-ink'}`}>{m.label}</span>
              {m.hint && !m.done && (
                <button
                  onClick={() => setOpen(open === m.key ? null : m.key)}
                  aria-expanded={open === m.key}
                  aria-label={t('g.hint')}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-paper text-sm font-bold text-ink-soft ring-1 ring-line hover:bg-paper-2"
                >
                  ?
                </button>
              )}
            </div>
            {open === m.key && m.hint && <p className="mt-1 ml-8 rounded-xl bg-paper p-2.5 text-sm leading-relaxed text-ink">{m.hint}</p>}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function StepGuide({
  steps,
  doneText,
  missions,
  children,
  more,
}: {
  steps: GuideStep[]
  /** shown when every step is done */
  doneText: string
  missions?: MissionItem[]
  /** always-visible extras right under the step (e.g. a Record button) */
  children?: ReactNode
  /** folded away under "More help" */
  more?: ReactNode
}) {
  const t = useT()
  const first = steps.findIndex((s) => !s.done)
  const current = first === -1 ? steps.length : first
  const [view, setView] = useState(current)
  // follow the student: when a step is done, show the next one
  useEffect(() => setView(current), [current])
  const all = current >= steps.length
  const i = Math.min(view, steps.length - 1)
  const step = steps[i]
  const showingDone = all && view >= steps.length

  return (
    <div className="space-y-3">
      <div className="rounded-3xl bg-white p-5 ring-1 ring-line" aria-live="polite">
        {/* progress dots */}
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-ink-soft">
            {showingDone ? t('g.allDone') : t('g.stepOf').replace('{n}', String(i + 1)).replace('{total}', String(steps.length))}
          </p>
          <div className="flex gap-1.5" aria-hidden="true">
            {steps.map((s, k) => (
              <span
                key={s.key}
                className={`h-2.5 w-2.5 rounded-full ${k === i && !showingDone ? 'bg-ink' : s.done ? 'bg-[#1f8a5b]' : 'bg-line'}`}
              />
            ))}
          </div>
        </div>

        {showingDone ? (
          <div className="mt-4 flex items-start gap-4">
            <span className="text-4xl leading-none" aria-hidden="true">
              🎉
            </span>
            <p className="text-lg leading-snug font-semibold text-ink">{doneText}</p>
          </div>
        ) : (
          <div className="mt-4 flex items-start gap-4">
            <span className="text-4xl leading-none" aria-hidden="true">
              {step.icon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-lg leading-snug font-semibold text-ink">{step.text}</p>
              {step.extra && <div className="mt-2">{step.extra}</div>}
              {i !== current && (
                <p className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${step.done ? 'bg-mint/50 text-ink' : 'bg-paper text-ink-soft'}`}>
                  {step.done ? `✓ ${t('g.doneTag')}` : t('g.later')}
                </p>
              )}
            </div>
          </div>
        )}

        <div className="mt-5 flex items-center justify-between gap-2">
          <button
            onClick={() => setView(Math.max(0, Math.min(view, steps.length) - 1))}
            disabled={view <= 0}
            className="min-h-11 rounded-full px-4 text-sm font-semibold text-ink ring-1 ring-line hover:bg-paper disabled:opacity-30"
          >
            ← {t('g.back')}
          </button>
          {view !== current && (
            <button onClick={() => setView(current)} className="text-sm font-semibold text-ink underline-offset-2 hover:underline">
              {t('g.now')}
            </button>
          )}
          <button
            onClick={() => setView(Math.min(all ? steps.length : steps.length - 1, view + 1))}
            disabled={all ? view >= steps.length : view >= steps.length - 1}
            className="min-h-11 rounded-full bg-ink px-4 text-sm font-semibold text-white disabled:opacity-30"
          >
            {t('g.next')} →
          </button>
        </div>
      </div>

      {children}

      {missions && missions.length > 0 && <MissionList items={missions} />}

      {more && (
        <details className="rounded-3xl bg-white px-4 py-3 ring-1 ring-line">
          <summary className="cursor-pointer text-sm font-semibold text-ink-soft">{t('g.more')}</summary>
          <div className="mt-3 space-y-3">{more}</div>
        </details>
      )}
    </div>
  )
}

/** A small progress chip, e.g. "30 / 50 cm³". */
export function Chip({ ok, children }: { ok?: boolean; children: ReactNode }) {
  return (
    <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${ok ? 'bg-mint/60 text-ink' : 'bg-paper text-ink-soft ring-1 ring-line'}`}>
      {ok ? '✓ ' : ''}
      {children}
    </span>
  )
}
