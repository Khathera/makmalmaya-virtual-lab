import { lazy, Suspense, useEffect, useState } from 'react'
import { useT } from '../i18n/useLang'
import { useHeat, type HnView } from '../store/heat'
import LabBackBar, { LabBackButton } from '../components/LabBackBar'
import { AboutButton, CameraMenu, DrawerButtons, IntroCard, LabDrawer, RestartButton, StatusChip, useAbout, ZoomPad } from '../components/LabChrome'
import { Alert } from '../components/lab/MistakeAlerts'
import { GogglesView } from '../components/alkali/GogglesOverlay'
import { HeatGuide, HeatNotebook, PredictCard, ThermalLegend, ThermoHud } from '../components/heat/HeatPanels'
import ParticleZoom from '../components/heat/ParticleZoom'

const HeatScene = lazy(() => import('../components/heat/HeatScene'))

function Loading() {
  const t = useT()
  return (
    <div className="grid h-full w-full place-items-center">
      <span className="font-pen text-2xl text-ink-soft">{t('lab.loading')}</span>
    </div>
  )
}

function HnAlerts() {
  const alerts = useHeat((s) => s.alerts)
  const dismiss = useHeat((s) => s.dismissAlert)
  if (alerts.length === 0) return null
  const a = alerts[alerts.length - 1]
  return (
    <div className="pointer-events-none absolute top-24 left-3 z-30 w-[min(18rem,40%)] md:top-16">
      <Alert key={a.id} id={a.id} type={a.type} good={a.good} extra={alerts.length - 1} dismiss={dismiss} />
    </div>
  )
}

function HnChip() {
  const t = useT()
  const notice = useHeat((s) => s.notice)
  const pouring = useHeat((s) => s.pouring)
  const vol = useHeat((s) => (s.pouring === 'HCl' || s.pouring === 'CH3COOH' ? s.beaker.vol : s.cal.vol))
  const thermo = useHeat((s) => s.thermo)
  const clickThermo = useHeat((s) => s.clickThermo)
  const [, tick] = useState(0)
  useEffect(() => {
    if (!notice) return
    const tm = window.setTimeout(() => tick((n) => n + 1), 4200)
    return () => window.clearTimeout(tm)
  }, [notice])
  if (pouring) return <StatusChip text={`${t('el.chip.pouring')} ${Math.round(vol)} cm³ · ${t('hn.chip.letGo')}`} />
  if (notice && Date.now() - notice.at < 4000) return <StatusChip text={t(`hn.n.${notice.key}`).replace('{v}', notice.value ?? '')} />
  if (thermo === 'hand')
    return (
      <StatusChip
        text={`${t('sl.chip.holding').replace('{what}', t('hn.part.thermo'))} · ${t('hn.chip.thermo')}`}
        action={{ label: t('el.hand.putBack'), onClick: clickThermo }}
      />
    )
  return null
}

function Zoom() {
  const open = useHeat((s) => s.zoomOpen)
  const setOpen = useHeat((s) => s.setZoomOpen)
  // show the pair in the calorimeter, else the last run, else strong + strong
  const acid = useHeat((s) => s.beaker.reagent ?? s.runs.find((r) => r.id === s.runId)?.acid ?? s.runs.slice(-1)[0]?.acid ?? 'HCl')
  const alkali = useHeat((s) => s.cal.reagent ?? s.runs.slice(-1)[0]?.alkali ?? 'NaOH')
  if (!open) return null
  return <ParticleZoom acid={acid} alkali={alkali} onClose={() => setOpen(false)} />
}

export default function HeatLab() {
  const t = useT()
  const about = useAbout('hn')
  const view = useHeat((s) => s.view)
  const setView = useHeat((s) => s.setView)
  const showLabels = useHeat((s) => s.showLabels)
  const toggleLabels = useHeat((s) => s.toggleLabels)
  const zoom = useHeat((s) => s.zoom)
  const pan = useHeat((s) => s.pan)
  const panelOpen = useHeat((s) => s.panelOpen)
  const panelTab = useHeat((s) => s.panelTab)
  const togglePanel = useHeat((s) => s.togglePanel)
  const goggles = useHeat((s) => s.goggles)
  const putOnAt = useHeat((s) => s.gogglesPutOnAt)
  const toggleGoggles = useHeat((s) => s.toggleGoggles)
  const resetAll = useHeat((s) => s.resetAll)
  const runCount = useHeat((s) => s.runs.filter((r) => r.recorded != null).length)

  const views: { id: HnView; label: string }[] = [
    { id: 'overview', label: t('lab.view.overview') },
    { id: 'cup', label: t('hn.view.cup') },
  ]
  const onToggle = (open: boolean, tab: 'guide' | 'results') => togglePanel(open, tab)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 md:px-8">
      <LabBackBar title={t('exp.neutralisation.title')} subject={t('subject.chemistry')} />

      <section className="relative isolate h-[74vh] min-h-[460px] overflow-hidden rounded-3xl ring-1 ring-line lg:h-[calc(100vh-9.5rem)]">
        <Suspense fallback={<Loading />}>
          <HeatScene />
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
            <RestartButton onRestart={resetAll} question={t('hn.restart.q')} />
            <CameraMenu views={views} view={view} onView={setView} showLabels={showLabels} onToggleLabels={toggleLabels} />
          </div>
        </div>
        <GogglesView on={goggles} putOnAt={putOnAt} onToggle={toggleGoggles} />
        <HnAlerts />
        <HnChip />
        <div className={panelOpen ? 'md:hidden' : ''}>
          <ThermalLegend />
          <ThermoHud />
          <ZoomPad onZoom={zoom} onMove={pan} />
        </div>
        <PredictCard />
        <Zoom />
        <IntroCard
          storageKey="mm-hn-intro"
          about={about}
          title={t('hn.intro.title')}
          accent={t('hn.intro.accent')}
          lines={[t('hn.intro.l1'), t('hn.intro.l2'), t('hn.intro.l3')]}
          onGuide={() => togglePanel(true, 'guide')}
        />
        <LabDrawer
          open={panelOpen}
          tab={panelTab}
          count={runCount}
          onToggle={onToggle}
          resultsLabel={t('sl.notebook')}
          guide={<HeatGuide />}
          results={<HeatNotebook />}
        />
      </section>
    </div>
  )
}
