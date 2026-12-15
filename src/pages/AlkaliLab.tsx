import { AboutButton, IntroCard, RestartButton, useAbout } from '../components/LabChrome'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import Icon from '../components/Icon'
import { useT } from '../i18n/useLang'
import { useAlkali, type AlkaliView } from '../store/alkali'
import LabBackBar, { LabBackButton } from '../components/LabBackBar'
import { GuideDrawer, HandChip } from '../components/alkali/HandsUI'
import GogglesOverlay from '../components/alkali/GogglesOverlay'
import AlkaliAlerts, { HurtFlash } from '../components/alkali/AlkaliAlerts'

const AlkaliScene = lazy(() => import('../components/alkali/AlkaliScene'))

function Loading() {
  const t = useT()
  return (
    <div className="grid h-full w-full place-items-center">
      <span className="font-pen text-2xl text-ink-soft">{t('lab.loading')}</span>
    </div>
  )
}

/** One small camera menu (views + labels toggle) instead of a row of buttons. */
function CameraMenu() {
  const t = useT()
  const view = useAlkali((s) => s.view)
  const setView = useAlkali((s) => s.setView)
  const showLabels = useAlkali((s) => s.showLabels)
  const toggleLabels = useAlkali((s) => s.toggleLabels)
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
  const views: { id: AlkaliView; label: string }[] = [
    { id: 'overview', label: t('lab.view.overview') },
    { id: 'trough', label: t('ak.view.trough') },
    { id: 'bottles', label: t('ak.view.bottles') },
    { id: 'tile', label: t('ak.view.tile') },
  ]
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
          className="absolute top-12 right-0 z-30 w-56 overflow-hidden rounded-2xl bg-white py-1.5 shadow-[0_14px_30px_-12px_rgba(31,37,71,0.45)] ring-1 ring-line"
        >
          {views.map((v) => (
            <button
              key={v.id}
              role="menuitem"
              onClick={() => {
                setView(v.id)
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
            onClick={toggleLabels}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm text-ink-soft hover:bg-paper"
          >
            {t('ak.labels.all')}
            <span
              className={`grid h-5 w-5 place-items-center rounded-md ring-1 ${showLabels ? 'bg-ink text-white ring-ink' : 'ring-line'}`}
            >
              {showLabels && <Icon name="check" className="h-3.5 w-3.5" />}
            </span>
          </button>
        </div>
      )}
    </div>
  )
}

function SoundButton() {
  const t = useT()
  const on = useAlkali((s) => s.soundOn)
  const toggle = useAlkali((s) => s.toggleSound)
  return (
    <button
      onClick={toggle}
      aria-pressed={on}
      title={on ? t('ak.sound.off') : t('ak.sound.on')}
      aria-label={on ? t('ak.sound.off') : t('ak.sound.on')}
      className="grid h-10 w-10 place-items-center rounded-full bg-white/95 text-ink shadow-sm ring-1 ring-line hover:bg-white"
    >
      <Icon name={on ? 'sound' : 'mute'} />
    </button>
  )
}

function ZoomButtons() {
  const t = useT()
  const zoom = useAlkali((s) => s.zoom)
  const pan = useAlkali((s) => s.pan)
  const btn =
    'grid h-10 w-10 place-items-center rounded-full bg-white/90 text-lg text-ink shadow-sm ring-1 ring-line hover:bg-white'
  return (
    <div className="absolute right-3 bottom-3 z-20 flex flex-col gap-1.5">
      <div className="flex gap-1.5">
        <button className={btn} onClick={() => pan(-0.8)} aria-label={t('ak.moveLeft')} title={t('ak.moveLeft')}>
          ‹
        </button>
        <button className={btn} onClick={() => pan(0.8)} aria-label={t('ak.moveRight')} title={t('ak.moveRight')}>
          ›
        </button>
      </div>
      <div className="flex justify-end gap-1.5">
        <button className={btn} onClick={() => zoom(0.75)} aria-label={t('lab.zoomIn')} title={t('lab.zoomIn')}>
          +
        </button>
        <button className={btn} onClick={() => zoom(1.33)} aria-label={t('lab.zoomOut')} title={t('lab.zoomOut')}>
          −
        </button>
      </div>
    </div>
  )
}

function GuideButton() {
  const t = useT()
  const open = useAlkali((s) => s.panelOpen)
  const tab = useAlkali((s) => s.panelTab)
  const toggle = useAlkali((s) => s.togglePanel)
  const count = useAlkali((s) => s.trials.filter((x) => x.result).length)
  const on = (k: 'guide' | 'results') => open && tab === k
  return (
    <div className="flex gap-2">
      <button
        onClick={() => (on('guide') ? toggle(false) : toggle(true, 'guide'))}
        aria-expanded={on('guide')}
        className={`h-10 rounded-full px-4 text-sm font-semibold shadow-sm ring-1 ${
          on('guide') ? 'bg-ink text-white ring-ink' : 'bg-white/95 text-ink ring-line hover:bg-white'
        }`}
      >
        {t('ak.guide.open')}
      </button>
      <button
        onClick={() => (on('results') ? toggle(false) : toggle(true, 'results'))}
        aria-expanded={on('results')}
        className={`h-10 rounded-full px-4 text-sm font-semibold shadow-sm ring-1 ${
          on('results') ? 'bg-ink text-white ring-ink' : 'bg-white/95 text-ink ring-line hover:bg-white'
        }`}
      >
        {t('ak.res.tab')}
        {count > 0 && <span className="ml-1.5 rounded-full bg-gold px-1.5 text-xs text-white">{count}</span>}
      </button>
    </div>
  )
}

export default function AlkaliLab() {
  const t = useT()
  const about = useAbout('ak')
  const panelOpen = useAlkali((s) => s.panelOpen)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 md:px-8">
      <LabBackBar title={t('exp.alkali-metals.title')} subject={`${t('subject.chemistry')} · ${t('home.form')} 4`} />

      {/* The lab itself: only the bench and a few quiet controls */}
      <section className="relative isolate h-[74vh] min-h-[460px] overflow-hidden rounded-3xl ring-1 ring-line lg:h-[calc(100vh-9.5rem)]">
        <Suspense fallback={<Loading />}>
          <AlkaliScene />
        </Suspense>
        {/* one row of quiet controls; wraps to two lines on narrow phones */}
        <div
          className={`pointer-events-none absolute top-3 left-3 z-20 flex flex-wrap items-start justify-between gap-2 ${
            panelOpen ? 'right-3 max-md:hidden md:right-[384px]' : 'right-3'
          }`}
        >
          <div className="pointer-events-auto flex gap-2">
            <LabBackButton />
            <GuideButton />
          </div>
          <div className={`pointer-events-auto flex gap-2 ${panelOpen ? 'max-lg:hidden' : ''}`}>
            <AboutButton />
            <RestartButton onRestart={() => useAlkali.getState().resetAll()} question={t('ak.restart.q')} />
            <CameraMenu />
            <SoundButton />
          </div>
        </div>
        <GogglesOverlay />
        <HurtFlash />
        <AlkaliAlerts />
        <HandChip />
        <div className={panelOpen ? 'md:hidden' : ''}>
          <ZoomButtons />
        </div>
        <IntroCard
          storageKey="mm-alkali-intro"
          title={t('ak.intro.title')}
          accent={t('ak.intro.titleAccent')}
          lines={[t('ak.intro.l1'), t('ak.intro.l2'), t('ak.intro.l3')]}
          onGuide={() => useAlkali.getState().togglePanel(true)}
          about={about}
        />
        <GuideDrawer />
      </section>
    </div>
  )
}
