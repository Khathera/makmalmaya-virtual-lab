import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { LAYOUT } from '../../config/titration'
import { flaskColor, phAfter, pinkness } from '../../sim/titration'
import { apparentVolume } from '../../sim/errors'
import { heightForVolume } from '../../sim/flaskShape'
import { flaskVolume, useLab } from '../../store/lab'
import { ConicalFlask } from './Apparatus'

/** Advances the simulation every frame. */
export function SimDriver() {
  const tick = useLab((s) => s.tick)
  useFrame((_, dt) => tick(Math.min(dt, 0.1)))
  return null
}

const FLASK_Y = LAYOUT.baseTopY + 0.04

/** Current liquid surface height in scene coordinates (drops stop here). */
function surfaceY() {
  return FLASK_Y + heightForVolume(flaskVolume(useLab.getState()))
}

/** The flask: colour follows the pH, and it wobbles when swirled. */
export function Flask() {
  const reading = useLab((s) => s.reading)
  const alkaliFill = useLab((s) => s.alkaliFill)
  const alkaliVolume = useLab((s) => s.alkaliVolume)
  const prep = useLab((s) => s.prep)
  const indicatorFill = useLab((s) => s.indicatorFill)
  const unmixed = useLab((s) => s.addedSinceSwirl)
  const ref = useRef<THREE.Group>(null)
  // No indicator yet = colourless; with indicator, pink depends on the pH the student can see
  // (unswirled acid makes the colour fade too early)
  const color = useMemo(
    () => flaskColor(indicatorFill * pinkness(phAfter(apparentVolume(reading, unmixed)))),
    [reading, indicatorFill, unmixed],
  )
  const liquidHeight = heightForVolume(flaskVolume({ alkaliFill, reading, alkaliVolume }))

  useFrame(() => {
    const g = ref.current
    if (!g) return
    const t = (performance.now() - useLab.getState().swirlAt) / 1000
    if (t >= 0 && t < 1.6) {
      const damp = Math.exp(-t * 2.2)
      g.rotation.x = 0.1 * Math.sin(t * 14) * damp
      g.rotation.z = 0.1 * Math.cos(t * 14) * damp
      g.position.x = LAYOUT.buretteX + 0.06 * Math.sin(t * 14) * damp
    } else {
      g.rotation.set(0, 0, 0)
      g.position.x = LAYOUT.buretteX
    }
  })

  return (
    <group ref={ref} position={[LAYOUT.buretteX, FLASK_Y, LAYOUT.buretteZ]}>
      <ConicalFlask color={color} liquidHeight={liquidHeight} naoh={prep === 'empty' ? null : alkaliVolume} />
    </group>
  )
}

const MAX_DROPS = 14
const DROP_INTERVAL = { closed: Infinity, drop: 0.5, slow: 0.1, fast: Infinity } as const
const G = 9.8 * 0.6 // scene gravity, slowed a little so drops are visible

/** Falling drops (drop-by-drop and slow) or a thin stream (fast). */
export function Drops() {
  const flow = useLab((s) => s.flow)
  const meshes = useRef<(THREE.Mesh | null)[]>([])
  const state = useRef(
    Array.from({ length: MAX_DROPS }, () => ({ alive: false, y: 0, v: 0 })),
  )
  const sinceLast = useRef(0)
  const stream = useRef<THREE.Mesh>(null)

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const interval = DROP_INTERVAL[flow]
    sinceLast.current += dt
    if (sinceLast.current >= interval) {
      sinceLast.current = 0
      const free = state.current.find((d) => !d.alive)
      if (free) {
        free.alive = true
        free.y = LAYOUT.tipY - 0.04
        free.v = 0
      }
    }
    state.current.forEach((d, i) => {
      const m = meshes.current[i]
      if (!m) return
      if (d.alive) {
        d.v += G * dt
        d.y -= d.v * dt
        if (d.y <= surfaceY()) d.alive = false
      }
      m.visible = d.alive
      m.position.y = d.y
    })
    if (stream.current) {
      stream.current.visible = flow === 'fast'
      const sy = surfaceY()
      const len = LAYOUT.tipY - sy
      stream.current.scale.y = len
      stream.current.position.y = sy + len / 2
    }
  })

  return (
    <group position={[LAYOUT.buretteX, 0, LAYOUT.buretteZ]}>
      {state.current.map((_, i) => (
        <mesh key={i} ref={(m) => (meshes.current[i] = m)} visible={false} scale={[1, 1.35, 1]}>
          <sphereGeometry args={[0.028, 12, 12]} />
          <meshStandardMaterial color="#bcdcf0" transparent opacity={0.85} roughness={0.1} />
        </mesh>
      ))}
      <mesh ref={stream} visible={false}>
        <cylinderGeometry args={[0.014, 0.02, 1, 10]} />
        <meshStandardMaterial color="#bcdcf0" transparent opacity={0.75} roughness={0.1} />
      </mesh>
    </group>
  )
}
