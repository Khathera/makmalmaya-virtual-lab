import { lazy, Suspense, useEffect } from 'react'
import { useT } from '../i18n/useLang'
import { setMuted } from '../sim/sound'
import { useDepth, type RdView } from '../store/depth'
import LabBackBar, { LabBackButton } from '../components/LabBackBar'
import { AboutButton, CameraMenu, DrawerButtons, IntroCard, LabDrawer, RestartButton, useAbout, ZoomPad } from '../components/LabChrome'
import { Alert } from '../components/lab/MistakeAlerts'
import { Confetti, DepthGuide, DepthHud, DepthNotebook, FishGame, Ika, ReadCard, StarBurst, TopBar } from '../components/depth/DepthPanels'
import Icon from '../components/Icon'

const DepthScene = lazy(() => import('../components/depth/DepthScene'))

function Loading() {
  const t = useT()
  return (
    <div className="grid h-full w-full place-items-center">
      <span className="text-2xl text-ink-soft">{t('lab.loading')}</span>
    </div>
  )
}

function RdAlerts() {
  const alerts = useDepth((s) => s.alerts)
  const dismiss = useDepth((s) => s.dismissAlert)
  if (alerts.length === 0) return null
  const a = alerts[alerts.length - 1]
  return (
    <div className="pointer-events-none absolute top-24 left-3 z-30 w-[min(18rem,40%)] md:top-16">
      <Alert key={a.id} id={a.id} type={a.type} good={a.good} extra={alerts.length - 1} dismiss={dismiss} />
    </div>
  )
}

function SoundButton() {
  const t = useT()
  const on = useDepth((s) => s.soundOn)
  const toggle = useDepth((s) => s.toggleSound)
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

export default function DepthLab() {
  const t = useT()
  const about = useAbout('rd')
  const view = useDepth((s) => s.view)
  const setView = useDepth((s) => s.setView)
  const showLabels = useDepth((s) => s.showLabels)
  const toggleLabels = useDepth((s) => s.toggleLabels)
  const zoom = useDepth((s) => s.zoom)
  const pan = useDepth((s) => s.pan)
  const panelOpen = useDepth((s) => s.panelOpen)
  const panelTab = useDepth((s) => s.panelTab)
  const togglePanel = useDepth((s) => s.togglePanel)
  const resetAll = useDepth((s) => s.resetAll)
  const runCount = useDepth((s) => s.runs.length)

  useEffect(() => {
    setMuted(!useDepth.getState().soundOn)
    return () => setMuted(false)
  }, [])

  const views: { id: RdView; label: string }[] = [
    { id: 'overview', label: t('lab.view.overview') },
    { id: 'close', label: t('rd.view.close') },
  ]
  const onToggle = (open: boolean, tab: 'guide' | 'results') => togglePanel(open, tab)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 md:px-8">
      <LabBackBar title={t('exp.real-depth.title')} subject={t('subject.physics')} />

      <section className="relative isolate h-[74vh] min-h-[460px] overflow-hidden rounded-3xl ring-1 ring-line lg:h-[calc(100vh-9.5rem)]">
        <Suspense fallback={<Loading />}>
          <DepthScene />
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
            <RestartButton onRestart={resetAll} question={t('rd.restart.q')} />
            <CameraMenu views={views} view={view} onView={setView} showLabels={showLabels} onToggleLabels={toggleLabels} />
            <SoundButton />
          </div>
        </div>
        <RdAlerts />
        <StarBurst />
        <Confetti />
        <div className={panelOpen ? 'md:hidden' : ''}>
          <DepthHud />
          <Ika />
          <div className="max-md:hidden">
            <ZoomPad onZoom={zoom} onMove={pan} />
          </div>
        </div>
        <TopBar />
        <ReadCard />
        <FishGame />
        <IntroCard
          storageKey="mm-rd-intro"
          about={about}
          title={t('rd.intro.title')}
          accent={t('rd.intro.accent')}
          lines={[t('rd.intro.l1'), t('rd.intro.l2'), t('rd.intro.l3')]}
          onGuide={() => togglePanel(true, 'guide')}
        />
        <LabDrawer
          open={panelOpen}
          tab={panelTab}
          count={runCount}
          onToggle={onToggle}
          resultsLabel={t('sl.notebook')}
          guide={<DepthGuide />}
          results={<DepthNotebook />}
        />
      </section>
    </div>
  )
}
