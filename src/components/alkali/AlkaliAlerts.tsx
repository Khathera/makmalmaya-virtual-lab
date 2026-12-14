import { useEffect, useState } from 'react'
import { useT } from '../../i18n/useLang'
import { useAlkali } from '../../store/alkali'
import { Alert } from '../lab/MistakeAlerts'

/** Latest safety/method alert for the alkali lab (same red-pen card as the titration lab). */
export default function AlkaliAlerts() {
  const t = useT()
  const alerts = useAlkali((s) => s.alerts)
  const dismiss = useAlkali((s) => s.dismissAlert)
  if (alerts.length === 0) return null
  const a = alerts[alerts.length - 1]
  const detailText =
    a.type === 'akUnfair' && a.detail
      ? `${t('err.akUnfair.changed')}: ${a.detail
          .split(',')
          .map((v) => t(`ak.var.${v}`))
          .join(', ')}`
      : undefined
  return (
    <div className="pointer-events-none absolute top-24 left-3 z-30 w-[min(18rem,40%)] md:top-16">
      <Alert
        key={a.id}
        id={a.id}
        type={a.type}
        detailText={detailText}
        good={a.good}
        extra={alerts.length - 1}
        dismiss={dismiss}
      />
    </div>
  )
}

/** Red flash around the view when hot alkali splashes into unprotected eyes. */
export function HurtFlash() {
  const hurtAt = useAlkali((s) => s.hurtAt)
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!hurtAt) return
    setOn(true)
    const timer = window.setTimeout(() => setOn(false), 180)
    return () => window.clearTimeout(timer)
  }, [hurtAt])
  if (!hurtAt) return null
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-20 rounded-3xl transition-opacity ease-out motion-reduce:transition-none"
      style={{
        opacity: on ? 1 : 0,
        transitionDuration: on ? '80ms' : '1400ms',
        boxShadow: 'inset 0 0 140px 50px rgba(216,52,63,0.75)',
        background: 'rgba(216,52,63,0.18)',
      }}
    />
  )
}
