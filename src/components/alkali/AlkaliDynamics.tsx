import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useT } from '../../i18n/useLang'
import { useAlkali, waterHeightFor, type MetalId } from '../../store/alkali'
import { Tag } from '../lab/Apparatus'
import { AK, Goggles, Heater, ReagentBottle } from './AlkaliApparatus'

const INNER_H = AK.trough.h - AK.trough.wall - 0.05

/** Current water surface height (scene units), shared with the piece so it floats on the real surface. */
export const waterSurface: { y: number } = { y: AK.trough.wall }

/* ---------- Water that rises/falls smoothly to the chosen volume ---------- */

export function LiveWater() {
  const volumeL = useAlkali((s) => s.volumeL)
  const tempC = useAlkali((s) => s.tempC)
  const body = useRef<THREE.Mesh>(null)
  const top = useRef<THREE.Mesh>(null)
  const h = useRef(0)
  const { w, d, wall } = AK.trough
  const target = waterHeightFor(volumeL, INNER_H)
  // warmer water gets a faint warm tint so the temperature is visible
  const color = useMemo(
    () => new THREE.Color('#6db6dc').lerp(new THREE.Color('#e8b9a0'), Math.max(0, (tempC - 30) / 80)),
    [tempC],
  )

  useFrame((_, dt) => {
    h.current += (target - h.current) * (1 - Math.exp(-dt * 1.6))
    if (Math.abs(target - h.current) < 0.0005) h.current = target
    const hh = Math.max(0.0001, h.current)
    waterSurface.y = wall + hh
    if (body.current) {
      body.current.scale.y = hh
      body.current.position.y = wall + hh / 2
      body.current.visible = hh > 0.003
    }
    if (top.current) {
      top.current.position.y = wall + hh + 0.001
      top.current.visible = hh > 0.003
    }
  })

  return (
    <group position={[AK.trough.x, 0, AK.trough.z]}>
      <mesh ref={body} renderOrder={1}>
        <boxGeometry args={[w - wall * 2, 1, d - wall * 2]} />
        <meshPhysicalMaterial color={color} transparent opacity={0.72} roughness={0.1} depthWrite={false} />
      </mesh>
      <mesh ref={top} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <planeGeometry args={[w - wall * 2, d - wall * 2]} />
        <meshPhysicalMaterial color="#a9dcf0" transparent opacity={0.55} roughness={0.05} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** Small tag on the trough showing what the student chose. */
export function WaterTag() {
  const t = useT()
  const volumeL = useAlkali((s) => s.volumeL)
  const tempC = useAlkali((s) => s.tempC)
  if (volumeL <= 0) return null
  return (
    <Tag position={[AK.trough.x - 0.95, AK.trough.h + 0.25, AK.trough.z - 0.6]}>
      💧 {volumeL.toFixed(1)} L · 🌡️ {tempC} °C
      <span className="sr-only">{t('ak.part.trough')}</span>
    </Tag>
  )
}

export function LiveHeater() {
  const tempC = useAlkali((s) => s.tempC)
  return <Heater tempC={tempC} />
}

/** Goggles disappear from the bench while the student is wearing them. */
export function BenchGoggles() {
  const on = useAlkali((s) => s.goggles)
  return on ? null : <Goggles />
}

/* ---------- Bottles: the chosen one opens ---------- */

export function LiveBottles() {
  const metal = useAlkali((s) => s.metal)
  const stage = useAlkali((s) => s.stage)
  return (
    <>
      {AK.bottles.map((b) => (
        <ReagentBottle key={b.id} id={b.id} x={b.x} z={b.z} open={metal === b.id && stage === 'inBottle'} />
      ))}
    </>
  )
}

/* ---------- Metal lump + cut piece moving between places ---------- */

export const METAL_COLOR: Record<MetalId, string> = { Li: '#b9bcc2', Na: '#d4d8de', K: '#cdcac2' }

function bottlePos(m: MetalId): THREE.Vector3 {
  const b = AK.bottles.find((x) => x.id === m)!
  return new THREE.Vector3(b.x, 0.22, b.z)
}
const LUMP_ON_TILE = new THREE.Vector3(AK.tile.x + 0.4, 0.13, AK.tile.z - 0.05)
export const PIECE_ON_TILE = new THREE.Vector3(AK.tile.x - 0.15, 0.1, AK.tile.z + 0.2)
export const PIECE_ON_FILTER = new THREE.Vector3(AK.filter.x, 0.08, AK.filter.z)

/** Moves a group towards `target` along an arc whenever the target changes. */
function useArcMove(target: THREE.Vector3, height = 0.9, seconds = 0.9) {
  const ref = useRef<THREE.Group>(null)
  const from = useRef(target.clone())
  const to = useRef(target.clone())
  const tt = useRef(1)
  const key = target.toArray().map((v) => v.toFixed(3)).join(',')

  useEffect(() => {
    const g = ref.current
    from.current.copy(g ? g.position : target)
    to.current.copy(target)
    tt.current = from.current.distanceTo(to.current) < 0.001 ? 1 : 0
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useFrame((_, dt) => {
    const g = ref.current
    if (!g) return
    if (tt.current < 1) {
      tt.current = Math.min(1, tt.current + dt / seconds)
      const e = tt.current < 0.5 ? 2 * tt.current * tt.current : 1 - Math.pow(-2 * tt.current + 2, 2) / 2
      g.position.lerpVectors(from.current, to.current, e)
      g.position.y += Math.sin(Math.PI * tt.current) * height
    } else {
      g.position.copy(to.current)
    }
  })
  return ref
}

export function MetalLump() {
  const metal = useAlkali((s) => s.metal)
  const stage = useAlkali((s) => s.stage)
  const target = useMemo(
    () => (!metal ? LUMP_ON_TILE : stage === 'inBottle' ? bottlePos(metal) : LUMP_ON_TILE),
    [metal, stage],
  )
  const ref = useArcMove(target, 1.1, 1.1)
  if (!metal || stage === 'none') return null
  const cutDone = stage !== 'inBottle' && stage !== 'onTile'
  return (
    <group ref={ref} position={target.toArray()}>
      <mesh castShadow scale={cutDone ? 0.8 : 1} rotation={[0.4, 0.6, 0]}>
        <dodecahedronGeometry args={[0.16, 0]} />
        {/* oily, dull surface straight out of the paraffin */}
        <meshStandardMaterial color={METAL_COLOR[metal]} metalness={0.4} roughness={0.55} />
      </mesh>
      {stage === 'onTile' && (
        <mesh position={[0, -0.075, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.22, 24]} />
          <meshStandardMaterial color="#f1dc8f" transparent opacity={0.45} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}

export function pieceSize(mm: number) {
  return 0.05 + mm * 0.014
}

export function MetalPiece() {
  const metal = useAlkali((s) => s.metal)
  const stage = useAlkali((s) => s.stage)
  const sizeMm = useAlkali((s) => s.sizeMm)
  const target = useMemo(() => {
    if (stage === 'dried') return PIECE_ON_FILTER
    if (stage === 'dropped') return new THREE.Vector3(AK.trough.x, waterSurface.y + 0.02, AK.trough.z + 0.1)
    return PIECE_ON_TILE
  }, [stage])
  const ref = useArcMove(target, stage === 'dropped' ? 1.6 : 0.7, stage === 'dropped' ? 1.2 : 0.9)
  const mesh = useRef<THREE.Mesh>(null)

  // float on the water surface (Step C replaces this with the real reaction)
  useFrame(({ clock }) => {
    if (stage === 'dropped' && mesh.current) {
      mesh.current.position.y = Math.sin(clock.elapsedTime * 3) * 0.01
    } else if (mesh.current) {
      mesh.current.position.y = 0
    }
  })

  // once dropped, the Reaction component takes over the piece
  if (!metal || (stage !== 'cut' && stage !== 'dried')) return null
  const s = pieceSize(sizeMm)
  const shiny = stage !== 'cut'
  return (
    <group ref={ref} position={LUMP_ON_TILE.toArray()}>
      <mesh ref={mesh} castShadow>
        <boxGeometry args={[s, s * 0.8, s]} />
        {/* freshly cut and dried = bright silver; still oily = dull with a yellow film */}
        <meshStandardMaterial
          color={shiny ? '#eef1f5' : '#cfc7a6'}
          metalness={shiny ? 0.35 : 0.2}
          roughness={shiny ? 0.18 : 0.55}
          emissive={shiny ? '#3a3f4a' : '#000000'}
        />
      </mesh>
    </group>
  )
}

/** Oil stains left on the filter paper by every dried piece. */
export function OilStains() {
  const trials = useAlkali((s) => s.trials)
  const stage = useAlkali((s) => s.stage)
  const n = trials.filter((t) => t.dried).length + (stage === 'dried' ? 1 : 0)
  return (
    <group position={[AK.filter.x, 0.032, AK.filter.z]}>
      {Array.from({ length: Math.min(n, 6) }, (_, i) => (
        <mesh key={i} position={[Math.cos(i * 2.1) * 0.15, 0, Math.sin(i * 2.1) * 0.15]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.09, 20]} />
          <meshStandardMaterial color="#e6cf7a" transparent opacity={0.55} depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}
