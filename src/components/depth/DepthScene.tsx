import { ContactShadows, Line, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useT } from '../../i18n/useLang'
import { JAR_H, LIQUID_COLOUR, SETTLE_MS } from '../../sim/depth'
import { plop, pour, unlockAudio } from '../../sim/sound'
import { imageHeight, nOf, settling, useDepth, type RdView } from '../../store/depth'
import { AlkaliBench } from '../alkali/AlkaliApparatus'
import { HoverRing, LabLabel, useInteractive } from '../alkali/AlkaliInteract'
import { Tag } from '../lab/Apparatus'

/* =====================================================================
   Layout: 1 unit = 1 m, so 1 cm = 0.01
   ===================================================================== */

const CM = 0.01
/** the tank: 30 cm wide, 16 cm deep, 22 cm tall, with 1.2 cm of sand on the bottom */
const TW = 0.3
const TD = 0.16
const TH = (JAR_H + 2) * CM
const SAND = 0.012
const P = {
  ruler: { x: TW / 2 + 0.018, z: TD / 2 - 0.01 },
  rod: { x: -TW / 2 - 0.13 },
  jug: { x: -0.5, z: 0.08 },
  bottles: { x0: 0.3, dx: 0.12, z: -0.12 },
}

function HitBox({ args, position }: { args: [number, number, number]; position: [number, number, number] }) {
  return (
    <mesh position={position}>
      <boxGeometry args={args} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  )
}

function LateTag({ position, children }: { position: [number, number, number]; children: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 300)
    return () => window.clearTimeout(id)
  }, [])
  if (!ready) return null
  return <Tag position={position}>{children}</Tag>
}

/* =====================================================================
   Hands-on: hold the jug to pour, hold the tap to drain, drag the pin,
   and (looking down) move your head to check for parallax
   ===================================================================== */

/** shared, per-frame hand state (kept out of the store so dragging doesn't re-render React) */
const hands = {
  /** head offset sideways while looking down (m), and where the drag wants it */
  head: 0,
  headTarget: 0,
  /** when the student last moved their head by hand: until then (and 2.5 s after) the head rocks by itself */
  manualAt: -1e9,
  /** 1 while the jug is pouring, -1 while the tap drains, 0 otherwise */
  flow: 0 as -1 | 0 | 1,
}

/** hold = run `step` now and then every `ms` until the pointer is released anywhere */
function useHold(step: () => boolean, ms: number, onStop?: () => void) {
  const timer = useRef<number | null>(null)
  const stop = () => {
    if (timer.current === null) return
    window.clearInterval(timer.current)
    timer.current = null
    onStop?.()
  }
  useEffect(() => () => stop(), []) // eslint-disable-line react-hooks/exhaustive-deps
  const start = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (timer.current !== null) return
    if (!step()) return onStop?.()
    timer.current = window.setInterval(() => {
      if (!step()) stop()
    }, ms)
    const up = () => {
      stop()
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  return start
}

/** the bouncing pointing hand on whatever the student should touch next */
function PointHand() {
  const target = useDepth((s) => {
    if (!s.fishWarm || s.fishOpen || s.readOpen || s.view === 'top') return null
    if (s.depth <= 0) return 'jug'
    if (s.runs.length === 0 && Date.now() - s.pouredAt > SETTLE_MS) return 'tank'
    return null
  })
  const [, tick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 1000)
    return () => window.clearInterval(id)
  }, [])
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (g.current) g.current.position.y = (target === 'jug' ? 0.2 : TH + 0.07) + Math.abs(Math.sin(clock.elapsedTime * 3)) * 0.02
  })
  if (!target) return null
  const x = target === 'jug' ? P.jug.x : 0
  const z = target === 'jug' ? P.jug.z : 0.02
  return (
    <group ref={g} position={[x, 0.2, z]}>
      <Tag position={[0, 0, 0]}>
        <span className="text-2xl leading-none">👇</span>
      </Tag>
    </group>
  )
}

/** the tap near the bottom of the tank: hold it to let liquid out */
function Tap() {
  const t = useT()
  const drain = useDepth((s) => s.pourStep)
  const it = useInteractive(true)
  const start = useHold(
    () => {
      hands.flow = -1
      const ok = drain(-1)
      if (ok) pour(320)
      return ok
    },
    330,
    () => {
      hands.flow = 0
    },
  )
  const x = TW / 2 + 0.004
  const z = -0.045
  return (
    <group>
      <group {...it.props} onPointerDown={start} position={[x, 0.03, z]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.005, 0.005, 0.022, 12]} />
          <meshStandardMaterial color="#c9ccd2" metalness={0.6} roughness={0.3} />
        </mesh>
        <mesh position={[0.011, 0.008, 0]}>
          <boxGeometry args={[0.004, 0.016, 0.012]} />
          <meshStandardMaterial color={it.hover ? '#ffb703' : '#e63946'} />
        </mesh>
        <HitBox args={[0.05, 0.05, 0.05]} position={[0.01, 0, 0]} />
      </group>
      <TapStream x={x + 0.012} z={z} />
      <HoverRing show={it.hover} x={x + 0.01} z={z} r={0.02} label={t('rd.hand.drain')} labelY={0.09} />
    </group>
  )
}

function TapStream({ x, z }: { x: number; z: number }) {
  const m = useRef<THREE.Mesh>(null)
  useFrame(() => {
    if (m.current) m.current.visible = hands.flow === -1 && useDepth.getState().depth > 0
  })
  const liquid = useDepth((s) => s.liquid)
  return (
    <mesh ref={m} position={[x, 0.013, z]} visible={false} raycast={() => null}>
      <cylinderGeometry args={[0.002, 0.003, 0.026, 8]} />
      <meshBasicMaterial color={LIQUID_COLOUR[liquid]} transparent opacity={0.8} />
    </mesh>
  )
}

/** While looking down: drag ↔ moves your head, drag ↕ (or the wheel) moves the pin. */
function TopDrag() {
  const { gl } = useThree()
  const view = useDepth((s) => s.view)
  useEffect(() => {
    if (view !== 'top') return
    const el = gl.domElement
    let start: { x: number; y: number; head: number; pin: number; axis: 'x' | 'y' | null } | null = null
    const down = (e: PointerEvent) => {
      start = { x: e.clientX, y: e.clientY, head: hands.head, pin: useDepth.getState().pin, axis: null }
      el.setPointerCapture?.(e.pointerId)
    }
    const move = (e: PointerEvent) => {
      if (!start) return
      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      if (!start.axis) {
        if (Math.hypot(dx, dy) < 6) return
        start.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      }
      if (start.axis === 'x') {
        hands.manualAt = performance.now()
        hands.headTarget = THREE.MathUtils.clamp(start.head + dx * 0.00025, -0.035, 0.035)
      } else useDepth.getState().setPin(start.pin - dy * 0.01)
    }
    const up = () => {
      start = null
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      hands.headTarget = 0
    }
  }, [view, gl])
  return null
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

const glass = (opacity = 0.16) => (
  <meshPhysicalMaterial color="#e9f7ff" roughness={0.02} transparent opacity={opacity} depthWrite={false} side={THREE.DoubleSide} />
)

/* =====================================================================
   The aquarium: glass, sand, plants, bubbles, sunlight ripples
   ===================================================================== */

function TankGlass() {
  const frame = '#2a5d9f'
  const bars: { p: [number, number, number]; s: [number, number, number] }[] = []
  for (const x of [-TW / 2, TW / 2]) for (const z of [-TD / 2, TD / 2]) bars.push({ p: [x, TH / 2, z], s: [0.008, TH, 0.008] })
  for (const y of [0.004, TH]) {
    for (const z of [-TD / 2, TD / 2]) bars.push({ p: [0, y, z], s: [TW + 0.008, 0.008, 0.008] })
    for (const x of [-TW / 2, TW / 2]) bars.push({ p: [x, y, 0], s: [0.008, 0.008, TD] })
  }
  return (
    <group>
      <mesh position={[0, TH / 2, 0]} renderOrder={4}>
        <boxGeometry args={[TW, TH, TD]} />
        {glass(0.13)}
      </mesh>
      {bars.map((b, i) => (
        <mesh key={i} position={b.p}>
          <boxGeometry args={b.s} />
          <meshStandardMaterial color={frame} roughness={0.4} metalness={0.3} />
        </mesh>
      ))}
    </group>
  )
}

function Sand() {
  const tex = useMemo(
    () =>
      canvasTex(256, 128, (g) => {
        g.fillStyle = '#f0d9a2'
        g.fillRect(0, 0, 256, 128)
        for (let i = 0; i < 900; i++) {
          g.fillStyle = ['#e6c98a', '#f7e6bd', '#d9b978'][i % 3]
          g.fillRect((i * 97) % 256, (i * 57) % 128, 2, 2)
        }
      }),
    [],
  )
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <group>
      <mesh position={[0, SAND / 2 + 0.004, 0]} receiveShadow>
        <boxGeometry args={[TW - 0.006, SAND, TD - 0.006]} />
        <meshStandardMaterial map={tex} roughness={1} />
      </mesh>
    </group>
  )
}

/** shimmering sunlight on the sand, only when there is liquid */
function Caustics() {
  const canvas = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 256
    return c
  }, [])
  const tex = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    return t
  }, [canvas])
  useEffect(() => {
    const g = canvas.getContext('2d')!
    g.clearRect(0, 0, 256, 256)
    g.strokeStyle = 'rgba(255,255,255,0.55)'
    g.lineWidth = 3
    for (let i = 0; i < 26; i++) {
      g.beginPath()
      const cx = (i * 71) % 256
      const cy = (i * 113) % 256
      g.ellipse(cx, cy, 18 + (i % 5) * 5, 10 + (i % 3) * 4, i, 0, Math.PI * 2)
      g.stroke()
    }
    tex.needsUpdate = true
  }, [canvas, tex])
  useEffect(() => () => tex.dispose(), [tex])
  const m = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const s = useDepth.getState()
    if (!m.current) return
    m.current.visible = s.depth > 0
    ;(m.current.material as THREE.MeshBasicMaterial).opacity = s.view === 'top' ? 0 : 0.6
    tex.offset.set(Math.sin(clock.elapsedTime * 0.3) * 0.2, clock.elapsedTime * 0.04)
  })
  return (
    <mesh ref={m} position={[0, SAND + 0.0045, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <planeGeometry args={[TW - 0.01, TD - 0.01]} />
      <meshBasicMaterial map={tex} transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  )
}

function Seaweed({ x, z, h, phase, colour }: { x: number; z: number; h: number; phase: number; colour: string }) {
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const s = useDepth.getState()
    if (!g.current) return
    const wet = s.depth * CM > h * 0.4
    const amp = wet ? 0.18 : 0.04
    g.current.children.forEach((c, i) => {
      c.rotation.z = Math.sin(clock.elapsedTime * 1.3 + phase + i * 0.7) * amp * (i + 1) * 0.5
    })
  })
  const segs = 4
  return (
    <group ref={g} position={[x, SAND + 0.004, z]}>
      {Array.from({ length: segs }).map((_, i) => (
        <mesh key={i} position={[0, (h / segs) * (i + 0.5), 0]}>
          <boxGeometry args={[0.012 * (1 - i * 0.18), h / segs, 0.003]} />
          <meshStandardMaterial color={colour} roughness={0.8} />
        </mesh>
      ))}
    </group>
  )
}

function Bubbles() {
  const N_B = 6
  const mesh = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const seeds = useMemo(() => Array.from({ length: N_B }, (_, i) => ({ x: 0.11 + Math.sin(i) * 0.008, z: -0.045 + Math.cos(i * 2) * 0.006, sp: 0.02 + (i % 4) * 0.006, ph: i / N_B })), [])
  useFrame(({ clock }) => {
    const m = mesh.current
    if (!m) return
    const s = useDepth.getState()
    const top = s.depth * CM
    m.visible = top > 0.02
    if (!m.visible) return
    seeds.forEach((b, i) => {
      const k = (clock.elapsedTime * b.sp * 8 + b.ph) % 1
      const y = SAND + 0.01 + k * (top - 0.012)
      dummy.position.set(b.x + Math.sin(clock.elapsedTime * 3 + i) * 0.003, y, b.z)
      dummy.scale.setScalar(0.0022 + k * 0.0022)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, N_B]} raycast={() => null} renderOrder={5}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshPhysicalMaterial color="#ffffff" transparent opacity={0.7} roughness={0} depthWrite={false} />
    </instancedMesh>
  )
}

/** the treasure: an open chest, with a gold coin in front of it on the sand (the coin is the object we look at) */
function Treasure() {
  const coin = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (coin.current)
      (coin.current.material as THREE.MeshStandardMaterial).emissiveIntensity =
        useDepth.getState().view === 'top' ? 1.1 : 0.25 + Math.sin(clock.elapsedTime * 3) * 0.15
  })
  return (
    <group position={[0, SAND + 0.004, -0.035]}>
      <mesh position={[0, 0.016, 0]} castShadow>
        <boxGeometry args={[0.06, 0.032, 0.036]} />
        <meshStandardMaterial color="#8b5a2b" roughness={0.8} />
      </mesh>
      {[-0.02, 0.02].map((x) => (
        <mesh key={x} position={[x, 0.016, 0.0185]}>
          <boxGeometry args={[0.006, 0.033, 0.002]} />
          <meshStandardMaterial color="#e3b341" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}
      {/* open lid */}
      <group position={[0, 0.032, -0.018]} rotation={[-1.1, 0, 0]}>
        <mesh position={[0, 0, 0.018]}>
          <boxGeometry args={[0.06, 0.006, 0.036]} />
          <meshStandardMaterial color="#7a4d24" roughness={0.8} />
        </mesh>
      </group>
      {/* gold inside the chest */}
      <mesh position={[0, 0.033, 0]}>
        <boxGeometry args={[0.054, 0.004, 0.03]} />
        <meshStandardMaterial color="#f5c542" emissive="#f5c542" emissiveIntensity={0.3} metalness={0.7} roughness={0.25} />
      </mesh>
      {/* the coin we measure */}
      <mesh position={[COIN_X, 0.0037, 0.045]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[0.0028, 20]} />
        <meshBasicMaterial color="#7a4a00" />
      </mesh>
      <mesh ref={coin} position={[COIN_X, 0.002, 0.045]}>
        <cylinderGeometry args={[0.013, 0.013, 0.003, 28]} />
        <meshStandardMaterial color="#f2c14e" emissive="#f2c14e" emissiveIntensity={0.3} metalness={0.7} roughness={0.25} />
      </mesh>
    </group>
  )
}

/** the coin sits near the left wall, so the pin tip and the coin fit in one view when looking down */
const COIN_X = -0.085
const COIN_Y = SAND + 0.007
const COIN_Z = 0.01

function Liquid() {
  const t = useT()
  const depth = useDepth((s) => s.depth)
  const liquid = useDepth((s) => s.liquid)
  const it = useInteractive(true, lookDown)
  const surf = useRef<THREE.Mesh>(null)
  const level = useRef(0)
  const liq = useRef<THREE.Mesh>(null)
  useFrame(({ clock }, dt) => {
    const s = useDepth.getState()
    level.current += (s.depth - level.current) * Math.min(1, dt * 3)
    const h = Math.max(0.0001, level.current * CM)
    const top = s.view === 'top'
    if (liq.current) {
      ;(liq.current.material as THREE.MeshPhysicalMaterial).opacity = top ? 0.14 : 0.32
      liq.current.scale.y = h
      liq.current.position.y = SAND + 0.004 + h / 2
      liq.current.visible = level.current > 0.05
    }
    if (surf.current) {
      ;(surf.current.material as THREE.MeshPhysicalMaterial).opacity = top ? 0.16 : 0.45
      surf.current.position.y = SAND + 0.004 + h
      surf.current.visible = level.current > 0.05
      const wob = settling(s) ? 0.025 * Math.sin(clock.elapsedTime * 14) : 0.004 * Math.sin(clock.elapsedTime * 2)
      surf.current.rotation.set(-Math.PI / 2 + wob, wob * 0.7, 0)
    }
  })
  return (
    <group>
      <group {...it.props}>
        <mesh ref={liq} renderOrder={2}>
          <boxGeometry args={[TW - 0.006, 1, TD - 0.006]} />
          <meshPhysicalMaterial color={LIQUID_COLOUR[liquid]} transparent opacity={0.32} depthWrite={false} roughness={0.05} />
        </mesh>
        <mesh ref={surf} renderOrder={3}>
          <planeGeometry args={[TW - 0.006, TD - 0.006]} />
          <meshPhysicalMaterial color={LIQUID_COLOUR[liquid]} transparent opacity={0.45} depthWrite={false} roughness={0.02} metalness={0.1} />
        </mesh>
        <HitBox args={[TW, TH, TD]} position={[0, TH / 2, 0]} />
      </group>
      {depth > 0 && (
        <LateTag position={[0, -0.012, TD / 2 + 0.04]}>
          H = {depth} cm
        </LateTag>
      )}
      <HoverRing show={it.hover} x={0} z={0} r={0.12} label={t('rd.hand.lookDown')} labelY={TH + 0.06} />
    </group>
  )
}

/** look down into the tank (needs some liquid first) */
function lookDown() {
  const s = useDepth.getState()
  if (s.depth <= 0) return void s.openRead(true) // says "pour first"
  s.setView('top')
}

/**
 * Seen from above, everything under the liquid looks raised: a point d below the surface seems to be d / n below it.
 * So while looking down, the underwater things are squashed towards the surface by 1/n, with the coin landing exactly
 * on its image. That is what the student lines the pin up with.
 */
function Underwater({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null)
  const cur = useRef(1)
  useFrame((_, dt) => {
    const s = useDepth.getState()
    const n = nOf(s)
    const want = s.view === 'top' && s.depth > 0 ? 1 / n : 1
    cur.current += (want - cur.current) * Math.min(1, dt * 3)
    const k = cur.current
    const base = SAND + 0.004
    const surf = base + s.depth * CM
    const done = n > 1 ? (1 - k) / (1 - 1 / n) : 0
    if (g.current) {
      g.current.scale.y = k
      g.current.position.y = surf * (1 - k) + (base - COIN_Y) * k * done
    }
  })
  return <group ref={g}>{children}</group>
}

function Tank() {
  return (
    <group>
      <Underwater>
        <Sand />
        <Caustics />
        <Treasure />
        <Seaweed x={-0.115} z={-0.05} h={0.11} phase={0} colour="#2f9e5b" />
        <Seaweed x={0.08} z={-0.06} h={0.13} phase={0.6} colour="#5cc47a" />
        <Bubbles />
      </Underwater>
      <Liquid />
      <TankGlass />
      <Tap />
    </group>
  )
}

/** The image of the coin (where it seems to be), shown with the light rays. */
function Rays() {
  const on = useDepth((s) => s.rays)
  const depth = useDepth((s) => s.depth)
  const liquid = useDepth((s) => s.liquid)
  const angle = useDepth((s) => s.angle)
  const mysteryIs = useDepth((s) => s.mysteryIs)
  if (!on || depth <= 0) return null
  const n = nOf({ liquid, mysteryIs })
  const base = SAND + 0.004
  const surfaceY = base + depth * CM
  const imgY = base + imageHeight({ depth, liquid, angle, mysteryIs }) * CM
  const coin = new THREE.Vector3(COIN_X, COIN_Y, COIN_Z)
  const lines: { pts: THREE.Vector3[]; dashed?: boolean; colour: string }[] = []
  for (const side of [-1, 1]) {
    const dxs = side * 0.022
    const xs = COIN_X + dxs
    const inAngle = Math.atan2(Math.abs(dxs), surfaceY - coin.y)
    const outAngle = Math.asin(Math.min(0.99, n * Math.sin(inAngle)))
    const top = new THREE.Vector3(xs + side * Math.tan(outAngle) * 0.1, surfaceY + 0.1, COIN_Z)
    lines.push({ pts: [coin, new THREE.Vector3(xs, surfaceY, COIN_Z), top], colour: '#ffd23f' })
    lines.push({ pts: [new THREE.Vector3(xs, surfaceY, COIN_Z), new THREE.Vector3(COIN_X, imgY, COIN_Z)], dashed: true, colour: '#ff6b6b' })
  }
  return (
    <group>
      {lines.map((l, i) => (
        <Line key={i} points={l.pts} color={l.colour} lineWidth={3} dashed={l.dashed} dashSize={0.006} gapSize={0.004} raycast={() => null} />
      ))}
      <mesh position={[COIN_X, imgY, COIN_Z]} raycast={() => null}>
        <cylinderGeometry args={[0.013, 0.013, 0.003, 28]} />
        <meshBasicMaterial color="#ff6b6b" transparent opacity={0.5} depthWrite={false} />
      </mesh>
    </group>
  )
}

/* =====================================================================
   Ruler, retort stand and the treasure finder (search pin)
   ===================================================================== */

function Ruler() {
  const t = useT()
  const it = useInteractive(true, lookDown)
  const tex = useMemo(
    () =>
      canvasTex(64, 1024, (c) => {
        c.fillStyle = '#ffe9a8'
        c.fillRect(0, 0, 64, 1024)
        c.fillStyle = '#1f2547'
        c.strokeStyle = '#1f2547'
        c.font = 'bold 30px "Figtree Variable", Arial, sans-serif'
        for (let mm = 0; mm <= 200; mm++) {
          const y = 1024 - (mm / 200) * 1024
          const cm = mm % 10 === 0
          c.lineWidth = cm ? 3 : 1.2
          c.beginPath()
          c.moveTo(0, y)
          c.lineTo(cm ? 30 : mm % 5 === 0 ? 20 : 11, y)
          c.stroke()
          if (cm && mm > 0 && mm < 200 && (mm / 10) % 2 === 0) c.fillText(String(mm / 10), 30, y + 10)
        }
      }),
    [],
  )
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <group>
      <group {...it.props} position={[P.ruler.x, SAND + 0.004 + (JAR_H * CM) / 2, P.ruler.z]}>
        <mesh>
          <boxGeometry args={[0.018, JAR_H * CM, 0.003]} />
          <meshStandardMaterial color="#ffe08a" />
        </mesh>
        <mesh position={[0, 0, 0.0016]}>
          <planeGeometry args={[0.018, JAR_H * CM]} />
          <meshBasicMaterial map={tex} />
        </mesh>
        <HitBox args={[0.04, 0.22, 0.03]} position={[0, 0, 0]} />
      </group>
      <HoverRing show={it.hover} x={P.ruler.x} z={P.ruler.z} r={0.02} label={t('rd.hand.lookDown')} labelY={0.28} />
    </group>
  )
}

function Stand() {
  const t = useT()
  const pin = useDepth((s) => s.pin)
  const view = useDepth((s) => s.view)
  const setPin = useDepth((s) => s.setPin)
  const it = useInteractive(view !== 'top')
  const { camera, gl, controls } = useThree()
  const [dragging, setDragging] = useState(false)
  const flag = useRef<THREE.Mesh>(null)
  const slide = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (flag.current) flag.current.rotation.y = Math.sin(clock.elapsedTime * 4) * 0.25
    if (slide.current) {
      const st = useDepth.getState()
      const off = st.view === 'top' && st.depth > 0 ? hands.head * (st.pin - imageHeight(st)) * PARALLAX_GAIN : 0
      slide.current.position.z += (off - slide.current.position.z) * 0.3
    }
  })
  const y = SAND + 0.004 + pin * CM
  const clampX = P.rod.x
  const tipX = -TW / 2 - 0.006
  const z = COIN_Z

  const grab = (e: ThreeEvent<PointerEvent>) => {
    if (view === 'top') return
    e.stopPropagation()
    const orbit = controls as unknown as OrbitControlsImpl | null
    if (orbit) orbit.enabled = false
    setDragging(true)
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -z)
    const ray = new THREE.Raycaster()
    const hit = new THREE.Vector3()
    const move = (ev: PointerEvent) => {
      const r = gl.domElement.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camera)
      if (ray.ray.intersectPlane(plane, hit)) setPin((hit.y - SAND - 0.004) / CM)
    }
    const up = () => {
      if (orbit) orbit.enabled = true
      setDragging(false)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  return (
    <group ref={slide}>
      <mesh position={[clampX - 0.02, 0.004, 0]}>
        <boxGeometry args={[0.12, 0.008, 0.09]} />
        <meshStandardMaterial color="#2a5d9f" />
      </mesh>
      <mesh position={[clampX, 0.16, 0]}>
        <cylinderGeometry args={[0.005, 0.005, 0.32, 12]} />
        <meshStandardMaterial color="#c9ccd2" metalness={0.6} roughness={0.3} />
      </mesh>
      <group {...it.props} onPointerDown={grab}>
        <mesh position={[clampX, y, z]}>
          <boxGeometry args={[0.022, 0.022, 0.022]} />
          <meshStandardMaterial color={it.hover || dragging ? '#ffb703' : '#ff8a3d'} />
        </mesh>
        <mesh position={[(clampX + tipX) / 2, y, z]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.0014, 0.0014, tipX - clampX, 8]} />
          <meshStandardMaterial color="#d7dbe2" metalness={0.8} roughness={0.2} />
        </mesh>
        {/* a little flag: the treasure finder */}
        <mesh position={[clampX + 0.03, y + 0.012, z]}>
          <cylinderGeometry args={[0.0012, 0.0012, 0.024, 6]} />
          <meshStandardMaterial color="#5b3d26" />
        </mesh>
        <mesh ref={flag} position={[clampX + 0.039, y + 0.019, z]}>
          <planeGeometry args={[0.018, 0.012]} />
          <meshStandardMaterial color="#e63946" side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[tipX, y, z]}>
          <sphereGeometry args={[0.003, 10, 8]} />
          <meshStandardMaterial color="#e63946" emissive="#e63946" emissiveIntensity={0.4} />
        </mesh>
        <HitBox args={[0.16, 0.05, 0.05]} position={[(clampX + tipX) / 2, y, z]} />
      </group>
      {view === 'top' && (
        <Line
          points={[
            [tipX, y, z],
            [COIN_X + 0.018, y, z],
          ]}
          color="#ff2e4d"
          lineWidth={4}
          dashed
          dashSize={0.006}
          gapSize={0.004}
          depthTest={false}
          renderOrder={20}
          raycast={() => null}
        />
      )}
      <HoverRing show={it.hover && !dragging} x={clampX} z={0} r={0.03} label={t('rd.hand.dragPin')} labelY={y + 0.05} />
    </group>
  )
}

/* =====================================================================
   The jug to pour from, and the bottles (one per level)
   ===================================================================== */

function Jug() {
  const t = useT()
  const liquid = useDepth((s) => s.liquid)
  const pourStep = useDepth((s) => s.pourStep)
  const it = useInteractive(true)
  const g = useRef<THREE.Group>(null)
  const stream = useRef<THREE.Mesh>(null)
  const start = useHold(
    () => {
      hands.flow = 1
      const ok = pourStep(1)
      if (ok) pour(340)
      return ok
    },
    420,
    () => {
      hands.flow = 0
      plop(false)
    },
  )
  const { x, z } = P.jug
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 6)
    const on = hands.flow === 1
    const j = g.current
    if (j) {
      j.position.lerp(on ? POUR_AT : new THREE.Vector3(x, 0, z), k)
      j.rotation.z += ((on ? -1.15 : 0) - j.rotation.z) * k
    }
    const st = stream.current
    if (st) {
      const surf = SAND + 0.004 + useDepth.getState().depth * CM
      const top = 0.235
      st.visible = on && j !== null && j.position.distanceTo(POUR_AT) < 0.03
      st.scale.y = Math.max(0.001, top - surf)
      st.position.y = (top + surf) / 2
    }
  })
  return (
    <group>
      <group ref={g} {...it.props} onPointerDown={start} position={[x, 0, z]}>
        <mesh position={[0, 0.04, 0]} renderOrder={1}>
          <cylinderGeometry args={[0.042, 0.04, 0.07, 28]} />
          <meshPhysicalMaterial color={LIQUID_COLOUR[liquid]} transparent opacity={0.6} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.055, 0]} renderOrder={3}>
          <cylinderGeometry args={[0.046, 0.044, 0.11, 28, 1, true]} />
          {glass(0.3)}
        </mesh>
        <mesh position={[-0.046, 0.07, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <torusGeometry args={[0.022, 0.005, 8, 16, Math.PI]} />
          <meshStandardMaterial color="#2a5d9f" />
        </mesh>
        <HitBox args={[0.12, 0.13, 0.11]} position={[0, 0.06, 0]} />
      </group>
      <mesh ref={stream} position={[-0.11, 0.2, 0.0]} visible={false} raycast={() => null}>
        <cylinderGeometry args={[0.004, 0.006, 1, 10]} />
        <meshBasicMaterial color={LIQUID_COLOUR[liquid]} transparent opacity={0.75} />
      </mesh>
      <HoverRing show={it.hover} x={x} z={z} r={0.06} label={t('rd.hand.holdPour')} labelY={0.19} />
    </group>
  )
}

/** where the jug goes while pouring: above the left of the tank, tipped over */
const POUR_AT = new THREE.Vector3(-0.19, 0.2, 0.0)

function OceanWall() {
  const tex = useMemo(
    () =>
      canvasTex(512, 256, (g) => {
        const grd = g.createLinearGradient(0, 0, 0, 256)
        grd.addColorStop(0, '#8fdcff')
        grd.addColorStop(0.55, '#4fb3e8')
        grd.addColorStop(1, '#2a7fc2')
        g.fillStyle = grd
        g.fillRect(0, 0, 512, 256)
      }),
    [],
  )
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <group>
      <mesh position={[0, 0.8, -2.2]} raycast={() => null}>
        <planeGeometry args={[7, 3.5]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <SoftWaves />
      <BackBubbles />
    </group>
  )
}

/** a few soft white wave lines that drift slowly sideways */
function SoftWaves() {
  const tex = useMemo(() => {
    const t = canvasTex(512, 256, (g) => {
      g.clearRect(0, 0, 512, 256)
      g.strokeStyle = 'rgba(255,255,255,0.3)'
      g.lineCap = 'round'
      ;[
        [50, 7],
        [120, 5],
        [190, 4],
      ].forEach(([y, w], i) => {
        g.lineWidth = w
        g.beginPath()
        for (let x = 0; x <= 512; x += 4) g.lineTo(x, y + Math.sin((x / 512) * Math.PI * 4 + i) * 9)
        g.stroke()
      })
    })
    t.wrapS = THREE.RepeatWrapping
    return t
  }, [])
  useEffect(() => () => tex.dispose(), [tex])
  useFrame((_, dt) => {
    tex.offset.x = (tex.offset.x + dt * 0.012) % 1
  })
  return (
    <mesh position={[0, 0.4, -2.19]} raycast={() => null}>
      <planeGeometry args={[7, 0.8]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

/** little bubbles rising slowly far behind the tank */
function BackBubbles() {
  const COUNT = 16
  const mesh = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const seeds = useMemo(
    () => Array.from({ length: COUNT }, (_, i) => ({ x: -2.6 + ((i * 0.37) % 1) * 5.2, r: 0.018 + (i % 3) * 0.012, sp: 0.05 + (i % 4) * 0.02, ph: (i * 0.618) % 1 })),
    [],
  )
  useFrame(({ clock }) => {
    const m = mesh.current
    if (!m) return
    const t = clock.elapsedTime
    seeds.forEach((b, i) => {
      const k = (b.ph + t * b.sp * 0.4) % 1
      dummy.position.set(b.x + Math.sin(t * 0.8 + i) * 0.03, k * 0.85, -2.15)
      dummy.scale.setScalar(b.r * (k > 0.9 ? (1 - k) * 10 : 1))
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, COUNT]} raycast={() => null}>
      <circleGeometry args={[1, 20]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.45} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  )
}

function Lights() {
  return (
    <>
      <color attach="background" args={['#bfe9ff']} />
      <fog attach="fog" args={['#bfe9ff', 4, 14]} />
      <ambientLight intensity={0.85} />
      <directionalLight position={[1.5, 3, 2]} intensity={1.5} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-2, 1.5, -1]} intensity={0.45} color="#d6f1ff" />
      <pointLight position={[0, 0.5, 0.2]} intensity={0.4} color="#bdf0ff" distance={2} />
    </>
  )
}

/* =====================================================================
   Camera
   ===================================================================== */

/** looking straight down at the coin and the pin tip, with the pin coming in from the bottom of the screen */
const TOP_X = -0.118
const TOP_Y = 0.29
/** how far (m) the pin seems to slide per m of head movement per cm it is off the image */
const PARALLAX_GAIN = 2
const UP_TOP = new THREE.Vector3(1, 0, 0)
const UP_Y = new THREE.Vector3(0, 1, 0)

function baseView(view: RdView) {
  if (view === 'close') return { pos: new THREE.Vector3(0.0, 0.2, 0.42), look: new THREE.Vector3(-0.03, 0.08, 0) }
  return { pos: new THREE.Vector3(-0.04, 0.32, 0.9), look: new THREE.Vector3(-0.04, 0.1, 0) }
}

function viewTarget(view: RdView, aspect = 1.6) {
  const base = baseView(view)
  const k = THREE.MathUtils.clamp(1.45 / aspect, 1, 2.2)
  if (k === 1) return base
  return { pos: base.look.clone().add(base.pos.clone().sub(base.look).multiplyScalar(k)), look: base.look }
}

function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const view = useDepth((s) => s.view)
  const setView = useDepth((s) => s.setView)
  const { camera, size } = useThree()
  const flying = useRef(false)
  const wasTop = useRef(false)
  useEffect(() => {
    if (view !== 'free') flying.current = true
    const c = controls.current
    if (view === 'top') {
      wasTop.current = true
      if (c) c.enabled = false
    } else if (wasTop.current && c) {
      // back from looking down: hand the camera back to the orbit controls
      wasTop.current = false
      camera.up.copy(UP_Y)
      c.target.set(TOP_X, 0.03, COIN_Z)
      c.enabled = true
      c.update()
    }
  }, [view, controls, camera])
  useFrame(({ clock }, dt) => {
    if (view === 'top') {
      const k = 1 - Math.exp(-dt * 4)
      // the head rocks gently by itself, unless the student is moving it
      const auto = performance.now() - hands.manualAt > 2500
      const want = auto ? 0.03 * Math.sin(clock.elapsedTime * 1.6) : hands.headTarget
      hands.head += (want - hands.head) * Math.min(1, dt * (auto ? 4 : 10))
      camera.position.lerp(new THREE.Vector3(TOP_X, TOP_Y, COIN_Z + hands.head * 0.5), k)
      camera.up.lerp(UP_TOP, k).normalize()
      camera.lookAt(TOP_X, 0, COIN_Z + hands.head * 0.5)
      return
    }
    if (!flying.current || view === 'free' || !controls.current) return
    const { pos, look } = viewTarget(view, size.width / Math.max(1, size.height))
    const k = 1 - Math.exp(-dt * 4)
    camera.position.lerp(pos, k)
    controls.current.target.lerp(look, k)
    controls.current.update()
    if (camera.position.distanceTo(pos) < 0.003 && controls.current.target.distanceTo(look) < 0.003) flying.current = false
  })
  useEffect(() => {
    const c = controls.current
    if (!c) return
    const onStart = () => {
      if (flying.current) {
        flying.current = false
        setView('free')
      }
    }
    c.addEventListener('start', onStart)
    return () => c.removeEventListener('start', onStart)
  }, [controls, setView])
  return null
}

function slideX(c: OrbitControlsImpl, dx: number) {
  const tx = THREE.MathUtils.clamp(c.target.x + dx, -0.6, 0.6)
  const real = tx - c.target.x
  c.target.x += real
  c.object.position.x += real
  c.update()
}

function ZoomPanHandler({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { camera } = useThree()
  const zoomReq = useDepth((s) => s.zoomRequest)
  const panReq = useDepth((s) => s.panRequest)
  useEffect(() => {
    const c = controls.current
    if (!c || zoomReq.id === 0) return
    const offset = camera.position.clone().sub(c.target)
    const dist = THREE.MathUtils.clamp(offset.length() * zoomReq.factor, c.minDistance, c.maxDistance)
    camera.position.copy(c.target).add(offset.setLength(dist))
    c.update()
    useDepth.getState().setView('free')
  }, [zoomReq, camera, controls])
  useEffect(() => {
    const c = controls.current
    if (!c || panReq.id === 0) return
    slideX(c, panReq.dx * 0.08)
    useDepth.getState().setView('free')
  }, [panReq, controls])
  return null
}

function InitTarget({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { size } = useThree()
  useEffect(() => {
    const c = controls.current
    if (!c) return
    const v = viewTarget('overview', size.width / Math.max(1, size.height))
    c.target.copy(v.look)
    c.object.position.copy(v.pos)
    c.update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls])
  return null
}

function ScreenProbe() {
  const { camera, gl } = useThree()
  useEffect(() => {
    const w = window as unknown as {
      __rdScreen?: (x: number, y: number, z: number) => [number, number]
      __rdTest?: boolean
      __rdStore?: typeof useDepth
    }
    if (w.__rdTest) w.__rdStore = useDepth
    w.__rdScreen = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera)
      const r = gl.domElement.getBoundingClientRect()
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]
    }
    return () => {
      delete w.__rdScreen
    }
  }, [camera, gl])
  return null
}

const LABELS: { key: string; pos: [number, number, number] }[] = [
  { key: 'rd.part.jar', pos: [0, 0.26, 0] },
  { key: 'rd.part.ruler', pos: [P.ruler.x + 0.02, 0.21, P.ruler.z] },
  { key: 'rd.part.stand', pos: [P.rod.x, 0.32, 0] },
  { key: 'rd.part.jug', pos: [P.jug.x, 0.13, P.jug.z] },
]

function Labels() {
  const t = useT()
  const show = useDepth((s) => s.showLabels)
  const [ready, setReady] = useState(false)
  useFrame(() => {
    if (!ready) setReady(true)
  })
  if (!show || !ready) return null
  return (
    <group>
      {LABELS.map((l) => (
        <group key={l.key}>
          <LabLabel position={l.pos}>{t(l.key)}</LabLabel>
        </group>
      ))}
    </group>
  )
}

export default function DepthScene() {
  const controls = useRef<OrbitControlsImpl | null>(null)
  const start = viewTarget('overview')
  const wrap = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const c = controls.current
      if (!c || e.ctrlKey || e.metaKey) return
      e.preventDefault()
      e.stopPropagation()
      if (useDepth.getState().view === 'top') {
        useDepth.getState().movePin(e.deltaY > 0 ? -0.1 : 0.1)
        return
      }
      const step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      const stepX = e.deltaMode === 1 ? e.deltaX * 16 : e.deltaX
      slideX(c, (step + stepX) * 0.0004)
      useDepth.getState().setView('free')
    }
    el.addEventListener('wheel', onWheel, { passive: false, capture: true })
    const unlock = ['pointerdown', 'touchend', 'click']
    unlock.forEach((ev) => el.addEventListener(ev, unlockAudio, { capture: true }))
    return () => {
      el.removeEventListener('wheel', onWheel, { capture: true })
      unlock.forEach((ev) => el.removeEventListener(ev, unlockAudio, { capture: true }))
    }
  }, [])

  return (
    <div ref={wrap} className="h-full w-full">
      <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ position: start.pos.toArray(), fov: 40, near: 0.005, far: 40 }} gl={{ antialias: true }}>
        <Lights />
        <OceanWall />
        <AlkaliBench />
        <Tank />
        <Rays />
        <Ruler />
        <Stand />
        <Jug />
        <PointHand />
        <TopDrag />
        <ContactShadows position={[0, 0.001, 0]} scale={2} blur={2} opacity={0.3} far={0.5} frames={1} />
        <Labels />
        <OrbitControls ref={controls} makeDefault enableDamping minDistance={0.12} maxDistance={3} minPolarAngle={0.05} maxPolarAngle={Math.PI / 2 - 0.04} />
        <CameraRig controls={controls} />
        <ZoomPanHandler controls={controls} />
        <InitTarget controls={controls} />
        <ScreenProbe />
      </Canvas>
    </div>
  )
}
