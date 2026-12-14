/**
 * Quiet controls shared by every 3D lab: Guide/Results buttons, camera menu,
 * the Guide/Results drawer, the welcome card and the zoom pad.
 */
import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n/useLang'
import Icon from './Icon'

/* ---------- Guide + Results buttons ---------- */

export function DrawerButtons({
  open,
  tab,
  count,
  onToggle,
  resultsLabel,
}: {
  open: boolean
  tab: 'guide' | 'results'
  count: number
  onToggle: (open: boolean, tab: 'guide' | 'results') => void
  /** e.g. "Notebook" instead of "Results" */
  resultsLabel?: string
}) {
  const t = useT()
  const on = (k: 'guide' | 'results') => open && tab === k
  const cls = (k: 'guide' | 'results') =>
    `h-10 rounded-full px-4 text-sm font-semibold shadow-sm ring-1 ${
      on(k) ? 'bg-ink text-white ring-ink' : 'bg-white/95 text-ink ring-line hover:bg-white'
    }`
  return (
    <div className="flex gap-2">
      <button onClick={() => onToggle(!on('guide'), 'guide')} aria-expanded={on('guide')} className={cls('guide')}>
        {t('ak.guide.open')}
      </button>
      <button onClick={() => onToggle(!on('results'), 'results')} aria-expanded={on('results')} className={cls('results')}>
        {resultsLabel ?? t('ak.res.tab')}
        {count > 0 && <span className="ml-1.5 rounded-full bg-gold px-1.5 text-xs text-white">{count}</span>}
      </button>
    </div>
  )
}

/* ---------- Camera menu (views + "show all labels") ---------- */

export function CameraMenu<V extends string>({
  views,
  view,
  onView,
  showLabels,
  onToggleLabels,
}: {
  views: { id: V; label: string }[]
  view: string
  onView: (v: V) => void
  showLabels: boolean
  onToggleLabels: () => void
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open])
  const current = views.find((v) => v.id === view)
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex h-10 items-center gap-1.5 rounded-full bg-white/95 pr-2.5 pl-3 text-sm font-semibold text-ink shadow-sm ring-1 ring-line hover:bg-white"
      >
        <Icon name="camera" className="h-[18px] w-[18px]" />
        <span className="hidden sm:inline">{current?.label ?? t('ak.view.pick')}</span>
        <Icon name="chevron" className="h-4 w-4 text-ink-soft" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute top-12 right-0 z-30 w-60 overflow-hidden rounded-2xl bg-white py-1.5 shadow-[0_14px_30px_-12px_rgba(31,37,71,0.45)] ring-1 ring-line"
        >
          {views.map((v) => (
            <button
              key={v.id}
              role="menuitem"
              onClick={() => {
                onView(v.id)
                setOpen(false)
              }}
              className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-paper ${
                view === v.id ? 'font-semibold text-ink' : 'text-ink-soft'
              }`}
            >
              {v.label}
              {view === v.id && <Icon name="check" className="h-4 w-4 text-gold" />}
            </button>
          ))}
          <div className="my-1 border-t border-line" />
          <button
            role="menuitemcheckbox"
            aria-checked={showLabels}
            onClick={onToggleLabels}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm text-ink-soft hover:bg-paper"
          >
            {t('ak.labels.all')}
            <span className={`grid h-5 w-5 place-items-center rounded-md ring-1 ${showLabels ? 'bg-ink text-white ring-ink' : 'ring-line'}`}>
              {showLabels && <Icon name="check" className="h-3.5 w-3.5" />}
            </span>
          </button>
        </div>
      )}
    </div>
  )
}

/* ---------- Zoom / move pad ---------- */

export function ZoomPad({
  onZoom,
  onMove,
  vertical = false,
}: {
  onZoom: (factor: number) => void
  onMove: (d: number) => void
  /** titration moves up/down the burette; the bench labs move left/right */
  vertical?: boolean
}) {
  const t = useT()
  const btn =
    'grid h-10 w-10 place-items-center rounded-full bg-white/90 text-lg text-ink shadow-sm ring-1 ring-line hover:bg-white'
  return (
    <div className="absolute right-3 bottom-3 z-20 flex flex-col gap-1.5">
      <div className="flex gap-1.5">
        {vertical ? (
          <>
            <button className={btn} onClick={() => onMove(0.5)} aria-label={t('lab.moveUp')} title={t('lab.moveUp')}>
              <Icon name="chevron" className="h-5 w-5 rotate-180" />
            </button>
            <button className={btn} onClick={() => onMove(-0.5)} aria-label={t('lab.moveDown')} title={t('lab.moveDown')}>
              <Icon name="chevron" className="h-5 w-5" />
            </button>
          </>
        ) : (
          <>
            <button className={btn} onClick={() => onMove(-0.8)} aria-label={t('ak.moveLeft')} title={t('ak.moveLeft')}>
              <Icon name="chevron" className="h-5 w-5 rotate-90" />
            </button>
            <button className={btn} onClick={() => onMove(0.8)} aria-label={t('ak.moveRight')} title={t('ak.moveRight')}>
              <Icon name="chevron" className="h-5 w-5 -rotate-90" />
            </button>
          </>
        )}
      </div>
      <div className="flex justify-end gap-1.5">
        <button className={btn} onClick={() => onZoom(0.75)} aria-label={t('lab.zoomIn')} title={t('lab.zoomIn')}>
          +
        </button>
        <button className={btn} onClick={() => onZoom(1.33)} aria-label={t('lab.zoomOut')} title={t('lab.zoomOut')}>
          −
        </button>
      </div>
    </div>
  )
}

/* ---------- Guide / Results drawer ---------- */

export function LabDrawer({
  open,
  tab,
  count,
  onToggle,
  guide,
  results,
  resultsLabel,
}: {
  open: boolean
  tab: 'guide' | 'results'
  count: number
  onToggle: (open: boolean, tab: 'guide' | 'results') => void
  guide: React.ReactNode
  results: React.ReactNode
  resultsLabel?: string
}) {
  const t = useT()
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onToggle(false, tab)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, tab, onToggle])
  if (!open) return null
  return (
    <>
      <div className="fixed inset-0 z-40 bg-ink/30 md:hidden" onClick={() => onToggle(false, tab)} aria-hidden="true" />
      <aside
        aria-label={tab === 'guide' ? t('ak.guide.open') : t('ak.res.tab')}
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[72vh] flex-col rounded-t-3xl bg-paper shadow-[0_-12px_40px_-10px_rgba(31,37,71,0.45)] md:absolute md:inset-x-auto md:top-3 md:right-3 md:bottom-3 md:max-h-none md:w-[360px] md:rounded-3xl md:ring-1 md:ring-line"
      >
        <div className="flex justify-center pt-3 pb-1 md:hidden">
          <span className="h-1.5 w-10 rounded-full bg-line" aria-hidden="true" />
        </div>
        <div className="flex items-center justify-between gap-2 px-4 pt-1 pb-2 md:pt-3">
          <div className="flex gap-1 rounded-full bg-white p-1 ring-1 ring-line" role="tablist">
            {(['guide', 'results'] as const).map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                onClick={() => onToggle(true, k)}
                className={`rounded-full px-3 py-1.5 text-sm font-semibold ${tab === k ? 'bg-ink text-white' : 'text-ink hover:bg-paper-2'}`}
              >
                {k === 'guide' ? t('ak.guide.open') : `${resultsLabel ?? t('ak.res.tab')}${count ? ` (${count})` : ''}`}
              </button>
            ))}
          </div>
          <button
            onClick={() => onToggle(false, tab)}
            className="grid h-10 w-10 place-items-center rounded-full bg-white text-ink ring-1 ring-line hover:bg-paper-2"
            aria-label={t('err.dismiss')}
          >
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto px-3 pb-4">{tab === 'guide' ? guide : results}</div>
      </aside>
    </>
  )
}

/* ---------- Welcome card ---------- */

export function IntroCard({
  storageKey,
  title,
  accent,
  lines,
  onGuide,
}: {
  storageKey: string
  title: string
  accent: string
  lines: string[]
  onGuide: () => void
}) {
  const t = useT()
  const [show, setShow] = useState(() => {
    try {
      return sessionStorage.getItem(storageKey) !== '1'
    } catch {
      return true
    }
  })
  const close = () => {
    setShow(false)
    try {
      sessionStorage.setItem(storageKey, '1')
    } catch {
      /* private mode */
    }
  }
  if (!show) return null
  return (
    <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center p-4">
      <div className="pointer-events-auto w-full max-w-sm rounded-3xl bg-paper p-6 shadow-[0_18px_40px_-14px_rgba(31,37,71,0.5)] ring-1 ring-line">
        <p className="text-2xl leading-tight font-bold tracking-tight text-ink">
          {title} <span className="accent-word">{accent}</span>
        </p>
        <ol className="mt-3 space-y-2 text-sm text-ink">
          {lines.map((l, i) => (
            <li key={i} className="flex gap-2.5">
              <span className="font-pen text-xl leading-none font-bold text-gold">{i + 1}</span>
              <span>{l}</span>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={close} className="min-h-11 rounded-full bg-ink px-5 text-sm font-semibold text-white hover:bg-ink/90">
            {t('ak.intro.start')}
          </button>
          <button
            onClick={() => {
              close()
              onGuide()
            }}
            className="min-h-11 rounded-full bg-white px-5 text-sm font-semibold text-ink ring-1 ring-line hover:bg-paper-2"
          >
            {t('ak.guide.open')}
          </button>
        </div>
      </div>
    </div>
  )
}

/** One short status line at the bottom of the 3D view, with an optional action button. */
export function StatusChip({ text, action }: { text: string; action?: { label: string; onClick: () => void } }) {
  if (!text) return null
  return (
    <div className="pointer-events-none absolute right-28 bottom-3 left-3 z-20 flex justify-start md:right-auto md:left-1/2 md:-translate-x-1/2 md:justify-center">
      <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-ink/90 py-1.5 pr-1.5 pl-4 text-xs text-white shadow-lg md:text-sm">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-butter" aria-hidden="true" />
        <span className="leading-snug">{text}</span>
        {action ? (
          <button
            onClick={action.onClick}
            className="ml-1 shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
          >
            {action.label}
          </button>
        ) : (
          <span className="w-2" />
        )}
      </div>
    </div>
  )
}

/* ---------- Restart (asks first, so nobody loses their work by accident) ---------- */

export function RestartButton({ onRestart, question }: { onRestart: () => void; question: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [open])
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={t('lab.restart')}
        title={t('lab.restart')}
        className="flex h-10 items-center gap-1.5 rounded-full bg-white/95 px-3 text-sm font-semibold text-ink shadow-sm ring-1 ring-line hover:bg-white"
      >
        <Icon name="restart" className="h-[18px] w-[18px]" />
        <span className="hidden xl:inline">{t('lab.restart')}</span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={t('lab.restart')}
          className="absolute top-12 right-0 z-30 w-64 rounded-2xl bg-white p-4 shadow-[0_14px_30px_-12px_rgba(31,37,71,0.45)] ring-1 ring-line"
        >
          <p className="text-sm leading-snug text-ink">{question}</p>
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => {
                setOpen(false)
                onRestart()
              }}
              className="min-h-10 rounded-full bg-ink px-4 text-sm font-semibold text-white hover:bg-ink/90"
            >
              {t('lab.restart.yes')}
            </button>
            <button
              onClick={() => setOpen(false)}
              className="min-h-10 rounded-full px-4 text-sm font-semibold text-ink ring-1 ring-line hover:bg-paper"
            >
              {t('lab.restart.no')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
