import { NavLink, Outlet } from 'react-router-dom'
import { APP_NAME } from '../config/app'
import { useLangStore, useT } from '../i18n/useLang'

function FlaskIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M9 3h6M10 3v6L4.5 18.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 15h10" strokeLinecap="round" />
    </svg>
  )
}

export default function Layout() {
  const t = useT()
  const toggle = useLangStore((s) => s.toggle)

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${
      isActive ? 'bg-lab-100 text-lab-700' : 'text-slate-600 hover:bg-slate-100'
    }`

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <NavLink to="/" className="flex items-center gap-2 text-lab-700">
            <FlaskIcon />
            <span className="text-lg font-bold tracking-tight">{APP_NAME}</span>
          </NavLink>
          <nav className="flex items-center gap-1">
            <NavLink to="/" end className={linkClass}>{t('nav.home')}</NavLink>
            <NavLink to="/lab/titration" className={linkClass}>{t('nav.lab')}</NavLink>
            <NavLink to="/report" className={linkClass}>{t('nav.report')}</NavLink>
            <button
              onClick={toggle}
              className="ml-2 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100"
              aria-label="Switch language"
            >
              {t('lang.toggle')}
            </button>
          </nav>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  )
}
