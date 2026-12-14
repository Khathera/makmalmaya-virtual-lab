import { Link } from 'react-router-dom'
import { useT } from '../i18n/useLang'

/** "← Back to the lab" at the top of a report (keeps the student's progress). */
export function ReportBackBar({ to }: { to: string }) {
  const t = useT()
  return (
    <div className="mb-4 print:hidden">
      <Link
        to={to}
        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-ink shadow-sm ring-1 ring-line hover:bg-paper-2"
      >
        <span aria-hidden="true">←</span> {t('report.back')}
      </Link>
    </div>
  )
}

/** "My performance" summary at the top of a report: this student's own session. */
export function PerformanceBox({ rows }: { rows: [string, string][] }) {
  const t = useT()
  return (
    <section className="grid-paper mt-6 break-inside-avoid rounded-2xl p-4 ring-1 ring-line">
      <h2 className="text-sm font-bold tracking-wide text-ink uppercase">{t('perf.title')}</h2>
      <dl className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-3 border-b border-ink/10 py-1">
            <dt className="text-sm text-ink-soft">{k}</dt>
            <dd className="text-right font-hand text-lg leading-none text-[#24408e]">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
