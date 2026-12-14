import { Link } from 'react-router-dom'
import { useT } from '../i18n/useLang'

/** Top row on every lab page: a clear way back to the lab list, plus the lab's name. */
export default function LabBackBar({ title, subject }: { title: string; subject: string }) {
  const t = useT()
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 lg:col-span-2">
      <Link
        to="/labs"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-ink shadow-sm ring-1 ring-line hover:bg-paper-2"
      >
        <span aria-hidden="true">←</span> {t('lab.back')}
      </Link>
      <span className="text-sm text-ink-soft">
        <span className="font-semibold text-gold">{subject}</span> · <span className="font-semibold text-ink">{title}</span>
      </span>
    </div>
  )
}
