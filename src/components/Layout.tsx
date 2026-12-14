import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { APP_NAME } from '../config/app'
import { useLangStore, useT } from '../i18n/useLang'
import { useUi } from '../store/ui'

function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden="true">
      <path d="M12 4h8M13.5 4v8L6.2 25.2A2.2 2.2 0 0 0 8.1 28.5h15.8a2.2 2.2 0 0 0 1.9-3.3L18.5 12V4" fill="#fbf8f3" stroke="#1f2547" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M9.4 20.5h13.2l2.4 4.6a1.6 1.6 0 0 1-1.4 2.4H8.4A1.6 1.6 0 0 1 7 25.1z" fill="#f2a5b8" />
      <circle cx="14" cy="17" r="1.2" fill="#c98b2b" />
      <circle cx="17.5" cy="15" r="0.9" fill="#a9d3b8" />
    </svg>
  )
}

const pill =
  'grid h-10 min-w-10 place-items-center rounded-full bg-white px-3 text-sm font-semibold text-ink shadow-sm ring-1 ring-line hover:bg-paper-2'

export default function Layout() {
  const t = useT()
  const toggleLang = useLangStore((s) => s.toggle)
  const { motionOff, largeText, toggleMotion, toggleLargeText } = useUi()

  const location = useLocation()
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-4 py-2 text-sm font-semibold transition ${
      isActive ? 'bg-ink text-white' : 'text-ink-soft hover:bg-white'
    }`

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-40 print:hidden border-b border-line/70 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
          <NavLink to="/" className="flex items-center gap-2">
            <Logo />
            <span className="text-xl font-extrabold tracking-tight text-ink">{APP_NAME}</span>
          </NavLink>

          <nav className="order-3 flex w-full items-center gap-1 md:order-2 md:w-auto">
            <NavLink to="/" end className={linkClass}>{t('nav.home')}</NavLink>
            <NavLink to="/labs" className={({ isActive }) => linkClass({ isActive: isActive || location.pathname.startsWith('/lab/') })}>{t('nav.lab')}</NavLink>
            <NavLink to="/report" className={({ isActive }) => linkClass({ isActive: isActive || location.pathname.startsWith('/report') })}>{t('nav.report')}</NavLink>
          </nav>

          <div className="order-2 flex items-center gap-2 md:order-3">
            <button
              onClick={toggleMotion}
              className={pill}
              aria-pressed={motionOff}
              title={motionOff ? t('ui.play') : t('ui.pause')}
              aria-label={motionOff ? t('ui.play') : t('ui.pause')}
            >
              {motionOff ? '▶' : '❚❚'}
            </button>
            <button
              onClick={toggleLargeText}
              className={`${pill} ${largeText ? 'bg-butter' : ''}`}
              aria-pressed={largeText}
              title={t('ui.textSize')}
              aria-label={t('ui.textSize')}
            >
              A+
            </button>
            <button onClick={toggleLang} className={pill} aria-label={t('lang.label')} title={t('lang.label')}>
              {t('lang.toggle')}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-line bg-paper-2/60 print:hidden">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-4 py-6 text-sm text-ink-soft md:flex-row md:items-center md:px-8">
          <span className="font-bold text-ink">{APP_NAME}</span>
          <span>{t('home.footer')}</span>
        </div>
      </footer>
    </div>
  )
}
