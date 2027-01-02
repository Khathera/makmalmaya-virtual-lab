import { ContactShadows, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useT } from '../../i18n/useLang'
import { ALPHA_RANGE, D_MAX, PASS, RAY_COLOUR, RAY_SYMBOL, type Ray, type Shield, type Source } from '../../sim/radio'
import { geiger, unlockAudio } from '../../sim/sound'
import { unlocked, useRadio, type RaView } from '../../store/radio'
import { HoverRing, LabLabel, useInteractive } from '../alkali/AlkaliInteract'
import { Tag } from '../lab/Apparatus'

/* =====================================================================
   Layout: 1 unit = 1 m, so 1 cm = 0.01. The rays travel along +x.
   ===================================================================== */

const CM = 0.01
const BEAM_Y = 0.075
/** the front of the source */
const SRC_TIP = -0.17
const P = {
  holder: { x: -0.205 },
  shieldX: SRC_TIP + 0.006,
  box: { x: -0.4, z: -0.09 },
  tongs: { x: -0.4, z: 0.1 },
  tray: { x: -0.07, z: 0.14 },
  counter: { x: 0.33, z: -0.12 },
}
const tubeFront = (d: number) => SRC_TIP + d * CM

function HitBox({ args, position }: { args: [number, number, number]; position?: [number, number, number] }) {
  return (
    <mesh position={position}>
      <boxGeometry args={args} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  )
}

/** a name tag that appears a moment after the scene; `name` tags are left out on small phones, where they crowd */
function LateTag({ position, children, name = false }: { position: [number, number, number]; children: React.ReactNode; name?: boolean }) {
  const { size } = useThree()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 300)
    return () => window.clearTimeout(id)
  }, [])
  if (!ready || (name && size.width < 640)) return null
  return <Tag position={position}>{children}</Tag>
}

/* =====================================================================
   The sources: small capsules in a lead box, and the holder on the left
   ===================================================================== */

function Capsule({ kind }: { kind: Exclude<Source, null> }) {
  if (kind === 'mystery')
    return (
      <group>
        <mesh>
          <boxGeometry args={[0.03, 0.03, 0.03]} />
          <meshStandardMaterial color="#ffb703" roughness={0.5} />
        </mesh>
        <mesh position={[0.0152, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.008, 20]} />
          <meshBasicMaterial color="#1f2547" />
        </mesh>
      </group>
    )
  return (
    <group rotation={[0, 0, -Math.PI / 2]}>
      <mesh>
        <cylinderGeometry args={[0.006, 0.006, 0.04, 16]} />
        <meshStandardMaterial color="#c9ccd2" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, -0.022, 0]}>
        <cylinderGeometry args={[0.0075, 0.0075, 0.008, 16]} />
        <meshStandardMaterial color={RAY_COLOUR[kind]} />
      </mesh>
    </group>
  )
}

const SLOTS: Exclude<Source, null>[] = ['alpha', 'beta', 'gamma', 'mystery']

function LeadBox() {
  const t = useT()
  return (
    <group position={[P.box.x, 0, P.box.z]}>
      <mesh position={[0, 0.02, 0]} castShadow>
        <boxGeometry args={[0.2, 0.04, 0.08]} />
        <meshStandardMaterial color="#5c6470" roughness={0.7} metalness={0.3} />
      </mesh>
      <LateTag name position={[0, -0.012, 0.06]}>☢ {t('ra.part.box')}</LateTag>
      {SLOTS.map((k, i) => (
        <BoxSlot key={k} kind={k} x={-0.072 + i * 0.048} />
      ))}
    </group>
  )
}

function BoxSlot({ kind, x }: { kind: Exclude<Source, null>; x: number }) {
  const t = useT()
  const inHolder = useRadio((s) => s.source === kind)
  const open = useRadio((s) => unlocked(s, kind))
  const tongs = useRadio((s) => s.tongs)
  const take = useRadio((s) => s.takeSource)
  const back = useRadio((s) => s.returnSource)
  // the empty place in the box: click it to put the source back
  const it = useInteractive(true, () => (inHolder ? back() : take(kind)))
  return (
    <group position={[x, 0.056, 0]}>
      <group {...it.props}>
        {!inHolder ? (
          <group rotation={[0, 0, kind === 'mystery' ? 0 : -Math.PI / 2]}>
            <Capsule kind={kind} />
          </group>
        ) : (
          <mesh position={[0, -0.0155, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
            <ringGeometry args={[0.007, 0.011, 24]} />
            <meshBasicMaterial color={RAY_COLOUR[kind]} />
          </mesh>
        )}
        <HitBox args={[0.045, 0.06, 0.06]} />
      </group>
      {!open && <LateTag position={[0, 0.04, 0]}>🔒</LateTag>}
      {open && !inHolder && <LateTag position={[0, 0.045, 0]}>{kind === 'mystery' ? '?' : RAY_SYMBOL[kind as Ray]}</LateTag>}
      <HoverRing
        show={it.hover}
        x={P.box.x + x}
        z={P.box.z}
        r={0.025}
        label={!open ? t(`ra.n.locked.${kind}`) : !tongs ? t('ra.hand.needTongs') : inHolder ? t('ra.hand.putBack') : t('ra.hand.take')}
        labelY={0.14}
      />
    </group>
  )
}

function Holder() {
  const t = useT()
  const source = useRadio((s) => s.source)
  const back = useRadio((s) => s.returnSource)
  const it = useInteractive(!!source, back)
  const x = P.holder.x
  return (
    <group>
      <mesh position={[x - 0.01, 0.005, 0]} castShadow>
        <boxGeometry args={[0.07, 0.01, 0.07]} />
        <meshStandardMaterial color="#2a5d9f" />
      </mesh>
      <mesh position={[x - 0.03, 0.05, 0]}>
        <cylinderGeometry args={[0.004, 0.004, 0.09, 12]} />
        <meshStandardMaterial color="#c9ccd2" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[x - 0.014, BEAM_Y, 0]}>
        <boxGeometry args={[0.03, 0.016, 0.02]} />
        <meshStandardMaterial color="#ff8a3d" />
      </mesh>
      {source && (
        <group {...it.props} position={[source === 'mystery' ? SRC_TIP - 0.015 : SRC_TIP - 0.02, BEAM_Y, 0]}>
          <Capsule kind={source} />
          <HitBox args={[0.06, 0.05, 0.05]} />
        </group>
      )}
      <HoverRing show={it.hover} x={x} z={0} r={0.04} label={t('ra.hand.putBack')} labelY={0.16} />
    </group>
  )
}

/* =====================================================================
   Tongs (you need them to move a source) and the shields
   ===================================================================== */

function Tongs() {
  const t = useT()
  const held = useRadio((s) => s.tongs)
  const toggle = useRadio((s) => s.toggleTongs)
  const it = useInteractive(true, toggle)
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const j = g.current
    if (!j) return
    const y = held ? 0.06 + Math.sin(clock.elapsedTime * 3) * 0.004 : 0.004
    j.position.y += (y - j.position.y) * 0.2
    j.rotation.z += ((held ? 0.5 : 0) - j.rotation.z) * 0.2
  })
  return (
    <group>
      <group ref={g} {...it.props} position={[P.tongs.x, 0.004, P.tongs.z]}>
        {[-1, 1].map((k) => (
          <mesh key={k} position={[0, 0, k * 0.004]} rotation={[0, k * 0.06, 0]}>
            <boxGeometry args={[0.16, 0.005, 0.006]} />
            <meshStandardMaterial color={held || it.hover ? '#ffb703' : '#aab2bd'} metalness={0.6} roughness={0.3} />
          </mesh>
        ))}
        <HitBox args={[0.18, 0.04, 0.05]} />
      </group>
      <LateTag name position={[P.tongs.x, -0.01, P.tongs.z + 0.04]}>🗜️ {t('ra.part.tongs')}</LateTag>
      <HoverRing show={it.hover} x={P.tongs.x} z={P.tongs.z} r={0.06} label={held ? t('ra.hand.dropTongs') : t('ra.hand.pickTongs')} labelY={0.13} />
    </group>
  )
}

const SHIELD_LOOK: Record<Exclude<Shield, 'none'>, { w: number; colour: string; metal: number }> = {
  paper: { w: 0.0008, colour: '#fbfbf7', metal: 0 },
  aluminium: { w: 0.003, colour: '#dfe5ec', metal: 0.15 },
  lead: { w: 0.012, colour: '#4a5260', metal: 0.4 },
}

function ShieldPiece({ kind, i }: { kind: Exclude<Shield, 'none'>; i: number }) {
  const t = useT()
  const inSlot = useRadio((s) => s.shield === kind)
  const toggle = useRadio((s) => s.toggleShield)
  const it = useInteractive(true, () => toggle(kind))
  const look = SHIELD_LOOK[kind]
  const trayX = P.tray.x - 0.07 + i * 0.07
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    const j = g.current
    if (!j) return
    const to = inSlot ? new THREE.Vector3(P.shieldX + look.w / 2, BEAM_Y, 0) : new THREE.Vector3(trayX, 0.006 + look.w / 2, P.tray.z)
    j.position.lerp(to, 0.25)
    const rz = inSlot ? 0 : Math.PI / 2
    j.rotation.z += (rz - j.rotation.z) * 0.25
  })
  return (
    <group>
      <group ref={g} {...it.props} position={[trayX, 0.006, P.tray.z]}>
        <mesh castShadow>
          <boxGeometry args={[look.w, 0.06, 0.06]} />
          <meshStandardMaterial color={it.hover ? '#ffe08a' : look.colour} metalness={look.metal} roughness={0.4} />
        </mesh>
        <HitBox args={[0.03, 0.065, 0.065]} />
      </group>
      {!inSlot && <LateTag name position={[trayX, -0.012, P.tray.z + 0.045]}>{t(`ra.shield.${kind}`)}</LateTag>}
      <HoverRing
        show={it.hover}
        x={inSlot ? P.shieldX : trayX}
        z={inSlot ? 0 : P.tray.z}
        r={0.035}
        label={inSlot ? t('ra.hand.shieldOut') : t('ra.hand.shieldIn')}
        labelY={0.15}
      />
    </group>
  )
}

function Shields() {
  return (
    <group>
      <mesh position={[P.tray.x, 0.003, P.tray.z]} receiveShadow>
        <boxGeometry args={[0.22, 0.006, 0.08]} />
        <meshStandardMaterial color="#8b5a2b" roughness={0.8} />
      </mesh>
      {/* the shield clip in front of the source */}
      <mesh position={[P.shieldX + 0.002, 0.022, -0.028]}>
        <boxGeometry args={[0.006, 0.044, 0.006]} />
        <meshStandardMaterial color="#2a5d9f" />
      </mesh>
      {(['paper', 'aluminium', 'lead'] as const).map((k, i) => (
        <ShieldPiece key={k} kind={k} i={i} />
      ))}
    </group>
  )
}

/* =====================================================================
   The Geiger–Müller tube on its rail, and the counter
   ===================================================================== */

function Rail() {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = 64
    const g = c.getContext('2d')!
    g.fillStyle = '#ffe9a8'
    g.fillRect(0, 0, 1024, 64)
    g.fillStyle = '#1f2547'
    g.strokeStyle = '#1f2547'
    g.font = 'bold 26px "Figtree Variable", Arial, sans-serif'
    for (let cm = 0; cm <= 32; cm++) {
      const x = (cm / 32) * 1024
      g.lineWidth = cm % 5 === 0 ? 3 : 1.5
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x, cm % 5 === 0 ? 30 : 16)
      g.stroke()
      if (cm % 5 === 0 && cm > 0 && cm < 32) g.fillText(String(cm), x - (cm >= 10 ? 14 : 7), 58)
    }
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => () => tex.dispose(), [tex])
  const len = 0.32
  return (
    <group position={[SRC_TIP + len / 2, 0.004, 0.035]}>
      <mesh>
        <boxGeometry args={[len, 0.008, 0.02]} />
        <meshStandardMaterial color="#ffe08a" />
      </mesh>
      <mesh position={[0, 0.0042, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[len, 0.02]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  )
}

function Tube() {
  const t = useT()
  const dist = useRadio((s) => s.dist)
  const setDist = useRadio((s) => s.setDist)
  const it = useInteractive(true)
  const { camera, gl, controls } = useThree()
  const [drag, setDrag] = useState(false)
  const x = tubeFront(dist)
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
    // keep the point you grabbed under the pointer
    const x0 = at(e.nativeEvent)
    const grabOffset = x0 === null ? 0 : x0 - tubeFront(useRadio.getState().dist)
    const move = (ev: PointerEvent) => {
      const hx = at(ev)
      if (hx !== null) setDist((hx - grabOffset - SRC_TIP) / CM)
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
  return (
    <group>
      <group {...it.props} onPointerDown={grab} position={[x, 0, 0]}>
        {/* carriage on the rail */}
        <mesh position={[0.04, 0.012, 0.02]}>
          <boxGeometry args={[0.03, 0.016, 0.05]} />
          <meshStandardMaterial color={hot ? '#ffb703' : '#2a5d9f'} />
        </mesh>
        <mesh position={[0.04, 0.045, 0]}>
          <cylinderGeometry args={[0.003, 0.003, 0.055, 8]} />
          <meshStandardMaterial color="#c9ccd2" metalness={0.6} />
        </mesh>
        {/* the G-M tube: thin window at the front */}
        <mesh position={[0.05, BEAM_Y, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.011, 0.011, 0.1, 24]} />
          <meshStandardMaterial color={hot ? '#ffd166' : '#e9ecf1'} metalness={0.5} roughness={0.3} />
        </mesh>
        <mesh position={[0.0005, BEAM_Y, 0]} rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.0105, 24]} />
          <meshStandardMaterial color="#8a5a2b" />
        </mesh>
        <mesh position={[0.1, BEAM_Y, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.013, 0.013, 0.012, 24]} />
          <meshStandardMaterial color="#1f2547" />
        </mesh>
        <HitBox args={[0.12, 0.1, 0.06]} position={[0.05, 0.05, 0]} />
      </group>
      <Cable from={[x + 0.106, BEAM_Y, 0]} />
      <LateTag position={[x + 0.05, BEAM_Y + 0.035, 0]}>
        {t('ra.part.tube')} · 📏 {dist} cm
      </LateTag>
      <HoverRing show={it.hover && !drag} x={x + 0.05} z={0} r={0.05} label={t('ra.hand.dragTube')} labelY={0.17} />
    </group>
  )
}

function Cable({ from }: { from: [number, number, number] }) {
  const geo = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(P.counter.x - 0.07, 0.03, P.counter.z + 0.02)
    const mid = a.clone().lerp(b, 0.5).setY(0.01)
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b)
    return new THREE.TubeGeometry(curve, 24, 0.0025, 6, false)
  }, [from])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} raycast={() => null}>
      <meshStandardMaterial color="#1f2547" />
    </mesh>
  )
}

/** the counter box with its big display and the COUNT button */
function Counter() {
  const t = useT()
  const start = useRadio((s) => s.startCount)
  const counting = useRadio((s) => !!s.counting)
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
    const s = useRadio.getState()
    let text = s.display === null ? '----' : String(s.display).padStart(4, ' ')
    let sub = t('ra.counter.ready')
    if (s.counting) {
      const k = Math.min(1, (Date.now() - s.counting.at) / s.counting.ms)
      text = String(Math.round(s.counting.value * k)).padStart(4, ' ')
      sub = `${t('ra.counter.counting')} ${Math.ceil(10 - k * 10)} s`
    } else if (s.display !== null) sub = t('ra.counter.in10')
    const key = text + sub
    if (key === last.current) return
    last.current = key
    const g = canvas.getContext('2d')!
    g.fillStyle = '#10261c'
    g.fillRect(0, 0, 256, 128)
    g.fillStyle = '#7dffb0'
    g.font = 'bold 72px "Courier New", monospace'
    g.textAlign = 'center'
    g.fillText(text, 128, 80)
    g.font = 'bold 20px "Figtree Variable", Arial, sans-serif'
    g.fillText(sub, 128, 112)
    tex.needsUpdate = true
  })
  const { x, z } = P.counter
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.045, 0]} castShadow>
        <boxGeometry args={[0.16, 0.09, 0.08]} />
        <meshStandardMaterial color="#ffb703" roughness={0.6} />
      </mesh>
      <mesh position={[-0.015, 0.05, 0.0405]}>
        <planeGeometry args={[0.11, 0.055]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <group {...it.props} position={[0.058, 0.05, 0.043]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.013, 0.013, 0.008, 24]} />
          <meshStandardMaterial color={counting ? '#8a1c27' : it.hover ? '#ff6b6b' : '#e63946'} emissive="#e63946" emissiveIntensity={counting ? 0.6 : 0.2} />
        </mesh>
        <HitBox args={[0.04, 0.04, 0.03]} />
      </group>
      <LateTag name position={[0.058, 0.012, 0.06]}>{t('ra.counter.button')}</LateTag>
      {/* speaker */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[-0.015 + (i - 1) * 0.012, 0.0905, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.006, 0.04]} />
          <meshBasicMaterial color="#8a5a00" />
        </mesh>
      ))}
      <HoverRing show={it.hover} x={x + 0.058} z={z + 0.04} r={0.03} label={t('ra.hand.count')} labelY={0.16} />
    </group>
  )
}

/* =====================================================================
   Seeing the invisible: little ray particles, and the Geiger clicks
   ===================================================================== */

const MAX_P = 90

function Particles() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const parts = useRef(
    Array.from({ length: MAX_P }, () => ({ on: false, x: 0, y: 0, z: 0, vy: 0, vz: 0, v: 0, ray: 'alpha' as Ray, stopAt: 0 })),
  )
  const carry = useRef(0)
  const colour = useMemo(() => new THREE.Color(), [])
  useFrame((_, dtRaw) => {
    const dt = Math.min(0.05, dtRaw)
    const s = useRadio.getState()
    const m = mesh.current
    if (!m) return
    // new particles from the source
    if (s.source) {
      const ray: Ray = s.source === 'mystery' ? 'beta' : s.source
      carry.current += dt * (ray === 'alpha' ? 14 : 18)
      while (carry.current >= 1) {
        carry.current -= 1
        const p = parts.current.find((q) => !q.on)
        if (!p) break
        const pass = Math.random() < PASS[s.shield][ray]
        const shieldStop = P.shieldX + 0.002
        const airStop = ray === 'alpha' ? SRC_TIP + ALPHA_RANGE * CM * (0.75 + Math.random() * 0.25) : SRC_TIP + D_MAX * CM + 0.1
        Object.assign(p, {
          on: true,
          x: SRC_TIP,
          y: BEAM_Y,
          z: 0,
          vy: (Math.random() - 0.5) * 0.12,
          vz: (Math.random() - 0.5) * 0.12,
          v: ray === 'alpha' ? 0.08 : ray === 'beta' ? 0.22 : 0.4,
          ray,
          stopAt: s.shield !== 'none' && !pass ? shieldStop : Math.min(airStop, tubeFront(s.dist) + 0.005),
        })
      }
    }
    parts.current.forEach((p, i) => {
      if (p.on) {
        p.x += p.v * dt
        p.y += p.vy * p.v * dt
        p.z += p.vz * p.v * dt
        if (p.x >= p.stopAt) p.on = false
      }
      const wob = p.ray === 'gamma' ? Math.sin(p.x * 400) * 0.002 : 0
      dummy.position.set(p.x, p.y + wob, p.z)
      dummy.scale.setScalar(p.on ? (p.ray === 'alpha' ? 0.0032 : p.ray === 'beta' ? 0.0022 : 0.0018) : 0)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
      m.setColorAt(i, colour.set(RAY_COLOUR[p.ray]))
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, MAX_P]} raycast={() => null}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  )
}

/** the counter ticks at the rate radiation reaches it (and always a little, from the background) */
function Clicks() {
  useFrame((_, dt) => {
    const s = useRadio.getState()
    s.tickClock(Math.min(0.1, dt))
    const rate = Math.min(40, s.liveRate())
    const n = Math.random() < rate * Math.min(0.1, dt) ? 1 : 0
    if (n) geiger()
  })
  return null
}

/* =====================================================================
   Lights and camera
   ===================================================================== */

function Lights() {
  return (
    <>
      <color attach="background" args={['#eef2f6']} />
      <fog attach="fog" args={['#eef2f6', 3, 9]} />
      <ambientLight intensity={0.9} />
      <hemisphereLight args={['#ffffff', '#b8c4d0', 0.35]} />
      <directionalLight position={[1.5, 3, 2]} intensity={1.4} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-2, 1.5, -1]} intensity={0.4} color="#d6f1ff" />
    </>
  )
}

/* =====================================================================
   The room: a clean nuclear research lab with a steel bench, a hot cell
   (a sealed room with a robot arm), a warning light and a clock
   ===================================================================== */

const FLOOR_Y = -0.9
const WALL_Z = -0.6

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(...repeat)
  }
  return t
}

function Room() {
  const tiles = useMemo(
    () =>
      canvasTexture(
        256,
        256,
        (g) => {
          g.fillStyle = '#f4f6f9'
          g.fillRect(0, 0, 256, 256)
          g.strokeStyle = '#dde3ea'
          g.lineWidth = 4
          for (let i = 0; i <= 4; i++) {
            g.beginPath()
            g.moveTo(i * 64, 0)
            g.lineTo(i * 64, 256)
            g.moveTo(0, i * 64)
            g.lineTo(256, i * 64)
            g.stroke()
          }
        },
        [10, 4],
      ),
    [],
  )
  const floor = useMemo(
    () =>
      canvasTexture(
        128,
        128,
        (g) => {
          g.fillStyle = '#c9d3dd'
          g.fillRect(0, 0, 128, 128)
          g.fillStyle = '#bdc8d3'
          g.fillRect(0, 0, 64, 64)
          g.fillRect(64, 64, 64, 64)
        },
        [12, 12],
      ),
    [],
  )
  useEffect(
    () => () => {
      tiles.dispose()
      floor.dispose()
    },
    [tiles, floor],
  )
  return (
    <group>
      {/* floor and walls */}
      <mesh position={[0, FLOOR_Y, -1]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[8, 6]} />
        <meshStandardMaterial map={floor} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.3, WALL_Z - 0.001]} raycast={() => null}>
        <planeGeometry args={[6, 2.6]} />
        <meshStandardMaterial map={tiles} roughness={0.8} />
      </mesh>
      {/* a blue stripe along the wall */}
      <mesh position={[0, 0.03, WALL_Z + 0.002]} raycast={() => null}>
        <planeGeometry args={[6, 0.03]} />
        <meshStandardMaterial color="#2a5d9f" />
      </mesh>
      <HotCell />
      <WarningLight />
      <WallClock />
      <Shelves />
      <SteelBench />
    </group>
  )
}

/** The steel bench, with yellow-black tape marking where the radiation work happens */
function SteelBench() {
  const tape = useMemo(
    () =>
      canvasTexture(
        64,
        16,
        (g) => {
          g.fillStyle = '#ffd23f'
          g.fillRect(0, 0, 64, 16)
          g.fillStyle = '#1f2547'
          for (let x = -16; x < 64; x += 16) {
            g.beginPath()
            g.moveTo(x, 16)
            g.lineTo(x + 8, 16)
            g.lineTo(x + 16, 0)
            g.lineTo(x + 8, 0)
            g.fill()
          }
        },
        [1, 1],
      ),
    [],
  )
  useEffect(() => () => tape.dispose(), [tape])
  const x0 = -0.275
  const x1 = 0.215
  const z0 = -0.055
  const z1 = 0.075
  const w = 0.012
  const strip = (cx: number, cz: number, len: number, along: 'x' | 'z') => {
    const t = tape.clone()
    t.wrapS = THREE.RepeatWrapping
    t.repeat.set(len / 0.05, 1)
    t.needsUpdate = true
    return (
      <mesh position={[cx, 0.0012, cz]} rotation={[-Math.PI / 2, 0, along === 'x' ? 0 : Math.PI / 2]} raycast={() => null}>
        <planeGeometry args={[len, w]} />
        <meshStandardMaterial map={t} roughness={0.7} />
      </mesh>
    )
  }
  return (
    <group>
      <mesh position={[0, -0.015, 0]} receiveShadow>
        <boxGeometry args={[1.5, 0.03, 0.62]} />
        <meshStandardMaterial color="#dfe4ea" metalness={0.35} roughness={0.35} />
      </mesh>
      <mesh position={[0, -0.47, 0.02]} raycast={() => null}>
        <boxGeometry args={[1.44, 0.86, 0.56]} />
        <meshStandardMaterial color="#8fa3b8" roughness={0.7} />
      </mesh>
      {[-0.36, 0, 0.36].map((x) => (
        <mesh key={x} position={[x, -0.3, 0.301]} raycast={() => null}>
          <boxGeometry args={[0.1, 0.012, 0.01]} />
          <meshStandardMaterial color="#e9ecf1" metalness={0.6} />
        </mesh>
      ))}
      {strip((x0 + x1) / 2, z0, x1 - x0, 'x')}
      {strip((x0 + x1) / 2, z1, x1 - x0, 'x')}
      {strip(x0, (z0 + z1) / 2, z1 - z0, 'z')}
      {strip(x1, (z0 + z1) / 2, z1 - z0, 'z')}
    </group>
  )
}

/** A sealed room behind thick glass, where a robot arm handles the strongest sources */
function HotCell() {
  const arm = useRef<THREE.Group>(null)
  const fore = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    if (arm.current) arm.current.rotation.y = Math.sin(t * 0.4) * 0.6
    if (fore.current) fore.current.rotation.z = -0.9 + Math.sin(t * 0.8) * 0.35
  })
  const cx = -0.27
  const cy = 0.175
  const W = 0.5
  const H = 0.2
  const orange = <meshStandardMaterial color="#ff8a3d" roughness={0.5} />
  return (
    <group position={[cx, cy, WALL_Z + 0.21]}>
      {/* inside the cell */}
      <mesh position={[0, 0, -0.2]} raycast={() => null}>
        <boxGeometry args={[W, H, 0.01]} />
        <meshStandardMaterial color="#3d5a78" />
      </mesh>
      <mesh position={[0, -H / 2 + 0.005, -0.1]} raycast={() => null}>
        <boxGeometry args={[W, 0.01, 0.2]} />
        <meshStandardMaterial color="#2c4560" />
      </mesh>
      {[-1, 1].map((k) => (
        <mesh key={k} position={[(k * W) / 2, 0, -0.1]} raycast={() => null}>
          <boxGeometry args={[0.01, H, 0.2]} />
          <meshStandardMaterial color="#34506d" />
        </mesh>
      ))}
      <mesh position={[0, H / 2 - 0.01, -0.1]} raycast={() => null}>
        <boxGeometry args={[W * 0.6, 0.006, 0.02]} />
        <meshStandardMaterial color="#ffffff" emissive="#cfe8ff" emissiveIntensity={1} />
      </mesh>
      {/* the robot arm */}
      <group position={[0.06, -H / 2 + 0.01, -0.05]} scale={1.3}>
        <mesh>
          <cylinderGeometry args={[0.03, 0.035, 0.02, 20]} />
          <meshStandardMaterial color="#1f2547" />
        </mesh>
        <group ref={arm}>
          <mesh position={[0, 0.05, 0]}>
            <boxGeometry args={[0.022, 0.1, 0.022]} />
            {orange}
          </mesh>
          <group ref={fore} position={[0, 0.1, 0]}>
            <mesh position={[0.055, 0, 0]}>
              <boxGeometry args={[0.11, 0.02, 0.02]} />
              {orange}
            </mesh>
            <mesh position={[0.115, -0.012, 0]}>
              <boxGeometry args={[0.012, 0.03, 0.03]} />
              <meshStandardMaterial color="#1f2547" />
            </mesh>
          </group>
        </group>
      </group>
      {/* lead pots inside */}
      {[-0.2, -0.13].map((x) => (
        <mesh key={x} position={[x, -H / 2 + 0.035, -0.12]} raycast={() => null}>
          <cylinderGeometry args={[0.022, 0.022, 0.05, 16]} />
          <meshStandardMaterial color="#5c6470" />
        </mesh>
      ))}
      {/* thick frame and glass */}
      {[
        [0, H / 2 + 0.02, W + 0.08, 0.04],
        [0, -H / 2 - 0.02, W + 0.08, 0.04],
        [-W / 2 - 0.02, 0, 0.04, H],
        [W / 2 + 0.02, 0, 0.04, H],
      ].map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, 0.01]} raycast={() => null}>
          <boxGeometry args={[w, h, 0.04]} />
          <meshStandardMaterial color="#5c6470" metalness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, 0, 0.012]} raycast={() => null}>
        <planeGeometry args={[W, H]} />
        <meshPhysicalMaterial color="#cfe8ff" transparent opacity={0.22} roughness={0.05} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** Glows yellow while a source is out of the lead box */
function WarningLight() {
  const lamp = useRef<THREE.MeshStandardMaterial>(null)
  const glow = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    const on = useRadio.getState().source !== null
    const k = on ? 0.75 + Math.sin(clock.elapsedTime * 5) * 0.25 : 0
    if (lamp.current) {
      lamp.current.emissiveIntensity = on ? 1.5 * k + 0.3 : 0
      lamp.current.color.set(on ? '#ffd23f' : '#d8d2b8')
    }
    if (glow.current) glow.current.intensity = 0.25 * k
  })
  return (
    <group position={[0.07, 0.22, WALL_Z + 0.01]}>
      <mesh position={[0, 0, 0.005]}>
        <boxGeometry args={[0.07, 0.03, 0.02]} />
        <meshStandardMaterial color="#5c6470" />
      </mesh>
      <mesh position={[0, 0.03, 0.02]}>
        <sphereGeometry args={[0.03, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial ref={lamp} color="#d8d2b8" emissive="#ffb703" emissiveIntensity={0} transparent opacity={0.9} />
      </mesh>
      <pointLight ref={glow} position={[0, 0.03, 0.06]} color="#ffd23f" intensity={0} distance={0.35} />
      {/* the trefoil sign under it */}
      <group position={[0.09, 0.0, 0]} scale={0.75}>
        <mesh>
          <boxGeometry args={[0.1, 0.1, 0.004]} />
          <meshStandardMaterial color="#ffd23f" />
        </mesh>
        <mesh position={[0, 0, 0.0025]}>
          <circleGeometry args={[0.01, 20]} />
          <meshBasicMaterial color="#1f2547" />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0, 0, 0.0025]} rotation={[0, 0, (i * 2 * Math.PI) / 3 + Math.PI / 2]}>
            <ringGeometry args={[0.015, 0.04, 20, 1, -Math.PI / 6, Math.PI / 3]} />
            <meshBasicMaterial color="#1f2547" />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** The clock ticks with the lab's stopwatch during the half-life level */
function WallClock() {
  const sec = useRef<THREE.Group>(null)
  const min = useRef<THREE.Group>(null)
  useFrame(() => {
    const s = useRadio.getState()
    const t = s.source === 'mystery' ? s.mystery.t : Date.now() / 1000
    if (sec.current) sec.current.rotation.z = -((t % 60) / 60) * Math.PI * 2
    if (min.current) min.current.rotation.z = -(((t / 60) % 60) / 60) * Math.PI * 2
  })
  return (
    <group position={[0.31, 0.2, WALL_Z + 0.01]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.055, 0.055, 0.015, 32]} />
        <meshStandardMaterial color="#1f2547" />
      </mesh>
      <mesh position={[0, 0, 0.0081]}>
        <circleGeometry args={[0.048, 32]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} position={[Math.sin((i / 12) * Math.PI * 2) * 0.04, Math.cos((i / 12) * Math.PI * 2) * 0.04, 0.009]}>
          <circleGeometry args={[i % 3 === 0 ? 0.0035 : 0.002, 10]} />
          <meshBasicMaterial color="#1f2547" />
        </mesh>
      ))}
      <group ref={min} position={[0, 0, 0.01]}>
        <mesh position={[0, 0.016, 0]}>
          <planeGeometry args={[0.005, 0.032]} />
          <meshBasicMaterial color="#1f2547" />
        </mesh>
      </group>
      <group ref={sec} position={[0, 0, 0.011]}>
        <mesh position={[0, 0.019, 0]}>
          <planeGeometry args={[0.0022, 0.04]} />
          <meshBasicMaterial color="#e63946" />
        </mesh>
      </group>
      <mesh position={[0, 0, 0.012]}>
        <circleGeometry args={[0.004, 12]} />
        <meshBasicMaterial color="#e63946" />
      </mesh>
    </group>
  )
}

/** Shelves with lead pots, far to the side (kept soft so they don't crowd the bench) */
function Shelves() {
  return (
    <group position={[-0.9, 0, WALL_Z + 0.12]}>
      {[0.06, 0.22].map((y) => (
        <group key={y}>
          <mesh position={[0, y, 0]} raycast={() => null}>
            <boxGeometry args={[0.5, 0.015, 0.2]} />
            <meshStandardMaterial color="#c9ccd2" metalness={0.3} />
          </mesh>
          {[-0.17, -0.06, 0.05, 0.16].map((x, i) => (
            <group key={x} position={[x, y + 0.04, 0]}>
              <mesh raycast={() => null}>
                <cylinderGeometry args={[0.03, 0.03, 0.065, 16]} />
                <meshStandardMaterial color="#5c6470" />
              </mesh>
              <mesh position={[0, 0.034, 0]} raycast={() => null}>
                <cylinderGeometry args={[0.032, 0.032, 0.008, 16]} />
                <meshStandardMaterial color={['#ffd23f', '#e63946', '#2a7fd0', '#2fbf71'][i]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      <mesh position={[0, -0.42, 0]} raycast={() => null}>
        <boxGeometry args={[0.52, 0.96, 0.2]} />
        <meshStandardMaterial color="#e3e8ee" />
      </mesh>
    </group>
  )
}

function baseView(view: RaView) {
  if (view === 'close') return { pos: new THREE.Vector3(-0.08, 0.2, 0.36), look: new THREE.Vector3(-0.08, 0.06, 0) }
  return { pos: new THREE.Vector3(-0.03, 0.36, 0.8), look: new THREE.Vector3(-0.03, 0.05, 0) }
}

function viewTarget(view: RaView, aspect = 1.6) {
  const base = baseView(view)
  const k = THREE.MathUtils.clamp(1.45 / aspect, 1, 2.2)
  if (k === 1) return base
  return { pos: base.look.clone().add(base.pos.clone().sub(base.look).multiplyScalar(k)), look: base.look }
}

function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const view = useRadio((s) => s.view)
  const setView = useRadio((s) => s.setView)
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
  const zoomReq = useRadio((s) => s.zoomRequest)
  const panReq = useRadio((s) => s.panRequest)
  useEffect(() => {
    const c = controls.current
    if (!c || zoomReq.id === 0) return
    const offset = camera.position.clone().sub(c.target)
    const dist = THREE.MathUtils.clamp(offset.length() * zoomReq.factor, c.minDistance, c.maxDistance)
    camera.position.copy(c.target).add(offset.setLength(dist))
    c.update()
    useRadio.getState().setView('free')
  }, [zoomReq, camera, controls])
  useEffect(() => {
    const c = controls.current
    if (!c || panReq.id === 0) return
    slideX(c, panReq.dx * 0.08)
    useRadio.getState().setView('free')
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
      __raScreen?: (x: number, y: number, z: number) => [number, number]
      __raTest?: boolean
      __raStore?: typeof useRadio
      __raPos?: Record<string, [number, number, number]>
    }
    if (w.__raTest) {
      w.__raStore = useRadio
      w.__raPos = {
        tongs: [P.tongs.x, 0.01, P.tongs.z],
        counter: [P.counter.x + 0.058, 0.05, P.counter.z + 0.043],
        holder: [SRC_TIP - 0.02, BEAM_Y, 0],
        tube: [tubeFront(10) + 0.05, BEAM_Y, 0],
        ...Object.fromEntries(SLOTS.map((k, i) => [k, [P.box.x - 0.072 + i * 0.048, 0.056, P.box.z]])),
        paper: [P.tray.x - 0.07, 0.01, P.tray.z],
        aluminium: [P.tray.x, 0.01, P.tray.z],
        lead: [P.tray.x + 0.07, 0.01, P.tray.z],
      }
    }
    w.__raScreen = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera)
      const r = gl.domElement.getBoundingClientRect()
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]
    }
    return () => {
      delete w.__raScreen
    }
  }, [camera, gl])
  return null
}

const LABELS: { key: string; pos: [number, number, number] }[] = [
  { key: 'ra.part.holder', pos: [P.holder.x, 0.16, 0] },
  { key: 'ra.part.counter', pos: [P.counter.x, 0.15, P.counter.z] },
  { key: 'ra.part.tray', pos: [P.tray.x, 0.1, P.tray.z] },
]

function Labels() {
  const t = useT()
  const show = useRadio((s) => s.showLabels)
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

export default function RadioScene() {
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
      useRadio.getState().setView('free')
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
        <LeadBox />
        <Tongs />
        <Holder />
        <Shields />
        <Rail />
        <Tube />
        <Counter />
        <Particles />
        <Clicks />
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
