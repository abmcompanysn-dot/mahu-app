// Dessins appliques sur les objets 3D : tableau, faces des cartes, pions,
// damier, plateau de ludo, mug.
// Les cotes des cartes sont les memes que dans stages.tsx (224 x 330).
import QRCode from "qrcode"
import { PRINT_DEMO, printUrl } from "@/lib/print"
import { persoImage, type Perso } from "./perso"
import { placePhoto, type Photo } from "./photo"
import { CAMPS, CARDS, LUDO_CAMPS, LUDO_HOME, LUDO_PATHS, LUDO_TRACK, PERSO, SUITS, type CampId, type SlotId, type TableauKind } from "./stages"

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

/** Le QR code de l'exemple, carre de `side` pixels, fond blanc compris. */
function qrSquare(g: G, color: string, x: number, y: number, side: number) {
  const { size, data } = QRCode.create(printUrl(PRINT_DEMO.code), { errorCorrectionLevel: "M" }).modules
  const cell = side / (size + 4)
  g.fillStyle = "#fff"
  g.fillRect(x, y, side, side)
  g.fillStyle = color
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (data[r * size + c]) g.fillRect(x + (c + 2) * cell, y + (r + 2) * cell, cell + 0.5, cell + 0.5)
}

/** Dos des cartes : le damier aux quatre encres de MAHU, et le QR code s'il y en a un. */
export function drawCardBack(g: G, qr: string | null = null) {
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
  if (qr) {
    g.fillStyle = "#fff"
    round(g, w / 2 - 128, h / 2 - 128, 256, 256, 22)
    g.fill()
    qrSquare(g, qr, w / 2 - 116, h / 2 - 116, 232)
  }
}

export const PAWN_SIZE = 512
export function drawPawn(g: G, id: CampId, photo: Photo | undefined, name: string, persos: Persos, font: string) {
  const s = g.canvas.width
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
    const k = s / PAWN_SIZE
    g.font = `700 ${(text.length > 9 ? 32 : 44) * k}px ${font}`
    g.textAlign = "center"
    g.fillText(text, c, s * 0.76 + (text.length > 9 ? 42 : 47) * k)
  }
  g.restore()
  g.beginPath()
  g.arc(c, c, s * 0.432, 0, Math.PI * 2)
  g.strokeStyle = "#fff"
  g.lineWidth = (9 * s) / PAWN_SIZE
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

export const TABLEAU_SIZE = [1500, 1000] as const
/** Le tableau : la photo (ou le dessin), le texte en bas, le QR code a droite. */
export function drawTableau(g: G, id: "tableau" | "tableau2", kind: TableauKind, photo: Photo | undefined, title: string, qr: string, persos: Persos, font: string) {
  const [W, H] = TABLEAU_SIZE
  g.fillStyle = "#fff"
  g.fillRect(0, 0, W, H)
  if (photo) {
    portrait(g, id, photo, persos, 0, 0, W, H)
  } else {
    const art = PERSO[id]!
    g.fillStyle = kind === "union" ? "#ffdd00" : kind === "amour" ? "#ffd3e0" : art.bg
    g.fillRect(0, 0, W, H)
    g.fillStyle = "rgba(255,255,255,.55)"
    const u = H / 200
    if (kind === "amour") {
      g.save()
      g.translate(W / 2, H * 0.12)
      g.scale(u * 1.0, u * 1.0)
      g.translate(-150, 0)
      g.fill(new Path2D("M150 170C64 112 40 76 40 46c0-26 20-44 44-44 26 0 42 16 66 40 24-24 40-40 66-40 24 0 44 18 44 44 0 30-24 66-110 124z"))
      g.restore()
    } else {
      g.beginPath()
      g.arc(W / 2, H * 0.56, H * 0.48, 0, Math.PI * 2)
      g.fill()
    }
    const put = (who: keyof Persos, px: number, py: number, size: number) => g.drawImage(persos[who], W / 2 + px * u, py * u, size * u, size * u)
    if (kind === "amour") {
      put("papa", -152, 8, 186)
      put("maman", -34, 12, 186)
    } else if (kind === "union") {
      put("papa", -158, 6, 190)
      put("maman", -32, 10, 190)
      put("fille", -53, 106, 106)
    } else {
      put(art.who, -95, 4, 196)
    }
  }
  const shade = g.createLinearGradient(0, H * 0.45, 0, H)
  shade.addColorStop(0, "rgba(0,0,0,0)")
  shade.addColorStop(1, "rgba(0,0,0,.62)")
  g.fillStyle = shade
  g.fillRect(0, 0, W, H)
  // Le texte, a gauche du QR code : la taille baisse jusqu'a ce qu'il tienne.
  const text = title.trim()
  const words = text.split(/\s+/).filter(Boolean)
  for (let size = 130; size >= 48; size -= 6) {
    g.font = `800 ${size}px ${font}`
    const lines = wrap(g, words, 900)
    if ((lines.length > 2 || lines.some((l) => g.measureText(l).width > 900)) && size > 48) continue
    g.fillStyle = "#fff"
    g.textAlign = "left"
    lines.forEach((l, i) => g.fillText(l, 72, H - 78 - (lines.length - 1 - i) * size * 1.08))
    break
  }
  const side = 270
  const x = W - side - 60
  const y = H - side - 110
  g.fillStyle = "#fff"
  round(g, x - 14, y - 14, side + 28, side + 92, 26)
  g.fill()
  qrSquare(g, qr, x, y, side)
  g.fillStyle = K
  g.font = `700 34px ${font}`
  g.textAlign = "center"
  g.fillText("Écrivez-vous", x + side / 2, y + side + 50)
}

export const LUDO_SIZE = 1500
/** Plateau de ludo : 15 x 15 cases, les quatre maisons et le centre. */
export function drawLudo(g: G, names: Partial<Record<CampId, string>>, font: string) {
  const s = LUDO_SIZE
  const c = s / 15
  g.fillStyle = "#fff"
  g.fillRect(0, 0, s, s)
  g.strokeStyle = "#c3cad1"
  g.lineWidth = 3
  for (const [x, y] of LUDO_TRACK) g.strokeRect(x * c, y * c, c, c)
  for (const { id, col, row } of LUDO_CAMPS) {
    const { ring } = CAMPS[id]
    const path = LUDO_PATHS[id]
    g.fillStyle = ring
    for (const [x, y] of [path.start, ...path.home]) g.fillRect(x * c, y * c, c, c)
    g.fillRect(col * c, row * c, c * 6, c * 6)
    g.fillStyle = "#fff"
    round(g, (col + 1) * c, (row + 1) * c, c * 4, c * 4, c * 0.4)
    g.fill()
    g.fillStyle = ring
    g.globalAlpha = 0.22
    for (const [x, y] of LUDO_HOME) {
      g.beginPath()
      g.arc((col + x) * c, (row + y) * c, c * 0.82, 0, Math.PI * 2)
      g.fill()
    }
    g.globalAlpha = 1
    const name = names[id]?.trim()
    if (name) {
      g.fillStyle = id === "jaune" ? K : "#fff"
      g.font = `800 ${name.length > 10 ? 46 : 56}px ${font}`
      g.textAlign = "center"
      g.fillText(name, (col + 3) * c, (row + 0.5) * c + 19)
    }
  }
  const m = 7.5 * c
  const pts = [[6, 6], [9, 6], [9, 9], [6, 9]].map(([x, y]) => [x * c, y * c])
  const sides = [[pts[3], pts[0]], [pts[0], pts[1]], [pts[1], pts[2]], [pts[2], pts[3]]]
  LUDO_CAMPS.forEach(({ id }, i) => {
    const [a, b] = sides[i]
    g.fillStyle = CAMPS[id].ring
    g.beginPath()
    g.moveTo(a[0], a[1])
    g.lineTo(b[0], b[1])
    g.lineTo(m, m)
    g.fill()
  })
}

/** Une face du de : 1 a 6 points. */
export function drawDie(g: G, n: number) {
  const s = g.canvas.width
  g.fillStyle = "#fff"
  g.fillRect(0, 0, s, s)
  const at: Record<number, [number, number][]> = {
    1: [[0.5, 0.5]],
    2: [[0.27, 0.27], [0.73, 0.73]],
    3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
    4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
    5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
    6: [[0.27, 0.25], [0.73, 0.25], [0.27, 0.5], [0.73, 0.5], [0.27, 0.75], [0.73, 0.75]],
  }
  g.fillStyle = n === 1 ? "#d3062f" : K
  for (const [x, y] of at[n]) {
    g.beginPath()
    g.arc(x * s, y * s, s * (n === 1 ? 0.13 : 0.085), 0, Math.PI * 2)
    g.fill()
  }
}
