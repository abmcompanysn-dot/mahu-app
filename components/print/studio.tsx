"use client"

import { useMemo, useState } from "react"
import QRCode from "qrcode"
import { PRINT_DEMO, printUrl, printWaLink } from "@/lib/print"
import styles from "./showcase.module.css"

type Product = "mug" | "tableau" | "carte"

const PRODUCTS: { value: Product; label: string; order: string }[] = [
  { value: "mug", label: "Mug", order: "un mug" },
  { value: "tableau", label: "Tableau", order: "un tableau" },
  { value: "carte", label: "Carte", order: "une carte" },
]
const MAX = 120

/** Coupe la phrase en lignes ; la taille baisse jusqu'a ce que tout tienne. */
function fit(text: string, width: number, height: number, max: number) {
  const words = text.trim().split(/\s+/).filter(Boolean)
  for (let size = max; size >= 14; size -= 2) {
    const perLine = Math.floor(width / (size * 0.53))
    const lines: string[] = []
    let ok = true
    for (const word of words) {
      if (word.length > perLine) ok = false
      const last = lines[lines.length - 1]
      if (last !== undefined && `${last} ${word}`.length <= perLine) lines[lines.length - 1] = `${last} ${word}`
      else lines.push(word)
    }
    if (ok && lines.length * size * 1.12 <= height) return { size, lines }
  }
  return { size: 14, lines: [text.trim().slice(0, 40)] }
}

function Phrase({ text, x, y, w, h, max, fill }: { text: string; x: number; y: number; w: number; h: number; max: number; fill: string }) {
  const { size, lines } = fit(text || "Votre phrase ici", w, h, max)
  const top = y - ((lines.length - 1) * size * 1.12) / 2 + size * 0.34
  return (
    <text x={x} textAnchor="middle" fontSize={size} fontWeight={800} letterSpacing="-0.02em" fill={fill} opacity={text ? 1 : 0.35}>
      {lines.map((line, i) => <tspan key={i} x={x} y={top + i * size * 1.12}>{line}</tspan>)}
    </text>
  )
}

function Qr({ x, y, s }: { x: number; y: number; s: number }) {
  const { d, n } = useMemo(() => {
    const { size, data } = QRCode.create(printUrl(PRINT_DEMO.code), { errorCorrectionLevel: "M" }).modules
    let path = ""
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (data[r * size + c]) path += `M${c + 3} ${r + 3}h1v1h-1z`
    return { d: path, n: size + 6 }
  }, [])
  return (
    <svg x={x} y={y} width={s} height={s} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      <path d={d} fill="#14161a" />
    </svg>
  )
}

function Preview({ product, text, qr }: { product: Product; text: string; qr: boolean }) {
  const label = `Aperçu : ${product} avec la phrase « ${text || "Votre phrase ici"} »${qr ? " et un QR code" : ""}`
  if (product === "mug") {
    return (
      <svg viewBox="0 0 600 520" role="img" aria-label={label}>
        <defs>
          <linearGradient id="mugBody" x1="0" x2="1">
            <stop offset="0" stopColor="#c9d1d8" /><stop offset=".16" stopColor="#f4f6f8" /><stop offset=".5" stopColor="#fff" />
            <stop offset=".84" stopColor="#eef1f4" /><stop offset="1" stopColor="#b9c3cb" />
          </linearGradient>
          <linearGradient id="mugIn" x1="0" x2="1"><stop offset="0" stopColor="#8e9aa4" /><stop offset="1" stopColor="#dfe5ea" /></linearGradient>
        </defs>
        <ellipse cx="290" cy="462" rx="190" ry="17" fill="#0c2a3a" opacity=".14" />
        <path d="M408 168c74-14 112 24 106 88-6 62-50 96-110 92" fill="none" stroke="#cdd5dc" strokeWidth="34" strokeLinecap="round" />
        <path d="M408 164c74-14 110 26 104 88-6 60-48 92-108 90" fill="none" stroke="#f7f9fa" strokeWidth="20" strokeLinecap="round" />
        <path d="M120 86v338c0 24 72 42 152 42s152-18 152-42V86z" fill="url(#mugBody)" />
        <ellipse cx="272" cy="86" rx="152" ry="27" fill="#fdfefe" />
        <ellipse cx="272" cy="87" rx="140" ry="21" fill="url(#mugIn)" />
        <path d="M120 128c20 17 84 27 152 27s132-10 152-27v16c-20 17-84 27-152 27s-132-10-152-27z" fill="#e5007d" />
        <Phrase text={text} x={272} y={qr ? 248 : 305} w={236} h={qr ? 130 : 216} max={56} fill="#14161a" />
        {qr && <Qr x={226} y={332} s={92} />}
      </svg>
    )
  }
  if (product === "tableau") {
    return (
      <svg viewBox="0 0 600 520" role="img" aria-label={label}>
        <rect x="58" y="92" width="492" height="340" fill="#0c2a3a" opacity=".13" />
        <rect x="50" y="80" width="500" height="340" fill="#14161a" />
        <rect x="62" y="92" width="476" height="316" fill="#ffdd00" />
        <path d="M62 408 538 92v316z" fill="#00a3e4" />
        <rect x="92" y="122" width="416" height="256" fill="#fff" />
        <Phrase text={text} x={qr ? 245 : 300} y={250} w={qr ? 270 : 372} h={212} max={66} fill="#14161a" />
        {qr && <Qr x={394} y={264} s={98} />}
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 600 520" role="img" aria-label={label}>
      <rect x="150" y="60" width="300" height="420" fill="#0c2a3a" opacity=".12" transform="translate(8 10)" />
      <rect x="150" y="50" width="300" height="430" fill="#fff" />
      <circle cx="150" cy="50" r="120" fill="#00a3e4" clipPath="url(#carteClip)" />
      <circle cx="450" cy="480" r="96" fill="#e5007d" clipPath="url(#carteClip)" />
      <defs><clipPath id="carteClip"><rect x="150" y="50" width="300" height="430" /></clipPath></defs>
      <Phrase text={text} x={300} y={qr ? 244 : 272} w={244} h={qr ? 150 : 190} max={50} fill="#14161a" />
      {qr && <Qr x={172} y={358} s={98} />}
    </svg>
  )
}

/** Apercu immediat : la phrase du visiteur sur l'objet, puis la commande WhatsApp. */
export function PrintStudio() {
  const [product, setProduct] = useState<Product>("mug")
  const [qr, setQr] = useState(true)
  const [text, setText] = useState("À la meilleure grande sœur du monde")
  const order = `Bonjour MAHU PRINT, je voudrais ${PRODUCTS.find((p) => p.value === product)!.order} ${qr ? "avec" : "sans"} QR code.${text.trim() ? `\n\nMa phrase : « ${text.trim()} »` : ""}`

  return (
    <>
      <div className={styles.stage}>
        <svg className={styles.crop} aria-hidden="true" stroke="#14161a" strokeWidth="1">
          {[0, 1].flatMap((ix) => [0, 1].map((iy) => (
            <svg key={`${ix}${iy}`} x={ix ? "100%" : "0"} y={iy ? "100%" : "0"} overflow="visible">
              <path d={`M${ix ? -26 : 26} ${iy ? -18 : 0}v18M${ix ? -18 : 0} ${iy ? -48 : 26}h18`} />
            </svg>
          )))}
        </svg>
        <div className={styles.sheet}><Preview product={product} text={text} qr={qr} /></div>
        <div className={styles.bars} aria-hidden="true">
          <i style={{ background: "var(--cy)" }} /><i style={{ background: "var(--mg)" }} /><i style={{ background: "var(--ye)" }} /><i style={{ background: "var(--k)" }} />
        </div>
      </div>

      <div className={styles.controls}>
        <fieldset className={styles.group}>
          <legend className={styles.legend}>L&apos;objet</legend>
          <div className={styles.chips}>
            {PRODUCTS.map((p) => (
              <label key={p.value} className={styles.chip}>
                <input type="radio" name="objet" checked={product === p.value} onChange={() => setProduct(p.value)} />{p.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label className={styles.legend} htmlFor="phrase">Votre phrase</label>
          <textarea id="phrase" className={styles.area} value={text} maxLength={MAX} rows={2} onChange={(e) => setText(e.target.value)} />
          <p className={styles.count}>{MAX - text.length} caractères restants. Une longue histoire va dans la lettre du QR code.</p>
        </div>
        <fieldset className={styles.group}>
          <legend className={styles.legend}>Le QR code</legend>
          <div className={styles.chips}>
            <label className={styles.chip}><input type="radio" name="qr" checked={qr} onChange={() => setQr(true)} />Avec QR code</label>
            <label className={styles.chip}><input type="radio" name="qr" checked={!qr} onChange={() => setQr(false)} />Sans QR code</label>
          </div>
        </fieldset>
        <div>
          <a className={styles.order} href={printWaLink(order)} target="_blank" rel="noopener noreferrer">Commander sur WhatsApp</a>
          <p className={styles.count}>Le message est déjà écrit. Nous vous donnons le prix et le délai.</p>
        </div>
      </div>
    </>
  )
}
