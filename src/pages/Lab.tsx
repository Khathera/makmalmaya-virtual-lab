import { lazy, Suspense } from 'react'
import { useParams, Link } from 'react-router-dom'
import { SAMPLE, TITRATION } from '../config/titration'
import { useT } from '../i18n/useLang'
import { useLab, type CameraView } from '../store/lab'
import Controls from '../components/lab/Controls'
import AnswerReveal from '../components/lab/AnswerReveal'
import MistakeAlerts from '../components/lab/MistakeAlerts'
import ReadingCard from '../components/lab/ReadingCard'
import LabBackBar, { LabBackButton } from '../components/LabBackBar'
import GuideBar from '../components/lab/GuideBar'
import { BuretteCloseUp, PipetteCloseUp } from '../components/lab/BuretteCloseUp'
import ResultsTable from '../components/lab/ResultsTable'
import { ConcordanceCard, DiagnosisPanel } from '../components/lab/DiagnosisPanel'
import { CameraMenu, DrawerButtons, IntroCard, LabDrawer, RestartButton, StatusChip, AboutButton, useAbout, ZoomPad } from '../components/LabChrome'

const LabScene = lazy(() => import('../components/lab/LabScene'))
const PhGraph = lazy(() => import('../components/lab/PhGraph'))

function Loading() {
  const t = useT()
  return (
    <div className="grid h-full w-full place-items-center">
      <span className="font-pen text-2xl text-ink-soft">{t('lab.loading')}</span>
    </div>
  )
}

/** One short line: what's in your hand, a hint, or what to do now. */
function TitChip() {
  const t = useT()
  const held = useLab((s) => s.held)
  const notice = useLab((s) => s.notice)
  const prep = useLab((s) => s.prep)
  const alkaliFill = useLab((s) => s.alkaliFill)
  const indicatorFill = useLab((s) => s.indicatorFill)
  const flow = useLab((s) => s.flow)
  const final = useLab((s) => s.final)
  const hold = useLab((s) => s.hold)
  const pipetteVol = useLab((s) => s.pipetteVol)
  const resetTrial = useLab((s) => s.resetTrial)

  if (notice) return <StatusChip text={t(notice.key)} />
  if (held === 'pipette')
    return (
      <StatusChip
        text={t(pipetteVol > 0 ? 'tt.chip.pipetteFull' : 'tt.chip.pipette')}
        action={{ label: t('ak.hand.putDown'), onClick: () => hold(null) }}
      />
    )
  if (held === 'dropper') return <StatusChip text={t('tt.chip.dropper')} action={{ label: t('ak.hand.putDown'), onClick: () => hold(null) }} />
  if ((prep === 'alkali' && alkaliFill < 1) || (prep === 'ready' && indicatorFill < 1)) return <StatusChip text={t('tt.chip.adding')} />
  if (flow !== 'closed') return <StatusChip text={`${t('tt.chip.tapOpen')} · ${t(`ctl.flow.${flow}`)}`} />
  if (final) return <StatusChip text={t('tt.chip.done')} action={{ label: t('ctl.reset'), onClick: resetTrial }} />
  return null
}

/** Small lab-book note in the corner: this trial's readings. */
function ReadingNote() {
  const t = useT()
  const initial = useLab((s) => s.initial)
  const final = useLab((s) => s.final)
  const trialNo = useLab((s) => s.trialNo)
  const prep = useLab((s) => s.prep)
  const alkaliVolume = useLab((s) => s.alkaliVolume)
  if (prep === 'empty' && !initial) return null
  const name = trialNo === 0 ? t('trial.rough') : `${t('trial.trial')} ${trialNo}`
  const cell = (label: string, v: string) => (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[11px] text-ink-soft">{label}</span>
      <span className="font-hand text-lg leading-none text-[#24408e]">{v}</span>
    </div>
  )
  return (
    <div className="grid-paper pointer-events-none absolute bottom-14 left-3 z-10 w-44 rounded-2xl px-3 py-2 shadow-sm ring-1 ring-line md:bottom-3">
      <div className="text-[11px] font-semibold text-ink">{name}</div>
      {cell(t('read.naoh'), alkaliVolume.toFixed(2))}
      {cell(t('read.initial'), initial ? initial.value.toFixed(2) : '—')}
      {cell(t('read.final'), final ? final.value.toFixed(2) : '—')}
      {cell(t('read.used'), initial && final ? (final.value - initial.value).toFixed(2) : '—')}
    </div>
  )
}

function AboutTitration() {
  const t = useT()
  return (
    <details className="rounded-3xl bg-white p-4 ring-1 ring-line">
      <summary className="cursor-pointer text-sm font-semibold text-ink">{t('ak.about')}</summary>
      <div className="mt-3 space-y-2 text-sm leading-relaxed text-ink">
        <p>{t('lab.aim')}</p>
        <ul className="space-y-1 text-ink-soft">
          <li>
            <span className="font-semibold text-ink">{t('lab.flaskHas')}:</span> {TITRATION.alkali.volume.toFixed(2)} cm³{' '}
            {TITRATION.alkali.name} ({t('tt.unknown')} · {t('tt.sample')} {SAMPLE.code}) + {t('lab.indicator')}
          </li>
          <li>
            <span className="font-semibold text-ink">{t('lab.buretteHas')}:</span> {TITRATION.acid.name}{' '}
            {TITRATION.acid.concentration.toFixed(3)} mol dm⁻³
          </li>
        </ul>
      </div>
    </details>
  )
}

function ResultsPanel() {
  const t = useT()
  const results = useLab((s) => s.results)
  return (
    <>
      <ResultsTable />
      <ConcordanceCard />
      <DiagnosisPanel />
      <Suspense fallback={<div className="h-64 rounded-3xl bg-white ring-1 ring-line" />}>
        <PhGraph />
      </Suspense>
      {results.length > 0 && (
        <Link to="/report" className="inline-block rounded-full bg-gold px-4 py-2 text-sm font-semibold text-white hover:bg-gold/90">
          {t('read.viewReport')} →
        </Link>
      )}
    </>
  )
}

export default function Lab() {
  const t = useT()
  const about = useAbout('tt')
  const { experimentId } = useParams()
  const view = useLab((s) => s.view)
  const setView = useLab((s) => s.setView)
  const showLabels = useLab((s) => s.showLabels)
  const toggleLabels = useLab((s) => s.toggleLabels)
  const zoom = useLab((s) => s.zoom)
  const pan = useLab((s) => s.pan)
  const panelOpen = useLab((s) => s.panelOpen)
  const panelTab = useLab((s) => s.panelTab)
  const togglePanel = useLab((s) => s.togglePanel)
  const count = useLab((s) => s.results.length)

  if (experimentId !== 'titration') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <p className="text-lg text-ink-soft">{t('lab.notReady')}</p>
        <Link to="/labs" className="mt-6 inline-block rounded-full bg-ink px-5 py-2.5 font-semibold text-white">
          {t('home.viewAll')}
        </Link>
      </div>
    )
  }

  const views: { id: CameraView; label: string }[] = [
    { id: 'overview', label: t('lab.view.overview') },
    { id: 'bench', label: t('tt.view.bench') },
    { id: 'burette', label: t('tt.view.eye') },
    { id: 'flask', label: t('lab.view.flask') },
  ]
  const onToggle = (open: boolean, tab: 'guide' | 'results') => togglePanel(open, tab)

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 md:px-8">
      <LabBackBar title={t('exp.titration.title')} subject={t('subject.chemistry')} />

      <section className="relative isolate h-[74vh] min-h-[460px] overflow-hidden rounded-3xl ring-1 ring-line lg:h-[calc(100vh-9.5rem)]">
        <Suspense fallback={<Loading />}>
          <LabScene />
        </Suspense>
        <div
          className={`pointer-events-none absolute top-3 left-3 z-20 flex flex-wrap items-start justify-between gap-2 ${
            panelOpen ? 'right-3 max-md:hidden md:right-[384px]' : 'right-3'
          }`}
        >
          <div className="pointer-events-auto flex gap-2">
            <LabBackButton />
            <DrawerButtons open={panelOpen} tab={panelTab} count={count} onToggle={onToggle} />
          </div>
          <div className={`pointer-events-auto flex gap-2 ${panelOpen ? 'max-lg:hidden' : ''}`}>
            <AboutButton />
            <RestartButton onRestart={() => useLab.getState().resetAll()} question={t('tt.restart.q')} />
            <CameraMenu views={views} view={view} onView={setView} showLabels={showLabels} onToggleLabels={toggleLabels} />
          </div>
        </div>
        <MistakeAlerts />
        <BuretteCloseUp />
        <PipetteCloseUp />
        <ReadingNote />
        <TitChip />
        <div className={panelOpen ? 'md:hidden' : ''}>
          <ZoomPad onZoom={zoom} onMove={pan} vertical />
        </div>
        <IntroCard
          storageKey="mm-titration-intro"
          about={about}
          title={t('ak.intro.title')}
          accent={t('ak.intro.titleAccent')}
          lines={[t('tt.intro.l1'), t('tt.intro.l2'), t('tt.intro.l3')]}
          onGuide={() => togglePanel(true, 'guide')}
        />
        <LabDrawer
          open={panelOpen}
          tab={panelTab}
          count={count}
          onToggle={onToggle}
          guide={
            <>
              <GuideBar compact />
              <ReadingCard />
              <Controls />
              <AboutTitration />
              <AnswerReveal />
            </>
          }
          results={<ResultsPanel />}
        />
      </section>
    </div>
  )
}
