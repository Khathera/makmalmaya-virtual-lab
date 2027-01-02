import { ContactShadows, OrbitControls, QuadraticBezierLine } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useT } from '../../i18n/useLang'
import { E0, METAL_COLOUR, METALS, SOLUTION, SOLUTION_COLOUR, type Metal } from '../../sim/cell'
import { unlockAudio } from '../../sim/sound'
import { circuitOk, drawing, emfOf, fanSpeed, ledLit, useCell, voltsOf, type ClView, type Lead, type Side } from '../../store/cell'
import { AlkaliBench, Goggles } from '../alkali/AlkaliApparatus'
import { HoverRing, LabLabel, useInteractive } from '../alkali/AlkaliInteract'
import { Tag } from '../lab/Apparatus'

/* =====================================================================
   Layout (scene units, bench top y = 0)
   ===================================================================== */

export const CL = {
  L: { x: -0.85, z: 0.35 },
  R: { x: 0.85, z: 0.35 },
  meter: { x: 0, z: -0.8 },
  rack: { x0: -3.55, dx: 0.36, z: -0.8 },
  sand: { x: -2.75, z: 1.15 },
  paper: { x: 1.5, z: 1.25 },
  kno3: { x: 2.35, z: 1.25 },
  fan: { x: 1.75, z: -0.85 },
  led: { x: 2.5, z: -0.85 },
  buzzer: { x: 3.2, z: -0.85 },
  spare: { x: -2.45, z: 0.3 },
  sink: { x: 3.55, z: 0.4 },
  goggles: { x: 3.45, z: 1.6 },
  notebook: { x: -1.2, z: 1.65 },
}
const BEAKER_R = 0.36
const BEAKER_H = 0.62
const LIQ_H = 0.46
const STRIP_H = 0.8
const STRIP_DZ = -0.12
const CLIP_Y = STRIP_H + 0.03

const DULL = new THREE.Color('#57504a')
const CLEAR = new THREE.Color('#e3eef6')

/** the voltmeter stands on a block so its display is easy to read over the beakers */
const METER_Y = 0.36
const METER_TOP = METER_Y + 0.64
const TERMINAL: Record<Lead, THREE.Vector3> = {
  red: new THREE.Vector3(CL.meter.x + 0.28, METER_TOP + 0.04, CL.meter.z + 0.12),
  black: new THREE.Vector3(CL.meter.x - 0.28, METER_TOP + 0.04, CL.meter.z + 0.12),
}
const REST: Record<Lead, THREE.Vector3> = {
  red: new THREE.Vector3(CL.meter.x + 0.42, 0.03, CL.meter.z + 0.62),
  black: new THREE.Vector3(CL.meter.x - 0.42, 0.03, CL.meter.z + 0.62),
}
const clipAt = (side: Side) => new THREE.Vector3(CL[side].x, CLIP_Y, CL[side].z + STRIP_DZ)
const midOf = (a: THREE.Vector3, b: THREE.Vector3, lift = 0.35) =>
  a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(0, lift, 0.12))
const bez = (a: THREE.Vector3, m: THREE.Vector3, b: THREE.Vector3, t: number, out: THREE.Vector3) => {
  const u = 1 - t
  return out.set(
    u * u * a.x + 2 * u * t * m.x + t * t * b.x,
    u * u * a.y + 2 * u * t * m.y + t * t * b.y,
    u * u * a.z + 2 * u * t * m.z + t * t * b.z,
  )
}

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

/** A label that is always on screen; mounts a moment after the canvas (labels mounted with it can get lost). */
/** an object's name: only shown when "Show labels" is on */
function NameTag(props: { position: [number, number, number]; children: React.ReactNode }) {
  const show = useCell((s) => s.showLabels)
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

function textTexture(lines: string[], { bg = '#fffdf8', fg = '#1f2547', stripe = '', w = 256, h = 160, size = 48, mono = false } = {}) {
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
  g.textBaseline = 'middle'
  lines.forEach((l, i) => {
    const fam = mono ? 'ui-monospace, Menlo, monospace' : '"Figtree Variable", Arial, sans-serif'
    g.font = `${i === 0 ? 'bold ' : ''}${i === 0 ? size : Math.round(size * 0.48)}px ${fam}`
    g.fillText(l, w / 2, (h / (lines.length + 1)) * (i + 1) + (stripe ? 8 : 0))
  })
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function useTexture(make: () => THREE.CanvasTexture, deps: unknown[]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tex = useMemo(make, deps)
  useEffect(() => () => tex.dispose(), [tex])
  return tex
}

/* =====================================================================
   The hand (things you carry float here)
   ===================================================================== */

const HAND_Y = 1.4
const hand = new THREE.Vector3(0, HAND_Y, 1.2)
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

/* =====================================================================
   Metal strips
   ===================================================================== */

function StripModel({ metal, clean, wear = 0 }: { metal: Metal; clean: boolean; wear?: number }) {
  const colour = useMemo(() => {
    const c = new THREE.Color(METAL_COLOUR[metal])
    if (!clean) c.lerp(DULL, 0.42)
    return c
  }, [metal, clean])
  // the negative strip dissolves: it gets thinner and pitted at the bottom
  const w = 0.11 * (1 - wear * 0.55)
  return (
    <group>
      <mesh position={[0, STRIP_H / 2, 0]} castShadow>
        <boxGeometry args={[w, STRIP_H, 0.014]} />
        <meshStandardMaterial color={colour} metalness={clean ? 0.35 : 0.05} roughness={clean ? 0.3 : 0.9} emissive={clean ? colour : '#000000'} emissiveIntensity={clean ? 0.12 : 0} />
      </mesh>
    </group>
  )
}

function Rack() {
  const t = useT()
  const held = useCell((s) => s.held)
  const sanded = useCell((s) => s.sanded)
  const usedL = useCell((s) => s.beakers.L?.metal)
  const usedR = useCell((s) => s.beakers.R?.metal)
  const used = [usedL, usedR]
  const click = useCell((s) => s.clickStrip)
  const { x0, dx, z } = CL.rack
  return (
    <group>
      <mesh position={[x0 + dx * 2, 0.05, z]} castShadow>
        <boxGeometry args={[dx * 5 + 0.1, 0.1, 0.3]} />
        <meshStandardMaterial color="#8a6a4a" roughness={0.8} />
      </mesh>
      {METALS.map((m, i) => (
        <RackStrip
          key={m}
          metal={m}
          x={x0 + i * dx}
          z={z}
          here={!(held?.kind === 'strip' && held.metal === m) && !used.includes(m)}
          clean={sanded[m]}
          onClick={() => click(m)}
          label={`${t('cl.hand.take')} ${t(`cl.metal.${m}`)}`}
        />
      ))}
    </group>
  )
}

function RackStrip({ metal, x, z, here, clean, onClick, label }: { metal: Metal; x: number; z: number; here: boolean; clean: boolean; onClick: () => void; label: string }) {
  const it = useInteractive(here, onClick)
  const tex = useTexture(() => textTexture([metal], { w: 128, h: 96, size: 56 }), [metal])
  return (
    <group>
      <group {...it.props} position={[x, 0.08, z]} visible={here}>
        <StripModel metal={metal} clean={clean} />
        <HitBox args={[0.3, 0.95, 0.3]} position={[0, 0.45, 0]} />
      </group>
      <mesh position={[x, 0.06, z + 0.16]} rotation={[-0.5, 0, 0]}>
        <planeGeometry args={[0.26, 0.19]} />
        <meshBasicMaterial map={tex} />
      </mesh>
      <HoverRing show={it.hover} x={x} z={z} r={0.18} label={label} labelY={1.15} />
    </group>
  )
}

function HeldThing() {
  const held = useCell((s) => s.held)
  const sanded = useCell((s) => s.sanded)
  const wet = useCell((s) => s.paperWet)
  const g = useRef<THREE.Group>(null)
  useNoRaycast(g)
  useFrame(() => {
    if (g.current) g.current.position.copy(hand)
  })
  if (!held || held.kind === 'lead') return null
  return (
    <group ref={g}>
      {held.kind === 'strip' && (
        <group position={[0, -0.55, 0]} rotation={[0, 0, 0.12]}>
          <StripModel metal={held.metal} clean={sanded[held.metal]} />
        </group>
      )}
      {held.kind === 'bridge' && (
        <mesh position={[0, -0.4, 0]} rotation={[0, 0.2, 0.08]}>
          <boxGeometry args={[0.7, 0.02, 0.1]} />
          <meshStandardMaterial color={wet ? '#c9d3de' : '#f6f3ec'} roughness={1} />
        </mesh>
      )}
    </group>
  )
}

/* =====================================================================
   The two half-cells and the salt bridge
   ===================================================================== */

function HalfCell({ side }: { side: Side }) {
  const t = useT()
  const b = useCell((s) => s.beakers[side])
  const held = useCell((s) => s.held)
  const click = useCell((s) => s.clickBeaker)
  const it = useInteractive(true, () => click(side))
  const { x, z } = CL[side]
  const colour = useMemo(() => {
    if (!b) return CLEAR
    const full = new THREE.Color(SOLUTION_COLOUR[b.metal])
    return CLEAR.clone().lerp(full, Math.min(1, b.conc))
  }, [b])
  const label =
    held?.kind === 'strip'
      ? b
        ? t('cl.n.beakerFull')
        : `${t('cl.hand.putIn')} ${SOLUTION[held.metal]}`
      : held?.kind === 'lead'
        ? b
          ? t(held.lead === 'red' ? 'cl.hand.clipRed' : 'cl.hand.clipBlack')
          : t('cl.n.noStrip')
        : held?.kind === 'bridge'
          ? t('cl.hand.layBridge')
          : b
            ? `${t(`cl.metal.${b.metal}`)} · ${SOLUTION[b.metal]}`
            : t('cl.part.beaker')
  return (
    <group>
      <group position={[x, 0, z]} {...it.props}>
        {b && (
          <mesh position={[0, LIQ_H / 2 + 0.01, 0]} renderOrder={1}>
            <cylinderGeometry args={[BEAKER_R - 0.02, BEAKER_R - 0.02, LIQ_H, 32]} />
            <meshPhysicalMaterial color={colour} transparent opacity={b.metal === 'Cu' ? 0.62 + 0.2 * Math.min(1, b.conc) : 0.55} depthWrite={false} />
          </mesh>
        )}
        <mesh position={[0, BEAKER_H / 2, 0]} renderOrder={3}>
          <cylinderGeometry args={[BEAKER_R, BEAKER_R, BEAKER_H, 32, 1, true]} />
          {glass(0.22)}
        </mesh>
        <mesh position={[0, 0.005, 0]}>
          <cylinderGeometry args={[BEAKER_R, BEAKER_R, 0.01, 32]} />
          {glass(0.3)}
        </mesh>
        {b && (
          <group position={[0, 0.03, STRIP_DZ]}>
            <StripModel metal={b.metal} clean={b.sanded} wear={b.wear} />
          </group>
        )}
        <HitBox args={[0.85, 1.0, 0.85]} position={[0, 0.48, 0]} />
      </group>
      {b && (
        <LateTag position={[x, -0.02, z + 0.62]}>
          {b.metal} | {SOLUTION[b.metal]}
        </LateTag>
      )}
      <HoverRing show={it.hover} x={x} z={z} r={0.48} label={label} labelY={1.35} />
    </group>
  )
}

const BRIDGE_PTS = [
  new THREE.Vector3(CL.L.x + 0.2, 0.28, CL.L.z + 0.1),
  new THREE.Vector3(CL.L.x + 0.26, 0.7, CL.L.z + 0.1),
  new THREE.Vector3(0, 0.78, CL.L.z + 0.1),
  new THREE.Vector3(CL.R.x - 0.26, 0.7, CL.R.z + 0.1),
  new THREE.Vector3(CL.R.x - 0.2, 0.28, CL.R.z + 0.1),
]

function SaltBridge() {
  const t = useT()
  const on = useCell((s) => s.bridgeOn)
  const wet = useCell((s) => s.paperWet)
  const held = useCell((s) => s.held)
  const click = useCell((s) => s.clickBridge)
  const geo = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(BRIDGE_PTS), 48, 0.035, 4, false), [])
  useEffect(() => () => geo.dispose(), [geo])
  const it = useInteractive(on || held?.kind === 'bridge', click)
  return (
    <group>
      <group {...it.props}>
        {on ? (
          <mesh geometry={geo} castShadow>
            <meshStandardMaterial color={wet ? '#c3cedb' : '#f6f3ec'} roughness={1} />
          </mesh>
        ) : (
          held?.kind === 'bridge' && (
            <mesh geometry={geo}>
              <meshBasicMaterial color="#c98b2b" transparent opacity={0.25} depthWrite={false} />
            </mesh>
          )
        )}
        <HitBox args={[1.2, 0.3, 0.3]} position={[0, 0.74, CL.L.z + 0.1]} />
      </group>
      <HoverRing
        show={it.hover}
        x={0}
        z={CL.L.z + 0.1}
        r={0.3}
        label={held?.kind === 'bridge' ? t('cl.hand.layBridge') : t('cl.hand.takeBridge')}
        labelY={1.35}
      />
    </group>
  )
}

/* =====================================================================
   Filter paper, potassium nitrate, sandpaper
   ===================================================================== */

function PaperPile() {
  const t = useT()
  const held = useCell((s) => s.held)
  const on = useCell((s) => s.bridgeOn)
  const click = useCell((s) => s.clickPaper)
  const it = useInteractive(!on, click)
  const { x, z } = CL.paper
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} position={[0, 0.012 + i * 0.012, i * 0.01]} rotation={[0, 0.1 * i, 0]} castShadow>
            <boxGeometry args={[0.62, 0.01, 0.12]} />
            <meshStandardMaterial color="#f6f3ec" roughness={1} />
          </mesh>
        ))}
        <HitBox args={[0.8, 0.25, 0.4]} position={[0, 0.08, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.42} label={held?.kind === 'bridge' ? t('cl.hand.paperBack') : t('cl.hand.paper')} labelY={0.75} />
    </group>
  )
}

function Kno3Dish() {
  const t = useT()
  const click = useCell((s) => s.clickKno3)
  const it = useInteractive(true, click)
  const { x, z } = CL.kno3
  const tex = useTexture(() => textTexture(['KNO₃', '1.0 mol dm⁻³'], { w: 192, h: 110, size: 44 }), [])
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.04, 0]}>
          <cylinderGeometry args={[0.32, 0.32, 0.08, 32, 1, true]} />
          {glass(0.35)}
        </mesh>
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.3, 0.3, 0.05, 32]} />
          <meshPhysicalMaterial color="#e6f1f8" transparent opacity={0.7} depthWrite={false} />
        </mesh>
        <HitBox args={[0.7, 0.25, 0.7]} position={[0, 0.1, 0]} />
      </group>
      <mesh position={[x, 0.02, z + 0.42]} rotation={[-Math.PI / 2 + 0.4, 0, 0]}>
        <planeGeometry args={[0.36, 0.2]} />
        <meshBasicMaterial map={tex} />
      </mesh>
      <HoverRing show={it.hover} x={x} z={z} r={0.4} label={t('cl.hand.soak')} labelY={0.7} />
    </group>
  )
}

function Sandpaper() {
  const t = useT()
  const click = useCell((s) => s.clickSandpaper)
  const it = useInteractive(true, click)
  const { x, z } = CL.sand
  return (
    <group>
      <group {...it.props} position={[x, 0, z]} rotation={[0, 0.2, 0]}>
        <mesh position={[0, 0.01, 0]} receiveShadow>
          <boxGeometry args={[0.7, 0.02, 0.48]} />
          <meshStandardMaterial color="#b0844f" roughness={1} />
        </mesh>
        <HitBox args={[0.8, 0.2, 0.6]} position={[0, 0.06, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.45} label={t('cl.hand.sand')} labelY={0.7} />
    </group>
  )
}

/* =====================================================================
   Voltmeter and its two wires
   ===================================================================== */

function Voltmeter() {
  const t = useT()
  const v = useCell((s) => Math.round(voltsOf(s) * 100) / 100)
  const on = useCell((s) => !!s.leads.red && !!s.leads.black)
  const tex = useTexture(
    () =>
      textTexture([on ? `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)} V` : '0.00 V'], {
        bg: '#13201a',
        fg: v < 0 ? '#ff6b6b' : '#7dff9a',
        w: 256,
        h: 96,
        size: 64,
        mono: true,
      }),
    [v, on],
  )
  const { x, z } = CL.meter
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, METER_Y / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.8, METER_Y, 0.42]} />
        <meshStandardMaterial color="#a07c55" roughness={0.85} />
      </mesh>
      <mesh position={[0, METER_Y + 0.32, 0]} castShadow>
        <boxGeometry args={[0.95, 0.64, 0.5]} />
        <meshStandardMaterial color="#f1c232" roughness={0.6} />
      </mesh>
      <mesh position={[0, METER_Y + 0.42, 0.251]}>
        <planeGeometry args={[0.7, 0.27]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <mesh position={[0, METER_Y + 0.2, 0.252]}>
        <planeGeometry args={[0.7, 0.04]} />
        <meshBasicMaterial color="#1f2547" />
      </mesh>
      {(['red', 'black'] as Lead[]).map((l) => (
        <mesh key={l} position={[TERMINAL[l].x - x, METER_TOP + 0.02, TERMINAL[l].z - z]}>
          <cylinderGeometry args={[0.045, 0.045, 0.05, 16]} />
          <meshStandardMaterial color={l === 'red' ? '#d8343f' : '#1d1f26'} />
        </mesh>
      ))}
      {<NameTag position={[0, METER_TOP + 0.35, 0]}>{t('cl.part.meter')}</NameTag>}
    </group>
  )
}

function LeadWire({ lead }: { lead: Lead }) {
  const t = useT()
  const side = useCell((s) => s.leads[lead])
  const isHeld = useCell((s) => s.held?.kind === 'lead' && s.held.lead === lead)
  const click = useCell((s) => s.clickLead)
  const it = useInteractive(!isHeld, () => click(lead))
  const line = useRef<React.ComponentRef<typeof QuadraticBezierLine>>(null)
  const clip = useRef<THREE.Group>(null)
  const a = TERMINAL[lead]
  const end = side ? clipAt(side) : REST[lead]
  useFrame(() => {
    if (!isHeld) return
    const e = hand.clone().add(new THREE.Vector3(0, -0.35, 0))
    line.current?.setPoints(a, e, midOf(a, e, 0.15))
    clip.current?.position.copy(e)
  })
  const colour = lead === 'red' ? '#d8343f' : '#23252d'
  const label = isHeld ? '' : side ? t('cl.hand.unclip') : t(lead === 'red' ? 'cl.hand.red' : 'cl.hand.black')
  return (
    <group>
      <QuadraticBezierLine key={`${side}-${isHeld}`} ref={line} start={a} end={end} mid={midOf(a, end, side ? 0.4 : 0.05)} color={colour} lineWidth={3.5} raycast={() => null} />
      <group ref={clip} position={end.toArray()} {...it.props}>
        <mesh>
          <boxGeometry args={[0.06, 0.05, 0.12]} />
          <meshStandardMaterial color={colour} />
        </mesh>
        <HitBox args={[0.28, 0.25, 0.3]} position={[0, 0, 0]} />
      </group>
      {/* the terminal is clickable too */}
      <group {...it.props}>
        <HitBox args={[0.16, 0.16, 0.18]} position={a.toArray() as [number, number, number]} />
      </group>
      <HoverRing show={it.hover} x={end.x} z={end.z} r={0.16} label={label} labelY={end.y + 0.45} />
    </group>
  )
}

/** Yellow dots: electrons running through the wires from the − strip to the + strip. */
function Electrons() {
  const N = 26
  const mesh = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const phase = useRef(0)
  useFrame((_, dt) => {
    const m = mesh.current
    if (!m) return
    const s = useCell.getState()
    const ok = circuitOk(s) && emfOf(s) > 0
    m.visible = ok
    if (!ok) return
    const { L, R } = s.beakers
    const negSide: Side = E0[L!.metal] < E0[R!.metal] ? 'L' : 'R'
    const posSide: Side = negSide === 'L' ? 'R' : 'L'
    // which wire goes to which strip
    const leadAt = (side: Side): Lead => (s.leads.red === side ? 'red' : 'black')
    const n0 = clipAt(negSide)
    const n1 = TERMINAL[leadAt(negSide)]
    const p0 = TERMINAL[leadAt(posSide)]
    const p1 = clipAt(posSide)
    phase.current += dt * (drawing(s) ? 0.28 : 0.05)
    for (let i = 0; i < N; i++) {
      const k = (i / N + phase.current) % 1
      // first half: up the wire from the − strip; middle: through the meter; last half: down to the + strip
      if (k < 0.45) bez(n0, midOf(n1, n0, 0.4), n1, k / 0.45, tmp)
      else if (k < 0.55) tmp.lerpVectors(n1, p0, (k - 0.45) / 0.1)
      else bez(p0, midOf(p0, p1, 0.4), p1, (k - 0.55) / 0.45, tmp)
      dummy.position.copy(tmp)
      dummy.scale.setScalar(0.028)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, N]} raycast={() => null} renderOrder={9}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshBasicMaterial color="#ffd23f" toneMapped={false} />
    </instancedMesh>
  )
}

/* =====================================================================
   Things the cell can power: fan, LED, buzzer, and a spare cell
   ===================================================================== */

const METER_SIDE = new THREE.Vector3(CL.meter.x + 0.48, METER_Y + 0.3, CL.meter.z)
function PowerCable({ to, on }: { to: { x: number; z: number }; on: boolean }) {
  if (!on) return null
  const end = new THREE.Vector3(to.x, 0.08, to.z)
  return <QuadraticBezierLine start={METER_SIDE} end={end} mid={midOf(METER_SIDE, end, 0.15)} color="#3a3f52" lineWidth={2} raycast={() => null} />
}

function Fan() {
  const t = useT()
  const on = useCell((s) => s.fan)
  const toggle = useCell((s) => s.toggleLoad)
  const it = useInteractive(true, () => toggle('fan'))
  const blades = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    const sp = fanSpeed(useCell.getState())
    if (blades.current) blades.current.rotation.z -= dt * sp * 22
  })
  const { x, z } = CL.fan
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.1, 0]} castShadow>
          <boxGeometry args={[0.34, 0.2, 0.3]} />
          <meshStandardMaterial color={on ? '#3b6fd8' : '#5a5f70'} />
        </mesh>
        <mesh position={[0, 0.32, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.26, 10]} />
          <meshStandardMaterial color="#9aa0ad" metalness={0.6} />
        </mesh>
        <group ref={blades} position={[0, 0.48, 0.05]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 0.05, 14]} />
            <meshStandardMaterial color="#1f2547" />
          </mesh>
          {[0, 1, 2].map((i) => (
            <mesh key={i} rotation={[0, 0, (i * Math.PI * 2) / 3]} position={[0, 0, 0.01]}>
              <boxGeometry args={[0.06, 0.34, 0.01]} />
              <meshStandardMaterial color="#ff8a3d" side={THREE.DoubleSide} />
            </mesh>
          ))}
        </group>
        <HitBox args={[0.5, 0.8, 0.45]} position={[0, 0.35, 0]} />
      </group>
      <PowerCable to={CL.fan} on={on} />
      <HoverRing show={it.hover} x={x} z={z} r={0.3} label={on ? t('cl.hand.fanOff') : t('cl.hand.fanOn')} labelY={0.95} />
    </group>
  )
}

function Led() {
  const t = useT()
  const on = useCell((s) => s.led)
  const lit = useCell((s) => ledLit(s))
  const toggle = useCell((s) => s.toggleLoad)
  const it = useInteractive(true, () => toggle('led'))
  const { x, z } = CL.led
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.05, 0]} castShadow>
          <boxGeometry args={[0.3, 0.1, 0.22]} />
          <meshStandardMaterial color={on ? '#3b6fd8' : '#5a5f70'} />
        </mesh>
        {[-0.03, 0.03].map((dx) => (
          <mesh key={dx} position={[dx, 0.2, 0]}>
            <cylinderGeometry args={[0.006, 0.006, 0.2, 6]} />
            <meshStandardMaterial color="#c9ccd2" metalness={0.8} />
          </mesh>
        ))}
        <mesh position={[0, 0.34, 0]}>
          <sphereGeometry args={[0.075, 20, 16]} />
          <meshStandardMaterial
            color={lit ? '#ff3b3b' : '#a83a3a'}
            emissive="#ff2020"
            emissiveIntensity={lit ? 3 : 0}
            transparent
            opacity={0.9}
            toneMapped={!lit}
          />
        </mesh>
        {lit && <pointLight position={[0, 0.4, 0.1]} color="#ff4040" intensity={1.6} distance={2.2} />}
        <HitBox args={[0.45, 0.6, 0.4]} position={[0, 0.25, 0]} />
      </group>
      <PowerCable to={CL.led} on={on} />
      <HoverRing show={it.hover} x={x} z={z} r={0.28} label={on ? t('cl.hand.ledOff') : t('cl.hand.ledOn')} labelY={0.85} />
    </group>
  )
}

function Buzzer() {
  const t = useT()
  const on = useCell((s) => s.buzzer)
  const toggle = useCell((s) => s.toggleLoad)
  const it = useInteractive(true, () => toggle('buzzer'))
  const ring = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const s = useCell.getState()
    const v = s.buzzer ? emfOf(s) : 0
    if (!ring.current) return
    ring.current.visible = v > 0.05
    const k = (clock.elapsedTime * (1 + v)) % 1
    ring.current.scale.setScalar(1 + k * 1.4)
    ;(ring.current.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - k)
  })
  const { x, z } = CL.buzzer
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.05, 0]} castShadow>
          <cylinderGeometry args={[0.15, 0.16, 0.1, 24]} />
          <meshStandardMaterial color={on ? '#1f2547' : '#2b2e38'} />
        </mesh>
        <mesh position={[0, 0.101, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.03, 16]} />
          <meshBasicMaterial color="#000" />
        </mesh>
        <HitBox args={[0.4, 0.3, 0.4]} position={[0, 0.1, 0]} />
      </group>
      <mesh ref={ring} position={[x, 0.11, z]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[0.16, 0.19, 32]} />
        <meshBasicMaterial color="#ffd23f" transparent opacity={0.5} depthWrite={false} />
      </mesh>
      <PowerCable to={CL.buzzer} on={on} />
      <HoverRing show={it.hover} x={x} z={z} r={0.25} label={on ? t('cl.hand.buzzerOff') : t('cl.hand.buzzerOn')} labelY={0.65} />
    </group>
  )
}

function SpareCell() {
  const t = useT()
  const series = useCell((s) => s.series)
  const L = useCell((s) => s.beakers.L?.metal ?? null)
  const R = useCell((s) => s.beakers.R?.metal ?? null)
  const toggle = useCell((s) => s.toggleSeries)
  const it = useInteractive(true, toggle)
  const { x, z } = CL.spare
  const mini = (m: Metal | null, dx: number) => (
    <group position={[dx, 0.04, 0]}>
      <mesh position={[0, 0.1, 0]} renderOrder={1}>
        <cylinderGeometry args={[0.12, 0.12, 0.2, 20]} />
        <meshPhysicalMaterial color={m ? SOLUTION_COLOUR[m] : '#e3eef6'} transparent opacity={0.6} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.15, 0]} renderOrder={3}>
        <cylinderGeometry args={[0.13, 0.13, 0.3, 20, 1, true]} />
        {glass(0.25)}
      </mesh>
      {m && (
        <mesh position={[0, 0.2, -0.03]}>
          <boxGeometry args={[0.05, 0.36, 0.01]} />
          <meshStandardMaterial color={METAL_COLOUR[m]} metalness={0.8} roughness={0.3} />
        </mesh>
      )}
    </group>
  )
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.02, 0]} receiveShadow>
          <boxGeometry args={[0.8, 0.04, 0.42]} />
          <meshStandardMaterial color={series ? '#3b6fd8' : '#c9b48f'} roughness={0.8} />
        </mesh>
        {mini(L, -0.2)}
        {mini(R, 0.2)}
        <mesh position={[0, 0.38, 0.06]} rotation={[0, 0, 0]}>
          <torusGeometry args={[0.16, 0.012, 6, 20, Math.PI]} />
          <meshStandardMaterial color="#c3cedb" />
        </mesh>
        <HitBox args={[0.9, 0.6, 0.5]} position={[0, 0.25, 0]} />
      </group>
      {series && (
        <QuadraticBezierLine
          start={new THREE.Vector3(x + 0.4, 0.06, z)}
          end={new THREE.Vector3(CL.meter.x - 0.48, METER_Y + 0.3, CL.meter.z)}
          mid={new THREE.Vector3(x + 1.0, 0.5, z - 0.3)}
          color="#3a3f52"
          lineWidth={2}
          raycast={() => null}
        />
      )}
      {series && <LateTag position={[x, 0.75, z]}>{t('cl.seriesTag')}</LateTag>}
      <HoverRing show={it.hover} x={x} z={z} r={0.46} label={series ? t('cl.hand.seriesOff') : t('cl.hand.seriesOn')} labelY={0.9} />
    </group>
  )
}

/* =====================================================================
   Sink, goggles, notebook
   ===================================================================== */

function Sink() {
  const t = useT()
  const click = useCell((s) => s.clickSink)
  const it = useInteractive(true, click)
  const { x, z } = CL.sink
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.17, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.0, 0.34, 0.85]} />
          <meshStandardMaterial color="#b9bec8" roughness={0.35} metalness={0.4} />
        </mesh>
        <mesh position={[0, 0.341, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.84, 0.68]} />
          <meshStandardMaterial color="#6d7380" roughness={0.3} metalness={0.5} />
        </mesh>
        <mesh position={[0, 0.62, -0.36]}>
          <cylinderGeometry args={[0.03, 0.03, 0.56, 12]} />
          <meshStandardMaterial color="#c9ccd2" metalness={0.7} roughness={0.25} />
        </mesh>
        <HitBox args={[1.0, 0.5, 0.85]} position={[0, 0.25, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.58} label={t('cl.hand.sink')} labelY={1.15} />
    </group>
  )
}

function BenchGoggles() {
  const t = useT()
  const on = useCell((s) => s.goggles)
  const toggle = useCell((s) => s.toggleGoggles)
  const it = useInteractive(!on, toggle)
  if (on) return null
  return (
    <group>
      <group {...it.props}>
        <Goggles position={[CL.goggles.x, 0, CL.goggles.z]} />
        <HitBox args={[0.8, 0.4, 0.6]} position={[CL.goggles.x, 0.18, CL.goggles.z]} />
      </group>
      <HoverRing show={it.hover} x={CL.goggles.x} z={CL.goggles.z} r={0.5} label={t('ak.hand.goggles')} labelY={0.7} />
    </group>
  )
}

function BenchNotebook() {
  const t = useT()
  const runs = useCell((s) => s.runs.length)
  const missions = useCell((s) => Object.values(s.missions).filter(Boolean).length)
  const toggle = useCell((s) => s.togglePanel)
  const cover = useTexture(
    () => textTexture([t('sl.notebook'), `${missions} / 4 · ${runs} ${t('rr.runs').toLowerCase()}`], { bg: '#1f2547', fg: '#fffdf8', w: 256, h: 192, size: 40 }),
    [t, runs, missions],
  )
  const it = useInteractive(true, () => toggle(true, 'results'))
  const { x, z } = CL.notebook
  return (
    <group>
      <group {...it.props} position={[x, 0, z]} rotation={[0, 0.15, 0]}>
        <mesh position={[0, 0.035, 0]} castShadow>
          <boxGeometry args={[0.82, 0.06, 0.62]} />
          <meshStandardMaterial color="#fbf8f0" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.07, 0]}>
          <boxGeometry args={[0.86, 0.015, 0.66]} />
          <meshStandardMaterial color="#1f2547" roughness={0.7} />
        </mesh>
        <mesh position={[0.02, 0.079, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.62, 0.46]} />
          <meshBasicMaterial map={cover} />
        </mesh>
        <HitBox args={[1.0, 0.25, 0.8]} position={[0.05, 0.1, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.55} label={t('el.hand.notebook')} labelY={0.55} />
    </group>
  )
}

function Lights() {
  return (
    <>
      <color attach="background" args={['#f5f1ea']} />
      <fog attach="fog" args={['#f5f1ea', 26, 50]} />
      <ambientLight intensity={0.8} />
      <directionalLight position={[3, 8, 6]} intensity={1.4} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-6, 4, -4]} intensity={0.4} color="#ffe3ea" />
    </>
  )
}

/* =====================================================================
   Camera
   ===================================================================== */

function baseView(view: ClView) {
  if (view === 'cell') return { pos: new THREE.Vector3(0, 2.1, 3.7), look: new THREE.Vector3(0, 0.62, -0.15) }
  return { pos: new THREE.Vector3(0, 3.7, 7.0), look: new THREE.Vector3(-0.1, 0.45, 0.25) }
}

function viewTarget(view: ClView, aspect = 1.6) {
  const base = baseView(view)
  const k = THREE.MathUtils.clamp((view === 'overview' ? 1.45 : 1.15) / aspect, 1, view === 'overview' ? 2.4 : 1.7)
  if (k === 1) return base
  return { pos: base.look.clone().add(base.pos.clone().sub(base.look).multiplyScalar(k)), look: base.look }
}

function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const view = useCell((s) => s.view)
  const setView = useCell((s) => s.setView)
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
  const zoomReq = useCell((s) => s.zoomRequest)
  const panReq = useCell((s) => s.panRequest)
  useEffect(() => {
    const c = controls.current
    if (!c || zoomReq.id === 0) return
    const offset = camera.position.clone().sub(c.target)
    const dist = THREE.MathUtils.clamp(offset.length() * zoomReq.factor, c.minDistance, c.maxDistance)
    camera.position.copy(c.target).add(offset.setLength(dist))
    c.update()
    useCell.getState().setView('free')
  }, [zoomReq, camera, controls])
  useEffect(() => {
    const c = controls.current
    if (!c || panReq.id === 0) return
    slideX(c, panReq.dx)
    useCell.getState().setView('free')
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
      __clScreen?: (x: number, y: number, z: number) => [number, number]
      __clTest?: boolean
      __clStore?: typeof useCell
    }
    if (w.__clTest) w.__clStore = useCell
    w.__clScreen = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera)
      const r = gl.domElement.getBoundingClientRect()
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]
    }
    return () => {
      delete w.__clScreen
    }
  }, [camera, gl])
  return null
}

const LABELS: { key: string; pos: [number, number, number] }[] = [
  { key: 'cl.part.rack', pos: [CL.rack.x0 + CL.rack.dx * 2, 1.15, CL.rack.z] },
  { key: 'cl.part.sand', pos: [CL.sand.x, 0.35, CL.sand.z] },
  { key: 'cl.part.beakerL', pos: [CL.L.x, 1.05, CL.L.z] },
  { key: 'cl.part.beakerR', pos: [CL.R.x, 1.05, CL.R.z] },
  { key: 'cl.part.papers', pos: [CL.paper.x, 0.35, CL.paper.z] },
  { key: 'cl.part.kno3', pos: [CL.kno3.x, 0.35, CL.kno3.z - 0.1] },
  { key: 'cl.part.fan', pos: [CL.fan.x, 0.9, CL.fan.z] },
  { key: 'cl.part.led', pos: [CL.led.x, 0.7, CL.led.z] },
  { key: 'cl.part.buzzer', pos: [CL.buzzer.x, 0.4, CL.buzzer.z] },
  { key: 'cl.part.spare', pos: [CL.spare.x, 0.65, CL.spare.z] },
  { key: 'rr.part.sink', pos: [CL.sink.x, 1.05, CL.sink.z] },
  { key: 'sl.notebook', pos: [CL.notebook.x, 0.4, CL.notebook.z] },
]

function Labels() {
  const t = useT()
  const show = useCell((s) => s.showLabels)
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

export default function CellScene() {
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
      useCell.getState().setView('free')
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
      <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ position: start.pos.toArray(), fov: 40, near: 0.05, far: 100 }} gl={{ antialias: true }}>
        <Lights />
        <AlkaliBench />
        <Rack />
        <Sandpaper />
        <HalfCell side="L" />
        <HalfCell side="R" />
        <SaltBridge />
        <PaperPile />
        <Kno3Dish />
        <Voltmeter />
        <LeadWire lead="red" />
        <LeadWire lead="black" />
        <Electrons />
        <Fan />
        <Led />
        <Buzzer />
        <SpareCell />
        <Sink />
        <BenchGoggles />
        <BenchNotebook />
        <HeldThing />
        <HandTracker />
        <ContactShadows position={[0, 0.005, 0]} scale={11} blur={2.4} opacity={0.3} far={4} frames={1} />
        <Labels />
        <OrbitControls ref={controls} makeDefault enableDamping minDistance={0.8} maxDistance={26} minPolarAngle={0.15} maxPolarAngle={Math.PI / 2 - 0.04} />
        <CameraRig controls={controls} />
        <ZoomPanHandler controls={controls} />
        <InitTarget controls={controls} />
        <ScreenProbe />
      </Canvas>
    </div>
  )
}
