import { Canvas, useFrame } from '@react-three/fiber'
import { Float } from '@react-three/drei'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useUi } from '../store/ui'

/** Soft, matte "clay" material in a pastel colour. */
function Clay({ color }: { color: string }) {
  return <meshStandardMaterial color={color} roughness={0.55} metalness={0} />
}

function ConicalFlask() {
  const geo = useMemo(() => {
    // Profile of an Erlenmeyer flask (x = radius, y = height), revolved around the Y axis
    const pts = [
      [0.0, 0.0],
      [0.95, 0.0],
      [1.0, 0.06],
      [0.98, 0.14],
      [0.32, 1.35],
      [0.3, 1.95],
      [0.36, 2.0],
      [0.36, 2.08],
      [0.0, 2.08],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    return new THREE.LatheGeometry(pts, 48)
  }, [])
  return (
    <group>
      <mesh geometry={geo} position={[0, -1, 0]}>
        <Clay color="#f2a5b8" />
      </mesh>
      {/* liquid band */}
      <mesh position={[0, -0.72, 0]}>
        <cylinderGeometry args={[0.78, 0.96, 0.5, 48]} />
        <Clay color="#ec7f9c" />
      </mesh>
    </group>
  )
}

function Burette() {
  return (
    <group>
      <mesh position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.16, 0.16, 3.6, 32]} />
        <Clay color="#a9d3b8" />
      </mesh>
      {/* scale rings */}
      {[-0.8, -0.2, 0.4, 1.0, 1.6].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <torusGeometry args={[0.165, 0.018, 8, 32]} />
          <Clay color="#7fb595" />
        </mesh>
      ))}
      {/* stopcock */}
      <mesh position={[0, -1.5, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.07, 0.07, 0.6, 16]} />
        <Clay color="#1f2547" />
      </mesh>
      <mesh position={[0, -1.75, 0]}>
        <coneGeometry args={[0.1, 0.4, 24]} />
        <Clay color="#a9d3b8" />
      </mesh>
    </group>
  )
}

function Beaker() {
  return (
    <group>
      <mesh>
        <cylinderGeometry args={[0.75, 0.72, 1.4, 48, 1, true]} />
        <meshStandardMaterial color="#a7cbe3" roughness={0.55} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.7, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.72, 48]} />
        <Clay color="#a7cbe3" />
      </mesh>
      <mesh position={[0, -0.35, 0]}>
        <cylinderGeometry args={[0.7, 0.7, 0.7, 48]} />
        <Clay color="#f5cf73" />
      </mesh>
    </group>
  )
}

function TestTube() {
  return (
    <group>
      <mesh>
        <capsuleGeometry args={[0.18, 1.6, 8, 24]} />
        <Clay color="#f5cf73" />
      </mesh>
      <mesh position={[0, 0.95, 0]}>
        <torusGeometry args={[0.2, 0.04, 8, 32]} />
        <Clay color="#e0b24f" />
      </mesh>
    </group>
  )
}

/** Slowly turns the whole group; stops when animations are paused. */
function Turntable({ children, paused }: { children: React.ReactNode; paused: boolean }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (!paused && ref.current) ref.current.rotation.y += dt * 0.12
  })
  return <group ref={ref}>{children}</group>
}

export default function HeroGlassware() {
  const paused = useUi((s) => s.motionOff)
  const speed = paused ? 0 : 1.2

  return (
    <Canvas
      camera={{ position: [0, 0.6, 9], fov: 38 }}
      dpr={[1, 1.75]}
      frameloop={paused ? 'demand' : 'always'}
      gl={{ antialias: true, alpha: true }}
      aria-label="Floating 3D lab glassware"
    >
      <ambientLight intensity={0.9} />
      <directionalLight position={[4, 6, 5]} intensity={1.6} />
      <directionalLight position={[-5, 2, -3]} intensity={0.5} color="#ffd9e2" />
      <Turntable paused={paused}>
        <Float speed={speed} rotationIntensity={0.5} floatIntensity={0.8}>
          <group position={[-1.3, -0.6, 0]} rotation={[0.25, 0.4, -0.15]}>
            <ConicalFlask />
          </group>
        </Float>
        <Float speed={speed * 0.9} rotationIntensity={0.6} floatIntensity={0.9}>
          <group position={[1.6, 0.7, -0.6]} rotation={[0.1, 0, 0.35]}>
            <Burette />
          </group>
        </Float>
        <Float speed={speed * 1.1} rotationIntensity={0.7} floatIntensity={0.7}>
          <group position={[1.5, -1.8, 0.8]} rotation={[0.35, 0.3, -0.25]}>
            <Beaker />
          </group>
        </Float>
        <Float speed={speed * 0.8} rotationIntensity={0.8} floatIntensity={1}>
          <group position={[-1.4, 1.9, -0.4]} rotation={[0.2, 0, -0.7]}>
            <TestTube />
          </group>
        </Float>
      </Turntable>
    </Canvas>
  )
}
