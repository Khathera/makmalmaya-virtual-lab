import { useEffect } from 'react'
import { useT } from '../../i18n/useLang'
import { useLab } from '../../store/lab'

/** Red-pen style pop-up that appears the moment the Error Engine spots a mistake. */
function Alert({ id, type }: { id: number; type: string }) {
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
        <Alert key={a.id} id={a.id} type={a.type} />
      ))}
    </div>
  )
}
