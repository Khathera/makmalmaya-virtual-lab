import { lazy, Suspense } from 'react'
import { useParams, Link } from 'react-router-dom'
import { TITRATION } from '../config/titration'
import { useT } from '../i18n/useLang'
import { useLab, type CameraView } from '../store/lab'

const LabScene = lazy(() => import('../components/lab/LabScene'))
const PhGraph = lazy(() => import('../components/lab/PhGraph'))
import Controls from '../components/lab/Controls'
import MistakeAlerts from '../components/lab/MistakeAlerts'
import ReadingCard from '../components/lab/ReadingCard'
import LabBackBar, { LabBackButton } from '../components/LabBackBar'
import GuideBar from '../components/lab/GuideBar'
import ResultsTable from '../components/lab/ResultsTable'
import { ConcordanceCard, DiagnosisPanel } from '../components/lab/DiagnosisPanel'

function Loading() {
  const t = useT()
  return (
    <div className="grid h-full w-full place-items-center">
      <span className="font-pen text-2xl text-ink-soft">{t('lab.loading')}</span>
    </div>
  )
}

function ViewButtons() {
  const t = useT()
  const view = useLab((s) => s.view)
  const setView = useLab((s) => s.setView)
  const showLabels = useLab((s) => s.showLabels)
  const toggleLabels = useLab((s) => s.toggleLabels)

  const views: { id: CameraView; label: string }[] = [
    { id: 'overview', label: t('lab.view.overview') },
    { id: 'burette', label: t('lab.view.burette') },
    { id: 'flask', label: t('lab.view.flask') },
  ]

  return (
    <div className="pointer-events-auto flex flex-wrap gap-2">
      {views.map((v) => (
        <button
          key={v.id}
          onClick={() => setView(v.id)}
          className={`rounded-full px-4 py-2 text-sm font-semibold shadow-sm ring-1 ring-line ${
            view === v.id ? 'bg-ink text-white' : 'bg-white/95 text-ink hover:bg-white'
          }`}
        >
          {v.label}
        </button>
      ))}
      <button
        onClick={toggleLabels}
        aria-pressed={showLabels}
        className="rounded-full bg-white/95 px-4 py-2 text-sm font-semibold text-ink shadow-sm ring-1 ring-line hover:bg-white"
      >
        {showLabels ? t('lab.labels.hide') : t('lab.labels.show')}
      </button>
    </div>
  )
}

function ZoomButtons() {
  const t = useT()
  const zoom = useLab((s) => s.zoom)
  const pan = useLab((s) => s.pan)
  const btn =
    'grid h-11 w-11 place-items-center rounded-full bg-white/95 text-xl font-bold text-ink shadow-sm ring-1 ring-line hover:bg-white'
  return (
    <div className="absolute right-3 bottom-10 flex flex-col gap-2">
      <button className={btn} onClick={() => pan(0.5)} aria-label={t('lab.moveUp')} title={t('lab.moveUp')}>
        ▲
      </button>
      <button className={btn} onClick={() => pan(-0.5)} aria-label={t('lab.moveDown')} title={t('lab.moveDown')}>
        ▼
      </button>
      <button className={btn} onClick={() => zoom(0.75)} aria-label={t('lab.zoomIn')} title={t('lab.zoomIn')}>
        ＋
      </button>
      <button className={btn} onClick={() => zoom(1.33)} aria-label={t('lab.zoomOut')} title={t('lab.zoomOut')}>
        －
      </button>
    </div>
  )
}

export default function Lab() {
  const t = useT()
  const { experimentId } = useParams()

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

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-4 px-4 py-4 md:px-8 lg:grid-cols-[minmax(0,1fr)_360px]">
      <LabBackBar title={t('exp.titration.title')} subject={`${t('subject.chemistry')} · ${t('home.form')} 4`} />
      <GuideBar />

      {/* 3D lab */}
      <section className="relative isolate h-[62vh] min-h-[420px] overflow-hidden rounded-3xl ring-1 ring-line lg:h-[calc(100vh-15rem)]">
        <Suspense fallback={<Loading />}>
          <LabScene />
        </Suspense>
        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start gap-2">
          <LabBackButton />
          <ViewButtons />
        </div>
        <ZoomButtons />
        <MistakeAlerts />
        <p className="pointer-events-none absolute right-16 bottom-3 left-3 text-left text-xs text-ink-soft md:text-center">
          {t('lab.hint')}
        </p>
      </section>

      {/* Side panel */}
      <aside className="flex flex-col gap-4 lg:max-h-[calc(100vh-15rem)] lg:overflow-y-auto lg:pr-1">
        <ReadingCard />
        <DiagnosisPanel />
        <Controls />
        <Suspense fallback={<div className="h-64 rounded-3xl bg-white ring-1 ring-line" />}>
          <PhGraph />
        </Suspense>
        <ResultsTable />
        <ConcordanceCard />
        <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
          <div className="text-sm font-semibold text-gold">
            {t('subject.chemistry')} · {t('home.form')} 4
          </div>
          <h1 className="mt-1 text-2xl font-bold text-ink">{t('exp.titration.title')}</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{t('lab.aim')}</p>
          <ul className="mt-4 space-y-1.5 text-sm text-ink">
            <li>
              <span className="font-semibold">{t('lab.flaskHas')}:</span> {TITRATION.alkali.volume.toFixed(2)} cm³{' '}
              {TITRATION.alkali.name} {TITRATION.alkali.concentration.toFixed(3)} mol dm⁻³ + {t('lab.indicator')}
            </li>
            <li>
              <span className="font-semibold">{t('lab.buretteHas')}:</span> {TITRATION.acid.name}{' '}
              {TITRATION.acid.concentration.toFixed(3)} mol dm⁻³
            </li>
          </ul>
        </div>
      </aside>
    </div>
  )
}
