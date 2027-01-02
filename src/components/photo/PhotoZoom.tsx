import { useEffect, useRef, useState } from 'react'
import { useT } from '../../i18n/useLang'
import { ABSORB, co2Term, FILTER_COLOUR, intensity, lightTerm, limiting, tempTerm } from '../../sim/photo'
import { usePhoto } from '../../store/photo'
import Icon from '../Icon'

/**
 * Zooming into the Hydrilla leaf:
 *   1 · leaf cells — chloroplasts stream round each cell (faster when warm), oxygen leaves
 *   2 · inside one chloroplast (Lumi's home) — the light reaction in the grana, the dark reaction in
 *       the stroma, running at the speed the student's lamp, CO₂ and temperature allow.
 */

export function LumiFace({ className = '', mood = 'happy', w }: { className?: string; mood?: 'happy' | 'hot' | 'sleepy'; w?: number }) {
  return (
    <svg viewBox="0 0 64 44" className={className} width={w} height={w ? (w * 44) / 64 : undefined} aria-hidden>
      <ellipse cx="32" cy="22" rx="29" ry="19" fill="#5cc47a" stroke="#1f6b35" strokeWidth="2.5" />
      {[14, 26, 38, 50].map((x) => (
        <g key={x}>
          {[0, 1, 2].map((k) => (
            <rect key={k} x={x - 4} y={25 + k * 3} width="8" height="2.2" rx="1" fill="#2f8a3c" />
          ))}
        </g>
      ))}
      {mood === 'sleepy' ? (
        <>
          <path d="M19 15 q4 3 8 0" stroke="#1f2547" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M37 15 q4 3 8 0" stroke="#1f2547" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="23" cy="15" r="4.2" fill="#fff" />
          <circle cx="41" cy="15" r="4.2" fill="#fff" />
          <circle cx="23.8" cy="15.5" r="2.3" fill="#1f2547" />
          <circle cx="41.8" cy="15.5" r="2.3" fill="#1f2547" />
        </>
      )}
      {mood === 'hot' ? (
        <ellipse cx="32" cy="22" rx="3.5" ry="2.5" fill="#1f2547" />
      ) : (
        <path d="M27 21 q5 4 10 0" stroke="#1f2547" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      )}
      <circle cx="16" cy="21" r="3" fill="#ff8fa3" opacity="0.6" />
      <circle cx="48" cy="21" r="3" fill="#ff8fa3" opacity="0.6" />
      {mood === 'hot' && <path d="M52 6 q3 4 0 7 q-3 -3 0 -7" fill="#4f8dff" />}
    </svg>
  )
}

type Kind = 'photon' | 'bounce' | 'water' | 'o2' | 'spark' | 'co2' | 'sugar'
interface Pt {
  k: Kind
  x: number
  y: number
  vx: number
  vy: number
  life: number
  /** waiting in the stroma for a partner */
  wait?: boolean
}

const W = 800
const H = 470
/** the chloroplast */
const C = { cx: 400, cy: 235, rx: 300, ry: 150 }
const GRANA = [230, 330, 440, 550]
const GRANA_Y = 250
const STROMA = { x: 620, y: 175 }

function useLive() {
  // what the plant is getting right now (read every frame, no re-render needed)
  const s = usePhoto.getState()
  const L = lightTerm(s.d, s.filter)
  const Cq = co2Term(s.spoons)
  const T = tempTerm(s.water)
  return { s, L, Cq, T, lim: limiting(s.d, s.filter, s.spoons, s.water) }
}

/** the five stops of the zoom journey, each about F times closer than the last */
const STAGES = ['sprig', 'leaf', 'cells', 'cell', 'chloro'] as const
const MAG = ['×1', '×10', '×100', '×400', '×5000']
const F = 7
const Z_MAX = STAGES.length - 1
const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
/** how visible stage i is at zoom z: it grows out of the stage before, then gives way to the next */
const stageOpacity = (i: number, z: number) => (i === 0 ? 1 : smooth(i - 0.65, i - 0.2, z)) * (i === Z_MAX ? 1 : 1 - smooth(i + 0.3, i + 0.7, z))
const CX = W / 2
const CY = H / 2

export function PhotoZoom() {
  const t = useT()
  const open = usePhoto((s) => s.zoomOpen)
  const close = usePhoto((s) => s.openZoom)
  const [tip, setTip] = useState<string | null>(null)
  const [, frame] = useState(0)
  const pts = useRef<Pt[]>([])
  const carry = useRef({ photon: 0, water: 0, co2: 0 })
  const sugar = useRef(0)
  const flow = useRef(0)
  const z = useRef(0)
  const zTo = useRef(0)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    pts.current = []
    sugar.current = 0
    z.current = 0
    zTo.current = 0
    setTip(null)
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      z.current += (zTo.current - z.current) * Math.min(1, dt * 4)
      if (Math.abs(zTo.current - z.current) < 0.002) z.current = zTo.current
      step(dt)
      frame((n) => (n + 1) % 1000000)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // scroll to zoom, and pinch with two fingers on a phone
  useEffect(() => {
    const el = box.current
    if (!open || !el) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      zTo.current = Math.min(Z_MAX, Math.max(0, zTo.current - e.deltaY * 0.0022))
      setTip(null)
    }
    const touches = new Map<number, { x: number; y: number }>()
    let pinch: { d: number; z: number } | null = null
    const dist = () => {
      const [a, b] = [...touches.values()]
      return Math.hypot(a.x - b.x, a.y - b.y)
    }
    const down = (e: PointerEvent) => {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.size === 2) pinch = { d: dist(), z: zTo.current }
    }
    const move = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pinch && touches.size === 2) zTo.current = Math.min(Z_MAX, Math.max(0, pinch.z + Math.log(dist() / pinch.d) / Math.log(3)))
    }
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId)
      if (touches.size < 2) pinch = null
    }
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
  }, [open])

  function step(dt: number) {
    const { s, Cq, T } = useLive()
    const speed = 0.35 + T * 0.9
    flow.current = (flow.current + dt * 0.12 * (0.2 + T)) % 1
    if (z.current < 3.3) return
    const P = pts.current
    // light arrives: how much depends on the lamp; green light mostly bounces off
    carry.current.photon += dt * 9 * Math.min(1.4, intensity(s.d) * 1.6)
    while (carry.current.photon >= 1) {
      carry.current.photon -= 1
      const used = Math.random() < ABSORB[s.filter]
      const gx = GRANA[Math.floor(Math.random() * GRANA.length)]
      P.push({ k: used ? 'photon' : 'bounce', x: gx - 60, y: 20, vx: 60, vy: 230, life: 3 })
    }
    carry.current.water += dt * 4 * (0.4 + T * 0.6)
    while (carry.current.water >= 1) {
      carry.current.water -= 1
      P.push({ k: 'water', x: GRANA[Math.floor(Math.random() * 4)] + (Math.random() - 0.5) * 30, y: H - 10, vx: 0, vy: -90, life: 4 })
    }
    carry.current.co2 += dt * 6 * Cq
    while (carry.current.co2 >= 1) {
      carry.current.co2 -= 1
      P.push({ k: 'co2', x: W - 10, y: 120 + Math.random() * 120, vx: -110, vy: 0, life: 6 })
    }
    for (const p of P) {
      p.life -= dt
      if (p.wait) {
        p.x += Math.sin(p.life * 6) * 0.3
        continue
      }
      p.x += p.vx * dt * speed
      p.y += p.vy * dt * speed
      if (p.k === 'bounce' && p.y > GRANA_Y - 40 && p.vy > 0) {
        p.vy = -200
        p.vx = -80
      }
    }
    // the light reaction in a granum: light + water → oxygen (leaves) + energy (goes to the stroma)
    for (const ph of P.filter((p) => p.k === 'photon' && p.y >= GRANA_Y - 20 && p.life > 0)) {
      const w = P.find((p) => p.k === 'water' && p.life > 0 && p.y <= GRANA_Y + 40 && Math.abs(p.x - ph.x) < 60)
      ph.life = 0
      if (!w || Math.random() > T + 0.1) continue
      w.life = 0
      P.push({ k: 'o2', x: ph.x, y: GRANA_Y - 30, vx: 20, vy: -120, life: 2.2 })
      P.push({ k: 'spark', x: ph.x, y: GRANA_Y - 10, vx: (STROMA.x - ph.x) / 1.4, vy: (STROMA.y - GRANA_Y) / 1.4, life: 8 })
    }
    // energy and CO₂ wait in the stroma until they meet
    for (const p of P) {
      if ((p.k === 'spark' || p.k === 'co2') && !p.wait && Math.hypot(p.x - STROMA.x, p.y - STROMA.y) < 40) {
        p.wait = true
        p.life = 8
        p.x = STROMA.x + (Math.random() - 0.5) * 90
        p.y = STROMA.y + (Math.random() - 0.5) * 60
      }
    }
    const waitingSparks = P.filter((p) => p.k === 'spark' && p.wait && p.life > 0)
    const waitingCo2 = P.filter((p) => p.k === 'co2' && p.wait && p.life > 0)
    const pairs = Math.min(waitingSparks.length, waitingCo2.length)
    for (let i = 0; i < pairs; i++) {
      if (Math.random() > T * dt * 6) continue
      waitingSparks[i].life = 0
      waitingCo2[i].life = 0
      sugar.current++
      P.push({ k: 'sugar', x: STROMA.x, y: STROMA.y + 40, vx: -40, vy: 60, life: 1.6 })
    }
    pts.current = P.filter((p) => p.life > 0 && p.x > -20 && p.x < W + 20 && p.y > -30 && p.y < H + 20).slice(-140)
    const w = window as unknown as { __psTest?: boolean; __psPts?: Pt[] }
    if (w.__psTest) w.__psPts = pts.current
  }

  if (!open) return null
  const { s, L, Cq, T, lim } = useLive()
  const zz = z.current
  const stage = Math.min(Z_MAX, Math.max(0, Math.round(zz)))
  const mood = T < 0.5 && s.water > 34 ? 'hot' : L < 0.15 ? 'sleepy' : 'happy'
  const PART = (key: string) => () => setTip(key)
  const go = (to: number) => {
    zTo.current = Math.min(Z_MAX, Math.max(0, to))
    setTip(null)
  }
  const deeper = () => go(Math.round(zTo.current) + 1)
  const layer = (i: number, node: React.ReactNode) => {
    const op = stageOpacity(i, zz)
    if (op < 0.01) return null
    const sc = F ** (zz - i)
    return (
      <g key={i} opacity={op} transform={`translate(${CX} ${CY}) scale(${sc}) translate(${-CX} ${-CY})`}>
        {node}
      </g>
    )
  }

  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-[#0d2a18]/55 p-2 sm:p-3" role="dialog" aria-modal="true" aria-label={t('ps.zoom.title')}>
      <div className="relative flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-[2rem] bg-[#f4fbf2] shadow-2xl">
        <div className="flex flex-wrap items-center gap-2 border-b border-[#cfe6c9] px-4 py-3">
          <h3 className="mr-1 text-lg font-bold text-ink">🔬 {t('ps.zoom.title')}</h3>
          <span className="rounded-full bg-[#1f6b35] px-3 py-1.5 text-sm font-bold text-white">
            {t(`ps.z.name.${STAGES[stage]}`)} · {MAG[stage]}
          </span>
          <button onClick={() => close(false)} aria-label={t('lab.restart.no')} className="ml-auto grid h-10 w-10 place-items-center rounded-full bg-white text-ink ring-1 ring-[#cfe6c9]">
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>

        <div ref={box} className="relative min-h-0 flex-1 touch-none overflow-hidden">
          <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={t(`ps.z.name.${STAGES[stage]}`)}>
            <rect width={W} height={H} fill={zz < 0.5 ? '#dff2fb' : '#eaf7e6'} />
            {layer(0, <Sprig L={L} onPick={() => go(1)} text={Math.abs(zz) < 0.3} />)}
            {layer(1, <Leaf onPick={() => go(2)} text={Math.abs(zz - 1) < 0.3} />)}
            {layer(2, <Cells phase={flow.current} L={L} onPick={() => go(3)} />)}
            {layer(3, <OneCell phase={flow.current} L={L} onPick={() => go(4)} onPart={PART} text={Math.abs(zz - 3) < 0.3} />)}
            {layer(
              4,
              <g>
                <ellipse cx={C.cx} cy={C.cy} rx={C.rx} ry={C.ry} fill="#a8e0a0" stroke="#1f6b35" strokeWidth="6" onClick={PART('membrane')} className="cursor-pointer" />
                <ellipse cx={C.cx} cy={C.cy} rx={C.rx - 12} ry={C.ry - 12} fill="#c9efc1" stroke="#2f8a3c" strokeWidth="2" onClick={PART('stroma')} className="cursor-pointer" />
                <text x={STROMA.x} y={STROMA.y - 55} fontSize="14" fontWeight="800" fill="#1f6b35" textAnchor="middle" className="pointer-events-none">
                  {t('ps.z.stroma')}
                </text>
                {GRANA.map((gx, i) => (
                  <g key={gx} onClick={PART('granum')} className="cursor-pointer">
                    {[0, 1, 2, 3, 4].map((k) => (
                      <rect key={k} x={gx - 34} y={GRANA_Y - 10 + k * 13} width="68" height="10" rx="5" fill="#2f8a3c" stroke="#1f6b35" />
                    ))}
                    {i === 0 && (
                      <text x={gx} y={GRANA_Y + 82} fontSize="14" fontWeight="800" fill="#1f6b35" textAnchor="middle" className="pointer-events-none">
                        {t('ps.z.granum')}
                      </text>
                    )}
                  </g>
                ))}
                <g transform={`translate(${C.cx - 45} ${C.cy - C.ry + 22})`} className="pointer-events-none">
                  <LumiFace w={90} mood={mood} />
                </g>
              </g>,
            )}
            {/* the factory's moving parts, only once we're inside the chloroplast */}
            {zz > 3.6 && (
              <g opacity={smooth(3.6, 3.95, zz)}>
                <text x="18" y="28" fontSize="15" fontWeight="800" fill="#b07800">
                  ☀️ {t('ps.z.light')}
                </text>
                <text x="18" y={H - 14} fontSize="15" fontWeight="800" fill="#2a7fd0">
                  💧 {t('ps.z.water')}
                </text>
                <text x={W - 18} y="100" fontSize="15" fontWeight="800" fill="#5c6470" textAnchor="end">
                  CO₂ →
                </text>
                {pts.current.map((p, i) => (
                  <Particle key={i} p={p} filter={s.filter} />
                ))}
                <g transform={`translate(${C.cx + 40} ${C.cy + C.ry - 46})`}>
                  <polygon points="0,-13 11,-6 11,6 0,13 -11,6 -11,-6" fill="#ffd23f" stroke="#b07800" strokeWidth="2" />
                  <text x="20" y="6" fontSize="16" fontWeight="800" fill="#7a5200">
                    {t('ps.z.glucose')} × {sugar.current}
                  </text>
                </g>
                <Legend />
              </g>
            )}
          </svg>

          {/* the microscope knob: how deep we are, and + / − */}
          <div className="absolute top-3 right-3 flex flex-col items-center gap-1.5 rounded-3xl bg-white/90 p-1.5 shadow">
            <button onClick={() => go(Math.round(zTo.current) + 1)} disabled={zTo.current >= Z_MAX} className="grid h-11 w-11 place-items-center rounded-full bg-[#1f6b35] text-lg font-bold text-white disabled:opacity-30" aria-label={t('ps.z.in')}>
              🔍+
            </button>
            {[...STAGES].reverse().map((st, ri) => {
              const i = Z_MAX - ri
              return (
                <button
                  key={st}
                  onClick={() => go(i)}
                  title={t(`ps.z.name.${st}`)}
                  aria-label={t(`ps.z.name.${st}`)}
                  className={`h-6 w-6 rounded-full text-[10px] font-bold ${i === stage ? 'bg-[#ffb703] text-ink' : 'bg-[#e3efe0] text-ink-soft'}`}
                >
                  {i + 1}
                </button>
              )
            })}
            <button onClick={() => go(Math.round(zTo.current) - 1)} disabled={zTo.current <= 0} className="grid h-11 w-11 place-items-center rounded-full bg-white text-lg font-bold text-ink ring-1 ring-[#cfe6c9] disabled:opacity-30" aria-label={t('ps.z.out')}>
              🔍−
            </button>
          </div>
          {stage < Z_MAX && (
            <button onClick={deeper} className="ika-pop absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-[#ffb703] px-4 py-2 text-sm font-bold text-ink shadow">
              👆 {t(`ps.z.next.${STAGES[stage]}`)}
            </button>
          )}
        </div>

        {/* what is slowing the factory down, and Lumi's explanation */}
        <div className="grid gap-2 border-t border-[#cfe6c9] p-3 sm:grid-cols-[auto_1fr]">
          <div className="flex flex-wrap items-center gap-1.5 text-sm">
            <Meter label={`☀️ ${t('ps.z.light')}`} v={L} hot={lim === 'light'} />
            <Meter label="🫧 CO₂" v={Cq} hot={lim === 'co2'} />
            <Meter label={`🌡️ ${Math.round(s.water)} °C`} v={T} hot={lim === 'temp'} />
          </div>
          <div className="flex items-start gap-2">
            <LumiFace className="h-9 w-12 shrink-0" mood={mood} />
            <p key={tip ?? stage} className="ika-pop rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-sm leading-snug font-semibold text-ink shadow-sm">
              {tip ? t(`ps.z.tip.${tip}`) : stage === Z_MAX ? t(`ps.z.lim.${lim}`) : t(`ps.z.say.${STAGES[stage]}`)}
            </p>
          </div>
        </div>
        <p className="border-t border-[#cfe6c9] bg-white px-4 py-2 text-center text-sm font-bold text-ink">
          🫧 CO₂ + 💧 {t('ps.z.waterWord')} <span className="text-[#b07800]">—☀️ {t('ps.z.eqLight')} →</span> 🍬 {t('ps.z.glucoseWord')} + 🫧 O₂
        </p>
      </div>
    </div>
  )
}

function Legend() {
  const t = useT()
  return (
    <g transform={`translate(${W - 250} ${H - 92})`} className="pointer-events-none">
      <rect x="0" y="0" width="236" height="80" rx="14" fill="#ffffff" opacity="0.9" />
      <g transform="translate(18 20)">
        <circle r="6" fill="#ffcc33" />
        <text x="12" y="5" fontSize="12" fontWeight="700" fill="#1f2547">
          {t('ps.z.k.light')}
        </text>
      </g>
      <g transform="translate(128 20)">
        <path d="M0 -8 C5 -2 6 2 0 7 C-6 2 -5 -2 0 -8" fill="#4f8dff" />
        <text x="12" y="5" fontSize="12" fontWeight="700" fill="#1f2547">
          {t('ps.z.k.water')}
        </text>
      </g>
      <g transform="translate(18 42)">
        <path d="M0 -8 L3 -3 L8 0 L3 3 L0 8 L-3 3 L-8 0 L-3 -3 Z" fill="#ffd23f" stroke="#b07800" />
        <text x="12" y="5" fontSize="12" fontWeight="700" fill="#1f2547">
          {t('ps.z.k.energy')}
        </text>
      </g>
      <g transform="translate(128 42)">
        <circle cx="-5" r="5" fill="#ff6b6b" stroke="#fff" strokeWidth="1.2" />
        <circle cx="4" r="5" fill="#ff6b6b" stroke="#fff" strokeWidth="1.2" />
        <text x="13" y="5" fontSize="12" fontWeight="700" fill="#1f2547">
          {t('ps.z.k.o2')}
        </text>
      </g>
      <g transform="translate(18 64)">
        <circle cx="-7" r="4" fill="#ff6b6b" />
        <circle r="5" fill="#1f2547" />
        <circle cx="7" r="4" fill="#ff6b6b" />
        <text x="14" y="5" fontSize="12" fontWeight="700" fill="#1f2547">
          CO₂
        </text>
      </g>
      <g transform="translate(128 64)">
        <polygon points="0,-7 6,-3 6,3 0,7 -6,3 -6,-3" fill="#ffd23f" stroke="#b07800" />
        <text x="12" y="5" fontSize="12" fontWeight="700" fill="#1f2547">
          {t('ps.z.glucose')}
        </text>
      </g>
    </g>
  )
}

function Meter({ label, v, hot }: { label: string; v: number; hot: boolean }) {
  return (
    <div className={`rounded-2xl px-2.5 py-1.5 ${hot ? 'bg-[#fff0c2] ring-2 ring-[#ffb703]' : 'bg-white ring-1 ring-[#cfe6c9]'}`}>
      <p className="text-xs font-bold text-ink">
        {label} {hot && '🐢'}
      </p>
      <div className="mt-1 h-2 w-24 overflow-hidden rounded-full bg-[#e3efe0]">
        <div className="h-full rounded-full bg-[#2f9e44]" style={{ width: `${Math.round(Math.min(1, v) * 100)}%` }} />
      </div>
    </div>
  )
}

function Particle({ p, filter }: { p: Pt; filter: string }) {
  switch (p.k) {
    case 'photon':
    case 'bounce': {
      const col = filter === 'white' ? '#ffcc33' : FILTER_COLOUR[filter as keyof typeof FILTER_COLOUR]
      return (
        <g transform={`translate(${p.x} ${p.y})`}>
          <circle r="6" fill={col} opacity={p.k === 'bounce' ? 0.6 : 1} />
          <circle r="10" fill={col} opacity="0.25" />
        </g>
      )
    }
    case 'water':
      return <path transform={`translate(${p.x} ${p.y})`} d="M0 -8 C5 -2 6 2 0 7 C-6 2 -5 -2 0 -8" fill="#4f8dff" />
    case 'o2':
      return (
        <g transform={`translate(${p.x} ${p.y})`}>
          <circle cx="-5" r="6" fill="#ff6b6b" stroke="#fff" strokeWidth="1.5" />
          <circle cx="5" r="6" fill="#ff6b6b" stroke="#fff" strokeWidth="1.5" />
        </g>
      )
    case 'spark':
      return <path transform={`translate(${p.x} ${p.y})`} d="M0 -9 L3 -3 L9 0 L3 3 L0 9 L-3 3 L-9 0 L-3 -3 Z" fill="#ffd23f" stroke="#b07800" />
    case 'co2':
      return (
        <g transform={`translate(${p.x} ${p.y})`}>
          <circle cx="-9" r="5" fill="#ff6b6b" />
          <circle r="6.5" fill="#1f2547" />
          <circle cx="9" r="5" fill="#ff6b6b" />
        </g>
      )
    case 'sugar':
      return <polygon transform={`translate(${p.x} ${p.y})`} points="0,-9 8,-4 8,4 0,9 -8,4 -8,-4" fill="#ffd23f" stroke="#b07800" strokeWidth="1.5" />
  }
}

/* =====================================================================
   The stops of the zoom journey. Each is drawn so that the thing the next
   stop shows sits at the centre, F times smaller: zooming in by F turns
   one into the other.
   ===================================================================== */

/** a Hydrilla leaf: long and pointed with tiny teeth; full size fills the screen (stage 1) */
const LEAF_PATH = (() => {
  const top: string[] = []
  const bot: string[] = []
  const n = 34
  for (let i = 0; i <= n; i++) {
    const u = i / n
    const x = 60 + u * 680
    const half = Math.sin(Math.PI * Math.pow(u, 0.8)) * 78
    const tooth = i % 2 ? 7 : 0
    top.push(`${x.toFixed(1)},${(CY - half - tooth * Math.sin(Math.PI * u)).toFixed(1)}`)
    bot.unshift(`${x.toFixed(1)},${(CY + half + tooth * Math.sin(Math.PI * u)).toFixed(1)}`)
  }
  return `M${top.join(' L')} L${bot.join(' L')} Z`
})()

/** the same leaf, shrunk F times about a point, and turned */
function SmallLeaf({ x, y, angle, fill }: { x: number; y: number; angle: number; fill: string }) {
  // the leaf's base is at its left end: (60, CY) in full size
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${1 / F}) translate(${-60} ${-CY})`}>
      <path d={LEAF_PATH} fill={fill} stroke="#1f6b35" strokeWidth={F * 1.2} />
    </g>
  )
}

const STEM_X = CX - (CX - 60) / F

function Sprig({ L, onPick, text }: { L: number; onPick: () => void; text: boolean }) {
  const t = useT()
  const green = L > 0.1 ? '#38b24d' : '#5b9a62'
  const whorls = [-3, -2, -1, 0, 1, 2, 3].map((k) => CY + k * 70)
  return (
    <g>
      {/* water, and bubbles going up */}
      <rect x="-200" y="-200" width={W + 400} height={H + 400} fill="#dff2fb" />
      <rect x={STEM_X - 5} y={-60} width="10" height={H + 120} rx="5" fill="#2f8a3c" />
      {whorls.map((y, i) => (
        <g key={y}>
          {[0, 180, -38, -142, 38, 142].map((a) => (
            <SmallLeaf key={a} x={STEM_X} y={y} angle={a + (i % 2) * 12 * (a === 0 || a === 180 ? 0 : 1)} fill={green} />
          ))}
        </g>
      ))}
      {/* the leaf we zoom into */}
      <g onClick={onPick} className="cursor-pointer">
        <SmallLeaf x={STEM_X} y={CY} angle={0} fill="#4cd07d" />
        <ellipse cx={CX} cy={CY} rx="62" ry="22" fill="none" stroke="#ffb703" strokeWidth="3" strokeDasharray="6 4" />
      </g>
      {text && (
        <g className="pointer-events-none">
          <text x={CX + 70} y={CY - 26} fontSize="15" fontWeight="800" fill="#1f6b35">
            🍃 {t('ps.z.name.leaf')}
          </text>
          <text x="24" y="34" fontSize="16" fontWeight="800" fill="#1f6b35">
            🌿 {t('ps.z.name.sprig')}
          </text>
        </g>
      )}
    </g>
  )
}

/** one leaf, close up: it is made of rows of tiny cells */
function Leaf({ onPick, text }: { onPick: () => void; text: boolean }) {
  const t = useT()
  const cw = 120 / F
  const ch = 96 / F
  return (
    <g onClick={onPick} className="cursor-pointer">
      <defs>
        <pattern id="psCells" patternUnits="userSpaceOnUse" x={CX - cw / 2} y={CY - ch / 2} width={cw} height={ch * 2}>
          <rect x={0.6} y={0.6} width={cw - 1.2} height={ch - 1.2} rx="2.2" fill="#8fdc8f" stroke="#2f8a3c" strokeWidth="0.9" />
          <rect x={0.6 - cw / 2} y={ch + 0.6} width={cw - 1.2} height={ch - 1.2} rx="2.2" fill="#8fdc8f" stroke="#2f8a3c" strokeWidth="0.9" />
          <rect x={0.6 + cw / 2} y={ch + 0.6} width={cw - 1.2} height={ch - 1.2} rx="2.2" fill="#8fdc8f" stroke="#2f8a3c" strokeWidth="0.9" />
        </pattern>
        <clipPath id="psLeafClip">
          <path d={LEAF_PATH} />
        </clipPath>
      </defs>
      <path d={LEAF_PATH} fill="#4cd07d" />
      <rect x="0" y="0" width={W} height={H} fill="url(#psCells)" clipPath="url(#psLeafClip)" />
      <path d={LEAF_PATH} fill="none" stroke="#1f6b35" strokeWidth="5" />
      <line x1="62" y1={CY} x2="736" y2={CY} stroke="#2f8a3c" strokeWidth="4" opacity="0.5" />
      <rect x={CX - cw / 2 - 2} y={CY - ch / 2 - 2} width={cw + 4} height={ch + 4} rx="3" fill="none" stroke="#ffb703" strokeWidth="2.5" />
      {text && (
        <text x={CX} y={CY - 100} fontSize="15" fontWeight="800" fill="#1f6b35" textAnchor="middle" className="pointer-events-none">
          🔎 {t('ps.z.tinyBoxes')}
        </text>
      )}
    </g>
  )
}

/** the leaf's cells: chloroplasts stream round the edge of each one */
function Cells({ phase, L, onPick }: { phase: number; L: number; onPick: () => void }) {
  const cw = 120
  const ch = 96
  const list: { x: number; y: number; centre: boolean; k: number }[] = []
  for (let r = -4; r <= 4; r++)
    for (let c = -5; c <= 5; c++) {
      const x = CX + c * cw + (Math.abs(r) % 2 ? cw / 2 : 0)
      const y = CY + r * ch
      list.push({ x, y, centre: r === 0 && c === 0, k: (r * 7 + c * 3 + 50) % 11 })
    }
  return (
    <g>
      <rect x={-W} y={-H} width={W * 3} height={H * 3} fill="#4cd07d" />
      {list.map((cell, i) => (
        <g key={i} onClick={cell.centre ? onPick : undefined} className={cell.centre ? 'cursor-pointer' : ''}>
          <rect x={cell.x - 56} y={cell.y - 44} width="112" height="88" rx="14" fill="#eaf9e4" stroke={cell.centre ? '#ffb703' : '#2f8a3c'} strokeWidth={cell.centre ? 5 : 3} />
          {Array.from({ length: 9 }, (_, k) => {
            const a = ((k / 9 + phase + cell.k * 0.07) % 1) * Math.PI * 2
            const px = cell.x + Math.cos(a) * 46
            const py = cell.y + Math.sin(a) * 34
            return <ellipse key={k} cx={px} cy={py} rx="7" ry="4.5" fill={L > 0.1 ? '#2f9e44' : '#5b8c5f'} transform={`rotate(${(a * 180) / Math.PI + 90} ${px} ${py})`} />
          })}
          {cell.centre && (
            <ellipse cx={CX} cy={CY} rx={C.rx / F / F} ry={C.ry / F / F} fill="#2f9e44" stroke="#ffb703" strokeWidth="1.5" />
          )}
        </g>
      ))}
    </g>
  )
}

/** one cell: wall, vacuole, nucleus and its chloroplasts (one of them is Lumi) */
function OneCell({ phase, L, onPick, onPart, text }: { phase: number; L: number; onPick: () => void; onPart: (k: string) => () => void; text: boolean }) {
  const t = useT()
  const w = 112 * F
  const h = 88 * F
  const rx = C.rx / F
  const ry = C.ry / F
  const green = L > 0.1 ? '#2f9e44' : '#5b8c5f'
  return (
    <g>
      <rect x={-W} y={-H} width={W * 3} height={H * 3} fill="#eaf9e4" />
      <rect x={CX - w / 2} y={CY - h / 2} width={w} height={h} rx="98" fill="#f2fbef" stroke="#2f8a3c" strokeWidth="22" onClick={onPart('wall')} className="cursor-pointer" />
      <ellipse cx={CX + 20} cy={CY + 30} rx="260" ry="150" fill="#d8f0ff" opacity="0.8" onClick={onPart('vacuole')} className="cursor-pointer" />
      <circle cx={CX + 250} cy={CY + 150} r="46" fill="#d9c6f0" stroke="#8b6bbf" strokeWidth="4" onClick={onPart('nucleus')} className="cursor-pointer" />
      {Array.from({ length: 22 }, (_, k) => {
        // chloroplasts drift round the cell (cytoplasmic streaming)
        const a = ((k / 22 + phase * 0.6) % 1) * Math.PI * 2
        const rr = 0.78 + (k % 3) * 0.08
        const px = CX + Math.cos(a) * (w / 2 - 70) * rr
        const py = CY + Math.sin(a) * (h / 2 - 60) * rr
        return (
          <ellipse
            key={k}
            cx={px}
            cy={py}
            rx={rx}
            ry={ry}
            fill={green}
            stroke="#1f6b35"
            strokeWidth="2"
            transform={`rotate(${(a * 180) / Math.PI + 90} ${px} ${py})`}
            onClick={onPart('chloroplast')}
            className="cursor-pointer"
          />
        )
      })}
      {/* Lumi, in the middle */}
      <g onClick={onPick} className="cursor-pointer">
        <ellipse cx={CX} cy={CY} rx={rx} ry={ry} fill="#5cc47a" stroke="#ffb703" strokeWidth="4" />
        {[-24, -8, 8, 24].map((dx) => (
          <rect key={dx} x={CX + dx - 5} y={CY + 2} width="10" height="3" rx="1.5" fill="#2f8a3c" />
        ))}
        <circle cx={CX - 8} cy={CY - 7} r="2.6" fill="#1f2547" />
        <circle cx={CX + 8} cy={CY - 7} r="2.6" fill="#1f2547" />
      </g>
      <g className="pointer-events-none" fontSize="15" fontWeight="800" fill="#1f6b35" opacity={text ? 1 : 0}>
        <text x={CX} y={CY - ry - 14} textAnchor="middle">
          👆 {t('ps.z.thisIsLumi')}
        </text>
        <text x={CX + 250} y={CY + 215} textAnchor="middle" fill="#6b4fa0">
          {t('ps.z.nucleus')}
        </text>
        <text x={CX - 150} y={CY + 60} textAnchor="middle" fill="#2a7fd0">
          {t('ps.z.vacuole')}
        </text>
      </g>
    </g>
  )
}
