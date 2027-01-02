import { lazy, Suspense, useEffect, useState } from 'react'
import { useT } from '../i18n/useLang'
import { setMuted } from '../sim/sound'
import { usePhoto, type PsView } from '../store/photo'
import LabBackBar, { LabBackButton } from '../components/LabBackBar'
import { AboutButton, CameraMenu, DrawerButtons, IntroCard, LabDrawer, RestartButton, useAbout, ZoomPad } from '../components/LabChrome'
import { Alert } from '../components/lab/MistakeAlerts'
import { Lumi, PsAskCard, PsBadge, PsConfetti, PsGuessCard, PsGuide, PsHud, PsNotebook, PsStarBurst } from '../components/photo/PhotoPanels'
import { Greenhouse } from '../components/photo/PhotoGreenhouse'
import { PhotoZoom } from '../components/photo/PhotoZoom'
import Icon from '../components/Icon'

const PhotoScene = lazy(() => import('../components/photo/PhotoScene'))

function Loading() {
  const t = useT()
  return (
    <div className="grid h-full w-full place-items-center">
      <span className="text-2xl text-ink-soft">{t('lab.loading')}</span>
    </div>
  )
}

function PsAlerts() {
  const alerts = usePhoto((s) => s.alerts)
  const dismiss = usePhoto((s) => s.dismissAlert)
  if (alerts.length === 0) return null
  const a = alerts[alerts.length - 1]
  return (
    <div className="pointer-events-none absolute top-24 left-3 z-30 w-[min(18rem,40%)] md:top-16">
      <Alert key={a.id} id={a.id} type={a.type} extra={alerts.length - 1} dismiss={dismiss} />
    </div>
  )
}

function SoundButton() {
  const t = useT()
  const on = usePhoto((s) => s.soundOn)
  const toggle = usePhoto((s) => s.toggleSound)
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

export default function PhotoLab() {
  const t = useT()
  const about = useAbout('ps')
  const view = usePhoto((s) => s.view)
  const setView = usePhoto((s) => s.setView)
  const showLabels = usePhoto((s) => s.showLabels)
  const toggleLabels = usePhoto((s) => s.toggleLabels)
  const zoom = usePhoto((s) => s.zoom)
  const pan = usePhoto((s) => s.pan)
  const panelOpen = usePhoto((s) => s.panelOpen)
  const panelTab = usePhoto((s) => s.panelTab)
  const togglePanel = usePhoto((s) => s.togglePanel)
  const resetAll = usePhoto((s) => s.resetAll)
  const runCount = usePhoto((s) => s.runs.length)
  const [introOpen, setIntroOpen] = useState(true)

  useEffect(() => {
    setMuted(!usePhoto.getState().soundOn)
    return () => setMuted(false)
  }, [])

  const views: { id: PsView; label: string }[] = [
    { id: 'overview', label: t('lab.view.overview') },
    { id: 'close', label: t('ps.view.close') },
  ]
  const onToggle = (open: boolean, tab: 'guide' | 'results') => togglePanel(open, tab)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 md:px-8">
      <LabBackBar title={t('exp.photosynthesis.title')} subject={t('subject.biology')} />

      <section className="relative isolate h-[74vh] min-h-[460px] overflow-hidden rounded-3xl ring-1 ring-line lg:h-[calc(100vh-9.5rem)]">
        <Suspense fallback={<Loading />}>
          <PhotoScene />
        </Suspense>
        <div
          className={`pointer-events-none absolute top-3 left-3 z-20 flex flex-wrap items-start justify-between gap-2 ${
            panelOpen ? 'right-3 max-md:hidden md:right-[384px]' : 'right-3'
          }`}
        >
          <div className="pointer-events-auto flex gap-2">
            <LabBackButton />
            <DrawerButtons open={panelOpen} tab={panelTab} count={runCount} onToggle={onToggle} resultsLabel={t('sl.notebook')} />
          </div>
          <div className={`pointer-events-auto flex gap-2 ${panelOpen ? 'max-lg:hidden' : ''}`}>
            <AboutButton />
            <RestartButton onRestart={resetAll} question={t('ps.restart.q')} />
            <CameraMenu views={views} view={view} onView={setView} showLabels={showLabels} onToggleLabels={toggleLabels} />
            <SoundButton />
          </div>
        </div>
        <PsAlerts />
        <PsStarBurst />
        <PsConfetti />
        <div className={panelOpen ? 'md:hidden' : ''}>
          <PsHud />
          <Lumi />
          <div className="max-md:hidden">
            <ZoomPad onZoom={zoom} onMove={pan} />
          </div>
        </div>
        <PhotoZoom />
        <PsAskCard />
        <PsBadge />
        <Greenhouse />
        <PsGuessCard waiting={introOpen} />
        <IntroCard
          storageKey="mm-ps-intro"
          about={about}
          title={t('ps.intro.title')}
          accent={t('ps.intro.accent')}
          lines={[t('ps.intro.l1'), t('ps.intro.l2'), t('ps.intro.l3')]}
          onGuide={() => togglePanel(true, 'guide')}
          onClose={() => setIntroOpen(false)}
        />
        <LabDrawer
          open={panelOpen}
          tab={panelTab}
          count={runCount}
          onToggle={onToggle}
          resultsLabel={t('sl.notebook')}
          guide={<PsGuide />}
          results={<PsNotebook />}
        />
      </section>
    </div>
  )
}
