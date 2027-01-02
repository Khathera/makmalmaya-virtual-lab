import { lazy, Suspense, useEffect, useState } from 'react'
import { useT } from '../i18n/useLang'
import { setMuted } from '../sim/sound'
import { useRadio, type RaView } from '../store/radio'
import LabBackBar, { LabBackButton } from '../components/LabBackBar'
import { AboutButton, CameraMenu, DrawerButtons, IntroCard, LabDrawer, RestartButton, useAbout, ZoomPad } from '../components/LabChrome'
import { Alert } from '../components/lab/MistakeAlerts'
import { AskCard, BadgeCard, CountCard, GuessCard, RaConfetti, RaGuide, RaHud, RaNotebook, Rado, RaStarBurst } from '../components/radio/RadioPanels'
import Icon from '../components/Icon'

const RadioScene = lazy(() => import('../components/radio/RadioScene'))

function Loading() {
  const t = useT()
  return (
    <div className="grid h-full w-full place-items-center">
      <span className="text-2xl text-ink-soft">{t('lab.loading')}</span>
    </div>
  )
}

function RaAlerts() {
  const alerts = useRadio((s) => s.alerts)
  const dismiss = useRadio((s) => s.dismissAlert)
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
  const on = useRadio((s) => s.soundOn)
  const toggle = useRadio((s) => s.toggleSound)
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

export default function RadioLab() {
  const t = useT()
  const about = useAbout('ra')
  const view = useRadio((s) => s.view)
  const setView = useRadio((s) => s.setView)
  const showLabels = useRadio((s) => s.showLabels)
  const toggleLabels = useRadio((s) => s.toggleLabels)
  const zoom = useRadio((s) => s.zoom)
  const pan = useRadio((s) => s.pan)
  const panelOpen = useRadio((s) => s.panelOpen)
  const panelTab = useRadio((s) => s.panelTab)
  const togglePanel = useRadio((s) => s.togglePanel)
  const resetAll = useRadio((s) => s.resetAll)
  const runCount = useRadio((s) => s.runs.length)
  const [introOpen, setIntroOpen] = useState(true)

  useEffect(() => {
    setMuted(!useRadio.getState().soundOn)
    return () => setMuted(false)
  }, [])

  const views: { id: RaView; label: string }[] = [
    { id: 'overview', label: t('lab.view.overview') },
    { id: 'close', label: t('ra.view.close') },
  ]
  const onToggle = (open: boolean, tab: 'guide' | 'results') => togglePanel(open, tab)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 md:px-8">
      <LabBackBar title={t('exp.radioactivity.title')} subject={t('subject.physics')} />

      <section className="relative isolate h-[74vh] min-h-[460px] overflow-hidden rounded-3xl ring-1 ring-line lg:h-[calc(100vh-9.5rem)]">
        <Suspense fallback={<Loading />}>
          <RadioScene />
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
            <RestartButton onRestart={resetAll} question={t('ra.restart.q')} />
            <CameraMenu views={views} view={view} onView={setView} showLabels={showLabels} onToggleLabels={toggleLabels} />
            <SoundButton />
          </div>
        </div>
        <RaAlerts />
        <RaStarBurst />
        <RaConfetti />
        <div className={panelOpen ? 'md:hidden' : ''}>
          <RaHud />
          <Rado />
          <div className="max-md:hidden">
            <ZoomPad onZoom={zoom} onMove={pan} />
          </div>
        </div>
        <CountCard />
        <AskCard />
        <BadgeCard />
        <GuessCard waiting={introOpen} />
        <IntroCard
          storageKey="mm-ra-intro"
          about={about}
          title={t('ra.intro.title')}
          accent={t('ra.intro.accent')}
          lines={[t('ra.intro.l1'), t('ra.intro.l2'), t('ra.intro.l3')]}
          onGuide={() => togglePanel(true, 'guide')}
          onClose={() => setIntroOpen(false)}
        />
        <LabDrawer
          open={panelOpen}
          tab={panelTab}
          count={runCount}
          onToggle={onToggle}
          resultsLabel={t('sl.notebook')}
          guide={<RaGuide />}
          results={<RaNotebook />}
        />
      </section>
    </div>
  )
}
