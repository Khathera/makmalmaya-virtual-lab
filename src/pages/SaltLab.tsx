import { lazy, Suspense, useEffect, useState } from 'react'
import { useT } from '../i18n/useLang'
import { useSalt, type SaltView } from '../store/salt'
import LabBackBar, { LabBackButton } from '../components/LabBackBar'
import { CameraMenu, DrawerButtons, IntroCard, LabDrawer, RestartButton, StatusChip, AboutButton, useAbout, ZoomPad } from '../components/LabChrome'
import { Alert } from '../components/lab/MistakeAlerts'
import { GogglesView } from '../components/alkali/GogglesOverlay'
import SaltNotebook, { SaltGuide } from '../components/salt/SaltNotebook'

const SaltScene = lazy(() => import('../components/salt/SaltScene'))

function Loading() {
  const t = useT()
  return (
    <div className="grid h-full w-full place-items-center">
      <span className="font-pen text-2xl text-ink-soft">{t('lab.loading')}</span>
    </div>
  )
}

function SaltAlerts() {
  const alerts = useSalt((s) => s.alerts)
  const dismiss = useSalt((s) => s.dismissAlert)
  if (alerts.length === 0) return null
  const a = alerts[alerts.length - 1]
  return (
    <div className="pointer-events-none absolute top-24 left-3 z-30 w-[min(18rem,40%)] md:top-16">
      <Alert key={a.id} id={a.id} type={a.type} good={a.good} extra={alerts.length - 1} dismiss={dismiss} />
    </div>
  )
}

/** Red flash when alkali spits without goggles. */
function HurtFlash() {
  const hurtAt = useSalt((s) => s.hurtAt)
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!hurtAt) return
    setOn(true)
    const timer = window.setTimeout(() => setOn(false), 180)
    return () => window.clearTimeout(timer)
  }, [hurtAt])
  if (!hurtAt) return null
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-20 rounded-3xl transition-opacity ease-out motion-reduce:transition-none"
      style={{
        opacity: on ? 1 : 0,
        transitionDuration: on ? '80ms' : '1400ms',
        boxShadow: 'inset 0 0 140px 50px rgba(216,52,63,0.75)',
        background: 'rgba(216,52,63,0.18)',
      }}
    />
  )
}

function SaltChip() {
  const t = useT()
  const held = useSalt((s) => s.held)
  const hold = useSalt((s) => s.hold)
  const tubes = useSalt((s) => s.tubes)
  const solved = useSalt((s) => s.solved)
  const rinse = useSalt((s) => s.rinse)
  if (held) {
    const what = held === 'sample' ? t('sl.sampleShort') : t(`sl.r.${held}`)
    return (
      <StatusChip
        text={`${t('sl.chip.holding').replace('{what}', what)} · ${held === 'sample' ? t('sl.chip.sample') : t('sl.chip.drop')}`}
        action={{ label: t('ak.hand.putDown'), onClick: () => hold(null) }}
      />
    )
  }
  if (solved) return <StatusChip text={t('sl.chip.solved')} />
  const used = tubes.filter((x) => x.drops.NaOH + x.drops.NH3 + x.drops.KI > 0).length
  if (used === tubes.length) return <StatusChip text={t('sl.chip.allUsed')} action={{ label: t('sl.rinse'), onClick: rinse }} />
  return null
}

export default function SaltLab() {
  const t = useT()
  const about = useAbout('sl')
  const view = useSalt((s) => s.view)
  const setView = useSalt((s) => s.setView)
  const showLabels = useSalt((s) => s.showLabels)
  const toggleLabels = useSalt((s) => s.toggleLabels)
  const zoom = useSalt((s) => s.zoom)
  const pan = useSalt((s) => s.pan)
  const panelOpen = useSalt((s) => s.panelOpen)
  const panelTab = useSalt((s) => s.panelTab)
  const togglePanel = useSalt((s) => s.togglePanel)
  const goggles = useSalt((s) => s.goggles)
  const putOnAt = useSalt((s) => s.gogglesPutOnAt)
  const toggleGoggles = useSalt((s) => s.toggleGoggles)
  const resetAll = useSalt((s) => s.resetAll)
  const notebookCount = useSalt((s) => Object.values(s.notebook).filter((r) => r?.few).length)

  const views: { id: SaltView; label: string }[] = [
    { id: 'overview', label: t('lab.view.overview') },
    { id: 'tubes', label: t('sl.view.tubes') },
    { id: 'bottles', label: t('sl.view.bottles') },
  ]
  const onToggle = (open: boolean, tab: 'guide' | 'results') => togglePanel(open, tab)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 md:px-8">
      <LabBackBar title={t('exp.mystery-salt.title')} subject={`${t('subject.chemistry')} · ${t('home.form')} 4`} />

      <section className="relative isolate h-[74vh] min-h-[460px] overflow-hidden rounded-3xl ring-1 ring-line lg:h-[calc(100vh-9.5rem)]">
        <Suspense fallback={<Loading />}>
          <SaltScene />
        </Suspense>
        <div
          className={`pointer-events-none absolute top-3 left-3 z-20 flex flex-wrap items-start justify-between gap-2 ${
            panelOpen ? 'right-3 max-md:hidden md:right-[384px]' : 'right-3'
          }`}
        >
          <div className="pointer-events-auto flex gap-2">
            <LabBackButton />
            <DrawerButtons
              open={panelOpen}
              tab={panelTab}
              count={notebookCount}
              onToggle={onToggle}
              resultsLabel={t('sl.notebook')}
            />
          </div>
          <div className={`pointer-events-auto flex gap-2 ${panelOpen ? 'max-lg:hidden' : ''}`}>
            <AboutButton />
            <RestartButton onRestart={resetAll} question={t('sl.restart.q')} />
            <CameraMenu views={views} view={view} onView={setView} showLabels={showLabels} onToggleLabels={toggleLabels} />
          </div>
        </div>
        <GogglesView on={goggles} putOnAt={putOnAt} onToggle={toggleGoggles} />
        <HurtFlash />
        <SaltAlerts />
        <SaltChip />
        <div className={panelOpen ? 'md:hidden' : ''}>
          <ZoomPad onZoom={zoom} onMove={pan} />
        </div>
        <IntroCard
          storageKey="mm-salt-intro"
          about={about}
          title={t('sl.intro.title')}
          accent={t('sl.intro.accent')}
          lines={[t('sl.intro.l1'), t('sl.intro.l2'), t('sl.intro.l3')]}
          onGuide={() => togglePanel(true, 'guide')}
        />
        <LabDrawer
          open={panelOpen}
          tab={panelTab}
          count={notebookCount}
          onToggle={onToggle}
          resultsLabel={t('sl.notebook')}
          guide={<SaltGuide />}
          results={<SaltNotebook />}
        />
      </section>
    </div>
  )
}
