import { useEffect, useRef, useState } from 'react'
import { useT } from '../../i18n/useLang'
import { pairOf, trueDH, type Acid, type Alkali, type PairId } from '../../sim/heat'
import Icon from '../Icon'

/**
 * Zoom into the particles: what neutralisation looks like for each pair.
 *  strong acid + strong alkali: H⁺ + OH⁻ → H₂O, energy out
 *  weak acid / weak alkali: the molecule has to break up first (energy in), so less energy comes out overall
 */

type Kind = 'H' | 'Cl' | 'HA' | 'OH' | 'Na' | 'NH3' | 'H2O' | 'NH4' | 'A'
interface P {
  k: Kind
  x: number
  y: number
  vx: number
  vy: number
  /** a weak molecule that is breaking up: the time it started */
  breakAt?: number
}
interface Flash {
  x: number
  y: number
  at: number
  kind: 'in' | 'out'
}

const STYLE: Record<Kind, { r: number; fill: string; text: string; label: string; faint?: boolean }> = {
  H: { r: 11, fill: '#e2475d', text: '#fff', label: 'H⁺' },
  Cl: { r: 11, fill: '#7fbf7f', text: '#fff', label: 'Cl⁻', faint: true },
  HA: { r: 19, fill: '#8a8f9e', text: '#fff', label: 'CH₃COOH' },
  A: { r: 15, fill: '#b9a27a', text: '#fff', label: 'CH₃COO⁻', faint: true },
  OH: { r: 13, fill: '#3b78d8', text: '#fff', label: 'OH⁻' },
  Na: { r: 11, fill: '#a98bd6', text: '#fff', label: 'Na⁺', faint: true },
  NH3: { r: 16, fill: '#7a4fb3', text: '#fff', label: 'NH₃' },
  H2O: { r: 14, fill: '#e9f3fb', text: '#1f2547', label: 'H₂O' },
  NH4: { r: 16, fill: '#d8c8ef', text: '#1f2547', label: 'NH₄⁺' },
}

const isAcidK = (k: Kind) => k === 'H' || k === 'HA'
const isBaseK = (k: Kind) => k === 'OH' || k === 'NH3'
const weakK = (k: Kind) => k === 'HA' || k === 'NH3'

function seed(acid: Acid, alkali: Alkali, W: number, H: number): P[] {
  const out: P[] = []
  const add = (k: Kind, n: number) => {
    for (let i = 0; i < n; i++)
      out.push({ k, x: 30 + Math.random() * (W - 60), y: 30 + Math.random() * (H - 60), vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40 })
  }
  if (acid === 'HCl') {
    add('H', 9)
    add('Cl', 9)
  } else add('HA', 9)
  if (alkali === 'NaOH') {
    add('OH', 9)
    add('Na', 9)
  } else add('NH3', 9)
  return out
}

export default function ParticleZoom({ acid, alkali, onClose }: { acid: Acid; alkali: Alkali; onClose: () => void }) {
  const t = useT()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [round, setRound] = useState(0)
  const pair: PairId = pairOf(acid, alkali)
  const dh = trueDH(acid, alkali)

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const g = c.getContext('2d')!
    const W = c.width
    const H = c.height
    let parts = seed(acid, alkali, W, H)
    const flashes: Flash[] = []
    let last = performance.now()
    let raf = 0
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // move
      for (const p of parts) {
        p.vx += (Math.random() - 0.5) * 60 * dt
        p.vy += (Math.random() - 0.5) * 60 * dt
        const sp = Math.hypot(p.vx, p.vy)
        if (sp > 55) {
          p.vx *= 55 / sp
          p.vy *= 55 / sp
        }
        p.x += p.vx * dt
        p.y += p.vy * dt
        const r = STYLE[p.k].r
        if (p.x < r || p.x > W - r) p.vx *= -1
        if (p.y < r || p.y > H - r) p.vy *= -1
        p.x = Math.min(W - r, Math.max(r, p.x))
        p.y = Math.min(H - r, Math.max(r, p.y))
      }
      // react
      const gone = new Set<P>()
      const born: P[] = []
      for (const a of parts) {
        if (gone.has(a) || !isAcidK(a.k)) continue
        for (const b of parts) {
          if (gone.has(b) || !isBaseK(b.k)) continue
          if (Math.hypot(a.x - b.x, a.y - b.y) > STYLE[a.k].r + STYLE[b.k].r) continue
          // a weak molecule must first break up: energy goes in, the reaction happens a moment later
          const weak = weakK(a.k) || weakK(b.k)
          if (weak && !a.breakAt && !b.breakAt) {
            a.breakAt = now
            b.breakAt = now
            flashes.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, at: now, kind: 'in' })
            continue
          }
          if (weak && now - (a.breakAt ?? b.breakAt ?? now) < 450) continue
          gone.add(a)
          gone.add(b)
          const x = (a.x + b.x) / 2
          const y = (a.y + b.y) / 2
          const v = () => (Math.random() - 0.5) * 30
          if (b.k === 'NH3') born.push({ k: 'NH4', x, y, vx: v(), vy: v() })
          else born.push({ k: 'H2O', x, y, vx: v(), vy: v() })
          if (a.k === 'HA') born.push({ k: 'A', x: x + 10, y: y + 6, vx: v(), vy: v() })
          flashes.push({ x, y, at: now, kind: 'out' })
          break
        }
      }
      parts = parts.filter((p) => !gone.has(p)).concat(born)

      // draw
      g.clearRect(0, 0, W, H)
      g.fillStyle = '#0f1736'
      g.fillRect(0, 0, W, H)
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i]
        const a = (now - f.at) / 900
        if (a > 1) {
          flashes.splice(i, 1)
          continue
        }
        const R = (f.kind === 'out' ? 16 + a * 46 : 12 + a * 28) * (f.kind === 'out' && pair !== 'ss' ? 0.85 : 1)
        g.beginPath()
        g.arc(f.x, f.y, R, 0, Math.PI * 2)
        g.strokeStyle = f.kind === 'out' ? `rgba(255,200,60,${1 - a})` : `rgba(90,170,255,${1 - a})`
        g.lineWidth = f.kind === 'out' ? 4 : 3
        g.stroke()
        g.font = 'bold 12px sans-serif'
        g.fillStyle = f.kind === 'out' ? `rgba(255,214,102,${1 - a})` : `rgba(140,200,255,${1 - a})`
        g.textAlign = 'center'
        g.fillText(f.kind === 'out' ? t('hn.zoom.out') : t('hn.zoom.in'), f.x, f.y - R - 4)
      }
      for (const p of parts) {
        const st = STYLE[p.k]
        g.globalAlpha = st.faint ? 0.45 : 1
        g.beginPath()
        g.arc(p.x, p.y, st.r, 0, Math.PI * 2)
        g.fillStyle = st.fill
        g.fill()
        if (p.breakAt) {
          g.strokeStyle = '#8cc8ff'
          g.lineWidth = 2
          g.setLineDash([3, 3])
          g.stroke()
          g.setLineDash([])
        }
        g.fillStyle = st.text
        g.font = `bold ${st.r > 15 ? 9 : 10}px sans-serif`
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillText(st.label, p.x, p.y + 0.5)
        g.globalAlpha = 1
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [acid, alkali, round, t, pair])

  // energy bar: of the 57 kJ a strong pair gives out, how much is used up breaking the weak molecule
  const used = 57 + dh
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-ink/30 p-3" role="dialog" aria-modal="true" aria-label={t('hn.zoom.title')}>
      <div className="relative w-full max-w-xl rounded-3xl bg-paper p-4 shadow-xl ring-1 ring-line sm:p-5">
        <button onClick={onClose} aria-label={t('lab.restart.no')} className="absolute top-3 right-3 grid h-9 w-9 place-items-center rounded-full text-ink-soft hover:bg-paper-2">
          <Icon name="close" className="h-4 w-4" />
        </button>
        <p className="text-xs font-bold tracking-widest text-gold uppercase">{t('hn.zoom.title')}</p>
        <h3 className="mt-1 pr-10 text-lg font-bold text-ink">
          {t(`hn.pair.${pair}`)} <span className="font-normal text-ink-soft">· ΔH = {dh} kJ mol⁻¹</span>
        </h3>
        <canvas ref={canvas} width={560} height={300} className="mt-3 w-full rounded-2xl" />
        <p className="mt-3 text-sm leading-relaxed text-ink">{t(`hn.zoom.cap.${pair}`)}</p>
        <div className="mt-3">
          <div className="flex h-5 w-full overflow-hidden rounded-full ring-1 ring-line">
            <div className="grid place-items-center bg-[#f2b134] text-[11px] font-bold text-ink" style={{ width: `${(-dh / 57) * 100}%` }}>
              {-dh} kJ {t('hn.zoom.barOut')}
            </div>
            {used > 0 && (
              <div className="grid place-items-center bg-[#7fb6f2] text-[11px] font-bold text-ink" style={{ width: `${(used / 57) * 100}%` }}>
                {used}
              </div>
            )}
          </div>
          {used > 0 && <p className="mt-1 text-xs text-ink-soft">{t('hn.zoom.barUsed').replace('{n}', String(used))}</p>}
        </div>
        <button onClick={() => setRound((n) => n + 1)} className="mt-3 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white">
          ↻ {t('hn.zoom.again')}
        </button>
      </div>
    </div>
  )
}
