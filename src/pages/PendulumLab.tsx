import { lazy, Suspense, useEffect, useState } from 'react'
import { useT } from '../i18n/useLang'
import { setMuted } from '../sim/sound'
import { usePendulum, type PdView } from '../store/pendulum'
import LabBackBar, { LabBackButton } from '../components/LabBackBar'
import { AboutButton, CameraMenu, DrawerButtons, IntroCard, LabDrawer, RestartButton, StatusChip, useAbout, ZoomPad } from '../components/LabChrome'
import { Alert } from '../components/lab/MistakeAlerts'
import { MeasurePanel, PendulumGuide, PendulumHud, PendulumNotebook } from '../components/pendulum/PendulumPanels'
import Icon from '../components/Icon'

const PendulumScene = lazy(() => import('../components/pendulum/PendulumScene'))

function Loading() {
  const t = useT()
  return (
    <div className="grid h-full w-full place-items-center">
      <span className="text-2xl text-ink-soft">{t('lab.loading')}</span>
    </div>
  )
}

function PdAlerts() {
  const alerts = usePendulum((s) => s.alerts)
  const dismiss = usePendulum((s) => s.dismissAlert)
  if (alerts.length === 0) return null
  const a = alerts[alerts.length - 1]
  return (
    <div className="pointer-events-none absolute top-24 left-3 z-30 w-[min(18rem,40%)] md:top-16">
      <Alert key={a.id} id={a.id} type={a.type} good={a.good} extra={alerts.length - 1} dismiss={dismiss} />
    </div>
  )
}

function PdChip() {
  const t = useT()
  const notice = usePendulum((s) => s.notice)
  const [, tick] = useState(0)
  useEffect(() => {
    if (!notice) return
    const tm = window.setTimeout(() => tick((n) => n + 1), 4200)
    return () => window.clearTimeout(tm)
  }, [notice])
  if (notice && Date.now() - notice.at < 4000) return <StatusChip text={t(`pd.n.${notice.key}`).replace('{v}', notice.value ?? '')} />
  return null
}

function SoundButton() {
  const t = useT()
  const on = usePendulum((s) => s.soundOn)
  const toggle = usePendulum((s) => s.toggleSound)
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

export default function PendulumLab() {
  const t = useT()
  const about = useAbout('pd')
  const view = usePendulum((s) => s.view)
  const setView = usePendulum((s) => s.setView)
  const showLabels = usePendulum((s) => s.showLabels)
  const toggleLabels = usePendulum((s) => s.toggleLabels)
  const zoom = usePendulum((s) => s.zoom)
  const pan = usePendulum((s) => s.pan)
  const panelOpen = usePendulum((s) => s.panelOpen)
  const panelTab = usePendulum((s) => s.panelTab)
  const togglePanel = usePendulum((s) => s.togglePanel)
  const resetAll = usePendulum((s) => s.resetAll)
  const runCount = usePendulum((s) => s.runs.length)

  useEffect(() => {
    setMuted(!usePendulum.getState().soundOn)
    return () => setMuted(false)
  }, [])

  const views: { id: PdView; label: string }[] = [
    { id: 'overview', label: t('lab.view.overview') },
    { id: 'close', label: t('pd.view.close') },
  ]
  const onToggle = (open: boolean, tab: 'guide' | 'results') => togglePanel(open, tab)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 md:px-8">
      <LabBackBar title={t('exp.pendulum.title')} subject={t('subject.physics')} />

      <section className="relative isolate h-[74vh] min-h-[460px] overflow-hidden rounded-3xl ring-1 ring-line lg:h-[calc(100vh-9.5rem)]">
        <Suspense fallback={<Loading />}>
          <PendulumScene />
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
            <RestartButton onRestart={resetAll} question={t('pd.restart.q')} />
            <CameraMenu views={views} view={view} onView={setView} showLabels={showLabels} onToggleLabels={toggleLabels} />
            <SoundButton />
          </div>
        </div>
        <PdAlerts />
        <PdChip />
        <div className={panelOpen ? 'md:hidden' : ''}>
          <PendulumHud />
          <ZoomPad onZoom={zoom} onMove={pan} />
        </div>
        <MeasurePanel />
        <IntroCard
          storageKey="mm-pd-intro"
          about={about}
          title={t('pd.intro.title')}
          accent={t('pd.intro.accent')}
          lines={[t('pd.intro.l1'), t('pd.intro.l2'), t('pd.intro.l3')]}
          onGuide={() => togglePanel(true, 'guide')}
        />
        <LabDrawer
          open={panelOpen}
          tab={panelTab}
          count={runCount}
          onToggle={onToggle}
          resultsLabel={t('sl.notebook')}
          guide={<PendulumGuide />}
          results={<PendulumNotebook />}
        />
      </section>
    </div>
  )
}
