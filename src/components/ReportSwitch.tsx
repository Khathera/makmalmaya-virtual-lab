import { NavLink } from 'react-router-dom'
import { useT } from '../i18n/useLang'

/** Switch between the lab reports (one per lab). Hidden when printing. */
export default function ReportSwitch() {
  const t = useT()
  const cls = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-4 py-2 text-sm font-semibold ring-1 ${
      isActive ? 'bg-ink text-white ring-ink' : 'bg-white text-ink ring-line hover:bg-paper-2'
    }`
  return (
    <nav aria-label={t('report.choose')} className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
      <span className="mr-1 text-sm text-ink-soft">{t('report.choose')}:</span>
      <NavLink to="/report" end className={cls}>
        {t('exp.titration.title')}
      </NavLink>
      <NavLink to="/report/alkali-metals" className={cls}>
        {t('exp.alkali-metals.title')}
      </NavLink>
      <NavLink to="/report/mystery-salt" className={cls}>
        {t('exp.mystery-salt.title')}
      </NavLink>
      <NavLink to="/report/electrolysis" className={cls}>
        {t('exp.electrolysis.title')}
      </NavLink>
      <NavLink to="/report/rate-of-reaction" className={cls}>
        {t('exp.rate-of-reaction.title')}
      </NavLink>
      <NavLink to="/report/neutralisation" className={cls}>
        {t('exp.neutralisation.title')}
      </NavLink>
      <NavLink to="/report/voltaic-cell" className={cls}>
        {t('exp.voltaic-cell.title')}
      </NavLink>
      <NavLink to="/report/pendulum" className={cls}>
        {t('exp.pendulum.title')}
      </NavLink>
      <NavLink to="/report/real-depth" className={cls}>
        {t('exp.real-depth.title')}
      </NavLink>
      <NavLink to="/report/radioactivity" className={cls}>
        {t('exp.radioactivity.title')}
      </NavLink>
      <NavLink to="/report/photosynthesis" className={cls}>
        {t('exp.photosynthesis.title')}
      </NavLink>
    </nav>
  )
}
