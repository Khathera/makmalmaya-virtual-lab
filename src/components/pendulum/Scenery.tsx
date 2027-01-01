import { Cloud, Clouds } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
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

/* ---------- Earth: a real-looking countryside ---------- */

/** smooth hills from a few layers of waves (no textures to download) */
function hillHeight(x: number, z: number) {
  const far = THREE.MathUtils.smoothstep(-z, 25, 90) // flat near the bench, gentle hills further away
  const h =
    Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.05) * 2.4 +
    Math.sin(x * 0.11 + z * 0.07) * 1.4 +
    Math.sin(x * 0.27 - z * 0.19) * 0.45
  return (h + 2.2) * far
}

const GRASS = ['#5f9a3d', '#6aa845', '#78b44e', '#8bbd59', '#557f34'].map((c) => new THREE.Color(c))

function Meadow() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(260, 150, 160, 90)
    g.rotateX(-Math.PI / 2)
    g.translate(0, 0, -70)
    const pos = g.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(pos.count * 3)
    const c = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const y = hillHeight(x, z)
      pos.setY(i, y)
      // patchy grass, a little lighter on the tops of the hills
      const n = (Math.sin(x * 0.9) * Math.cos(z * 0.7) + Math.sin(x * 0.23 + z * 0.31)) * 0.5
      const k = THREE.MathUtils.clamp(0.5 + n * 0.5 + y * 0.05, 0, 0.999) * (GRASS.length - 1)
      c.copy(GRASS[Math.floor(k)]).lerp(GRASS[Math.ceil(k)], k % 1)
      col.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.computeVertexNormals()
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} position={[0, FLOOR_Y, 0]} receiveShadow>
      <meshStandardMaterial vertexColors roughness={1} />
    </mesh>
  )
}

/** blue-grey mountains on the horizon, softened by the haze */
function Mountains() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(700, 60, 240, 12)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i) + 30 // 0 at the bottom edge
      // the top edge follows a ridge line; the bottom edge sits on the ground
      const ridge = 16 + Math.sin(x * 0.02 + 0.7) * 8 + Math.sin(x * 0.053 + 2.1) * 4 + Math.abs(Math.sin(x * 0.13)) * 3
      pos.setY(i, (y / 60) * ridge)
    }
    g.computeVertexNormals()
    return g
  }, [])
  useEffect(() => () => geo.dispose(), [geo])
  return (
    <mesh geometry={geo} position={[0, FLOOR_Y - 3, -240]}>
      <meshStandardMaterial color="#7f9bb0" roughness={1} />
    </mesh>
  )
}

/** many trees as two instanced meshes: round leafy trees and pines */
function Forest() {
  const leafy = useRef<THREE.InstancedMesh>(null)
  const pines = useRef<THREE.InstancedMesh>(null)
  const trunks = useRef<THREE.InstancedMesh>(null)
  const spots = useMemo(() => {
    const out: { x: number; z: number; s: number; pine: boolean; tint: number }[] = []
    let seed = 7
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let i = 0; i < 320; i++) {
      const z = -34 - rnd() * 95
      const x = (rnd() - 0.5) * (70 + -z * 1.8)
      // keep a clear view straight behind the pendulum
      if (Math.abs(x) < 10 && z > -60) continue
      out.push({ x, z, s: 0.7 + rnd() * 0.8, pine: rnd() < 0.3, tint: rnd() })
    }
    return out
  }, [])
  useLayoutEffect(() => {
    const m = new THREE.Object3D()
    const c = new THREE.Color()
    let li = 0
    let pi = 0
    spots.forEach((t, ti) => {
      const y = FLOOR_Y + hillHeight(t.x, t.z)
      m.position.set(t.x, y + 0.6 * t.s, t.z)
      m.scale.set(0.18 * t.s, 1.2 * t.s, 0.18 * t.s)
      m.rotation.set(0, 0, 0)
      m.updateMatrix()
      trunks.current?.setMatrixAt(ti, m.matrix)
      if (t.pine) {
        m.position.set(t.x, y + 2.1 * t.s, t.z)
        m.scale.set(1.1 * t.s, 2.8 * t.s, 1.1 * t.s)
        m.updateMatrix()
        pines.current?.setMatrixAt(pi, m.matrix)
        pines.current?.setColorAt(pi, c.set('#2f5e2e').lerp(new THREE.Color('#3f7a3a'), t.tint))
        pi++
      } else {
        m.position.set(t.x, y + 2.0 * t.s, t.z)
        m.scale.set(1.5 * t.s, 1.3 * t.s, 1.5 * t.s)
        m.rotation.set(0, t.tint * 6, 0)
        m.updateMatrix()
        leafy.current?.setMatrixAt(li, m.matrix)
        leafy.current?.setColorAt(li, c.set('#3c7d32').lerp(new THREE.Color('#6da843'), t.tint))
        li++
      }
    })
    if (leafy.current) {
      leafy.current.count = li
      leafy.current.instanceMatrix.needsUpdate = true
      if (leafy.current.instanceColor) leafy.current.instanceColor.needsUpdate = true
    }
    if (pines.current) {
      pines.current.count = pi
      pines.current.instanceMatrix.needsUpdate = true
      if (pines.current.instanceColor) pines.current.instanceColor.needsUpdate = true
    }
    if (trunks.current) trunks.current.instanceMatrix.needsUpdate = true
  }, [spots])
  return (
    <group>
      <instancedMesh ref={trunks} args={[undefined, undefined, spots.length]}>
        <cylinderGeometry args={[0.6, 0.9, 1, 6]} />
        <meshStandardMaterial color="#5b3d26" roughness={1} />
      </instancedMesh>
      <instancedMesh ref={leafy} args={[undefined, undefined, spots.length]}>
        <icosahedronGeometry args={[1, 2]} />
        <meshStandardMaterial flatShading roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={pines} args={[undefined, undefined, spots.length]}>
        <coneGeometry args={[1, 1, 7]} />
        <meshStandardMaterial flatShading roughness={0.95} />
      </instancedMesh>
    </group>
  )
}

/** a few white houses with red roofs on the hillside, far away */
function Village() {
  const houses = [
    { x: -30, z: -62, r: 0.4 },
    { x: -23, z: -68, r: -0.3 },
    { x: 26, z: -58, r: 0.2 },
    { x: 34, z: -66, r: -0.5 },
    { x: 18, z: -78, r: 0.1 },
  ]
  return (
    <group>
      {houses.map((h, i) => {
        const y = FLOOR_Y + hillHeight(h.x, h.z)
        return (
          <group key={i} position={[h.x, y, h.z]} rotation={[0, h.r, 0]} scale={1.4}>
            <mesh position={[0, 0.7, 0]}>
              <boxGeometry args={[2.2, 1.4, 1.6]} />
              <meshStandardMaterial color="#f3efe6" roughness={0.9} />
            </mesh>
            <mesh position={[0, 1.75, 0]} rotation={[0, Math.PI / 4, 0]} scale={[1.25, 1, 0.95]}>
              <coneGeometry args={[1.45, 0.8, 4]} />
              <meshStandardMaterial color="#b4553a" roughness={0.85} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

/** a soft round cloud puff, drawn once on a canvas (so nothing is downloaded) */
function useCloudTexture() {
  return useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 128
    const g = c.getContext('2d')!
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62)
    grd.addColorStop(0, 'rgba(255,255,255,1)')
    grd.addColorStop(0.55, 'rgba(255,255,255,0.75)')
    grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, 128, 128)
    return c.toDataURL()
  }, [])
}

function SoftClouds() {
  const texture = useCloudTexture()
  return (
    <Clouds texture={texture} limit={200} material={THREE.MeshLambertMaterial}>
      <Cloud seed={1} segments={26} bounds={[14, 2.5, 4]} volume={9} position={[-28, 18, -95]} color="#ffffff" fade={60} speed={0.05} opacity={0.9} />
      <Cloud seed={2} segments={22} bounds={[12, 2, 4]} volume={8} position={[8, 22, -110]} color="#ffffff" fade={60} speed={0.04} opacity={0.85} />
      <Cloud seed={3} segments={20} bounds={[10, 2, 3]} volume={7} position={[34, 16, -90]} color="#f7f9fc" fade={60} speed={0.05} opacity={0.85} />
    </Clouds>
  )
}

/** a clear blue sky: deep blue overhead, pale near the horizon, with a soft glow where the sun is */
function BlueSky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color('#3f8fe0') },
          mid: { value: new THREE.Color('#8cc3f0') },
          horizon: { value: new THREE.Color('#dcecf6') },
          sunDir: { value: new THREE.Vector3(0.55, 0.35, -0.75).normalize() },
        },
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sunDir; varying vec3 vDir;
          void main(){
            float h = clamp(vDir.y, 0.0, 1.0);
            vec3 c = mix(horizon, mid, smoothstep(0.0, 0.18, h));
            c = mix(c, top, smoothstep(0.18, 0.65, h));
            float sun = max(dot(normalize(vDir), sunDir), 0.0);
            c += vec3(1.0, 0.95, 0.8) * (pow(sun, 200.0) * 1.2 + pow(sun, 8.0) * 0.18);
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    [],
  )
  useEffect(() => () => mat.dispose(), [mat])
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[2500, 32, 16]} />
    </mesh>
  )
}

function EarthTown() {
  return (
    <group>
      <BlueSky />
      <Meadow />
      <Mountains />
      <Forest />
      <Village />
      <SoftClouds />
      <Bird cx={-8} cy={9} cz={-30} r={7} speed={0.18} phase={0} />
      <Bird cx={-7.4} cy={9.4} cz={-30.6} r={7} speed={0.18} phase={0.35} />
      <Bird cx={12} cy={11} cz={-38} r={6} speed={0.15} phase={2} />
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
