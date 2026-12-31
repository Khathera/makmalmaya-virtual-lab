import { lazy, Suspense, useEffect, useState } from 'react'
import { useT } from '../i18n/useLang'
import { E0 } from '../sim/cell'
import { setMuted } from '../sim/sound'
import { circuitOk, emfOf, useCell, type ClView } from '../store/cell'
import LabBackBar, { LabBackButton } from '../components/LabBackBar'
import { AboutButton, CameraMenu, DrawerButtons, IntroCard, LabDrawer, RestartButton, StatusChip, useAbout, ZoomPad } from '../components/LabChrome'
import { Alert } from '../components/lab/MistakeAlerts'
import { GogglesView } from '../components/alkali/GogglesOverlay'
import { CellGuide, CellHud, CellNotebook, CellSound } from '../components/cell/CellPanels'
import ElectronZoom from '../components/cell/ElectronZoom'
import Icon from '../components/Icon'

const CellScene = lazy(() => import('../components/cell/CellScene'))

function Loading() {
  const t = useT()
  return (
    <div className="grid h-full w-full place-items-center">
      <span className="text-2xl text-ink-soft">{t('lab.loading')}</span>
    </div>
  )
}

function ClAlerts() {
  const alerts = useCell((s) => s.alerts)
  const dismiss = useCell((s) => s.dismissAlert)
  if (alerts.length === 0) return null
  const a = alerts[alerts.length - 1]
  return (
    <div className="pointer-events-none absolute top-24 left-3 z-30 w-[min(18rem,40%)] md:top-16">
      <Alert key={a.id} id={a.id} type={a.type} good={a.good} extra={alerts.length - 1} dismiss={dismiss} />
    </div>
  )
}

function ClChip() {
  const t = useT()
  const notice = useCell((s) => s.notice)
  const held = useCell((s) => s.held)
  const [, tick] = useState(0)
  useEffect(() => {
    if (!notice) return
    const tm = window.setTimeout(() => tick((n) => n + 1), 4200)
    return () => window.clearTimeout(tm)
  }, [notice])
  const putBack = () => {
    const s = useCell.getState()
    if (s.held?.kind === 'strip') s.clickStrip(s.held.metal)
    else if (s.held?.kind === 'bridge') s.clickPaper()
    else if (s.held?.kind === 'lead') s.clickLead(s.held.lead)
  }
  if (notice && Date.now() - notice.at < 4000) return <StatusChip text={t(`cl.n.${notice.key}`).replace('{v}', notice.value ?? '')} />
  if (held) {
    const what =
      held.kind === 'strip' ? t(`cl.metal.${held.metal}`) : held.kind === 'bridge' ? t('cl.part.paper') : t(held.lead === 'red' ? 'cl.hand.red' : 'cl.hand.black')
    const next = held.kind === 'strip' ? t('cl.chip.strip') : held.kind === 'bridge' ? t('cl.chip.bridge') : t('cl.chip.lead')
    return <StatusChip text={`${t('sl.chip.holding').replace('{what}', what)} · ${next}`} action={{ label: t('el.hand.putBack'), onClick: putBack }} />
  }
  return null
}

function SoundButton() {
  const t = useT()
  const on = useCell((s) => s.soundOn)
  const toggle = useCell((s) => s.toggleSound)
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

function Zoom() {
  const open = useCell((s) => s.zoomOpen)
  const setOpen = useCell((s) => s.setZoomOpen)
  const L = useCell((s) => s.beakers.L?.metal)
  const R = useCell((s) => s.beakers.R?.metal)
  const working = useCell((s) => circuitOk(s) && emfOf(s) > 0)
  if (!open) return null
  // the cell on the bench if both strips are in and different, else the Daniell cell
  const pair = L && R && L !== R ? (E0[L] < E0[R] ? [L, R] : [R, L]) : (['Zn', 'Cu'] as const)
  const built = !!(L && R && L !== R)
  return <ElectronZoom neg={pair[0]} pos={pair[1]} working={built ? working : true} onClose={() => setOpen(false)} />
}

export default function CellLab() {
  const t = useT()
  const about = useAbout('cl')
  const view = useCell((s) => s.view)
  const setView = useCell((s) => s.setView)
  const showLabels = useCell((s) => s.showLabels)
  const toggleLabels = useCell((s) => s.toggleLabels)
  const zoom = useCell((s) => s.zoom)
  const pan = useCell((s) => s.pan)
  const panelOpen = useCell((s) => s.panelOpen)
  const panelTab = useCell((s) => s.panelTab)
  const togglePanel = useCell((s) => s.togglePanel)
  const goggles = useCell((s) => s.goggles)
  const putOnAt = useCell((s) => s.gogglesPutOnAt)
  const toggleGoggles = useCell((s) => s.toggleGoggles)
  const resetAll = useCell((s) => s.resetAll)
  const runCount = useCell((s) => s.runs.length)

  // this lab's sound switch decides (other labs keep their own)
  useEffect(() => {
    setMuted(!useCell.getState().soundOn)
    return () => setMuted(false)
  }, [])

  const views: { id: ClView; label: string }[] = [
    { id: 'overview', label: t('lab.view.overview') },
    { id: 'cell', label: t('cl.view.cell') },
  ]
  const onToggle = (open: boolean, tab: 'guide' | 'results') => togglePanel(open, tab)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 md:px-8">
      <LabBackBar title={t('exp.voltaic-cell.title')} subject={t('subject.chemistry')} />

      <section className="relative isolate h-[74vh] min-h-[460px] overflow-hidden rounded-3xl ring-1 ring-line lg:h-[calc(100vh-9.5rem)]">
        <Suspense fallback={<Loading />}>
          <CellScene />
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
            <RestartButton onRestart={resetAll} question={t('cl.restart.q')} />
            <CameraMenu views={views} view={view} onView={setView} showLabels={showLabels} onToggleLabels={toggleLabels} />
            <SoundButton />
          </div>
        </div>
        <GogglesView on={goggles} putOnAt={putOnAt} onToggle={toggleGoggles} />
        <ClAlerts />
        <ClChip />
        <CellSound />
        <div className={panelOpen ? 'md:hidden' : ''}>
          <CellHud />
          <ZoomPad onZoom={zoom} onMove={pan} />
        </div>
        <Zoom />
        <IntroCard
          storageKey="mm-cl-intro"
          about={about}
          title={t('cl.intro.title')}
          accent={t('cl.intro.accent')}
          lines={[t('cl.intro.l1'), t('cl.intro.l2'), t('cl.intro.l3')]}
          onGuide={() => togglePanel(true, 'guide')}
        />
        <LabDrawer
          open={panelOpen}
          tab={panelTab}
          count={runCount}
          onToggle={onToggle}
          resultsLabel={t('sl.notebook')}
          guide={<CellGuide />}
          results={<CellNotebook />}
        />
      </section>
    </div>
  )
}
