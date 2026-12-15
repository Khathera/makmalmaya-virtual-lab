import { ContactShadows, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useT } from '../../i18n/useLang'
import { gasOf, productAt, SOLUTION_COLOUR, SOLUTIONS, type ElectrodeId, type Side, type Solution } from '../../sim/electro'
import { mix } from '../../sim/salt'
import { pop, startHiss, unlockAudio, type Hiss } from '../../sim/sound'
import { CELL_CAP, FILL_LINE, isRunning, useElectro, type ElHeld, type ElView } from '../../store/electro'
import type { ThreeEvent } from '@react-three/fiber'
import { AlkaliBench, Goggles } from '../alkali/AlkaliApparatus'
import { HoverRing, LabLabel, useInteractive } from '../alkali/AlkaliInteract'
import { Tag } from '../lab/Apparatus'

/* =====================================================================
   Layout (scene units, bench top y = 0)
   ===================================================================== */

const CELL = { x: 0, z: 0, r: 0.66, h: 1.05, baseY: 0.22, level: 0.88 }
const POST_X: Record<Side, number> = { anode: -0.3, cathode: 0.3 }
const ELECTRODE_TOP = 0.62
const TUBE_C = { r: 0.1, bottom: 0.3, top: 1.12 }
export const EL = {
  supply: { x: -2.35, z: -0.35 },
  bottles: { x0: -3.25, dx: 0.6, z: 1.7 },
  tray: { x: 1.95, z: 0.95 },
  rack: { x: 1.75, z: -0.55 },
  testers: { x: 2.75, z: -0.45 },
  sandpaper: { x: 3.35, z: 0.55 },
  goggles: { x: 3.05, z: 1.75 },
  notebook: { x: 0.45, z: 1.6 },
}
const TRAY_SLOT: Record<ElectrodeId, number> = { carbonA: -0.45, carbonB: -0.18, copper: 0.12, key: 0.45 }
const TESTER_X = { glowing: -0.32, lighted: 0, litmus: 0.34 }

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

/** Liquid colour of the cell right now. */
function useCellColour() {
  const solution = useElectro((s) => s.solution)
  const fade = useElectro((s) => s.fade)
  const cuTint = useElectro((s) => s.cuTint)
  const feTint = useElectro((s) => s.feTint)
  if (!solution) return null
  let c = SOLUTION_COLOUR[solution]
  if (solution === 'CuSO4') c = mix(c, '#dcecf5', fade)
  if (cuTint > 0) c = mix(c, '#5aa7e6', cuTint * 0.6)
  if (feTint > 0) c = mix(c, '#a9c98a', feTint * 0.7)
  return c
}

/* =====================================================================
   The hand: where held things float
   ===================================================================== */

const HAND_Y = 1.6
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

function HeldThing() {
  const held = useElectro((s) => s.held)
  const g = useRef<THREE.Group>(null)
  useNoRaycast(g)
  useFrame(() => {
    if (g.current) g.current.position.copy(hand)
  })
  if (!held) return null
  return (
    <group ref={g}>
      <group position={[0, -0.4, 0]}>
        <HeldModel held={held} />
      </group>
    </group>
  )
}

function HeldModel({ held }: { held: NonNullable<ElHeld> }) {
  if (held === 'tube') return <TestTubeModel fill={0} gas={null} />
  if (held === 'glowing' || held === 'lighted') return <Splint kind={held} />
  if (held === 'litmus') return <LitmusStrip colour="#3b6fd8" />
  if (held === 'sandpaper') return <Sandpaper />
  return <ElectrodeModel id={held} />
}

/* =====================================================================
   Electrodes
   ===================================================================== */

const COPPER = '#cf7438'

function ElectrodeModel({ id, side }: { id: ElectrodeId; side?: Side }) {
  const deposit = useElectro((s) => s.deposit[id])
  const dissolved = useElectro((s) => s.dissolved[id])
  const quality = useElectro((s) => s.plateQuality)
  const cleaned = useElectro((s) => s.keyCleaned)
  const len = ELECTRODE_TOP - 0.02
  const coat = Math.min(1, deposit)
  void side

  if (id === 'carbonA' || id === 'carbonB') {
    // grey graphite; a cathode in CuSO4 turns brown as copper is deposited
    return (
      <group>
        <mesh position={[0, len / 2, 0]} castShadow>
          <cylinderGeometry args={[0.045, 0.045, len, 16]} />
          <meshStandardMaterial color={mix('#3a3d44', COPPER, coat * 0.95)} roughness={0.85 - coat * 0.3} metalness={coat * 0.2} />
        </mesh>
      </group>
    )
  }
  if (id === 'copper') {
    const thin = 1 - dissolved * 0.65
    return (
      <mesh position={[0, len / 2, 0]} scale={[thin, 1 - dissolved * 0.15, 1 + coat * 0.6]} castShadow>
        <boxGeometry args={[0.16, len, 0.025]} />
        <meshStandardMaterial color={COPPER} roughness={0.4} metalness={0.25} />
      </mesh>
    )
  }
  // the iron key, standing on its tip with the ring at the top
  const base = cleaned ? '#c9ccd2' : '#8f8a80'
  const corroded = 1 - dissolved * 0.3
  const plated = quality === 'powdery' ? '#6b3a1f' : COPPER
  const look = mix(dissolved > 0 ? mix(base, '#5c5446', dissolved) : base, plated, quality === 'patchy' ? coat * 0.5 : coat)
  const mat = (
    <meshStandardMaterial
      color={look}
      roughness={quality === 'powdery' ? 0.95 : 0.35 + (1 - coat) * 0.2}
      metalness={quality === 'powdery' ? 0.05 : 0.25}
    />
  )
  return (
    <group scale={corroded * 0.82}>
      <mesh position={[0, 0.3, 0]} castShadow>
        <boxGeometry args={[0.05, 0.42, 0.03]} />
        {mat}
      </mesh>
      {[0.12, 0.2].map((y) => (
        <mesh key={y} position={[0.05, y, 0]}>
          <boxGeometry args={[0.06, 0.05, 0.03]} />
          {mat}
        </mesh>
      ))}
      <mesh position={[0, 0.6, 0]}>
        <torusGeometry args={[0.1, 0.03, 10, 28]} />
        {mat}
      </mesh>
      {/* patches of bare iron when the key wasn't cleaned */}
      {quality === 'patchy' && coat > 0.2 && (
        <>
          <mesh position={[0.027, 0.36, 0]}>
            <boxGeometry args={[0.005, 0.1, 0.028]} />
            <meshStandardMaterial color="#8f8a80" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.6, 0.032]}>
            <sphereGeometry args={[0.035, 10, 8]} />
            <meshStandardMaterial color="#8f8a80" roughness={0.9} />
          </mesh>
        </>
      )}
    </group>
  )
}

/* =====================================================================
   Tools
   ===================================================================== */

function TestTubeModel({ fill, gas }: { fill: number; gas: string | null }) {
  const h = TUBE_C.top - TUBE_C.bottom
  const gasLen = Math.max(0.001, fill * (h - 0.08))
  return (
    <group>
      <mesh position={[0, h / 2, 0]} renderOrder={4}>
        <cylinderGeometry args={[TUBE_C.r, TUBE_C.r, h, 24, 1, true]} />
        {glass(0.28)}
      </mesh>
      <mesh position={[0, h, 0]} renderOrder={4}>
        <sphereGeometry args={[TUBE_C.r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        {glass(0.28)}
      </mesh>
      {/* gas pushes the liquid down from the closed top */}
      {fill > 0.01 && (
        <mesh position={[0, h - gasLen / 2, 0]} renderOrder={5}>
          <cylinderGeometry args={[TUBE_C.r * 0.93, TUBE_C.r * 0.93, gasLen, 20]} />
          <meshBasicMaterial color={gas === 'Cl2' ? '#d6e86a' : '#ffffff'} transparent opacity={gas === 'Cl2' ? 0.55 : 0.35} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}

function Splint({ kind, lit = true, big = false }: { kind: 'glowing' | 'lighted'; lit?: boolean; big?: boolean }) {
  const flame = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (flame.current) flame.current.scale.y = (big ? 1.8 : 1) * (1 + Math.sin(clock.elapsedTime * 22) * 0.12)
  })
  return (
    <group rotation={[0, 0, 0.12]}>
      <mesh position={[0, 0.4, 0]} castShadow>
        <boxGeometry args={[0.035, 0.75, 0.012]} />
        <meshStandardMaterial color="#d9b57a" roughness={0.9} />
      </mesh>
      {lit && kind === 'glowing' && (
        <mesh position={[0, 0.02, 0]}>
          <sphereGeometry args={[0.03, 10, 8]} />
          <meshBasicMaterial color="#ff6a1a" />
        </mesh>
      )}
      {lit && kind === 'lighted' && (
        <mesh ref={flame} position={[0, -0.06, 0]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[big ? 0.07 : 0.045, 0.16, 12]} />
          <meshBasicMaterial color="#ffb02e" transparent opacity={0.9} />
        </mesh>
      )}
      {!lit && (
        <mesh position={[0, 0.02, 0]}>
          <sphereGeometry args={[0.026, 10, 8]} />
          <meshStandardMaterial color="#2a2522" />
        </mesh>
      )}
    </group>
  )
}

function LitmusStrip({ colour }: { colour: string }) {
  return (
    <mesh position={[0, 0.2, 0]}>
      <boxGeometry args={[0.07, 0.4, 0.008]} />
      <meshStandardMaterial color={colour} roughness={0.9} />
    </mesh>
  )
}

function Sandpaper() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0.2]} position={[0, 0.01, 0]}>
      <planeGeometry args={[0.42, 0.32]} />
      <meshStandardMaterial color="#b98d55" roughness={1} side={THREE.DoubleSide} />
    </mesh>
  )
}

/* =====================================================================
   Power supply (switch, LOW/HIGH current, ammeter)
   ===================================================================== */

function PowerSupply() {
  const t = useT()
  const on = useElectro((s) => s.on)
  const high = useElectro((s) => s.high)
  const running = useElectro(isRunning)
  const toggle = useElectro((s) => s.toggleSwitch)
  const setHigh = useElectro((s) => s.setHigh)
  const amps = running ? (high ? '1.20 A' : '0.40 A') : '0.00 A'
  const display = useMemo(
    () => textTexture([amps, on ? 'ON' : 'OFF'], { bg: '#10261c', fg: on ? '#58f29a' : '#2f6b4d', w: 256, h: 128, size: 56 }),
    [amps, on],
  )
  const knobLabel = useMemo(() => textTexture([high ? 'HIGH' : 'LOW', 'current'], { size: 54 }), [high])
  const sw = useInteractive(true, toggle)
  const kn = useInteractive(true, () => setHigh(!high))
  const { x, z } = EL.supply
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.35, 0.76, 0.85]} />
        <meshStandardMaterial color="#e9e4da" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.5, 0.426]}>
        <planeGeometry args={[0.62, 0.31]} />
        <meshBasicMaterial map={display} />
      </mesh>
      {/* rocker switch */}
      <group {...sw.props} position={[-0.48, 0.5, 0.43]}>
        <mesh rotation={[on ? -0.3 : 0.3, 0, 0]}>
          <boxGeometry args={[0.16, 0.2, 0.07]} />
          <meshStandardMaterial color={on ? '#d8343f' : '#5b5f6b'} />
        </mesh>
        <HitBox args={[0.3, 0.32, 0.2]} position={[0, 0, 0.05]} />
      </group>
      {/* LOW / HIGH knob */}
      <group {...kn.props} position={[0.48, 0.5, 0.43]}>
        <mesh rotation={[Math.PI / 2, 0, high ? -0.9 : 0.9]}>
          <cylinderGeometry args={[0.09, 0.09, 0.07, 20]} />
          <meshStandardMaterial color="#1f2547" />
        </mesh>
        <mesh position={[0, -0.16, 0.002]}>
          <planeGeometry args={[0.22, 0.12]} />
          <meshBasicMaterial map={knobLabel} />
        </mesh>
        <HitBox args={[0.3, 0.36, 0.2]} position={[0, -0.05, 0.05]} />
      </group>
      {/* terminals */}
      {[
        [-0.25, '#d8343f'],
        [0.25, '#22242b'],
      ].map(([tx, c]) => (
        <mesh key={String(tx)} position={[Number(tx), 0.2, 0.44]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.055, 0.055, 0.08, 16]} />
          <meshStandardMaterial color={String(c)} />
        </mesh>
      ))}
      {[
        [-0.25, '+', '#d8343f'],
        [0.25, '−', '#22242b'],
      ].map(([tx, sym, col]) => (
        <TerminalMark key={String(sym)} x={Number(tx)} symbol={String(sym)} colour={String(col)} />
      ))}
      <HoverRing show={sw.hover} x={-0.48} z={0.6} r={0.25} label={on ? t('el.hand.off') : t('el.hand.on')} labelY={0.95} />
      <HoverRing show={kn.hover} x={0.48} z={0.6} r={0.25} label={high ? t('el.hand.low') : t('el.hand.high')} labelY={0.95} />
    </group>
  )
}

function TerminalMark({ x, symbol, colour }: { x: number; symbol: string; colour: string }) {
  const tex = useMemo(() => textTexture([symbol], { bg: '#e9e4da', fg: colour, w: 128, h: 128, size: 110 }), [symbol, colour])
  return (
    <mesh position={[x, 0.32, 0.427]} raycast={() => null}>
      <planeGeometry args={[0.13, 0.13]} />
      <meshBasicMaterial map={tex} />
    </mesh>
  )
}

/** Wires from the terminals to the bottom of the cell. */
function Wires() {
  const curves = useMemo(() => {
    const s = EL.supply
    const mkCurve = (from: [number, number, number], to: [number, number, number]) =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(...from),
        new THREE.Vector3(from[0] + 0.1, 0.04, from[2] + 0.4),
        new THREE.Vector3((from[0] + to[0]) / 2, 0.03, 0.55),
        new THREE.Vector3(to[0], 0.05, 0.45),
        new THREE.Vector3(...to),
      ])
    return [
      { c: mkCurve([s.x - 0.25, 0.2, s.z + 0.48], [CELL.x + POST_X.anode, 0.1, CELL.z + 0.25]), col: '#d8343f' },
      { c: mkCurve([s.x + 0.25, 0.2, s.z + 0.48], [CELL.x + POST_X.cathode, 0.1, CELL.z + 0.25]), col: '#22242b' },
    ]
  }, [])
  return (
    <group>
      {curves.map(({ c, col }) => (
        <mesh key={col}>
          <tubeGeometry args={[c, 48, 0.022, 8, false]} />
          <meshStandardMaterial color={col} roughness={0.6} />
        </mesh>
      ))}
    </group>
  )
}

/* =====================================================================
   The electrolytic cell
   ===================================================================== */

function Bubbles({ side, colour, rate }: { side: Side; colour: string; rate: number }) {
  const N = 26
  const ref = useRef<THREE.InstancedMesh>(null)
  const seeds = useMemo(() => Array.from({ length: N }, () => [Math.random(), Math.random() * Math.PI * 2, Math.random()]), [])
  const m = useMemo(() => new THREE.Matrix4(), [])
  const hasTube = useElectro((s) => !!s.tubes[side])
  useFrame(({ clock }) => {
    const mesh = ref.current
    if (!mesh) return
    const top = hasTube ? TUBE_C.top - 0.1 : CELL.level - 0.02
    for (let i = 0; i < N; i++) {
      const [ph, ang, sz] = seeds[i]
      const k = (clock.elapsedTime * 0.55 * rate + ph) % 1
      const y = 0.12 + k * (top - 0.12)
      const rr = 0.05 + (hasTube ? 0.02 : 0.05 * k)
      m.makeScale(0.012 + sz * 0.012, 0.012 + sz * 0.012, 0.012 + sz * 0.012)
      m.setPosition(Math.cos(ang + k * 3) * rr, y, Math.sin(ang + k * 3) * rr)
      mesh.setMatrixAt(i, m)
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} renderOrder={3} raycast={() => null}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color={colour} transparent opacity={0.75} depthWrite={false} />
    </instancedMesh>
  )
}

function Post({ side }: { side: Side }) {
  const t = useT()
  const electrode = useElectro((s) => s[side])
  const held = useElectro((s) => s.held)
  const tube = useElectro((s) => s.tubes[side])
  const solution = useElectro((s) => s.solution)
  const running = useElectro(isRunning)
  const lastTest = useElectro((s) => s.lastTest)
  const clickPost = useElectro((s) => s.clickPost)
  const it = useInteractive(true, () => clickPost(side))
  const x = CELL.x + POST_X[side]
  const product = solution && electrode ? productAt(side, solution, electrode) : null
  const gas = product ? gasOf(product) : null
  const [, force] = useState(0)
  useEffect(() => {
    if (!lastTest || lastTest.side !== side) return
    if (lastTest.result === 'pop') pop(0.6)
    const tm = window.setTimeout(() => force((n) => n + 1), 3600)
    return () => window.clearTimeout(tm)
  }, [lastTest, side])
  const showTest = lastTest && lastTest.side === side && Date.now() - lastTest.at < 3500
  // HTML tags only after the first frame (the canvas must be attached)
  const [ready, setReady] = useState(false)
  useFrame(() => {
    if (!ready) setReady(true)
  })

  let label = ''
  const sideName = side === 'anode' ? t('el.anodePlus') : t('el.cathodeMinus')
  const sign = useMemo(
    () => (side === 'anode' ? signTexture('+', t('el.anode').toUpperCase(), '#d8343f') : signTexture('−', t('el.cathode').toUpperCase(), '#22242b')),
    [side, t],
  )
  if (held === 'tube') label = t('el.hand.tube')
  else if (held === 'glowing' || held === 'lighted' || held === 'litmus') label = t(`el.hand.test.${held}`)
  else if (held && held !== 'sandpaper') label = `${t('el.hand.place')} ${sideName}`
  else if (electrode) label = `${t(`el.e.${electrode}`)} · ${sideName} — ${t('el.hand.takeOut')}`
  else label = sideName

  return (
    <group>
      {/* socket in the base of the cell, coloured like the terminal */}
      <mesh position={[x, CELL.baseY + 0.015, CELL.z]}>
        <cylinderGeometry args={[0.08, 0.08, 0.03, 20]} />
        <meshStandardMaterial color={side === 'anode' ? '#d8343f' : '#22242b'} />
      </mesh>
      {electrode && (
        <group position={[x, CELL.baseY + 0.03, CELL.z]}>
          <ElectrodeModel id={electrode} side={side} />
        </group>
      )}
      {running && gas && <group position={[x, CELL.baseY, CELL.z]}><Bubbles side={side} colour={gas === 'Cl2' ? '#e4f08a' : '#ffffff'} rate={1} /></group>}
      {tube && (
        <group position={[x, TUBE_C.bottom, CELL.z]}>
          <TestTubeModel fill={tube.fill} gas={tube.gas} />
        </group>
      )}
      {showTest && <TestEffect x={x} tester={lastTest!.tester} result={lastTest!.result} />}
      {/* how much gas is in the tube: a test needs about a third of a tube */}
      {ready && tube && !it.hover && !showTest && (
        <Tag position={[x, TUBE_C.top + 0.3, CELL.z]}>
          {tube.gas ? (
            <>
              {t('el.gasIn')} {Math.round(tube.fill * 100)}%
              {tube.fill >= 0.3 && <span className="text-[#1f8a5b]"> · ✓ {t('el.readyTest')}</span>}
            </>
          ) : running && !gas ? (
            <span className="text-ink-soft">{t('el.noGas')}</span>
          ) : (
            <span className="text-ink-soft">{t('el.gasIn')} 0%</span>
          )}
        </Tag>
      )}
      <group {...it.props}>
        <HitBox args={[0.42, 1.2, 0.5]} position={[x, 0.75, CELL.z]} />
        {/* + / − sign on the front of the stand, right below the holder (clicking it works like the holder) */}
        <mesh position={[x * 1.15, 0.15, CELL.z + CELL.r + 0.16]} rotation={[-0.35, 0, 0]}>
          <planeGeometry args={[0.27, 0.32]} />
          <meshBasicMaterial map={sign} transparent />
        </mesh>
      </group>
      <HoverRing show={it.hover} x={x} z={CELL.z + 0.85} r={0.18} label={label} labelY={1.55} />
    </group>
  )
}

/** The splint or litmus held at the mouth of the tube, showing what happened. */
function TestEffect({ x, tester, result }: { x: number; tester: 'glowing' | 'lighted' | 'litmus'; result: string }) {
  const t = useT()
  const [phase, setPhase] = useState(0)
  useEffect(() => {
    const tm = window.setTimeout(() => setPhase(1), 900)
    return () => window.clearTimeout(tm)
  }, [])
  // held just above the beaker rim, in front, where the camera can see it
  const y = CELL.baseY + CELL.h - 0.25
  let inner: React.ReactNode
  if (tester === 'litmus') {
    const c = result === 'bleached' ? (phase ? '#f4f2ea' : '#d8434f') : '#3b6fd8'
    inner = <LitmusStrip colour={c} />
  } else if (tester === 'glowing') {
    inner = result === 'relights' ? <Splint kind="lighted" big /> : <Splint kind="glowing" lit={false} />
  } else {
    inner = result === 'out' ? <Splint kind="lighted" lit={false} /> : <Splint kind="lighted" big={result === 'brighter'} />
  }
  return (
    <group position={[x * 1.6, y, CELL.z + CELL.r + 0.12]} scale={0.8}>
      {inner}
      <Tag position={[0, -0.2, 0]}>
        <span className={result === 'pop' ? 'font-black text-[#d8343f]' : 'font-semibold text-ink'}>
          {result === 'pop' ? t('el.pop') : t(`el.n.test.${result}`)}
        </span>
      </Tag>
    </group>
  )
}

/** A round + / − sign, so students always know which side is the anode and the cathode. */
function signTexture(symbol: string, word: string, colour: string) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 300
  const g = c.getContext('2d')!
  g.fillStyle = colour
  g.beginPath()
  g.arc(128, 110, 100, 0, Math.PI * 2)
  g.fill()
  g.lineWidth = 10
  g.strokeStyle = '#ffffff'
  g.stroke()
  g.fillStyle = '#ffffff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = 'bold 150px sans-serif'
  g.fillText(symbol, 128, 116)
  g.fillStyle = colour
  g.font = 'bold 46px sans-serif'
  g.fillText(word, 128, 262)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function Cell() {
  const colour = useCellColour()
  const running = useElectro(isRunning)
  const liquid = useRef<THREE.Mesh>(null)
  const shown = useRef(0)
  useFrame(() => {
    if (!liquid.current) return
    // the level follows the cm³ in the cell (smoothly while pouring)
    const want = levelFor(useElectro.getState().cellFill)
    shown.current = THREE.MathUtils.lerp(shown.current, want, 0.3)
    const k = Math.max(0.001, (shown.current - CELL.baseY) / (CELL.level - CELL.baseY))
    liquid.current.visible = shown.current > CELL.baseY + 0.005
    liquid.current.scale.y = k
    liquid.current.position.y = CELL.baseY + (shown.current - CELL.baseY) / 2
  })
  // the bubbling sound while gas is given off
  const hiss = useRef<Hiss | null>(null)
  const anyGas = useElectro((s) => {
    if (!isRunning(s)) return false
    return !!gasOf(productAt('anode', s.solution!, s.anode!)) || !!gasOf(productAt('cathode', s.solution!, s.cathode!))
  })
  useEffect(() => {
    if (!anyGas) return
    unlockAudio()
    hiss.current = startHiss('fizz', 0.25)
    return () => hiss.current?.stop()
  }, [anyGas])
  void running
  return (
    <group position={[CELL.x, 0, CELL.z]}>
      {/* stand under the cell (the wires go into the base) */}
      <mesh position={[0, CELL.baseY / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[CELL.r + 0.04, CELL.r + 0.1, CELL.baseY, 32]} />
        <meshStandardMaterial color="#3b3f4a" roughness={0.7} />
      </mesh>
      <mesh position={[0, CELL.baseY + CELL.h / 2, 0]} renderOrder={6}>
        <cylinderGeometry args={[CELL.r, CELL.r, CELL.h, 40, 1, true]} />
        {glass(0.18)}
      </mesh>
      {colour && (
        <mesh ref={liquid} position={[0, (CELL.baseY + CELL.level) / 2, 0]} renderOrder={1}>
          <cylinderGeometry args={[CELL.r - 0.015, CELL.r - 0.015, CELL.level - CELL.baseY, 40]} />
          <meshPhysicalMaterial color={colour} transparent opacity={0.34} roughness={0.1} depthWrite={false} />
        </mesh>
      )}
      <Post side="anode" />
      <Post side="cathode" />
      <CellMarks />
      <PouringBottle />
    </group>
  )
}

/** While a bottle is pressed: it tips over the beaker and a thin stream runs in. */
function PouringBottle() {
  const pouring = useElectro((s) => s.pouring)
  const stream = useRef<THREE.Mesh>(null)
  const MOUTH = { x: -0.38, y: CELL.baseY + CELL.h + 0.2 }
  useFrame(({ clock }) => {
    const m = stream.current
    if (!m) return
    const bottom = levelFor(useElectro.getState().cellFill)
    const len = Math.max(0.01, MOUTH.y - bottom)
    m.scale.set(1 + Math.sin(clock.elapsedTime * 40) * 0.08, len, 1)
    m.position.y = bottom + len / 2
  })
  if (!pouring) return null
  const th = -2.0
  const ox = MOUTH.x + 0.8 * Math.sin(th)
  const oy = MOUTH.y - 0.8 * Math.cos(th)
  return (
    <group>
      <group position={[ox, oy, 0.1]} rotation={[0, 0, th]}>
        <mesh position={[0, 0.34, 0]} renderOrder={3}>
          <cylinderGeometry args={[0.22, 0.22, 0.68, 24, 1, true]} />
          {glass(0.3)}
        </mesh>
        <mesh position={[0, 0.5, 0]} renderOrder={1}>
          <cylinderGeometry args={[0.2, 0.2, 0.3, 24]} />
          <meshPhysicalMaterial color={SOLUTION_COLOUR[pouring]} transparent opacity={0.65} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.74, 0]} renderOrder={3}>
          <cylinderGeometry args={[0.09, 0.11, 0.12, 18, 1, true]} />
          {glass(0.35)}
        </mesh>
      </group>
      <mesh ref={stream} position={[MOUTH.x, 0.6, 0.1]} renderOrder={2} raycast={() => null}>
        <cylinderGeometry args={[0.022, 0.016, 1, 10]} />
        <meshPhysicalMaterial color={SOLUTION_COLOUR[pouring]} transparent opacity={0.7} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** Height of the liquid surface for a volume in the cell (cm³). */
function levelFor(cm3: number) {
  return CELL.baseY + 0.02 + (Math.min(cm3, CELL_CAP) / CELL_CAP) * (CELL.h - 0.04)
}

function markTexture(text: string, line: boolean) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const g = c.getContext('2d')!
  g.strokeStyle = line ? '#d8343f' : '#1f2547'
  g.fillStyle = line ? '#d8343f' : '#1f2547'
  g.lineWidth = line ? 7 : 4
  g.beginPath()
  g.moveTo(4, 32)
  g.lineTo(line ? 120 : 60, 32)
  g.stroke()
  g.font = `bold ${line ? 30 : 26}px sans-serif`
  g.textBaseline = 'middle'
  g.fillText(text, line ? 128 : 70, 32)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** cm³ marks on the beaker, and the red fill line. */
function CellMarks() {
  const t = useT()
  const marks = useMemo(
    () =>
      [20, 40, 60, FILL_LINE, 100].map((v) => ({
        v,
        y: levelFor(v),
        tex: markTexture(v === FILL_LINE ? `${v} cm³` : `${v}`, v === FILL_LINE),
      })),
    [t],
  )
  // on the left of the beaker, away from the electrodes
  const ang = -1.0
  return (
    <group rotation={[0, ang, 0]}>
      {marks.map((m) => (
        <mesh key={m.v} position={[0.3, m.y, CELL.r + 0.006]} renderOrder={7}>
          <planeGeometry args={[0.52, 0.13]} />
          <meshBasicMaterial map={m.tex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      {/* the fill line goes right round the beaker */}
      <mesh position={[0, levelFor(FILL_LINE), 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={7}>
        <torusGeometry args={[CELL.r + 0.003, 0.004, 6, 64]} />
        <meshBasicMaterial color="#d8343f" transparent opacity={0.45} />
      </mesh>
    </group>
  )
}

/* =====================================================================
   Bottles, tray, tools, goggles
   ===================================================================== */

function Bottle({ s, i }: { s: Solution; i: number }) {
  const t = useT()
  const current = useElectro((st) => st.solution)
  const pouring = useElectro((st) => st.pouring)
  const fill = useElectro((st) => st.cellFill)
  const controls = useThree((st) => st.controls) as OrbitControlsImpl | null
  const it = useInteractive(true)
  // press and hold = pour; let go = stop
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (controls) controls.enabled = false
    useElectro.getState().startPour(s)
    const up = () => {
      useElectro.getState().stopPour()
      if (controls) controls.enabled = true
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  const tex = useMemo(() => {
    const names: Record<Solution, [string, string]> = {
      H2SO4: ['H₂SO₄', '0.5 M'],
      NaClDil: ['NaCl', '0.001 M'],
      NaClConc: ['NaCl', '2.0 M'],
      CuSO4: ['CuSO₄', '0.5 M'],
    }
    return textTexture(names[s], { stripe: s === 'CuSO4' ? '#2f86d6' : s === 'H2SO4' ? '#c2364d' : '#2f855a', size: 50 })
  }, [s])
  const x = EL.bottles.x0 + i * EL.bottles.dx
  const z = EL.bottles.z
  return (
    <group>
      <group {...it.props} onPointerDown={onDown} position={[x, 0, z]} visible={pouring !== s}>
        <mesh position={[0, 0.34, 0]} renderOrder={3}>
          <cylinderGeometry args={[0.22, 0.22, 0.68, 24, 1, true]} />
          {glass(0.3)}
        </mesh>
        <mesh position={[0, 0.27, 0]} renderOrder={1}>
          <cylinderGeometry args={[0.2, 0.2, 0.5, 24]} />
          <meshPhysicalMaterial color={SOLUTION_COLOUR[s]} transparent opacity={0.65} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.74, 0]}>
          <cylinderGeometry args={[0.1, 0.12, 0.12, 18]} />
          <meshStandardMaterial color="#1e1f26" />
        </mesh>
        <mesh position={[0, 0.36, 0.221]}>
          <planeGeometry args={[0.36, 0.225]} />
          <meshStandardMaterial map={tex} roughness={0.7} />
        </mesh>
        <HitBox args={[0.5, 0.82, 0.5]} position={[0, 0.41, 0]} />
      </group>
      <HoverRing
        show={it.hover}
        x={x}
        z={z}
        r={0.33}
        label={
          current === s && fill > 0 ? t('el.hand.pourMore') : current && fill > 0 ? t('el.hand.pourAgain') : `${t('el.hand.pour')} ${t(`el.s.${s}`)}`
        }
        labelY={1.15}
      />
    </group>
  )
}

function Tray() {
  const t = useT()
  const anode = useElectro((s) => s.anode)
  const cathode = useElectro((s) => s.cathode)
  const held = useElectro((s) => s.held)
  const clickTray = useElectro((s) => s.clickTray)
  const { x, z } = EL.tray
  return (
    <group>
      <mesh position={[x, 0.03, z]} receiveShadow>
        <boxGeometry args={[1.3, 0.06, 0.8]} />
        <meshStandardMaterial color="#f4f2ec" roughness={0.6} />
      </mesh>
      {(Object.keys(TRAY_SLOT) as ElectrodeId[]).map((e) => (
        <TrayItem
          key={e}
          e={e}
          x={x + TRAY_SLOT[e]}
          z={z}
          present={anode !== e && cathode !== e && held !== e}
          sanding={held === 'sandpaper' && e === 'key'}
          onClick={() => clickTray(e)}
          label={t(`el.e.${e}`)}
        />
      ))}
    </group>
  )
}

function TrayItem({
  e,
  x,
  z,
  present,
  sanding,
  onClick,
  label,
}: {
  e: ElectrodeId
  x: number
  z: number
  present: boolean
  sanding: boolean
  onClick: () => void
  label: string
}) {
  const t = useT()
  const it = useInteractive(present, onClick)
  if (!present) return null
  return (
    <group>
      <group {...it.props}>
        <group position={[x, 0.09, z + 0.3]} rotation={[-Math.PI / 2, 0, 0]}>
          <ElectrodeModel id={e} />
        </group>
        <HitBox args={[0.24, 0.2, 0.8]} position={[x, 0.1, z]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.16} label={sanding ? t('el.hand.sand') : `${t('el.hand.take')} ${label}`} labelY={0.6} />
    </group>
  )
}

function Tools() {
  const t = useT()
  const held = useElectro((s) => s.held)
  const hold = useElectro((s) => s.hold)
  const tubeIt = useInteractive(true, () => hold('tube'))
  const sandIt = useInteractive(true, () => hold('sandpaper'))
  const testIts = {
    glowing: useInteractive(true, () => hold('glowing')),
    lighted: useInteractive(true, () => hold('lighted')),
    litmus: useInteractive(true, () => hold('litmus')),
  }
  const r = EL.rack
  const tt = EL.testers
  const sp = EL.sandpaper
  return (
    <group>
      {/* test tube rack */}
      <group {...tubeIt.props}>
        <mesh position={[r.x, 0.2, r.z]} castShadow>
          <boxGeometry args={[0.7, 0.06, 0.3]} />
          <meshStandardMaterial color="#c79a62" />
        </mesh>
        {[-0.15, 0.15].map((dx) => (
          <group key={dx} position={[r.x + dx, 0.05, r.z]}>
            <TestTubeModel fill={0} gas={null} />
          </group>
        ))}
        <HitBox args={[0.8, 1.0, 0.45]} position={[r.x, 0.5, r.z]} />
      </group>
      <HoverRing show={tubeIt.hover} x={r.x} z={r.z} r={0.42} label={held === 'tube' ? t('el.hand.putBack') : t('el.hand.takeTube')} labelY={1.25} />

      {/* splints and litmus in a holder */}
      <mesh position={[tt.x, 0.06, tt.z]}>
        <boxGeometry args={[1.0, 0.12, 0.3]} />
        <meshStandardMaterial color="#e6dfd2" />
      </mesh>
      {(['glowing', 'lighted', 'litmus'] as const).map((k) => (
        <group key={k}>
          <group {...testIts[k].props}>
            {held !== k && (
              <group position={[tt.x + TESTER_X[k], 0.1, tt.z]}>
                {k === 'litmus' ? <LitmusStrip colour="#3b6fd8" /> : <Splint kind={k} />}
              </group>
            )}
            <HitBox args={[0.28, 0.95, 0.35]} position={[tt.x + TESTER_X[k], 0.45, tt.z]} />
          </group>
          <HoverRing
            show={testIts[k].hover}
            x={tt.x + TESTER_X[k]}
            z={tt.z}
            r={0.15}
            label={held === k ? t('el.hand.putBack') : t(`el.hand.take.${k}`)}
            labelY={1.15}
          />
        </group>
      ))}

      {/* sandpaper */}
      <group {...sandIt.props} position={[sp.x, 0, sp.z]}>
        {held !== 'sandpaper' && <Sandpaper />}
        <HitBox args={[0.5, 0.12, 0.4]} position={[0, 0.05, 0]} />
      </group>
      <HoverRing show={sandIt.hover} x={sp.x} z={sp.z} r={0.3} label={held === 'sandpaper' ? t('el.hand.putBack') : t('el.hand.takeSand')} labelY={0.5} />
    </group>
  )
}

function BenchGoggles() {
  const t = useT()
  const on = useElectro((s) => s.goggles)
  const toggle = useElectro((s) => s.toggleGoggles)
  const it = useInteractive(!on, toggle)
  if (on) return null
  return (
    <group>
      <group {...it.props}>
        <Goggles position={[EL.goggles.x, 0, EL.goggles.z]} />
        <HitBox args={[0.8, 0.4, 0.6]} position={[EL.goggles.x, 0.18, EL.goggles.z]} />
      </group>
      <HoverRing show={it.hover} x={EL.goggles.x} z={EL.goggles.z} r={0.5} label={t('ak.hand.goggles')} labelY={0.7} />
    </group>
  )
}

/** The lab notebook on the bench: opens the Notebook tab. */
function BenchNotebook() {
  const t = useT()
  const runs = useElectro((s) => s.runs.length)
  const missions = useElectro((s) => Object.values(s.missions).filter(Boolean).length)
  const toggle = useElectro((s) => s.togglePanel)
  const cover = useMemo(
    () => textTexture([t('sl.notebook'), `${missions} / 4 · ${runs} ${t('el.run').toLowerCase()}`], { bg: '#24408e', fg: '#fffdf8', w: 256, h: 192, size: 40 }),
    [t, runs, missions],
  )
  const it = useInteractive(true, () => toggle(true, 'results'))
  const { x, z } = EL.notebook
  return (
    <group>
      <group {...it.props} position={[x, 0, z]} rotation={[0, -0.2, 0]}>
        {/* pages */}
        <mesh position={[0, 0.035, 0]} castShadow>
          <boxGeometry args={[0.82, 0.06, 0.62]} />
          <meshStandardMaterial color="#fbf8f0" roughness={0.9} />
        </mesh>
        {/* hard cover */}
        <mesh position={[0, 0.07, 0]}>
          <boxGeometry args={[0.86, 0.015, 0.66]} />
          <meshStandardMaterial color="#24408e" roughness={0.7} />
        </mesh>
        <mesh position={[0.02, 0.079, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.62, 0.46]} />
          <meshBasicMaterial map={cover} />
        </mesh>
        {/* spine */}
        <mesh position={[-0.42, 0.04, 0]}>
          <boxGeometry args={[0.04, 0.08, 0.66]} />
          <meshStandardMaterial color="#1a2f6b" roughness={0.7} />
        </mesh>
        {/* pen */}
        <mesh position={[0.5, 0.02, 0.05]} rotation={[Math.PI / 2, 0, 0.25]}>
          <cylinderGeometry args={[0.018, 0.018, 0.5, 10]} />
          <meshStandardMaterial color="#c2364d" />
        </mesh>
        <HitBox args={[1.0, 0.25, 0.8]} position={[0.05, 0.1, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.55} label={t('el.hand.notebook')} labelY={0.55} />
    </group>
  )
}

/** Drives the simulation clock. */
function Ticker() {
  const tick = useElectro((s) => s.tick)
  useFrame((_, dt) => tick(Math.min(dt, 0.1)))
  return null
}

/* =====================================================================
   Camera
   ===================================================================== */

function baseView(view: ElView) {
  switch (view) {
    case 'cell':
      return { pos: new THREE.Vector3(0.1, 1.35, 3.0), look: new THREE.Vector3(0, 0.75, 0) }
    case 'supply':
      return { pos: new THREE.Vector3(-1.6, 1.7, 2.6), look: new THREE.Vector3(-1.9, 0.45, -0.1) }
    default:
      return { pos: new THREE.Vector3(0.2, 3.5, 6.6), look: new THREE.Vector3(0.1, 0.5, 0.4) }
  }
}

function viewTarget(view: ElView, aspect = 1.6) {
  const base = baseView(view)
  const k = THREE.MathUtils.clamp((view === 'overview' ? 1.45 : 1.15) / aspect, 1, view === 'overview' ? 2.4 : 1.7)
  if (k === 1) return base
  return { pos: base.look.clone().add(base.pos.clone().sub(base.look).multiplyScalar(k)), look: base.look }
}

function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const view = useElectro((s) => s.view)
  const setView = useElectro((s) => s.setView)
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
  const zoomReq = useElectro((s) => s.zoomRequest)
  const panReq = useElectro((s) => s.panRequest)
  useEffect(() => {
    const c = controls.current
    if (!c || zoomReq.id === 0) return
    const offset = camera.position.clone().sub(c.target)
    const dist = THREE.MathUtils.clamp(offset.length() * zoomReq.factor, c.minDistance, c.maxDistance)
    camera.position.copy(c.target).add(offset.setLength(dist))
    c.update()
    useElectro.getState().setView('free')
  }, [zoomReq, camera, controls])
  useEffect(() => {
    const c = controls.current
    if (!c || panReq.id === 0) return
    slideX(c, panReq.dx)
    useElectro.getState().setView('free')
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
      __elScreen?: (x: number, y: number, z: number) => [number, number]
      __elTest?: boolean
      __elStore?: typeof useElectro
    }
    if (w.__elTest) w.__elStore = useElectro
    w.__elScreen = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera)
      const r = gl.domElement.getBoundingClientRect()
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]
    }
    return () => {
      delete w.__elScreen
    }
  }, [camera, gl])
  return null
}

const LABELS: { key: string; pos: [number, number, number] }[] = [
  { key: 'el.part.supply', pos: [EL.supply.x, 1.05, EL.supply.z] },
  { key: 'el.part.cell', pos: [CELL.x, 1.75, CELL.z - 0.3] },
  { key: 'el.part.bottles', pos: [EL.bottles.x0 + EL.bottles.dx * 1.5, 1.05, EL.bottles.z] },
  { key: 'el.part.tray', pos: [EL.tray.x, 0.45, EL.tray.z] },
  { key: 'el.part.rack', pos: [EL.rack.x, 1.35, EL.rack.z] },
  { key: 'el.part.testers', pos: [EL.testers.x, 1.05, EL.testers.z] },
  { key: 'el.part.sandpaper', pos: [EL.sandpaper.x, 0.3, EL.sandpaper.z] },
  { key: 'sl.notebook', pos: [EL.notebook.x, 0.4, EL.notebook.z] },
]

function Labels() {
  const t = useT()
  const show = useElectro((s) => s.showLabels)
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

export default function ElectroScene() {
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
      useElectro.getState().setView('free')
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
        <PowerSupply />
        <Wires />
        <Cell />
        {SOLUTIONS.map((s, i) => (
          <Bottle key={s} s={s} i={i} />
        ))}
        <Tray />
        <Tools />
        <BenchGoggles />
        <BenchNotebook />
        <HeldThing />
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

