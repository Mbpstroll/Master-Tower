// Desenho dos dados 3D (B-17): geometria com uma face por material e a textura de cada número.
// A geometria não depende dos números (só do formato); a textura de cada face vem do cache.
import * as THREE from 'three'
import { solid, type Shape, type Vec3 } from './shapes'

const SIZE = 128

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

// posição (0..1) de cada vértice da face na textura, com o vértice mais longe do centro pra cima
export interface FaceLayout { uv: [number, number][] }

const layouts = new Map<Shape, FaceLayout[]>()
export function faceLayouts(shape: Shape): FaceLayout[] {
  const hit = layouts.get(shape)
  if (hit) return hit
  const s = solid(shape)
  const out = s.faces.map((f, fi) => {
    const pts = f.map(i => s.verts[i])
    const c = pts.reduce<Vec3>((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length, a[2] + p[2] / pts.length], [0, 0, 0])
    const far = pts.reduce((best, p) => (Math.hypot(...sub(p, c)) > Math.hypot(...sub(best, c)) + 1e-6 ? p : best), pts[0])
    const r = Math.hypot(...sub(far, c))
    const v = unit(sub(far, c)), u = cross(v, s.normals[fi])
    return { uv: pts.map(p => { const d = sub(p, c); return [0.5 + dot(d, u) / (2 * r), 0.5 + dot(d, v) / (2 * r)] as [number, number] }) }
  })
  layouts.set(shape, out)
  return out
}

// geometria sem índice: cada face é um leque de triângulos e um grupo (material) próprio
const geos = new Map<Shape, THREE.BufferGeometry>()
export function dieGeometry(shape: Shape): THREE.BufferGeometry {
  const hit = geos.get(shape)
  if (hit) return hit
  const s = solid(shape), lay = faceLayouts(shape)
  const pos: number[] = [], uv: number[] = []
  const g = new THREE.BufferGeometry()
  let n = 0
  s.faces.forEach((f, fi) => {
    const start = n
    for (let k = 1; k < f.length - 1; k++) {
      for (const j of [0, k, k + 1]) { pos.push(...s.verts[f[j]]); uv.push(...lay[fi].uv[j]); n++ }
    }
    g.addGroup(start, n - start, fi)
  })
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  geos.set(shape, g)
  return g
}

// número claro em dado escuro, escuro em dado claro
function ink(color: string): string {
  const c = new THREE.Color(color)
  return 0.299 * c.r + 0.587 * c.g + 0.114 * c.b > 0.55 ? '#1b1b1b' : '#ffffff'
}

const FONT: Record<Shape, number> = { 4: 30, 6: 62, 8: 50, 10: 44, 12: 50, 20: 40 }

function drawLabel(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, rot: number, mark: boolean) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.font = `bold ${px}px system-ui, sans-serif`
  ctx.fillText(text, 0, 0)
  if (mark) ctx.fillRect(-px * 0.28, px * 0.42, px * 0.56, Math.max(2, px * 0.08)) // traço embaixo do 6 e do 9
  ctx.restore()
}

const textures = new Map<string, THREE.CanvasTexture>()
// texts: um número no meio da face; no d4, os três números dos cantos (na ordem dos vértices da face)
export function faceTexture(shape: Shape, color: string, texts: string[], uvs: [number, number][]): THREE.CanvasTexture {
  const key = `${shape}|${color}|${texts.join(',')}|${shape === 4 ? uvs.map(p => p.map(n => n.toFixed(2)).join(':')).join(';') : ''}`
  const hit = textures.get(key)
  if (hit) return hit
  const cv = document.createElement('canvas')
  cv.width = cv.height = SIZE
  const ctx = cv.getContext('2d')!
  ctx.fillStyle = color
  ctx.fillRect(0, 0, SIZE, SIZE)
  ctx.fillStyle = ink(color)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const mark = (t: string) => shape >= 10 && (t === '6' || t === '9')
  if (shape === 4) {
    // cada número perto do seu canto, com o topo virado pro canto
    texts.forEach((t, i) => {
      const [u, v] = uvs[i]
      const dx = u - 0.5, dy = 0.5 - v // y da textura cresce pra baixo no canvas
      const x = SIZE * (0.5 + dx * 0.58), y = SIZE * (0.5 + dy * 0.58)
      drawLabel(ctx, t, x, y, FONT[4], Math.atan2(dx, -dy), false)
    })
  } else {
    const t = texts[0]
    drawLabel(ctx, t, SIZE / 2, SIZE / 2, t.length > 1 ? FONT[shape] * 0.78 : FONT[shape], 0, mark(t))
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  if (textures.size > 600) textures.clear() // muitas cores e números: recomeça o cache
  textures.set(key, tex)
  return tex
}

// materiais de um dado com a numeração final (no d4, labels são dos vértices)
export function dieMaterials(shape: Shape, color: string, labels: string[]): THREE.Material[] {
  const s = solid(shape), lay = faceLayouts(shape)
  return s.faces.map((f, fi) => {
    const texts = shape === 4 ? f.map(i => labels[i]) : [labels[fi]]
    return new THREE.MeshStandardMaterial({ map: faceTexture(shape, color, texts, lay[fi].uv), roughness: 0.45, metalness: 0.05, flatShading: true })
  })
}
