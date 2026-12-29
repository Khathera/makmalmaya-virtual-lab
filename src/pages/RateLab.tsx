import { lazy, Suspense, useEffect, useState } from 'react'
import { useT } from '../i18n/useLang'
import { useRate, watchReading, type RrView } from '../store/rate'
import LabBackBar, { LabBackButton } from '../components/LabBackBar'
import { AboutButton, CameraMenu, DrawerButtons, IntroCard, LabDrawer, RestartButton, StatusChip, useAbout, ZoomPad } from '../components/LabChrome'
import { Alert } from '../components/lab/MistakeAlerts'
import { GogglesView } from '../components/alkali/GogglesOverlay'
import { fmtVol, RateGuide, RateNotebook } from '../components/rate/RatePanels'

const RateScene = lazy(() => import('../components/rate/RateScene'))

function Loading() {
  const t = useT()
  return (
    <div className="grid h-full w-full place-items-center">
      <span className="font-pen text-2xl text-ink-soft">{t('lab.loading')}</span>
    </div>
  )
}

function RrAlerts() {
  const alerts = useRate((s) => s.alerts)
  const dismiss = useRate((s) => s.dismissAlert)
  if (alerts.length === 0) return null
  const a = alerts[alerts.length - 1]
  return (
    <div className="pointer-events-none absolute top-24 left-3 z-30 w-[min(18rem,40%)] md:top-16">
      <Alert key={a.id} id={a.id} type={a.type} good={a.good} extra={alerts.length - 1} dismiss={dismiss} />
    </div>
  )
}

/**
 * The stopwatch, always on screen: start it the moment the acid goes in, stop it when the X disappears.
 * Also says whether you are looking from above.
 */
function StopwatchHud() {
  const t = useT()
  const click = useRate((s) => s.clickWatch)
  const running = useRate((s) => s.watch.running)
  const viewTop = useRate((s) => s.viewTop)
  const timing = useRate((s) => {
    const r = s.runs.find((x) => x.id === s.runId)
    return !!r && r.recorded == null
  })
  const setView = useRate((s) => s.setView)
  const reading = useRate(watchReading)
  const label = running ? t('rr.watch.stop') : reading > 0 ? t('rr.watch.reset') : t('rr.watch.start')
  return (
    <div className="pointer-events-auto absolute bottom-14 left-3 z-20 flex flex-col items-start gap-2 md:bottom-3">
      {timing && !viewTop && (
        <button
          onClick={() => setView('top')}
          className="rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-ink shadow ring-1 ring-gold hover:bg-white"
        >
          👁 {t('rr.view.top')}
        </button>
      )}
      <div className="flex items-center gap-2 rounded-2xl bg-white/95 p-2 pl-3 shadow ring-1 ring-line">
        <span className={`font-mono text-2xl font-bold tabular-nums ${running ? 'text-[#1f8a5b]' : 'text-ink'}`}>{reading.toFixed(1)}</span>
        <span className="text-sm text-ink-soft">s</span>
        <button
          onClick={click}
          className={`min-h-10 rounded-full px-4 text-sm font-semibold text-white ${running ? 'bg-[#d8343f]' : 'bg-ink'}`}
        >
          {label}
        </button>
      </div>
    </div>
  )
}

/** One line at the bottom: what you're holding, what just happened, or what is happening. */
function RrChip() {
  const t = useT()
  const held = useRate((s) => s.held)
  const notice = useRate((s) => s.notice)
  const pouring = useRate((s) => s.pouring)
  const cyl = useRate((s) => s.cyl.thio + s.cyl.water)
  const placeFlask = useRate((s) => s.placeFlask)
  const [, tick] = useState(0)
  useEffect(() => {
    if (!notice) return
    const tm = window.setTimeout(() => tick((n) => n + 1), 4200)
    return () => window.clearTimeout(tm)
  }, [notice])
  if (pouring) return <StatusChip text={`${t('el.chip.pouring')} ${fmtVol(Math.round(cyl * 2) / 2)} cm³ · ${t('rr.chip.letGo')}`} />
  if (notice && Date.now() - notice.at < 4000) return <StatusChip text={t(`rr.n.${notice.key}`)} />
  if (held === 'flask')
    return (
      <StatusChip
        text={`${t('sl.chip.holding').replace('{what}', t('rr.part.flask'))} · ${t('rr.chip.flask')}`}
        action={{ label: t('rr.hand.putOnPaper'), onClick: () => placeFlask('paper') }}
      />
    )
  return null
}

export default function RateLab() {
  const t = useT()
  const about = useAbout('rr')
  const view = useRate((s) => s.view)
  const setView = useRate((s) => s.setView)
  const showLabels = useRate((s) => s.showLabels)
  const toggleLabels = useRate((s) => s.toggleLabels)
  const zoom = useRate((s) => s.zoom)
  const pan = useRate((s) => s.pan)
  const panelOpen = useRate((s) => s.panelOpen)
  const panelTab = useRate((s) => s.panelTab)
  const togglePanel = useRate((s) => s.togglePanel)
  const goggles = useRate((s) => s.goggles)
  const putOnAt = useRate((s) => s.gogglesPutOnAt)
  const toggleGoggles = useRate((s) => s.toggleGoggles)
  const resetAll = useRate((s) => s.resetAll)
  const runCount = useRate((s) => s.runs.filter((r) => r.recorded != null).length)

  const views: { id: RrView; label: string }[] = [
    { id: 'overview', label: t('lab.view.overview') },
    { id: 'flask', label: t('rr.view.flask') },
    { id: 'top', label: t('rr.view.top') },
  ]
  const onToggle = (open: boolean, tab: 'guide' | 'results') => togglePanel(open, tab)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 md:px-8">
      <LabBackBar title={t('exp.rate-of-reaction.title')} subject={t('subject.chemistry')} />

      <section className="relative isolate h-[74vh] min-h-[460px] overflow-hidden rounded-3xl ring-1 ring-line lg:h-[calc(100vh-9.5rem)]">
        <Suspense fallback={<Loading />}>
          <RateScene />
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
            <RestartButton onRestart={resetAll} question={t('rr.restart.q')} />
            <CameraMenu views={views} view={view} onView={setView} showLabels={showLabels} onToggleLabels={toggleLabels} />
          </div>
        </div>
        <GogglesView on={goggles} putOnAt={putOnAt} onToggle={toggleGoggles} />
        <RrAlerts />
        <RrChip />
        <div className={panelOpen ? 'md:hidden' : ''}>
          <StopwatchHud />
          <ZoomPad onZoom={zoom} onMove={pan} />
        </div>
        <IntroCard
          storageKey="mm-rr-intro"
          about={about}
          title={t('rr.intro.title')}
          accent={t('rr.intro.accent')}
          lines={[t('rr.intro.l1'), t('rr.intro.l2'), t('rr.intro.l3')]}
          onGuide={() => togglePanel(true, 'guide')}
        />
        <LabDrawer
          open={panelOpen}
          tab={panelTab}
          count={runCount}
          onToggle={onToggle}
          resultsLabel={t('sl.notebook')}
          guide={<RateGuide />}
          results={<RateNotebook />}
        />
      </section>
    </div>
  )
}
