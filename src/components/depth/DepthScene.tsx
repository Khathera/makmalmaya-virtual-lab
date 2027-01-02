import { ContactShadows, Line, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useT } from '../../i18n/useLang'
import { JAR_H, LIQUID_COLOUR } from '../../sim/depth'
import { unlockAudio } from '../../sim/sound'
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
    if (coin.current) (coin.current.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.25 + Math.sin(clock.elapsedTime * 3) * 0.15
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
      <mesh ref={coin} position={[0, 0.002, 0.045]}>
        <cylinderGeometry args={[0.013, 0.013, 0.003, 28]} />
        <meshStandardMaterial color="#f2c14e" emissive="#f2c14e" emissiveIntensity={0.3} metalness={0.7} roughness={0.25} />
      </mesh>
    </group>
  )
}

const COIN_Y = SAND + 0.007
const COIN_Z = 0.01

function Liquid() {
  const t = useT()
  const depth = useDepth((s) => s.depth)
  const liquid = useDepth((s) => s.liquid)
  const change = useDepth((s) => s.changeDepth)
  const it = useInteractive(true, () => change(1))
  const surf = useRef<THREE.Mesh>(null)
  const level = useRef(0)
  const liq = useRef<THREE.Mesh>(null)
  useFrame(({ clock }, dt) => {
    const s = useDepth.getState()
    level.current += (s.depth - level.current) * Math.min(1, dt * 3)
    const h = Math.max(0.0001, level.current * CM)
    if (liq.current) {
      liq.current.scale.y = h
      liq.current.position.y = SAND + 0.004 + h / 2
      liq.current.visible = level.current > 0.05
    }
    if (surf.current) {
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
      <HoverRing show={it.hover} x={0} z={0} r={0.12} label={t('rd.hand.pour')} labelY={TH + 0.06} />
    </group>
  )
}

function Tank() {
  return (
    <group>
      <Sand />
      <Caustics />
      <Treasure />
      <Seaweed x={-0.115} z={-0.05} h={0.11} phase={0} colour="#2f9e5b" />
      <Seaweed x={0.08} z={-0.06} h={0.13} phase={0.6} colour="#5cc47a" />
      <Bubbles />
      <Liquid />
      <TankGlass />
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
  const coin = new THREE.Vector3(0, COIN_Y, COIN_Z)
  const lines: { pts: THREE.Vector3[]; dashed?: boolean; colour: string }[] = []
  for (const side of [-1, 1]) {
    const xs = side * 0.022
    const inAngle = Math.atan2(Math.abs(xs), surfaceY - coin.y)
    const outAngle = Math.asin(Math.min(0.99, n * Math.sin(inAngle)))
    const top = new THREE.Vector3(xs + side * Math.tan(outAngle) * 0.1, surfaceY + 0.1, COIN_Z)
    lines.push({ pts: [coin, new THREE.Vector3(xs, surfaceY, COIN_Z), top], colour: '#ffd23f' })
    lines.push({ pts: [new THREE.Vector3(xs, surfaceY, COIN_Z), new THREE.Vector3(0, imgY, COIN_Z)], dashed: true, colour: '#ff6b6b' })
  }
  return (
    <group>
      {lines.map((l, i) => (
        <Line key={i} points={l.pts} color={l.colour} lineWidth={3} dashed={l.dashed} dashSize={0.006} gapSize={0.004} raycast={() => null} />
      ))}
      <mesh position={[0, imgY, COIN_Z]} raycast={() => null}>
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
  const open = useDepth((s) => s.openEye)
  const it = useInteractive(true, () => open(true))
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
      <HoverRing show={it.hover} x={P.ruler.x} z={P.ruler.z} r={0.02} label={t('rd.hand.look')} labelY={0.28} />
    </group>
  )
}

function Stand() {
  const t = useT()
  const pin = useDepth((s) => s.pin)
  const move = useDepth((s) => s.movePin)
  const up = useInteractive(true, () => move(1))
  const down = useInteractive(true, () => move(-1))
  const flag = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (flag.current) flag.current.rotation.y = Math.sin(clock.elapsedTime * 4) * 0.25
  })
  const y = SAND + 0.004 + pin * CM
  const clampX = P.rod.x
  const tipX = -TW / 2 - 0.006
  return (
    <group>
      <mesh position={[clampX - 0.02, 0.004, 0]}>
        <boxGeometry args={[0.12, 0.008, 0.09]} />
        <meshStandardMaterial color="#2a5d9f" />
      </mesh>
      <mesh position={[clampX, 0.16, 0]}>
        <cylinderGeometry args={[0.005, 0.005, 0.32, 12]} />
        <meshStandardMaterial color="#c9ccd2" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[clampX, y, 0]}>
        <boxGeometry args={[0.02, 0.02, 0.02]} />
        <meshStandardMaterial color="#ff8a3d" />
      </mesh>
      <mesh position={[(clampX + tipX) / 2, y, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.0014, 0.0014, tipX - clampX, 8]} />
        <meshStandardMaterial color="#d7dbe2" metalness={0.8} roughness={0.2} />
      </mesh>
      {/* a little flag: the treasure finder */}
      <mesh position={[clampX + 0.03, y + 0.012, 0]}>
        <cylinderGeometry args={[0.0012, 0.0012, 0.024, 6]} />
        <meshStandardMaterial color="#5b3d26" />
      </mesh>
      <mesh ref={flag} position={[clampX + 0.039, y + 0.019, 0]}>
        <planeGeometry args={[0.018, 0.012]} />
        <meshStandardMaterial color="#e63946" side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[tipX, y, 0]}>
        <sphereGeometry args={[0.003, 10, 8]} />
        <meshStandardMaterial color="#e63946" emissive="#e63946" emissiveIntensity={0.4} />
      </mesh>
      <group {...up.props} position={[clampX - 0.032, y + 0.022, 0.012]}>
        <mesh>
          <coneGeometry args={[0.01, 0.018, 14]} />
          <meshStandardMaterial color={up.hover ? '#ffb703' : '#2a5d9f'} />
        </mesh>
        <HitBox args={[0.035, 0.035, 0.035]} position={[0, 0, 0]} />
      </group>
      <group {...down.props} position={[clampX - 0.032, y - 0.022, 0.012]} rotation={[Math.PI, 0, 0]}>
        <mesh>
          <coneGeometry args={[0.01, 0.018, 14]} />
          <meshStandardMaterial color={down.hover ? '#ffb703' : '#2a5d9f'} />
        </mesh>
        <HitBox args={[0.035, 0.035, 0.035]} position={[0, 0, 0]} />
      </group>
      <HoverRing show={up.hover} x={clampX - 0.032} z={0.012} r={0.016} label={t('rd.hand.pinUp')} labelY={y + 0.07} />
      <HoverRing show={down.hover} x={clampX - 0.032} z={0.012} r={0.016} label={t('rd.hand.pinDown')} labelY={y + 0.025} />
    </group>
  )
}

/* =====================================================================
   The jug to pour from, and the bottles (one per level)
   ===================================================================== */

function Jug() {
  const t = useT()
  const liquid = useDepth((s) => s.liquid)
  const change = useDepth((s) => s.changeDepth)
  const it = useInteractive(true, () => change(1))
  const { x, z } = P.jug
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.04, 0]} renderOrder={1}>
          <cylinderGeometry args={[0.042, 0.04, 0.07, 28]} />
          <meshPhysicalMaterial color={LIQUID_COLOUR[liquid]} transparent opacity={0.6} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.055, 0]} renderOrder={3}>
          <cylinderGeometry args={[0.046, 0.044, 0.11, 28, 1, true]} />
          {glass(0.3)}
        </mesh>
        <mesh position={[0.046, 0.07, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.022, 0.005, 8, 16, Math.PI]} />
          <meshStandardMaterial color="#2a5d9f" />
        </mesh>
        <HitBox args={[0.12, 0.13, 0.11]} position={[0, 0.06, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.06} label={t('rd.hand.pour')} labelY={0.19} />
    </group>
  )
}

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
  useEffect(() => {
    if (view !== 'free') flying.current = true
  }, [view])
  useFrame((_, dt) => {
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
