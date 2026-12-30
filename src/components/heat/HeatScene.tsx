import { ContactShadows, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useT } from '../../i18n/useLang'
import { CUP, CUPS, isAcid, LID_FACTOR, REAGENTS, ROOM_C, thermalColour, type Cup, type Reagent } from '../../sim/heat'
import { unlockAudio } from '../../sim/sound'
import { CUP_CAP, isActive, MARKS, useHeat, type HnView } from '../../store/heat'
import { AlkaliBench, Goggles } from '../alkali/AlkaliApparatus'
import { HoverRing, LabLabel, useInteractive } from '../alkali/AlkaliInteract'
import { Tag } from '../lab/Apparatus'

/* =====================================================================
   Layout (scene units, bench top y = 0)
   ===================================================================== */

export const HN = {
  cal: { x: 0, z: 0.3 },
  beaker: { x: 1.05, z: 0.45 },
  shelf: { x0: -2.1, dx: 0.85, z: -0.95 },
  lid: { x: -0.95, z: 0.95 },
  thermo: { x: 1.85, z: -0.35 },
  bottles: { x0: -3.4, dx: 0.6, z: 1.25 },
  sink: { x: 3.25, z: -0.75 },
  goggles: { x: 3.5, z: 1.1 },
  notebook: { x: 2.3, z: 1.65 },
}
const CUP_H = 0.62
const CUP_R: Record<Cup, [number, number]> = { glass: [0.34, 0.34], plastic: [0.27, 0.36], poly: [0.27, 0.37] }
const BEAKER_R = 0.3
const BEAKER_H = 0.55
/** how much of the liquid's heat reaches the outside of each cup wall (what the thermal camera sees) */
const WALL: Record<Cup, number> = { glass: 0.85, plastic: 0.55, poly: 0.1 }

export const REAGENT_COLOUR: Record<Reagent, string> = { HCl: '#c2364d', CH3COOH: '#c98b2b', NaOH: '#2f6fb8', NH3: '#7a4fb3' }
const LIQUID = '#d9ebf6'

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

const NAME: Record<Reagent, [string, string]> = {
  HCl: ['HCl', '2.0 mol dm⁻³'],
  CH3COOH: ['CH₃COOH', '2.0 mol dm⁻³'],
  NaOH: ['NaOH', '2.0 mol dm⁻³'],
  NH3: ['NH₃', '2.0 mol dm⁻³'],
}

const levelIn = (vol: number, h: number) => 0.04 + (Math.min(vol, CUP_CAP) / CUP_CAP) * (h - 0.06)

/* =====================================================================
   The hand (the thermometer floats here while carried)
   ===================================================================== */

const HAND_Y = 1.4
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

function ThermometerModel({ reading }: { reading: number }) {
  const col = 0.1 + Math.min(1, Math.max(0, (reading - 20) / 40)) * 0.8
  return (
    <group>
      <mesh position={[0, 0.55, 0]} renderOrder={6}>
        <cylinderGeometry args={[0.018, 0.018, 1.1, 12]} />
        {glass(0.5)}
      </mesh>
      <mesh position={[0, 0.03, 0]}>
        <sphereGeometry args={[0.03, 12, 10]} />
        <meshStandardMaterial color="#d8343f" />
      </mesh>
      <mesh position={[0, 0.03 + col / 2, 0]}>
        <cylinderGeometry args={[0.007, 0.007, col, 8]} />
        <meshStandardMaterial color="#d8343f" />
      </mesh>
    </group>
  )
}

function HeldThermo() {
  const thermo = useHeat((s) => s.thermo)
  const reading = useHeat((s) => Math.round(s.reading * 4) / 4)
  const g = useRef<THREE.Group>(null)
  useNoRaycast(g)
  useFrame(() => {
    if (g.current) g.current.position.copy(hand)
  })
  if (thermo !== 'hand') return null
  return (
    <group ref={g}>
      <group position={[0, -0.75, 0]} rotation={[0, 0, 0.15]}>
        <ThermometerModel reading={reading} />
      </group>
    </group>
  )
}

/* =====================================================================
   Cups
   ===================================================================== */

/** Thermal colours for the heat-vision camera. */
function useThermalColours() {
  const thermal = useHeat((s) => s.thermal)
  const cup = useHeat((s) => s.cup)
  const t = useHeat((s) => Math.round(s.cal.tempC * 5) / 5)
  if (!thermal) return null
  const wall = ROOM_C + (t - ROOM_C) * WALL[cup ?? 'poly']
  return { liquid: thermalColour(t), wall: thermalColour(wall), room: thermalColour(ROOM_C) }
}

function CupModel({ kind, vol = 0, colour = LIQUID, thermal }: { kind: Cup; vol?: number; colour?: string; thermal?: { liquid: string; wall: string } | null }) {
  const [rb, rt] = CUP_R[kind]
  const lvl = levelIn(vol, CUP_H)
  const rAt = (y: number) => rb + ((rt - rb) * y) / CUP_H
  const liquid =
    vol > 0 ? (
      <mesh position={[0, lvl / 2 + 0.01, 0]} renderOrder={1}>
        <cylinderGeometry args={[rAt(lvl) - 0.015, rb - 0.015, lvl, 32]} />
        {thermal ? (
          <meshBasicMaterial color={thermal.liquid} toneMapped={false} />
        ) : (
          <meshPhysicalMaterial color={colour} transparent opacity={0.7} depthWrite={false} />
        )}
      </mesh>
    ) : null
  if (kind === 'glass')
    return (
      <group>
        {liquid}
        <mesh position={[0, CUP_H / 2, 0]} renderOrder={3} castShadow>
          <cylinderGeometry args={[rt, rb, CUP_H, 32, 1, true]} />
          {thermal ? <meshBasicMaterial color={thermal.wall} transparent opacity={0.55} toneMapped={false} side={THREE.DoubleSide} /> : glass(0.25)}
        </mesh>
        <mesh position={[0, 0.005, 0]}>
          <cylinderGeometry args={[rb, rb, 0.01, 32]} />
          {thermal ? <meshBasicMaterial color={thermal.wall} toneMapped={false} /> : glass(0.3)}
        </mesh>
      </group>
    )
  if (kind === 'plastic')
    return (
      <group>
        {liquid}
        <mesh position={[0, CUP_H / 2, 0]} renderOrder={3} castShadow>
          <cylinderGeometry args={[rt, rb, CUP_H, 32, 1, true]} />
          {thermal ? (
            <meshBasicMaterial color={thermal.wall} transparent opacity={0.6} toneMapped={false} side={THREE.DoubleSide} />
          ) : (
            <meshPhysicalMaterial color="#cfe3f2" roughness={0.3} transparent opacity={0.45} depthWrite={false} side={THREE.DoubleSide} />
          )}
        </mesh>
      </group>
    )
  // polystyrene: thick, white, foamy and opaque
  return (
    <group>
      {liquid}
      <mesh position={[0, CUP_H / 2, 0]} castShadow>
        <cylinderGeometry args={[rt, rb, CUP_H, 32, 1, true]} />
        {thermal ? (
          <meshBasicMaterial color={thermal.wall} toneMapped={false} side={THREE.DoubleSide} />
        ) : (
          <meshStandardMaterial color="#fbfbf8" roughness={1} side={THREE.DoubleSide} />
        )}
      </mesh>
      <mesh position={[0, CUP_H - 0.01, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[rt, 0.018, 8, 40]} />
        {thermal ? <meshBasicMaterial color={thermal.wall} toneMapped={false} /> : <meshStandardMaterial color="#f2f1ea" roughness={1} />}
      </mesh>
    </group>
  )
}

function Lid({ kind }: { kind: Cup }) {
  const thermal = useHeat((s) => s.thermal)
  const r = CUP_R[kind][1] + 0.03
  return (
    <group position={[0, CUP_H + 0.015, 0]}>
      <mesh castShadow>
        <cylinderGeometry args={[r, r, 0.03, 36]} />
        {thermal ? <meshBasicMaterial color={thermalColour(ROOM_C + 1)} toneMapped={false} /> : <meshStandardMaterial color="#f7f6f0" roughness={1} />}
      </mesh>
    </group>
  )
}

/** The calorimeter: the cup you chose, with the alkali, the stirrer, the thermometer and the lid. */
function Calorimeter() {
  const t = useT()
  const cup = useHeat((s) => s.cup)
  const lid = useHeat((s) => s.lid)
  const vol = useHeat((s) => s.cal.vol)
  const reagent = useHeat((s) => s.cal.reagent)
  const thermo = useHeat((s) => s.thermo)
  const reading = useHeat((s) => Math.round(s.reading * 10) / 10)
  const active = useHeat(isActive)
  const hasAcid = useHeat((s) => s.beaker.vol > 0)
  const click = useHeat((s) => s.clickCal)
  const it = useInteractive(true, click)
  const thermal = useThermalColours()
  const stirrer = useRef<THREE.Group>(null)
  useFrame(() => {
    const a = (Date.now() - useHeat.getState().stirAt) / 1000
    const k = a < 1.6 ? Math.sin((a / 1.6) * Math.PI) * 0.12 : 0
    if (stirrer.current) {
      stirrer.current.position.x = -0.12 + Math.cos(a * 12) * k
      stirrer.current.position.z = 0.06 + Math.sin(a * 12) * k
    }
  })
  const { x, z } = HN.cal
  const label = thermo === 'hand' ? t('hn.hand.measureCal') : active ? t('hn.hand.stir') : hasAcid && vol > 0 ? t('hn.hand.mix') : t('hn.part.cal')
  return (
    <group>
      <group position={[x, 0, z]} {...it.props}>
        {cup ? (
          <>
            <CupModel key={`${cup}-${thermal ? 'heat' : 'normal'}`} kind={cup} vol={vol} thermal={thermal} />
            {lid && <Lid key={cup} kind={cup} />}
            {/* glass stirring rod */}
            <group ref={stirrer} position={[-0.12, 0, 0.06]} rotation={[0.08, 0, 0.12]}>
              <mesh position={[0, 0.45, 0]} renderOrder={5}>
                <cylinderGeometry args={[0.012, 0.012, 0.9, 8]} />
                {glass(0.55)}
              </mesh>
            </group>
            {thermo === 'cal' && (
              <group position={[0.09, 0.02, -0.05]} rotation={[-0.06, 0, -0.1]}>
                <ThermometerModel reading={reading} />
              </group>
            )}
          </>
        ) : (
          <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.3, 0.36, 40]} />
            <meshBasicMaterial color="#c98b2b" transparent opacity={0.6} />
          </mesh>
        )}
        <HitBox args={[0.85, 0.9, 0.85]} position={[0, 0.42, 0]} />
      </group>
      {cup && (vol > 0 || thermo === 'cal') && (
        <LateTag position={[x - 0.55, 1.25, z]}>
          {reagent && vol > 0 && `${NAME[reagent][0]} ${Math.round(vol)} cm³`}
          {thermo === 'cal' && <span className={`ml-1 ${reading > 30 ? 'text-[#b0283a]' : ''}`}>· {reading.toFixed(1)} °C</span>}
        </LateTag>
      )}
      {!cup && <LateTag position={[x, 0.45, z]}>{t('hn.chooseCup')}</LateTag>}
      <HoverRing show={it.hover} x={x} z={z} r={0.48} label={label} labelY={1.5} />
      <HeatParticles />
    </group>
  )
}

/** Small beaker holding the acid before it is poured in. */
function AcidBeaker() {
  const t = useT()
  const vol = useHeat((s) => s.beaker.vol)
  const reagent = useHeat((s) => s.beaker.reagent)
  const thermo = useHeat((s) => s.thermo)
  const reading = useHeat((s) => Math.round(s.reading * 10) / 10)
  const thermal = useHeat((s) => s.thermal)
  const tempC = useHeat((s) => s.beaker.tempC)
  const click = useHeat((s) => s.clickBeaker)
  const it = useInteractive(true, click)
  const lastRun = useHeat((s) => s.runId)
  const [pourAt, setPourAt] = useState(0)
  useEffect(() => {
    if (lastRun) setPourAt(Date.now())
  }, [lastRun])
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    if (!g.current) return
    // when the acid is poured in, the beaker tips over the calorimeter for a moment
    const a = (Date.now() - pourAt) / 1000
    const k = a < 1.2 ? Math.sin((a / 1.2) * Math.PI) : 0
    g.current.position.set(HN.beaker.x - k * 0.6, k * 0.75, HN.beaker.z - k * 0.1)
    g.current.rotation.z = k * 1.6
  })
  const lvl = levelIn(vol * 1.6, BEAKER_H)
  return (
    <group>
      <group ref={g} {...it.props}>
        {vol > 0 && (
          <mesh position={[0, lvl / 2 + 0.01, 0]} renderOrder={1}>
            <cylinderGeometry args={[BEAKER_R - 0.015, BEAKER_R - 0.015, lvl, 28]} />
            {thermal ? (
              <meshBasicMaterial color={thermalColour(tempC)} toneMapped={false} />
            ) : (
              <meshPhysicalMaterial color={LIQUID} transparent opacity={0.7} depthWrite={false} />
            )}
          </mesh>
        )}
        <mesh position={[0, BEAKER_H / 2, 0]} renderOrder={3}>
          <cylinderGeometry args={[BEAKER_R, BEAKER_R, BEAKER_H, 28, 1, true]} />
          {glass(0.25)}
        </mesh>
        {thermo === 'beaker' && (
          <group position={[0.08, 0.02, 0]} rotation={[0, 0, -0.12]}>
            <ThermometerModel reading={reading} />
          </group>
        )}
        <HitBox args={[0.7, 0.75, 0.7]} position={[0, 0.37, 0]} />
      </group>
      {(vol > 0 || thermo === 'beaker') && (
        <LateTag position={[HN.beaker.x + 0.45, 1.15, HN.beaker.z]}>
          {reagent && vol > 0 && `${NAME[reagent][0]} ${Math.round(vol)} cm³`}
          {thermo === 'beaker' && <span className="ml-1">· {reading.toFixed(1)} °C</span>}
        </LateTag>
      )}
      <HoverRing
        show={it.hover}
        x={HN.beaker.x}
        z={HN.beaker.z}
        r={0.4}
        label={thermo === 'hand' ? t('hn.hand.measureAcid') : vol > 0 ? t('hn.hand.mix') : t('hn.part.beaker')}
        labelY={1.4}
      />
    </group>
  )
}

/** Thermal camera: heat escaping from the calorimeter, more through glass and an open top. */
function HeatParticles() {
  const N = 80
  const mesh = useRef<THREE.InstancedMesh>(null)
  const parts = useMemo(
    () => Array.from({ length: N }, () => ({ alive: false, p: new THREE.Vector3(), v: new THREE.Vector3(), age: 0, life: 1 })),
    [],
  )
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const acc = useRef(0)
  useFrame((_, dt) => {
    const s = useHeat.getState()
    const m = mesh.current
    if (!m) return
    m.visible = s.thermal
    if (!s.thermal || !s.cup) return
    const excess = Math.max(0, s.cal.tempC - ROOM_C)
    const loss = CUP[s.cup].loss
    // how many puffs per second leave through the walls and the top
    const sideRate = excess * loss * 260 * WALL[s.cup]
    const topRate = s.cal.vol > 0 ? excess * loss * 160 * (s.lid ? LID_FACTOR * 0.2 : 1) : 0
    acc.current += (sideRate + topRate) * dt
    const [, rt] = CUP_R[s.cup]
    while (acc.current >= 1) {
      acc.current -= 1
      const free = parts.find((q) => !q.alive)
      if (!free) break
      const top = Math.random() < topRate / Math.max(1e-6, sideRate + topRate)
      const a = Math.random() * Math.PI * 2
      free.alive = true
      free.age = 0
      free.life = 1.2 + Math.random() * 0.8
      if (top) {
        free.p.set(HN.cal.x + Math.cos(a) * rt * 0.7 * Math.random(), CUP_H, HN.cal.z + Math.sin(a) * rt * 0.7 * Math.random())
        free.v.set((Math.random() - 0.5) * 0.1, 0.35 + Math.random() * 0.2, (Math.random() - 0.5) * 0.1)
      } else {
        const y = 0.08 + Math.random() * (CUP_H * 0.8)
        free.p.set(HN.cal.x + Math.cos(a) * (rt + 0.02), y, HN.cal.z + Math.sin(a) * (rt + 0.02))
        free.v.set(Math.cos(a) * 0.3, 0.12, Math.sin(a) * 0.3)
      }
    }
    let i = 0
    for (const q of parts) {
      if (q.alive) {
        q.age += dt
        if (q.age > q.life) q.alive = false
        q.p.addScaledVector(q.v, dt)
      }
      const k = q.alive ? 1 - q.age / q.life : 0
      dummy.position.copy(q.p)
      dummy.scale.setScalar(q.alive ? 0.012 + 0.018 * k : 0.0001)
      dummy.updateMatrix()
      m.setMatrixAt(i++, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, N]} raycast={() => null} renderOrder={8}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color="#ff9a3c" transparent opacity={0.75} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </instancedMesh>
  )
}

/* =====================================================================
   Shelf of cups, lid, thermometer, bottles
   ===================================================================== */

function Shelf() {
  const t = useT()
  const chosen = useHeat((s) => s.cup)
  const choose = useHeat((s) => s.chooseCup)
  return (
    <group>
      {CUPS.map((c, i) => (
        <ShelfCup key={c} kind={c} x={HN.shelf.x0 + i * HN.shelf.dx} chosen={chosen === c} onClick={() => choose(c)} label={t(`hn.cup.${c}`)} />
      ))}
    </group>
  )
}

function ShelfCup({ kind, x, chosen, onClick, label }: { kind: Cup; x: number; chosen: boolean; onClick: () => void; label: string }) {
  const t = useT()
  const it = useInteractive(!chosen, onClick)
  const z = HN.shelf.z
  return (
    <group>
      <group {...it.props} position={[x, 0, z]} scale={0.85} visible={!chosen}>
        <CupModel kind={kind} />
        <HitBox args={[0.8, 0.8, 0.8]} position={[0, 0.35, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.4} label={`${t('hn.hand.useCup')}: ${label}`} labelY={1.05} />
    </group>
  )
}

function BenchLid() {
  const t = useT()
  const lid = useHeat((s) => s.lid)
  const cup = useHeat((s) => s.cup)
  const toggle = useHeat((s) => s.toggleLid)
  const active = useHeat(isActive)
  // while the reaction runs, clicks on the cup stir it instead
  const it = useInteractive(!active, toggle)
  const { x, z } = HN.lid
  return (
    <group>
      <group {...it.props} position={[x, 0.015, z]} visible={!lid}>
        <mesh castShadow>
          <cylinderGeometry args={[0.38, 0.38, 0.03, 36]} />
          <meshStandardMaterial color="#f7f6f0" roughness={1} />
        </mesh>
        <HitBox args={[0.8, 0.2, 0.8]} position={[0, 0.05, 0]} />
      </group>
      {lid && (
        <group {...it.props} position={[HN.cal.x, 0, HN.cal.z]}>
          <HitBox args={[0.8, 0.12, 0.8]} position={[0, CUP_H + 0.03, 0]} />
        </group>
      )}
      <HoverRing
        show={it.hover}
        x={lid ? HN.cal.x : x}
        z={lid ? HN.cal.z : z}
        r={0.42}
        label={!cup ? t('hn.n.pickCup') : lid ? t('hn.hand.lidOff') : t('hn.hand.lidOn')}
        labelY={lid ? 1.1 : 0.5}
      />
    </group>
  )
}

function ThermoStand() {
  const t = useT()
  const thermo = useHeat((s) => s.thermo)
  const click = useHeat((s) => s.clickThermo)
  const active = useHeat(isActive)
  // the stand always gives you the thermometer, wherever it is (except during a reaction)
  const it = useInteractive(!(active && thermo === 'cal'), click)
  const { x, z } = HN.thermo
  return (
    <group>
      <group {...it.props} position={[x, 0, z]}>
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.15, 0.17, 0.06, 20]} />
          <meshStandardMaterial color="#3a3d48" />
        </mesh>
        <mesh position={[0, 0.4, -0.06]}>
          <boxGeometry args={[0.04, 0.75, 0.04]} />
          <meshStandardMaterial color="#5a5f70" />
        </mesh>
        {thermo === 'rest' && (
          <group position={[0, 0.07, 0]}>
            <ThermometerModel reading={ROOM_C} />
          </group>
        )}
        <HitBox args={[0.4, 1.2, 0.4]} position={[0, 0.6, 0]} />
      </group>
      <HoverRing
        show={it.hover}
        x={x}
        z={z}
        r={0.24}
        label={thermo === 'hand' ? t('hn.hand.thermoBack') : t('hn.hand.thermo')}
        labelY={1.45}
      />
    </group>
  )
}

function Bottle({ r, i }: { r: Reagent; i: number }) {
  const t = useT()
  const pouring = useHeat((s) => s.pouring)
  const thermal = useHeat((s) => s.thermal)
  const controls = useThree((st) => st.controls) as OrbitControlsImpl | null
  const it = useInteractive(true)
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (controls) controls.enabled = false
    useHeat.getState().startPour(r)
    const up = () => {
      useHeat.getState().stopPour()
      if (controls) controls.enabled = true
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  const tex = useMemo(() => textTexture(NAME[r], { stripe: REAGENT_COLOUR[r], size: r === 'CH3COOH' ? 34 : 46 }), [r])
  const x = HN.bottles.x0 + i * HN.bottles.dx
  const z = HN.bottles.z - (i % 2) * 0.2
  return (
    <group>
      <group {...it.props} onPointerDown={onDown} position={[x, 0, z]} visible={pouring !== r}>
        <mesh position={[0, 0.34, 0]} renderOrder={3}>
          <cylinderGeometry args={[0.22, 0.22, 0.68, 24, 1, true]} />
          {glass(0.3)}
        </mesh>
        <mesh position={[0, 0.27, 0]} renderOrder={1}>
          <cylinderGeometry args={[0.2, 0.2, 0.5, 24]} />
          {thermal ? (
            <meshBasicMaterial color={thermalColour(ROOM_C)} toneMapped={false} />
          ) : (
            <meshPhysicalMaterial color={LIQUID} transparent opacity={0.65} depthWrite={false} />
          )}
        </mesh>
        <mesh position={[0, 0.74, 0]}>
          <cylinderGeometry args={[0.1, 0.12, 0.12, 18]} />
          <meshStandardMaterial color={REAGENT_COLOUR[r]} />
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
        label={`${t('hn.hand.pour')} ${NAME[r][0]} → ${isAcid(r) ? t('hn.part.beaker') : t('hn.part.cal')}`}
        labelY={1.15}
      />
    </group>
  )
}

/** While a bottle is pressed: it tips over its cup and a stream runs in. */
function PouringBottle() {
  const pouring = useHeat((s) => s.pouring)
  const stream = useRef<THREE.Mesh>(null)
  const dest = pouring && isAcid(pouring) ? { ...HN.beaker, h: BEAKER_H } : { ...HN.cal, h: CUP_H }
  const MOUTH = { x: dest.x - 0.08, y: dest.h + 0.2 }
  useFrame(({ clock }) => {
    const m = stream.current
    const s = useHeat.getState()
    if (!m || !s.pouring) return
    const c = isAcid(s.pouring) ? s.beaker : s.cal
    const bottom = levelIn(isAcid(s.pouring) ? c.vol * 1.6 : c.vol, dest.h)
    const len = Math.max(0.01, MOUTH.y - bottom)
    m.scale.set(1 + Math.sin(clock.elapsedTime * 40) * 0.08, len, 1)
    m.position.y = bottom + len / 2
  })
  if (!pouring) return null
  const th = -2.0
  const ox = MOUTH.x + 0.7 * Math.sin(th)
  const oy = MOUTH.y - 0.7 * Math.cos(th)
  return (
    <group>
      <group position={[ox, oy, dest.z]} rotation={[0, 0, th]}>
        <mesh position={[0, 0.3, 0]} renderOrder={3}>
          <cylinderGeometry args={[0.2, 0.2, 0.6, 24, 1, true]} />
          {glass(0.3)}
        </mesh>
        <mesh position={[0, 0.44, 0]} renderOrder={1}>
          <cylinderGeometry args={[0.18, 0.18, 0.26, 24]} />
          <meshPhysicalMaterial color={LIQUID} transparent opacity={0.65} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.62, 0]}>
          <cylinderGeometry args={[0.09, 0.11, 0.1, 18]} />
          <meshStandardMaterial color={REAGENT_COLOUR[pouring]} />
        </mesh>
      </group>
      <mesh ref={stream} position={[MOUTH.x, 0.6, dest.z]} renderOrder={2} raycast={() => null}>
        <cylinderGeometry args={[0.018, 0.013, 1, 10]} />
        <meshPhysicalMaterial color="#cfe6f5" transparent opacity={0.75} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** Fill marks (50 and 100 cm³) on the bench next to the calorimeter, as a guide. */
function FillGuide() {
  const pouring = useHeat((s) => s.pouring)
  if (!pouring) return null
  const isA = isAcid(pouring)
  const p = isA ? HN.beaker : HN.cal
  const h = isA ? BEAKER_H : CUP_H
  return (
    <group>
      {MARKS.map((v) => (
        <Tag key={v} position={[p.x + (isA ? 0.42 : 0.5), levelIn(isA ? v * 1.6 : v, h), p.z + 0.2]}>
          — {v} cm³
        </Tag>
      ))}
    </group>
  )
}

function Sink() {
  const t = useT()
  const click = useHeat((s) => s.clickSink)
  const it = useInteractive(true, click)
  const { x, z } = HN.sink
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
      <HoverRing show={it.hover} x={x} z={z} r={0.6} label={t('hn.hand.sink')} labelY={1.2} />
    </group>
  )
}

function BenchGoggles() {
  const t = useT()
  const on = useHeat((s) => s.goggles)
  const toggle = useHeat((s) => s.toggleGoggles)
  const it = useInteractive(!on, toggle)
  if (on) return null
  return (
    <group>
      <group {...it.props}>
        <Goggles position={[HN.goggles.x, 0, HN.goggles.z]} />
        <HitBox args={[0.8, 0.4, 0.6]} position={[HN.goggles.x, 0.18, HN.goggles.z]} />
      </group>
      <HoverRing show={it.hover} x={HN.goggles.x} z={HN.goggles.z} r={0.5} label={t('ak.hand.goggles')} labelY={0.7} />
    </group>
  )
}

function BenchNotebook() {
  const t = useT()
  const runs = useHeat((s) => s.runs.filter((r) => r.recorded != null).length)
  const missions = useHeat((s) => Object.values(s.missions).filter(Boolean).length)
  const toggle = useHeat((s) => s.togglePanel)
  const cover = useMemo(
    () => textTexture([t('sl.notebook'), `${missions} / 4 · ${runs} ${t('rr.runs').toLowerCase()}`], { bg: '#24408e', fg: '#fffdf8', w: 256, h: 192, size: 40 }),
    [t, runs, missions],
  )
  const it = useInteractive(true, () => toggle(true, 'results'))
  const { x, z } = HN.notebook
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
        <HitBox args={[1.0, 0.25, 0.8]} position={[0.05, 0.1, 0]} />
      </group>
      <HoverRing show={it.hover} x={x} z={z} r={0.55} label={t('el.hand.notebook')} labelY={0.55} />
    </group>
  )
}

function Ticker() {
  const tick = useHeat((s) => s.tick)
  useFrame((_, dt) => tick(Math.min(dt, 0.1)))
  return null
}

/** Dims the room when the heat-vision camera is on. */
function Lights() {
  const thermal = useHeat((s) => s.thermal)
  return (
    <>
      <color attach="background" args={[thermal ? '#0b1030' : '#f5f1ea']} />
      <fog attach="fog" args={[thermal ? '#0b1030' : '#f5f1ea', 26, 50]} />
      <ambientLight intensity={thermal ? 0.18 : 0.8} color={thermal ? '#5a6cff' : '#ffffff'} />
      <directionalLight position={[3, 8, 6]} intensity={thermal ? 0.25 : 1.4} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-6, 4, -4]} intensity={thermal ? 0.1 : 0.4} color="#ffe3ea" />
    </>
  )
}

/* =====================================================================
   Camera
   ===================================================================== */

function baseView(view: HnView) {
  if (view === 'cup') return { pos: new THREE.Vector3(0.45, 1.55, 2.9), look: new THREE.Vector3(0.35, 0.45, 0.35) }
  return { pos: new THREE.Vector3(0.1, 3.6, 6.9), look: new THREE.Vector3(-0.2, 0.5, 0.3) }
}

function viewTarget(view: HnView, aspect = 1.6) {
  const base = baseView(view)
  const k = THREE.MathUtils.clamp((view === 'overview' ? 1.45 : 1.15) / aspect, 1, view === 'overview' ? 2.4 : 1.7)
  if (k === 1) return base
  return { pos: base.look.clone().add(base.pos.clone().sub(base.look).multiplyScalar(k)), look: base.look }
}

function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const view = useHeat((s) => s.view)
  const setView = useHeat((s) => s.setView)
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
  const zoomReq = useHeat((s) => s.zoomRequest)
  const panReq = useHeat((s) => s.panRequest)
  useEffect(() => {
    const c = controls.current
    if (!c || zoomReq.id === 0) return
    const offset = camera.position.clone().sub(c.target)
    const dist = THREE.MathUtils.clamp(offset.length() * zoomReq.factor, c.minDistance, c.maxDistance)
    camera.position.copy(c.target).add(offset.setLength(dist))
    c.update()
    useHeat.getState().setView('free')
  }, [zoomReq, camera, controls])
  useEffect(() => {
    const c = controls.current
    if (!c || panReq.id === 0) return
    slideX(c, panReq.dx)
    useHeat.getState().setView('free')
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
      __hnScreen?: (x: number, y: number, z: number) => [number, number]
      __hnTest?: boolean
      __hnStore?: typeof useHeat
    }
    if (w.__hnTest) w.__hnStore = useHeat
    w.__hnScreen = (x, y, z) => {
      const v = new THREE.Vector3(x, y, z).project(camera)
      const r = gl.domElement.getBoundingClientRect()
      return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]
    }
    return () => {
      delete w.__hnScreen
    }
  }, [camera, gl])
  return null
}

const LABELS: { key: string; pos: [number, number, number] }[] = [
  { key: 'hn.part.cal', pos: [HN.cal.x, 1.0, HN.cal.z - 0.5] },
  { key: 'hn.part.beaker', pos: [HN.beaker.x + 0.2, 0.85, HN.beaker.z + 0.4] },
  { key: 'hn.part.shelf', pos: [HN.shelf.x0 + HN.shelf.dx, 0.95, HN.shelf.z] },
  { key: 'hn.part.lid', pos: [HN.lid.x, 0.3, HN.lid.z + 0.4] },
  { key: 'hn.part.thermo', pos: [HN.thermo.x + 0.3, 1.35, HN.thermo.z] },
  { key: 'hn.part.bottles', pos: [HN.bottles.x0 + HN.bottles.dx * 1.5, 1.05, HN.bottles.z] },
  { key: 'rr.part.sink', pos: [HN.sink.x, 1.1, HN.sink.z] },
  { key: 'sl.notebook', pos: [HN.notebook.x, 0.4, HN.notebook.z] },
]

function Labels() {
  const t = useT()
  const show = useHeat((s) => s.showLabels)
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

export default function HeatScene() {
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
      useHeat.getState().setView('free')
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
        <Lights />
        <AlkaliBench />
        <Calorimeter />
        <AcidBeaker />
        <Shelf />
        <BenchLid />
        <ThermoStand />
        {REAGENTS.map((r, i) => (
          <Bottle key={r} r={r} i={i} />
        ))}
        <PouringBottle />
        <FillGuide />
        <Sink />
        <BenchGoggles />
        <BenchNotebook />
        <HeldThermo />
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
