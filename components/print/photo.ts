// Photos du visiteur : lues et recadrees dans son navigateur, jamais envoyees
// a un serveur. Il les envoie lui-meme dans WhatsApp avec sa commande.

export interface Photo {
  src: string
  /** La meme image, prete a dessiner sur les textures 3D. */
  bitmap: HTMLCanvasElement
  w: number
  h: number
  /** Point vise (0 a 1) et agrandissement (1 a 3). */
  x: number
  y: number
  z: number
  /** Trop petite pour etre bien imprimee. */
  small: boolean
}

const MAX_SIDE = 1000
const MIN_PRINT_SIDE = 700

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = src
  await img.decode()
  return img
}

/** Lit une photo et la reduit, pour que l'apercu reste rapide sur telephone. */
export async function readPhoto(file: File): Promise<Photo> {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const w = Math.max(1, Math.round(img.naturalWidth * k))
    const h = Math.max(1, Math.round(img.naturalHeight * k))
    const canvas = document.createElement("canvas")
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext("2d")!
    ctx.fillStyle = "#fff"
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, w, h)
    return {
      src: canvas.toDataURL("image/jpeg", 0.85),
      bitmap: canvas,
      w,
      h,
      x: 0.5,
      y: h > w ? 0.4 : 0.5,
      z: 1,
      small: Math.min(img.naturalWidth, img.naturalHeight) < MIN_PRINT_SIDE,
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Place la photo dans une fenetre : elle la remplit toujours, sans bord vide. */
export function placePhoto(p: Photo, w: number, h: number) {
  const k = Math.max(w / p.w, h / p.h) * p.z
  const iw = p.w * k
  const ih = p.h * k
  return {
    width: iw,
    height: ih,
    x: Math.min(0, Math.max(w - iw, w / 2 - p.x * iw)),
    y: Math.min(0, Math.max(h - ih, h / 2 - p.y * ih)),
  }
}

/**
 * Un SVG lu comme image ne charge aucun fichier : les photos d'exemple du site
 * (/emotion/...) y sont donc recopiees en data: avant l'export.
 */
async function inlineImages(svg: SVGSVGElement) {
  const cache = new Map<string, Promise<string>>()
  const toData = (src: string) =>
    fetch(src)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((blob) => new Promise<string>((done, fail) => {
        const reader = new FileReader()
        reader.onload = () => done(String(reader.result))
        reader.onerror = () => fail(reader.error)
        reader.readAsDataURL(blob)
      }))
  await Promise.all(
    Array.from(svg.querySelectorAll("image")).map(async (img) => {
      const src = img.getAttribute("href") || ""
      if (!src.startsWith("/")) return
      if (!cache.has(src)) cache.set(src, toData(src))
      img.setAttribute("href", await cache.get(src)!.catch(() => ""))
    }),
  )
}

/** Image a garder ou a partager : l'apercu 3D, ou le dessin plat s'il n'y a pas de 3D. */
export async function previewFile(source: HTMLCanvasElement | SVGSVGElement, background: string, ink: string, name: string): Promise<File> {
  const W = 1440
  const canvas = document.createElement("canvas")
  const ctx = canvas.getContext("2d")!
  const compose = (art: CanvasImageSource, H: number) => {
    canvas.width = W
    canvas.height = H + 100
    ctx.fillStyle = background
    ctx.fillRect(0, 0, W, canvas.height)
    ctx.drawImage(art, 0, 0, W, H)
    ctx.fillStyle = ink
    ctx.font = "800 46px Gabarito, Arial, sans-serif"
    ctx.textAlign = "center"
    ctx.fillText("MAHU ÉMOTION+", W / 2, H + 44)
  }
  if (source instanceof HTMLCanvasElement) {
    compose(source, Math.round((W * source.height) / source.width))
  } else {
    const box = source.viewBox.baseVal
    const H = Math.round((W * box.height) / box.width)
    const copy = source.cloneNode(true) as SVGSVGElement
    copy.setAttribute("width", String(W))
    copy.setAttribute("height", String(H))
    await inlineImages(copy)
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }))
    try {
      compose(await loadImage(url), H)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.92))
  if (!blob) throw new Error("image")
  return new File([blob], name, { type: "image/jpeg" })
}
