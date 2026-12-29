import { ContactShadows, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useT } from '../../i18n/useLang'
import { mix } from '../../sim/salt'
import { SIDE_FACTOR } from '../../sim/rate'
import { unlockAudio } from '../../sim/sound'
import { CYL_CAP, useRate, watchReading, type Liquid, type RrView } from '../../store/rate'
import { AlkaliBench, Goggles } from '../alkali/AlkaliApparatus'
import { HoverRing, LabLabel, useInteractive } from '../alkali/AlkaliInteract'
import { Tag } from '../lab/Apparatus'

/* =====================================================================
   Layout (scene units, bench top y = 0)
   ===================================================================== */

export const RR = {
  paper: { x: 0, z: 0.3 },
  plate: { x: 2.0, z: -0.3 },
  cyl: { x: -1.15, z: 0.25 },
  thio: { x: -2.35, z: 0.95 },
  water: { x: -1.75, z: 1.25 },
  acid: { x: 0.95, z: 0.95 },
  watch: { x: 1.15, z: 1.75 },
  sink: { x: -3.35, z: -0.75 },
  wash: { x: -2.45, z: -0.95 },
  goggles: { x: 3.55, z: 0.9 },
  notebook: { x: 2.55, z: 1.65 },
}
const PLATE_TOP = 0.25
/** conical flask (150 cm³) */
const FL = { R: 0.42, body: 0.62, neck: 0.13, top: 0.92 }
/** 50 cm³ measuring cylinder */
const CY = { r: 0.085, base: 0.07, zero: 0.09, full: 1.05, top: 1.2 }

const BOTTLE_COLOUR: Record<Liquid, string> = { thio: '#e9f3f8', water: '#dcecf5' }

/* =====================================================================
   Helpers
   ===================================================================== */

const glass = (opacity = 0.2) => (
  <meshPhysicalMaterial color="#eaf4fa" roughness={0.05} transparent opacity={opacity} depthWrite={false} side={THREE.DoubleSide} />
)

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

/**
 * A label that is always on screen. It mounts a moment after the canvas: labels mounted together
 * with the canvas can be lost when React mounts the scene twice in development.
 */
function LateTag({ position, children }: { position: [number, number, number]; children: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setReady(true), 300)
    return () => window.clearTimeout(id)
  }, [])
  if (!ready) return null
  return <Tag position={position}>{children}</Tag>
}

function textTexture(lines: string[], { bg = '#fffdf8', fg = '#1f2547', stripe = '', w = 256, h = 160, size = 48 } = {}) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  if (stripe) {
    g.fillStyle = stripe
    g.fillRect(0, 0, w, 22)
  }
  g.fillStyle = fg
  g.textAlign = 'center'
  lines.forEach((l, i) => {
    g.font = `${i === 0 ? 'bold ' : ''}${i === 0 ? size : Math.round(size * 0.48)}px sans-serif`
    g.fillText(l, w / 2, (h / (lines.length + 1)) * (i + 1) + (i === 0 ? size * 0.3 : 6))
  })
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Bottom of a liquid at height h above the flask base: radius of the cone there. */
const flaskR = (h: number) => FL.R - ((FL.R - FL.neck) * Math.min(h, FL.body)) / FL.body
/** 130 cm³ fills the cone part; we map volumes with a frustum table. */
const LEVELS: [number, number][] = (() => {
  const out: [number, number][] = []
  let v = 0
  const n = 200
  const dh = FL.body / n
  for (let i = 0; i <= n; i++) {
    const h = i * dh
    out.push([v, h])
    const r = flaskR(h + dh / 2) - 0.012
    v += Math.PI * r * r * dh
  }
  const scale = 130 / out[out.length - 1][0]
  return out.map(([vv, h]) => [vv * scale, h])
})()
function levelFor(cm3: number) {
  if (cm3 <= 0) return 0
  for (let i = 1; i < LEVELS.length; i++) {
    if (LEVELS[i][0] >= cm3) {
      const [v0, h0] = LEVELS[i - 1]
      const [v1, h1] = LEVELS[i]
      return h0 + ((cm3 - v0) / (v1 - v0)) * (h1 - h0)
    }
  }
  return FL.body
}

/* =====================================================================
   The hand: where the flask floats while carried
   ===================================================================== */

const HAND_Y = 1.5
const hand = new THREE.Vector3(1, HAND_Y, 1)
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HAND_Y)
const hit = new THREE.Vector3()

function HandTracker() {
  useFrame(({ camera, pointer, raycaster }) => {
    raycaster.setFromCamera(pointer, camera)
    if (raycaster.ray.intersectPlane(plane, hit)) {
      hit.x = THREE.MathUtils.clamp(hit.x, -4.4, 4.4)
      hit.z = THREE.MathUtils.clamp(hit.z, -2.3, 2.4)
      hand.lerp(hit, 0.5)
    }
  })
  return null
}

function HeldFlask() {
  const held = useRate((s) => s.held)
  const g = useRef<THREE.Group>(null)
  useNoRaycast(g)
  useFrame(() => {
    if (g.current) g.current.position.copy(hand)
  })
  if (held !== 'flask') return null
  return (
    <group ref={g}>
      <group position={[0, -0.75, 0]}>
        <FlaskModel />
      </group>
    </group>
  )
}

/* =====================================================================
   Conical flask, thermometer and the X
   ===================================================================== */

function FlaskModel() {
  const thio = useRate((s) => s.flask.thio)
  const water = useRate((s) => s.flask.water)
  const acid = useRate((s) => s.flask.acid)
  const cloud = useRate((s) => s.flask.cloud)
  const dirty = useRate((s) => s.flask.dirty)
  const tempC = useRate((s) => s.flask.tempC)
  const vol = thio + water + (acid ? 5 : 0)

  const glassGeo = useMemo(() => {
    const pts: [number, number][] = [
      [0, 0],
      [FL.R, 0],
      [FL.R + 0.02, 0.04],
      [FL.R, 0.1],
      [FL.neck + 0.01, FL.body],
      [FL.neck, FL.top - 0.02],
      [FL.neck + 0.03, FL.top],
    ]
    return new THREE.LatheGeometry(
      pts.map(([x, y]) => new THREE.Vector2(x, y)),
      48,
    )
  }, [])
  const level = Math.round(levelFor(vol) * 300) / 300
  const liquidGeo = useMemo(() => {
    if (level <= 0.005) return null
    const y0 = 0.012
    const pts: [number, number][] = [
      [0, y0],
      [FL.R - 0.015, y0],
      [flaskR(Math.max(level, 0.02)) - 0.014, Math.max(level, 0.02)],
      [0, Math.max(level, 0.02)],
    ]
    return new THREE.LatheGeometry(
      pts.map(([x, y]) => new THREE.Vector2(x, y)),
      48,
    )
  }, [level])
  const c = Math.min(1, cloud)
  const colour = mix('#eef6fb', '#efdf96', c)
  // the thermometer's red column
  const col = 0.12 + Math.min(1, Math.max(0, (tempC - 20) / 60)) * 0.75
  return (
    <group>
      {liquidGeo && (
        <mesh geometry={liquidGeo} renderOrder={2}>
          <meshStandardMaterial color={colour} transparent opacity={0.3 + 0.62 * c} roughness={0.3} depthWrite={false} />
        </mesh>
      )}
      {/* a faint yellow ring of old sulphur in a flask that wasn't rinsed */}
      {dirty && (
        <mesh position={[0, 0.035, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={3}>
          <torusGeometry args={[FL.R - 0.04, 0.02, 8, 48]} />
          <meshStandardMaterial color="#e2cf74" transparent opacity={0.8} />
        </mesh>
      )}
      <mesh geometry={glassGeo} renderOrder={4} castShadow>
        {glass(0.22)}
      </mesh>
      {/* thermometer standing in the flask */}
      <group position={[0.06, 0, 0.02]} rotation={[0, 0, -0.06]}>
        <mesh position={[0, 0.62, 0]} renderOrder={5}>
          <cylinderGeometry args={[0.018, 0.018, 1.16, 12]} />
          {glass(0.5)}
        </mesh>
        <mesh position={[0, 0.06, 0]}>
          <sphereGeometry args={[0.03, 12, 10]} />
          <meshStandardMaterial color="#d8343f" />
        </mesh>
        <mesh position={[0, 0.06 + col / 2, 0]}>
          <cylinderGeometry args={[0.007, 0.007, col, 8]} />
          <meshStandardMaterial color="#d8343f" />
        </mesh>
      </group>
    </group>
  )
}

function xTexture() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const g = c.getContext('2d')!
  g.clearRect(0, 0, 256, 256)
  g.strokeStyle = '#111318'
  g.lineWidth = 30
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(52, 52)
  g.lineTo(204, 204)
  g.moveTo(204, 52)
  g.lineTo(52, 204)
  g.stroke()
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** White paper with a black X: click it to put the flask down on it. */
function XPaper() {
  const t = useT()
  const held = useRate((s) => s.held)
  const place = useRate((s) => s.placeFlask)
  const spot = useRate((s) => s.flask.spot)
  const it = useInteractive(held === 'flask', () => place('paper'))
  const tex = useMemo(xTexture, [])
  const xMat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => {
    const s = useRate.getState()
    const m = xMat.current
    if (!m) return
    // the X fades as the sulphur forms; seen from the side it seems to vanish sooner
    const k = s.flask.spot === 'paper' ? s.flask.cloud / (s.viewTop ? 1 : SIDE_FACTOR) : 0
    m.opacity = 1 - THREE.MathUtils.smoothstep(k, 0.35, 1.0)
  })
  const { x, z } = RR.paper
  return (
    <group>
      <group {...it.props}>
        <mesh position={[x, 0.003, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[1.15, 1.15]} />
          <meshStandardMaterial color="#fbfaf6" roughness={0.95} />
        </mesh>
        <mesh position={[x, 0.006, z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
          <planeGeometry args={[0.5, 0.5]} />
          <meshBasicMaterial ref={xMat} map={tex} transparent depthWrite={false} />
        </mesh>
        <HitBox args={[1.15, 0.1, 1.15]} position={[x, 0.05, z]} />
      </group>
      <HoverRing show={it.hover && spot === 'hand'} x={x} z={z} r={0.62} label={t('rr.hand.putOnPaper')} labelY={1.25} />
    </group>
  )
}

/** The flask where it stands (on the paper or the hot plate). Click: pick it up, or swirl it during a run. */
function BenchFlask() {
  const t = useT()
  const spot = useRate((s) => s.flask.spot)
  const timing = useRate((s) => {
    const r = s.runs.find((x) => x.id === s.runId)
    return !!r && r.recorded == null
  })
  const click = useRate((s) => s.clickFlask)
  const it = useInteractive(spot !== 'hand', click)
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    const s = useRate.getState()
    if (!g.current) return
    // swirling: the flask moves in small circles for a moment
    const a = (Date.now() - s.swirlAt) / 1000
    const k = a < 1.4 ? Math.sin((a / 1.4) * Math.PI) * 0.06 : 0
    g.current.position.x = Math.cos(a * 14) * k
    g.current.position.z = Math.sin(a * 14) * k
  })
  if (spot === 'hand') return null
  const p = spot === 'plate' ? { ...RR.plate, y: PLATE_TOP } : { ...RR.paper, y: 0.006 }
  return (
    <group>
      <group position={[p.x, p.y, p.z]} {...it.props}>
        <group ref={g}>
          <FlaskModel />
        </group>
        <HitBox args={[0.9, 1.0, 0.9]} position={[0, 0.48, 0]} />
      </group>
      <HoverRing
        show={it.hover}
        x={p.x}
        z={p.z}
        r={0.55}
        label={timing ? t('rr.hand.swirl') : t('rr.hand.takeFlask')}
        labelY={p.y + 1.15}
      />
    </group>
  )
}

/** Thermometer reading next to the flask (and the volume in it). */
function FlaskTag() {
  const spot = useRate((s) => s.flask.spot)
  const tempC = useRate((s) => Math.round(s.flask.tempC * 10) / 10)
  const vol = useRate((s) => s.flask.thio + s.flask.water)
  const p = spot === 'plate' ? { ...RR.plate, y: PLATE_TOP } : { ...RR.paper, y: 0.006 }
  return (
    <group visible={spot !== 'hand'}>
      <LateTag position={[p.x + 0.55, p.y + 1.3, p.z]}>
        <span className={tempC > 30 ? 'text-[#b0283a]' : ''}>
          {spot === 'hand' ? '' : `${tempC.toFixed(1)} °C`}
        </span>
        {vol > 0 && spot !== 'hand' && <span className="ml-1 text-ink-soft">· {vol} cm³</span>}
      </LateTag>
    </group>
  )
}

/* =====================================================================
   Measuring cylinder and bottles
   ===================================================================== */

function scaleTexture() {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 512
  const g = c.getContext('2d')!
  g.clearRect(0, 0, 128, 512)
  g.strokeStyle = '#1f2547'
  g.fillStyle = '#1f2547'
  g.font = 'bold 30px sans-serif'
  g.textBaseline = 'middle'
  const yFor = (v: number) => 512 - (v / CYL_CAP) * 500 - 6
  for (let v = 0; v <= CYL_CAP; v += 1) {
    const major = v % 10 === 0
    const mid = v % 5 === 0
    g.lineWidth = major ? 4 : 2
    g.beginPath()
    g.moveTo(0, yFor(v))
    g.lineTo(major ? 58 : mid ? 42 : 24, yFor(v))
    g.stroke()
    if (major && v > 0) g.fillText(String(v), 66, yFor(v))
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

const cylY = (v: number) => CY.zero + (Math.min(v, CYL_CAP) / CYL_CAP) * (CY.full - CY.zero)

function Cylinder() {
  const t = useT()
  const thio = useRate((s) => s.cyl.thio)
  const water = useRate((s) => s.cyl.water)
  const click = useRate((s) => s.clickCylinder)
  const it = useInteractive(true, click)
  const tex = useMemo(scaleTexture, [])
  const v = thio + water
  const { x, z } = RR.cyl
  const h = cylY(v) - CY.base
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        {/* foot */}
        <mesh position={[0, 0.02, 0]} castShadow>
          <cylinderGeometry args={[0.2, 0.22, 0.04, 6]} />
          {glass(0.45)}
        </mesh>
        <mesh position={[0, CY.top / 2, 0]} renderOrder={4}>
          <cylinderGeometry args={[CY.r, CY.r, CY.top, 24, 1, true]} />
          {glass(0.3)}
        </mesh>
        {v > 0 && (
          <mesh position={[0, CY.base + h / 2, 0]} renderOrder={2}>
            <cylinderGeometry args={[CY.r - 0.008, CY.r - 0.008, h, 24]} />
            <meshPhysicalMaterial color="#a9cfe8" transparent opacity={0.75} depthWrite={false} />
          </mesh>
        )}
        <mesh position={[0, (CY.zero + CY.full) / 2 + 0.01, CY.r + 0.003]} renderOrder={5}>
          <planeGeometry args={[0.13, (CY.full - CY.zero) * (512 / 500)]} />
          <meshBasicMaterial map={tex} transparent depthWrite={false} />
        </mesh>
        <HitBox args={[0.42, 1.3, 0.42]} position={[0, 0.65, 0]} />
      </group>
      {v > 0 && (
        <LateTag position={[x, CY.top + 0.35, z]}>
          {thio > 0 && `${t('rr.thioShort')} ${fmt(thio)}`}
          {thio > 0 && water > 0 && ' + '}
          {water > 0 && `${t('rr.waterShort')} ${fmt(water)}`}
          {thio > 0 && water > 0 && ` = ${fmt(v)}`} cm³
        </LateTag>
      )}
      <HoverRing show={it.hover} x={x} z={z} r={0.3} label={v > 0 ? t('rr.hand.pourCyl') : t('rr.hand.cylEmpty')} labelY={CY.top + 0.62} />
      <PouringBottle />
    </group>
  )
}

/** While a bottle is pressed: it tips over the measuring cylinder and a thin stream runs in. */
function PouringBottle() {
  const pouring = useRate((s) => s.pouring)
  const stream = useRef<THREE.Mesh>(null)
  const MOUTH = { x: RR.cyl.x - 0.05, y: CY.top + 0.12 }
  useFrame(({ clock }) => {
    const m = stream.current
    if (!m) return
    const c = useRate.getState().cyl
    const bottom = cylY(c.thio + c.water)
    const len = Math.max(0.01, MOUTH.y - bottom)
    m.scale.set(1 + Math.sin(clock.elapsedTime * 40) * 0.08, len, 1)
    m.position.y = bottom + len / 2
  })
  if (!pouring) return null
  const th = -2.0
  const ox = MOUTH.x + 0.65 * Math.sin(th)
  const oy = MOUTH.y - 0.65 * Math.cos(th)
  return (
    <group>
      <group position={[ox, oy, RR.cyl.z]} rotation={[0, 0, th]}>
        <mesh position={[0, 0.3, 0]} renderOrder={3}>
          <cylinderGeometry args={[0.18, 0.18, 0.6, 24, 1, true]} />
          {glass(0.3)}
        </mesh>
        <mesh position={[0, 0.44, 0]} renderOrder={1}>
          <cylinderGeometry args={[0.16, 0.16, 0.26, 24]} />
          <meshPhysicalMaterial color={BOTTLE_COLOUR[pouring]} transparent opacity={0.65} depthWrite={false} />
        </mesh>
      </group>
      <mesh ref={stream} position={[MOUTH.x, 0.6, RR.cyl.z]} renderOrder={2} raycast={() => null}>
        <cylinderGeometry args={[0.016, 0.012, 1, 10]} />
        <meshPhysicalMaterial color="#cfe6f5" transparent opacity={0.75} depthWrite={false} />
      </mesh>
    </group>
  )
}

function Bottle({ l }: { l: Liquid }) {
  const t = useT()
  const pouring = useRate((s) => s.pouring)
  const controls = useThree((st) => st.controls) as OrbitControlsImpl | null
  const it = useInteractive(true)
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (controls) controls.enabled = false
    useRate.getState().startPour(l)
    const up = () => {
      useRate.getState().stopPour()
      if (controls) controls.enabled = true
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  const tex = useMemo(
    () =>
      l === 'thio'
        ? textTexture(['Na₂S₂O₃', '0.20 mol dm⁻³'], { stripe: '#c98b2b', size: 44 })
        : textTexture([t('rr.waterLabel'), 'H₂O'], { stripe: '#2f86d6', size: 40 }),
    [l, t],
  )
  const p = RR[l]
  return (
    <group>
      <group {...it.props} onPointerDown={onDown} position={[p.x, 0, p.z]} visible={pouring !== l}>
        <mesh position={[0, 0.34, 0]} renderOrder={3}>
          <cylinderGeometry args={[0.22, 0.22, 0.68, 24, 1, true]} />
          {glass(0.3)}
        </mesh>
        <mesh position={[0, 0.27, 0]} renderOrder={1}>
          <cylinderGeometry args={[0.2, 0.2, 0.5, 24]} />
          <meshPhysicalMaterial color={BOTTLE_COLOUR[l]} transparent opacity={0.65} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.74, 0]}>
          <cylinderGeometry args={[0.1, 0.12, 0.12, 18]} />
          <meshStandardMaterial color={l === 'thio' ? '#1e1f26' : '#2f6fb8'} />
        </mesh>
        <mesh position={[0, 0.36, 0.221]}>
          <planeGeometry args={[0.36, 0.225]} />
          <meshStandardMaterial map={tex} roughness={0.7} />
        </mesh>
        <HitBox args={[0.5, 0.82, 0.5]} position={[0, 0.41, 0]} />
      </group>
      <HoverRing show={it.hover} x={p.x} z={p.z} r={0.33} label={t(`rr.hand.pour.${l}`)} labelY={1.15} />
    </group>
  )
}

/** 10 cm³ measuring cylinder holding 5 cm³ of 1.0 mol dm⁻³ sulphuric acid. Click: pour it into the flask. */
function AcidCylinder() {
  const t = useT()
  const click = useRate((s) => s.clickAcid)
  const pourAt = useRate((s) => s.acidPourAt)
  const it = useInteractive(true, click)
  const [, force] = useState(0)
  const pouredRecently = Date.now() - pourAt < 1600
  useEffect(() => {
    if (!pouredRecently) return
    const tm = window.setTimeout(() => force((n) => n + 1), 1700)
    return () => window.clearTimeout(tm)
  }, [pouredRecently, pourAt])
  const tex = useMemo(() => textTexture(['H₂SO₄', '1.0 M · 5 cm³'], { stripe: '#c2364d', size: 44 }), [])
  const { x, z } = RR.acid
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.015, 0]}>
          <cylinderGeometry args={[0.13, 0.14, 0.03, 6]} />
          {glass(0.45)}
        </mesh>
        <mesh position={[0, 0.33, 0]} renderOrder={4}>
          <cylinderGeometry args={[0.055, 0.055, 0.62, 18, 1, true]} />
          {glass(0.32)}
        </mesh>
        {!pouredRecently && (
          <mesh position={[0, 0.2, 0]} renderOrder={2}>
            <cylinderGeometry args={[0.048, 0.048, 0.3, 18]} />
            <meshPhysicalMaterial color="#f3dfe4" transparent opacity={0.7} depthWrite={false} />
          </mesh>
        )}
        <mesh position={[0.17, 0.14, 0.05]} rotation={[-0.35, -0.4, 0]}>
          <planeGeometry args={[0.3, 0.19]} />
          <meshStandardMaterial map={tex} roughness={0.7} />
        </mesh>
        <HitBox args={[0.42, 0.7, 0.42]} position={[0.05, 0.35, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.26} label={t('rr.hand.addAcid')} labelY={0.95} />
    </group>
  )
}

/* =====================================================================
   Hot plate, stopwatch, sink, wash bottle, goggles, notebook
   ===================================================================== */

function HotPlate() {
  const t = useT()
  const on = useRate((s) => s.plateOn)
  const held = useRate((s) => s.held)
  const spot = useRate((s) => s.flask.spot)
  const toggle = useRate((s) => s.togglePlate)
  const place = useRate((s) => s.placeFlask)
  const top = useInteractive(held === 'flask', () => place('plate'))
  const knob = useInteractive(true, toggle)
  const glow = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(({ clock }) => {
    if (glow.current) glow.current.emissiveIntensity = on ? 0.55 + Math.sin(clock.elapsedTime * 3) * 0.1 : 0
  })
  const { x, z } = RR.plate
  return (
    <group>
      <group position={[x, 0, z]}>
        <group {...top.props}>
          <mesh position={[0, 0.12, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.0, 0.24, 1.0]} />
            <meshStandardMaterial color="#f3f1ec" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.245, 0]}>
            <cylinderGeometry args={[0.4, 0.4, 0.012, 40]} />
            <meshStandardMaterial ref={glow} color={on ? '#b8442f' : '#3a3d48'} emissive="#ff5a2a" emissiveIntensity={0} roughness={0.5} />
          </mesh>
          <HitBox args={[1.0, 0.3, 1.0]} position={[0, 0.15, 0]} />
        </group>
        <group {...knob.props}>
          <mesh position={[0.3, 0.12, 0.52]} rotation={[Math.PI / 2, on ? 1.2 : 0, 0]}>
            <cylinderGeometry args={[0.075, 0.075, 0.05, 20]} />
            <meshStandardMaterial color="#1f2547" />
          </mesh>
          <mesh position={[-0.25, 0.14, 0.505]}>
            <sphereGeometry args={[0.03, 12, 10]} />
            <meshStandardMaterial color={on ? '#ff4a2a' : '#5a5f70'} emissive={on ? '#ff4a2a' : '#000000'} emissiveIntensity={on ? 0.8 : 0} />
          </mesh>
          <HitBox args={[0.32, 0.26, 0.2]} position={[0.3, 0.12, 0.56]} />
        </group>
      </group>
      <HoverRing show={top.hover && spot === 'hand'} x={x} z={z} r={0.6} label={t('rr.hand.putOnPlate')} labelY={1.0} />
      <HoverRing show={knob.hover} x={x + 0.3} z={z + 0.55} r={0.16} label={on ? t('rr.hand.plateOff') : t('rr.hand.plateOn')} labelY={0.6} />
    </group>
  )
}

function Stopwatch() {
  const t = useT()
  const click = useRate((s) => s.clickWatch)
  const it = useInteractive(true, click)
  const [, frame] = useState(0)
  useFrame(() => {
    if (useRate.getState().watch.running) frame((n) => (n + 1) % 1000)
  })
  const s = useRate.getState()
  const reading = watchReading(s)
  const running = s.watch.running
  const { x, z } = RR.watch
  return (
    <group>
      <group {...it.props} position={[x, 0, z]} rotation={[0, -0.35, 0]}>
        <mesh position={[0, 0.05, 0]} castShadow>
          <cylinderGeometry args={[0.24, 0.24, 0.1, 32]} />
          <meshStandardMaterial color="#d8343f" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.102, 0]}>
          <cylinderGeometry args={[0.19, 0.19, 0.008, 32]} />
          <meshStandardMaterial color="#c9d8c4" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.06, -0.27]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.07, 14]} />
          <meshStandardMaterial color={running ? '#1f8a5b' : '#9aa0b4'} />
        </mesh>
        <HitBox args={[0.6, 0.25, 0.7]} position={[0, 0.1, -0.03]} />
      </group>
      <LateTag position={[x, 0.55, z]}>
        <span className={`font-mono text-sm ${running ? 'text-[#1f8a5b]' : ''}`}>⏱ {reading.toFixed(1)} s</span>
      </LateTag>
      <HoverRing
        show={it.hover}
        x={x}
        z={z}
        r={0.34}
        label={running ? t('rr.hand.watchStop') : reading > 0 ? t('rr.hand.watchReset') : t('rr.hand.watchStart')}
        labelY={0.85}
      />
    </group>
  )
}

function Sink() {
  const t = useT()
  const held = useRate((s) => s.held)
  const click = useRate((s) => s.clickSink)
  const it = useInteractive(held === 'flask', click)
  const { x, z } = RR.sink
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.17, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.05, 0.34, 0.9]} />
          <meshStandardMaterial color="#b9bec8" roughness={0.35} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.341, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.88, 0.72]} />
          <meshStandardMaterial color="#6d7380" roughness={0.3} metalness={0.5} />
        </mesh>
        <mesh position={[0, 0.344, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.05, 20]} />
          <meshStandardMaterial color="#2a2d35" />
        </mesh>
        {/* tap */}
        <mesh position={[0, 0.62, -0.38]}>
          <cylinderGeometry args={[0.03, 0.03, 0.56, 12]} />
          <meshStandardMaterial color="#c9ccd2" metalness={0.7} roughness={0.25} />
        </mesh>
        <mesh position={[0, 0.88, -0.25]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.26, 12]} />
          <meshStandardMaterial color="#c9ccd2" metalness={0.7} roughness={0.25} />
        </mesh>
        <HitBox args={[1.05, 0.5, 0.9]} position={[0, 0.25, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.6} label={t('rr.hand.sink')} labelY={1.2} />
    </group>
  )
}

function WashBottle() {
  const t = useT()
  const click = useRate((s) => s.clickWash)
  const it = useInteractive(true, click)
  const { x, z } = RR.wash
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.3, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.18, 0.6, 24]} />
          <meshStandardMaterial color="#f4f6f8" roughness={0.6} transparent opacity={0.92} />
        </mesh>
        <mesh position={[0, 0.64, 0]}>
          <cylinderGeometry args={[0.07, 0.1, 0.08, 18]} />
          <meshStandardMaterial color="#2f86d6" />
        </mesh>
        <mesh position={[0.08, 0.76, 0]} rotation={[0, 0, -1.0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.3, 8]} />
          <meshStandardMaterial color="#f4f6f8" />
        </mesh>
        <HitBox args={[0.45, 0.85, 0.45]} position={[0, 0.42, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.28} label={t('rr.hand.wash')} labelY={1.1} />
    </group>
  )
}

function BenchGoggles() {
  const t = useT()
  const on = useRate((s) => s.goggles)
  const toggle = useRate((s) => s.toggleGoggles)
  const it = useInteractive(!on, toggle)
  if (on) return null
  return (
    <group>
      <group {...it.props}>
        <Goggles position={[RR.goggles.x, 0, RR.goggles.z]} />
        <HitBox args={[0.8, 0.4, 0.6]} position={[RR.goggles.x, 0.18, RR.goggles.z]} />
      </group>
      <HoverRing show={it.hover} x={RR.goggles.x} z={RR.goggles.z} r={0.5} label={t('ak.hand.goggles')} labelY={0.7} />
    </group>
  )
}

function BenchNotebook() {
  const t = useT()
  const runs = useRate((s) => s.runs.filter((r) => r.recorded != null).length)
  const missions = useRate((s) => Object.values(s.missions).filter(Boolean).length)
  const toggle = useRate((s) => s.togglePanel)
  const cover = useMemo(
    () => textTexture([t('sl.notebook'), `${missions} / 2 · ${runs} ${t('rr.runs').toLowerCase()}`], { bg: '#24408e', fg: '#fffdf8', w: 256, h: 192, size: 40 }),
    [t, runs, missions],
  )
  const it = useInteractive(true, () => toggle(true, 'results'))
  const { x, z } = RR.notebook
  return (
    <group>
      <group {...it.props} position={[x, 0, z]} rotation={[0, -0.2, 0]}>
        <mesh position={[0, 0.035, 0]} castShadow>
          <boxGeometry args={[0.82, 0.06, 0.62]} />
          <meshStandardMaterial color="#fbf8f0" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.07, 0]}>
          <boxGeometry args={[0.86, 0.015, 0.66]} />
          <meshStandardMaterial color="#24408e" roughness={0.7} />
        </mesh>
        <mesh position={[0.02, 0.079, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.62, 0.46]} />
          <meshBasicMaterial map={cover} />
        </mesh>
        <mesh position={[-0.42, 0.04, 0]}>
          <boxGeometry args={[0.04, 0.08, 0.66]} />
          <meshStandardMaterial color="#1a2f6b" roughness={0.7} />
        </mesh>
        <HitBox args={[1.0, 0.25, 0.8]} position={[0.05, 0.1, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.55} label={t('el.hand.notebook')} labelY={0.55} />
    </group>
  )
}

function Ticker() {
  const tick = useRate((s) => s.tick)
  useFrame((_, dt) => tick(Math.min(dt, 0.1)))
  return null
}

/** Tells the store whether the camera is looking down at the X from above. */
function TopViewProbe({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { camera } = useThree()
  const d = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const c = controls.current
    if (!c) return
    d.copy(camera.position).sub(c.target)
    const angle = Math.acos(THREE.MathUtils.clamp(d.y / d.length(), -1, 1))
    const near = Math.hypot(c.target.x - RR.paper.x, c.target.z - RR.paper.z) < 1.0
    useRate.getState().setViewTop(angle < 0.5 && near)
  })
  return null
}

/* =====================================================================
   Camera
   ===================================================================== */

function baseView(view: RrView) {
  switch (view) {
    case 'flask':
      return { pos: new THREE.Vector3(0.3, 1.35, 2.85), look: new THREE.Vector3(0, 0.45, 0.3) }
    case 'top':
      return { pos: new THREE.Vector3(0, 3.1, 0.3 + 0.55), look: new THREE.Vector3(0, 0.05, 0.3) }
    default:
      return { pos: new THREE.Vector3(0.1, 3.6, 6.9), look: new THREE.Vector3(-0.1, 0.5, 0.3) }
  }
}

function viewTarget(view: RrView, aspect = 1.6) {
  const base = baseView(view)
  const k = THREE.MathUtils.clamp((view === 'overview' ? 1.45 : 1.15) / aspect, 1, view === 'overview' ? 2.4 : 1.7)
  if (k === 1) return base
  return { pos: base.look.clone().add(base.pos.clone().sub(base.look).multiplyScalar(k)), look: base.look }
}

function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const view = useRate((s) => s.view)
  const setView = useRate((s) => s.setView)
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
    if (camera.position.distanceTo(pos) < 0.02 && controls.current.target.distanceTo(look) < 0.02) flying.current = false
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
  const tx = THREE.MathUtils.clamp(c.target.x + dx, -4, 4)
  const real = tx - c.target.x
  c.target.x += real
  c.object.position.x += real
  c.update()
}

function ZoomPanHandler({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { camera } = useThree()
  const zoomReq = useRate((s) => s.zoomRequest)
  const panReq = useRate((s) => s.panRequest)
  useEffect(() => {
    const c = controls.current
    if (!c || zoomReq.id === 0) return
    const offset = camera.position.clone().sub(c.target)
    const dist = THREE.MathUtils.clamp(offset.length() * zoomReq.factor, c.minDistance, c.maxDistance)
    camera.position.copy(c.target).add(offset.setLength(dist))
    c.update()
    useRate.getState().setView('free')
  }, [zoomReq, camera, controls])
  useEffect(() => {
    const c = controls.current
    if (!c || panReq.id === 0) return
    slideX(c, panReq.dx)
    useRate.getState().setView('free')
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

/** Test helper (automated checks only). */
function ScreenProbe() {
  const { camera, gl } = useThree()
  useEffect(() => {
    const w = window as unknown as {
      __rrScreen?: (x: number, y: number, z: number) => [number, number]
      __rrTest?: boolean
      __rrStore?: typeof useRate
    }
    if (w.__rrTest) w.__rrStore = useRate
    w.__rrScreen = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera)
      const r = gl.domElement.getBoundingClientRect()
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]
    }
    return () => {
      delete w.__rrScreen
    }
  }, [camera, gl])
  return null
}

const LABELS: { key: string; pos: [number, number, number] }[] = [
  { key: 'rr.part.flask', pos: [RR.paper.x - 0.7, 1.1, RR.paper.z] },
  { key: 'rr.part.paper', pos: [RR.paper.x, 0.15, RR.paper.z + 0.75] },
  { key: 'rr.part.cyl', pos: [RR.cyl.x - 0.35, 1.45, RR.cyl.z] },
  { key: 'rr.part.thio', pos: [RR.thio.x, 1.05, RR.thio.z] },
  { key: 'rr.part.water', pos: [RR.water.x, 1.05, RR.water.z] },
  { key: 'rr.part.acid', pos: [RR.acid.x, 0.85, RR.acid.z] },
  { key: 'rr.part.plate', pos: [RR.plate.x, 0.75, RR.plate.z] },
  { key: 'rr.part.watch', pos: [RR.watch.x - 0.55, 0.4, RR.watch.z] },
  { key: 'rr.part.sink', pos: [RR.sink.x, 1.1, RR.sink.z] },
  { key: 'rr.part.wash', pos: [RR.wash.x, 1.0, RR.wash.z] },
  { key: 'sl.notebook', pos: [RR.notebook.x, 0.4, RR.notebook.z] },
]

function Labels() {
  const t = useT()
  const show = useRate((s) => s.showLabels)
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

export default function RateScene() {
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
      slideX(c, (step + stepX) * 0.004)
      useRate.getState().setView('free')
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
      <Canvas
        shadows="percentage"
        dpr={[1, 1.75]}
        camera={{ position: start.pos.toArray(), fov: 40, near: 0.05, far: 100 }}
        gl={{ antialias: true }}
      >
        <color attach="background" args={['#f5f1ea']} />
        <fog attach="fog" args={['#f5f1ea', 26, 50]} />
        <ambientLight intensity={0.8} />
        <directionalLight position={[3, 8, 6]} intensity={1.4} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-6, 4, -4]} intensity={0.4} color="#ffe3ea" />

        <AlkaliBench />
        <XPaper />
        <BenchFlask />
        <FlaskTag />
        <Cylinder />
        <Bottle l="thio" />
        <Bottle l="water" />
        <AcidCylinder />
        <HotPlate />
        <Stopwatch />
        <Sink />
        <WashBottle />
        <BenchGoggles />
        <BenchNotebook />
        <HeldFlask />
        <HandTracker />
        <Ticker />
        <ContactShadows position={[0, 0.005, 0]} scale={11} blur={2.4} opacity={0.3} far={4} frames={1} />
        <Labels />

        <OrbitControls
          ref={controls}
          makeDefault
          enableDamping
          minDistance={0.8}
          maxDistance={26}
          minPolarAngle={0.12}
          maxPolarAngle={Math.PI / 2 - 0.04}
        />
        <CameraRig controls={controls} />
        <ZoomPanHandler controls={controls} />
        <InitTarget controls={controls} />
        <TopViewProbe controls={controls} />
        <ScreenProbe />
      </Canvas>
    </div>
  )
}
