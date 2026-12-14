import { Link } from 'react-router-dom'
import { useT } from '../i18n/useLang'

/** Small line above a lab with the lab's name (the back button lives inside the lab). */
export default function LabBackBar({ title, subject }: { title: string; subject: string }) {
  return (
    <p className="text-sm text-ink-soft lg:col-span-2">
      <span className="font-semibold text-gold">{subject}</span> · <span className="font-semibold text-ink">{title}</span>
    </p>
  )
}

/** "← All labs" button shown inside the 3D lab, so it is always in view while working. */
export function LabBackButton() {
  const t = useT()
  return (
    <Link
      to="/labs"
      aria-label={t('lab.back')}
      title={t('lab.back')}
      className="pointer-events-auto inline-flex h-10 items-center gap-1.5 rounded-full bg-white/95 px-3.5 text-sm font-semibold text-ink shadow-sm ring-1 ring-line hover:bg-white"
    >
      <span aria-hidden="true">←</span>
      <span className="hidden sm:inline">{t('lab.back')}</span>
    </Link>
  )
}
