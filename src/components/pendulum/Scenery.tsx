import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Planet } from '../../sim/pendulum'

/**
 * What you see behind the bench on each planet. Kept simple and calm so it never gets in the way:
 * Earth: a green town with houses, trees, clouds and birds; Moon: grey craters and the Earth in the sky;
 * Mars: red ground and rocks. Nothing here can be clicked.
 */

const FLOOR_Y = -0.9

function noRaycast(o: THREE.Object3D | null) {
  o?.traverse((c) => {
    c.raycast = () => {}
  })
}

function windowsTexture(cols: number, rows: number, wall: string) {
  const c = document.createElement('canvas')
  c.width = cols * 32
  c.height = rows * 40
  const g = c.getContext('2d')!
  g.fillStyle = wall
  g.fillRect(0, 0, c.width, c.height)
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      g.fillStyle = (i * 7 + j * 3) % 5 === 0 ? '#ffe9a8' : '#9ccbe8'
      g.fillRect(i * 32 + 8, j * 40 + 8, 16, 22)
    }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function House({ x, z, wall, roof, s = 1, rot = 0 }: { x: number; z: number; wall: string; roof: string; s?: number; rot?: number }) {
  return (
    <group position={[x, FLOOR_Y, z]} rotation={[0, rot, 0]} scale={s}>
      <mesh position={[0, 0.6, 0]}>
        <boxGeometry args={[1.6, 1.2, 1.3]} />
        <meshStandardMaterial color={wall} roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.55, 0]} rotation={[0, Math.PI / 4, 0]}>
        <coneGeometry args={[1.25, 0.8, 4]} />
        <meshStandardMaterial color={roof} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.35, 0.66]}>
        <boxGeometry args={[0.35, 0.7, 0.02]} />
        <meshStandardMaterial color="#7a4e2d" />
      </mesh>
      {[-0.5, 0.5].map((dx) => (
        <mesh key={dx} position={[dx, 0.75, 0.66]}>
          <boxGeometry args={[0.3, 0.3, 0.02]} />
          <meshStandardMaterial color="#9ccbe8" />
        </mesh>
      ))}
    </group>
  )
}

function Building({ x, z, w, h, d, wall }: { x: number; z: number; w: number; h: number; d: number; wall: string }) {
  const tex = useMemo(() => windowsTexture(Math.round(w * 2), Math.round(h * 1.5), wall), [w, h, wall])
  useEffect(() => () => tex.dispose(), [tex])
  return (
    <mesh position={[x, FLOOR_Y + h / 2, z]}>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial map={tex} roughness={0.9} />
    </mesh>
  )
}

function Tree({ x, z, s = 1 }: { x: number; z: number; s?: number }) {
  return (
    <group position={[x, FLOOR_Y, z]} scale={s}>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.09, 0.13, 1, 8]} />
        <meshStandardMaterial color="#7a5232" />
      </mesh>
      <mesh position={[0, 1.35, 0]}>
        <sphereGeometry args={[0.6, 14, 10]} />
        <meshStandardMaterial color="#3f9b4b" roughness={0.9} />
      </mesh>
      <mesh position={[0.25, 1.65, 0.1]}>
        <sphereGeometry args={[0.38, 12, 9]} />
        <meshStandardMaterial color="#4fb35a" roughness={0.9} />
      </mesh>
    </group>
  )
}

function Cloud({ x, y, z, s = 1 }: { x: number; y: number; z: number; s?: number }) {
  const g = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (!g.current) return
    g.current.position.x += dt * 0.15
    if (g.current.position.x > 30) g.current.position.x = -30
  })
  return (
    <group ref={g} position={[x, y, z]} scale={s}>
      {[
        [0, 0, 0, 1],
        [1, 0.2, 0, 0.8],
        [-1, 0.1, 0, 0.75],
        [0.4, 0.55, 0, 0.7],
      ].map(([dx, dy, dz, r], i) => (
        <mesh key={i} position={[dx, dy, dz]}>
          <sphereGeometry args={[r, 14, 10]} />
          <meshStandardMaterial color="#ffffff" roughness={1} />
        </mesh>
      ))}
    </group>
  )
}

/** A bird gliding in a big circle, flapping now and then. */
function Bird({ cx, cy, cz, r, speed, phase }: { cx: number; cy: number; cz: number; r: number; speed: number; phase: number }) {
  const g = useRef<THREE.Group>(null)
  const left = useRef<THREE.Mesh>(null)
  const right = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * speed + phase
    if (g.current) {
      g.current.position.set(cx + Math.cos(t) * r, cy + Math.sin(t * 2) * 0.3, cz + Math.sin(t) * r * 0.4)
      g.current.rotation.y = -t - Math.PI / 2
    }
    const flap = Math.sin(clock.elapsedTime * 8 + phase) * 0.6
    if (left.current) left.current.rotation.z = flap
    if (right.current) right.current.rotation.z = -flap
  })
  return (
    <group ref={g}>
      <mesh>
        <sphereGeometry args={[0.07, 8, 6]} />
        <meshStandardMaterial color="#2b2e38" />
      </mesh>
      <mesh ref={left} position={[0, 0, 0]}>
        <boxGeometry args={[0.03, 0.01, 0.45]} />
        <meshStandardMaterial color="#2b2e38" />
      </mesh>
      <mesh ref={right} position={[0, 0, 0]} rotation={[0, 0, 0]}>
        <boxGeometry args={[0.03, 0.01, 0.45]} />
        <meshStandardMaterial color="#2b2e38" />
      </mesh>
    </group>
  )
}

function EarthTown() {
  // far behind the bench, and nothing straight behind the pendulum, so the swing is always easy to see
  return (
    <group>
      <mesh position={[0, FLOOR_Y, -50]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[220, 110]} />
        <meshStandardMaterial color="#7cc46a" roughness={1} />
      </mesh>
      <mesh position={[0, FLOOR_Y + 0.01, -16]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[160, 2.2]} />
        <meshStandardMaterial color="#9a9ca3" roughness={1} />
      </mesh>
      <House x={-14} z={-24} wall="#f4e1c1" roof="#c4553a" s={1.3} />
      <House x={-8} z={-26} wall="#e8f1f7" roof="#3b6fd8" s={1.2} rot={0.2} />
      <House x={9} z={-24} wall="#fff2b3" roof="#1f8a5b" s={1.3} rot={-0.15} />
      <House x={16} z={-27} wall="#f7d6df" roof="#7b4bb3" s={1.4} />
      <Building x={-24} z={-48} w={5} h={11} d={4} wall="#c9d1dc" />
      <Building x={-15} z={-52} w={5} h={15} d={4} wall="#d9cbb7" />
      <Building x={17} z={-50} w={5} h={13} d={4} wall="#bfd3c7" />
      <Building x={26} z={-46} w={4} h={9} d={4} wall="#cfc6dc" />
      {[
        [-19, -22, 1.6],
        [-11, -30, 1.8],
        [-4.5, -20, 1.3],
        [5.5, -21, 1.4],
        [13, -31, 1.8],
        [22, -24, 1.7],
      ].map(([x, z, s], i) => (
        <Tree key={i} x={x} z={z} s={s} />
      ))}
      <Cloud x={-18} y={13} z={-60} s={2.5} />
      <Cloud x={6} y={16} z={-70} s={3} />
      <Cloud x={24} y={12} z={-58} s={2.2} />
      <Bird cx={-6} cy={6} cz={-22} r={6} speed={0.25} phase={0} />
      <Bird cx={-5.5} cy={6.4} cz={-22.5} r={6} speed={0.25} phase={0.4} />
      <Bird cx={10} cy={7} cz={-26} r={5} speed={0.2} phase={2} />
    </group>
  )
}

function MoonGround() {
  const earthTex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 128
    const g = c.getContext('2d')!
    g.fillStyle = '#2f7fd0'
    g.fillRect(0, 0, 256, 128)
    g.fillStyle = '#3aa55d'
    ;[
      [40, 50, 34, 24],
      [125, 70, 42, 28],
      [195, 40, 30, 18],
      [80, 100, 22, 12],
    ].forEach(([x, y, rx, ry]) => {
      g.beginPath()
      g.ellipse(x, y, rx, ry, 0.4, 0, Math.PI * 2)
      g.fill()
    })
    g.fillStyle = 'rgba(255,255,255,0.7)'
    g.fillRect(0, 0, 256, 10)
    g.fillRect(0, 118, 256, 10)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => () => earthTex.dispose(), [earthTex])
  const craters = useMemo(
    () => Array.from({ length: 14 }, (_, i) => ({ x: ((i * 37) % 30) - 15, z: -6 - ((i * 13) % 18), r: 0.6 + ((i * 7) % 5) * 0.35 })),
    [],
  )
  return (
    <group>
      <mesh position={[0, FLOOR_Y, -20]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[140, 60]} />
        <meshStandardMaterial color="#9a9a9f" roughness={1} />
      </mesh>
      {craters.map((c, i) => (
        <mesh key={i} position={[c.x, FLOOR_Y + 0.01, c.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[c.r, 24]} />
          <meshStandardMaterial color="#7d7d83" roughness={1} />
        </mesh>
      ))}
      {/* the Earth, far away in the black sky */}
      <mesh position={[9, 4.2, -34]} rotation={[0.3, -0.6, 0]}>
        <sphereGeometry args={[1.6, 28, 20]} />
        <meshStandardMaterial map={earthTex} emissive="#ffffff" emissiveMap={earthTex} emissiveIntensity={0.35} />
      </mesh>
    </group>
  )
}

function MarsGround() {
  const rocks = useMemo(
    () => Array.from({ length: 16 }, (_, i) => ({ x: ((i * 41) % 40) - 20, z: -12 - ((i * 17) % 20), s: 0.25 + ((i * 3) % 5) * 0.15 })),
    [],
  )
  return (
    <group>
      <mesh position={[0, FLOOR_Y, -20]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[140, 60]} />
        <meshStandardMaterial color="#c0643f" roughness={1} />
      </mesh>
      {[
        [-12, -22, 6],
        [6, -26, 8],
        [18, -20, 5],
      ].map(([x, z, r], i) => (
        <mesh key={i} position={[x, FLOOR_Y - r * 0.55, z]}>
          <sphereGeometry args={[r, 24, 16]} />
          <meshStandardMaterial color="#b0553a" roughness={1} />
        </mesh>
      ))}
      {rocks.map((r, i) => (
        <mesh key={i} position={[r.x, FLOOR_Y + r.s * 0.4, r.z]} scale={r.s}>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#8f3f28" roughness={1} />
        </mesh>
      ))}
    </group>
  )
}

export default function Scenery({ planet }: { planet: Planet }) {
  const g = useRef<THREE.Group>(null)
  useEffect(() => noRaycast(g.current), [planet])
  return (
    <group ref={g}>
      {planet === 'earth' && <EarthTown />}
      {planet === 'moon' && <MoonGround />}
      {planet === 'mars' && <MarsGround />}
    </group>
  )
}
