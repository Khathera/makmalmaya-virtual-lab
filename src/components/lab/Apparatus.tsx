import { Html } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'
import { LAYOUT, TITRATION, readingToY } from '../../config/titration'
import { makeBuretteScaleTexture } from './BuretteScale'

/* ---------- Shared materials ---------- */

function Glass() {
  return (
    <meshPhysicalMaterial
      color="#eaf4fa"
      roughness={0.05}
      metalness={0}
      transparent
      opacity={0.22}
      depthWrite={false}
      side={THREE.DoubleSide}
    />
  )
}

/* ---------- Labels (HTML overlays, readable at any angle) ---------- */

export function Tag({ position, children }: { position: [number, number, number]; children: React.ReactNode }) {
  return (
    <Html position={position} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
      <div className="rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-ink shadow ring-1 ring-line">
        {children}
      </div>
    </Html>
  )
}

/* ---------- Bench + tile ---------- */

export function Bench() {
  return (
    <group>
      <mesh position={[0, -0.15, 0]} receiveShadow>
        <boxGeometry args={[9, 0.3, 5]} />
        <meshStandardMaterial color="#d9c7a8" roughness={0.85} />
      </mesh>
      {/* white tile under the flask (sits on the stand base) */}
      <mesh position={[LAYOUT.buretteX, LAYOUT.baseTopY + 0.02, LAYOUT.buretteZ]} receiveShadow>
        <boxGeometry args={[2.2, 0.04, 2.2]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </mesh>
    </group>
  )
}

/* ---------- Retort stand + clamp ---------- */

export function RetortStand() {
  const rodX = LAYOUT.buretteX - 1.1
  const rodZ = LAYOUT.buretteZ - 0.9
  return (
    <group>
      {/* base */}
      <mesh position={[rodX + 0.75, LAYOUT.baseTopY / 2, rodZ + 0.85]} castShadow receiveShadow>
        <boxGeometry args={[2.9, LAYOUT.baseTopY, 3.1]} />
        <meshStandardMaterial color="#2b3157" roughness={0.6} />
      </mesh>
      {/* rod */}
      <mesh position={[rodX, 4.3, rodZ]} castShadow>
        <cylinderGeometry args={[0.06, 0.06, 8.5, 16]} />
        <meshStandardMaterial color="#b9bec9" metalness={0.7} roughness={0.3} />
      </mesh>
      {/* boss head */}
      <mesh position={[rodX, 6.1, rodZ]}>
        <boxGeometry args={[0.22, 0.26, 0.22]} />
        <meshStandardMaterial color="#2b3157" roughness={0.5} />
      </mesh>
      {/* clamp arm towards the burette */}
      <mesh
        position={[(rodX + LAYOUT.buretteX) / 2, 6.1, (rodZ + LAYOUT.buretteZ) / 2]}
        rotation={[0, Math.atan2(LAYOUT.buretteX - rodX, LAYOUT.buretteZ - rodZ), 0]}
      >
        <boxGeometry args={[0.08, 0.08, Math.hypot(LAYOUT.buretteX - rodX, LAYOUT.buretteZ - rodZ)]} />
        <meshStandardMaterial color="#b9bec9" metalness={0.7} roughness={0.3} />
      </mesh>
      {/* clamp jaws around the burette */}
      <mesh position={[LAYOUT.buretteX, 6.1, LAYOUT.buretteZ]}>
        <torusGeometry args={[LAYOUT.buretteRadius + 0.05, 0.04, 8, 24]} />
        <meshStandardMaterial color="#c98b2b" roughness={0.5} />
      </mesh>
    </group>
  )
}

/* ---------- Burette ---------- */

const TAP_ANGLE = { closed: Math.PI / 2, drop: Math.PI / 2.6, slow: Math.PI / 4, fast: 0 } as const

export function Burette({ reading, flow = 'closed' }: { reading: number; flow?: keyof typeof TAP_ANGLE }) {
  const { buretteRadius: r, scaleTopY, scaleBottomY, tubeTopY, tapY, tipY } = LAYOUT
  const scale = useMemo(() => makeBuretteScaleTexture(), [])

  // The scale texture covers the graduated part plus a little padding top and bottom
  const gradHeight = scaleTopY - scaleBottomY
  const unitsPerPx = gradHeight / (TITRATION.buretteCapacity * scale.pxPerCm3)
  const scaleHeight = scale.height * unitsPerPx
  const scaleCenterY = (scaleTopY + scaleBottomY) / 2

  // Liquid column: from just above the tap up to the current reading level
  const levelY = readingToY(reading)
  const liquidBottom = tapY + 0.12
  const liquidTop = levelY + 0.07 * ((r - 0.012) / r) ** 2 // liquid reaches up the walls
  const liquidHeight = Math.max(0.01, liquidTop - liquidBottom)

  // Meniscus: a shallow curved dip at the top of the liquid
  const meniscus = useMemo(() => {
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 12; i++) {
      const x = (i / 12) * (r - 0.012)
      const y = 0.07 * (x / r) ** 2 // lowest at the centre (this is where you read)
      pts.push(new THREE.Vector2(x, y))
    }
    return new THREE.LatheGeometry(pts, 32)
  }, [r])

  const tubeHeight = tubeTopY - (tapY + 0.1)

  return (
    <group position={[LAYOUT.buretteX, 0, LAYOUT.buretteZ]}>
      {/* acid (slightly blue so it is visible) */}
      <mesh position={[0, liquidBottom + liquidHeight / 2, 0]} renderOrder={1}>
        <cylinderGeometry args={[r - 0.012, r - 0.012, liquidHeight, 32, 1, true]} />
        <meshStandardMaterial color="#cfe6f5" transparent opacity={0.55} roughness={0.2} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={meniscus} position={[0, levelY, 0]} renderOrder={2}>
        <meshStandardMaterial color="#6f9cc0" roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      {/* glass tube */}
      <mesh position={[0, tapY + 0.1 + tubeHeight / 2, 0]} renderOrder={3}>
        <cylinderGeometry args={[r, r, tubeHeight, 40, 1, true]} />
        <Glass />
      </mesh>
      {/* printed scale on the front of the tube */}
      <mesh position={[0, scaleCenterY, 0]} renderOrder={4}>
        <cylinderGeometry args={[r + 0.003, r + 0.003, scaleHeight, 24, 1, true, -0.85, 1.7]} />
        <meshBasicMaterial map={scale.texture} transparent depthWrite={false} />
      </mesh>
      {/* stopcock body + handle */}
      <mesh position={[0, tapY, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 0.3, 16]} />
        <Glass />
      </mesh>
      {/* the key turns: handle along the tube = fully open, across = closed */}
      <group position={[0, tapY, 0]} rotation={[TAP_ANGLE[flow], 0, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, 0.62, 16]} />
          <meshStandardMaterial color="#1f2547" roughness={0.4} />
        </mesh>
        <mesh position={[0.34, 0, 0]}>
          <boxGeometry args={[0.06, 0.3, 0.1]} />
          <meshStandardMaterial color={flow === 'closed' ? '#1f2547' : '#c98b2b'} roughness={0.4} />
        </mesh>
      </group>
      {/* tip */}
      <mesh position={[0, (tapY - 0.15 + tipY) / 2, 0]}>
        <cylinderGeometry args={[0.05, 0.018, tapY - 0.15 - tipY, 16]} />
        <Glass />
      </mesh>
    </group>
  )
}

/* ---------- Conical flask with pink alkali ---------- */

/** Height of the liquid surface inside the flask, relative to the flask base. */
export const FLASK_LIQUID_TOP = LAYOUT.flaskHeight * 0.28

export function ConicalFlask({ color = '#f27ca0' }: { color?: string }) {
  const { glass, liquid } = useMemo(() => {
    const H = LAYOUT.flaskHeight
    const outline: [number, number][] = [
      [0.0, 0.0],
      [0.72, 0.0],
      [0.76, 0.05],
      [0.74, 0.12],
      [0.2, H * 0.72],
      [0.19, H * 0.97],
      [0.23, H],
    ]
    const glass = new THREE.LatheGeometry(
      outline.map(([x, y]) => new THREE.Vector2(x, y)),
      48,
    )
    // Liquid fills the bottom ~30% of the flask
    const lh = H * 0.28
    const liquidPts: [number, number][] = [
      [0.0, 0.03],
      [0.7, 0.03],
      [0.71, 0.1],
      [0.71 - (0.51 * (lh - 0.12)) / (H * 0.72 - 0.12), lh],
      [0.0, lh],
    ]
    const liquid = new THREE.LatheGeometry(
      liquidPts.map(([x, y]) => new THREE.Vector2(x, y)),
      48,
    )
    return { glass, liquid }
  }, [])

  return (
    <group>
      <mesh geometry={liquid} renderOrder={1}>
        <meshStandardMaterial color={color} transparent opacity={0.85} roughness={0.25} />
      </mesh>
      <mesh geometry={glass} renderOrder={2} castShadow>
        <Glass />
      </mesh>
    </group>
  )
}
