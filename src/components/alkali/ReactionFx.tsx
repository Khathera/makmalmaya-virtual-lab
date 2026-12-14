import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { reactionFor, resultFor, type ReactionParams } from '../../sim/alkali'
import { pop, startHiss, type Hiss } from '../../sim/sound'
import { useAlkali, type AlkaliTrial } from '../../store/alkali'
import { AK } from './AlkaliApparatus'
import { PIECE_ON_FILTER, PIECE_ON_TILE, pieceSize, waterSurface } from './AlkaliDynamics'
import { lastPiecePos } from './AlkaliInteract'

/* ---------- A small particle pool: bubbles, spray droplets and ripples ---------- */

type Kind = 'bubble' | 'drop' | 'ripple' | 'smoke'
const MAX = 260

class Pool {
  pos = new Float32Array(MAX * 3)
  vel = new Float32Array(MAX * 3)
  life = new Float32Array(MAX)
  max = new Float32Array(MAX)
  size = new Float32Array(MAX)
  kind: Kind[] = new Array(MAX).fill('bubble')
  next = 0

  spawn(k: Kind, p: THREE.Vector3, v: [number, number, number], life: number, size: number) {
    const i = this.next
    this.next = (this.next + 1) % MAX
    this.pos.set([p.x, p.y, p.z], i * 3)
    this.vel.set(v, i * 3)
    this.life[i] = life
    this.max[i] = life
    this.size[i] = size
    this.kind[i] = k
  }
}

const tmpM = new THREE.Matrix4()
const tmpQ = new THREE.Quaternion()
const tmpS = new THREE.Vector3()
const tmpP = new THREE.Vector3()
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))
const COL = {
  bubble: new THREE.Color('#f4fbff'),
  drop: new THREE.Color('#9fd6f0'),
  smoke: new THREE.Color('#9aa0a8'),
}

/* Inner bounds of the trough where the piece can move */
const B = {
  minX: AK.trough.x - AK.trough.w / 2 + 0.2,
  maxX: AK.trough.x + AK.trough.w / 2 - 0.2,
  minZ: AK.trough.z - AK.trough.d / 2 + 0.2,
  maxZ: AK.trough.z + AK.trough.d / 2 - 0.2,
}

/** Mounted while a piece is in the water. Keyed by trial number, so each drop starts fresh. */
export default function Reaction() {
  const stage = useAlkali((s) => s.stage)
  const trial = useAlkali((s) => s.trials.at(-1))
  if (stage !== 'dropped' || !trial) return null
  return <ReactionRun key={trial.n} trial={trial} />
}

function ReactionRun({ trial }: { trial: AlkaliTrial }) {
  const params: ReactionParams = useMemo(
    () => reactionFor(trial.metal, trial.sizeMm, trial.tempC, trial.vary ?? 1),
    [trial.metal, trial.sizeMm, trial.tempC, trial.vary],
  )
  const finish = useAlkali((s) => s.finishReaction)
  const onSplash = useAlkali((s) => s.onSplash)
  const alreadyDone = !!trial.result

  const piece = useRef<THREE.Group>(null)
  const box = useRef<THREE.Mesh>(null)
  const ball = useRef<THREE.Mesh>(null)
  const flame = useRef<THREE.Group>(null)
  const flameLight = useRef<THREE.PointLight>(null)
  const flash = useRef<THREE.PointLight>(null)
  const puff = useRef<THREE.Mesh>(null)
  const foam = useRef<THREE.Mesh>(null)
  const dots = useRef<THREE.InstancedMesh>(null)
  const rings = useRef<THREE.InstancedMesh>(null)

  const pool = useMemo(() => new Pool(), [])
  const hiss = useRef<Hiss | null>(null)
  const st = useRef({
    phase: alreadyDone ? ('done' as const) : ('fall' as 'fall' | 'react' | 'after' | 'done'),
    t: 0,
    rt: 0,
    after: 0,
    pos: new THREE.Vector3(),
    // start from where the student let go of the piece
    start: lastPiecePos.lengthSq() > 0 ? lastPiecePos.clone() : (trial.dried ? PIECE_ON_FILTER : PIECE_ON_TILE).clone(),
    land: new THREE.Vector3(AK.trough.x + 0.25, 0, AK.trough.z + 0.05),
    vel: new THREE.Vector2(params.speed, 0).rotateAround(new THREE.Vector2(), Math.random() * Math.PI * 2),
    emitB: 0,
    emitR: 0,
    exploded: false,
    flashI: 0,
    puff: 0,
  })

  const size0 = pieceSize(trial.sizeMm)
  const melts = params.melts
  const flameColor = params.flame === 'lilac' ? '#a965ff' : '#ff9a1f'
  // flame size: big enough to see clearly, grows a little with the piece
  const FH = 0.24 + size0 * 1.3
  const FR = 0.065 + size0 * 0.45
  const flameCore = params.flame === 'lilac' ? '#d9b8ff' : '#ffd27a'

  // stop the sound if the student leaves the page mid-reaction
  useEffect(() => () => hiss.current?.stop(), [])

  useFrame((_, dtRaw) => {
    // __akTimeScale is only used by automated tests on slow machines
    const dt = Math.min(dtRaw, 0.1) * ((window as unknown as { __akTimeScale?: number }).__akTimeScale ?? 1)
    const s = st.current
    const surf = waterSurface.y

    if (s.phase === 'fall') {
      s.t += dt
      const e = Math.min(1, s.t / 1.1)
      s.land.y = surf + size0 * 0.3
      s.pos.lerpVectors(s.start, s.land, e)
      s.pos.y += Math.sin(Math.PI * e) * 1.5
      if (e >= 1) {
        s.phase = 'react'
        for (let i = 0; i < 3; i++) pool.spawn('ripple', s.pos.clone().setY(surf + 0.004), [0, 0, 0], 0.9 + i * 0.2, 0.05)
        hiss.current = startHiss(resultFor(trial.metal, params).sound, params.fizz)
        // sodium and potassium spit drops of hot alkali as soon as they touch the water
        if (trial.metal !== 'Li' && !trial.goggles) onSplash('spray')
      }
    } else if (s.phase === 'react') {
      s.rt += dt
      const p = Math.min(1, s.rt / params.duration)

      // wander on the surface: steer randomly, bounce off the walls
      const steer = (Math.random() - 0.5) * dt * (trial.metal === 'Li' ? 1.5 : 6)
      s.vel.rotateAround(new THREE.Vector2(), steer)
      const sp = params.speed * (1 - p * 0.45)
      s.vel.setLength(sp)
      s.pos.x += s.vel.x * dt
      s.pos.z += s.vel.y * dt
      if (s.pos.x < B.minX || s.pos.x > B.maxX) {
        s.vel.x *= -1
        s.pos.x = THREE.MathUtils.clamp(s.pos.x, B.minX, B.maxX)
      }
      if (s.pos.z < B.minZ || s.pos.z > B.maxZ) {
        s.vel.y *= -1
        s.pos.z = THREE.MathUtils.clamp(s.pos.z, B.minZ, B.maxZ)
      }
      const scale = Math.max(0.05, Math.pow(1 - p, 0.55))
      s.pos.y = surf + size0 * 0.3 * scale + Math.sin(s.rt * 9) * 0.006

      // bubbles of hydrogen + spray
      s.emitB += dt * (18 + 60 * params.fizz)
      while (s.emitB > 1) {
        s.emitB -= 1
        const a = Math.random() * Math.PI * 2
        const r = size0 * scale * (0.5 + Math.random() * 0.4)
        tmpP.set(s.pos.x + Math.cos(a) * r, surf + 0.01, s.pos.z + Math.sin(a) * r)
        pool.spawn('bubble', tmpP, [(Math.random() - 0.5) * 0.15, 0.15 + Math.random() * 0.35 * params.fizz, (Math.random() - 0.5) * 0.15], 0.35 + Math.random() * 0.4, 0.03 + Math.random() * 0.03)
        if (trial.metal !== 'Li' && Math.random() < params.fizz * 0.5) {
          pool.spawn('drop', tmpP, [(Math.random() - 0.5) * 0.9, 0.7 + Math.random() * 1.1 * params.fizz, (Math.random() - 0.5) * 0.9], 0.7, 0.026)
        }
      }
      // ripples / trail
      s.emitR += dt * (trial.metal === 'Li' ? 2 : 9)
      while (s.emitR > 1) {
        s.emitR -= 1
        pool.spawn('ripple', tmpP.set(s.pos.x, surf + 0.004, s.pos.z), [0, 0, 0], 0.8, 0.03)
      }
      // white smoke when the oil was not dried off (paraffin burning)
      if (!trial.dried && Math.random() < dt * 14) {
        pool.spawn('smoke', tmpP.set(s.pos.x, surf + 0.05, s.pos.z), [(Math.random() - 0.5) * 0.1, 0.35, (Math.random() - 0.5) * 0.1], 1.4, 0.05)
      }

      // piece shape: melts into a ball (Na, K)
      const melted = melts && s.rt > 0.3
      if (box.current) {
        box.current.visible = !melted
        box.current.scale.setScalar(scale)
        box.current.rotation.y += dt * (trial.metal === 'Li' ? 0.4 : 4)
      }
      if (ball.current) {
        ball.current.visible = melted
        ball.current.scale.setScalar(scale)
      }

      // flame (K always; Na if it got hot enough)
      const flameOn = params.flame !== 'none' && s.rt > (params.flame === 'lilac' ? 0.15 : 1.2)
      if (flame.current) {
        flame.current.visible = flameOn
        const k = Math.max(0.55, scale)
        flame.current.scale.setScalar(k)
        for (let i = 0; i < 3; i++) {
          const tongue = flame.current.children[i]
          tongue.rotation.z = (Math.random() - 0.5) * 0.5
          tongue.rotation.x = (Math.random() - 0.5) * 0.5
          tongue.scale.set(0.85 + Math.random() * 0.3, 0.7 + Math.random() * 0.6, 0.85 + Math.random() * 0.3)
        }
      }
      if (flameLight.current) flameLight.current.intensity = flameOn ? (2.5 + Math.random()) * scale : 0

      hiss.current?.set(params.fizz * (0.4 + 0.6 * scale))

      // explosion near the end
      if (params.explodes && p >= 0.82 && !s.exploded) {
        s.exploded = true
        s.flashI = 18
        s.puff = 0.001
        pop(Math.min(1.2, params.intensity / 14))
        onSplash('explosion')
        for (let i = 0; i < 90; i++) {
          const a = Math.random() * Math.PI * 2
          const up = 1.2 + Math.random() * 2.2
          const out = 0.6 + Math.random() * 1.6
          pool.spawn('drop', tmpP.set(s.pos.x, surf + 0.05, s.pos.z), [Math.cos(a) * out, up, Math.sin(a) * out], 1.3, 0.03 + Math.random() * 0.035)
        }
        for (let i = 0; i < 5; i++) pool.spawn('ripple', tmpP.set(s.pos.x, surf + 0.004, s.pos.z), [0, 0, 0], 1.2 + i * 0.15, 0.08)
        s.phase = 'after'
      } else if (p >= 1) {
        s.phase = 'after'
      }
      if (s.phase === 'after') {
        hiss.current?.stop()
        if (box.current) box.current.visible = false
        if (ball.current) ball.current.visible = false
        if (flame.current) flame.current.visible = false
        if (flameLight.current) flameLight.current.intensity = 0
      }
    } else if (s.phase === 'after') {
      s.after += dt
      if (s.after > 1.4) {
        s.phase = 'done'
        finish(resultFor(trial.metal, params))
      }
    }

    if (piece.current) {
      piece.current.position.copy(s.pos)
      piece.current.visible = s.phase === 'fall' || s.phase === 'react'
    }
    // explosion puff: a white ball of steam that grows and fades
    if (puff.current) {
      if (s.puff > 0) {
        s.puff += dt
        const k = s.puff / 0.7
        puff.current.visible = k < 1
        puff.current.scale.setScalar(0.1 + k * 0.9)
        puff.current.position.set(s.pos.x, surf + 0.2 + k * 0.3, s.pos.z)
        ;(puff.current.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - k)
      } else puff.current.visible = false
    }
    // white foam ring under the reacting piece
    if (foam.current) {
      const on = s.phase === 'react'
      foam.current.visible = on
      if (on) {
        const sc = Math.max(0.05, Math.pow(1 - Math.min(1, s.rt / params.duration), 0.55))
        foam.current.position.set(s.pos.x, surf + 0.003, s.pos.z)
        foam.current.scale.setScalar(Math.min(0.2, size0 * (1.1 + params.fizz * 0.6)) * Math.max(0.4, sc) * (0.9 + Math.random() * 0.2))
      }
    }
    if (flash.current) {
      s.flashI = Math.max(0, s.flashI - dt * 30)
      flash.current.intensity = s.flashI
      flash.current.position.set(s.pos.x, surf + 0.3, s.pos.z)
    }

    // update + draw particles
    let nd = 0
    let nr = 0
    const dm = dots.current
    const rm = rings.current
    for (let i = 0; i < MAX; i++) {
      if (pool.life[i] <= 0) continue
      pool.life[i] -= dt
      const k = pool.kind[i]
      const j = i * 3
      if (k === 'drop') pool.vel[j + 1] -= 5.5 * dt
      if (k === 'smoke') {
        pool.vel[j] *= 0.98
        pool.size[i] += dt * 0.08
      }
      pool.pos[j] += pool.vel[j] * dt
      pool.pos[j + 1] += pool.vel[j + 1] * dt
      pool.pos[j + 2] += pool.vel[j + 2] * dt
      if (k === 'drop' && pool.pos[j + 1] < surf && pool.vel[j + 1] < 0) {
        // fell back: inside the trough makes a ripple, outside it just vanishes
        pool.life[i] = 0
        continue
      }
      const age = 1 - pool.life[i] / pool.max[i]
      tmpP.set(pool.pos[j], pool.pos[j + 1], pool.pos[j + 2])
      if (k === 'ripple') {
        if (!rm) continue
        const r = pool.size[i] + age * 0.26
        tmpS.set(r, r, 1)
        tmpM.compose(tmpP, FLAT, tmpS)
        rm.setMatrixAt(nr++, tmpM)
      } else {
        if (!dm) continue
        const sz = pool.size[i] * (k === 'bubble' ? 1 - age * 0.5 : k === 'smoke' ? 1 + age : 1)
        tmpS.setScalar(sz)
        tmpM.compose(tmpP, tmpQ.identity(), tmpS)
        dm.setMatrixAt(nd, tmpM)
        dm.setColorAt(nd, COL[k])
        nd++
      }
    }
    if (dm) {
      dm.count = nd
      dm.instanceMatrix.needsUpdate = true
      if (dm.instanceColor) dm.instanceColor.needsUpdate = true
    }
    if (rm) {
      rm.count = nr
      rm.instanceMatrix.needsUpdate = true
    }
  })


  return (
    <group>
      <group ref={piece} position={st.current.start.toArray()}>
        <mesh ref={box} castShadow>
          <boxGeometry args={[size0, size0 * 0.8, size0]} />
          <meshStandardMaterial color="#eef1f5" metalness={0.35} roughness={0.18} emissive="#3a3f4a" />
        </mesh>
        <mesh ref={ball} visible={false} castShadow>
          <sphereGeometry args={[size0 * 0.55, 20, 16]} />
          {/* molten metal ball: very shiny silver */}
          <meshStandardMaterial color="#f4f6f9" metalness={0.25} roughness={0.12} emissive="#8a919c" emissiveIntensity={0.55} />
        </mesh>
        <group ref={flame} visible={false} position={[0, size0 * 0.2, 0]}>
          {/* three soft "tongues" that lean and flicker + a brighter core */}
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[0, FH * 0.42, 0]} renderOrder={6}>
              <coneGeometry args={[FR * (1 - i * 0.12), FH * (1 - i * 0.15), 18, 1, true]} />
              <meshBasicMaterial color={flameColor} transparent opacity={0.32} depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
          ))}
          <mesh position={[0, FH * 0.25, 0]} renderOrder={7}>
            <coneGeometry args={[FR * 0.45, FH * 0.5, 14, 1, true]} />
            <meshBasicMaterial color={flameCore} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, FH * 0.08, 0]} renderOrder={6}>
            <sphereGeometry args={[FR * 0.95, 16, 12]} />
            <meshBasicMaterial color={flameColor} transparent opacity={0.3} depthWrite={false} />
          </mesh>
          <pointLight ref={flameLight} color={flameColor} intensity={0} distance={2.5} decay={2} />
        </group>
      </group>

      <pointLight ref={flash} color="#fff3d6" intensity={0} distance={4} decay={2} />
      <mesh ref={puff} visible={false} renderOrder={8}>
        <sphereGeometry args={[0.6, 20, 14]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.7} depthWrite={false} />
      </mesh>
      <mesh ref={foam} visible={false} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.65} depthWrite={false} />
      </mesh>

      <instancedMesh ref={dots} args={[undefined, undefined, MAX]} frustumCulled={false} renderOrder={6}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial transparent opacity={0.92} roughness={0.15} emissive="#cfe9f5" emissiveIntensity={0.35} depthWrite={false} />
      </instancedMesh>
      <instancedMesh ref={rings} args={[undefined, undefined, MAX]} frustumCulled={false} renderOrder={4}>
        <ringGeometry args={[0.82, 1, 32]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.3} depthWrite={false} side={THREE.DoubleSide} />
      </instancedMesh>
    </group>
  )
}
