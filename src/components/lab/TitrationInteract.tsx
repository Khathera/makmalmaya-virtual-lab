import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { LAYOUT, SAMPLE, readingToY } from '../../config/titration'
import { useT } from '../../i18n/useLang'
import { useLab } from '../../store/lab'
import type { Flow } from '../../sim/titration'
import { HoverRing, useInteractive } from '../alkali/AlkaliInteract'
import { Tag } from './Apparatus'
import { recordFromEye } from './ReadingCard'

/* =====================================================================
   Layout of the extra things on the bench (scene units, bench top y = 0)
   ===================================================================== */

export const TB = {
  naoh: { x: 2.5, z: 0.7 },
  pipette: { x: 2.2, z: 1.75 },
  indicator: { x: -2.7, z: 1.1 },
} as const

const FLASK_CENTER = new THREE.Vector3(LAYOUT.buretteX, LAYOUT.baseTopY + 0.7, LAYOUT.buretteZ)

/* ---------- pointer → 3D "hand" position (a plane above the flask) ---------- */

const HAND_Y = 2.3
export const handPos = new THREE.Vector3(1.5, HAND_Y, 1.5)
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HAND_Y)
const hit = new THREE.Vector3()

export function HandTracker() {
  useFrame(({ camera, pointer, raycaster }) => {
    raycaster.setFromCamera(pointer, camera)
    if (raycaster.ray.intersectPlane(plane, hit)) {
      hit.x = THREE.MathUtils.clamp(hit.x, -4.3, 4.3)
      hit.z = THREE.MathUtils.clamp(hit.z, -2.3, 2.4)
      handPos.lerp(hit, 0.5)
    }
  })
  return null
}

function useControls() {
  return useThree((s) => s.controls) as OrbitControlsImpl | null
}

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

function labelTexture(lines: [string, string]) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#fffdf8'
  g.fillRect(0, 0, 256, 128)
  g.fillStyle = '#1f2547'
  g.textAlign = 'center'
  g.font = 'bold 54px sans-serif'
  g.fillText(lines[0], 128, 62)
  g.font = '22px sans-serif'
  g.fillText(lines[1], 128, 104)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

const glass = (opacity = 0.22) => (
  <meshPhysicalMaterial color="#eaf4fa" roughness={0.05} transparent opacity={opacity} depthWrite={false} side={THREE.DoubleSide} />
)

/* =====================================================================
   Objects
   ===================================================================== */

/** 25 cm³ volumetric pipette with a pink pipette filler. Drawn lying along x, centred at 0. */
/** Where the liquid top is along the pipette (x) for a volume: tip stem → bulb → upper stem (25.00 line at x 0.55). */
function levelX(v: number) {
  if (v <= 2) return -0.85 + (v / 2) * 0.65
  if (v <= 23) return -0.2 + ((v - 2) / 21) * 0.4
  if (v <= 25) return 0.2 + ((v - 23) / 2) * 0.35
  return 0.55 + ((v - 25) / 3) * 0.25
}

function PipetteModel({ vol = 0 }: { vol?: number }) {
  const top = levelX(vol)
  const lowEnd = Math.min(top, -0.2)
  const bulbFill = vol <= 2 ? 0 : Math.min(1, (vol - 2) / 21)
  return (
    <group>
      <mesh rotation={[0, 0, Math.PI / 2]} renderOrder={3}>
        <cylinderGeometry args={[0.025, 0.025, 1.7, 12, 1, true]} />
        {glass(0.4)}
      </mesh>
      {/* bulb */}
      <mesh scale={[2.2, 1, 1]} renderOrder={3}>
        <sphereGeometry args={[0.09, 20, 14]} />
        {glass(0.35)}
      </mesh>
      {vol > 0 && (
        <>
          {/* lower stem, from the tip up */}
          <mesh rotation={[0, 0, Math.PI / 2]} position={[(-0.85 + lowEnd) / 2, 0, 0]} renderOrder={1}>
            <cylinderGeometry args={[0.018, 0.018, Math.max(0.001, lowEnd + 0.85), 8]} />
            <meshStandardMaterial color="#9ccbe8" transparent opacity={0.9} />
          </mesh>
          {bulbFill > 0 && (
            <mesh scale={[2.1 * Math.max(0.15, bulbFill), 0.95, 0.95]} position={[-0.19 * (1 - bulbFill), 0, 0]} renderOrder={1}>
              <sphereGeometry args={[0.085, 16, 12]} />
              <meshStandardMaterial color="#9ccbe8" transparent opacity={0.9} />
            </mesh>
          )}
          {top > 0.2 && (
            <mesh rotation={[0, 0, Math.PI / 2]} position={[(0.2 + top) / 2, 0, 0]} renderOrder={1}>
              <cylinderGeometry args={[0.018, 0.018, top - 0.2, 8]} />
              <meshStandardMaterial color="#9ccbe8" transparent opacity={0.9} />
            </mesh>
          )}
        </>
      )}
      {/* filler at the top end (+x) */}
      <mesh position={[0.95, 0, 0]} scale={[1.2, 1, 1]}>
        <sphereGeometry args={[0.12, 16, 12]} />
        <meshStandardMaterial color="#f2a5b8" roughness={0.7} />
      </mesh>
      {/* graduation mark */}
      <mesh position={[0.55, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.027, 0.027, 0.012, 12]} />
        <meshBasicMaterial color="#1f2547" />
      </mesh>
    </group>
  )
}

function DropperModel() {
  return (
    <group>
      <mesh position={[0, 0.25, 0]} renderOrder={3}>
        <cylinderGeometry args={[0.03, 0.012, 0.5, 12]} />
        {glass(0.45)}
      </mesh>
      <mesh position={[0, 0.58, 0]}>
        <capsuleGeometry args={[0.06, 0.12, 6, 12]} />
        <meshStandardMaterial color="#1e1f26" roughness={0.6} />
      </mesh>
    </group>
  )
}

function HeldPipette() {
  const vol = useLab((s) => s.pipetteVol)
  return <PipetteModel vol={vol} />
}

/* ---------- Pipette on the bench (pick it up) ---------- */

export function BenchPipette() {
  const t = useT()
  const held = useLab((s) => s.held)
  const prep = useLab((s) => s.prep)
  const hold = useLab((s) => s.hold)
  const setView = useLab((s) => s.setView)
  const inHand = held === 'pipette'
  const it = useInteractive(!inHand && held === null && prep === 'empty', () => {
    hold('pipette')
    setView('bench')
  })
  return (
    <group>
      {!inHand && (
        <group position={[TB.pipette.x, 0.12, TB.pipette.z]} {...it.props}>
          <PipetteModel />
          <HitBox args={[2.1, 0.3, 0.35]} position={[0, 0, 0]} />
        </group>
      )}
      <HoverRing show={it.hover} x={TB.pipette.x} z={TB.pipette.z} r={0.9} label={t('tt.hand.pipette')} labelY={0.7} />
    </group>
  )
}

/* ---------- Beaker of NaOH (fill the pipette) ---------- */

export function NaohBeaker() {
  const t = useT()
  const held = useLab((s) => s.held)
  const controls = useControls()
  const unknown = t('tt.unknown')
  const tex = useMemo(() => labelTexture(['NaOH', `${unknown} · ${SAMPLE.code}`]), [unknown])
  const it = useInteractive(held === 'pipette')
  const { x, z } = TB.naoh
  // press and hold = draw NaOH up into the pipette; let go to stop
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    const s = useLab.getState()
    if (s.held !== 'pipette') return
    e.stopPropagation()
    if (controls) controls.enabled = false
    s.setPipetteAction('draw')
    const up = () => {
      useLab.getState().setPipetteAction(null)
      if (controls) controls.enabled = true
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  return (
    <group>
      <group position={[x, 0, z]} {...it.props} onPointerDown={onDown}>
        <mesh position={[0, 0.5, 0]} renderOrder={3}>
          <cylinderGeometry args={[0.45, 0.45, 1.0, 32, 1, true]} />
          {glass(0.25)}
        </mesh>
        <mesh position={[0, 0.01, 0]}>
          <cylinderGeometry args={[0.45, 0.45, 0.02, 32]} />
          {glass(0.3)}
        </mesh>
        <mesh position={[0, 0.33, 0]} renderOrder={1}>
          <cylinderGeometry args={[0.43, 0.43, 0.64, 32]} />
          <meshPhysicalMaterial color="#dcecf6" transparent opacity={0.55} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.62, 0.452]}>
          <planeGeometry args={[0.5, 0.25]} />
          <meshStandardMaterial map={tex} roughness={0.7} />
        </mesh>
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.6} label={t('tt.hand.fill')} labelY={1.4} />
    </group>
  )
}

/* ---------- Phenolphthalein dropper bottle ---------- */

export function IndicatorBottle() {
  const t = useT()
  const held = useLab((s) => s.held)
  const prep = useLab((s) => s.prep)
  const alkaliFill = useLab((s) => s.alkaliFill)
  const hold = useLab((s) => s.hold)
  const tex = useMemo(() => labelTexture(['PP', 'phenolphthalein']), [])
  const canTake = held === null && prep === 'alkali' && alkaliFill >= 1
  const it = useInteractive(canTake, () => hold('dropper'))
  const { x, z } = TB.indicator
  return (
    <group>
      <group position={[x, 0, z]} {...it.props}>
        <mesh position={[0, 0.3, 0]}>
          <cylinderGeometry args={[0.2, 0.22, 0.6, 24]} />
          <meshPhysicalMaterial color="#8a5a2b" transparent opacity={0.75} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.3, 0.215]}>
          <planeGeometry args={[0.32, 0.16]} />
          <meshStandardMaterial map={tex} roughness={0.7} />
        </mesh>
        {held !== 'dropper' && (
          <group position={[0, 0.5, 0]}>
            <DropperModel />
          </group>
        )}
        <HitBox args={[0.5, 1.2, 0.5]} position={[0, 0.6, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.35} label={t('tt.hand.dropper')} labelY={1.4} />
    </group>
  )
}

/* ---------- What is in the hand, following the pointer ---------- */

export function HeldItem() {
  const held = useLab((s) => s.held)
  const g = useRef<THREE.Group>(null)
  useNoRaycast(g)
  useFrame(() => {
    if (g.current) g.current.position.copy(handPos)
  })
  if (!held) return null
  return (
    <group ref={g}>
      {held === 'dropper' ? (
        <DropperModel />
      ) : (
        // pipette held upright, tip at the hand point, filler on top
        <group rotation={[0, 0, Math.PI / 2]} position={[0, 0.85, 0]}>
          <HeldPipette />
        </group>
      )}
    </group>
  )
}

/* =====================================================================
   The flask: add NaOH / indicator, or drag in circles to swirl
   ===================================================================== */

export function FlaskTarget() {
  const t = useT()
  const held = useLab((s) => s.held)
  const prep = useLab((s) => s.prep)
  const alkaliFill = useLab((s) => s.alkaliFill)
  const controls = useControls()

  const onClick = () => {
    const s = useLab.getState()
    if (s.held === 'pipette') {
      if (s.prep !== 'empty') s.notify('tt.notice.flaskHasNaoh')
      else if (s.pipetteVol <= 0) s.notify('tt.notice.fillFirst')
      else s.addAlkali()
      return
    }
    if (s.held === 'dropper') {
      if (s.prep === 'alkali' && s.alkaliFill >= 1) {
        s.addIndicator()
        s.hold(null)
      } else s.notify('tt.notice.naohFirst')
      return
    }
    if (s.prep === 'ready') s.swirl()
  }
  const it = useInteractive(held !== null || prep === 'ready', onClick)

  // press and move in circles = keep swirling
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    const s = useLab.getState()
    if (s.held || s.prep !== 'ready') return
    e.stopPropagation()
    if (controls) controls.enabled = false
    let lastX = e.nativeEvent.clientX
    let lastY = e.nativeEvent.clientY
    let path = 0
    const move = (ev: PointerEvent) => {
      path += Math.hypot(ev.clientX - lastX, ev.clientY - lastY)
      lastX = ev.clientX
      lastY = ev.clientY
      if (path > 110) {
        path = 0
        useLab.getState().swirl()
      }
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      if (controls) controls.enabled = true
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const pipetteVol = useLab((s) => s.pipetteVol)
  let label = t('tt.hand.swirl')
  if (held === 'pipette') label = pipetteVol > 0 ? t('tt.hand.release') : t('tt.notice.fillFirst')
  else if (held === 'dropper') label = prep === 'alkali' && alkaliFill >= 1 ? t('tt.hand.addPP') : t('tt.notice.naohFirst')

  return (
    <group>
      <group {...it.props} onPointerDown={onDown}>
        <HitBox args={[1.6, 1.7, 1.6]} position={FLASK_CENTER.toArray()} />
      </group>
      <HoverRing show={it.hover} x={LAYOUT.buretteX} z={LAYOUT.buretteZ} r={0.95} label={label} labelY={2.0} />
    </group>
  )
}

/* =====================================================================
   The tap: drag to turn it (detents: closed, drop by drop, slow, fast)
   ===================================================================== */

const ORDER: Flow[] = ['closed', 'drop', 'slow', 'fast']

function flowAllowed(): boolean {
  const s = useLab.getState()
  if (s.prep !== 'ready') {
    s.notify('tt.notice.prepFirst')
    return false
  }
  if (!s.initial) {
    s.notify('tt.notice.initialFirst')
    return false
  }
  if (s.final) {
    s.notify('tt.notice.trialDone')
    return false
  }
  return true
}

export function TapTarget() {
  const t = useT()
  const flow = useLab((s) => s.flow)
  const controls = useControls()
  const [dragging, setDragging] = useState(false)
  const held = useLab((s) => s.held)
  const it = useInteractive(held === null)

  const onDown = (e: ThreeEvent<PointerEvent>) => {
    // holding the pipette or dropper: the click is meant for the flask below
    if (useLab.getState().held) return
    e.stopPropagation()
    if (controls) controls.enabled = false
    const startX = e.nativeEvent.clientX
    const startY = e.nativeEvent.clientY
    const startIdx = ORDER.indexOf(useLab.getState().flow)
    let moved = false
    setDragging(true)
    const move = (ev: PointerEvent) => {
      // drag right or down to open more, left or up to close
      const d = ev.clientX - startX + (ev.clientY - startY)
      if (Math.abs(d) > 6) moved = true
      if (!moved) return
      const idx = THREE.MathUtils.clamp(startIdx + Math.round(d / 60), 0, 3)
      const want = ORDER[idx]
      if (want !== useLab.getState().flow) {
        if (want === 'closed' || flowAllowed()) useLab.getState().setFlow(want)
      }
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      if (controls) controls.enabled = true
      setDragging(false)
      // a tap without dragging: open one step more (closed → drop → slow → fast → closed)
      if (!moved) {
        const s = useLab.getState()
        const next = ORDER[(ORDER.indexOf(s.flow) + 1) % 4]
        if (next === 'closed' || flowAllowed()) s.setFlow(next)
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const show = it.hover || dragging
  return (
    <group>
      <group
        {...it.props}
        onPointerDown={onDown}
        onClick={(e) => {
          if (!useLab.getState().held) e.stopPropagation()
        }}
      >
        <HitBox args={[1.0, 0.45, 0.5]} position={[LAYOUT.buretteX + 0.2, LAYOUT.tapY, LAYOUT.buretteZ]} />
      </group>
      {show && (
        <Tag position={[LAYOUT.buretteX + 1.15, LAYOUT.tapY + 0.15, LAYOUT.buretteZ]}>
          {t(`ctl.flow.${flow}`)} · <span className="font-normal text-ink-soft">{t('tt.hand.tap')}</span>
        </Tag>
      )}
    </group>
  )
}

/* =====================================================================
   The burette: click it to write down the reading you see from where you are
   ===================================================================== */

export function BuretteTarget() {
  const t = useT()
  const prep = useLab((s) => s.prep)
  const initial = useLab((s) => s.initial)
  const final = useLab((s) => s.final)
  const flow = useLab((s) => s.flow)
  const reading = useLab((s) => s.reading)
  const canInitial = prep === 'ready' && !initial
  const canFinal = !!initial && !final && flow === 'closed' && reading > 0
  const held = useLab((s) => s.held)
  const it = useInteractive(held === null, () => {
    const s = useLab.getState()
    if (recordFromEye()) return
    if (s.prep !== 'ready') s.notify('tt.notice.prepFirst')
    else if (s.initial && !s.final && s.flow !== 'closed') s.notify('tt.notice.closeTap')
    else if (s.initial && !s.final && s.reading === 0) s.notify('tt.notice.titrateFirst')
  })
  const { scaleBottomY, scaleTopY } = LAYOUT
  const h = scaleTopY - scaleBottomY + 0.4
  const label = canInitial ? t('tt.hand.readInitial') : canFinal ? t('tt.hand.readFinal') : t('tt.hand.burette')
  return (
    <group>
      <group {...it.props}>
        <HitBox args={[0.45, h, 0.45]} position={[LAYOUT.buretteX, (scaleTopY + scaleBottomY) / 2, LAYOUT.buretteZ]} />
      </group>
      {it.hover && (
        <Tag position={[LAYOUT.buretteX - 0.95, readingToY(reading), LAYOUT.buretteZ]}>
          <span className="text-ink">{label}</span>
        </Tag>
      )}
    </group>
  )
}

/** Clears the "notice" after a few seconds. */
export function NoticeTimer() {
  const notice = useLab((s) => s.notice)
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => {
      if (useLab.getState().notice?.at === notice.at) useLab.setState({ notice: null })
    }, 3200)
    return () => window.clearTimeout(timer)
  }, [notice])
  return null
}
