import { LabLabel } from '../alkali/AlkaliInteract'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { LAYOUT, readingToY } from '../../config/titration'
import { useT } from '../../i18n/useLang'
import { useLab, type CameraView } from '../../store/lab'
import { Bench, Burette, RetortStand } from './Apparatus'
import { Drops, Flask, SimDriver } from './Dynamics'
import { labCamera } from './cameraBridge'
import { InsetRenderer } from './BuretteCloseUp'
import {
  BenchPipette,
  BuretteTarget,
  FlaskTarget,
  HandTracker,
  HeldItem,
  IndicatorBottle,
  NaohBeaker,
  NoticeTimer,
  TapTarget,
} from './TitrationInteract'

/**
 * Camera position + look-at point for each preset view.
 * On narrow (portrait) screens the camera steps back so things still fit (aspect = width / height).
 */
function viewTarget(view: CameraView, reading: number, aspect = 1.6) {
  const base = baseView(view, reading)
  const wide = view === 'overview' || view === 'bench'
  const k = THREE.MathUtils.clamp((wide ? 1.4 : 1.1) / aspect, 1, wide ? 2.2 : 1.5)
  if (k === 1) return base
  return { pos: base.look.clone().add(base.pos.clone().sub(base.look).multiplyScalar(k)), look: base.look }
}

function baseView(view: CameraView, reading: number) {
  const levelY = readingToY(reading)
  switch (view) {
    case 'burette':
      // Eye level with the meniscus, close to the scale
      return { pos: new THREE.Vector3(0, levelY, 1.35), look: new THREE.Vector3(0, levelY, 0) }
    case 'flask':
      return { pos: new THREE.Vector3(1.4, 2.4, 4.4), look: new THREE.Vector3(0, 1.0, 0) }
    case 'bench':
      // flask, NaOH beaker, pipette and indicator together (for preparing the flask)
      return { pos: new THREE.Vector3(0.6, 4.2, 7.4), look: new THREE.Vector3(0.1, 0.7, 0.6) }
    default:
      return { pos: new THREE.Vector3(6.4, 6.6, 12.2), look: new THREE.Vector3(0, 4.0, 0) }
  }
}

/** Smoothly flies the camera to the selected preset, then hands control back to the user. */
function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const view = useLab((s) => s.view)
  const reading = useLab((s) => s.reading)
  const setView = useLab((s) => s.setView)
  const { camera, size } = useThree()
  const flying = useRef(false)

  useEffect(() => {
    if (view !== 'free') flying.current = true
  }, [view])

  useFrame((_, dt) => {
    if (!flying.current || view === 'free' || !controls.current) return
    const { pos, look } = viewTarget(view, reading, size.width / Math.max(1, size.height))
    const k = 1 - Math.exp(-dt * 4)
    camera.position.lerp(pos, k)
    controls.current.target.lerp(look, k)
    controls.current.update()
    if (camera.position.distanceTo(pos) < 0.02 && controls.current.target.distanceTo(look) < 0.02) {
      flying.current = false
    }
  })

  // If the user starts dragging, stop the flight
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

const LABELS: { key: string; pos: [number, number, number] }[] = [
  { key: 'lab.tag.burette', pos: [0.9, 5.2, 0] },
  { key: 'lab.tag.tap', pos: [0.75, LAYOUT.tapY, 0] },
  { key: 'lab.tag.flask', pos: [1.25, 0.75, 0.5] },
  { key: 'lab.tag.tile', pos: [0.9, 0.3, 1.3] },
]

/** Lowest / highest point the view can slide to (bench → top of burette). */
const PAN_MIN_Y = 0.3
const PAN_MAX_Y = 8.2

/** Slides the camera and its look-at point up or down together. */
export function slideView(c: OrbitControlsImpl, dy: number) {
  const ty = THREE.MathUtils.clamp(c.target.y + dy, PAN_MIN_Y, PAN_MAX_Y)
  const real = ty - c.target.y
  c.target.y += real
  c.object.position.y += real
  c.update()
}

/** Handles the ＋/－ zoom buttons by moving the camera closer to / further from its target. */
function ZoomHandler({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const req = useLab((s) => s.zoomRequest)
  const { camera } = useThree()
  useEffect(() => {
    const c = controls.current
    if (!c || req.id === 0) return
    const offset = camera.position.clone().sub(c.target)
    const dist = THREE.MathUtils.clamp(offset.length() * req.factor, c.minDistance, c.maxDistance)
    camera.position.copy(c.target).add(offset.setLength(dist))
    c.update()
    useLab.getState().setView('free')
  }, [req, camera, controls])

  const pan = useLab((s) => s.panRequest)
  useEffect(() => {
    const c = controls.current
    if (!c || pan.id === 0) return
    slideView(c, pan.dy)
    useLab.getState().setView('free')
  }, [pan, controls])
  return null
}

function Labels() {
  const t = useT()
  const show = useLab((s) => s.showLabels)
  // Wait for the first frame so the canvas is attached before HTML labels mount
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

/** Burette that follows the live reading (kept separate so the whole scene doesn't re-render). */
function LiveBurette() {
  const reading = useLab((s) => s.reading)
  const flow = useLab((s) => s.flow)
  return <Burette reading={reading} flow={flow} />
}

/** Shares the camera with the UI outside the canvas (the "eye" for burette readings). */
function CameraBridge() {
  const { camera } = useThree()
  useEffect(() => {
    labCamera.current = camera
    return () => {
      labCamera.current = null
    }
  }, [camera])
  return null
}

/** Test helper: where a 3D point is on the screen (used by automated checks only). */
function ScreenProbe() {
  const { camera, gl } = useThree()
  useEffect(() => {
    const w = window as unknown as {
      __ttScreen?: (x: number, y: number, z: number) => [number, number]
      __ttTest?: boolean
      __ttStore?: typeof useLab
    }
    if (w.__ttTest) w.__ttStore = useLab
    w.__ttScreen = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera)
      const r = gl.domElement.getBoundingClientRect()
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]
    }
    return () => {
      delete w.__ttScreen
    }
  }, [camera, gl])
  return null
}

/** Points the controls at the start view once, on mount. */
function InitTarget({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const { size } = useThree()
  useEffect(() => {
    const c = controls.current
    if (!c) return
    const v = viewTarget('bench', 0, size.width / Math.max(1, size.height))
    c.target.copy(v.look)
    c.object.position.copy(v.pos)
    c.update()
  }, [controls])
  return null
}

export default function LabScene() {
  const controls = useRef<OrbitControlsImpl | null>(null)
  const start = viewTarget('bench', 0)

  // Plain wheel slides the view up/down the burette; Ctrl/⌘ + wheel (or trackpad pinch) zooms
  const wrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const c = controls.current
      if (!c || e.ctrlKey || e.metaKey) return // let OrbitControls zoom
      e.preventDefault()
      e.stopPropagation()
      const step = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      slideView(c, -step * 0.0025)
      useLab.getState().setView('free')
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
      <fog attach="fog" args={['#f5f1ea', 30, 60]} />

      <ambientLight intensity={0.75} />
      <directionalLight
        position={[5, 10, 6]}
        intensity={1.5}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[-6, 4, -4]} intensity={0.45} color="#ffe3ea" />

      <Bench />
      <RetortStand />
      <SimDriver />
      <Flask />
      <Drops />
      <LiveBurette />
      <BenchPipette />
      <NaohBeaker />
      <IndicatorBottle />
      <FlaskTarget />
      <TapTarget />
      <BuretteTarget />
      <HeldItem />
      <HandTracker />
      <NoticeTimer />
      <ContactShadows position={[0, 0.005, 0]} scale={10} blur={2.4} opacity={0.35} far={4} frames={1} />
      <Labels />

      <OrbitControls
        ref={controls}
        makeDefault
        enableDamping
        minDistance={0.8}
        maxDistance={32}
        minPolarAngle={0.15}
        maxPolarAngle={Math.PI / 2 - 0.04}
      />
      <CameraRig controls={controls} />
      <ZoomHandler controls={controls} />
      <InitTarget controls={controls} />
      <CameraBridge />
      <InsetRenderer />
      <ScreenProbe />
    </Canvas>
    </div>
  )
}
