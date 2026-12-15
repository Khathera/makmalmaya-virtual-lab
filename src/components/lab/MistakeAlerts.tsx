import { useEffect, useState } from 'react'
import { useT } from '../../i18n/useLang'
import { useLab } from '../../store/lab'

/** Small diagram: where the eye should be when reading a burette. */
function EyeDiagram({ eye }: { eye: 'above' | 'below' }) {
  const rows = [
    { y: 14, key: 'above', ok: false },
    { y: 40, key: 'level', ok: true },
    { y: 66, key: 'below', ok: false },
  ]
  return (
    <svg viewBox="0 0 150 80" className="mt-2 h-16 w-full max-w-[180px]" aria-hidden="true">
      <rect x="104" y="2" width="22" height="76" rx="4" fill="#eaf4fa" stroke="#1f2547" strokeWidth="1.5" />
      <rect x="105" y="40" width="20" height="37" fill="#cfe6f5" />
      <path d="M105 37 Q115 46 125 37" fill="#6f9cc0" />
      <line x1="96" y1="40" x2="134" y2="40" stroke="#c98b2b" strokeDasharray="3 2" />
      {rows.map((r) => {
        const isYou = r.key === eye
        const color = r.ok ? '#1f8a5b' : isYou ? '#d8343f' : '#9aa0b4'
        return (
          <g key={r.key}>
            <line x1="40" y1={r.y} x2="100" y2="40" stroke={color} strokeWidth={isYou || r.ok ? 1.8 : 1} strokeDasharray={r.ok ? '' : '3 3'} />
            <ellipse cx="30" cy={r.y} rx="9" ry="5.5" fill="white" stroke={color} strokeWidth="1.6" />
            <circle cx="31" cy={r.y} r="2.6" fill={color} />
            <text x="2" y={r.y + 3} fontSize="9" fill={color} fontWeight="700">
              {r.ok ? '✓' : isYou ? '✗' : ''}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

const isWide = () => typeof window !== 'undefined' && !!window.matchMedia?.('(min-width: 768px)').matches

/**
 * Red-pen alert for the latest mistake. Opens in full on bigger screens, then shrinks to a
 * small tag after a few seconds so it never hides the burette. Tap the tag to open it again.
 */
export function Alert({
  id,
  type,
  detail,
  detailText,
  extra,
  dismiss,
  good = false,
}: {
  id: number
  type: string
  detail?: string
  /** an extra line shown under the body (already translated) */
  detailText?: string
  extra: number
  dismiss: (id: number) => void
  /** green "well done" card instead of a red mistake card */
  good?: boolean
}) {
  const t = useT()
  const [open, setOpen] = useState(isWide)
  const [why, setWhy] = useState(false)
  const ring = good ? 'ring-[#1f8a5b]/70' : 'ring-[#d8343f]/70'
  const ink = good ? 'text-[#1f8a5b]' : 'text-[#d8343f]'

  // shrink after 4 s
  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => setOpen(false), 4000)
    return () => clearTimeout(timer)
  }, [open, id])

  // remove the tag completely after 20 s
  useEffect(() => {
    const timer = setTimeout(() => dismiss(id), 20000)
    return () => clearTimeout(timer)
  }, [id, dismiss])

  const close = (
    <button
      onClick={() => dismiss(id)}
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-paper"
      aria-label={t('err.dismiss')}
    >
      ✕
    </button>
  )

  if (!open) {
    return (
      <div
        role="alert"
        className={`pointer-events-auto flex max-w-full items-center gap-1 rounded-full bg-[#fffdf8] py-1 pr-1 pl-3 shadow-md ring-2 ${ring}`}
      >
        <button
          onClick={() => setOpen(true)}
          className={`min-w-0 truncate text-left font-pen text-lg leading-tight font-bold ${ink}`}
          title={t('err.open')}
        >
          <span className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle ${good ? 'bg-[#1f8a5b]' : 'bg-[#d8343f]'}`} />
          {t(`err.${type}.title`)}
          {extra > 0 && <span className="ml-1 rounded-full bg-[#d8343f] px-1.5 font-sans text-xs text-white">+{extra}</span>}
        </button>
        {close}
      </div>
    )
  }

  return (
    <div
      role="alert"
      className={`pointer-events-auto relative w-full rotate-[-0.6deg] rounded-xl bg-[#fffdf8] p-3 pr-9 shadow-[0_14px_30px_-12px_rgba(31,37,71,0.45)] ring-2 ${ring}`}
    >
      <div className="absolute top-1 right-1">{close}</div>
      <div className={`font-pen text-xl leading-tight font-bold ${ink}`}>{t(`err.${type}.title`)}</div>
      {detailText && <p className="mt-1 text-[13px] font-semibold text-ink">{detailText}</p>}
      {why && <p className="mt-1 text-[13px] leading-snug text-ink">{t(`err.${type}.body`)}</p>}
      {detail && type.startsWith('parallax') && (
        <p className="mt-1 text-[13px] text-ink">
          {t('err.parallax.youRead')} <b className="text-[#d8343f]">{detail.split('|')[0]} cm³</b> ·{' '}
          {t('err.parallax.trueWas')} <b>{detail.split('|')[1]} cm³</b>
        </p>
      )}
      {type === 'parallaxAbove' && <EyeDiagram eye="above" />}
      {type === 'parallaxBelow' && <EyeDiagram eye="below" />}
      <p className="mt-1.5 font-pen text-base leading-snug font-semibold text-[#24408e]">→ {t(`err.${type}.fix`)}</p>
      <button onClick={() => setWhy((w) => !w)} className="mt-1 text-xs font-semibold text-ink-soft underline hover:text-ink">
        {why ? t('err.less') : t('err.why')}
      </button>
    </div>
  )
}

export default function MistakeAlerts() {
  const t = useT()
  const alerts = useLab((s) => s.alerts)
  const dismiss = useLab((s) => s.dismissAlert)
  if (alerts.length === 0) return null
  const latest = alerts[alerts.length - 1]
  return (
    // Left side only, and narrow, so the burette in the middle stays visible
    <div className="pointer-events-none absolute top-24 left-3 z-10 w-[min(18rem,36%)] md:top-16">
      <Alert
        key={latest.id}
        id={latest.id}
        type={latest.type}
        detail={latest.detail}
        detailText={latest.type === 'pipetteVolume' && latest.detail ? `${t('err.pipetteVolume.put')} ${latest.detail} cm³` : undefined}
        extra={alerts.length - 1}
        dismiss={dismiss}
      />
    </div>
  )
}
