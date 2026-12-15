// Modeles 3D des machines MAHU Robotique (three.js pur, sans fichier a telecharger).
// Tout est construit en code : formes extrudees + textures dessinees sur canvas.
// Unites : metres, sol a y = 0, facade des machines vers +z.
import * as THREE from "three"

export type ProductKey = "b10" | "b21" | "at"
export const PAINTS = { blanc: "#f2f4f8", noir: "#1a1e26", bleu: "#0b2a6f" } as const
export type PaintName = keyof typeof PAINTS

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void
type V2 = [number, number]

export interface Built {
  group: THREE.Group
  tick?: (dt: number, drive: boolean) => void
}

export interface Kit {
  makePaint: (name?: PaintName) => THREE.MeshPhysicalMaterial
  build: (k: ProductKey, paint: THREE.MeshPhysicalMaterial, opts?: { floor?: boolean }) => Built
  pulse: (t: number, live: boolean) => void
  dispose: () => void
}

const PI = Math.PI
const C = (h: string) => new THREE.Color(h)

// Studio pour les reflets : une piece grise avec quelques panneaux lumineux.
export function makeStudio(): THREE.Scene {
  const s = new THREE.Scene()
  const room = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 12), new THREE.MeshBasicMaterial({ color: C("#6f7a8e"), side: THREE.BackSide }))
  room.position.y = 3
  s.add(room)
  const lamp = (w: number, h: number, x: number, y: number, z: number, v: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side: THREE.DoubleSide }))
    m.position.set(x, y, z)
    m.lookAt(0, 1, 0)
    s.add(m)
  }
  lamp(6, 4, 0, 6.4, 0, 5)
  lamp(1.2, 4, -5.5, 3, 1, 8)
  lamp(1.2, 4, 5.5, 3, -1, 6)
  lamp(4, 3, 2, 3, 5.5, 3.5)
  lamp(3, 2, -2, 2, -5.5, 2)
  return s
}

export function createKit(font: string, maxAniso: number): Kit {
  const F = font
  const owned: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(o: T) => {
    owned.push(o)
    return o
  }

  // ---------- Textures dessinees ----------
  function tex(w: number, h: number, draw: Draw) {
    const c = document.createElement("canvas")
    c.width = w
    c.height = h
    const g = c.getContext("2d")
    if (g) draw(g, w, h)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = maxAniso
    return keep(t)
  }
  function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    g.beginPath()
    g.moveTo(x + r, y)
    g.arcTo(x + w, y, x + w, y + h, r)
    g.arcTo(x + w, y + h, x, y + h, r)
    g.arcTo(x, y + h, x, y, r)
    g.arcTo(x, y, x + w, y, r)
    g.closePath()
  }
  function spaced(g: CanvasRenderingContext2D, s: string, x: number, y: number, sp: number) {
    const ch = [...s]
    const ws = ch.map((c) => g.measureText(c).width)
    let cx = x - (ws.reduce((a, b) => a + b, 0) + sp * (ch.length - 1)) / 2
    g.textAlign = "left"
    ch.forEach((c, i) => {
      g.fillText(c, cx, y)
      cx += ws[i] + sp
    })
    g.textAlign = "center"
  }
  const fade = (g: CanvasRenderingContext2D, w: number, h: number, stops: [number, number][]) => {
    g.globalCompositeOperation = "destination-in"
    const gr = g.createLinearGradient(0, 0, 0, h)
    stops.forEach(([o, a]) => gr.addColorStop(o, `rgba(0,0,0,${a})`))
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = "source-over"
  }
  const chevron = (g: CanvasRenderingContext2D, x: number, y: number) => {
    g.globalAlpha = 0.6
    g.strokeStyle = "#fff"
    g.lineWidth = 6
    g.lineCap = "round"
    g.lineJoin = "round"
    g.beginPath()
    g.moveTo(x - 26, y)
    g.lineTo(x, y + 26)
    g.lineTo(x + 26, y)
    g.stroke()
    g.globalAlpha = 1
  }
  const navyBg = (g: CanvasRenderingContext2D, w: number, h: number) => {
    g.fillStyle = "#0b2a6f"
    g.fillRect(0, 0, w, h)
    const gr = g.createLinearGradient(0, 0, 0, h)
    gr.addColorStop(0, "rgba(255,255,255,.08)")
    gr.addColorStop(1, "rgba(0,0,0,.16)")
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
  }

  const screen10 = tex(720, 1000, (g, w) => {
    navyBg(g, w, 1000)
    g.fillStyle = "#fff"
    g.textAlign = "center"
    g.font = `800 104px ${F}`
    spaced(g, "MAHU", w / 2, 190, 30)
    g.globalAlpha = 0.8
    g.font = `500 36px ${F}`
    g.fillText("Bienvenue", w / 2, 250)
    g.globalAlpha = 1
    rr(g, 100, 412, 520, 150, 44)
    g.fillStyle = "#9fb3e6"
    g.fill()
    rr(g, 100, 398, 520, 150, 44)
    g.fillStyle = "#fff"
    g.fill()
    g.fillStyle = "#0b2a6f"
    g.font = `800 48px ${F}`
    g.fillText("Prendre un ticket", w / 2, 490)
    g.fillStyle = "#fff"
    g.globalAlpha = 0.88
    g.font = `500 34px ${F}`
    g.fillText("Vous avez un QR code ?", w / 2, 690)
    g.fillText("Présentez-le sous le lecteur.", w / 2, 738)
    g.globalAlpha = 1
    chevron(g, w / 2, 800)
    g.fillStyle = "#fff"
    g.globalAlpha = 0.65
    g.font = `500 28px ${F}`
    g.fillText("Dernier ticket donné : 041", w / 2, 930)
    g.globalAlpha = 1
  })
  const screen21 = tex(720, 1280, (g, w, h) => {
    navyBg(g, w, h)
    g.fillStyle = "#fff"
    g.textAlign = "center"
    g.font = `800 96px ${F}`
    spaced(g, "MAHU", w / 2, 170, 28)
    g.globalAlpha = 0.8
    g.font = `500 34px ${F}`
    g.fillText("Bienvenue", w / 2, 228)
    g.globalAlpha = 1
    g.font = `800 44px ${F}`
    g.fillText("Choisissez un service", w / 2, 350)
    const tiles: [string, string, string][] = [
      ["A", "Caisse", "2 personnes avant vous"],
      ["B", "Conseiller", "5 personnes avant vous"],
      ["C", "Retrait", "1 personne avant vous"],
      ["D", "Payer", "mobile money ou carte"],
    ]
    tiles.forEach(([c, a, b], i) => {
      const x = 50 + (i % 2) * 320
      const y = 410 + Math.floor(i / 2) * 300
      const on = i === 0
      rr(g, x, y, 300, 270, 36)
      g.fillStyle = on ? "#fff" : "rgba(255,255,255,.12)"
      g.fill()
      g.fillStyle = on ? "#0b2a6f" : "#fff"
      g.beginPath()
      g.arc(x + 150, y + 88, 46, 0, PI * 2)
      g.fill()
      g.fillStyle = on ? "#fff" : "#0b2a6f"
      g.font = `800 46px ${F}`
      g.fillText(c, x + 150, y + 104)
      g.fillStyle = on ? "#0b2a6f" : "#fff"
      g.font = `800 40px ${F}`
      g.fillText(a, x + 150, y + 182)
      g.globalAlpha = 0.75
      g.font = `500 22px ${F}`
      g.fillText(b, x + 150, y + 224)
      g.globalAlpha = 1
    })
    g.fillStyle = "#fff"
    g.globalAlpha = 0.9
    g.font = `500 30px ${F}`
    g.fillText("Carte MAHU ou QR code ?", w / 2, 1080)
    g.fillText("Utilisez la console, juste en dessous.", w / 2, 1124)
    g.globalAlpha = 1
    chevron(g, w / 2, 1170)
  })
  const qr = (g: CanvasRenderingContext2D, x: number, y: number, s: number, bg: string) => {
    g.fillStyle = "#e8eefc"
    g.fillRect(x, y, s, s)
    g.fillStyle = bg
    g.fillRect(x + s * 0.18, y + s * 0.18, s * 0.64, s * 0.64)
    g.fillStyle = "#e8eefc"
    g.fillRect(x + s * 0.34, y + s * 0.34, s * 0.32, s * 0.32)
  }
  const laser = (g: CanvasRenderingContext2D, x: number, y: number, w: number) => {
    g.shadowColor = "#ff2d2d"
    g.shadowBlur = 26
    g.fillStyle = "#ff5050"
    g.fillRect(x, y, w, 6)
    g.shadowBlur = 0
  }
  const scan10 = tex(600, 200, (g, w, h) => {
    rr(g, 4, 4, w - 8, h - 8, 36)
    g.fillStyle = "#0d1322"
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = "#26324a"
    g.stroke()
    qr(g, 40, 40, 50, "#0d1322")
    qr(g, 110, 40, 50, "#0d1322")
    qr(g, 40, 110, 50, "#0d1322")
    g.fillStyle = "#e8eefc"
    ;[[114, 114], [140, 140], [114, 140], [140, 114]].forEach(([x, y]) => g.fillRect(x, y, 18, 18))
    rr(g, 200, 46, 360, 108, 20)
    g.fillStyle = "#020409"
    g.fill()
    laser(g, 220, 97, 320)
  })
  const console21 = tex(640, 280, (g, w, h) => {
    rr(g, 4, 4, w - 8, h - 8, 40)
    g.fillStyle = "#0d1322"
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = "#26324a"
    g.stroke()
    rr(g, 36, 40, 260, 200, 26)
    g.fillStyle = "#020409"
    g.fill()
    qr(g, 56, 58, 30, "#020409")
    qr(g, 94, 58, 30, "#020409")
    qr(g, 56, 96, 30, "#020409")
    laser(g, 60, 170, 212)
    rr(g, 344, 40, 260, 200, 26)
    g.fillStyle = "#132449"
    g.fill()
    g.strokeStyle = "#5b9bff"
    g.lineWidth = 4
    g.stroke()
    g.strokeStyle = "#e8eefc"
    g.lineWidth = 8
    g.lineCap = "round"
    for (let i = 0; i < 3; i++) {
      g.beginPath()
      g.arc(404, 140, 22 + i * 22, -0.75, 0.75)
      g.stroke()
    }
    g.fillStyle = "#e8eefc"
    g.beginPath()
    g.arc(404, 140, 8, 0, PI * 2)
    g.fill()
    g.textAlign = "left"
    g.font = `800 32px ${F}`
    g.fillText("Carte", 486, 130)
    g.fillText("MAHU", 486, 170)
  })
  const ticket = (num: string, size: number) =>
    tex(256, 384, (g, w) => {
      g.fillStyle = "#fbfbf8"
      g.fillRect(0, 0, w, 384)
      g.fillStyle = "#14161c"
      g.textAlign = "center"
      g.font = `800 40px ${F}`
      spaced(g, "MAHU", w / 2, 70, 8)
      g.fillRect(30, 92, w - 60, 3)
      g.font = `700 24px ${F}`
      g.fillText("VOTRE NUMERO", w / 2, 148)
      g.font = `800 ${size}px ${F}`
      g.fillText(num, w / 2, 268)
      g.font = `500 22px ${F}`
      g.fillText("Merci de patienter", w / 2, 332)
    })
  const logo = tex(1024, 256, (g, w) => {
    g.font = `800 150px ${F}`
    g.fillStyle = "#5b9bff"
    g.shadowColor = "#2f6bff"
    g.shadowBlur = 34
    spaced(g, "MAHU", w / 2, 182, 46)
    g.shadowBlur = 0
    spaced(g, "MAHU", w / 2, 182, 46)
  })
  const logoW = tex(512, 128, (g, w) => {
    g.fillStyle = "#fff"
    g.font = `800 76px ${F}`
    spaced(g, "MAHU", w / 2, 94, 22)
  })
  const radial = (a: string, b: string) =>
    tex(256, 256, (g, w, h) => {
      const r = g.createRadialGradient(128, 128, 0, 128, 128, 128)
      r.addColorStop(0, a)
      r.addColorStop(1, b)
      g.fillStyle = r
      g.fillRect(0, 0, w, h)
    })
  const sensor = tex(800, 140, (g, w, h) => {
    rr(g, 0, 0, w, h, 44)
    g.fillStyle = "#070b14"
    g.fill()
    const us = (x: number) => {
      for (const dx of [-34, 34]) {
        g.fillStyle = "#c9ced6"
        g.beginPath()
        g.arc(x + dx, 70, 26, 0, PI * 2)
        g.fill()
        g.fillStyle = "#2a303c"
        g.beginPath()
        g.arc(x + dx, 70, 17, 0, PI * 2)
        g.fill()
      }
    }
    us(120)
    us(680)
    g.shadowColor = "#4d92ff"
    g.shadowBlur = 30
    g.fillStyle = "#8fbcff"
    rr(g, 300, 46, 70, 48, 24)
    g.fill()
    rr(g, 430, 46, 70, 48, 24)
    g.fill()
    g.shadowBlur = 0
  })
  const hmi = tex(360, 240, (g, w, h) => {
    g.fillStyle = "#0b2a6f"
    g.fillRect(0, 0, w, h)
    g.fillStyle = "#fff"
    g.textAlign = "left"
    g.globalAlpha = 0.7
    g.font = `700 20px ${F}`
    g.fillText("MISSION", 22, 42)
    g.globalAlpha = 1
    g.font = `800 30px ${F}`
    g.fillText("Poste 3  >  Poste 5", 22, 86)
    rr(g, 22, 112, 316, 14, 7)
    g.fillStyle = "rgba(255,255,255,.22)"
    g.fill()
    rr(g, 22, 112, 196, 14, 7)
    g.fillStyle = "#8fbcff"
    g.fill()
    g.fillStyle = "#fff"
    g.font = `700 22px ${F}`
    g.fillText("Batterie 82 %", 22, 180)
    g.textAlign = "right"
    g.fillText("En route", w - 22, 180)
    g.fillStyle = "#4ade80"
    g.beginPath()
    g.arc(w - 128, 172, 7, 0, PI * 2)
    g.fill()
  })
  const hazard = tex(256, 64, (g, w, h) => {
    g.fillStyle = "#f2c230"
    g.fillRect(0, 0, w, h)
    g.fillStyle = "#14161c"
    for (let x = -96; x < w + 64; x += 48) {
      g.beginPath()
      g.moveTo(x, h)
      g.lineTo(x + 24, h)
      g.lineTo(x + 24 + h, 0)
      g.lineTo(x + h, 0)
      g.closePath()
      g.fill()
    }
  })
  hazard.wrapS = THREE.RepeatWrapping
  hazard.repeat.set(3, 1)
  const tape = tex(64, 1024, (g, w, h) => {
    g.fillStyle = "#0d1015"
    g.fillRect(0, 0, w, h)
    g.fillStyle = "#f2c230"
    g.fillRect(0, 0, 6, h)
    g.fillRect(w - 6, 0, 6, h)
    fade(g, w, h, [[0, 0], [0.22, 1], [0.78, 1], [1, 0]])
  })
  const tag = tex(128, 128, (g) => {
    rr(g, 6, 6, 116, 116, 18)
    g.fillStyle = "#1f5cf0"
    g.fill()
    g.strokeStyle = "#fff"
    g.lineWidth = 7
    g.lineCap = "round"
    for (let i = 0; i < 3; i++) {
      g.beginPath()
      g.arc(42, 64, 16 + i * 17, -0.75, 0.75)
      g.stroke()
    }
    g.fillStyle = "#fff"
    g.beginPath()
    g.arc(42, 64, 7, 0, PI * 2)
    g.fill()
  })
  const rim = tex(256, 256, (g, w, h) => {
    const r = g.createRadialGradient(128, 128, 10, 128, 128, 128)
    r.addColorStop(0, "#5d6573")
    r.addColorStop(1, "#272c35")
    g.fillStyle = r
    g.fillRect(0, 0, w, h)
    g.fillStyle = "#0c0e12"
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3
      g.beginPath()
      g.ellipse(128 + Math.cos(a) * 76, 128 + Math.sin(a) * 76, 30, 20, a, 0, PI * 2)
      g.fill()
    }
    g.fillStyle = "#c9ced6"
    g.beginPath()
    g.arc(128, 128, 32, 0, PI * 2)
    g.fill()
  })
  const halo = radial("rgba(61,134,255,.42)", "rgba(61,134,255,0)")
  const contact = radial("rgba(6,12,28,.5)", "rgba(6,12,28,0)")
  const concrete = radial("rgba(150,162,180,.32)", "rgba(150,162,180,0)")

  // ---------- Matieres ----------
  const M = <T extends THREE.Material>(m: T) => keep(m)
  const makePaint = (name: PaintName = "blanc") =>
    M(new THREE.MeshPhysicalMaterial({ color: C(PAINTS[name]), roughness: 0.32, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.14 }))
  const graphite = M(new THREE.MeshPhysicalMaterial({ color: C("#2a303c"), roughness: 0.4, metalness: 0.55, clearcoat: 0.5, clearcoatRoughness: 0.25 }))
  const glass = M(new THREE.MeshPhysicalMaterial({ color: C("#070b14"), roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04 }))
  const alu = M(new THREE.MeshPhysicalMaterial({ color: C("#c4cad3"), metalness: 0.9, roughness: 0.32 }))
  const rubber = M(new THREE.MeshStandardMaterial({ color: C("#16181d"), roughness: 0.88 }))
  const redM = M(new THREE.MeshPhysicalMaterial({ color: C("#d42a2a"), roughness: 0.3, clearcoat: 1 }))
  const yellowM = M(new THREE.MeshStandardMaterial({ color: C("#f2c230"), roughness: 0.5 }))
  const cardM = M(new THREE.MeshStandardMaterial({ color: C("#b98955"), roughness: 0.92 }))
  const tapeM = M(new THREE.MeshStandardMaterial({ color: C("#dcc69b"), roughness: 0.6 }))
  const crateM = M(new THREE.MeshStandardMaterial({ color: C("#1f5cf0"), roughness: 0.55 }))
  const crateIn = M(new THREE.MeshStandardMaterial({ color: C("#0a1a4a"), roughness: 0.8 }))
  const rimM = M(new THREE.MeshStandardMaterial({ map: rim, metalness: 0.55, roughness: 0.4 }))
  const hazardM = M(new THREE.MeshStandardMaterial({ map: hazard, roughness: 0.6 }))
  const ledBase = C("#4d92ff")
  const amberBase = C("#ffad33")
  const led = M(new THREE.MeshBasicMaterial({ color: ledBase.clone(), toneMapped: false }))
  const amber = M(new THREE.MeshBasicMaterial({ color: amberBase.clone(), toneMapped: false }))
  const black = M(new THREE.MeshBasicMaterial({ color: 0x000000 }))
  const camDot = M(new THREE.MeshBasicMaterial({ color: C("#1c2230") }))
  const flat = (map: THREE.Texture) => M(new THREE.MeshBasicMaterial({ map, toneMapped: false }))
  const glow = (map: THREE.Texture) => M(new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, depthWrite: false }))
  const tk10 = M(new THREE.MeshStandardMaterial({ map: ticket("042", 120), roughness: 0.85, side: THREE.DoubleSide }))
  const tk21 = M(new THREE.MeshStandardMaterial({ map: ticket("A042", 84), roughness: 0.85, side: THREE.DoubleSide }))
  const logoM = glow(logo)
  const logoWM = M(new THREE.MeshBasicMaterial({ map: logoW, transparent: true }))

  // ---------- Outils de forme ----------
  function rrect(w: number, h: number, r: number) {
    const s = new THREE.Shape()
    const a = w / 2 - r
    const b = h / 2 - r
    s.moveTo(-a, -h / 2)
    s.lineTo(a, -h / 2)
    s.absarc(a, -b, r, -PI / 2, 0, false)
    s.lineTo(w / 2, b)
    s.absarc(a, b, r, 0, PI / 2, false)
    s.lineTo(-a, h / 2)
    s.absarc(-a, b, r, PI / 2, PI, false)
    s.lineTo(-w / 2, -b)
    s.absarc(-a, -b, r, PI, PI * 1.5, false)
    return s
  }
  const G = <T extends THREE.BufferGeometry>(g: T) => keep(g)
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = true) => {
    const o = new THREE.Mesh(G(g), m)
    o.castShadow = cast
    o.receiveShadow = cast
    return o
  }
  const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, par: THREE.Object3D) => {
    o.position.set(x, y, z)
    par.add(o)
    return o
  }
  const box = (w: number, h: number, d: number, m: THREE.Material) => mesh(new THREE.BoxGeometry(w, h, d), m)
  const cyl = (rt: number, rb: number, h: number, m: THREE.Material, seg = 24) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m)
  const dome = (r: number, m: THREE.Material) => mesh(new THREE.SphereGeometry(r, 24, 12, 0, PI * 2, 0, PI / 2), m)
  const plane = (w: number, h: number, m: THREE.Material) => mesh(new THREE.PlaneGeometry(w, h), m, false)
  function rslab(w: number, l: number, h: number, r: number, b: number, m: THREE.Material) {
    r = Math.min(r, w / 2 - b - 0.0005, l / 2 - b - 0.0005)
    const g = new THREE.ExtrudeGeometry(rrect(w - 2 * b, l - 2 * b, Math.max(r - b, 0.001)), {
      depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 10,
    })
    g.rotateX(-PI / 2)
    g.translate(0, b, 0)
    return mesh(g, m)
  }
  const tubeLine = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) =>
    mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 2, r, 8, false), m, false)
  function loop(pts: THREE.Vector3[], r: number, m: THREE.Material, seg = 220) {
    if (pts[0].distanceTo(pts[pts.length - 1]) < 1e-6) pts.pop()
    return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), seg, r, 6, true), m, false)
  }
  function decal(par: THREE.Object3D, t: THREE.Texture, w: number, d: number, x: number, z: number, y: number) {
    const m = new THREE.Mesh(G(new THREE.PlaneGeometry(w, d)), M(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })))
    m.rotation.x = -PI / 2
    m.position.set(x, y, z)
    par.add(m)
    return m
  }
  function makeBase(par: THREE.Object3D, w: number, d: number, r: number) {
    const b = mesh(new THREE.ExtrudeGeometry(rrect(w, d, r), { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 4, curveSegments: 24 }), graphite)
    b.rotation.x = -PI / 2
    b.position.set(0, 0.006, -0.01)
    par.add(b)
    const s = rrect(w + 0.028, d + 0.028, r + 0.014)
    s.holes.push(rrect(w + 0.012, d + 0.012, r + 0.006))
    const ring = mesh(new THREE.ShapeGeometry(s, 24), led, false)
    ring.rotation.x = -PI / 2
    ring.position.set(0, 0.0025, -0.01)
    par.add(ring)
  }
  function makeTicket(par: THREE.Object3D, a: V2, b: V2, c: V2, tw: number, m: THREE.Material) {
    const N = 16
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    const tc = new THREE.QuadraticBezierCurve(new THREE.Vector2(...a), new THREE.Vector2(...b), new THREE.Vector2(...c))
    for (let i = 0; i <= N; i++) {
      const q = tc.getPoint(i / N)
      for (const s of [0, 1]) {
        pos.push((s - 0.5) * tw, q.x, q.y)
        uv.push(s, 1 - i / N)
      }
      if (i < N) {
        const k = i * 2
        idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
      }
    }
    const tg = new THREE.BufferGeometry()
    tg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
    tg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
    tg.setIndex(idx)
    tg.computeVertexNormals()
    par.add(mesh(tg, m, false))
  }

  // ---------- Borne 10 pouces ----------
  function borne10(paint: THREE.Material): Built {
    const g = new THREE.Group()
    decal(g, halo, 1.3, 1.1, 0, -0.01, 0.0008)
    decal(g, contact, 0.66, 0.54, 0, -0.01, 0.0012)
    makeBase(g, 0.44, 0.34, 0.075)
    const prof = new THREE.Shape()
    prof.moveTo(0.075, 0.03)
    prof.quadraticCurveTo(-0.035, 0.55, 0.025, 1.02)
    prof.lineTo(-0.035, 1.0)
    prof.quadraticCurveTo(-0.13, 0.5, -0.085, 0.03)
    prof.lineTo(0.075, 0.03)
    const front = new THREE.QuadraticBezierCurve(new THREE.Vector2(0.075, 0.03), new THREE.Vector2(-0.035, 0.55), new THREE.Vector2(0.025, 1.02))
    const CW = 0.2
    const off = 0.0145
    const colG = new THREE.ExtrudeGeometry(prof, { depth: CW, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 8, curveSegments: 64 })
    colG.translate(0, 0, -CW / 2)
    const col = mesh(colG, paint)
    col.rotation.y = -PI / 2
    g.add(col)
    for (const x of [-0.086, 0.086]) {
      const p: THREE.Vector3[] = []
      for (let i = 0; i <= 48; i++) {
        const q = front.getPoint(0.035 + (0.93 * i) / 48)
        p.push(new THREE.Vector3(x, q.y, q.x + off))
      }
      g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 160, 0.0034, 8, false), led, false))
    }
    const lp = front.getPoint(0.56)
    const ld = front.getTangent(0.56)
    const lg = plane(0.15, 0.0375, logoM)
    lg.position.set(0, lp.y, lp.x + off + 0.0006)
    lg.rotation.x = Math.atan2(ld.x, ld.y)
    g.add(lg)
    const head = new THREE.Group()
    head.position.set(0, 0.988, -0.005)
    head.rotation.x = -0.3
    g.add(head)
    const HW = 0.25, HH = 0.41, HD = 0.07, BV = 0.008, FZ = HD / 2 + BV
    const hG = new THREE.ExtrudeGeometry(rrect(HW, HH, 0.024), { depth: HD, bevelEnabled: true, bevelThickness: BV, bevelSize: BV, bevelSegments: 6, curveSegments: 24 })
    hG.translate(0, HH / 2, -HD / 2)
    head.add(mesh(hG, paint))
    at(mesh(new THREE.ShapeGeometry(rrect(HW - 0.006, HH - 0.006, 0.02), 24), glass, false), 0, HH / 2, FZ + 0.0005, head)
    const SW = 0.1795, SH = 0.2486, sy = HH - 0.024 - SH / 2
    at(plane(SW, SH, flat(screen10)), 0, sy, FZ + 0.001, head)
    const scy = sy - SH / 2 - 0.016 - 0.025
    at(plane(0.15, 0.05, flat(scan10)), 0, scy, FZ + 0.001, head)
    const sly = scy - 0.025 - 0.02
    at(plane(0.076, 0.006, black), 0, sly, FZ + 0.0012, head)
    makeTicket(head, [sly, FZ + 0.001], [sly - 0.006, FZ + 0.034], [sly - 0.06, FZ + 0.044], 0.056, tk10)
    head.add(loop(rrect(HW + 2 * BV + 0.002, HH + 2 * BV + 0.002, 0.024 + BV + 0.001).getPoints(24).map((p) => new THREE.Vector3(p.x, p.y + HH / 2, 0)), 0.0024, led))
    return { group: g }
  }

  // ---------- Borne 21,5 pouces ----------
  function borne21(paint: THREE.Material): Built {
    const g = new THREE.Group()
    decal(g, halo, 1.5, 1.25, 0, -0.01, 0.0008)
    decal(g, contact, 0.76, 0.62, 0, -0.01, 0.0012)
    makeBase(g, 0.54, 0.42, 0.09)
    const pr = new THREE.Shape()
    pr.moveTo(0.065, 0.03)
    pr.lineTo(0.05, 0.6)
    pr.quadraticCurveTo(0.06, 0.7, 0.16, 0.725)
    pr.lineTo(0.168, 0.79)
    pr.lineTo(0.055, 0.905)
    pr.lineTo(0.045, 0.918)
    pr.lineTo(0.045, 1.6)
    pr.quadraticCurveTo(0.045, 1.685, -0.015, 1.685)
    pr.quadraticCurveTo(-0.075, 1.685, -0.075, 1.62)
    pr.lineTo(-0.075, 0.03)
    pr.lineTo(0.065, 0.03)
    const W = 0.34, BV = 0.02
    const geo = new THREE.ExtrudeGeometry(pr, { depth: W, bevelEnabled: true, bevelThickness: BV, bevelSize: BV, bevelSegments: 8, curveSegments: 40 })
    geo.translate(0, 0, -W / 2)
    const b = mesh(geo, paint)
    b.rotation.y = -PI / 2
    g.add(b)
    const fz = (y: number) => 0.065 + ((0.05 - 0.065) * (y - 0.03)) / 0.57 + BV
    for (const x of [-0.15, 0.15]) g.add(tubeLine(new THREE.Vector3(x, 0.09, fz(0.09) + 0.0005), new THREE.Vector3(x, 0.57, fz(0.57) + 0.0005), 0.0034, led))
    const lg = plane(0.16, 0.04, logoM)
    lg.position.set(0, 0.36, fz(0.36) + 0.0007)
    lg.rotation.x = -Math.atan(0.015 / 0.57)
    g.add(lg)
    const zf = 0.045 + BV
    at(mesh(new THREE.ShapeGeometry(rrect(0.32, 0.65, 0.02), 24), glass, false), 0, 1.255, zf + 0.0005, g)
    at(plane(0.268, 0.476, flat(screen21)), 0, 1.27, zf + 0.001, g)
    at(mesh(new THREE.CircleGeometry(0.005, 16), camDot, false), 0, 1.555, zf + 0.001, g)
    g.add(loop(rrect(0.335, 0.665, 0.027).getPoints(24).map((p) => new THREE.Vector3(p.x, p.y + 1.255, zf)), 0.0024, led))
    const cs = plane(0.3, 0.13, flat(console21))
    cs.position.set(0, 0.8621, 0.1263)
    cs.rotation.x = -0.7765
    g.add(cs)
    const sl = plane(0.08, 0.006, black)
    sl.position.set(0, 0.7575, 0.1845)
    sl.rotation.x = 0.1225
    g.add(sl)
    makeTicket(g, [0.7575, 0.1855], [0.75, 0.206], [0.69, 0.213], 0.056, tk21)
    return { group: g }
  }

  // ---------- Robot Atelier ----------
  function atelier(paint: THREE.Material, floor: boolean): Built {
    const g = new THREE.Group()
    const wheels: THREE.Group[] = []
    const tags: THREE.Mesh[] = []
    if (floor) {
      decal(g, concrete, 3.2, 3.2, 0, 0, 0.0006)
      decal(g, tape, 0.05, 3.2, 0, 0, 0.0016)
      for (let i = 0; i < 4; i++) tags.push(decal(g, tag, 0.07, 0.07, 0.09, 0, 0.002))
    } else {
      decal(g, halo, 1.4, 1.6, 0, 0, 0.0008)
    }
    decal(g, contact, 0.9, 1.15, 0, 0, 0.0012)
    at(rslab(0.54, 0.8, 0.17, 0.07, 0.014, paint), 0, 0.065, 0, g)
    at(rslab(0.5, 0.76, 0.006, 0.055, 0.002, rubber), 0, 0.235, 0, g)
    g.add(loop(rrect(0.552, 0.812, 0.076).getPoints(24).map((p) => new THREE.Vector3(p.x, 0.088, -p.y)), 0.0035, led))
    at(plane(0.38, 0.0667, flat(sensor)), 0, 0.158, 0.4006, g)
    const rl = plane(0.2, 0.05, logoM)
    rl.rotation.y = PI
    at(rl, 0, 0.158, -0.4006, g)
    for (const sx of [-1, 1]) {
      const l = plane(0.2, 0.05, logoM)
      l.rotation.y = (sx * PI) / 2
      at(l, sx * 0.2706, 0.158, -0.22, g)
    }
    for (const sz of [-1, 1]) at(box(0.4, 0.04, 0.03, hazardM), 0, 0.1, sz * 0.415, g)
    for (const sx of [-1, 1]) {
      const w = new THREE.Group()
      w.position.set(sx * 0.297, 0.085, 0)
      g.add(w)
      const tire = cyl(0.085, 0.085, 0.05, rubber, 40)
      tire.rotation.z = PI / 2
      w.add(tire)
      const hub = cyl(0.062, 0.062, 0.054, alu, 32)
      hub.rotation.z = PI / 2
      w.add(hub)
      const f = mesh(new THREE.CircleGeometry(0.06, 32), rimM, false)
      f.position.x = sx * 0.0275
      f.rotation.y = (sx * PI) / 2
      w.add(f)
      const ring = mesh(new THREE.TorusGeometry(0.072, 0.003, 8, 48), led, false)
      ring.position.x = sx * 0.026
      ring.rotation.y = PI / 2
      w.add(ring)
      wheels.push(w)
    }
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        at(box(0.03, 0.04, 0.04, graphite), sx * 0.2, 0.05, sz * 0.32, g)
        const c = cyl(0.028, 0.028, 0.022, rubber, 20)
        c.rotation.z = PI / 2
        at(c, sx * 0.2, 0.028, sz * 0.32 + 0.012, g)
        at(box(0.03, 0.72, 0.03, alu), sx * 0.235, 0.6, sz * 0.355, g)
        at(box(0.036, 0.02, 0.036, graphite), sx * 0.235, 0.97, sz * 0.355, g)
      }
    for (const y of [0.56, 0.9]) {
      at(rslab(0.53, 0.79, 0.024, 0.035, 0.006, paint), 0, y, 0, g)
      at(rslab(0.49, 0.75, 0.004, 0.03, 0.0015, rubber), 0, y + 0.024, 0, g)
    }
    const top = 0.928
    const carton = (w: number, h: number, d: number, x: number, z: number, ry = 0) => {
      const o = box(w, h, d, cardM)
      o.rotation.y = ry
      at(o, x, top + h / 2, z, g)
      const t = plane(0.05, d, tapeM)
      t.rotation.x = -PI / 2
      t.position.y = h / 2 + 0.0006
      o.add(t)
    }
    carton(0.24, 0.17, 0.3, -0.115, 0.15)
    carton(0.2, 0.12, 0.24, 0.13, 0.17, -0.08)
    carton(0.34, 0.14, 0.26, -0.04, -0.17, 0.06)
    const crate = at(box(0.4, 0.16, 0.32, crateM), 0, 0.668, 0.05, g)
    const inner = plane(0.37, 0.29, crateIn)
    inner.rotation.x = -PI / 2
    inner.position.y = 0.0806
    crate.add(inner)
    at(plane(0.14, 0.035, logoWM), 0, 0, 0.1606, crate)
    at(box(0.47, 0.025, 0.02, alu), 0, 0.74, -0.355, g)
    const hm = new THREE.Group()
    hm.position.set(0, 0.74, -0.378)
    hm.rotation.set(-0.35, PI, 0, "YXZ")
    g.add(hm)
    at(box(0.21, 0.15, 0.03, graphite), 0, 0, -0.016, hm)
    at(plane(0.19, 0.127, flat(hmi)), 0, 0, 0.0005, hm)
    at(cyl(0.03, 0.03, 0.02, yellowM), 0.19, top + 0.01, -0.33, g)
    const es = dome(0.026, redM)
    es.scale.y = 0.7
    at(es, 0.19, top + 0.02, -0.33, g)
    at(cyl(0.028, 0.032, 0.03, graphite), -0.235, 0.995, -0.355, g)
    at(dome(0.026, amber), -0.235, 1.01, -0.355, g)
    at(cyl(0.035, 0.038, 0.045, graphite, 28), 0, 0.263, 0.3, g)
    at(cyl(0.0355, 0.0355, 0.014, glass, 28), 0, 0.27, 0.3, g)
    let s = 0
    const tick = (dt: number, drive: boolean) => {
      if (drive) {
        s += 0.32 * dt
        for (const w of wheels) w.rotation.x += (0.32 * dt) / 0.085
      }
      tags.forEach((m, i) => {
        const z = (((i * 0.8 - s) % 3.2) + 3.2) % 3.2 - 1.6
        m.position.z = z
        ;(m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, Math.max(0, (1.6 - Math.abs(z)) / 0.5))
      })
    }
    tick(0, false)
    return { group: g, tick }
  }

  return {
    makePaint,
    build(k, paint, opts) {
      if (k === "b10") return borne10(paint)
      if (k === "b21") return borne21(paint)
      return atelier(paint, opts?.floor !== false)
    },
    pulse(t, live) {
      led.color.copy(ledBase).multiplyScalar(live ? 1 + 0.18 * Math.sin(t * 2) : 1)
      amber.color.copy(amberBase).multiplyScalar(live ? 0.45 + 0.75 * Math.max(0, Math.sin(t * 6)) : 1)
    },
    dispose() {
      owned.forEach((o) => o.dispose())
      owned.length = 0
    },
  }
}
