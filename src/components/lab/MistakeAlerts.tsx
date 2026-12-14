import { useEffect } from 'react'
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
    <svg viewBox="0 0 150 80" className="mt-2 h-20 w-full max-w-[200px]" aria-hidden="true">
      {/* burette tube with meniscus */}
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

/** Red-pen style pop-up that appears the moment the Error Engine spots a mistake. */
function Alert({ id, type, detail }: { id: number; type: string; detail?: string }) {
  const t = useT()
  const dismiss = useLab((s) => s.dismissAlert)

  useEffect(() => {
    const timer = setTimeout(() => dismiss(id), 12000)
    return () => clearTimeout(timer)
  }, [id, dismiss])

  return (
    <div
      role="alert"
      className="pointer-events-auto relative w-full max-w-sm rotate-[-0.6deg] rounded-xl bg-[#fffdf8] p-4 pr-10 shadow-[0_14px_30px_-12px_rgba(31,37,71,0.45)] ring-2 ring-[#d8343f]/70"
    >
      <button
        onClick={() => dismiss(id)}
        className="absolute top-2 right-2 grid h-8 w-8 place-items-center rounded-full text-ink-soft hover:bg-paper"
        aria-label={t('err.dismiss')}
      >
        ✕
      </button>
      <div className="font-pen text-2xl leading-tight font-bold text-[#d8343f]">{t(`err.${type}.title`)}</div>
      <p className="mt-1 text-sm leading-snug text-ink">{t(`err.${type}.body`)}</p>
      {detail && type.startsWith('parallax') && (
        <p className="mt-1 text-sm text-ink">
          {t('err.parallax.youRead')} <b className="text-[#d8343f]">{detail.split('|')[0]} cm³</b> ·{' '}
          {t('err.parallax.trueWas')} <b>{detail.split('|')[1]} cm³</b>
        </p>
      )}
      {type === 'parallaxAbove' && <EyeDiagram eye="above" />}
      {type === 'parallaxBelow' && <EyeDiagram eye="below" />}
      <p className="mt-2 font-pen text-lg leading-snug font-semibold text-[#24408e]">→ {t(`err.${type}.fix`)}</p>
    </div>
  )
}

export default function MistakeAlerts() {
  const alerts = useLab((s) => s.alerts)
  if (alerts.length === 0) return null
  return (
    <div className="pointer-events-none absolute inset-x-3 top-16 z-10 flex flex-col items-center gap-2 md:items-start">
      {alerts.slice(-2).map((a) => (
        <Alert key={a.id} id={a.id} type={a.type} detail={a.detail} />
      ))}
    </div>
  )
}
