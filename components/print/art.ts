// Dessins appliques sur les objets 3D : faces des cartes, pions, damier, mug.
// Les cotes des cartes sont les memes que dans stages.tsx (224 x 330).
import QRCode from "qrcode"
import { PRINT_DEMO, printUrl } from "@/lib/print"
import { persoImage, type Perso } from "./perso"
import { placePhoto, type Photo } from "./photo"
import { CAMPS, CARDS, PERSO, SUITS, type SlotId } from "./stages"

type G = CanvasRenderingContext2D
export type Persos = Record<Perso, HTMLImageElement>
const K = "#14161a"

export async function loadArt(font: string): Promise<Persos> {
  const names: Perso[] = ["papa", "maman", "fils", "fille"]
  const [images] = await Promise.all([
    Promise.all(names.map(persoImage)),
    Promise.all(["800 40px", "700 40px"].map((f) => document.fonts.load(`${f} ${font}`))).catch(() => undefined),
  ])
  return Object.fromEntries(names.map((n, i) => [n, images[i]])) as Persos
}

function round(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
}

function portrait(g: G, id: SlotId, photo: Photo | undefined, persos: Persos, x: number, y: number, w: number, h: number) {
  g.save()
  g.beginPath()
  g.rect(x, y, w, h)
  g.clip()
  const art = PERSO[id]
  if (photo) {
    const at = placePhoto(photo, w, h)
    g.drawImage(photo.bitmap, x + at.x, y + at.y, at.width, at.height)
  } else if (art) {
    g.fillStyle = art.bg
    g.fillRect(x, y, w, h)
    const k = Math.max(w / 196, h / 140)
    g.drawImage(persos[art.who], x + (w - 196 * k) / 2 - 2 * k, y - 8 * k, 200 * k, 200 * k)
  }
  g.restore()
}

export const CARD_SIZE = [560, 825] as const

export function drawCard(g: G, index: number, photo: Photo | undefined, name: string, persos: Persos, font: string) {
  const { id, label, letter, suit, color } = CARDS[index]
  const joker = id === "joker"
  const W = 224
  const H = 330
  g.save()
  g.scale(CARD_SIZE[0] / W, CARD_SIZE[1] / H)
  g.fillStyle = "#fff"
  g.fillRect(0, 0, W, H)
  const half = () => {
    g.save()
    g.fillStyle = color
    g.font = `800 27px ${font}`
    g.textAlign = "center"
    g.fillText(letter, 18, 36)
    g.translate(8.5, 42)
    g.scale(19 / 24, 19 / 24)
    g.fill(new Path2D(SUITS[suit]))
    g.restore()
    if (!joker) portrait(g, id, photo, persos, 35, 25, W - 70, 124)
  }
  half()
  g.save()
  g.translate(W, H)
  g.rotate(Math.PI)
  half()
  g.restore()
  if (joker) portrait(g, id, photo, persos, 35, 25, W - 70, H - 50)
  g.strokeStyle = color
  g.lineWidth = 2.5
  g.strokeRect(35, 25, W - 70, H - 50)
  const y = joker ? H - 57 : 149
  g.fillStyle = color
  g.fillRect(35, y, W - 70, 32)
  const text = name.trim() || label
  g.fillStyle = "#fff"
  g.font = `700 ${text.length > 11 ? 15 : 19}px ${font}`
  g.textAlign = "center"
  g.fillText(text, W / 2, y + 22.5)
  g.restore()
}

/** Dos des cartes : le damier aux quatre encres de MAHU PRINT. */
export function drawCardBack(g: G) {
  const [w, h] = CARD_SIZE
  g.fillStyle = "#fff"
  g.fillRect(0, 0, w, h)
  g.save()
  round(g, 34, 34, w - 68, h - 68, 16)
  g.clip()
  g.fillStyle = K
  g.fillRect(0, 0, w, h)
  const s = 52
  const inks = ["#00a3e4", "#e5007d", "#ffdd00"]
  for (let r = -1; r < h / (s / 2) + 1; r++) {
    for (let c = -1; c < w / s + 1; c++) {
      const cx = c * s + (r % 2 ? s / 2 : 0) + w / 2 - Math.floor(w / s / 2) * s
      const cy = (r * s) / 2 + h / 2 - Math.floor(h / s) * (s / 2)
      g.fillStyle = inks[(((r + c * 2) % 3) + 3) % 3]
      g.beginPath()
      g.moveTo(cx, cy - 13)
      g.lineTo(cx + 13, cy)
      g.lineTo(cx, cy + 13)
      g.lineTo(cx - 13, cy)
      g.fill()
    }
  }
  g.restore()
  g.save()
  g.translate(w / 2, h / 2)
  g.rotate(Math.PI / 4)
  g.fillStyle = "#fff"
  g.fillRect(-92, -92, 184, 184)
  ;([["#00a3e4", -76, -76], ["#e5007d", 0, -76], ["#ffdd00", -76, 0], [K, 0, 0]] as const).forEach(([c, x, y]) => {
    g.fillStyle = c
    g.fillRect(x, y, 76, 76)
  })
  g.restore()
}

export const PAWN_SIZE = 512
export function drawPawn(g: G, id: "camp1" | "camp2", photo: Photo | undefined, name: string, persos: Persos, font: string) {
  const s = PAWN_SIZE
  const c = s / 2
  g.fillStyle = CAMPS[id].ring
  g.fillRect(0, 0, s, s)
  g.save()
  g.beginPath()
  g.arc(c, c, s * 0.425, 0, Math.PI * 2)
  g.clip()
  const text = name.trim()
  portrait(g, id, photo, persos, s * 0.07, s * 0.07, s * 0.86, s * (text ? 0.69 : 0.86))
  if (text) {
    g.fillStyle = K
    g.fillRect(0, s * 0.76, s, s * 0.2)
    g.fillStyle = "#fff"
    g.font = `700 ${text.length > 9 ? 32 : 44}px ${font}`
    g.textAlign = "center"
    g.fillText(text, c, s * 0.76 + (text.length > 9 ? 42 : 47))
  }
  g.restore()
  g.beginPath()
  g.arc(c, c, s * 0.432, 0, Math.PI * 2)
  g.strokeStyle = "#fff"
  g.lineWidth = 9
  g.stroke()
}

export const BOARD_SIZE = 1080
export function drawBoard(g: G, photo: Photo | undefined, persos: Persos) {
  const s = BOARD_SIZE
  g.fillStyle = "#fff"
  g.fillRect(0, 0, s, s)
  if (photo) portrait(g, "damier", photo, persos, 0, 0, s, s)
  g.fillStyle = K
  g.globalAlpha = photo ? 0.78 : 1
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) if ((r + c) % 2) g.fillRect(c * (s / 10), r * (s / 10), s / 10, s / 10)
  g.globalAlpha = 1
}

function wrap(g: G, words: string[], width: number) {
  const lines: string[] = []
  for (const word of words) {
    const last = lines[lines.length - 1]
    if (last !== undefined && g.measureText(`${last} ${word}`).width <= width) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  return lines
}

/** Phrase centree : la taille baisse jusqu'a ce que tout tienne, lignes equilibrees. */
function phraseBlock(g: G, text: string, cx: number, cy: number, width: number, height: number, max: number, font: string) {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return
  for (let size = max; size >= 22; size -= 3) {
    g.font = `800 ${size}px ${font}`
    let lines = wrap(g, words, width)
    if ((lines.length * size * 1.1 > height || lines.some((l) => g.measureText(l).width > width)) && size > 24) continue
    for (let w = width; w > width * 0.4; w -= 12) {
      const tighter = wrap(g, words, w)
      if (tighter.length > lines.length || tighter.some((l) => g.measureText(l).width > w)) break
      lines = tighter
    }
    g.fillStyle = K
    g.textAlign = "center"
    lines.forEach((l, i) => g.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * size * 1.1 + size * 0.34))
    return
  }
}

export const MUG_SIZE = [1800, 1180] as const
export function drawMug(g: G, photo: Photo | undefined, phrase: string, qr: string | null, persos: Persos, font: string) {
  const [W, H] = MUG_SIZE
  g.clearRect(0, 0, W, H)
  const hasText = !!phrase.trim() || qr
  const w = 960
  const h = hasText ? 690 : 900
  const x = (W - w) / 2
  const y = hasText ? 110 : 140
  g.save()
  round(g, x, y, w, h, 34)
  g.clip()
  if (photo) {
    portrait(g, "mug", photo, persos, x, y, w, h)
  } else {
    g.fillStyle = "#ffdd00"
    g.fillRect(x, y, w, h)
    g.fillStyle = "rgba(255,255,255,.55)"
    g.beginPath()
    g.arc(W / 2, y + h * 0.58, h * 0.5, 0, Math.PI * 2)
    g.fill()
    const u = h / 200
    const put = (who: Perso, px: number, py: number, s: number) => g.drawImage(persos[who], W / 2 + px * u, y + py * u, s * u, s * u)
    put("papa", -152, 8, 190)
    put("maman", -32, 12, 190)
    put("fille", -53, 106, 106)
  }
  g.restore()
  if (qr) {
    const { size, data } = QRCode.create(printUrl(PRINT_DEMO.code), { errorCorrectionLevel: "M" }).modules
    const cell = 7
    const at = { x: x + w - size * cell, y: 850 }
    g.fillStyle = qr
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (data[r * size + c]) g.fillRect(at.x + c * cell, at.y + r * cell, cell, cell)
    phraseBlock(g, phrase, x + (w - size * cell - 40) / 2, 850 + (size * cell) / 2, w - size * cell - 60, 230, 110, font)
  } else {
    phraseBlock(g, phrase, W / 2, 960, w, 260, 124, font)
  }
}
