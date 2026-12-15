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
 * "Download PDF", locked until the student has typed their name, so the teacher always
 * knows whose report it is. The PDF is made in the browser (nothing is uploaded) as a
 * clean A4 document: no web styling, pages only break between sections, and every page
 * has a footer with the student's name and the page number.
 */
export function ReportActions({
  name,
  labTitle,
  articleRef,
  note,
  printBlocked,
}: {
  name: string
  labTitle: string
  articleRef: React.RefObject<HTMLElement | null>
  note: string
  printBlocked: string
}) {
  const t = useT()
  const [needName, setNeedName] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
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

  const download = async () => {
    if (!hasName) return askName()
    const el = articleRef.current
    if (!el || busy) return
    setBusy(true)
    setFailed(false)
    try {
      await makeReportPdf(el, labTitle, name)
    } catch (err) {
      console.error(err)
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mb-4 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">{note}</p>
        <button
          onClick={download}
          aria-disabled={!hasName}
          className={`min-h-11 rounded-full px-5 font-semibold text-white ${hasName ? 'bg-ink hover:bg-ink/90' : 'bg-ink/40'}`}
        >
          {busy ? t('report.making') : t('report.download')}
        </button>
      </div>
      {!hasName && (
        <p className={`mt-2 text-sm ${needName ? 'font-semibold text-[#b0283a]' : 'text-ink-soft'}`} role={needName ? 'alert' : undefined}>
          {t('report.needName')}
        </p>
      )}
      {failed && (
        <p className="mt-2 text-sm font-semibold text-[#b0283a]" role="alert">
          {t('report.failed')}
        </p>
      )}
      {inFrame && <p className="mt-1 text-xs text-ink-soft">{printBlocked}</p>}
    </div>
  )
}

const safeName = (s: string) =>
  s.replace(/[\u2013\u2014]/g, '-').replace(/\s*[&+]\s*/g, ' and ').replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim()

async function makeReportPdf(el: HTMLElement, labTitle: string, name: string) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')])
  const WIDTH = 690 // report width in the PDF (css px): narrower = bigger text on A4
  // keep the picture small enough for phone/tablet browsers (they refuse very large canvases)
  const estH = (el.scrollHeight * Math.max(el.clientWidth, 320)) / WIDTH
  const scale = Math.max(1, Math.min(2, Math.sqrt(9_000_000 / (WIDTH * estH))))
  const breaks: number[] = []
  const sectionBreaks: number[] = []
  const canvas = await html2canvas(el, {
    scale,
    backgroundColor: '#ffffff',
    useCORS: true,
    windowWidth: 1100,
    onclone: (doc, clone) => {
      doc.documentElement.style.width = '1100px'
      // a plain document: no card, no rounded corners, no shadow
      Object.assign(clone.style, { width: `${WIDTH}px`, maxWidth: 'none', borderRadius: '0', boxShadow: 'none', padding: '0', margin: '0' })
      // name and class as plain handwritten text instead of input boxes
      clone.querySelectorAll('input').forEach((inp) => {
        const div = doc.createElement('div')
        div.textContent = (inp as HTMLInputElement).value || ' '
        div.className = inp.className
        div.style.minHeight = '30px'
        inp.replaceWith(div)
      })
      // where a new page may start: between sections, paragraphs, list items and table rows
      const top = clone.getBoundingClientRect().top
      clone.querySelectorAll('header, section, h2, p, li, tr, dl > div, footer').forEach((b) => {
        breaks.push(b.getBoundingClientRect().top - top)
      })
      // best places: the start of a whole section
      clone.querySelectorAll(':scope > div > section, section, footer').forEach((b) => {
        sectionBreaks.push(b.getBoundingClientRect().top - top)
      })
    },
  })

  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
  const pageW = pdf.internal.pageSize.getWidth()
  const pageH = pdf.internal.pageSize.getHeight()
  const margin = 14
  const footer = 9
  const imgW = pageW - margin * 2
  const pxPerMm = canvas.width / imgW
  const maxSlice = Math.floor((pageH - margin * 2 - footer) * pxPerMm)
  const toPx = (list: number[]) => [...new Set(list.map((b) => Math.round(b * scale)))].filter((b) => b > 0).sort((a, b) => a - b)
  const cuts = toPx(breaks)
  const sectionCuts = toPx(sectionBreaks)

  // end each page at the last break that fits, so nothing is cut in half
  const slices: [number, number][] = []
  for (let y = 0; y < canvas.height - 4; ) {
    let end = Math.min(canvas.height, y + maxSlice)
    if (end < canvas.height) {
      // prefer ending the page before a new section; otherwise between two lines
      const whole = sectionCuts.filter((c) => c > y + maxSlice * 0.55 && c <= y + maxSlice)
      const fit = cuts.filter((c) => c > y + maxSlice * 0.4 && c <= y + maxSlice)
      if (whole.length) end = whole[whole.length - 1]
      else if (fit.length) end = fit[fit.length - 1]
    }
    slices.push([y, end])
    y = end
  }

  const plain = (s: string) => s.replace(/[\u2013\u2014]/g, '-')
  const who = `MakmalMaya · ${plain(labTitle)} · ${name.trim()}`
  slices.forEach(([y0, y1], i) => {
    if (i > 0) pdf.addPage()
    const part = document.createElement('canvas')
    part.width = canvas.width
    part.height = y1 - y0
    part.getContext('2d')!.drawImage(canvas, 0, y0, canvas.width, y1 - y0, 0, 0, canvas.width, y1 - y0)
    pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, imgW, (y1 - y0) / pxPerMm)
    pdf.setDrawColor(215)
    pdf.line(margin, pageH - margin - 4, pageW - margin, pageH - margin - 4)
    pdf.setFontSize(8)
    pdf.setTextColor(110)
    pdf.text(who, margin, pageH - margin)
    pdf.text(`${i + 1} / ${slices.length}`, pageW - margin, pageH - margin, { align: 'right' })
  })
  pdf.save(`MakmalMaya Report - ${safeName(labTitle)} - ${safeName(name)}.pdf`)
}

/** id of the student's name box on every report, so the buttons can point to it. */
export const REPORT_NAME_ID = 'report-name'
