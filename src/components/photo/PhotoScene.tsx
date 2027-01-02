import { ContactShadows, Html, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useT } from '../../i18n/useLang'
import { FILTER_COLOUR, lampHeat, SPEED, SPOONS_MAX, type Filter } from '../../sim/photo'
import { unlockAudio } from '../../sim/sound'
import { liveRate, usePhoto, type PsView } from '../../store/photo'
import { HoverRing, LabLabel, useInteractive } from '../alkali/AlkaliInteract'
import { Tag } from '../lab/Apparatus'

/* =====================================================================
   Layout: 1 unit = 1 m. The lamp shines along +x at the boiling tube.
   ===================================================================== */

const CM = 0.01
const BEAM_Y = 0.085
const TUBE = { x: 0.1, r: 0.018, bottom: 0.012, top: 0.17 }
const BEAKER = { r: 0.07, h: 0.13 }
const WATER_TOP = 0.155
/** the cut end of the stem, where the oxygen bubbles come out */
const CUT_Y = 0.118
const lampFront = (d: number) => TUBE.x - d * CM
const P = {
  shieldIn: TUBE.x - 0.085,
  shieldOut: { x: -0.05, z: 0.2 },
  tray: { x: -0.33, z: 0.17 },
  soda: { x: 0.24, z: 0.07 },
  jug: { x: 0.33, z: -0.13 },
  kettle: { x: 0.42, z: 0.0 },
  ice: { x: 0.42, z: 0.15 },
  counter: { x: 0.15, z: 0.18 },
}

function HitBox({ args, position }: { args: [number, number, number]; position?: [number, number, number] }) {
  return (
    <mesh position={position}>
      <boxGeometry args={args} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  )
}

/** Name tags only show when "Show labels" is on (Whole lab menu). Value tags are tiny number chips, always on. */
function LateTag({ position, children, name = false }: { position: [number, number, number]; children: React.ReactNode; name?: boolean }) {
  const showNames = usePhoto((s) => s.showLabels)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 300)
    return () => window.clearTimeout(id)
  }, [])
  if (!ready || (name && !showNames)) return null
  if (name) return <Tag position={position}>{children}</Tag>
  return (
    <Html position={position} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
      <div className="rounded-full bg-white/85 px-1.5 text-[11px] leading-5 font-bold whitespace-nowrap text-ink shadow-sm tabular-nums">{children}</div>
    </Html>
  )
}

const glass = (opacity = 0.18) => (
  <meshPhysicalMaterial color="#e8f6ff" transparent opacity={opacity} roughness={0.05} metalness={0} depthWrite={false} side={THREE.DoubleSide} />
)

/* =====================================================================
   The water bath, the boiling tube and the Hydrilla
   ===================================================================== */

function Bath() {
  const t = useT()
  const open = usePhoto((s) => s.openZoom)
  const it = useInteractive(true, () => open(true))
  const water = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(() => {
    const w = usePhoto.getState().water
    // warm water looks a little warmer
    const k = THREE.MathUtils.clamp((w - 10) / 40, 0, 1)
    water.current?.color.set(new THREE.Color('#9fd3f0').lerp(new THREE.Color('#f7c9a0'), k * 0.6))
  })
  return (
    <group>
      <group position={[TUBE.x, 0, 0]} {...it.props}>
        <mesh position={[0, BEAKER.h / 2, 0]} renderOrder={4}>
          <cylinderGeometry args={[BEAKER.r, BEAKER.r * 0.97, BEAKER.h, 40, 1, true]} />
          {glass(0.2)}
        </mesh>
        <mesh position={[0, 0.002, 0]}>
          <cylinderGeometry args={[BEAKER.r * 0.97, BEAKER.r * 0.97, 0.004, 40]} />
          {glass(0.3)}
        </mesh>
        <mesh position={[0, 0.055, 0]} renderOrder={2}>
          <cylinderGeometry args={[BEAKER.r - 0.002, BEAKER.r * 0.97 - 0.002, 0.106, 40]} />
          <meshStandardMaterial ref={water} color="#9fd3f0" transparent opacity={0.35} depthWrite={false} />
        </mesh>
        {/* the boiling tube */}
        <mesh position={[0, (TUBE.top + TUBE.bottom) / 2, 0]} renderOrder={5}>
          <cylinderGeometry args={[TUBE.r, TUBE.r, TUBE.top - TUBE.bottom, 28, 1, true]} />
          {glass(0.28)}
        </mesh>
        <mesh position={[0, TUBE.bottom, 0]}>
          <sphereGeometry args={[TUBE.r, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
          {glass(0.28)}
        </mesh>
        <mesh position={[0, (WATER_TOP + TUBE.bottom) / 2, 0]} renderOrder={3}>
          <cylinderGeometry args={[TUBE.r - 0.0015, TUBE.r - 0.0015, WATER_TOP - TUBE.bottom, 24]} />
          <meshStandardMaterial color="#cfeeff" transparent opacity={0.3} depthWrite={false} />
        </mesh>
        <Hydrilla />
        <HitBox args={[0.16, 0.2, 0.16]} position={[0, 0.09, 0]} />
      </group>
      <Thermometer />
      <Bubbles />
      <LateTag name position={[TUBE.x, -0.012, BEAKER.r + 0.02]}>
        🌿 {t('ps.part.plant')}
      </LateTag>
      <HoverRing show={it.hover} x={TUBE.x} z={0} r={0.09} label={t('ps.hand.zoom')} labelY={0.24} />
    </group>
  )
}

/** Hydrilla: a thin stem with whorls of small leaves, cut end at the top */
function Hydrilla() {
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const s = usePhoto.getState()
    // hot water stresses the leaves: they go pale
    const hot = THREE.MathUtils.clamp((s.water - 38) / 10, 0, 1)
    mat.current?.color.set(new THREE.Color('#2f9e44').lerp(new THREE.Color('#c9c46a'), hot))
    if (g.current) g.current.rotation.z = Math.sin(clock.elapsedTime * 0.7) * 0.03
  })
  const whorls = useMemo(() => Array.from({ length: 9 }, (_, i) => 0.03 + i * 0.0095), [])
  return (
    <group ref={g} position={[0, TUBE.bottom + 0.005, 0]}>
      <mesh position={[0, (CUT_Y - TUBE.bottom) / 2 - 0.004, 0]}>
        <cylinderGeometry args={[0.0012, 0.0015, CUT_Y - TUBE.bottom - 0.002, 8]} />
        <meshStandardMaterial ref={mat} color="#2f9e44" roughness={0.6} />
      </mesh>
      {whorls.map((y, i) => (
        <group key={i} position={[0, y - TUBE.bottom, 0]} rotation={[0, i * 0.7, 0]}>
          {[0, 1, 2, 3].map((k) => (
            <mesh key={k} rotation={[0, (k * Math.PI) / 2, -0.9]} position={[Math.cos((k * Math.PI) / 2) * 0.006, 0.003, -Math.sin((k * Math.PI) / 2) * 0.006]}>
              <boxGeometry args={[0.013, 0.0008, 0.0035]} />
              <meshStandardMaterial color="#38b24d" roughness={0.6} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

const MAX_B = 40

/** oxygen bubbles from the cut stem, at the rate the plant is really making them */
function Bubbles() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const bubs = useRef(Array.from({ length: MAX_B }, () => ({ on: false, y: 0, x: 0, r: 0 })))
  const carry = useRef(0)
  useFrame((_, dtRaw) => {
    const dt = Math.min(0.05, dtRaw)
    const s = usePhoto.getState()
    s.tick(dt)
    carry.current += (liveRate(s) / 60) * SPEED * dt
    while (carry.current >= 1) {
      carry.current -= 1
      const b = bubs.current.find((q) => !q.on)
      if (b) Object.assign(b, { on: true, y: CUT_Y, x: (Math.random() - 0.5) * 0.002, r: 0.0016 + Math.random() * 0.0012 })
    }
    const m = mesh.current
    if (!m) return
    bubs.current.forEach((b, i) => {
      if (b.on) {
        b.y += dt * 0.035
        if (b.y > WATER_TOP) b.on = false
      }
      dummy.position.set(TUBE.x + b.x + Math.sin(b.y * 300) * 0.0006, b.y, 0)
      dummy.scale.setScalar(b.on ? b.r : 0)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, MAX_B]} raycast={() => null} renderOrder={6}>
      <sphereGeometry args={[1, 12, 8]} />
      <meshStandardMaterial color="#ffffff" transparent opacity={0.85} roughness={0.1} />
    </instancedMesh>
  )
}

function Thermometer() {
  const col = useRef<THREE.Mesh>(null)
  const [, setT] = useState(25)
  const last = useRef(0)
  const target = usePhoto((s) => s.bath + lampHeat(s.d, s.shield))
  useFrame(() => {
    const w = usePhoto.getState().water
    const k = THREE.MathUtils.clamp((w - 0) / 60, 0, 1)
    if (col.current) {
      col.current.scale.y = Math.max(0.02, k)
      col.current.position.y = 0.02 + (0.13 * k) / 2
    }
    if (Math.abs(Math.round(w) - last.current) >= 1) {
      last.current = Math.round(w)
      setT(last.current)
    }
  })
  const x = TUBE.x + 0.042
  const z = -0.03
  return (
    <group>
      <mesh position={[x, 0.1, z]}>
        <cylinderGeometry args={[0.0035, 0.0035, 0.17, 12]} />
        {glass(0.35)}
      </mesh>
      <mesh position={[x, 0.018, z]}>
        <sphereGeometry args={[0.005, 12, 10]} />
        <meshStandardMaterial color="#e63946" />
      </mesh>
      <mesh ref={col} position={[x, 0.08, z]}>
        <cylinderGeometry args={[0.0015, 0.0015, 0.13, 8]} />
        <meshStandardMaterial color="#e63946" />
      </mesh>
      <LateTag position={[x + 0.005, 0.2, z]}>
        🌡️ {last.current} °C {last.current < Math.round(target) ? '⬆️' : last.current > Math.round(target) ? '⬇️' : '✓'}
      </LateTag>
    </group>
  )
}

/* =====================================================================
   The lamp on the metre rule, its colour filter, and the heat shield
   ===================================================================== */

function Rule() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = 64
    const g = c.getContext('2d')!
    g.fillStyle = '#ffe9a8'
    g.fillRect(0, 0, 1024, 64)
    g.strokeStyle = g.fillStyle = '#1f2547'
    g.font = 'bold 24px "Figtree Variable", Arial, sans-serif'
    for (let cm = 0; cm <= 64; cm++) {
      // 0 is at the plant, the numbers grow towards the lamp (leftwards)
      const x = 1024 - (cm / 64) * 1024
      g.lineWidth = cm % 10 === 0 ? 3 : 1.5
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x, cm % 10 === 0 ? 30 : cm % 5 === 0 ? 22 : 14)
      g.stroke()
      if (cm % 10 === 0 && cm > 0 && cm < 64) g.fillText(String(cm), x - 14, 58)
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => () => tex.dispose(), [tex])
  const len = 0.64
  return (
    <group position={[TUBE.x - len / 2, 0.004, 0.09]}>
      <mesh>
        <boxGeometry args={[len, 0.008, 0.03]} />
        <meshStandardMaterial color="#ffe08a" />
      </mesh>
      <mesh position={[0, 0.0042, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[len, 0.03]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  )
}

function Lamp() {
  const t = useT()
  const d = usePhoto((s) => s.d)
  const filter = usePhoto((s) => s.filter)
  const setDist = usePhoto((s) => s.setDist)
  const it = useInteractive(true)
  const { camera, gl, controls } = useThree()
  const [drag, setDrag] = useState(false)
  const front = lampFront(d)
  const grab = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const orbit = controls as unknown as OrbitControlsImpl | null
    if (orbit) orbit.enabled = false
    setDrag(true)
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BEAM_Y)
    const ray = new THREE.Raycaster()
    const hit = new THREE.Vector3()
    const at = (ev: { clientX: number; clientY: number }) => {
      const r = gl.domElement.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camera)
      return ray.ray.intersectPlane(plane, hit) ? hit.x : null
    }
    const x0 = at(e.nativeEvent)
    const off = x0 === null ? 0 : x0 - lampFront(usePhoto.getState().d)
    const move = (ev: PointerEvent) => {
      const hx = at(ev)
      if (hx !== null) setDist((TUBE.x - (hx - off)) / CM)
    }
    const up = () => {
      if (orbit) orbit.enabled = true
      setDrag(false)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  const hot = it.hover || drag
  const beamLen = Math.max(0.01, TUBE.x - front - 0.01)
  return (
    <group>
      <group position={[front, 0, 0]} {...it.props} onPointerDown={grab}>
        <mesh position={[-0.05, 0.006, 0.02]} castShadow>
          <cylinderGeometry args={[0.04, 0.045, 0.012, 28]} />
          <meshStandardMaterial color={hot ? '#ffb703' : '#2a5d9f'} />
        </mesh>
        <mesh position={[-0.05, 0.05, 0.02]}>
          <cylinderGeometry args={[0.004, 0.004, 0.09, 10]} />
          <meshStandardMaterial color="#c9ccd2" metalness={0.6} />
        </mesh>
        {/* the shade points at the plant */}
        <mesh position={[-0.025, BEAM_Y, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
          <coneGeometry args={[0.032, 0.05, 28, 1, true]} />
          <meshStandardMaterial color={hot ? '#ffd166' : '#2a5d9f'} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[-0.02, BEAM_Y, 0]}>
          <sphereGeometry args={[0.014, 16, 12]} />
          <meshStandardMaterial color="#fffbe6" emissive="#fff2b0" emissiveIntensity={1.4} />
        </mesh>
        {filter !== 'white' && (
          <mesh position={[0.001, BEAM_Y, 0]} rotation={[0, Math.PI / 2, 0]}>
            <circleGeometry args={[0.033, 28]} />
            <meshStandardMaterial color={FILTER_COLOUR[filter]} transparent opacity={0.75} side={THREE.DoubleSide} />
          </mesh>
        )}
        <HitBox args={[0.11, 0.12, 0.1]} position={[-0.04, 0.06, 0.01]} />
      </group>
      {/* the light reaching the plant */}
      <mesh position={[front + beamLen / 2, BEAM_Y, 0]} rotation={[0, 0, Math.PI / 2]} raycast={() => null} renderOrder={1}>
        <cylinderGeometry args={[0.03, 0.03, beamLen, 24, 1, true]} />
        <meshBasicMaterial color={FILTER_COLOUR[filter]} transparent opacity={0.11 + 0.1 * Math.min(1, (10 / d) ** 2)} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <pointLight position={[front + 0.01, BEAM_Y, 0]} color={FILTER_COLOUR[filter]} intensity={0.5 * Math.min(1, (20 / d) ** 2)} distance={0.6} />
      <LateTag position={[front - 0.04, BEAM_Y + 0.06, 0]}>
        📏 {d} cm
      </LateTag>
      <HoverRing show={it.hover && !drag} x={front - 0.04} z={0} r={0.06} label={t('ps.hand.dragLamp')} labelY={0.2} />
    </group>
  )
}

/** a flat glass tank of water: it lets the light through but soaks up the lamp's heat */
function HeatShield() {
  const t = useT()
  const on = usePhoto((s) => s.shield)
  const toggle = usePhoto((s) => s.toggleShield)
  const it = useInteractive(true, toggle)
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    const j = g.current
    if (!j) return
    const to = on ? new THREE.Vector3(P.shieldIn, 0, 0) : new THREE.Vector3(P.shieldOut.x, 0, P.shieldOut.z)
    j.position.lerp(to, 0.2)
    j.rotation.y += ((on ? 0 : Math.PI / 2) - j.rotation.y) * 0.2
  })
  return (
    <group>
      <group ref={g} {...it.props} position={[P.shieldIn, 0, 0]}>
        <mesh position={[0, 0.065, 0]} renderOrder={4}>
          <boxGeometry args={[0.012, 0.12, 0.1]} />
          {glass(0.3)}
        </mesh>
        <mesh position={[0, 0.055, 0]} renderOrder={3}>
          <boxGeometry args={[0.009, 0.1, 0.094]} />
          <meshStandardMaterial color="#8fcbe6" transparent opacity={0.45} depthWrite={false} />
        </mesh>
        <HitBox args={[0.04, 0.14, 0.11]} position={[0, 0.07, 0]} />
        <LateTag name position={[0, 0.16, 0]}>
          🧊 {t('ps.part.shield')}
        </LateTag>
      </group>
      <HoverRing show={it.hover} x={on ? P.shieldIn : P.shieldOut.x} z={on ? 0 : P.shieldOut.z} r={0.06} label={on ? t('ps.hand.shieldOut') : t('ps.hand.shieldIn')} labelY={0.22} />
    </group>
  )
}

function Filters() {
  const t = useT()
  return (
    <group>
      <mesh position={[P.tray.x, 0.003, P.tray.z]} receiveShadow>
        <boxGeometry args={[0.2, 0.006, 0.07]} />
        <meshStandardMaterial color="#8b5a2b" roughness={0.8} />
      </mesh>
      {(['red', 'blue', 'green'] as Filter[]).map((f, i) => (
        <FilterSheet key={f} f={f} x={P.tray.x - 0.06 + i * 0.06} />
      ))}
      <LateTag name position={[P.tray.x, -0.012, P.tray.z + 0.05]}>
        🌈 {t('ps.part.filters')}
      </LateTag>
    </group>
  )
}

function FilterSheet({ f, x }: { f: Filter; x: number }) {
  const t = useT()
  const on = usePhoto((s) => s.filter === f)
  const set = usePhoto((s) => s.setFilter)
  const it = useInteractive(true, () => set(f))
  return (
    <group>
      <group {...it.props} position={[x, 0.008, P.tray.z]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.05, 0.05]} />
          <meshStandardMaterial color={FILTER_COLOUR[f]} transparent opacity={on ? 0.25 : 0.8} side={THREE.DoubleSide} />
        </mesh>
        <HitBox args={[0.055, 0.02, 0.055]} />
      </group>
      <HoverRing show={it.hover} x={x} z={P.tray.z} r={0.03} label={on ? t('ps.hand.filterOff') : t(`ps.hand.filter.${f}`)} labelY={0.12} />
    </group>
  )
}

/* =====================================================================
   The things that change the water: baking soda, fresh water, kettle, ice
   ===================================================================== */

function Soda() {
  const t = useT()
  const spoons = usePhoto((s) => s.spoons)
  const add = usePhoto((s) => s.addSpoon)
  const it = useInteractive(true, add)
  const { x, z } = P.soda
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.03, 0]} castShadow>
          <cylinderGeometry args={[0.03, 0.03, 0.06, 24]} />
          <meshStandardMaterial color="#ffffff" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.063, 0]}>
          <cylinderGeometry args={[0.031, 0.031, 0.008, 24]} />
          <meshStandardMaterial color={it.hover ? '#ffb703' : '#e63946'} />
        </mesh>
        <mesh position={[0.045, 0.004, 0.01]} rotation={[0, 0.4, 0]}>
          <boxGeometry args={[0.06, 0.003, 0.008]} />
          <meshStandardMaterial color="#c9ccd2" metalness={0.6} />
        </mesh>
        <HitBox args={[0.09, 0.09, 0.08]} position={[0.01, 0.04, 0]} />
      </group>
      <LateTag position={[x, -0.012, z + 0.045]}>
        🥄 {spoons}/{SPOONS_MAX}
      </LateTag>
      <HoverRing show={it.hover} x={x} z={z} r={0.05} label={t('ps.hand.soda')} labelY={0.14} />
    </group>
  )
}

function Jug() {
  const t = useT()
  const fresh = usePhoto((s) => s.freshWater)
  const it = useInteractive(true, fresh)
  const { x, z } = P.jug
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.04, 0]} renderOrder={4}>
          <cylinderGeometry args={[0.034, 0.03, 0.08, 24, 1, true]} />
          {glass(0.3)}
        </mesh>
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.031, 0.028, 0.055, 24]} />
          <meshStandardMaterial color="#9fd3f0" transparent opacity={0.55} />
        </mesh>
        <mesh position={[0.038, 0.045, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.015, 0.004, 8, 16, Math.PI]} />
          <meshStandardMaterial color={it.hover ? '#ffb703' : '#2a5d9f'} />
        </mesh>
        <HitBox args={[0.09, 0.1, 0.08]} position={[0, 0.045, 0]} />
      </group>
      <LateTag name position={[x, -0.012, z + 0.045]}>
        💧 {t('ps.part.jug')}
      </LateTag>
      <HoverRing show={it.hover} x={x} z={z} r={0.05} label={t('ps.hand.fresh')} labelY={0.15} />
    </group>
  )
}

function Kettle() {
  const t = useT()
  const warm = usePhoto((s) => s.warmer)
  const bath = usePhoto((s) => s.bath)
  const it = useInteractive(true, warm)
  const { x, z } = P.kettle
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.045, 0]} castShadow>
          <sphereGeometry args={[0.045, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
          <meshStandardMaterial color={it.hover ? '#ffb703' : '#e63946'} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.02, 0]}>
          <cylinderGeometry args={[0.045, 0.04, 0.04, 24]} />
          <meshStandardMaterial color={it.hover ? '#ffb703' : '#e63946'} roughness={0.4} />
        </mesh>
        <mesh position={[-0.05, 0.05, 0]} rotation={[0, 0, 0.9]}>
          <cylinderGeometry args={[0.006, 0.009, 0.04, 10]} />
          <meshStandardMaterial color="#c9ccd2" metalness={0.5} />
        </mesh>
        <HitBox args={[0.11, 0.1, 0.1]} position={[0, 0.045, 0]} />
      </group>
      <LateTag position={[x, -0.012, z + 0.055]}>
        🎯 {bath} °C
      </LateTag>
      <HoverRing show={it.hover} x={x} z={z} r={0.06} label={t('ps.hand.warm')} labelY={0.15} />
    </group>
  )
}

function Ice() {
  const t = useT()
  const cool = usePhoto((s) => s.cooler)
  const it = useInteractive(true, cool)
  const { x, z } = P.ice
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.015, 0]} castShadow>
          <boxGeometry args={[0.09, 0.03, 0.06]} />
          <meshStandardMaterial color={it.hover ? '#ffb703' : '#2a7fd0'} />
        </mesh>
        {[-0.025, 0, 0.025].map((dx, i) => (
          <mesh key={i} position={[dx, 0.036, (i % 2) * 0.01]} rotation={[0.3, i, 0.2]}>
            <boxGeometry args={[0.02, 0.02, 0.02]} />
            <meshPhysicalMaterial color="#e9f7ff" transparent opacity={0.8} roughness={0.1} />
          </mesh>
        ))}
        <HitBox args={[0.1, 0.07, 0.07]} position={[0, 0.03, 0]} />
      </group>
      <LateTag name position={[x, -0.012, z + 0.045]}>
        🧊 {t('ps.part.ice')}
      </LateTag>
      <HoverRing show={it.hover} x={x} z={z} r={0.055} label={t('ps.hand.cool')} labelY={0.12} />
    </group>
  )
}

/** the stopwatch + tally counter: press it to count the bubbles for one minute */
function Counter() {
  const t = useT()
  const start = usePhoto((s) => s.startCount)
  const counting = usePhoto((s) => !!s.counting)
  const it = useInteractive(!counting, start)
  const canvas = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 128
    return c
  }, [])
  const tex = useMemo(() => {
    const tx = new THREE.CanvasTexture(canvas)
    tx.colorSpace = THREE.SRGBColorSpace
    return tx
  }, [canvas])
  useEffect(() => () => tex.dispose(), [tex])
  const last = useRef('')
  useFrame(() => {
    const s = usePhoto.getState()
    let text = s.display === null ? '--' : String(s.display)
    let sub = t('ps.counter.ready')
    if (s.counting) {
      const k = Math.min(1, (Date.now() - s.counting.at) / ((60 / SPEED) * 1000))
      text = String(Math.floor(s.counting.value * k))
      sub = `⏱ ${Math.floor(k * 60)} s / 60 s`
    } else if (s.display !== null) sub = t('ps.counter.perMin')
    const key = text + sub
    if (key === last.current) return
    last.current = key
    const g = canvas.getContext('2d')!
    g.fillStyle = '#10261c'
    g.fillRect(0, 0, 256, 128)
    g.fillStyle = '#7dffb0'
    g.textAlign = 'center'
    g.font = 'bold 70px "Courier New", monospace'
    g.fillText(text, 128, 78)
    g.font = 'bold 20px "Figtree Variable", Arial, sans-serif'
    g.fillText(sub, 128, 112)
    tex.needsUpdate = true
  })
  const { x, z } = P.counter
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.025, 0]} castShadow>
          <boxGeometry args={[0.11, 0.05, 0.05]} />
          <meshStandardMaterial color="#ffb703" roughness={0.6} />
        </mesh>
        <mesh position={[-0.012, 0.027, 0.0255]}>
          <planeGeometry args={[0.07, 0.035]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
        <mesh position={[0.038, 0.055, 0]}>
          <cylinderGeometry args={[0.011, 0.011, 0.012, 20]} />
          <meshStandardMaterial color={counting ? '#8a1c27' : it.hover ? '#ff6b6b' : '#e63946'} emissive="#e63946" emissiveIntensity={counting ? 0.6 : 0.2} />
        </mesh>
        <HitBox args={[0.12, 0.08, 0.07]} position={[0, 0.03, 0]} />
      </group>
      <LateTag name position={[x, -0.012, z + 0.045]}>⏱ {t('ps.counter.button')}</LateTag>
      <HoverRing show={it.hover} x={x} z={z} r={0.06} label={t('ps.hand.count')} labelY={0.13} />
    </group>
  )
}

/* =====================================================================
   The room: a bright school biology lab with a window onto a garden
   ===================================================================== */

function Room() {
  const win = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 256
    const g = c.getContext('2d')!
    const sky = g.createLinearGradient(0, 0, 0, 256)
    sky.addColorStop(0, '#8fd3ff')
    sky.addColorStop(1, '#e4f6ff')
    g.fillStyle = sky
    g.fillRect(0, 0, 512, 256)
    g.fillStyle = '#ffe066'
    g.beginPath()
    g.arc(420, 60, 30, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#7cc36a'
    g.beginPath()
    g.moveTo(0, 200)
    g.quadraticCurveTo(140, 150, 280, 195)
    g.quadraticCurveTo(400, 160, 512, 190)
    g.lineTo(512, 256)
    g.lineTo(0, 256)
    g.fill()
    for (let i = 0; i < 7; i++) {
      const x = 30 + i * 75
      g.fillStyle = '#6b4a2b'
      g.fillRect(x - 4, 170, 8, 30)
      g.fillStyle = i % 2 ? '#3f9d4a' : '#2f8a3c'
      g.beginPath()
      g.arc(x, 160, 24, 0, Math.PI * 2)
      g.fill()
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => () => win.dispose(), [win])
  return (
    <group>
      <mesh position={[0, -0.015, 0]} receiveShadow>
        <boxGeometry args={[1.6, 0.03, 0.66]} />
        <meshStandardMaterial color="#e9dcc3" roughness={0.8} />
      </mesh>
      <mesh position={[0, -0.47, 0.02]} raycast={() => null}>
        <boxGeometry args={[1.54, 0.86, 0.6]} />
        <meshStandardMaterial color="#5fa36b" roughness={0.7} />
      </mesh>
      <mesh position={[0, -0.9, -1]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[8, 6]} />
        <meshStandardMaterial color="#d6cfc2" />
      </mesh>
      <mesh position={[0, 0.3, -0.62]} raycast={() => null}>
        <planeGeometry args={[6, 2.6]} />
        <meshStandardMaterial color="#f3efe6" />
      </mesh>
      {/* a big window onto the school garden */}
      <group position={[-0.05, 0.2, -0.61]}>
        <mesh>
          <planeGeometry args={[0.9, 0.36]} />
          <meshBasicMaterial map={win} toneMapped={false} />
        </mesh>
        {[
          [0, 0.19, 0.94, 0.025],
          [0, -0.19, 0.94, 0.025],
          [-0.46, 0, 0.025, 0.4],
          [0.46, 0, 0.025, 0.4],
          [0, 0, 0.018, 0.36],
        ].map(([x, y, w, h], i) => (
          <mesh key={i} position={[x, y, 0.005]}>
            <boxGeometry args={[w, h, 0.02]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        ))}
      </group>
      {/* pot plants on the window sill */}
      {[-0.42, -0.3, 0.2, 0.33].map((x, i) => (
        <group key={x} position={[x, 0, -0.55]} scale={0.7}>
          <mesh position={[0, 0.025, 0]}>
            <cylinderGeometry args={[0.03, 0.022, 0.05, 16]} />
            <meshStandardMaterial color="#c9713b" />
          </mesh>
          <mesh position={[0, 0.075, 0]}>
            <sphereGeometry args={[0.038 + (i % 2) * 0.01, 16, 12]} />
            <meshStandardMaterial color={i % 2 ? '#3f9d4a' : '#58b85f'} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function Lights() {
  return (
    <>
      <color attach="background" args={['#f3efe6']} />
      <fog attach="fog" args={['#f3efe6', 3, 9]} />
      <ambientLight intensity={0.85} />
      <hemisphereLight args={['#ffffff', '#c8d2b8', 0.35]} />
      <directionalLight position={[1.2, 3, 2]} intensity={1.3} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-2, 1.5, -1]} intensity={0.35} color="#e6f7ff" />
    </>
  )
}

function baseView(view: PsView) {
  if (view === 'close') return { pos: new THREE.Vector3(0.1, 0.12, 0.2), look: new THREE.Vector3(0.1, 0.085, 0) }
  return { pos: new THREE.Vector3(0.02, 0.4, 1.02), look: new THREE.Vector3(0.02, 0.05, 0) }
}

function viewTarget(view: PsView, aspect = 1.6) {
  const base = baseView(view)
  const k = THREE.MathUtils.clamp(1.45 / aspect, 1, 2.2)
  if (k === 1) return base
  return { pos: base.look.clone().add(base.pos.clone().sub(base.look).multiplyScalar(k)), look: base.look }
}

function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const view = usePhoto((s) => s.view)
  const setView = usePhoto((s) => s.setView)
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
  const zoomReq = usePhoto((s) => s.zoomRequest)
  const panReq = usePhoto((s) => s.panRequest)
  useEffect(() => {
    const c = controls.current
    if (!c || zoomReq.id === 0) return
    const offset = camera.position.clone().sub(c.target)
    const dist = THREE.MathUtils.clamp(offset.length() * zoomReq.factor, c.minDistance, c.maxDistance)
    camera.position.copy(c.target).add(offset.setLength(dist))
    c.update()
    usePhoto.getState().setView('free')
  }, [zoomReq, camera, controls])
  useEffect(() => {
    const c = controls.current
    if (!c || panReq.id === 0) return
    slideX(c, panReq.dx * 0.08)
    usePhoto.getState().setView('free')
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
      __psScreen?: (x: number, y: number, z: number) => [number, number]
      __psTest?: boolean
      __psStore?: typeof usePhoto
      __psPos?: Record<string, [number, number, number]>
    }
    if (w.__psTest) {
      w.__psStore = usePhoto
      w.__psPos = {
        plant: [TUBE.x, 0.09, 0],
        shield: [P.shieldIn, 0.07, 0],
        soda: [P.soda.x, 0.04, P.soda.z],
        jug: [P.jug.x, 0.04, P.jug.z],
        kettle: [P.kettle.x, 0.04, P.kettle.z],
        ice: [P.ice.x, 0.03, P.ice.z],
        counter: [P.counter.x, 0.03, P.counter.z],
        red: [P.tray.x - 0.06, 0.01, P.tray.z],
        blue: [P.tray.x, 0.01, P.tray.z],
        green: [P.tray.x + 0.06, 0.01, P.tray.z],
      }
    }
    w.__psScreen = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera)
      const r = gl.domElement.getBoundingClientRect()
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]
    }
    return () => {
      delete w.__psScreen
    }
  }, [camera, gl])
  return null
}

const LABELS: { key: string; pos: [number, number, number] }[] = [
  { key: 'ps.part.bath', pos: [TUBE.x, 0.2, 0] },
  { key: 'ps.part.rule', pos: [-0.2, 0.04, 0.09] },
]

function Labels() {
  const t = useT()
  const show = usePhoto((s) => s.showLabels)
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

export default function PhotoScene() {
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
      usePhoto.getState().setView('free')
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
      <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ position: start.pos.toArray(), fov: 40, near: 0.005, far: 30 }} gl={{ antialias: true }}>
        <Lights />
        <Room />
        <Rule />
        <Bath />
        <Lamp />
        <HeatShield />
        <Filters />
        <Soda />
        <Jug />
        <Kettle />
        <Ice />
        <Counter />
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
