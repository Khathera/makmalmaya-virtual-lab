import { useEffect, useState } from 'react'
import { useT } from '../../i18n/useLang'
import { useAlkali } from '../../store/alkali'
import ActionPanel from './ActionPanel'
import { AlkaliStepGuide } from './AlkaliGuide'
import AlkaliResults from './AlkaliResults'
import Icon from '../Icon'

/**
 * Small chip at the bottom of the 3D view: what's in your hand and what you can do with it,
 * or what is happening now. It never does the step for you.
 */
export function HandChip() {
  const t = useT()
  const held = useAlkali((s) => s.held)
  const pieceBy = useAlkali((s) => s.pieceBy)
  const stage = useAlkali((s) => s.stage)
  const pouring = useAlkali((s) => s.pouring)
  const reacting = useAlkali((s) => s.reacting)
  const volumeL = useAlkali((s) => s.volumeL)
  const tempC = useAlkali((s) => s.tempC)
  const putDown = useAlkali((s) => s.putDown)
  const litmusDone = useAlkali((s) => !!s.trials.at(-1)?.litmus)

  // one short line only; the full explanation lives in the Guide
  let text = ''
  let canPutDown = false
  if (pouring) {
    text = `${t('ak.chip2.pouring')} · ${volumeL.toFixed(1)} L · ${tempC} °C`
  } else if (reacting) {
    text = t('ak.chip2.reacting')
  } else if (held === 'forceps') {
    text = t('ak.chip2.forceps')
    canPutDown = true
  } else if (held === 'knife') {
    text = t('ak.chip2.knife')
    canPutDown = true
  } else if (held === 'piece') {
    text = pieceBy === 'hand' ? t('ak.chip2.pieceHand') : t('ak.chip2.piece')
    canPutDown = true
  } else if (held === 'litmus') {
    text = t('ak.chip2.litmus')
    canPutDown = true
  } else if (stage === 'dropped') {
    text = litmusDone ? t('ak.chip2.next') : t('ak.chip2.testNow')
  }
  if (!text) return null

  return (
    <div className="pointer-events-none absolute right-28 bottom-3 left-3 z-20 flex justify-start md:right-auto md:left-1/2 md:-translate-x-1/2 md:justify-center">
      <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-ink/90 py-1.5 pr-1.5 pl-4 text-xs text-white shadow-lg md:text-sm">
        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-butter" aria-hidden="true" />
        <span className="leading-snug">{text}</span>
        {canPutDown && (
          <button
            onClick={putDown}
            className="ml-1 shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
          >
            {t('ak.hand.putDown')}
          </button>
        )}
      </div>
    </div>
  )
}

const INTRO_KEY = 'mm-alkali-intro'

/** First-time card: explains that you use the objects themselves, and where help is. */
export function HandsIntro() {
  const t = useT()
  const open = useAlkali((s) => s.togglePanel)
  const [show, setShow] = useState(() => {
    try {
      return sessionStorage.getItem(INTRO_KEY) !== '1'
    } catch {
      return true
    }
  })
  const close = () => {
    setShow(false)
    try {
      sessionStorage.setItem(INTRO_KEY, '1')
    } catch {
      /* private mode */
    }
  }
  if (!show) return null
  return (
    <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center p-4">
      <div className="pointer-events-auto w-full max-w-sm rounded-3xl bg-paper p-6 shadow-[0_18px_40px_-14px_rgba(31,37,71,0.5)] ring-1 ring-line">
        <p className="text-2xl leading-tight font-bold tracking-tight text-ink">
          {t('ak.intro.title')} <span className="accent-word">{t('ak.intro.titleAccent')}</span>
        </p>
        <ol className="mt-3 space-y-2 text-sm text-ink">
          {[t('ak.intro.l1'), t('ak.intro.l2'), t('ak.intro.l3')].map((l, i) => (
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
              open(true)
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

/**
 * The step-by-step guide, hidden until the student asks for it.
 * Laptop/tablet: slides in on the right side of the lab. Phone: a sheet from the bottom.
 */
export function GuideDrawer() {
  const t = useT()
  const open = useAlkali((s) => s.panelOpen)
  const tab = useAlkali((s) => s.panelTab)
  const toggle = useAlkali((s) => s.togglePanel)
  const count = useAlkali((s) => s.trials.filter((x) => x.result).length)

  // Esc closes it
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && toggle(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, toggle])

  if (!open) return null
  return (
    <>
      {/* dim background on phones only */}
      <div className="fixed inset-0 z-40 bg-ink/30 md:hidden" onClick={() => toggle(false)} aria-hidden="true" />
      <aside
        aria-label={t('ak.guide.open')}
        className="fixed inset-x-0 bottom-0 z-50 flex max-h-[72vh] flex-col rounded-t-3xl bg-paper shadow-[0_-12px_40px_-10px_rgba(31,37,71,0.45)] md:absolute md:inset-x-auto md:top-3 md:right-3 md:bottom-3 md:max-h-none md:w-[360px] md:rounded-3xl md:ring-1 md:ring-line"
      >
        <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
          <span className="mx-auto h-1.5 w-10 rounded-full bg-line md:hidden" aria-hidden="true" />
        </div>
        <div className="-mt-2 flex items-center justify-between gap-2 px-4 pb-2">
          <div className="flex gap-1 rounded-full bg-white p-1 ring-1 ring-line" role="tablist">
            {(['guide', 'results'] as const).map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                onClick={() => toggle(true, k)}
                className={`rounded-full px-3 py-1.5 text-sm font-semibold ${tab === k ? 'bg-ink text-white' : 'text-ink hover:bg-paper-2'}`}
              >
                {k === 'guide' ? t('ak.guide.open') : `${t('ak.res.tab')}${count ? ` (${count})` : ''}`}
              </button>
            ))}
          </div>
          <button
            onClick={() => toggle(false)}
            className="grid h-10 w-10 place-items-center rounded-full bg-white text-ink ring-1 ring-line hover:bg-paper-2"
            aria-label={t('err.dismiss')}
          >
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto px-3 pb-4">
          {tab === 'guide' ? (
            <>
              <AlkaliStepGuide
                more={
                  <>
                    <ActionPanel />
                    <AboutLab />
                  </>
                }
              />
            </>
          ) : (
            <AlkaliResults />
          )}
        </div>
      </aside>
    </>
  )
}

/** Aim, why it's virtual and the apparatus, folded away at the end of the Guide. */
function AboutLab() {
  const t = useT()
  return (
    <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
      <summary className="cursor-pointer text-sm font-semibold text-ink">{t('ak.about')}</summary>
      <div className="mt-3 space-y-3 text-sm leading-relaxed">
        <p className="text-ink">{t('ak.aim')}</p>
        <p className="text-ink-soft">
          <span className="font-semibold text-ink">{t('ak.safety.title')}.</span> {t('ak.safety.body')}
        </p>
        <p className="text-ink-soft">
          <span className="font-semibold text-ink">{t('ak.apparatus')}.</span> {t('ak.apparatusList')}
        </p>
      </div>
    </details>
  )
}
