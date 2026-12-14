import { create } from 'zustand'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useT } from '../../i18n/useLang'
import { useAlkali, type MetalId } from '../../store/alkali'
import { Tag } from '../lab/Apparatus'
import {
  AK,
  Beaker,
  FORCEPS_REST,
  Forceps,
  Goggles,
  Heater,
  KNIFE_REST,
  Knife,
  LitmusBox,
  ReagentBottle,
  TileBase,
} from './AlkaliApparatus'
import { METAL_COLOR, pieceSize, waterSurface } from './AlkaliDynamics'

/* =====================================================================
   Hands-on helpers: the 3D cursor, hover/click handling, hover rings
   ===================================================================== */

/** Height at which held things float (above the trough rim). */
export const HOLD_Y = 1.25
/** Where the pointer is in the lab, on the "hand" plane. Updated every frame. */
export const cursor3d = new THREE.Vector3(0, HOLD_Y, 2)
/** Last position of the metal piece (so the drop starts from the hand). */
export const lastPiecePos = new THREE.Vector3()

const holdPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -HOLD_Y)
const tmpHit = new THREE.Vector3()

export function CursorTracker() {
  useFrame(({ camera, pointer, raycaster }) => {
    raycaster.setFromCamera(pointer, camera)
    if (raycaster.ray.intersectPlane(holdPlane, tmpHit)) {
      // keep it over the bench
      tmpHit.x = THREE.MathUtils.clamp(tmpHit.x, -4.4, 4.4)
      tmpHit.z = THREE.MathUtils.clamp(tmpHit.z, -2.3, 2.4)
      cursor3d.lerp(tmpHit, 0.5)
    }
  })
  return null
}

/** Hover + click for a 3D object. Ignores clicks that were really camera drags. */
export function useInteractive(enabled: boolean, onClick?: () => void) {
  const [hover, setHover] = useState(false)
  useEffect(() => {
    if (!enabled && hover) {
      setHover(false)
      document.body.style.cursor = ''
    }
  }, [enabled, hover])
  useEffect(() => () => void (document.body.style.cursor = ''), [])
  const props = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      if (!enabled) return
      e.stopPropagation()
      setHover(true)
      document.body.style.cursor = 'pointer'
    },
    onPointerOut: () => {
      setHover(false)
      document.body.style.cursor = ''
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      if (!enabled || !onClick) return
      if (e.delta > 10) return // that was a drag to rotate the camera
      e.stopPropagation()
      onClick()
    },
  }
  return { hover: hover && enabled, props }
}

/** Glowing gold ring on the bench + a hint label, shown while hovering something you can use. */
/** Where on the bench the pointer is hovering something usable (x, z), so fixed labels there can step aside. */
export const useHoverSpot = create<{ spot: { x: number; z: number; id: number } | null }>(() => ({ spot: null }))
let spotSeq = 0

/** A "show all labels" name tag that hides while the same object shows its hover hint (no double names). */
export function LabLabel({ position, children }: { position: [number, number, number]; children: React.ReactNode }) {
  const near = useHoverSpot((s) => !!s.spot && Math.hypot(s.spot.x - position[0], s.spot.z - position[2]) < 1.0)
  if (near) return null
  return <Tag position={position}>{children}</Tag>
}

export function HoverRing({
  show,
  x,
  z,
  r,
  label,
  labelY = 1.2,
}: {
  show: boolean
  x: number
  z: number
  r: number
  label?: string
  labelY?: number
}) {
  const ring = useRef<THREE.Mesh>(null)
  useEffect(() => {
    if (!show) return
    const id = ++spotSeq
    useHoverSpot.setState({ spot: { x, z, id } })
    return () => {
      if (useHoverSpot.getState().spot?.id === id) useHoverSpot.setState({ spot: null })
    }
  }, [show, x, z])
  useFrame(({ clock }) => {
    if (ring.current) ring.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 6) * 0.04)
  })
  if (!show) return null
  return (
    <group>
      <mesh ref={ring} position={[x, 0.012, z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={5} raycast={() => null}>
        <ringGeometry args={[r * 0.88, r, 48]} />
        <meshBasicMaterial color="#c98b2b" transparent opacity={0.85} depthWrite={false} />
      </mesh>
      {label && (
        <Tag position={[x, labelY, z]}>
          <span className="text-ink">{label}</span>
        </Tag>
      )}
    </group>
  )
}

/** Makes every mesh inside a group ignore clicks (for things held in the hand). */
function useNoRaycast(ref: React.RefObject<THREE.Object3D | null>) {
  useLayoutEffect(() => {
    ref.current?.traverse((o) => {
      o.raycast = () => {}
    })
  })
}

/** Invisible but clickable volume (targets like "the water" or "the filter paper"). */
function HitBox({ args, position }: { args: [number, number, number]; position: [number, number, number] }) {
  return (
    <mesh position={position}>
      <boxGeometry args={args} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  )
}

function useControls() {
  return useThree((s) => s.controls) as OrbitControlsImpl | null
}

/* =====================================================================
   Goggles on the bench: click to put them on
   ===================================================================== */

export function HandsGoggles() {
  const t = useT()
  const on = useAlkali((s) => s.goggles)
  const toggle = useAlkali((s) => s.toggleGoggles)
  const { hover, props } = useInteractive(!on, toggle)
  if (on) return null
  return (
    <group>
      <group {...props}>
        <Goggles />
        <HitBox args={[0.8, 0.4, 0.6]} position={[AK.goggles.x, 0.18, AK.goggles.z]} />
      </group>
      <HoverRing show={hover} x={AK.goggles.x} z={AK.goggles.z} r={0.5} label={t('ak.hand.goggles')} labelY={0.7} />
    </group>
  )
}

/* =====================================================================
   Bottles: click to open; click the open one to take out a lump
   ===================================================================== */

function HandsBottle({ id, x, z }: { id: MetalId; x: number; z: number }) {
  const t = useT()
  const metal = useAlkali((s) => s.metal)
  const stage = useAlkali((s) => s.stage)
  const held = useAlkali((s) => s.held)
  const reacting = useAlkali((s) => s.reacting)
  const open = metal === id && stage === 'inBottle'

  const canOpen = !reacting && (stage === 'none' || stage === 'inBottle' || stage === 'dropped') && held !== 'piece' && held !== 'knife'
  const enabled = canOpen && (!open || held === null || held === 'forceps')

  const onClick = () => {
    const s = useAlkali.getState()
    if (open) {
      s.takeOut(s.held === 'forceps' ? 'forceps' : 'hand')
      return
    }
    if (s.stage === 'dropped') s.nextMetal()
    useAlkali.getState().pickMetal(id)
  }
  const { hover, props } = useInteractive(enabled, onClick)
  const label = open ? t('ak.hand.takeOut') : t('ak.hand.open').replace('{m}', t(`ak.metal.${id}`))
  return (
    <group>
      <group {...props}>
        <ReagentBottle id={id} x={x} z={z} open={open} />
      </group>
      <HoverRing show={hover} x={x} z={z} r={0.42} label={label} labelY={1.45} />
    </group>
  )
}

export function HandsBottles() {
  return (
    <>
      {AK.bottles.map((b) => (
        <HandsBottle key={b.id} id={b.id as MetalId} x={b.x} z={b.z} />
      ))}
    </>
  )
}

/* =====================================================================
   Tile with forceps and knife you can pick up; click the tile to put down
   ===================================================================== */

export function HandsTile() {
  const t = useT()
  const held = useAlkali((s) => s.held)
  const pieceBy = useAlkali((s) => s.pieceBy)
  const reacting = useAlkali((s) => s.reacting)
  const hold = useAlkali((s) => s.hold)
  const putDown = useAlkali((s) => s.putDown)

  const forcepsInHand = held === 'forceps' || (held === 'piece' && pieceBy === 'forceps')
  const knifeInHand = held === 'knife'

  const forceps = useInteractive(!reacting && held === null, () => hold('forceps'))
  const knife = useInteractive(!reacting && held === null, () => hold('knife'))
  const tile = useInteractive(held === 'forceps' || held === 'knife', putDown)

  return (
    <group>
      <group {...tile.props}>
        <TileBase />
      </group>
      {!forcepsInHand && (
        <group {...forceps.props}>
          <Forceps position={FORCEPS_REST} rotationY={-0.15} />
          <HitBox args={[0.9, 0.12, 0.25]} position={[FORCEPS_REST[0], 0.08, FORCEPS_REST[2]]} />
        </group>
      )}
      {!knifeInHand && (
        <group {...knife.props}>
          <Knife position={KNIFE_REST} rotationY={0.25} />
          <HitBox args={[1.0, 0.12, 0.25]} position={[KNIFE_REST[0], 0.08, KNIFE_REST[2]]} />
        </group>
      )}
      <HoverRing show={forceps.hover} x={FORCEPS_REST[0]} z={FORCEPS_REST[2]} r={0.5} label={t('ak.hand.forceps')} labelY={0.5} />
      <HoverRing show={knife.hover} x={KNIFE_REST[0]} z={KNIFE_REST[2]} r={0.5} label={t('ak.hand.knife')} labelY={0.5} />
      <HoverRing show={tile.hover} x={AK.tile.x} z={AK.tile.z} r={0.75} label={t('ak.hand.putDown')} labelY={0.6} />
    </group>
  )
}

/** The forceps or knife in the student's hand, following the pointer. */
export function HeldTool() {
  const held = useAlkali((s) => s.held)
  const pieceBy = useAlkali((s) => s.pieceBy)
  const g = useRef<THREE.Group>(null)
  useNoRaycast(g)
  const show =
    held === 'forceps' || held === 'knife' || held === 'litmus' || (held === 'piece' && pieceBy === 'forceps')
  useFrame(() => {
    if (g.current) g.current.position.copy(cursor3d)
  })
  if (!show) return null
  return (
    <group ref={g}>
      {held === 'litmus' ? (
        // a red litmus strip held upright
        <mesh position={[0, 0.2, 0]} rotation={[0, 0.4, 0.15]}>
          <boxGeometry args={[0.07, 0.42, 0.012]} />
          <meshStandardMaterial color="#d9475a" roughness={0.9} />
        </mesh>
      ) : held === 'knife' ? (
        // blade pointing down to the bench
        <group rotation={[0, 0.3, -1.05]} position={[0.32, 0.12, 0]}>
          <Knife />
        </group>
      ) : (
        // forceps tip at the cursor, handle up and to the right
        <group rotation={[0, 0.35, 0.95]} position={[0.33, 0.24, 0]}>
          <Forceps />
        </group>
      )}
    </group>
  )
}

/* =====================================================================
   Hot plate: drag the knob to set the temperature; hold the beaker to pour
   ===================================================================== */

const KNOB_LOCAL: [number, number, number] = [0.32, 0.12, 0.53]
const BEAKER_REST = new THREE.Vector3(AK.heater.x, 0.25, AK.heater.z)
const BEAKER_POUR = new THREE.Vector3(AK.trough.x - AK.trough.w / 2 - 0.15, 1.15, AK.trough.z + 0.1)

export function HandsHotPlate() {
  const t = useT()
  const heaterT = useAlkali((s) => s.heaterTempC)
  const setHeaterTemp = useAlkali((s) => s.setHeaterTemp)
  const pouring = useAlkali((s) => s.pouring)
  const stage = useAlkali((s) => s.stage)
  const held = useAlkali((s) => s.held)
  const controls = useControls()
  const [dragging, setDragging] = useState(false)
  const knob = useInteractive(!pouring)

  const onKnobDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (controls) controls.enabled = false
    setDragging(true)
    const startX = e.nativeEvent.clientX
    const startT = useAlkali.getState().heaterTempC
    const move = (ev: PointerEvent) => setHeaterTemp(startT + (ev.clientX - startX) * 0.25)
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      if (controls) controls.enabled = true
      setDragging(false)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const onKnobClick = (e: ThreeEvent<MouseEvent>) => {
    // a tap without dragging nudges the temperature up by 5 °C (handy on phones)
    e.stopPropagation()
    if (e.delta < 4) setHeaterTemp(useAlkali.getState().heaterTempC + 5 > 80 ? 20 : useAlkali.getState().heaterTempC + 5)
  }
  const angle = -((heaterT - 20) / 60) * Math.PI * 1.5 + Math.PI * 0.75

  // beaker: press and hold to pour
  const canPour = stage !== 'dropped' && held === null
  const beaker = useInteractive(canPour && !pouring)
  const onBeakerDown = (e: ThreeEvent<PointerEvent>) => {
    if (!canPour) return
    e.stopPropagation()
    if (controls) controls.enabled = false
    useAlkali.getState().startPour()
    const up = () => {
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      useAlkali.getState().stopPour()
      if (controls) controls.enabled = true
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const bg = useRef<THREE.Group>(null)
  const stream = useRef<THREE.Mesh>(null)
  const k = useRef(0)
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1)
    const s = useAlkali.getState()
    k.current += ((s.pouring ? 1 : 0) - k.current) * (1 - Math.exp(-dt * 6))
    if (bg.current) {
      bg.current.position.lerpVectors(BEAKER_REST, BEAKER_POUR, k.current)
      bg.current.rotation.z = -1.25 * k.current
    }
    const flowing = s.pouring && k.current > 0.85
    if (flowing) s.pourTick(dt)
    if (stream.current) {
      stream.current.visible = flowing
      const top = 1.32
      const bottom = waterSurface.y
      const h = Math.max(0.05, top - bottom)
      stream.current.scale.set(1, h, 1)
      stream.current.position.set(BEAKER_POUR.x + 0.42, bottom + h / 2, BEAKER_POUR.z)
    }
  })

  return (
    <group>
      <Heater tempC={heaterT} showBeaker={false} showKnob={false} />
      {/* knob */}
      <group position={[AK.heater.x + KNOB_LOCAL[0], KNOB_LOCAL[1], AK.heater.z + KNOB_LOCAL[2]]}>
        <mesh
          rotation={[Math.PI / 2, angle, 0]}
          {...knob.props}
          onPointerDown={onKnobDown}
          onClick={onKnobClick}
        >
          <cylinderGeometry args={[0.09, 0.09, 0.06, 24]} />
          <meshStandardMaterial color={knob.hover || dragging ? '#c98b2b' : '#1f2547'} />
        </mesh>
        <mesh rotation={[0, 0, angle]} position={[0, 0, 0.035]}>
          <boxGeometry args={[0.02, 0.12, 0.01]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      </group>
      {(knob.hover || dragging) && (
        <Tag position={[AK.heater.x + 0.3, 0.55, AK.heater.z + 0.7]}>
          {heaterT} °C · <span className="font-normal text-ink-soft">{t('ak.hand.knob')}</span>
        </Tag>
      )}

      {/* beaker of water from the hot plate */}
      <group ref={bg} position={BEAKER_REST.toArray()} {...beaker.props} onPointerDown={onBeakerDown}>
        <Beaker tempC={heaterT} />
      </group>
      <HoverRing show={beaker.hover} x={AK.heater.x} z={AK.heater.z} r={0.45} label={t('ak.hand.pour')} labelY={1.55} />
      <mesh ref={stream} visible={false} renderOrder={4} raycast={() => null}>
        <cylinderGeometry args={[0.035, 0.05, 1, 12]} />
        <meshPhysicalMaterial color="#8fcbe6" transparent opacity={0.7} depthWrite={false} />
      </mesh>
    </group>
  )
}

/* =====================================================================
   Targets: the water (drop in), the filter paper (dry), the drain (empty)
   ===================================================================== */

export function HandsTargets() {
  const t = useT()
  const held = useAlkali((s) => s.held)
  const stage = useAlkali((s) => s.stage)
  const volumeL = useAlkali((s) => s.volumeL)
  const pouring = useAlkali((s) => s.pouring)
  const place = useAlkali((s) => s.placePiece)
  const empty = useAlkali((s) => s.emptyTrough)

  const dip = useAlkali((s) => s.dipLitmus)
  const reacting = useAlkali((s) => s.reacting)
  const water = useInteractive(held === 'piece' || (held === 'litmus' && !reacting), () =>
    held === 'litmus' ? dip() : place('water'),
  )
  const filter = useInteractive(held === 'piece', () => place('filter'))
  const drain = useInteractive(volumeL > 0 && stage !== 'dropped' && !pouring && held === null, empty)

  const { x, z, w, d, h } = AK.trough
  const drainPos: [number, number, number] = [x + w / 2 + 0.06, 0.12, z + d / 2 - 0.15]
  return (
    <group>
      <group {...water.props}>
        <HitBox args={[w, h, d]} position={[x, h / 2, z]} />
      </group>
      <HoverRing
        show={water.hover}
        x={x}
        z={z}
        r={1.0}
        label={volumeL <= 0 ? t('ak.drop.noWater') : held === 'litmus' ? t('ak.hand.dip') : t('ak.hand.drop')}
        labelY={1.55}
      />
      <group {...filter.props}>
        <HitBox args={[0.85, 0.2, 0.85]} position={[AK.filter.x, 0.06, AK.filter.z]} />
      </group>
      <HoverRing show={filter.hover} x={AK.filter.x} z={AK.filter.z} r={0.48} label={t('ak.hand.dry')} labelY={0.55} />

      {/* drain tap on the side of the trough */}
      <group position={drainPos} {...drain.props}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.045, 0.045, 0.14, 16]} />
          <meshStandardMaterial color={drain.hover ? '#c98b2b' : '#c2364d'} />
        </mesh>
      </group>
      {drain.hover && (
        <Tag position={[drainPos[0] + 0.2, 0.45, drainPos[2]]}>
          <span className="text-ink">{t('ak.hand.empty')}</span>
        </Tag>
      )}
    </group>
  )
}

/* =====================================================================
   Red litmus paper: pick a strip, dip it in the water
   ===================================================================== */

export function HandsLitmus() {
  const t = useT()
  const held = useAlkali((s) => s.held)
  const reacting = useAlkali((s) => s.reacting)
  const last = useAlkali((s) => s.lastLitmus)
  const hold = useAlkali((s) => s.hold)
  const it = useInteractive(held === null && !reacting, () => hold('litmus'))
  const [showTag, setShowTag] = useState(false)
  useEffect(() => {
    if (!last) return
    setShowTag(true)
    const timer = window.setTimeout(() => setShowTag(false), 6000)
    return () => window.clearTimeout(timer)
  }, [last])

  // the used strip lies on the bench in front of the trough, showing its colour
  const stripPos: [number, number, number] = [AK.trough.x + 1.0, 0.01, AK.trough.z + AK.trough.d / 2 + 0.22]
  return (
    <group>
      <group {...it.props}>
        <LitmusBox />
        <HitBox args={[0.6, 0.45, 0.45]} position={[AK.litmus.x, 0.2, AK.litmus.z]} />
      </group>
      <HoverRing show={it.hover} x={AK.litmus.x} z={AK.litmus.z} r={0.4} label={t('ak.hand.litmus')} labelY={0.6} />
      {last && (
        <group position={stripPos}>
          <mesh rotation={[-Math.PI / 2, 0, 0.3]} raycast={() => null}>
            <planeGeometry args={[0.07, 0.42]} />
            {/* bottom part dipped: blue in an alkali, red in plain water */}
            <meshStandardMaterial color={last.color === 'blue' ? '#3b6fd8' : '#d9475a'} roughness={0.9} />
          </mesh>
          {showTag && (
            <Tag position={[0, 0.35, 0]}>
              {last.color === 'blue' ? t('ak.litmus.blue') : t('ak.litmus.red')}
            </Tag>
          )}
        </group>
      )}
    </group>
  )
}

/* =====================================================================
   The metal: a stick you cut with the knife, and the piece you carry
   ===================================================================== */

const LUMP_LEN = 0.38
const LUMP_CENTER = new THREE.Vector3(AK.tile.x + 0.42, 0.11, AK.tile.z - 0.02)
export const PIECE_SPOT_TILE = new THREE.Vector3(AK.tile.x - 0.15, 0.1, AK.tile.z + 0.22)
export const PIECE_SPOT_FILTER = new THREE.Vector3(AK.filter.x, 0.08, AK.filter.z)

/** Cut position (distance from the right end) → piece size in mm. */
function cutToMm(d: number) {
  return Math.round(2 + ((d - 0.03) / 0.33) * 10)
}
function mmToCut(mm: number) {
  return 0.03 + ((mm - 2) / 10) * 0.33
}

function bottleSpot(m: MetalId) {
  const b = AK.bottles.find((x) => x.id === m)!
  return new THREE.Vector3(b.x, 0.22, b.z)
}

/** Moves a group to `target` along an arc when the target changes; follows `follow` while set. */
function useArc(target: THREE.Vector3, follow: THREE.Vector3 | null, height = 0.8, seconds = 0.8) {
  const ref = useRef<THREE.Group>(null)
  const from = useRef(target.clone())
  const to = useRef(target.clone())
  const tt = useRef(1)
  const key = target.toArray().map((v) => v.toFixed(3)).join(',') + (follow ? ':f' : '')
  useEffect(() => {
    from.current.copy(ref.current ? ref.current.position : target)
    to.current.copy(target)
    tt.current = from.current.distanceTo(to.current) < 0.001 ? 1 : 0
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useFrame((_, dt) => {
    const g = ref.current
    if (!g) return
    if (follow) {
      g.position.copy(follow)
      return
    }
    if (tt.current < 1) {
      tt.current = Math.min(1, tt.current + dt / seconds)
      const e = tt.current < 0.5 ? 2 * tt.current * tt.current : 1 - Math.pow(-2 * tt.current + 2, 2) / 2
      g.position.lerpVectors(from.current, to.current, e)
      g.position.y += Math.sin(Math.PI * tt.current) * height
    } else g.position.copy(to.current)
  })
  return ref
}

export function HandsLump() {
  const t = useT()
  const metal = useAlkali((s) => s.metal)
  const stage = useAlkali((s) => s.stage)
  const held = useAlkali((s) => s.held)
  const sizeMm = useAlkali((s) => s.sizeMm)
  const cut = useAlkali((s) => s.cutPiece)
  const target = useMemo(() => (metal && stage === 'inBottle' ? bottleSpot(metal) : LUMP_CENTER), [metal, stage])
  const ref = useArc(target, null, 1.0, 1.0)
  const [cutD, setCutD] = useState<number | null>(null)
  const canCut = stage === 'onTile' && held === 'knife'
  const it = useInteractive(canCut, () => {
    if (cutD !== null) cut(cutToMm(cutD))
  })
  useEffect(() => {
    if (!canCut) setCutD(null)
  }, [canCut])

  if (!metal || stage === 'none') return null
  const afterCut = stage !== 'inBottle' && stage !== 'onTile'
  const len = afterCut ? Math.max(0.12, LUMP_LEN - mmToCut(sizeMm)) : LUMP_LEN
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    if (!canCut || !ref.current) return
    const right = ref.current.position.x + LUMP_LEN / 2
    setCutD(THREE.MathUtils.clamp(right - e.point.x, 0.03, 0.36))
  }
  return (
    <group ref={ref} position={target.toArray()}>
      <group {...it.props} onPointerMove={onMove}>
        <mesh castShadow position={[-(LUMP_LEN - len) / 2, 0, 0]}>
          <boxGeometry args={[len, 0.13, 0.18]} />
          {/* oily, dull grey straight out of the paraffin */}
          <meshStandardMaterial color={METAL_COLOR[metal]} metalness={0.3} roughness={0.6} />
        </mesh>
      </group>
      {stage === 'onTile' && (
        <mesh position={[0, -0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <circleGeometry args={[0.26, 24]} />
          <meshStandardMaterial color="#f1dc8f" transparent opacity={0.45} depthWrite={false} />
        </mesh>
      )}
      {canCut && cutD !== null && it.hover && (
        <group>
          <mesh position={[LUMP_LEN / 2 - cutD, 0.02, 0]} raycast={() => null}>
            <boxGeometry args={[0.008, 0.2, 0.26]} />
            <meshBasicMaterial color="#d8343f" />
          </mesh>
          <Tag position={[LUMP_LEN / 2 - cutD / 2, 0.32, 0]}>
            ≈ {cutToMm(cutD)} mm · <span className="font-normal text-ink-soft">{t('ak.hand.cutHere')}</span>
          </Tag>
        </group>
      )}
    </group>
  )
}

export function HandsPiece() {
  const t = useT()
  const metal = useAlkali((s) => s.metal)
  const stage = useAlkali((s) => s.stage)
  const held = useAlkali((s) => s.held)
  const sizeMm = useAlkali((s) => s.sizeMm)
  const reacting = useAlkali((s) => s.reacting)
  const pick = useAlkali((s) => s.pickPiece)

  const inHand = held === 'piece'
  const target = stage === 'dried' ? PIECE_SPOT_FILTER : PIECE_SPOT_TILE
  // while held, the piece hangs just under the forceps tip (or the fingers)
  const followAt = useMemo(() => new THREE.Vector3(), [])
  const ref = useArc(target, inHand ? followAt : null, 0.6, 0.7)
  useFrame(() => {
    followAt.copy(cursor3d).add(new THREE.Vector3(0, -0.05, 0))
    if (ref.current) lastPiecePos.copy(ref.current.position)
  })
  const it = useInteractive(!inHand && held !== 'knife' && !reacting, pick)

  if (!metal || (stage !== 'cut' && stage !== 'dried')) return null
  const s = pieceSize(sizeMm)
  const shiny = stage === 'dried'
  return (
    <group>
      <group ref={ref} position={LUMP_CENTER.toArray()}>
        <group {...it.props}>
          <mesh castShadow>
            <boxGeometry args={[s, s * 0.8, s]} />
            <meshStandardMaterial
              color={shiny ? '#eef1f5' : '#cfc7a6'}
              metalness={shiny ? 0.35 : 0.2}
              roughness={shiny ? 0.18 : 0.55}
              emissive={shiny ? '#3a3f4a' : '#000000'}
            />
          </mesh>
          {/* bigger invisible grab area so small pieces are easy to click */}
          <HitBox args={[0.3, 0.2, 0.3]} position={[0, 0, 0]} />
        </group>
      </group>
      <HoverRing
        show={it.hover}
        x={target.x}
        z={target.z}
        r={0.3}
        label={t('ak.hand.pickPiece')}
        labelY={0.5}
      />
    </group>
  )
}
