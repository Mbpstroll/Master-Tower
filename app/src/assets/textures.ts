// Texturas geradas na hora: retrato do token (moldura + imagem ou silhueta) e piso do mapa exemplo.
import * as THREE from 'three'

// Monta a textura do standee: moldura colorida + retrato (imagem enviada ou placeholder gerado)
export function composePortrait(img: HTMLImageElement | null, color: string, name: string): THREE.CanvasTexture {
  const W = 256, H = 336
  const c = document.createElement('canvas')
  c.width = W; c.height = H
  const g = c.getContext('2d')!

  // moldura
  g.fillStyle = '#1b1612'
  roundRect(g, 0, 0, W, H, 22); g.fill()
  g.fillStyle = color
  roundRect(g, 6, 6, W - 12, H - 12, 18); g.fill()

  // área do retrato
  g.save()
  roundRect(g, 16, 16, W - 32, H - 32, 12); g.clip()
  if (img) {
    const bw = W - 32, bh = H - 32
    const s = Math.max(bw / img.width, bh / img.height)
    const iw = img.width * s, ih = img.height * s
    g.drawImage(img, 16 + (bw - iw) / 2, 16 + (bh - ih) / 2, iw, ih)
  } else {
    const grd = g.createLinearGradient(0, 16, 0, H - 16)
    grd.addColorStop(0, shade(color, 0.35))
    grd.addColorStop(1, shade(color, -0.55))
    g.fillStyle = grd
    g.fillRect(16, 16, W - 32, H - 32)
    // silhueta
    g.fillStyle = 'rgba(0,0,0,0.38)'
    g.beginPath(); g.arc(W / 2, 128, 48, 0, Math.PI * 2); g.fill()
    g.beginPath(); g.ellipse(W / 2, 290, 92, 104, 0, Math.PI, 0); g.fill()
    // iniciais
    const ini = (name || '?').split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase()
    g.fillStyle = 'rgba(255,248,235,0.92)'
    g.font = '700 54px "Alegreya SC", Georgia, serif'
    g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText(ini, W / 2, 132)
  }
  g.restore()

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

// Piso de pedra do mapa placeholder (1 célula = 1 unidade)
export function makeFloorTexture(cells = 24, px = 64): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = cells * px
  const g = c.getContext('2d')!
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const l = 30 + rnd() * 12
      g.fillStyle = `hsl(28, 9%, ${l}%)`
      g.fillRect(x * px, y * px, px, px)
      // manchas
      for (let i = 0; i < 6; i++) {
        g.fillStyle = `rgba(0,0,0,${0.04 + rnd() * 0.06})`
        g.beginPath()
        g.arc(x * px + rnd() * px, y * px + rnd() * px, 3 + rnd() * 10, 0, Math.PI * 2)
        g.fill()
      }
      // rejunte
      g.strokeStyle = 'rgba(10,8,6,0.55)'
      g.lineWidth = 3
      g.strokeRect(x * px + 1.5, y * px + 1.5, px - 3, px - 3)
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image()
    i.onload = () => res(i)
    i.onerror = rej
    i.src = url
  })
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16)
  const r = n >> 16, gg = (n >> 8) & 255, b = n & 255
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt > 0 ? v + (255 - v) * amt : v * (1 + amt))))
  return `rgb(${f(r)},${f(gg)},${f(b)})`
}
