import { useEffect, useState } from 'react'
import { useT } from '../../i18n/useLang'
import { useAlkali } from '../../store/alkali'

/**
 * What the student sees while wearing goggles.
 * Putting them on: a full goggle frame slides down over the view (≈1.5 s), then it relaxes into
 * a light frame + badge so the lab stays easy to see. Never catches clicks or drags.
 */
export default function GogglesOverlay() {
  const on = useAlkali((s) => s.goggles)
  const putOnAt = useAlkali((s) => s.gogglesPutOnAt)
  const toggle = useAlkali((s) => s.toggleGoggles)
  return <GogglesView on={on} putOnAt={putOnAt} onToggle={toggle} />
}

/** The goggles effect itself, usable by any lab. */
export function GogglesView({ on, putOnAt, onToggle: toggle }: { on: boolean; putOnAt: number; onToggle: () => void }) {
  const t = useT()
  const [phase, setPhase] = useState<'off' | 'sliding' | 'full' | 'light'>('off')

  useEffect(() => {
    if (!on) {
      setPhase('off')
      return
    }
    if (!putOnAt || Date.now() - putOnAt > 3000) {
      setPhase('light')
      return
    }
    setPhase('sliding')
    const a = window.setTimeout(() => setPhase('full'), 40)
    const b = window.setTimeout(() => setPhase('light'), 1700)
    return () => {
      window.clearTimeout(a)
      window.clearTimeout(b)
    }
  }, [on, putOnAt])

  if (phase === 'off') return null
  const strong = phase === 'sliding' || phase === 'full'

  return (
    <>
      {/* Strong frame: two big lenses, slides down from the top */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-3xl transition-all duration-500 ease-out motion-reduce:transition-none"
        style={{
          transform: phase === 'sliding' ? 'translateY(-105%)' : 'translateY(0)',
          opacity: strong ? 1 : 0,
        }}
      >
        <svg className="h-full w-full" viewBox="0 0 100 60" preserveAspectRatio="none">
          <defs>
            <mask id="lens-holes">
              <rect width="100" height="60" fill="white" />
              <ellipse cx="27" cy="31" rx="23.5" ry="23" fill="black" />
              <ellipse cx="73" cy="31" rx="23.5" ry="23" fill="black" />
            </mask>
            <radialGradient id="lens-tint" cx="50%" cy="50%" r="50%">
              <stop offset="70%" stopColor="#bfe2f7" stopOpacity="0" />
              <stop offset="100%" stopColor="#8fc4e6" stopOpacity="0.55" />
            </radialGradient>
          </defs>
          <rect width="100" height="60" fill="#1f2547" fillOpacity="0.93" mask="url(#lens-holes)" />
          <ellipse cx="27" cy="31" rx="23.5" ry="23" fill="url(#lens-tint)" />
          <ellipse cx="73" cy="31" rx="23.5" ry="23" fill="url(#lens-tint)" />
          <ellipse cx="27" cy="31" rx="23.5" ry="23" fill="none" stroke="#2b3157" strokeWidth="1.4" />
          <ellipse cx="73" cy="31" rx="23.5" ry="23" fill="none" stroke="#2b3157" strokeWidth="1.4" />
          {/* strap tint at the top */}
          <rect width="100" height="3" fill="#f2a5b8" fillOpacity="0.85" />
        </svg>
      </div>

      {/* Light frame: thin edge + soft blue tint at the corners */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-10 rounded-3xl transition-opacity duration-700 motion-reduce:transition-none"
        style={{
          opacity: phase === 'light' ? 1 : 0,
          boxShadow: 'inset 0 0 0 6px rgba(43,49,87,0.55), inset 0 0 80px 22px rgba(143,196,230,0.38)',
        }}
      />

      <button
        onClick={toggle}
        title={t('ak.goggles.off')}
        className="absolute right-3 bottom-[7.5rem] z-20 flex items-center gap-1.5 rounded-full bg-white/95 py-1.5 pr-2 pl-3 text-xs font-semibold text-ink shadow-sm ring-1 ring-line hover:bg-white"
      >
        <span className="h-2 w-2 rounded-full bg-[#1f8a5b]" />
        {t('ak.goggles.badge')}
        <span className="text-ink-soft">×</span>
      </button>
    </>
  )
}
