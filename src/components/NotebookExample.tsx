import { useT } from '../i18n/useLang'

/** Hand-drawn red pen arrow (SVG path with slight wobble). */
function PenArrow({ className = '', flip = false }: { className?: string; flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 120 40"
      className={className}
      style={flip ? { transform: 'scaleY(-1)' } : undefined}
      fill="none"
      stroke="#d8343f"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M116 8 C 90 4, 60 30, 10 22" />
      <path d="M20 13 L 9 22 L 21 30" />
    </svg>
  )
}

/** A red pen strike-through drawn over a value. */
function Struck({ children }: { children: React.ReactNode }) {
  return (
    <span className="relative inline-block">
      <span className="text-ink/45">{children}</span>
      <svg viewBox="0 0 60 14" preserveAspectRatio="none" className="absolute inset-x-[-4px] top-1/2 h-3 w-[calc(100%+8px)] -translate-y-1/2" aria-hidden="true">
        <path d="M2 9 C 15 4, 30 11, 58 4" stroke="#d8343f" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </svg>
    </span>
  )
}

function Correction({ children }: { children: React.ReactNode }) {
  return <span className="ml-2 font-pen text-2xl leading-none font-bold text-[#d8343f]">{children}</span>
}

export default function NotebookExample() {
  const t = useT()

  const notes = [
    { id: 'n1', text: t('nb.note1') },
    { id: 'n2', text: t('nb.note2') },
    { id: 'n3', text: t('nb.note3') },
  ]

  return (
    <div className="relative mx-auto max-w-5xl">
      {/* The notebook page */}
      <div className="grid-paper relative -rotate-[0.6deg] rounded-[6px] pt-8 pb-16 pr-4 pl-11 shadow-[0_18px_40px_-18px_rgba(31,37,71,0.35)] ring-1 ring-line md:pt-12 md:pb-28 md:pr-10 md:pl-20">
        {/* red margin line + punch holes like an exercise book */}
        <div className="absolute inset-y-0 left-8 w-px bg-[#e8a1a6] md:left-14" aria-hidden="true" />
        <div className="absolute inset-y-0 left-2 flex flex-col justify-around py-10 md:left-4" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-4 w-4 rounded-full bg-paper shadow-inner ring-1 ring-line" />
          ))}
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-hand text-3xl text-ink md:text-4xl">{t('nb.heading')}</h3>
          <span className="font-hand text-lg text-ink-soft">{t('nb.subheading')}</span>
        </div>

        <div className="mt-6 grid gap-8 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:gap-6">
          {/* Results table, written in "blue pen" */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse font-hand text-[1.05rem] md:text-xl text-[#24408e]">
              <thead>
                <tr className="border-b-2 border-ink/70 text-left text-[0.8rem] leading-tight text-ink md:text-base">
                  <th className="py-2 pr-3 font-normal">{t('nb.col.trial')}</th>
                  <th className="py-2 pr-3 font-normal">{t('nb.col.initial')}</th>
                  <th className="py-2 pr-3 font-normal">{t('nb.col.final')}</th>
                  <th className="py-2 font-normal">{t('nb.col.volume')}</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-ink/20">
                  <td className="py-3 pr-3">{t('nb.row.rough')}</td>
                  <td className="py-3 pr-3">0.00</td>
                  <td className="py-3 pr-3">
                    <Struck>26.40</Struck>
                    <sup className="ml-1 font-pen text-lg font-bold text-[#d8343f]">①</sup>
                  </td>
                  <td className="py-3"><Struck>26.40</Struck></td>
                </tr>
                <tr className="border-b border-ink/20">
                  <td className="py-3 pr-3">1</td>
                  <td className="py-3 pr-3">0.00</td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <Struck>24.20</Struck>
                    <Correction>25.00</Correction>
                    <sup className="ml-1 font-pen text-lg font-bold text-[#d8343f]">②</sup>
                  </td>
                  <td className="py-3">25.00</td>
                </tr>
                <tr className="border-b border-ink/20">
                  <td className="py-3 pr-3">2</td>
                  <td className="py-3 pr-3">0.00</td>
                  <td className="py-3 pr-3">25.05</td>
                  <td className="py-3">
                    25.05
                    <sup className="ml-1 font-pen text-lg font-bold text-[#d8343f]">③</sup>
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="mt-4 font-hand text-xl text-[#24408e]">
              {t('nb.average')} = (25.00 + 25.05) ÷ 2 = <span className="marker-underline px-1">25.03 cm³</span>
            </p>
          </div>

          {/* Red pen margin notes */}
          <ol className="relative space-y-5 md:pt-10">
            {notes.map((n, i) => (
              <li key={n.id} className="flex items-start gap-2">
                <PenArrow className="mt-1 hidden h-6 w-14 shrink-0 md:block" flip={i === 2} />
                <span className="font-pen text-[1.55rem] leading-tight font-semibold text-[#d8343f]">
                  <span className="mr-1">{['①', '②', '③'][i]}</span>
                  {n.text}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* Sticky note */}
      <div className="relative z-10 mx-auto -mt-6 w-[88%] rotate-[1.8deg] bg-butter p-5 shadow-[0_14px_26px_-14px_rgba(31,37,71,0.5)] md:absolute md:right-8 md:-bottom-12 md:mt-0 md:w-80">
        <div className="absolute -top-3 left-1/2 h-6 w-20 -translate-x-1/2 rotate-[-3deg] bg-white/60" aria-hidden="true" />
        <p className="font-pen text-2xl leading-snug font-semibold text-ink">{t('nb.sticky')}</p>
      </div>

      <p className="mt-8 text-center text-xs text-ink-soft md:mt-6 md:pl-14 md:text-left">{t('nb.example')}</p>
    </div>
  )
}
