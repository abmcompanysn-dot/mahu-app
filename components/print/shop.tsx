"use client"

import dynamic from "next/dynamic"
import { Component, useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { PRINT_ITEMS, PRINT_PRODUCTS, PRINT_DEMO, QR_COLORS, prix, printWaLink, type PrintItem, type PrintProduct } from "@/lib/print"
import { placePhoto, previewFile, readPhoto, type Photo } from "./photo"
import { CartesStage, DamesStage, MugStage, Portrait, Stage, type Names, type Photos, type SlotId } from "./stages"
import styles from "./shop.module.css"

const SLOTS: Record<PrintProduct, { id: SlotId; label: string; ask: string; named: boolean }[]> = {
  mug: [{ id: "mug", label: "La photo", ask: "La photo du mug", named: false }],
  cartes: [
    { id: "roi", label: "Roi", ask: "Qui est le roi ?", named: true },
    { id: "dame", label: "Dame", ask: "Qui est la dame ?", named: true },
    { id: "valet", label: "Valet", ask: "Qui est le valet ?", named: true },
    { id: "joker", label: "Joker", ask: "Qui est le joker ?", named: true },
  ],
  dames: [
    { id: "camp1", label: "Bleus", ask: "Qui joue avec les bleus ?", named: true },
    { id: "camp2", label: "Roses", ask: "Qui joue avec les roses ?", named: true },
    { id: "damier", label: "Damier", ask: "La photo sous le damier", named: false },
  ],
}
const HEADLINES: Record<PrintProduct, string> = {
  mug: "Votre photo sur le mug du matin",
  cartes: "Papa est le roi, maman est la dame",
  dames: "Les parents contre les enfants",
}
const ORDER: PrintProduct[] = ["mug", "cartes", "dames"]
const ITEMS: PrintItem[] = ["mug", "mugqr", "cartes", "dames"]
const NONE: Record<PrintItem, number> = { mug: 0, mugqr: 0, cartes: 0, dames: 0 }
const MAX_STORY = 500
const START_NAMES: Names = { mug: "", roi: "Papa", dame: "Maman", valet: "Moussa", joker: "Awa", camp1: "Parents", camp2: "Enfants", damier: "" }
const MAX_QTY = 99
const FLOOD_FROM: Record<PrintProduct, string> = { mug: "14%", cartes: "32%", dames: "48%" }

// La 3D arrive apres la page : en attendant (ou si le telephone ne sait pas la
// faire), le dessin plat est deja la.
const PrintScene = dynamic(() => import("./scene"), { ssr: false })

class Keep2D extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onFail()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function canDo3D() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2")
    gl?.getExtension("WEBGL_lose_context")?.loseContext()
    return !!gl
  } catch {
    return false
  }
}
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

function orderText(qty: Record<PrintItem, number>, photos: Photos, names: Names, phrase: string, story: string, qrColor: string) {
  const lines = ["Bonjour MAHU PRINT, je voudrais commander :"]
  for (const item of ITEMS) {
    if (!qty[item]) continue
    const p = PRINT_ITEMS[item].product
    lines.push(`\n• ${qty[item]} × ${PRINT_ITEMS[item].name} : ${prix(qty[item] * PRINT_ITEMS[item].price)} FCFA`)
    if (p === "mug") {
      if (phrase.trim()) lines.push(`   Phrase : « ${phrase.trim()} »`)
      if (item === "mugqr") {
        lines.push(`   Couleur du QR code : ${QR_COLORS.find((c) => c.value === qrColor)?.name.toLowerCase()}`)
        lines.push(story.trim() ? `   Mon histoire : « ${story.trim()} »` : "   J'envoie mon histoire après")
      }
    } else {
      // Les prenoms d'exemple ne partent que si le visiteur a personnalise le jeu.
      const chosen = SLOTS[p].filter((s) => s.named && names[s.id].trim() && (photos[s.id] || names[s.id] !== START_NAMES[s.id]))
      if (chosen.length) lines.push(`   ${chosen.map((s) => `${s.label} : ${names[s.id].trim()}`).join(", ")}`)
    }
  }
  const total = totalOf(qty)
  lines.push(`\nTotal : ${prix(total)} FCFA`, "\nJe vous envoie mes photos ici.")
  return lines.join("\n")
}

const totalOf = (qty: Record<PrintItem, number>) => ITEMS.reduce((sum, i) => sum + qty[i] * PRINT_ITEMS[i].price, 0)

/** Cadrage : on glisse la photo dans le carre, ou on la deplace au clavier. */
function Framing({ id, photo, onChange }: { id: SlotId; photo: Photo; onChange: (p: Photo) => void }) {
  const last = useRef<{ x: number; y: number } | null>(null)
  const move = (dx: number, dy: number, side: number) => {
    const at = placePhoto(photo, side, side)
    // Part de la position affichee, deja bornee : pas de course a vide au bord.
    onChange({
      ...photo,
      x: clamp((side / 2 - at.x - dx) / at.width, side / 2 / at.width, 1 - side / 2 / at.width),
      y: clamp((side / 2 - at.y - dy) / at.height, side / 2 / at.height, 1 - side / 2 / at.height),
    })
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!last.current) return
    const dx = e.clientX - last.current.x
    const dy = e.clientY - last.current.y
    last.current = { x: e.clientX, y: e.clientY }
    move(dx, dy, e.currentTarget.clientWidth)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = ({ ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] } as Record<string, [number, number]>)[e.key]
    if (!step) return
    e.preventDefault()
    move(step[0], step[1], e.currentTarget.clientWidth)
  }
  return (
    <div className={styles.framing}>
      <div
        className={styles.frame}
        tabIndex={0}
        role="group"
        aria-label="Cadrage : glissez la photo, ou utilisez les flèches du clavier"
        onPointerDown={(e) => { last.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={onMove}
        onPointerUp={() => { last.current = null }}
        onPointerCancel={() => { last.current = null }}
        onKeyDown={onKey}
      >
        <svg viewBox="0 0 100 100" aria-hidden="true"><Portrait id={id} photo={photo} w={100} h={100} /></svg>
      </div>
      <div className={styles.zoom}>
        <label htmlFor="zoom">Agrandir le visage</label>
        <input id="zoom" type="range" min={1} max={3} step={0.05} value={photo.z} onChange={(e) => onChange({ ...photo, z: Number(e.target.value) })} />
        <p>Glissez la photo dans le carré pour centrer le visage.</p>
      </div>
    </div>
  )
}

export function PrintShop({ font }: { font: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "")
  const svgRef = useRef<SVGSVGElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const target = useRef<SlotId | null>(null)
  const [product, setProduct] = useState<PrintProduct>("cartes")
  const [active, setActive] = useState<Record<PrintProduct, SlotId>>({ mug: "mug", cartes: "dame", dames: "camp1" })
  const [photos, setPhotos] = useState<Photos>({})
  const [names, setNames] = useState<Names>(START_NAMES)
  const [phrase, setPhrase] = useState("Le café de la famille")
  const [mug, setMug] = useState<"mug" | "mugqr">("mug")
  const [qrColor, setQrColor] = useState(QR_COLORS[0].value)
  const [story, setStory] = useState("")
  const [qty, setQty] = useState<Record<PrintItem, number>>({ ...NONE, cartes: 1 })
  // Tant que personne n'a touche aux quantites, la commande suit le produit regarde.
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  // Encre precedente : la nouvelle l'inonde depuis le bouton touche.
  const [from, setFrom] = useState<PrintProduct>("cartes")
  const [mode, setMode] = useState<"wait" | "load" | "3d" | "flat">("wait")
  const [still, setStill] = useState(false)
  const [turned, setTurned] = useState(false)
  const capture = useRef<(() => HTMLCanvasElement) | null>(null)
  const ready = useCallback(() => setMode("3d"), [])
  const fail = useCallback(() => setMode("flat"), [])

  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)")
    const on = () => setStill(m.matches)
    on()
    m.addEventListener("change", on)
    setMode(canDo3D() ? "load" : "flat")
    return () => m.removeEventListener("change", on)
  }, [])

  const slots = SLOTS[product]
  const slot = slots.find((s) => s.id === active[product]) ?? slots[0]
  const photo = photos[slot.id]
  const info = PRINT_PRODUCTS[product]
  const item: PrintItem = product === "mug" ? mug : product
  const label = PRINT_ITEMS[item].name.toLowerCase()
  const qr = mug === "mugqr" ? qrColor : null
  const total = totalOf(qty)

  const choose = (p: PrintProduct) => {
    if (p !== product) setFrom(product)
    setProduct(p)
    setMessage("")
    if (!touched) setQty({ ...NONE, [p === "mug" ? mug : p]: 1 })
  }
  // Changer de mug change la ligne de commande, sauf si les deux y sont deja.
  const chooseMug = (m: "mug" | "mugqr") => {
    if (m === mug) return
    setMug(m)
    setQty((q) => (q[mug] && !q[m] ? { ...q, [mug]: 0, [m]: q[mug] } : q))
  }
  const pick = (id: SlotId) => setActive((a) => ({ ...a, [product]: id }))
  const show = (p: PrintProduct) => {
    if (p !== product) setFrom(product)
    setProduct(p)
  }
  const changeQty = (i: PrintItem, by: number) => {
    setTouched(true)
    setQty((q) => ({ ...q, [i]: clamp(q[i] + by, 0, MAX_QTY) }))
    if (by < 0) return
    if (i === "mug" || i === "mugqr") setMug(i)
    show(PRINT_ITEMS[i].product)
  }

  const askPhotos = (id: SlotId | null) => {
    target.current = id
    const input = fileRef.current
    if (!input) return
    input.multiple = id === null
    input.value = ""
    input.click()
  }

  const addPhotos = async (files: File[]) => {
    if (!files.length) return
    setBusy(true)
    setMessage("")
    const places = target.current ? [target.current] : [...slots].sort((a, b) => Number(!!photos[a.id]) - Number(!!photos[b.id])).map((s) => s.id)
    const added: Photos = {}
    let failed = 0
    for (const file of files) {
      const id = places[Object.keys(added).length]
      if (!id) break
      try {
        added[id] = await readPhoto(file)
      } catch {
        failed++
      }
    }
    setPhotos((p) => ({ ...p, ...added }))
    // Sur une carte avec une vraie photo, le prenom d'exemple ne doit pas etre imprime.
    if (product === "cartes") {
      setNames((n) => Object.fromEntries(Object.entries(n).map(([id, name]) => [id, added[id as SlotId] && !photos[id as SlotId] && name === START_NAMES[id as SlotId] ? "" : name])) as Names)
    }
    const first = Object.keys(added)[0] as SlotId | undefined
    if (first) setActive((a) => ({ ...a, [product]: first }))
    const extra = files.length - Object.keys(added).length - failed
    if (failed) setMessage("Une photo ne s'ouvre pas ici. Essayez-la en JPG ou en PNG, ou envoyez-la directement sur WhatsApp.")
    else if (extra > 0) setMessage(`Ici on place ${places.length === 1 ? "une seule photo" : `${places.length} photos`}. Envoyez les autres sur WhatsApp.`)
    setBusy(false)
  }

  const savePreview = async () => {
    const source = mode === "3d" ? capture.current?.() : svgRef.current
    if (!source) return
    setBusy(true)
    setMessage("")
    try {
      const file = await previewFile(source, info.ink, info.onInk, `mahu-print-${product}.jpg`)
      if (navigator.canShare?.({ files: [file] }) && matchMedia("(pointer: coarse)").matches) {
        // Partage refuse par le telephone : on enregistre l'image. Annule : on ne fait rien.
        const done = await navigator.share({ files: [file] }).then(() => true, (e: Error) => e.name === "AbortError")
        if (done) return
      }
      const link = document.createElement("a")
      link.href = URL.createObjectURL(file)
      link.download = file.name
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
    } catch {
      setMessage("L'aperçu n'a pas pu être enregistré. Faites une capture d'écran.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      id="creer"
      className={styles.shop}
      style={{ "--ink": info.ink, "--on": info.onInk, "--from": PRINT_PRODUCTS[from].ink, "--at": FLOOD_FROM[product] } as CSSProperties}
    >
      <i key={`encre-${product}`} className={styles.flood} aria-hidden="true" />
      <div className={styles.head}>
        <h1 key={product} aria-label={HEADLINES[product]}>
          {HEADLINES[product].split(" ").map((word, i) => (
            <span key={i} aria-hidden="true"><span style={{ animationDelay: `${i * 55}ms` }}>{word}</span> </span>
          ))}
        </h1>
        <p>Mettez vos photos, tournez l&apos;objet avec le doigt, commandez. C&apos;est imprimé à Dakar.</p>
        <div className={styles.tabs} role="radiogroup" aria-label="Le produit">
          {ORDER.map((p) => {
            const { name, price } = PRINT_ITEMS[p === "mug" ? mug : p]
            return (
              <label key={p}>
                <input type="radio" name="produit" value={p} checked={product === p} onChange={() => choose(p)} />
                <span>{name}</span>
                <b>{prix(price)} <small>FCFA</small></b>
              </label>
            )
          })}
        </div>
      </div>

      <div className={styles.work}>
        <div className={styles.stage} data-mode={mode} onPointerDown={() => setTurned(true)}>
          {mode !== "3d" && (
            <Stage key={product} svgRef={svgRef} label={`Aperçu : ${label}`}>
              {product === "mug" && <MugStage photo={photos.mug} phrase={phrase} qr={qr} uid={uid} />}
              {product === "cartes" && <CartesStage photos={photos} names={names} active={slot.id} onPick={pick} />}
              {product === "dames" && <DamesStage photos={photos} names={names} onPick={pick} uid={uid} />}
            </Stage>
          )}
          {(mode === "load" || mode === "3d") && (
            <Keep2D onFail={fail}>
              <div className={styles.scene} role="img" aria-label={`Aperçu en 3D : ${label}`}>
                <PrintScene
                  product={product} photos={photos} names={names} phrase={phrase} qr={qr} active={slot.id} ink={info.ink}
                  font={font} still={still} onPick={pick} onReady={ready} capture={capture}
                />
              </div>
            </Keep2D>
          )}
          {mode === "3d" && !turned && <p className={styles.hint} aria-hidden="true">Touchez et faites tourner</p>}
        </div>

        <div className={styles.panel}>
          <input ref={fileRef} type="file" accept="image/*" hidden aria-label="Choisir des photos" onChange={(e) => addPhotos(Array.from(e.target.files ?? []))} />
          {product === "mug" && (
            <div className={styles.choice} role="radiogroup" aria-label="Le mug">
              {(["mug", "mugqr"] as const).map((m) => (
                <label key={m}>
                  <input type="radio" name="mug" value={m} checked={mug === m} onChange={() => chooseMug(m)} />
                  <span>{m === "mug" ? "Simple" : "Avec QR code"}</span>
                  <b>{prix(PRINT_ITEMS[m].price)}</b>
                </label>
              ))}
            </div>
          )}
          <div className={styles.panelTop}>
            <button type="button" className={styles.add} onClick={() => askPhotos(slots.length === 1 ? slot.id : null)} disabled={busy}>
              {busy ? "Un instant…" : slots.length === 1 ? "Mettre ma photo" : "Mettre mes photos"}
            </button>
            <button type="button" className={styles.link} onClick={savePreview} disabled={busy}>Garder l&apos;aperçu</button>
          </div>

          {slots.length > 1 && (
            <div className={styles.slots} style={{ gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))` }}>
              {slots.map((s) => (
                <button key={s.id} type="button" aria-pressed={slot.id === s.id} onClick={() => pick(s.id)}>
                  <svg viewBox="0 0 100 100" aria-hidden="true"><Portrait id={s.id} photo={photos[s.id]} w={100} h={100} /></svg>
                  {s.label}
                </button>
              ))}
            </div>
          )}

          <div className={styles.edit}>
            {slot.named ? (
              <div>
                <label htmlFor="prenom">{slot.ask}</label>
                <input id="prenom" type="text" maxLength={14} value={names[slot.id]} placeholder="Son prénom" autoComplete="off" onChange={(e) => setNames((n) => ({ ...n, [slot.id]: e.target.value }))} />
              </div>
            ) : product === "mug" ? (
              <div>
                <label htmlFor="phrase">La phrase sous la photo</label>
                <input id="phrase" type="text" maxLength={60} value={phrase} placeholder="Votre phrase" autoComplete="off" onChange={(e) => setPhrase(e.target.value)} />
              </div>
            ) : (
              <p className={styles.ask}>{slot.ask}</p>
            )}
            {slots.length > 1 && (
              <button type="button" className={styles.small} onClick={() => askPhotos(slot.id)} disabled={busy}>{photo ? "Changer la photo" : "Choisir sa photo"}</button>
            )}
          </div>


          {product === "mug" && qr && (
            <div className={styles.story}>
              <label htmlFor="histoire">Votre histoire, derrière le QR code</label>
              <textarea id="histoire" rows={3} maxLength={MAX_STORY} value={story} placeholder="Un souvenir, un merci, une longue lettre…" onChange={(e) => setStory(e.target.value)} />
              <p className={styles.note}>La personne scanne, elle lit, elle peut vous répondre. Vous changez le texte quand vous voulez. <a href={`/m/${PRINT_DEMO.code}`}>Voir un exemple</a></p>
              <fieldset className={styles.colors}>
                <legend>La couleur du QR code</legend>
                {QR_COLORS.map((c) => (
                  <label key={c.value} title={c.name}>
                    <input type="radio" name="couleur-qr" value={c.value} checked={qrColor === c.value} onChange={() => setQrColor(c.value)} aria-label={c.name} />
                    <i style={{ background: c.value }} />
                  </label>
                ))}
              </fieldset>
            </div>
          )}

          {photo && <Framing id={slot.id} photo={photo} onChange={(p) => setPhotos((all) => ({ ...all, [slot.id]: p }))} />}
          {photo?.small && <p className={styles.warn}>Cette photo est petite, l&apos;impression peut être floue. Si vous avez l&apos;originale, envoyez-la sur WhatsApp.</p>}
          <p className={styles.note} role="status">{message || "Vos photos restent dans votre téléphone. Nous les recevons seulement quand vous nous les envoyez."}</p>
        </div>
      </div>

      <div className={styles.ticket}>
        <h2>Votre commande</h2>
        <ul>
          {ITEMS.map((i) => {
            const { name, price } = PRINT_ITEMS[i]
            return (
              <li key={i} data-on={qty[i] > 0}>
                <span>{name} <small>{prix(price)}</small></span>
                <div className={styles.step}>
                  <button type="button" aria-label={`Enlever un ${name.toLowerCase()}`} disabled={!qty[i]} onClick={() => changeQty(i, -1)}>−</button>
                  <output aria-label={`Quantité : ${name.toLowerCase()}`}>{qty[i]}</output>
                  <button type="button" aria-label={`Ajouter un ${name.toLowerCase()}`} disabled={qty[i] >= MAX_QTY} onClick={() => changeQty(i, 1)}>+</button>
                </div>
                <b>{prix(qty[i] * price)}</b>
              </li>
            )
          })}
        </ul>
        <p className={styles.after}>Le message s&apos;écrit tout seul. Envoyez-le, puis envoyez vos photos dans la même discussion. Nous confirmons ensemble le délai et la livraison.</p>
      </div>
      <div className={styles.pay}>
        <p className={styles.total}><span>Total</span><b>{prix(total)} FCFA</b></p>
        {total > 0 ? (
          <a className={styles.order} href={printWaLink(orderText(qty, photos, names, phrase, story, qrColor))} target="_blank" rel="noopener noreferrer">Commander sur WhatsApp</a>
        ) : (
          <span className={styles.order} aria-disabled="true">Ajoutez un produit</span>
        )}
      </div>
    </section>
  )
}
