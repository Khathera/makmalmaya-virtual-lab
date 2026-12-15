import { lazy, Suspense, useEffect, useState } from 'react'
import { useT } from '../i18n/useLang'
import { FILL_OK, isRunning, useElectro, type ElView } from '../store/electro'
import LabBackBar, { LabBackButton } from '../components/LabBackBar'
import { CameraMenu, DrawerButtons, IntroCard, LabDrawer, RestartButton, StatusChip, AboutButton, useAbout, ZoomPad } from '../components/LabChrome'
import { Alert } from '../components/lab/MistakeAlerts'
import { GogglesView } from '../components/alkali/GogglesOverlay'
import { ElectroGuide, ElectroNotebook, simMinutes } from '../components/electro/ElectroPanels'

const ElectroScene = lazy(() => import('../components/electro/ElectroScene'))

function Loading() {
  const t = useT()
  return (
    <div className="grid h-full w-full place-items-center">
      <span className="font-pen text-2xl text-ink-soft">{t('lab.loading')}</span>
    </div>
  )
}

function ElAlerts() {
  const alerts = useElectro((s) => s.alerts)
  const dismiss = useElectro((s) => s.dismissAlert)
  if (alerts.length === 0) return null
  const a = alerts[alerts.length - 1]
  return (
    <div className="pointer-events-none absolute top-24 left-3 z-30 w-[min(18rem,40%)] md:top-16">
      <Alert key={a.id} id={a.id} type={a.type} good={a.good} extra={alerts.length - 1} dismiss={dismiss} />
    </div>
  )
}

/** One line at the bottom: what you're holding, what just happened, or what is running. */
function ElChip() {
  const t = useT()
  const held = useElectro((s) => s.held)
  const hold = useElectro((s) => s.hold)
  const notice = useElectro((s) => s.notice)
  const running = useElectro(isRunning)
  const high = useElectro((s) => s.high)
  const seconds = useElectro((s) => s.runs.find((r) => r.id === s.runId)?.seconds ?? 0)
  const pouring = useElectro((s) => s.pouring)
  const fill = useElectro((s) => s.cellFill)
  const [, tick] = useState(0)
  useEffect(() => {
    if (!notice) return
    const tm = window.setTimeout(() => tick((n) => n + 1), 4200)
    return () => window.clearTimeout(tm)
  }, [notice])
  if (pouring)
    return (
      <StatusChip
        text={`${t('el.chip.pouring')} ${Math.round(fill)} cm³ · ${
          fill < FILL_OK[0] ? t('el.chip.keepPouring') : fill <= FILL_OK[1] ? t('el.chip.letGo') : t('el.chip.tooMuch')
        }`}
      />
    )
  if (notice && Date.now() - notice.at < 4000) return <StatusChip text={t(`el.n.${notice.key}`)} />
  if (held) {
    const name =
      held === 'tube'
        ? t('el.tube')
        : held === 'sandpaper'
          ? t('el.sandpaper')
          : held === 'glowing' || held === 'lighted' || held === 'litmus'
            ? t(`el.tester.${held}`)
            : t(`el.e.${held}`)
    return (
      <StatusChip
        text={`${t('sl.chip.holding').replace('{what}', name)} · ${t(`el.chip.${held === 'carbonA' || held === 'carbonB' || held === 'copper' || held === 'key' ? 'electrode' : held}`)}`}
        action={{ label: t('ak.hand.putDown'), onClick: () => hold(null) }}
      />
    )
  }
  if (running) return <StatusChip text={`${t('el.chip.running')} · ${simMinutes(seconds)} min · ${high ? '1.20' : '0.40'} A`} />
  return null
}

export default function ElectroLab() {
  const t = useT()
  const about = useAbout('el')
  const view = useElectro((s) => s.view)
  const setView = useElectro((s) => s.setView)
  const showLabels = useElectro((s) => s.showLabels)
  const toggleLabels = useElectro((s) => s.toggleLabels)
  const zoom = useElectro((s) => s.zoom)
  const pan = useElectro((s) => s.pan)
  const panelOpen = useElectro((s) => s.panelOpen)
  const panelTab = useElectro((s) => s.panelTab)
  const togglePanel = useElectro((s) => s.togglePanel)
  const goggles = useElectro((s) => s.goggles)
  const putOnAt = useElectro((s) => s.gogglesPutOnAt)
  const toggleGoggles = useElectro((s) => s.toggleGoggles)
  const resetAll = useElectro((s) => s.resetAll)
  const runCount = useElectro((s) => s.runs.length)

  const views: { id: ElView; label: string }[] = [
    { id: 'overview', label: t('lab.view.overview') },
    { id: 'cell', label: t('el.view.cell') },
    { id: 'supply', label: t('el.view.supply') },
  ]
  const onToggle = (open: boolean, tab: 'guide' | 'results') => togglePanel(open, tab)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 md:px-8">
      <LabBackBar title={t('exp.electrolysis.title')} subject={t('subject.chemistry')} />

      <section className="relative isolate h-[74vh] min-h-[460px] overflow-hidden rounded-3xl ring-1 ring-line lg:h-[calc(100vh-9.5rem)]">
        <Suspense fallback={<Loading />}>
          <ElectroScene />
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
            <RestartButton onRestart={resetAll} question={t('el.restart.q')} />
            <CameraMenu views={views} view={view} onView={setView} showLabels={showLabels} onToggleLabels={toggleLabels} />
          </div>
        </div>
        <GogglesView on={goggles} putOnAt={putOnAt} onToggle={toggleGoggles} />
        <ElAlerts />
        <ElChip />
        <div className={panelOpen ? 'md:hidden' : ''}>
          <ZoomPad onZoom={zoom} onMove={pan} />
        </div>
        <IntroCard
          storageKey="mm-el-intro"
          about={about}
          title={t('el.intro.title')}
          accent={t('el.intro.accent')}
          lines={[t('el.intro.l1'), t('el.intro.l2'), t('el.intro.l3')]}
          onGuide={() => togglePanel(true, 'guide')}
        />
        <LabDrawer
          open={panelOpen}
          tab={panelTab}
          count={runCount}
          onToggle={onToggle}
          resultsLabel={t('sl.notebook')}
          guide={<ElectroGuide />}
          results={<ElectroNotebook />}
        />
      </section>
    </div>
  )
}
