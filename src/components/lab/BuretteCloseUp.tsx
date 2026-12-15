import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { LAYOUT, readingToY } from '../../config/titration'
import { useT } from '../../i18n/useLang'
import type { EyePosition } from '../../sim/reading'
import { PIPETTE_TOLERANCE, useLab } from '../../store/lab'
import { recordFromEye } from './ReadingCard'

/**
 * Burette close-up: a small window in the corner of the lab that always shows the liquid
 * level up close, live, from where the student's eye is (above / level / below the meniscus).
 * The student watches the tap and the flask in the big view and the reading here at the same time.
 */

/** The DOM box the 3D close-up is drawn into (the canvas reads its position every frame). */
export const insetSlot: { current: HTMLDivElement | null } = { current: null }

/** How far from the burette the eye is, and how much above/below the meniscus (scene units). */
export const EYE_DIST = 1.25
export const EYE_OFFSET: Record<EyePosition, number> = { above: 0.45, level: 0, below: -0.45 }

/** Where the student's eye is for the close-up (and for recording readings). */
export function eyePoint(reading: number, eye: EyePosition) {
  return new THREE.Vector3(LAYOUT.buretteX, readingToY(reading) + EYE_OFFSET[eye], LAYOUT.buretteZ + EYE_DIST)
}

/** Inside the canvas: draws the scene normally, then the close-up into the slot. */
export function InsetRenderer() {
  const { gl, scene, camera, size } = useThree()
  const cam = useMemo(() => new THREE.PerspectiveCamera(16, 0.75, 0.05, 30), [])
  const look = useRef(new THREE.Vector3())

  useFrame(() => {
    // the main view
    gl.setScissorTest(false)
    gl.setViewport(0, 0, size.width, size.height)
    gl.render(scene, camera)

    const slot = insetSlot.current
    if (!slot || slot.offsetParent === null) return
    const c = gl.domElement.getBoundingClientRect()
    const r = slot.getBoundingClientRect()
    if (r.width < 10 || r.height < 10) return
    const x = r.left - c.left
    const y = c.height - (r.top - c.top) - r.height
    const s = useLab.getState()
    const target = eyePoint(s.reading, s.eye)
    // glide smoothly when the eye moves, follow the level exactly while pouring
    cam.position.lerp(target, 0.25)
    cam.position.y = THREE.MathUtils.lerp(cam.position.y, target.y, 0.35)
    look.current.set(LAYOUT.buretteX, readingToY(s.reading), LAYOUT.buretteZ)
    cam.aspect = r.width / r.height
    cam.updateProjectionMatrix()
    cam.lookAt(look.current)

    gl.setViewport(x, y, r.width, r.height)
    gl.setScissor(x, y, r.width, r.height)
    gl.setScissorTest(true)
    gl.render(scene, cam)
    gl.setScissorTest(false)
    gl.setViewport(0, 0, size.width, size.height)
  }, 1)

  useEffect(() => () => gl.setScissorTest(false), [gl])
  return null
}

const EYES: EyePosition[] = ['above', 'level', 'below']

/** Outside the canvas: the frame, the eye buttons and the "Record reading" button. */
export function BuretteCloseUp() {
  const t = useT()
  const eye = useLab((s) => s.eye)
  const setEye = useLab((s) => s.setEye)
  const prep = useLab((s) => s.prep)
  const initial = useLab((s) => s.initial)
  const final = useLab((s) => s.final)
  const flow = useLab((s) => s.flow)
  const reading = useLab((s) => s.reading)
  const panelOpen = useLab((s) => s.panelOpen)
  const held = useLab((s) => s.held)
  // a callback ref, so the canvas always draws into the box that is on the screen now
  const setSlot = (el: HTMLDivElement | null) => {
    insetSlot.current = el
  }

  const canInitial = prep === 'ready' && !initial
  const canFinal = !!initial && !final && flow === 'closed' && reading > 0
  // the pipette close-up takes this corner while the pipette is in the hand
  if (held === 'pipette') return null

  return (
    <div
      className={`absolute top-16 z-10 w-[136px] overflow-hidden rounded-2xl shadow-md ring-1 ring-line sm:w-[170px] ${
        panelOpen ? 'right-3 max-md:hidden md:right-[384px]' : 'right-3'
      }`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between bg-white px-2.5 pt-1.5 pb-1">
        <span className="text-[11px] font-semibold text-ink">{t('tt.close.title')}</span>
        <span
          className={`rounded-full px-1.5 text-[10px] font-semibold ${eye === 'level' ? 'bg-mint/60 text-ink' : 'bg-butter text-ink'}`}
        >
          {eye === 'level' ? '✓' : '!'}
        </span>
      </div>
      <div ref={setSlot} className="relative h-[170px] w-full sm:h-[210px]" aria-label={t('tt.close.title')} role="img">
        {/* eye-level guide line across the window */}
        <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-[#24408e]/25" />
      </div>
      <div className="bg-white px-2 pt-1.5 pb-2">
        <div className="text-[10px] font-semibold tracking-wide text-ink-soft uppercase">{t('tt.close.eye')}</div>
        <div className="mt-1 grid grid-cols-3 gap-1" role="radiogroup" aria-label={t('tt.close.eye')}>
          {EYES.map((e) => (
            <button
              key={e}
              role="radio"
              aria-checked={eye === e}
              onClick={() => setEye(e)}
              className={`min-h-8 rounded-lg text-[11px] font-semibold ${
                eye === e ? 'bg-ink text-white' : 'bg-paper text-ink ring-1 ring-line hover:bg-paper-2'
              }`}
            >
              {t(`tt.close.${e}`)}
            </button>
          ))}
        </div>
        {(canInitial || canFinal) && (
          <button
            onClick={() => {
              if (!recordFromEye()) useLab.getState().notify('tt.notice.closeTap')
            }}
            className="mt-1.5 min-h-9 w-full rounded-full bg-gold px-2 text-[12px] font-semibold text-white hover:bg-gold/90"
          >
            {canInitial ? t('read.btnInitial') : t('read.btnFinal')}
          </button>
        )}
      </div>
    </div>
  )
}

/* =====================================================================
   Pipette close-up: fill exactly to the 25.00 cm³ line
   ===================================================================== */

/** cm³ shown in the close-up window (top / bottom) */
const VIEW_TOP = 27
const VIEW_BOTTOM = 22.5

function holdButton(onStart: () => void, onEnd: () => void) {
  return {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault()
      e.stopPropagation()
      ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
      onStart()
    },
    onPointerUp: onEnd,
    onPointerCancel: onEnd,
    onLostPointerCapture: onEnd,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  }
}

export function PipetteCloseUp() {
  const t = useT()
  const held = useLab((s) => s.held)
  const vol = useLab((s) => s.pipetteVol)
  const action = useLab((s) => s.pipetteAction)
  const setAction = useLab((s) => s.setPipetteAction)
  const drop = useLab((s) => s.pipetteDrop)
  const panelOpen = useLab((s) => s.panelOpen)
  if (held !== 'pipette') return null

  const diff = vol - 25
  const status = vol <= 0 ? 'empty' : Math.abs(diff) <= PIPETTE_TOLERANCE ? 'on' : diff < 0 ? 'below' : 'above'
  // level inside the window, as % from the top
  const pct = Math.max(0, Math.min(100, ((VIEW_TOP - vol) / (VIEW_TOP - VIEW_BOTTOM)) * 100))
  const linePct = ((VIEW_TOP - 25) / (VIEW_TOP - VIEW_BOTTOM)) * 100

  return (
    <div
      // on the left, so the NaOH beaker on the right stays free to press
      className={`absolute top-28 left-3 z-10 w-[150px] overflow-hidden rounded-2xl bg-white shadow-md ring-1 ring-line sm:top-16 sm:w-[180px] ${
        panelOpen ? 'max-md:hidden' : ''
      }`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold text-ink">{t('tt.pip.title')}</div>
      <div className="relative mx-auto h-[150px] w-full bg-[#f5f1ea] sm:h-[180px]">
        {/* glass stem */}
        <div className="absolute inset-y-0 left-1/2 w-7 -translate-x-1/2 border-x-2 border-[#9fb6c6] bg-white/60" />
        {/* liquid */}
        {vol > 0 && (
          <div
            className="absolute bottom-0 left-1/2 w-[24px] -translate-x-1/2 bg-[#bcdcf0] transition-[top] duration-75"
            style={{ top: `${pct}%`, borderTopLeftRadius: 0, borderTopRightRadius: 0 }}
          >
            {/* meniscus: the bottom of the curve is the level */}
            <div className="absolute inset-x-0 -top-[5px] h-[10px] rounded-b-full border-b-2 border-[#3a6f96] bg-[#f5f1ea]/0" />
          </div>
        )}
        {/* the 25.00 cm³ line */}
        <div className="absolute left-[18%] right-[18%] border-t-2 border-ink" style={{ top: `${linePct}%` }} />
        <span className="absolute right-1.5 -translate-y-full text-[10px] font-bold text-ink" style={{ top: `${linePct}%` }}>
          25.00
        </span>
      </div>
      <div className="px-2 pt-1.5 pb-2">
        <p
          className={`text-[11px] leading-snug font-semibold ${
            status === 'on' ? 'text-[#1f8a5b]' : status === 'empty' ? 'text-ink-soft' : 'text-[#b0283a]'
          }`}
          aria-live="polite"
        >
          {t(`tt.pip.${status}`)}
        </p>
        <div className="mt-1.5 grid grid-cols-2 gap-1">
          <button
            {...holdButton(
              () => setAction('draw'),
              () => setAction(null),
            )}
            className={`min-h-9 touch-none rounded-lg text-[11px] font-semibold select-none ${
              action === 'draw' ? 'bg-ink text-white' : 'bg-paper text-ink ring-1 ring-line hover:bg-paper-2'
            }`}
          >
            ▲ {t('tt.pip.draw')}
          </button>
          <button
            {...holdButton(
              () => {
                drop()
                window.setTimeout(() => {
                  if (useLab.getState().pipetteAction === null && pressing.current) setAction('out')
                }, 350)
                pressing.current = true
              },
              () => {
                pressing.current = false
                setAction(null)
              },
            )}
            disabled={vol <= 0}
            className={`min-h-9 touch-none rounded-lg text-[11px] font-semibold select-none disabled:opacity-40 ${
              action === 'out' ? 'bg-ink text-white' : 'bg-paper text-ink ring-1 ring-line hover:bg-paper-2'
            }`}
          >
            ▼ {t('tt.pip.out')}
          </button>
        </div>
      </div>
    </div>
  )
}

/** whether the "let out" button is still pressed (a long press lets it run slowly) */
const pressing = { current: false }
