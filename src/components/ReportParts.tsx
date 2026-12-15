import { useEffect, useState } from 'react'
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

/**
 * Download PDF + Print, both locked until the student has typed their name, so the
 * teacher always knows whose report it is. The PDF is made in the browser (no upload).
 */
export function ReportActions({
  name,
  labTitle,
  articleRef,
  note,
  printLabel,
  printBlocked,
}: {
  name: string
  labTitle: string
  articleRef: React.RefObject<HTMLElement | null>
  note: string
  printLabel: string
  printBlocked: string
}) {
  const t = useT()
  const [needName, setNeedName] = useState(false)
  const [busy, setBusy] = useState(false)
  const inFrame = typeof window !== 'undefined' && window.self !== window.top
  const hasName = name.trim().length > 0
  useEffect(() => {
    if (hasName) setNeedName(false)
  }, [hasName])

  const askName = () => {
    setNeedName(true)
    const el = document.getElementById(REPORT_NAME_ID) as HTMLInputElement | null
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    el?.focus({ preventScroll: true })
  }

  const print = () => {
    if (!hasName) return askName()
    try {
      window.print()
    } catch {
      // blocked in some previews
    }
  }

  const download = async () => {
    if (!hasName) return askName()
    const el = articleRef.current
    if (!el || busy) return
    setBusy(true)
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')])
      // always lay the report out like on a laptop, so a PDF made on a phone looks the same
      const canvas = await html2canvas(el, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        windowWidth: 1100,
        onclone: (doc, clone) => {
          clone.style.width = '860px'
          clone.style.maxWidth = 'none'
          doc.documentElement.style.width = '1100px'
        },
      })
      const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
      const pageW = pdf.internal.pageSize.getWidth()
      const pageH = pdf.internal.pageSize.getHeight()
      const margin = 10
      const imgW = pageW - margin * 2
      const pxPerMm = canvas.width / imgW
      const sliceH = Math.floor((pageH - margin * 2) * pxPerMm)
      // cut the tall report into A4 pages
      for (let y = 0, page = 0; y < canvas.height; y += sliceH, page++) {
        const h = Math.min(sliceH, canvas.height - y)
        const part = document.createElement('canvas')
        part.width = canvas.width
        part.height = h
        part.getContext('2d')!.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h)
        if (page > 0) pdf.addPage()
        pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, imgW, h / pxPerMm)
      }
      const safe = (s: string) =>
        s.replace(/\s*[&+]\s*/g, ' and ').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim()
      pdf.save(`MakmalMaya Report - ${safe(labTitle)} - ${safe(name)}.pdf`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mb-4 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">{note}</p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={download}
            aria-disabled={!hasName}
            className={`min-h-11 rounded-full px-5 font-semibold text-white ${hasName ? 'bg-ink hover:bg-ink/90' : 'bg-ink/40'}`}
          >
            {busy ? t('report.making') : t('report.download')}
          </button>
          <button
            onClick={print}
            aria-disabled={!hasName}
            className={`min-h-11 rounded-full bg-white px-5 font-semibold ring-1 ring-line ${hasName ? 'text-ink hover:bg-paper-2' : 'text-ink/40'}`}
          >
            {printLabel}
          </button>
        </div>
      </div>
      {!hasName && (
        <p className={`mt-2 text-sm ${needName ? 'font-semibold text-[#b0283a]' : 'text-ink-soft'}`} role={needName ? 'alert' : undefined}>
          {t('report.needName')}
        </p>
      )}
      {inFrame && <p className="mt-1 text-xs text-ink-soft">{printBlocked}</p>}
    </div>
  )
}

/** id of the student's name box on every report, so the buttons can point to it. */
export const REPORT_NAME_ID = 'report-name'
