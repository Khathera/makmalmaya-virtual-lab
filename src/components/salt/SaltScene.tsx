import { ContactShadows, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useT } from '../../i18n/useLang'
import { appearance, EXCESS_DROPS, FEW_DROPS, mix, type Reagent } from '../../sim/salt'
import { TUBE_COUNT, tubeVolume, useSalt, type SaltHeld, type SaltView } from '../../store/salt'
import { AlkaliBench, Goggles } from '../alkali/AlkaliApparatus'
import { HoverRing, LabLabel, useInteractive } from '../alkali/AlkaliInteract'
import { Tag } from '../lab/Apparatus'

/* =====================================================================
   Layout (scene units, bench top y = 0)
   ===================================================================== */

const TUBE = { r: 0.135, h: 1.4, baseY: 0.1 }
const TUBE_X = [-0.96, -0.32, 0.32, 0.96]
const TUBE_Z = 0
export const SL = {
  sample: { x: -2.1, z: 0.35 },
  bottles: { NaOH: { x: 1.75, z: 0.75 }, NH3: { x: 2.4, z: 0.75 }, KI: { x: 3.05, z: 0.75 } } as Record<Reagent, { x: number; z: number }>,
  goggles: { x: 2.45, z: 1.75 },
  caseFile: { x: -2.75, z: 1.45 },
}
const LIQUID_PER_CM3 = 0.33

const REAGENT_TINT: Record<Reagent | 'sample', string> = {
  sample: '#cfe6f5',
  NaOH: '#e8f2f8',
  NH3: '#e8f2f8',
  KI: '#e8f2f8',
}

/* =====================================================================
   Helpers
   ===================================================================== */

const glass = (opacity = 0.22) => (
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

function labelTexture(top: string, bottom: string, stripe = '#1f2547') {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 160
  const g = c.getContext('2d')!
  g.fillStyle = '#fffdf8'
  g.fillRect(0, 0, 256, 160)
  g.fillStyle = stripe
  g.fillRect(0, 0, 256, 22)
  g.fillStyle = '#1f2547'
  g.textAlign = 'center'
  g.font = 'bold 60px sans-serif'
  g.fillText(top, 128, 92)
  g.font = '24px sans-serif'
  g.fillText(bottom, 128, 136)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/* =====================================================================
   The hand: where held droppers float
   ===================================================================== */

const HAND_Y = 1.75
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

function DropperModel({ tint = '#e8f2f8' }: { tint?: string }) {
  return (
    <group>
      <mesh position={[0, 0.3, 0]} renderOrder={3}>
        <cylinderGeometry args={[0.035, 0.012, 0.6, 12]} />
        {glass(0.45)}
      </mesh>
      <mesh position={[0, 0.12, 0]} renderOrder={2}>
        <cylinderGeometry args={[0.024, 0.01, 0.22, 10]} />
        <meshStandardMaterial color={tint} transparent opacity={0.85} />
      </mesh>
      <mesh position={[0, 0.68, 0]}>
        <capsuleGeometry args={[0.065, 0.14, 6, 12]} />
        <meshStandardMaterial color="#1e1f26" roughness={0.6} />
      </mesh>
    </group>
  )
}

function HeldDropper() {
  const held = useSalt((s) => s.held)
  const g = useRef<THREE.Group>(null)
  useNoRaycast(g)
  useFrame(() => {
    if (g.current) g.current.position.copy(hand)
  })
  if (!held) return null
  return (
    <group ref={g}>
      <DropperModel tint={REAGENT_TINT[held]} />
    </group>
  )
}

/* =====================================================================
   Bottles
   ===================================================================== */

function DropperBottle({
  x,
  z,
  top,
  bottom,
  stripe,
  liquid,
  hasDropper,
  amber = false,
}: {
  x: number
  z: number
  top: string
  bottom: string
  stripe: string
  liquid: string
  hasDropper: boolean
  amber?: boolean
}) {
  const tex = useMemo(() => labelTexture(top, bottom, stripe), [top, bottom, stripe])
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.32, 0]} renderOrder={3}>
        <cylinderGeometry args={[0.22, 0.24, 0.64, 28, 1, true]} />
        <meshPhysicalMaterial
          color={amber ? '#a8692c' : '#eaf4fa'}
          transparent
          opacity={amber ? 0.55 : 0.28}
          roughness={0.08}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, 0.22, 0]} renderOrder={1}>
        <cylinderGeometry args={[0.2, 0.22, 0.42, 24]} />
        <meshPhysicalMaterial color={liquid} transparent opacity={0.7} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.66, 0]}>
        <cylinderGeometry args={[0.1, 0.12, 0.08, 20]} />
        <meshStandardMaterial color="#1e1f26" />
      </mesh>
      {hasDropper && (
        <group position={[0, 0.66, 0]}>
          <DropperModel tint={liquid} />
        </group>
      )}
      <mesh position={[0, 0.34, 0.241]}>
        <planeGeometry args={[0.36, 0.225]} />
        <meshStandardMaterial map={tex} roughness={0.7} />
      </mesh>
    </group>
  )
}

function Bottles() {
  const t = useT()
  const held = useSalt((s) => s.held)
  const code = useSalt((s) => s.sample.code)
  const hold = useSalt((s) => s.hold)
  const sampleIt = useInteractive(true, () => hold('sample'))
  const its: Record<Reagent, ReturnType<typeof useInteractive>> = {
    NaOH: useInteractive(true, () => hold('NaOH')),
    NH3: useInteractive(true, () => hold('NH3')),
    KI: useInteractive(true, () => hold('KI')),
  }
  const names: Record<Reagent, [string, string, string]> = {
    NaOH: ['NaOH', '2 mol dm⁻³', '#2b6cb0'],
    NH3: ['NH₃', 'aqueous', '#2f855a'],
    KI: ['KI', '0.5 mol dm⁻³', '#9b2c2c'],
  }
  return (
    <group>
      <group {...sampleIt.props}>
        <DropperBottle
          x={SL.sample.x}
          z={SL.sample.z}
          top={code}
          bottom={t('sl.sampleLabel')}
          stripe="#c98b2b"
          liquid="#d6e9f5"
          hasDropper={held !== 'sample'}
          amber
        />
        <HitBox args={[0.6, 1.4, 0.6]} position={[SL.sample.x, 0.6, SL.sample.z]} />
      </group>
      <HoverRing
        show={sampleIt.hover}
        x={SL.sample.x}
        z={SL.sample.z}
        r={0.36}
        label={held === 'sample' ? t('sl.hand.putBack') : t('sl.hand.sample')}
        labelY={1.6}
      />
      {(Object.keys(SL.bottles) as Reagent[]).map((r) => (
        <group key={r}>
          <group {...its[r].props}>
            <DropperBottle
              x={SL.bottles[r].x}
              z={SL.bottles[r].z}
              top={names[r][0]}
              bottom={names[r][1]}
              stripe={names[r][2]}
              liquid="#e8f2f8"
              hasDropper={held !== r}
            />
            <HitBox args={[0.55, 1.4, 0.55]} position={[SL.bottles[r].x, 0.6, SL.bottles[r].z]} />
          </group>
          <HoverRing
            show={its[r].hover}
            x={SL.bottles[r].x}
            z={SL.bottles[r].z}
            r={0.34}
            label={held === r ? t('sl.hand.putBack') : t(`sl.hand.take.${r}`)}
            labelY={1.6}
          />
        </group>
      ))}
    </group>
  )
}

/* =====================================================================
   Test tubes: add drops (click), squirt (press and hold), shake (click with empty hand)
   ===================================================================== */

/** Rounded-bottom tube shape. */
function useTubeGeometry(r: number, h: number) {
  return useMemo(() => {
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * (Math.PI / 2)
      pts.push(new THREE.Vector2(Math.sin(a) * r, r - Math.cos(a) * r))
    }
    pts.push(new THREE.Vector2(r, h))
    return new THREE.LatheGeometry(pts, 28)
  }, [r, h])
}

/** Liquid shape up to `level` (from the bottom of the tube). */
function liquidGeometry(r: number, level: number) {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)]
  for (let i = 1; i <= 10; i++) {
    const a = (i / 10) * (Math.PI / 2)
    const y = r - Math.cos(a) * r
    if (y > level) break
    pts.push(new THREE.Vector2(Math.sin(a) * r, y))
  }
  if (level > r) pts.push(new THREE.Vector2(r, level))
  pts.push(new THREE.Vector2(0, level))
  return new THREE.LatheGeometry(pts, 24)
}

function TestTube({ i }: { i: number }) {
  const t = useT()
  const tube = useSalt((s) => s.tubes[i])
  const ion = useSalt((s) => s.sample.ion)
  const held = useSalt((s) => s.held)
  const shakeAt = useSalt((s) => s.shakeAt[i])
  const lastDrop = useSalt((s) => s.lastDrop)
  const shake = useSalt((s) => s.shake)
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null
  const r = TUBE.r - 0.01
  const glassGeo = useTubeGeometry(TUBE.r, TUBE.h)
  const look = appearance(ion, tube)
  const level = Math.min(TUBE.h - 0.12, tubeVolume(tube) * LIQUID_PER_CM3)
  const liquid = useMemo(() => (level > 0.01 ? liquidGeometry(r, level) : null), [r, level])
  // before shaking, the precipitate only shows near the top where the drops landed
  const layer = useMemo(
    () => (level > 0.01 ? liquidGeometry(r * 0.985, tube.shaken ? level : Math.max(level * 0.35, Math.min(level, 0.14))) : null),
    [r, level, tube.shaken],
  )

  const g = useRef<THREE.Group>(null)
  const cloud = useRef<THREE.Mesh>(null)
  const drop = useRef<THREE.Mesh>(null)
  const x = TUBE_X[i]
  // labels (HTML) only after the first frame, when the canvas is attached
  const [ready, setReady] = useState(false)

  useFrame(() => {
    if (!ready) setReady(true)
    const now = Date.now()
    // shake wobble
    const st = (now - shakeAt) / 1000
    if (g.current) {
      if (shakeAt && st < 0.9) {
        const d = Math.exp(-st * 3)
        g.current.rotation.z = Math.sin(st * 30) * 0.18 * d
        g.current.rotation.x = Math.cos(st * 26) * 0.08 * d
      } else g.current.rotation.set(0, 0, 0)
    }
    // falling drop + cloud blooming where it lands
    const mine = lastDrop && lastDrop.tube === i
    const dt = mine ? (now - lastDrop!.at) / 1000 : 9
    if (drop.current) {
      const fall = dt / 0.35
      drop.current.visible = !!mine && fall < 1
      drop.current.position.y = THREE.MathUtils.lerp(TUBE.h + 0.45, level + 0.02, Math.min(1, fall))
    }
    if (cloud.current) {
      const k = (dt - 0.35) / 1.2
      const on = !!mine && lastDrop!.what !== 'sample' && !!look.ppt && k > 0 && k < 1
      cloud.current.visible = on
      if (on) {
        cloud.current.scale.setScalar(0.03 + k * 0.12)
        cloud.current.position.y = Math.max(0.03, level - 0.03 - k * 0.15)
        ;(cloud.current.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k)
      }
    }
  })

  // press and hold with a dropper = squirt several drops at once (a mistake)
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    const s = useSalt.getState()
    if (!s.held) return
    e.stopPropagation()
    if (controls) controls.enabled = false
    const start = Date.now()
    let squirted = false
    const timer = window.setTimeout(() => {
      squirted = true
      useSalt.getState().addToTube(i, s.held === 'sample' ? 1 : 6)
    }, 450)
    const up = () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      if (controls) controls.enabled = true
      if (!squirted && Date.now() - start < 450) useSalt.getState().addToTube(i, 1)
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const it = useInteractive(true, () => {
    if (!useSalt.getState().held) shake(i)
  })
  // what's in the tube (students count their drops, like in the real lab)
  const parts: string[] = []
  if (tube.sampleCm3 > 0) parts.push(`${tube.sampleCm3} cm³ ${t('sl.sampleShort')}`)
  for (const r of ['NaOH', 'NH3', 'KI'] as Reagent[]) if (tube.drops[r] > 0) parts.push(`${t(`sl.r.${r}`)} ${tube.drops[r]} ${t('sl.drops')}`)
  const contents = `${t('sl.tube')} ${i + 1}${parts.length ? ` · ${parts.join(' · ')}` : ` · ${t('sl.empty')}`}`
  let action = t('sl.hand.shake')
  if (held === 'sample') action = t('sl.hand.addSample')
  else if (held) action = tube.sampleCm3 > 0 ? t('sl.hand.addDrop') : t('sl.hand.sampleFirst')
  const label = `${contents} — ${action}`
  // drop counter above the tube: the reagent in it and how many drops so far
  const counted = (['NaOH', 'NH3', 'KI'] as Reagent[]).find((rg) => tube.drops[rg] > 0)

  const pptOpacity = look.murky ? 0.85 : Math.min(0.95, look.amount * 1.05)
  // once shaken, the precipitate is spread through the whole tube: the liquid itself looks that colour
  const liquidColour = look.ppt && tube.shaken ? mix(look.solution, look.ppt, Math.min(0.85, look.amount)) : look.solution
  // a clear solution stays see-through; only a precipitate makes it cloudy
  const liquidOpacity = look.ppt && look.amount > 0.05 ? 0.6 + (tube.shaken ? 0.35 * look.amount : 0) : look.murky ? 0.85 : 0.42
  return (
    <group>
      <group position={[x, TUBE.baseY, TUBE_Z]}>
        <group ref={g}>
          <mesh geometry={glassGeo} renderOrder={3}>
            {glass(0.26)}
          </mesh>
          <mesh position={[0, TUBE.h, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[TUBE.r, 0.012, 8, 28]} />
            {glass(0.5)}
          </mesh>
          {liquid && (
            <mesh geometry={liquid} renderOrder={1}>
              <meshPhysicalMaterial color={liquidColour} transparent opacity={liquidOpacity} roughness={0.15} depthWrite={false} />
            </mesh>
          )}
          {layer && look.ppt && pptOpacity > 0.02 && (
            <mesh geometry={layer} position={[0, tube.shaken ? 0 : level - Math.max(level * 0.35, Math.min(level, 0.14)), 0]} renderOrder={2}>
              <meshStandardMaterial color={look.ppt} transparent opacity={pptOpacity} roughness={0.9} depthWrite={false} />
            </mesh>
          )}
          <mesh ref={cloud} visible={false} renderOrder={4} raycast={() => null}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshBasicMaterial color={look.ppt ?? '#ffffff'} transparent opacity={0.8} depthWrite={false} />
          </mesh>
          <mesh ref={drop} visible={false} raycast={() => null}>
            <sphereGeometry args={[0.025, 10, 10]} />
            <meshStandardMaterial color="#cfe6f5" transparent opacity={0.9} />
          </mesh>
        </group>
      </group>
      <group {...it.props} onPointerDown={onDown}>
        <HitBox args={[0.55, TUBE.h + 0.4, 0.5]} position={[x, TUBE.baseY + TUBE.h / 2, TUBE_Z]} />
      </group>
      <HoverRing show={it.hover} x={x} z={TUBE_Z + 0.05} r={0.26} label={label} labelY={2.0} />
      {ready && !it.hover && counted && (
        <Tag position={[x, TUBE.baseY + TUBE.h + 0.28, TUBE_Z]}>
          {t(`sl.r.${counted}`)} · {tube.drops[counted]}
          <span className="font-normal text-ink-soft">
            {' '}
            {tube.drops[counted] <= FEW_DROPS ? t('sl.count.few') : tube.drops[counted] >= EXCESS_DROPS ? t('sl.count.excess') : t('sl.drops')}
          </span>
        </Tag>
      )}
    </group>
  )
}

function Rack() {
  const nums = useMemo(() => [1, 2, 3, 4].map((n) => labelTexture(String(n), '', '#fffdf8')), [])
  return (
    <group>
      {/* white card behind the tubes so colours are easy to see */}
      <mesh position={[0, 1.0, -0.42]}>
        <boxGeometry args={[2.9, 2.0, 0.03]} />
        <meshBasicMaterial color="#eef0f3" />
      </mesh>
      {/* dark half of the card: white precipitates show up against it, coloured ones against the light half */}
      <mesh position={[0, 0.42, -0.4]}>
        <boxGeometry args={[2.9, 0.84, 0.01]} />
        <meshBasicMaterial color="#2c3346" />
      </mesh>
      {/* low rack: the bottom of each tube (where the liquid is) stays visible */}
      <mesh position={[0, 0.05, TUBE_Z]} castShadow receiveShadow>
        <boxGeometry args={[2.7, 0.1, 0.55]} />
        <meshStandardMaterial color="#c79a62" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.13, TUBE_Z - 0.2]} castShadow>
        <boxGeometry args={[2.7, 0.05, 0.16]} />
        <meshStandardMaterial color="#c79a62" roughness={0.8} />
      </mesh>
      {[-1.32, 1.32].map((x) => (
        <mesh key={x} position={[x, 0.16, TUBE_Z - 0.05]} castShadow>
          <boxGeometry args={[0.06, 0.28, 0.4]} />
          <meshStandardMaterial color="#b88a52" roughness={0.8} />
        </mesh>
      ))}
      {TUBE_X.map((x, i) => (
        <mesh key={x} position={[x, 0.101, TUBE_Z + 0.19]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.16, 0.1]} />
          <meshBasicMaterial map={nums[i]} />
        </mesh>
      ))}
    </group>
  )
}

/* =====================================================================
   Goggles and the case file
   ===================================================================== */

function BenchGoggles() {
  const t = useT()
  const on = useSalt((s) => s.goggles)
  const toggle = useSalt((s) => s.toggleGoggles)
  const it = useInteractive(!on, toggle)
  if (on) return null
  return (
    <group>
      <group {...it.props}>
        <Goggles position={[SL.goggles.x, 0, SL.goggles.z]} />
        <HitBox args={[0.8, 0.4, 0.6]} position={[SL.goggles.x, 0.18, SL.goggles.z]} />
      </group>
      <HoverRing show={it.hover} x={SL.goggles.x} z={SL.goggles.z} r={0.5} label={t('ak.hand.goggles')} labelY={0.7} />
    </group>
  )
}

function CaseFile() {
  const t = useT()
  const code = useSalt((s) => s.sample.code)
  const solved = useSalt((s) => s.solved)
  const toggle = useSalt((s) => s.togglePanel)
  const tex = useMemo(() => labelTexture(`CASE ${code}`, solved ? 'SOLVED' : 'OPEN', solved ? '#1f8a5b' : '#c2364d'), [code, solved])
  const it = useInteractive(true, () => toggle(true, 'results'))
  const { x, z } = SL.caseFile
  return (
    <group>
      <group {...it.props} position={[x, 0, z]} rotation={[0, 0.25, 0]}>
        <mesh position={[0, 0.03, 0]} castShadow>
          <boxGeometry args={[1.0, 0.05, 0.72]} />
          <meshStandardMaterial color="#e2c58f" roughness={0.9} />
        </mesh>
        <mesh position={[-0.42, 0.031, -0.3]}>
          <boxGeometry args={[0.3, 0.05, 0.12]} />
          <meshStandardMaterial color="#d2b37a" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.058, 0.02]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.62, 0.39]} />
          <meshStandardMaterial map={tex} roughness={0.8} />
        </mesh>
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.6} label={t('sl.hand.case')} labelY={0.6} />
    </group>
  )
}

/* =====================================================================
   Camera
   ===================================================================== */

function viewTarget(view: SaltView, aspect = 1.6) {
  const base = baseView(view)
  const k = THREE.MathUtils.clamp((view === 'overview' ? 1.45 : 1.15) / aspect, 1, view === 'overview' ? 2.4 : 1.7)
  if (k === 1) return base
  return { pos: base.look.clone().add(base.pos.clone().sub(base.look).multiplyScalar(k)), look: base.look }
}

function baseView(view: SaltView) {
  switch (view) {
    case 'tubes':
      // close to the rack, in front of the white card: best for seeing colours
      return { pos: new THREE.Vector3(0, 1.25, 3.3), look: new THREE.Vector3(0, 0.8, 0) }
    case 'bottles':
      return { pos: new THREE.Vector3(1.2, 2.5, 4.0), look: new THREE.Vector3(1.0, 0.5, 0.3) }
    default:
      return { pos: new THREE.Vector3(0.2, 3.1, 5.9), look: new THREE.Vector3(0, 0.55, 0.3) }
  }
}

function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const view = useSalt((s) => s.view)
  const setView = useSalt((s) => s.setView)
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

function ZoomPanHandler({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { camera } = useThree()
  const zoomReq = useSalt((s) => s.zoomRequest)
  const panReq = useSalt((s) => s.panRequest)
  useEffect(() => {
    const c = controls.current
    if (!c || zoomReq.id === 0) return
    const offset = camera.position.clone().sub(c.target)
    const dist = THREE.MathUtils.clamp(offset.length() * zoomReq.factor, c.minDistance, c.maxDistance)
    camera.position.copy(c.target).add(offset.setLength(dist))
    c.update()
    useSalt.getState().setView('free')
  }, [zoomReq, camera, controls])
  useEffect(() => {
    const c = controls.current
    if (!c || panReq.id === 0) return
    slideX(c, panReq.dx)
    useSalt.getState().setView('free')
  }, [panReq, controls])
  return null
}

function slideX(c: OrbitControlsImpl, dx: number) {
  const tx = THREE.MathUtils.clamp(c.target.x + dx, -4, 4)
  const real = tx - c.target.x
  c.target.x += real
  c.object.position.x += real
  c.update()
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

/** Test helper: where a 3D point is on the screen (used by automated checks only). */
function ScreenProbe() {
  const { camera, gl } = useThree()
  useEffect(() => {
    const w = window as unknown as {
      __slScreen?: (x: number, y: number, z: number) => [number, number]
      __slTest?: boolean
      __slIon?: string
      __slStore?: typeof useSalt
    }
    if (w.__slTest) {
      w.__slIon = useSalt.getState().sample.ion
      w.__slStore = useSalt
    }
    w.__slScreen = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera)
      const r = gl.domElement.getBoundingClientRect()
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]
    }
    return () => {
      delete w.__slScreen
    }
  }, [camera, gl])
  return null
}

const LABELS: { key: string; pos: [number, number, number] }[] = [
  { key: 'sl.part.rack', pos: [0, 2.15, -0.45] },
  { key: 'sl.part.sample', pos: [SL.sample.x, 1.55, SL.sample.z] },
  { key: 'sl.part.reagents', pos: [SL.bottles.NH3.x, 1.6, SL.bottles.NH3.z] },
  { key: 'sl.part.case', pos: [SL.caseFile.x, 0.5, SL.caseFile.z] },
]

function Labels() {
  const t = useT()
  const show = useSalt((s) => s.showLabels)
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

export default function SaltScene() {
  const controls = useRef<OrbitControlsImpl | null>(null)
  const start = viewTarget('overview')
  const wrap = useRef<HTMLDivElement>(null)

  // plain wheel slides along the bench; Ctrl/⌘ + wheel zooms (same as the other labs)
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
      useSalt.getState().setView('free')
    }
    el.addEventListener('wheel', onWheel, { passive: false, capture: true })
    return () => el.removeEventListener('wheel', onWheel, { capture: true })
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
        <Rack />
        {Array.from({ length: TUBE_COUNT }, (_, i) => (
          <TestTube key={i} i={i} />
        ))}
        <Bottles />
        <BenchGoggles />
        <CaseFile />
        <HeldDropper />
        <HandTracker />
        <ContactShadows position={[0, 0.005, 0]} scale={11} blur={2.4} opacity={0.3} far={4} frames={1} />
        <Labels />

        <OrbitControls
          ref={controls}
          makeDefault
          enableDamping
          minDistance={0.8}
          maxDistance={26}
          minPolarAngle={0.15}
          maxPolarAngle={Math.PI / 2 - 0.04}
        />
        <CameraRig controls={controls} />
        <ZoomPanHandler controls={controls} />
        <InitTarget controls={controls} />
        <ScreenProbe />
      </Canvas>
    </div>
  )
}

export type { SaltHeld }
