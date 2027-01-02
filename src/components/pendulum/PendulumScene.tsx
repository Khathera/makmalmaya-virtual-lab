import { ContactShadows, OrbitControls, Stars } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useT } from '../../i18n/useLang'
import { G, lengthOf, PLANETS, type Planet } from '../../sim/pendulum'
import { beep, click, unlockAudio } from '../../sim/sound'
import { phys, usePendulum, type PdView } from '../../store/pendulum'
import { AlkaliBench } from '../alkali/AlkaliApparatus'
import { HoverRing, LabLabel, useInteractive } from '../alkali/AlkaliInteract'
import { Tag } from '../lab/Apparatus'
import Scenery from './Scenery'

/* =====================================================================
   Layout (1 unit = 1 m, bench top y = 0)
   ===================================================================== */

export const PIVOT = new THREE.Vector3(0, 1.5, 0)
/** the bob is drawn a little bigger than 2.5 cm so it is easy to see and click */
const BOB_VIS = 0.028
const P = {
  rod: { x: -0.38 },
  ruler: { x: 0.13, z: -0.02 },
  watch: { x: 0.78, z: 0.18 },
  gateRest: { x: 0.45, z: -0.38 },
  globes: { x0: 1.1, dx: 0.25, z: -0.3 },
  notebook: { x: 1.5, z: 0.22 },
}

export const PLANET_BG: Record<Planet, string> = { earth: '#d6e6f0', moon: '#0b0f1f', mars: '#e7a07a', jupiter: '#ead2a8' }

function HitBox({ args, position }: { args: [number, number, number]; position: [number, number, number] }) {
  return (
    <mesh position={position}>
      <boxGeometry args={args} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  )
}

function useNoRaycast(ref: React.RefObject<THREE.Object3D | null>) {
  useLayoutEffect(() => {
    ref.current?.traverse((o) => {
      o.raycast = () => {}
    })
  })
}

/** an object's name: only shown when "Show labels" is on */
function NameTag(props: { position: [number, number, number]; children: React.ReactNode }) {
  const show = usePendulum((s) => s.showLabels)
  return show ? <LateTag {...props} /> : null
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

/* =====================================================================
   The physics: integrate the swing every frame
   ===================================================================== */

function Physics() {
  const prevRef = useRef(0)
  useFrame((_, delta) => {
    const s = usePendulum.getState()
    const dtAll = Math.min(delta, 0.05) * s.speed
    if (s.bob !== 'swinging') {
      phys.t += dtAll
      if (s.bob === 'rest') phys.theta = 0
      return
    }
    const g = G[s.planet]
    const L = lengthOf(s.stringCm)
    const w0 = Math.sqrt(g / L)
    const steps = Math.max(1, Math.ceil(dtAll / 0.002))
    const h = dtAll / steps
    let counted = false
    for (let i = 0; i < steps; i++) {
      const before = phys.theta
      phys.omega += (-(g / L) * Math.sin(phys.theta) - 0.004 * phys.omega) * h
      phys.theta += phys.omega * h
      phys.t += h
      // through the middle
      if (before < 0 !== phys.theta < 0) {
        if (s.speed <= 2) click(0.12)
        if (phys.omega > 0) {
          if (phys.lastPass >= 0) {
            phys.gatePeriod = phys.t - phys.lastPass
            if (s.gate) {
              usePendulum.getState().onGate(phys.gatePeriod)
            }
          }
          phys.lastPass = phys.t
        }
        if (s.gate && s.speed <= 2) beep(phys.omega > 0 ? 1500 : 1200)
      }
      // a full swing: the swing's phase has gone once all the way round since the stopwatch started
      if (s.watch.running) {
        const phi = Math.atan2(-phys.omega / w0, phys.theta)
        let d = phi - phys.prevPhase
        if (d > Math.PI) d -= 2 * Math.PI
        if (d < -Math.PI) d += 2 * Math.PI
        phys.prevPhase = phi
        phys.phase += d
        const n = Math.floor(phys.phase / (2 * Math.PI))
        if (n > phys.count) {
          phys.count = n
          counted = true
        }
      }
    }
    if (counted && phys.count !== prevRef.current) {
      prevRef.current = phys.count
      usePendulum.getState().onSwing(phys.count)
    }
  })
  return null
}

/* =====================================================================
   Retort stand, pendulum, protractor, ruler
   ===================================================================== */

function Stand() {
  const t = useT()
  const change = usePendulum((s) => s.changeLength)
  const up = useInteractive(true, () => change(-1))
  const down = useInteractive(true, () => change(1))
  return (
    <group>
      <mesh position={[-0.25, 0.015, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.5, 0.03, 0.32]} />
        <meshStandardMaterial color="#3b3f4a" roughness={0.6} />
      </mesh>
      <mesh position={[P.rod.x, 0.9, 0]} castShadow>
        <cylinderGeometry args={[0.012, 0.012, 1.8, 14]} />
        <meshStandardMaterial color="#b9bec8" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[(P.rod.x + 0.02) / 2, PIVOT.y + 0.03, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.01, 0.01, Math.abs(P.rod.x) + 0.04, 12]} />
        <meshStandardMaterial color="#b9bec8" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[P.rod.x, PIVOT.y + 0.03, 0]}>
        <boxGeometry args={[0.06, 0.06, 0.06]} />
        <meshStandardMaterial color="#2c2f38" />
      </mesh>
      {/* two wooden blocks hold the string at the pivot */}
      <mesh position={[0, PIVOT.y + 0.02, 0]} castShadow>
        <boxGeometry args={[0.05, 0.04, 0.05]} />
        <meshStandardMaterial color="#a07c55" roughness={0.85} />
      </mesh>
      {/* raise / lower the bob */}
      <group {...up.props} position={[P.rod.x - 0.09, PIVOT.y + 0.1, 0.04]}>
        <mesh>
          <coneGeometry args={[0.035, 0.06, 16]} />
          <meshStandardMaterial color={up.hover ? '#c98b2b' : '#1f2547'} />
        </mesh>
        <HitBox args={[0.1, 0.1, 0.1]} position={[0, 0, 0]} />
      </group>
      <group {...down.props} position={[P.rod.x - 0.09, PIVOT.y - 0.04, 0.04]} rotation={[Math.PI, 0, 0]}>
        <mesh>
          <coneGeometry args={[0.035, 0.06, 16]} />
          <meshStandardMaterial color={down.hover ? '#c98b2b' : '#1f2547'} />
        </mesh>
        <HitBox args={[0.1, 0.1, 0.1]} position={[0, 0, 0]} />
      </group>
      <HoverRing show={up.hover} x={P.rod.x - 0.09} z={0.04} r={0.05} label={t('pd.hand.up')} labelY={PIVOT.y + 0.25} />
      <HoverRing show={down.hover} x={P.rod.x - 0.09} z={0.04} r={0.05} label={t('pd.hand.down')} labelY={PIVOT.y + 0.1} />
    </group>
  )
}

function Pendulum() {
  const t = useT()
  const stringCm = usePendulum((s) => s.stringCm)
  const bob = usePendulum((s) => s.bob)
  const amp = usePendulum((s) => s.amp)
  const click = usePendulum((s) => s.clickBob)
  const g = useRef<THREE.Group>(null)
  const it = useInteractive(true, click)
  const len = stringCm / 100
  useFrame(() => {
    if (g.current) g.current.rotation.z = phys.theta
  })
  const label = bob === 'rest' ? t('pd.hand.pull').replace('{a}', String(amp)) : bob === 'pulled' ? t('pd.hand.release') : t('pd.hand.catch')
  const bobY = PIVOT.y - len - BOB_VIS
  return (
    <group>
      <group ref={g} position={PIVOT.toArray()}>
        <mesh position={[0, -len / 2, 0]}>
          <cylinderGeometry args={[0.0015, 0.0015, len, 6]} />
          <meshStandardMaterial color="#f2efe7" />
        </mesh>
        <group {...it.props} position={[0, -len - BOB_VIS, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[BOB_VIS, 24, 18]} />
            <meshStandardMaterial color="#9aa3b2" metalness={0.55} roughness={0.25} />
          </mesh>
          <HitBox args={[0.12, 0.12, 0.12]} position={[0, 0, 0]} />
        </group>
      </group>
      <HoverRing show={it.hover} x={0} z={0} r={0.06} label={label} labelY={bobY + 0.25} />
    </group>
  )
}

function Protractor() {
  const r = 0.17
  const tex = useMemo(
    () =>
      canvasTex(512, 280, (c) => {
        const cx = 256
        const cy = 10
        const R = 250
        c.fillStyle = 'rgba(255,255,255,0.75)'
        c.beginPath()
        c.moveTo(cx, cy)
        c.arc(cx, cy, R, 0, Math.PI)
        c.fill()
        // safe zone: within 10° of the vertical
        c.fillStyle = 'rgba(31,138,91,0.35)'
        c.beginPath()
        c.moveTo(cx, cy)
        c.arc(cx, cy, R, Math.PI / 2 - (10 * Math.PI) / 180, Math.PI / 2 + (10 * Math.PI) / 180)
        c.fill()
        c.strokeStyle = '#1f2547'
        c.fillStyle = '#1f2547'
        c.font = 'bold 22px "Figtree Variable", Arial, sans-serif'
        c.textAlign = 'center'
        for (let a = -80; a <= 80; a += 10) {
          const rad = Math.PI / 2 + (a * Math.PI) / 180
          const x1 = cx + Math.cos(rad) * R
          const y1 = cy + Math.sin(rad) * R
          const x2 = cx + Math.cos(rad) * (R - (a % 20 === 0 ? 30 : 18))
          const y2 = cy + Math.sin(rad) * (R - (a % 20 === 0 ? 30 : 18))
          c.lineWidth = 3
          c.beginPath()
          c.moveTo(x1, y1)
          c.lineTo(x2, y2)
          c.stroke()
          if (a % 20 === 0 && a !== 0) c.fillText(String(Math.abs(a)), cx + Math.cos(rad) * (R - 52), cy + Math.sin(rad) * (R - 52) + 8)
        }
      }),
    [],
  )
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[0, PIVOT.y - r / 2 + 0.005, 0.01]} raycast={() => null}>
      <planeGeometry args={[r * 2, r * 1.1]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  )
}

function Ruler() {
  const t = useT()
  const open = usePendulum((s) => s.openMeasure)
  const it = useInteractive(true, () => open(true))
  const tex = useMemo(
    () =>
      canvasTex(64, 1024, (c) => {
        c.fillStyle = '#f3e3b5'
        c.fillRect(0, 0, 64, 1024)
        c.fillStyle = '#1f2547'
        c.strokeStyle = '#1f2547'
        c.font = 'bold 22px "Figtree Variable", Arial, sans-serif'
        for (let cm = 0; cm <= 100; cm++) {
          const y = (cm / 100) * 1024
          c.lineWidth = cm % 10 === 0 ? 3 : 1.5
          c.beginPath()
          c.moveTo(0, y)
          c.lineTo(cm % 10 === 0 ? 34 : cm % 5 === 0 ? 24 : 14, y)
          c.stroke()
          if (cm % 10 === 0 && cm > 0 && cm < 100) c.fillText(String(cm), 34, y + 8)
        }
      }),
    [],
  )
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <group>
      <group {...it.props} position={[P.ruler.x, PIVOT.y - 0.5, P.ruler.z]}>
        <mesh castShadow>
          <boxGeometry args={[0.035, 1.0, 0.006]} />
          <meshStandardMaterial color="#e9d6a0" />
        </mesh>
        <mesh position={[0, 0, 0.0035]}>
          <planeGeometry args={[0.035, 1.0]} />
          <meshBasicMaterial map={tex} />
        </mesh>
        <HitBox args={[0.1, 1.0, 0.08]} position={[0, 0, 0]} />
      </group>
      <HoverRing show={it.hover} x={P.ruler.x} z={P.ruler.z} r={0.05} label={t('pd.hand.ruler')} labelY={PIVOT.y + 0.1} />
    </group>
  )
}

/* =====================================================================
   Stopwatch and light gate
   ===================================================================== */

function Stopwatch() {
  const t = useT()
  const clickWatch = usePendulum((s) => s.clickWatch)
  const running = usePendulum((s) => s.watch.running)
  const it = useInteractive(true, clickWatch)
  const canvas = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 96
    return c
  }, [])
  const tex = useMemo(() => {
    const x = new THREE.CanvasTexture(canvas)
    x.colorSpace = THREE.SRGBColorSpace
    return x
  }, [canvas])
  useEffect(() => () => tex.dispose(), [tex])
  const last = useRef('')
  useFrame(() => {
    const s = usePendulum.getState()
    const v = s.watch.running ? phys.t - s.watch.start : s.watch.value
    const text = v.toFixed(2)
    if (text === last.current) return
    last.current = text
    const g = canvas.getContext('2d')!
    g.fillStyle = '#c9d6b8'
    g.fillRect(0, 0, 256, 96)
    g.fillStyle = '#1b2414'
    g.font = 'bold 64px ui-monospace, Menlo, monospace'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, 128, 52)
    tex.needsUpdate = true
  })
  const { x, z } = P.watch
  return (
    <group>
      <group {...it.props} position={[x, 0.13, z]} rotation={[1.15, -0.2, 0]} scale={1.6}>
        <mesh castShadow>
          <cylinderGeometry args={[0.075, 0.075, 0.03, 32]} />
          <meshStandardMaterial color={running ? '#d8343f' : '#1f2547'} />
        </mesh>
        <mesh position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.11, 0.045]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, -0.085]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.014, 0.014, 0.03, 12]} />
          <meshStandardMaterial color="#c9ccd2" metalness={0.6} />
        </mesh>
        <HitBox args={[0.2, 0.1, 0.22]} position={[0, 0, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.14} label={running ? t('pd.hand.watchStop') : t('pd.hand.watchStart')} labelY={0.4} />
    </group>
  )
}

function LightGate() {
  const t = useT()
  const on = usePendulum((s) => s.gate)
  const stringCm = usePendulum((s) => s.stringCm)
  const toggle = usePendulum((s) => s.toggleGate)
  const it = useInteractive(true, toggle)
  const beam = useRef<THREE.Mesh>(null)
  useFrame(() => {
    if (!beam.current) return
    const near = Math.abs(phys.theta) < 0.03
    ;(beam.current.material as THREE.MeshBasicMaterial).color.set(near ? '#ffe066' : '#ff3b3b')
  })
  const y = PIVOT.y - stringCm / 100 - BOB_VIS
  const pos: [number, number, number] = on ? [0, y - 0.07, 0] : [P.gateRest.x, 0, P.gateRest.z]
  return (
    <group>
      <group {...it.props} position={pos}>
        <mesh position={[0, 0.02, 0]} castShadow>
          <boxGeometry args={[0.04, 0.04, 0.2]} />
          <meshStandardMaterial color="#1f2547" />
        </mesh>
        {[-0.09, 0.09].map((dz) => (
          <mesh key={dz} position={[0, 0.08, dz]} castShadow>
            <boxGeometry args={[0.04, 0.12, 0.02]} />
            {/* see-through when it sits round the bob, so it does not hide the swing */}
            <meshStandardMaterial color="#1f2547" transparent={on} opacity={on && dz > 0 ? 0.3 : 1} depthWrite={!on || dz < 0} />
          </mesh>
        ))}
        {on && (
          <mesh ref={beam} position={[0, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]} raycast={() => null}>
            <cylinderGeometry args={[0.002, 0.002, 0.16, 6]} />
            <meshBasicMaterial color="#ff3b3b" toneMapped={false} />
          </mesh>
        )}
        <HitBox args={[0.12, 0.18, 0.26]} position={[0, 0.08, 0]} />
      </group>
      {!on && <NameTag position={[P.gateRest.x, 0.25, P.gateRest.z]}>{t('pd.part.gate')}</NameTag>}
      <HoverRing show={it.hover} x={pos[0]} z={pos[2]} r={0.14} label={on ? t('pd.hand.gateOff') : t('pd.hand.gateOn')} labelY={pos[1] + 0.35} />
    </group>
  )
}

/* =====================================================================
   Planet globes: take the lab somewhere else
   ===================================================================== */

const GLOBE_DRAW: Record<Planet, (g: CanvasRenderingContext2D) => void> = {
  earth: (g) => {
    g.fillStyle = '#2f7fd0'
    g.fillRect(0, 0, 256, 128)
    g.fillStyle = '#3aa55d'
    ;[
      [40, 40, 34, 22],
      [120, 70, 40, 26],
      [190, 38, 30, 18],
      [70, 95, 22, 14],
    ].forEach(([x, y, rx, ry]) => {
      g.beginPath()
      g.ellipse(x, y, rx, ry, 0.4, 0, Math.PI * 2)
      g.fill()
    })
  },
  moon: (g) => {
    g.fillStyle = '#b8b8b8'
    g.fillRect(0, 0, 256, 128)
    g.fillStyle = '#8f8f8f'
    for (let i = 0; i < 18; i++) {
      g.beginPath()
      g.arc((i * 53) % 256, (i * 37) % 128, 5 + (i % 4) * 3, 0, Math.PI * 2)
      g.fill()
    }
  },
  mars: (g) => {
    g.fillStyle = '#c1522f'
    g.fillRect(0, 0, 256, 128)
    g.fillStyle = '#8f3a22'
    for (let i = 0; i < 10; i++) {
      g.beginPath()
      g.ellipse((i * 71) % 256, (i * 29) % 128, 18, 8, 0.3, 0, Math.PI * 2)
      g.fill()
    }
  },
  jupiter: (g) => {
    const bands = ['#d8b98c', '#b07a4f', '#e8d3b0', '#a86a43', '#d9bf95', '#c2905f', '#ead8b8']
    bands.forEach((c, i) => {
      g.fillStyle = c
      g.fillRect(0, (i * 128) / bands.length, 256, 128 / bands.length + 1)
    })
    g.fillStyle = '#b5523a'
    g.beginPath()
    g.ellipse(170, 80, 18, 9, 0, 0, Math.PI * 2)
    g.fill()
  },
}

function Globe({ planet, x }: { planet: Planet; x: number }) {
  const t = useT()
  const here = usePendulum((s) => s.planet === planet)
  const go = usePendulum((s) => s.setPlanet)
  const it = useInteractive(!here, () => go(planet))
  const tex = useMemo(() => canvasTex(256, 128, GLOBE_DRAW[planet]), [planet])
  useEffect(() => () => tex.dispose(), [tex])
  const spin = useRef<THREE.Mesh>(null)
  useFrame((_, dt) => {
    if (spin.current) spin.current.rotation.y += dt * (here ? 0.6 : 0.15)
  })
  const r = planet === 'jupiter' ? 0.085 : planet === 'moon' ? 0.055 : 0.07
  const z = P.globes.z
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.03, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.055, 0.06, 18]} />
          <meshStandardMaterial color={here ? '#c98b2b' : '#3b3f4a'} />
        </mesh>
        <mesh ref={spin} position={[0, 0.06 + r, 0]} castShadow>
          <sphereGeometry args={[r, 28, 20]} />
          <meshStandardMaterial map={tex} roughness={0.8} />
        </mesh>
        <HitBox args={[0.2, 0.28, 0.2]} position={[0, 0.13, 0]} />
      </group>
      <LateTag position={[x, -0.02, z + 0.14]}>{t(`pd.planet.${planet}`)}</LateTag>
      <HoverRing show={it.hover} x={x} z={z} r={0.11} label={t('pd.hand.travel').replace('{p}', t(`pd.planet.${planet}`))} labelY={0.4} />
    </group>
  )
}

function Globes() {
  return (
    <group>
      {PLANETS.map((p, i) => (
        <Globe key={p} planet={p} x={P.globes.x0 + i * P.globes.dx} />
      ))}
    </group>
  )
}

/* =====================================================================
   Notebook, sky and lights
   ===================================================================== */

function BenchNotebook() {
  const t = useT()
  const runs = usePendulum((s) => s.runs.length)
  const toggle = usePendulum((s) => s.togglePanel)
  const cover = useMemo(
    () =>
      canvasTex(256, 192, (g) => {
        g.fillStyle = '#1f2547'
        g.fillRect(0, 0, 256, 192)
        g.fillStyle = '#fffdf8'
        g.textAlign = 'center'
        g.font = 'bold 40px "Figtree Variable", Arial, sans-serif'
        g.fillText(t('sl.notebook'), 128, 84)
        g.font = '24px "Figtree Variable", Arial, sans-serif'
        g.fillText(`${runs} ${t('rr.runs').toLowerCase()}`, 128, 130)
      }),
    [t, runs],
  )
  useEffect(() => () => cover.dispose(), [cover])
  const it = useInteractive(true, () => toggle(true, 'results'))
  const { x, z } = P.notebook
  return (
    <group>
      <group {...it.props} position={[x, 0, z]} rotation={[0, 0.2, 0]}>
        <mesh position={[0, 0.012, 0]} castShadow>
          <boxGeometry args={[0.3, 0.02, 0.22]} />
          <meshStandardMaterial color="#1f2547" />
        </mesh>
        <mesh position={[0, 0.023, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.24, 0.17]} />
          <meshBasicMaterial map={cover} />
        </mesh>
        <HitBox args={[0.34, 0.08, 0.26]} position={[0, 0.03, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.2} label={t('el.hand.notebook')} labelY={0.25} />
    </group>
  )
}

function Sky() {
  const planet = usePendulum((s) => s.planet)
  const bg = PLANET_BG[planet]
  return (
    <>
      <color attach="background" args={[bg]} />
      <fog attach="fog" args={[bg, planet === 'jupiter' ? 12 : planet === 'earth' ? 40 : 30, planet === 'jupiter' ? 30 : planet === 'earth' ? 330 : 110]} />
      <Scenery planet={planet} />
      {planet === 'moon' && <Stars radius={60} depth={20} count={1500} factor={2.5} fade speed={0.3} />}
      <ambientLight intensity={planet === 'moon' ? 0.55 : 0.8} />
      <directionalLight position={[2, 5, 3]} intensity={1.4} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-3, 3, -2]} intensity={0.4} color={planet === 'mars' ? '#ffd0b0' : '#ffe3ea'} />
    </>
  )
}

/* =====================================================================
   Camera
   ===================================================================== */

function baseView(view: PdView, stringCm: number) {
  if (view === 'close') {
    const y = PIVOT.y - stringCm / 200 - 0.05
    return { pos: new THREE.Vector3(0.05, y + 0.1, 0.75 + stringCm / 250), look: new THREE.Vector3(0.05, y, 0) }
  }
  return { pos: new THREE.Vector3(0.5, 1.35, 3.05), look: new THREE.Vector3(0.45, 0.78, 0) }
}

function viewTarget(view: PdView, stringCm: number, aspect = 1.6) {
  // a phone held upright: look at the pendulum itself, not the whole bench
  if (view === 'overview' && aspect < 1) {
    const look = new THREE.Vector3(0.1, 0.95, 0)
    const pos = new THREE.Vector3(0.15, 1.2, 2.3)
    const k = THREE.MathUtils.clamp(0.9 / aspect, 1, 1.9)
    return { pos: look.clone().add(pos.sub(look).multiplyScalar(k)), look }
  }
  const base = baseView(view, stringCm)
  const k = THREE.MathUtils.clamp(1.45 / aspect, 1, 2.4)
  if (k === 1) return base
  return { pos: base.look.clone().add(base.pos.clone().sub(base.look).multiplyScalar(k)), look: base.look }
}

function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const view = usePendulum((s) => s.view)
  const stringCm = usePendulum((s) => s.stringCm)
  const setView = usePendulum((s) => s.setView)
  const { camera, size } = useThree()
  const flying = useRef(false)
  useEffect(() => {
    if (view !== 'free') flying.current = true
  }, [view, stringCm])
  useFrame((_, dt) => {
    if (!flying.current || view === 'free' || !controls.current) return
    const { pos, look } = viewTarget(view, stringCm, size.width / Math.max(1, size.height))
    const k = 1 - Math.exp(-dt * 4)
    camera.position.lerp(pos, k)
    controls.current.target.lerp(look, k)
    controls.current.update()
    if (camera.position.distanceTo(pos) < 0.01 && controls.current.target.distanceTo(look) < 0.01) flying.current = false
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
  const tx = THREE.MathUtils.clamp(c.target.x + dx, -1.5, 1.8)
  const real = tx - c.target.x
  c.target.x += real
  c.object.position.x += real
  c.update()
}

function ZoomPanHandler({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { camera } = useThree()
  const zoomReq = usePendulum((s) => s.zoomRequest)
  const panReq = usePendulum((s) => s.panRequest)
  useEffect(() => {
    const c = controls.current
    if (!c || zoomReq.id === 0) return
    const offset = camera.position.clone().sub(c.target)
    const dist = THREE.MathUtils.clamp(offset.length() * zoomReq.factor, c.minDistance, c.maxDistance)
    camera.position.copy(c.target).add(offset.setLength(dist))
    c.update()
    usePendulum.getState().setView('free')
  }, [zoomReq, camera, controls])
  useEffect(() => {
    const c = controls.current
    if (!c || panReq.id === 0) return
    slideX(c, panReq.dx * 0.3)
    usePendulum.getState().setView('free')
  }, [panReq, controls])
  return null
}

function InitTarget({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { size } = useThree()
  useEffect(() => {
    const c = controls.current
    if (!c) return
    const v = viewTarget('overview', 50, size.width / Math.max(1, size.height))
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
      __pdScreen?: (x: number, y: number, z: number) => [number, number]
      __pdTest?: boolean
      __pdStore?: typeof usePendulum
      __pdPhys?: typeof phys
    }
    if (w.__pdTest) {
      w.__pdStore = usePendulum
      w.__pdPhys = phys
    }
    w.__pdScreen = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera)
      const r = gl.domElement.getBoundingClientRect()
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]
    }
    return () => {
      delete w.__pdScreen
    }
  }, [camera, gl])
  return null
}

const LABELS: { key: string; pos: [number, number, number] }[] = [
  { key: 'pd.part.stand', pos: [P.rod.x, 1.75, 0] },
  { key: 'pd.part.protractor', pos: [0, PIVOT.y + 0.14, 0] },
  { key: 'pd.part.ruler', pos: [P.ruler.x + 0.05, PIVOT.y - 0.45, 0] },
  { key: 'pd.part.watch', pos: [P.watch.x, 0.2, P.watch.z] },
  { key: 'pd.part.globes', pos: [P.globes.x0 + P.globes.dx * 1.5, 0.42, P.globes.z] },
  { key: 'sl.notebook', pos: [P.notebook.x, 0.15, P.notebook.z] },
]

function Labels() {
  const t = useT()
  const show = usePendulum((s) => s.showLabels)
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

function Probe() {
  const g = useRef<THREE.Group>(null)
  useNoRaycast(g)
  return <group ref={g} />
}

export default function PendulumScene() {
  const controls = useRef<OrbitControlsImpl | null>(null)
  const start = viewTarget('overview', 50)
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
      slideX(c, (step + stepX) * 0.0015)
      usePendulum.getState().setView('free')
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
      <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ position: start.pos.toArray(), fov: 40, near: 0.02, far: 6000 }} gl={{ antialias: true }}>
        <Sky />
        <AlkaliBench />
        <Stand />
        <Protractor />
        <Pendulum />
        <Ruler />
        <Stopwatch />
        <LightGate />
        <Globes />
        <BenchNotebook />
        <Physics />
        <Probe />
        <ContactShadows position={[0, 0.003, 0]} scale={5} blur={2.2} opacity={0.3} far={2} frames={1} />
        <Labels />
        <OrbitControls ref={controls} makeDefault enableDamping minDistance={0.3} maxDistance={8} minPolarAngle={0.15} maxPolarAngle={Math.PI / 2 - 0.04} />
        <CameraRig controls={controls} />
        <ZoomPanHandler controls={controls} />
        <InitTarget controls={controls} />
        <ScreenProbe />
      </Canvas>
    </div>
  )
}
