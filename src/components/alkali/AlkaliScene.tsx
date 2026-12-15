import { ContactShadows, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useT } from '../../i18n/useLang'
import { unlockAudio } from '../../sim/sound'
import { useAlkali, type AlkaliView } from '../../store/alkali'
import { LiveWater, OilStains, WaterTag } from './AlkaliDynamics'
import {
  CursorTracker,
  HandsBottles,
  HandsGoggles,
  HandsHotPlate,
  HandsLitmus,
  HandsLump,
  HandsPiece,
  HandsTargets,
  HandsTile,
  HeldTool,
  LabLabel,
} from './AlkaliInteract'
import Reaction from './ReactionFx'
import {
  AK,
  AlkaliBench,
  FilterPapers,
  SafetyScreen,
  Trough,
} from './AlkaliApparatus'

/** Camera position + look-at point for each preset view. */
/**
 * On narrow (portrait) screens the camera steps back so the whole bench still fits.
 * aspect = width / height of the 3D view.
 */
function viewTarget(view: AlkaliView, aspect = 1.6) {
  const base = baseView(view)
  const k = THREE.MathUtils.clamp((view === 'overview' ? 1.5 : 1.25) / aspect, 1, view === 'overview' ? 2.6 : 1.6)
  if (k === 1) return base
  const pos = base.look.clone().add(base.pos.clone().sub(base.look).multiplyScalar(k))
  return { pos, look: base.look }
}

function baseView(view: AlkaliView) {
  switch (view) {
    case 'trough':
      // hot plate, beaker and trough together (for pouring water)
      return { pos: new THREE.Vector3(-1.5, 3.4, 3.9), look: new THREE.Vector3(-1.2, 0.5, -0.2) }
    case 'work':
      // tile, filter paper and trough together (for carrying the piece)
      return { pos: new THREE.Vector3(1.9, 3.6, 4.4), look: new THREE.Vector3(1.4, 0.4, -0.45) }
    case 'reaction':
      // close-up from the far side of the trough, so the safety screen is not in the way
      return { pos: new THREE.Vector3(0.7, 2.5, -2.0), look: new THREE.Vector3(0, 0.5, -0.1) }
    case 'bottles':
      return { pos: new THREE.Vector3(-2.05, 2.0, 1.25), look: new THREE.Vector3(-2.7, 0.45, -1.0) }
    case 'tile':
      return { pos: new THREE.Vector3(2.9, 2.5, 2.9), look: new THREE.Vector3(2.9, 0.1, 0.0) }
    default:
      return { pos: new THREE.Vector3(0.8, 4.6, 8.2), look: new THREE.Vector3(0, 0.5, -0.2) }
  }
}

const PAN_MIN_X = -4
const PAN_MAX_X = 4

/** Slides the camera and its look-at point sideways along the bench. */
function slideX(c: OrbitControlsImpl, dx: number) {
  const tx = THREE.MathUtils.clamp(c.target.x + dx, PAN_MIN_X, PAN_MAX_X)
  const real = tx - c.target.x
  c.target.x += real
  c.object.position.x += real
  c.update()
}

function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const view = useAlkali((s) => s.view)
  const setView = useAlkali((s) => s.setView)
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
    if (camera.position.distanceTo(pos) < 0.02 && controls.current.target.distanceTo(look) < 0.02) {
      flying.current = false
    }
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
  const zoomReq = useAlkali((s) => s.zoomRequest)
  const panReq = useAlkali((s) => s.panRequest)
  useEffect(() => {
    const c = controls.current
    if (!c || zoomReq.id === 0) return
    const offset = camera.position.clone().sub(c.target)
    const dist = THREE.MathUtils.clamp(offset.length() * zoomReq.factor, c.minDistance, c.maxDistance)
    camera.position.copy(c.target).add(offset.setLength(dist))
    c.update()
    useAlkali.getState().setView('free')
  }, [zoomReq, camera, controls])
  useEffect(() => {
    const c = controls.current
    if (!c || panReq.id === 0) return
    slideX(c, panReq.dx)
    useAlkali.getState().setView('free')
  }, [panReq, controls])
  return null
}

/** Test helper: where a 3D point is on the screen (used by automated checks only). */
function ScreenProbe() {
  const { camera, gl } = useThree()
  useEffect(() => {
    const w = window as unknown as {
      __akScreen?: (x: number, y: number, z: number) => [number, number]
      __akTest?: boolean
      __akStore?: typeof useAlkali
    }
    if (w.__akTest) w.__akStore = useAlkali
    w.__akScreen = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera)
      const r = gl.domElement.getBoundingClientRect()
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]
    }
    return () => {
      delete w.__akScreen
    }
  }, [camera, gl])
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
  }, [controls])
  return null
}

const LABELS: { key: string; pos: [number, number, number] }[] = [
  { key: 'ak.part.trough', pos: [AK.trough.x + 0.9, AK.trough.h + 0.25, AK.trough.z - 0.6] },
  { key: 'ak.part.screen', pos: [AK.trough.x - 1.2, AK.screen.h + 0.4, AK.screen.z] },
  { key: 'ak.part.bottles', pos: [AK.bottles[1].x, 1.35, AK.bottles[1].z] },
  { key: 'ak.part.tile', pos: [AK.tile.x, 0.45, AK.tile.z + 0.5] },
  { key: 'ak.part.filter', pos: [AK.filter.x, 0.3, AK.filter.z] },
  { key: 'ak.part.litmus', pos: [AK.litmus.x, 0.55, AK.litmus.z] },
  { key: 'ak.part.goggles', pos: [AK.goggles.x, 0.55, AK.goggles.z] },
  { key: 'ak.part.heater', pos: [AK.heater.x, 1.65, AK.heater.z] },
]

function Labels() {
  const t = useT()
  const show = useAlkali((s) => s.showLabels)
  const wearing = useAlkali((s) => s.goggles)
  // Wait for the first frame so the canvas is attached before HTML labels mount
  const [ready, setReady] = useState(false)
  useFrame(() => {
    if (!ready) setReady(true)
  })
  if (!show || !ready) return null
  return (
    <group>
      {LABELS.filter((l) => !(wearing && l.key === 'ak.part.goggles')).map((l) => (
        <group key={l.key}>
          <LabLabel position={l.pos}>{t(l.key)}</LabLabel>
        </group>
      ))}
    </group>
  )
}

export default function AlkaliScene() {
  const controls = useRef<OrbitControlsImpl | null>(null)
  const start = viewTarget('overview')

  // Plain wheel slides the view along the bench; Ctrl/⌘ + wheel (or trackpad pinch) zooms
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
      useAlkali.getState().setView('free')
    }
    el.addEventListener('wheel', onWheel, { passive: false, capture: true })
    // browsers only allow sound after a tap/click, so unlock it on any touch of the lab
    const unlockEvents = ['pointerdown', 'touchend', 'click'] as const
    unlockEvents.forEach((ev) => el.addEventListener(ev, unlockAudio, { capture: true }))
    return () => {
      el.removeEventListener('wheel', onWheel, { capture: true })
      unlockEvents.forEach((ev) => el.removeEventListener(ev, unlockAudio, { capture: true }))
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
        <fog attach="fog" args={['#f5f1ea', 26, 48]} />

        <ambientLight intensity={0.75} />
        <directionalLight position={[4, 9, 6]} intensity={1.5} castShadow shadow-mapSize={[1024, 1024]} />
        <directionalLight position={[-6, 4, -4]} intensity={0.45} color="#ffe3ea" />

        <AlkaliBench />
        <Trough waterHeight={0} />
        <LiveWater />
        <SafetyScreen />
        <HandsBottles />
        <HandsTile />
        <FilterPapers />
        <OilStains />
        <HandsLitmus />
        <HandsGoggles />
        <HandsHotPlate />
        <HandsTargets />
        <HandsLump />
        <HandsPiece />
        <HeldTool />
        <CursorTracker />
        <Reaction />
        <ContactShadows position={[0, 0.005, 0]} scale={11} blur={2.4} opacity={0.35} far={4} frames={1} />
        <Labels />
        <WaterTag />

        <OrbitControls
          ref={controls}
          makeDefault
          enableDamping
          minDistance={1}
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
