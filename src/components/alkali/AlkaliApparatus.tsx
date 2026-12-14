import { useMemo } from 'react'
import * as THREE from 'three'

/* Layout of the alkali-metal bench (scene units; bench top is y = 0). */
export const AK = {
  trough: { x: 0, z: -0.25, w: 2.8, d: 1.6, h: 1.0, wall: 0.04 },
  screen: { z: 1.2, w: 3.3, h: 1.6 },
  bottles: [
    { id: 'Li', x: -3.45, z: -1.0 },
    { id: 'Na', x: -2.7, z: -1.0 },
    { id: 'K', x: -1.95, z: -1.0 },
  ],
  tile: { x: 2.9, z: 0.35, w: 1.7, d: 1.3 },
  filter: { x: 2.55, z: -1.25 },
  litmus: { x: 3.55, z: -1.25 },
  goggles: { x: 3.55, z: 1.75 },
  heater: { x: -2.85, z: 1.0 },
} as const

/* ---------- Materials ---------- */

function Glass({ opacity = 0.2 }: { opacity?: number }) {
  return (
    <meshPhysicalMaterial
      color="#eaf4fa"
      roughness={0.05}
      transparent
      opacity={opacity}
      depthWrite={false}
      side={THREE.DoubleSide}
    />
  )
}

function Metal({ color = '#c7ccd4' }: { color?: string }) {
  return <meshStandardMaterial color={color} metalness={0.75} roughness={0.28} />
}

/** A small printed label (chemical symbol + name + hazard stripe) as a canvas texture. */
function useLabelTexture(symbol: string, name: string) {
  return useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 160
    const g = c.getContext('2d')!
    g.fillStyle = '#fffdf8'
    g.fillRect(0, 0, 256, 160)
    // hazard stripe
    g.fillStyle = '#e8743b'
    g.fillRect(0, 0, 256, 26)
    g.fillStyle = '#ffffff'
    g.font = 'bold 18px sans-serif'
    g.textAlign = 'center'
    g.fillText('⚠ DANGER · BAHAYA', 128, 19)
    g.fillStyle = '#1f2547'
    g.font = 'bold 72px sans-serif'
    g.fillText(symbol, 128, 102)
    g.font = '22px sans-serif'
    g.fillText(name, 128, 142)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return tex
  }, [symbol, name])
}

/* ---------- Bench ---------- */

export function AlkaliBench() {
  return (
    <mesh position={[0, -0.15, 0]} receiveShadow>
      <boxGeometry args={[9.4, 0.3, 5]} />
      <meshStandardMaterial color="#d9c7a8" roughness={0.85} />
    </mesh>
  )
}

/* ---------- Glass trough with water ---------- */

export function Trough({ waterHeight = 0.55, waterColor = '#8fcbe6' }: { waterHeight?: number; waterColor?: string }) {
  const { x, z, w, d, h, wall } = AK.trough
  const walls: { p: [number, number, number]; s: [number, number, number] }[] = [
    { p: [0, wall / 2, 0], s: [w, wall, d] }, // bottom
    { p: [0, h / 2, d / 2], s: [w, h, wall] },
    { p: [0, h / 2, -d / 2], s: [w, h, wall] },
    { p: [w / 2, h / 2, 0], s: [wall, h, d] },
    { p: [-w / 2, h / 2, 0], s: [wall, h, d] },
  ]
  const wh = Math.max(0.001, waterHeight)
  return (
    <group position={[x, 0, z]}>
      {walls.map((wl, i) => (
        <mesh key={i} position={wl.p} renderOrder={3}>
          <boxGeometry args={wl.s} />
          <Glass opacity={0.24} />
        </mesh>
      ))}
      {/* rim highlight */}
      <mesh position={[0, h, 0]}>
        <boxGeometry args={[w + 0.02, 0.025, d + 0.02]} />
        <meshStandardMaterial color="#dff0f8" transparent opacity={0.6} depthWrite={false} />
      </mesh>
      {waterHeight > 0.01 && (
        <mesh position={[0, wall + wh / 2, 0]} renderOrder={1}>
          <boxGeometry args={[w - wall * 2, wh, d - wall * 2]} />
          <meshPhysicalMaterial color={waterColor} transparent opacity={0.55} roughness={0.1} depthWrite={false} />
        </mesh>
      )}
      {waterHeight > 0.01 && (
        <mesh position={[0, wall + wh + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
          <planeGeometry args={[w - wall * 2, d - wall * 2]} />
          <meshPhysicalMaterial color="#cdeefa" transparent opacity={0.6} roughness={0.05} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}

/* ---------- Safety screen (clear acrylic shield) ---------- */

export function SafetyScreen() {
  const { z, w, h } = AK.screen
  return (
    <group position={[AK.trough.x, 0, z]}>
      <mesh position={[0, h / 2 + 0.12, 0]} renderOrder={4}>
        <boxGeometry args={[w, h, 0.03]} />
        <meshPhysicalMaterial color="#d8ecff" transparent opacity={0.16} roughness={0.02} depthWrite={false} />
      </mesh>
      {/* frame */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * w) / 2, h / 2 + 0.12, 0]} castShadow>
          <boxGeometry args={[0.06, h, 0.06]} />
          <meshStandardMaterial color="#2b3157" roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, h + 0.12, 0]}>
        <boxGeometry args={[w + 0.06, 0.06, 0.06]} />
        <meshStandardMaterial color="#2b3157" roughness={0.5} />
      </mesh>
      {/* feet */}
      {[-1, 1].map((s) => (
        <mesh key={`f${s}`} position={[(s * w) / 2, 0.06, 0]} castShadow>
          <boxGeometry args={[0.18, 0.12, 0.7]} />
          <meshStandardMaterial color="#2b3157" roughness={0.5} />
        </mesh>
      ))}
    </group>
  )
}

/* ---------- Reagent bottle: metal stored under paraffin oil ---------- */

const NAMES: Record<string, string> = { Li: 'Lithium', Na: 'Sodium', K: 'Potassium' }

export function ReagentBottle({
  id,
  x,
  z,
  lumps = 4,
  open = false,
}: {
  id: string
  x: number
  z: number
  lumps?: number
  open?: boolean
}) {
  const label = useLabelTexture(id, NAMES[id] ?? id)
  const r = 0.3
  const bh = 0.82
  // fixed pseudo-random lump positions so they don't jump between renders
  const pieces = useMemo(
    () =>
      Array.from({ length: lumps }, (_, i) => {
        const a = i * 2.3 + id.length
        return {
          p: [Math.cos(a) * 0.12, 0.1 + (i % 2) * 0.07, Math.sin(a) * 0.12] as [number, number, number],
          s: 0.07 + ((i * 37) % 5) * 0.008,
          rot: [a, a * 0.7, 0] as [number, number, number],
        }
      }),
    [id, lumps],
  )
  return (
    <group position={[x, 0, z]}>
      {/* amber glass jar */}
      <mesh position={[0, bh / 2, 0]} renderOrder={3}>
        <cylinderGeometry args={[r, r, bh, 32, 1, true]} />
        <meshPhysicalMaterial color="#b0742f" transparent opacity={0.35} roughness={0.1} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[r, r, 0.04, 32]} />
        <meshPhysicalMaterial color="#9a6427" transparent opacity={0.5} />
      </mesh>
      {/* paraffin oil */}
      <mesh position={[0, 0.3, 0]} renderOrder={1}>
        <cylinderGeometry args={[r - 0.02, r - 0.02, 0.56, 32]} />
        <meshPhysicalMaterial color="#f1dc8f" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      {/* metal lumps */}
      {pieces.map((pc, i) => (
        <mesh key={i} position={pc.p} rotation={pc.rot} castShadow>
          <dodecahedronGeometry args={[pc.s, 0]} />
          <Metal color={id === 'Li' ? '#b9bcc2' : id === 'K' ? '#c9c6bd' : '#cfd3d8'} />
        </mesh>
      ))}
      {/* neck + black screw lid */}
      <mesh position={[0, bh + 0.05, 0]}>
        <cylinderGeometry args={[0.2, r, 0.1, 32]} />
        <meshPhysicalMaterial color="#b0742f" transparent opacity={0.4} />
      </mesh>
      {/* lid: lifted off and set down beside the jar when the bottle is open */}
      <mesh position={open ? [0.2, 0.08, -0.52] : [0, bh + 0.17, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.22, 0.16, 32]} />
        <meshStandardMaterial color="#1e1f26" roughness={0.6} />
      </mesh>
      {/* printed label */}
      <mesh position={[0, 0.5, r + 0.005]}>
        <planeGeometry args={[0.46, 0.29]} />
        <meshStandardMaterial map={label} roughness={0.7} />
      </mesh>
    </group>
  )
}

/* ---------- White tile with knife and forceps ---------- */

export function Knife({ position = [0, 0, 0], rotationY = 0 }: { position?: [number, number, number]; rotationY?: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[-0.28, 0.03, 0]} castShadow>
        <boxGeometry args={[0.42, 0.06, 0.09]} />
        <meshStandardMaterial color="#3a2e2a" roughness={0.6} />
      </mesh>
      <mesh position={[0.2, 0.012, 0]} castShadow>
        <boxGeometry args={[0.55, 0.012, 0.11]} />
        <Metal />
      </mesh>
    </group>
  )
}

export function Forceps({ position = [0, 0, 0], rotationY = 0 }: { position?: [number, number, number]; rotationY?: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0.015, s * 0.03]} rotation={[0, s * 0.06, 0]} castShadow>
          <boxGeometry args={[0.8, 0.02, 0.035]} />
          <Metal color="#d5d9df" />
        </mesh>
      ))}
      <mesh position={[-0.4, 0.015, 0]}>
        <boxGeometry args={[0.06, 0.03, 0.1]} />
        <Metal color="#d5d9df" />
      </mesh>
    </group>
  )
}

/** Where the knife and forceps rest on the tile (world coordinates). */
export const KNIFE_REST: [number, number, number] = [AK.tile.x - 0.15, 0.04, AK.tile.z - 0.3]
export const FORCEPS_REST: [number, number, number] = [AK.tile.x + 0.05, 0.04, AK.tile.z + 0.3]

export function TileBase() {
  const { x, z, w, d } = AK.tile
  return (
    <mesh position={[x, 0.02, z]} receiveShadow castShadow>
      <boxGeometry args={[w, 0.04, d]} />
      <meshStandardMaterial color="#ffffff" roughness={0.35} />
    </mesh>
  )
}

export function Tile() {
  return (
    <group>
      <TileBase />
      <Knife position={KNIFE_REST} rotationY={0.25} />
      <Forceps position={FORCEPS_REST} rotationY={-0.15} />
    </group>
  )
}

/* ---------- Filter paper and red litmus ---------- */

export function FilterPapers() {
  return (
    <group position={[AK.filter.x, 0, AK.filter.z]}>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[i * 0.01, 0.006 + i * 0.006, -i * 0.01]} receiveShadow castShadow>
          <cylinderGeometry args={[0.38, 0.38, 0.005, 40]} />
          <meshStandardMaterial color="#fbfaf6" roughness={0.95} />
        </mesh>
      ))}
    </group>
  )
}

export function LitmusBox() {
  return (
    <group position={[AK.litmus.x, 0, AK.litmus.z]}>
      <mesh position={[0, 0.08, 0]} castShadow>
        <boxGeometry args={[0.5, 0.16, 0.34]} />
        <meshStandardMaterial color="#f0e4cf" roughness={0.8} />
      </mesh>
      {[-0.12, -0.04, 0.04, 0.12].map((dx, i) => (
        <mesh key={i} position={[dx, 0.21, 0]} rotation={[0, 0, (i - 1.5) * 0.08]}>
          <boxGeometry args={[0.05, 0.16, 0.012]} />
          <meshStandardMaterial color="#d9475a" roughness={0.9} />
        </mesh>
      ))}
    </group>
  )
}

/* ---------- Safety goggles ---------- */

export function Goggles({ position = [AK.goggles.x, 0, AK.goggles.z] }: { position?: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, -0.4, 0]}>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.2, 0.16, 0]}>
          <mesh rotation={[Math.PI / 2 - 0.25, 0, 0]}>
            <cylinderGeometry args={[0.17, 0.17, 0.12, 32]} />
            <meshPhysicalMaterial color="#cdeaff" transparent opacity={0.45} roughness={0.05} depthWrite={false} />
          </mesh>
          <mesh rotation={[-0.25, 0, 0]} position={[0, 0, 0.06]}>
            <torusGeometry args={[0.17, 0.025, 10, 32]} />
            <meshStandardMaterial color="#2b3157" roughness={0.5} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.2, 0.06]}>
        <boxGeometry args={[0.1, 0.04, 0.04]} />
        <meshStandardMaterial color="#2b3157" />
      </mesh>
      {/* strap */}
      <mesh position={[0, 0.06, -0.18]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.38, 0.02, 8, 40, Math.PI]} />
        <meshStandardMaterial color="#f2a5b8" roughness={0.8} />
      </mesh>
    </group>
  )
}

/* ---------- Hot plate + beaker of water + thermometer (to choose water temperature) ---------- */

export function Beaker({ tempC = 27, waterLevel = 0.5 }: { tempC?: number; waterLevel?: number }) {
  // thermometer red column grows with temperature (0–100 °C)
  const col = 0.15 + (Math.min(Math.max(tempC, 0), 100) / 100) * 0.75
  return (
    <group>
      <mesh position={[0, 0.36, 0]} renderOrder={3}>
        <cylinderGeometry args={[0.3, 0.3, 0.72, 32, 1, true]} />
        <Glass opacity={0.25} />
      </mesh>
      <mesh position={[0, 0.01, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.02, 32]} />
        <Glass opacity={0.3} />
      </mesh>
      {waterLevel > 0.01 && (
        <mesh position={[0, waterLevel / 2, 0]} renderOrder={1}>
          <cylinderGeometry args={[0.28, 0.28, waterLevel, 32]} />
          <meshPhysicalMaterial color="#8fcbe6" transparent opacity={0.5} depthWrite={false} />
        </mesh>
      )}
      <group position={[0.12, 0, 0.05]} rotation={[0, 0, -0.2]}>
        <mesh position={[0, 0.6, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 1.1, 12]} />
          <Glass opacity={0.5} />
        </mesh>
        <mesh position={[0, 0.07, 0]}>
          <sphereGeometry args={[0.04, 12, 12]} />
          <meshStandardMaterial color="#d9475a" />
        </mesh>
        <mesh position={[0, 0.07 + col / 2, 0]}>
          <cylinderGeometry args={[0.011, 0.011, col, 8]} />
          <meshStandardMaterial color="#d9475a" />
        </mesh>
      </group>
    </group>
  )
}

export function Heater({
  tempC = 27,
  showBeaker = true,
  showKnob = true,
}: {
  tempC?: number
  showBeaker?: boolean
  showKnob?: boolean
}) {
  return (
    <group position={[AK.heater.x, 0, AK.heater.z]}>
      <mesh position={[0, 0.12, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.0, 0.24, 1.0]} />
        <meshStandardMaterial color="#f3f1ec" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.245, 0]}>
        <cylinderGeometry args={[0.38, 0.38, 0.01, 40]} />
        <meshStandardMaterial color={tempC > 40 ? '#c0503a' : '#3a3d48'} roughness={0.5} />
      </mesh>
      {showKnob && (
        <mesh position={[0.32, 0.12, 0.51]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 0.04, 20]} />
          <meshStandardMaterial color="#1f2547" />
        </mesh>
      )}
      {showBeaker && (
        <group position={[0, 0.25, 0]}>
          <Beaker tempC={tempC} />
        </group>
      )}
    </group>
  )
}
