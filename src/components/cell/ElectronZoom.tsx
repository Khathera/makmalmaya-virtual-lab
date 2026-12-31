import { useEffect, useRef } from 'react'
import { useT } from '../../i18n/useLang'
import { halfEquations, ION, METAL_COLOUR, SOLUTION_COLOUR, theoryV, type Metal } from '../../sim/cell'
import Icon from '../Icon'

/**
 * Zoom into the cell: electrons run through the wire from the − metal to the + metal,
 * the − metal's atoms become ions and leave the strip, the + metal's ions take electrons and stick on,
 * and the ions in the salt bridge drift to keep both beakers balanced.
 */

interface Dot {
  x: number
  y: number
  vx: number
  vy: number
  age: number
  life: number
  /** a + ion that is swimming to the strip */
  toStrip?: boolean
}

const W = 560
const H = 300
const LB = { x0: 40, x1: 220, y0: 140, y1: 285 }
const RB = { x0: 340, x1: 520, y0: 140, y1: 285 }
const SL = 130
const SR = 430
const WIRE_Y = 40
/** wire path: up from the left strip, across, down to the right strip */
const WIRE: [number, number][] = [
  [SL, 135],
  [SL, WIRE_Y],
  [SR, WIRE_Y],
  [SR, 135],
]
const BRIDGE: [number, number][] = [
  [195, 200],
  [210, 110],
  [350, 110],
  [365, 200],
]

function along(path: [number, number][], k: number): [number, number] {
  const seg: number[] = []
  let total = 0
  for (let i = 1; i < path.length; i++) {
    const d = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
    seg.push(d)
    total += d
  }
  let d = k * total
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i]) {
      const f = d / seg[i]
      return [path[i][0] + (path[i + 1][0] - path[i][0]) * f, path[i][1] + (path[i + 1][1] - path[i][1]) * f]
    }
    d -= seg[i]
  }
  return path[path.length - 1]
}

export default function ElectronZoom({ neg, pos, working, onClose }: { neg: Metal; pos: Metal; working: boolean; onClose: () => void }) {
  const t = useT()
  const canvas = useRef<HTMLCanvasElement>(null)
  const eq = halfEquations(neg, pos)

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const g = c.getContext('2d')!
    const out: Dot[] = []
    const inn: Dot[] = Array.from({ length: 9 }, () => ({
      x: RB.x0 + 15 + Math.random() * (RB.x1 - RB.x0 - 30),
      y: RB.y0 + 20 + Math.random() * (RB.y1 - RB.y0 - 30),
      vx: (Math.random() - 0.5) * 20,
      vy: (Math.random() - 0.5) * 20,
      age: 0,
      life: 1e9,
    }))
    const flashes: { x: number; y: number; at: number }[] = []
    let phase = 0
    let spawn = 0
    let last = performance.now()
    let raf = 0
    const fam = '"Figtree Variable", Arial, sans-serif'

    const drawBeaker = (b: typeof LB, metal: Metal) => {
      g.fillStyle = metal === 'Cu' ? 'rgba(47,127,208,0.45)' : metal === 'Fe' ? 'rgba(170,215,160,0.4)' : 'rgba(200,225,240,0.35)'
      g.fillRect(b.x0, b.y0 + 10, b.x1 - b.x0, b.y1 - b.y0 - 10)
      g.strokeStyle = 'rgba(255,255,255,0.7)'
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(b.x0, b.y0 - 10)
      g.lineTo(b.x0, b.y1)
      g.lineTo(b.x1, b.y1)
      g.lineTo(b.x1, b.y0 - 10)
      g.stroke()
    }
    const ion = (x: number, y: number, label: string, fill: string, alpha = 1) => {
      g.globalAlpha = alpha
      g.beginPath()
      g.arc(x, y, 13, 0, Math.PI * 2)
      g.fillStyle = fill
      g.fill()
      g.fillStyle = '#fff'
      g.font = `bold 9px ${fam}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(label, x, y + 0.5)
      g.globalAlpha = 1
    }

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (working) {
        phase += dt * 0.25
        spawn += dt
      }
      // − strip: an atom leaves as an ion now and then
      if (working && spawn > 0.9) {
        spawn = 0
        out.push({ x: SL + (Math.random() < 0.5 ? -10 : 10), y: 180 + Math.random() * 80, vx: (Math.random() < 0.5 ? -1 : 1) * (20 + Math.random() * 20), vy: (Math.random() - 0.5) * 20, age: 0, life: 6 })
        // and a + ion swims to the other strip
        const free = inn.find((d) => !d.toStrip)
        if (free) free.toStrip = true
      }
      for (const d of out) {
        d.age += dt
        d.vx *= 0.99
        d.x += d.vx * dt
        d.y += d.vy * dt
        d.x = Math.min(LB.x1 - 14, Math.max(LB.x0 + 14, d.x))
        d.y = Math.min(LB.y1 - 14, Math.max(LB.y0 + 22, d.y))
      }
      for (let i = out.length - 1; i >= 0; i--) if (out[i].age > out[i].life) out.splice(i, 1)
      for (const d of inn) {
        if (d.toStrip) {
          const dx = SR - d.x
          d.vx = Math.sign(dx) * 45
          d.vy *= 0.9
          if (Math.abs(dx) < 12) {
            flashes.push({ x: SR, y: d.y, at: now })
            d.toStrip = false
            d.x = Math.random() < 0.5 ? RB.x0 + 18 : RB.x1 - 18
            d.y = RB.y0 + 25 + Math.random() * (RB.y1 - RB.y0 - 40)
            d.vx = (Math.random() - 0.5) * 20
          }
        } else {
          d.vx += (Math.random() - 0.5) * 30 * dt
          d.vy += (Math.random() - 0.5) * 30 * dt
          d.vx = Math.max(-18, Math.min(18, d.vx))
          d.vy = Math.max(-18, Math.min(18, d.vy))
        }
        d.x += d.vx * dt
        d.y += d.vy * dt
        if (d.x < RB.x0 + 14 || d.x > RB.x1 - 14) d.vx *= -1
        if (d.y < RB.y0 + 22 || d.y > RB.y1 - 14) d.vy *= -1
        d.x = Math.min(RB.x1 - 14, Math.max(RB.x0 + 14, d.x))
        d.y = Math.min(RB.y1 - 14, Math.max(RB.y0 + 22, d.y))
      }

      // draw
      g.fillStyle = '#0f1736'
      g.fillRect(0, 0, W, H)
      drawBeaker(LB, neg)
      drawBeaker(RB, pos)
      // salt bridge
      g.strokeStyle = '#c3cedb'
      g.lineWidth = 16
      g.lineJoin = 'round'
      g.beginPath()
      BRIDGE.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.stroke()
      // wire + bulb
      g.strokeStyle = '#d8a23a'
      g.lineWidth = 4
      g.beginPath()
      WIRE.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.stroke()
      g.beginPath()
      g.arc(280, WIRE_Y, 15, 0, Math.PI * 2)
      g.fillStyle = working ? '#ffd23f' : '#4a4f6b'
      g.fill()
      if (working) {
        g.beginPath()
        g.arc(280, WIRE_Y, 24, 0, Math.PI * 2)
        g.fillStyle = 'rgba(255,210,63,0.25)'
        g.fill()
      }
      // strips
      g.fillStyle = METAL_COLOUR[neg]
      g.fillRect(SL - 7, 130, 14, 140)
      g.fillStyle = METAL_COLOUR[pos]
      g.fillRect(SR - 7, 130, 14, 140)
      g.font = `bold 14px ${fam}`
      g.textBaseline = 'alphabetic'
      g.fillStyle = '#ffffff'
      g.textAlign = 'right'
      g.fillText(`${neg} (−)`, SL - 12, 128)
      g.textAlign = 'left'
      g.fillText(`${pos} (+)`, SR + 12, 128)
      // ions
      for (const d of out) ion(d.x, d.y, ION[neg], '#7b8496', Math.min(1, (d.life - d.age) / 1.5))
      for (const d of inn) ion(d.x, d.y, ION[pos], pos === 'Cu' ? SOLUTION_COLOUR.Cu : '#8a6fbf')
      for (let i = flashes.length - 1; i >= 0; i--) {
        const a = (now - flashes[i].at) / 700
        if (a > 1) {
          flashes.splice(i, 1)
          continue
        }
        g.beginPath()
        g.arc(flashes[i].x, flashes[i].y, 10 + a * 20, 0, Math.PI * 2)
        g.strokeStyle = `rgba(255,210,63,${1 - a})`
        g.lineWidth = 3
        g.stroke()
      }
      // bridge ions: K⁺ to the + side, NO₃⁻ to the − side
      if (working)
        for (let i = 0; i < 4; i++) {
          const k = (i / 4 + phase * 0.6) % 1
          const [kx, ky] = along(BRIDGE, k)
          const [nx, ny] = along(BRIDGE, 1 - ((k + 0.12) % 1))
          g.font = `bold 9px ${fam}`
          g.textAlign = 'center'
          g.textBaseline = 'middle'
          g.fillStyle = '#5d3fd3'
          g.beginPath()
          g.arc(kx, ky, 7, 0, Math.PI * 2)
          g.fill()
          g.fillStyle = '#fff'
          g.fillText('K⁺', kx, ky)
          g.fillStyle = '#2f9e6a'
          g.beginPath()
          g.arc(nx, ny, 7, 0, Math.PI * 2)
          g.fill()
          g.fillStyle = '#fff'
          g.fillText('NO₃⁻', nx, ny)
        }
      // electrons
      if (working)
        for (let i = 0; i < 12; i++) {
          const k = (i / 12 + phase) % 1
          const [x, y] = along(WIRE, k)
          g.beginPath()
          g.arc(x, y, 5, 0, Math.PI * 2)
          g.fillStyle = '#ffe066'
          g.fill()
          if (i % 3 === 0) {
            g.fillStyle = '#ffe066'
            g.font = `bold 10px ${fam}`
            g.fillText('e⁻', x + 10, y - 9)
          }
        }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [neg, pos, working])

  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-ink/30 p-3" role="dialog" aria-modal="true" aria-label={t('cl.zoom.title')}>
      <div className="relative max-h-full w-full max-w-xl overflow-y-auto rounded-3xl bg-paper p-4 shadow-xl ring-1 ring-line sm:p-5">
        <button onClick={onClose} aria-label={t('lab.restart.no')} className="absolute top-3 right-3 grid h-9 w-9 place-items-center rounded-full text-ink-soft hover:bg-paper-2">
          <Icon name="close" className="h-4 w-4" />
        </button>
        <p className="text-xs font-bold tracking-widest text-gold uppercase">{t('cl.zoom.title')}</p>
        <h3 className="mt-1 pr-10 text-lg font-bold text-ink">
          {neg} | {ION[neg]} ‖ {ION[pos]} | {pos} <span className="font-normal text-ink-soft">· {theoryV(neg, pos).toFixed(2)} V</span>
        </h3>
        <canvas ref={canvas} width={W} height={H} className="mt-3 w-full rounded-2xl" />
        {!working && <p className="mt-2 rounded-xl bg-pink/20 p-2.5 text-sm text-ink ring-1 ring-pink/60">{t('cl.zoom.stopped')}</p>}
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div className="rounded-xl bg-white p-2.5 ring-1 ring-line">
            <p className="font-semibold text-ink">{t('cl.zoom.neg').replace('{m}', neg)}</p>
            <p className="mt-0.5 font-mono text-xs text-ink">{eq.anode}</p>
          </div>
          <div className="rounded-xl bg-white p-2.5 ring-1 ring-line">
            <p className="font-semibold text-ink">{t('cl.zoom.pos').replace('{m}', pos)}</p>
            <p className="mt-0.5 font-mono text-xs text-ink">{eq.cathode}</p>
          </div>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink">{t('cl.zoom.cap')}</p>
      </div>
    </div>
  )
}
