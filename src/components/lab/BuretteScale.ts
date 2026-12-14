import * as THREE from 'three'
import { TITRATION } from '../../config/titration'

/**
 * Draws the burette's printed scale (0.00 at top → 50.00 at bottom) onto a canvas
 * and returns it as a texture. Lines every 0.1 cm³, longer every 0.5 and 1 cm³,
 * numbers every 1 cm³ — like a real burette.
 */
export function makeBuretteScaleTexture() {
  const cap = TITRATION.buretteCapacity
  const pxPerCm3 = 96
  const pad = 40
  const height = cap * pxPerCm3 + pad * 2
  const width = 256

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, width, height)

  ctx.strokeStyle = 'rgba(25, 30, 60, 0.95)'
  ctx.fillStyle = 'rgba(25, 30, 60, 0.95)'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 44px "Figtree Variable", Arial, sans-serif'

  const xStart = 60
  for (let i = 0; i <= cap * 10; i++) {
    const y = pad + (i / 10) * pxPerCm3
    const isWhole = i % 10 === 0
    const isHalf = i % 5 === 0
    const len = isWhole ? 120 : isHalf ? 80 : 46
    ctx.lineWidth = isWhole ? 5 : 3
    ctx.beginPath()
    ctx.moveTo(xStart, y)
    ctx.lineTo(xStart + len, y)
    ctx.stroke()
    if (isWhole) {
      ctx.fillText(String(i / 10), xStart + len + 8, y - 20)
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return { texture: tex, pad, pxPerCm3, height }
}
