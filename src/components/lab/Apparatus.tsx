import { Html } from '@react-three/drei'
import { useMemo } from 'react'
import * as THREE from 'three'
import { LAYOUT, TITRATION, readingToY } from '../../config/titration'
import { makeBuretteScaleTexture } from './BuretteScale'
import { heightForVolume, innerRadius, liquidOutline } from '../../sim/flaskShape'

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

/** Conical flask. `liquidHeight` is the liquid surface height from the flask base (0 = empty). */
/** Printed text on the glass (transparent background). */
function glassText(lines: string[], w = 256, h = 64, big = 34) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.strokeStyle = '#ffffff'
  g.lineWidth = 5
  g.textBaseline = 'middle'
  g.font = `bold ${big}px sans-serif`
  if (lines.length === 1) {
    // a tick line with its number
    g.beginPath()
    g.moveTo(8, h / 2)
    g.lineTo(96, h / 2)
    g.stroke()
    g.fillText(lines[0], 108, h / 2)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function stickerTexture(top: string, bottom: string) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#fffdf8'
  g.fillRect(0, 0, 256, 128)
  g.strokeStyle = '#d8cbb2'
  g.lineWidth = 6
  g.strokeRect(3, 3, 250, 122)
  g.fillStyle = '#1f2547'
  g.textAlign = 'center'
  g.font = 'bold 46px sans-serif'
  g.fillText(top, 128, 54)
  g.font = 'bold 36px sans-serif'
  g.fillStyle = '#24408e'
  g.fillText(bottom, 128, 102)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Slope of the flask's cone (how much the glass leans in). */
const CONE_TILT = Math.atan((0.74 - 0.2) / (LAYOUT.flaskHeight * 0.72 - 0.12))

/** Rough volume marks printed on the flask (25, 50, 75 cm³), like a real conical flask. */
function FlaskMarks() {
  const marks = useMemo(
    () =>
      [25, 50, 75].map((v) => {
        const y = heightForVolume(v) + 0.03
        return { v, y, r: innerRadius(y) + 0.045, tex: glassText([`${v}`]) }
      }),
    [],
  )
  return (
    <group>
      {marks.map((m) => (
        <mesh key={m.v} position={[0.06, m.y, m.r]} rotation={[-CONE_TILT, 0, 0]} renderOrder={4}>
          <planeGeometry args={[0.36, 0.09]} />
          <meshBasicMaterial map={m.tex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

/** Sticker on the flask saying how much NaOH was pipetted in. */
function FlaskSticker({ volume }: { volume: number }) {
  const tex = useMemo(() => stickerTexture('NaOH', `${volume.toFixed(2)} cm³`), [volume])
  const y = 0.32
  const r = innerRadius(y) + 0.05
  return (
    <group rotation={[0, -0.95, 0]}>
      <mesh position={[0, y, r]} rotation={[-CONE_TILT, 0, 0]} renderOrder={4}>
        <planeGeometry args={[0.36, 0.18]} />
        <meshStandardMaterial map={tex} roughness={0.8} />
      </mesh>
    </group>
  )
}

export function ConicalFlask({
  color,
  liquidHeight,
  naoh,
}: {
  color: string
  liquidHeight: number
  /** cm³ of NaOH pipetted in (shown on a sticker), or null before it is added */
  naoh?: number | null
}) {
  const glass = useMemo(() => {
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
    return new THREE.LatheGeometry(
      outline.map(([x, y]) => new THREE.Vector2(x, y)),
      48,
    )
  }, [])

  // Rebuild the liquid shape only when the level changes noticeably
  const level = Math.round(liquidHeight * 400) / 400
  const liquid = useMemo(() => {
    if (level <= 0.035) return null
    return new THREE.LatheGeometry(
      liquidOutline(level).map(([x, y]) => new THREE.Vector2(x, y)),
      48,
    )
  }, [level])

  return (
    <group>
      {liquid && (
        <mesh geometry={liquid} renderOrder={1}>
          <meshStandardMaterial color={color} transparent opacity={0.85} roughness={0.25} />
        </mesh>
      )}
      <mesh geometry={glass} renderOrder={2} castShadow>
        <Glass />
      </mesh>
      <FlaskMarks />
      {naoh != null && <FlaskSticker volume={naoh} />}
    </group>
  )
}
