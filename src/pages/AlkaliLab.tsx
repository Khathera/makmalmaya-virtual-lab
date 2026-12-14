import { lazy, Suspense } from 'react'
import { useT } from '../i18n/useLang'
import { useAlkali, type AlkaliView } from '../store/alkali'
import LabBackBar from '../components/LabBackBar'
import AlkaliGuide from '../components/alkali/AlkaliGuide'
import ActionPanel from '../components/alkali/ActionPanel'
import GogglesOverlay from '../components/alkali/GogglesOverlay'
import AlkaliAlerts, { HurtFlash } from '../components/alkali/AlkaliAlerts'

const AlkaliScene = lazy(() => import('../components/alkali/AlkaliScene'))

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
  const view = useAlkali((s) => s.view)
  const setView = useAlkali((s) => s.setView)
  const showLabels = useAlkali((s) => s.showLabels)
  const toggleLabels = useAlkali((s) => s.toggleLabels)
  const views: { id: AlkaliView; label: string }[] = [
    { id: 'overview', label: t('lab.view.overview') },
    { id: 'trough', label: t('ak.view.trough') },
    { id: 'bottles', label: t('ak.view.bottles') },
    { id: 'tile', label: t('ak.view.tile') },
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
      <SoundButton />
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

function SoundButton() {
  const t = useT()
  const on = useAlkali((s) => s.soundOn)
  const toggle = useAlkali((s) => s.toggleSound)
  return (
    <button
      onClick={toggle}
      aria-pressed={on}
      title={on ? t('ak.sound.off') : t('ak.sound.on')}
      aria-label={on ? t('ak.sound.off') : t('ak.sound.on')}
      className="rounded-full bg-white/95 px-3 py-2 text-sm font-semibold text-ink shadow-sm ring-1 ring-line hover:bg-white"
    >
      {on ? '🔊' : '🔇'}
    </button>
  )
}

function ZoomButtons() {
  const t = useT()
  const zoom = useAlkali((s) => s.zoom)
  const pan = useAlkali((s) => s.pan)
  const btn =
    'grid h-11 w-11 place-items-center rounded-full bg-white/95 text-xl font-bold text-ink shadow-sm ring-1 ring-line hover:bg-white'
  return (
    <div className="absolute right-3 bottom-10 z-20 flex flex-col gap-2">
      <div className="flex gap-2">
        <button className={btn} onClick={() => pan(-0.8)} aria-label={t('ak.moveLeft')} title={t('ak.moveLeft')}>
          ◀
        </button>
        <button className={btn} onClick={() => pan(0.8)} aria-label={t('ak.moveRight')} title={t('ak.moveRight')}>
          ▶
        </button>
      </div>
      <div className="flex justify-end gap-2">
        <button className={btn} onClick={() => zoom(0.75)} aria-label={t('lab.zoomIn')} title={t('lab.zoomIn')}>
          ＋
        </button>
        <button className={btn} onClick={() => zoom(1.33)} aria-label={t('lab.zoomOut')} title={t('lab.zoomOut')}>
          －
        </button>
      </div>
    </div>
  )
}

export default function AlkaliLab() {
  const t = useT()

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-4 px-4 py-4 md:px-8 lg:grid-cols-[minmax(0,1fr)_360px]">
      <LabBackBar title={t('exp.alkali-metals.title')} subject={`${t('subject.chemistry')} · ${t('home.form')} 4`} />
      <AlkaliGuide />

      {/* 3D lab */}
      <section className="relative h-[62vh] min-h-[420px] overflow-hidden rounded-3xl ring-1 ring-line lg:h-[calc(100vh-15rem)]">
        <Suspense fallback={<Loading />}>
          <AlkaliScene />
        </Suspense>
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-start justify-between gap-2">
          <ViewButtons />
        </div>
        <GogglesOverlay />
        <HurtFlash />
        <AlkaliAlerts />
        <ZoomButtons />
        <p className="pointer-events-none absolute right-32 bottom-3 left-3 text-left text-xs text-ink-soft md:text-center">
          {t('ak.hint')}
        </p>
      </section>

      {/* Side panel */}
      <aside className="flex flex-col gap-4 lg:max-h-[calc(100vh-15rem)] lg:overflow-y-auto lg:pr-1">
        <ActionPanel />
        <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
          <div className="text-sm font-semibold text-gold">
            {t('subject.chemistry')} · {t('home.form')} 4
          </div>
          <h1 className="mt-1 text-2xl font-bold text-ink">{t('exp.alkali-metals.title')}</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{t('ak.aim')}</p>
        </div>

        <div className="rounded-3xl bg-pink/30 p-5 ring-1 ring-line">
          <h2 className="font-bold text-ink">⚠️ {t('ak.safety.title')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink">{t('ak.safety.body')}</p>
        </div>

        <div className="rounded-3xl bg-white p-5 ring-1 ring-line">
          <h2 className="font-bold text-ink">{t('ak.apparatus')}</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{t('ak.apparatusList')}</p>
        </div>
      </aside>
    </div>
  )
}
