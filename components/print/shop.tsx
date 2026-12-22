"use client"

import dynamic from "next/dynamic"
import { Component, useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { ORDER_EVENT, PRINT_ITEMS, PRINT_PRODUCTS, PRINT_DEMO, QR_COLORS, prix, printWaLink, type PrintItem, type PrintOrderDraft, type PrintProduct } from "@/lib/print"
import { placePhoto, previewFile, readPhoto, type Photo } from "./photo"
import {
  CAMPS, CartesStage, DamesStage, LUDO_CAMPS, LudoStage, MugStage, Portrait, Stage, TABLEAU_TITLE, TableauStage, pionPhoto, pionSlots,
  type BaseSlot, type CampId, type Names, type Photos, type SlotId, type TableauKind,
} from "./stages"
import styles from "./shop.module.css"

interface Slot {
  id: SlotId
  label: string
  ask: string
  named: boolean
  /** Longueur maximale du texte (prenom ou texte du tableau). */
  max?: number
  /** Pour la photo d'un pion : son camp. */
  parent?: CampId
}

const SLOTS: Record<PrintProduct, Slot[]> = {
  tableau: [{ id: "tableau", label: "La photo", ask: "Le texte du tableau", named: true, max: 28 }],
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
  ludo: LUDO_CAMPS.map(({ id, ask }) => ({ id, label: CAMPS[id].label, ask, named: true })),
}
/** Deux tableaux, un pour chacun : une photo et un prenom par tableau. */
const DUO_SLOTS: Slot[] = [
  { id: "tableau", label: "Tableau 1", ask: "Le prénom sur le tableau 1", named: true, max: 24 },
  { id: "tableau2", label: "Tableau 2", ask: "Le prénom sur le tableau 2", named: true, max: 24 },
]
const slotsOf = (p: PrintProduct, item: PrintItem) => (p === "tableau" && item === "duo" ? DUO_SLOTS : SLOTS[p])
const CAMP_IDS: SlotId[] = ["camp1", "camp2", "rouge", "vert", "jaune", "bleu"]
const campOf = (id: SlotId): CampId | null => {
  const base = id.split(":")[0] as SlotId
  return CAMP_IDS.includes(base) ? (base as CampId) : null
}
/** Le choix en cours : une case de la liste, ou la photo d'un pion d'un de ses camps. */
function findSlot(slots: Slot[], id: SlotId): Slot {
  const direct = slots.find((s) => s.id === id)
  if (direct) return direct
  const camp = campOf(id)
  const k = camp ? pionSlots(camp).indexOf(id) : -1
  if (camp && k > 0 && slots.some((s) => s.id === camp)) return { id, label: `Pion ${k + 1}`, ask: `La photo du pion ${k + 1}`, named: false, parent: camp }
  return slots[0]
}

const TABS: Record<PrintProduct, string> = { tableau: "Tableau QR", mug: "Mug", cartes: "Jeu de cartes", dames: "Jeu de dames", ludo: "Ludo" }
const HEADLINES: Partial<Record<PrintItem, string>> = {
  amour: "Un tableau pour vous écrire",
  duo: "Un tableau chacun, une seule conversation",
  union: "Toute la famille s'écrit sur le tableau",
  mug: "Votre photo sur le mug du matin",
  mugqr: "Votre photo sur le mug du matin",
  cartes: "Papa est le roi, maman est la dame",
  cartesqr: "Papa est le roi, maman est la dame",
  dames: "Les parents contre les enfants",
  ludo: "Chaque pion porte un visage",
}
const ORDER: PrintProduct[] = ["tableau", "mug", "cartes", "dames", "ludo"]
const ITEMS: PrintItem[] = ["amour", "duo", "union", "mug", "mugqr", "cartes", "cartesqr", "dames", "ludo"]
const VARIANTS: Record<PrintProduct, PrintItem[]> = { tableau: ["amour", "duo", "union"], mug: ["mug", "mugqr"], cartes: ["cartes", "cartesqr"], dames: ["dames"], ludo: ["ludo"] }
const VARIANT_LABEL: Partial<Record<PrintItem, string>> = { amour: "D'amour", duo: "Un pour chacun", union: "D'union", mug: "Simple", mugqr: "Avec QR code", cartes: "Simple", cartesqr: "Avec QR code" }
/** Les objets avec un QR code (une lettre derriere, et pour les tableaux, la conversation Yes ABMCY). */
const QR_ITEMS: PrintItem[] = ["amour", "duo", "union", "mugqr", "cartesqr"]
const NONE = Object.fromEntries(ITEMS.map((i) => [i, 0])) as Record<PrintItem, number>
const MAX_STORY = 500
const START_NAMES: Names = {
  tableau: "", tableau2: "", mug: "", roi: "Papa", dame: "Maman", valet: "Moussa", joker: "Awa",
  camp1: "Parents", camp2: "Enfants", damier: "", rouge: "Papa", vert: "Maman", jaune: "Moussa", bleu: "Awa",
}
const MAX_QTY = 99
const FLOOD_FROM: Record<PrintProduct, string> = { tableau: "8%", mug: "18%", cartes: "28%", dames: "38%", ludo: "48%" }
const STORY_LABEL: Partial<Record<PrintProduct, string>> = {
  tableau: "Votre premier mot, derrière le QR code",
  mug: "Votre histoire, derrière le QR code",
  cartes: "Votre mot, derrière le QR code",
}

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

const priceText = (n: number | null) => (n === null ? "Sur devis" : prix(n))

function orderText(qty: Record<PrintItem, number>, photos: Photos, names: Names, phrase: string, story: string, qrColor: string) {
  const lines = ["Bonjour MAHU Émotion+, je voudrais commander :"]
  for (const item of ITEMS) {
    if (!qty[item]) continue
    const { name, price, product: p } = PRINT_ITEMS[item]
    lines.push(`\n• ${qty[item]} × ${name} : ${price === null ? "prix à me donner" : `${prix(qty[item] * price)} FCFA`}`)
    if (p === "tableau") {
      const texts = (item === "duo" ? (["tableau", "tableau2"] as const) : (["tableau"] as const)).map((id) => names[id].trim())
      if (item === "duo" && texts.some(Boolean)) lines.push(`   Tableau 1 : ${texts[0] || "?"}, tableau 2 : ${texts[1] || "?"}`)
      else if (texts[0]) lines.push(`   Texte : « ${texts[0]} »`)
      lines.push("   Pour la conversation Yes ABMCY, je vous envoie le prénom et l'e-mail de chaque personne.")
    } else if (p === "mug") {
      if (phrase.trim()) lines.push(`   Phrase : « ${phrase.trim()} »`)
    } else {
      // Les prenoms d'exemple ne partent que si le visiteur a personnalise le jeu.
      const chosen = SLOTS[p].filter((s) => s.named && names[s.id as BaseSlot].trim() && (photos[s.id] || names[s.id as BaseSlot] !== START_NAMES[s.id as BaseSlot]))
      if (chosen.length) lines.push(`   ${chosen.map((s) => `${s.label} : ${names[s.id as BaseSlot].trim()}`).join(", ")}`)
      const camps = SLOTS[p].map((s) => campOf(s.id)).filter((c): c is CampId => !!c)
      if (camps.some((c) => pionSlots(c).slice(1).some((id) => photos[id]))) lines.push("   Des photos différentes selon les pions")
    }
  }
  if (QR_ITEMS.some((i) => qty[i])) {
    lines.push(`\nCouleur du QR code : ${QR_COLORS.find((c) => c.value === qrColor)?.name.toLowerCase()}`)
    lines.push(story.trim() ? `Mon mot derrière le QR code : « ${story.trim()} »` : "J'envoie mon mot pour le QR code après")
  }
  const total = totalOf(qty)
  const quoted = ITEMS.some((i) => qty[i] && PRINT_ITEMS[i].price === null)
  lines.push(quoted ? `\nTotal : ${total ? `${prix(total)} FCFA, plus ` : ""}le prix des objets sur devis` : `\nTotal : ${prix(total)} FCFA`, "\nJe vous envoie mes photos ici.")
  return lines.join("\n")
}

/** Envoie le panier au formulaire de commande de la page, puis y descend. */
function orderOnline(qty: Record<PrintItem, number>, text: string) {
  const details = text.split("\n").slice(1).filter((l) => l.trim() && !l.startsWith("Total") && !l.startsWith("\nTotal") && !l.includes("Je vous envoie mes photos")).map((l) => l.trim()).join("\n")
  const draft: PrintOrderDraft = { lignes: ITEMS.filter((i) => qty[i] > 0).map((i) => ({ article: i, quantite: qty[i] })), details }
  window.dispatchEvent(new CustomEvent(ORDER_EVENT, { detail: draft }))
  document.getElementById("commander")?.scrollIntoView({ behavior: "smooth", block: "start" })
}

const totalOf = (qty: Record<PrintItem, number>) => ITEMS.reduce((sum, i) => sum + qty[i] * (PRINT_ITEMS[i].price ?? 0), 0)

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
  const [product, setProduct] = useState<PrintProduct>("tableau")
  const [active, setActive] = useState<Record<PrintProduct, SlotId>>({ tableau: "tableau", mug: "mug", cartes: "dame", dames: "camp1", ludo: "rouge" })
  const [photos, setPhotos] = useState<Photos>({})
  const [names, setNames] = useState<Names>(START_NAMES)
  const [phrase, setPhrase] = useState("Le café de la famille")
  const [items, setItems] = useState<Record<PrintProduct, PrintItem>>({ tableau: "amour", mug: "mug", cartes: "cartes", dames: "dames", ludo: "ludo" })
  const [qrColor, setQrColor] = useState(QR_COLORS[0].value)
  const [story, setStory] = useState("")
  const [qty, setQty] = useState<Record<PrintItem, number>>({ ...NONE, amour: 1 })
  // Tant que personne n'a touche aux quantites, la commande suit le produit regarde.
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  // Encre precedente : la nouvelle l'inonde depuis le bouton touche.
  const [from, setFrom] = useState<PrintProduct>("tableau")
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

  const item = items[product]
  const slots = slotsOf(product, item)
  const slot = findSlot(slots, active[product])
  const camp = campOf(slot.id)
  const photo = photos[slot.id]
  const info = PRINT_PRODUCTS[product]
  const label = PRINT_ITEMS[item].name.toLowerCase()
  const hasQr = QR_ITEMS.includes(item)
  const total = totalOf(qty)
  const quoted = ITEMS.some((i) => qty[i] && PRINT_ITEMS[i].price === null)
  const count = ITEMS.reduce((n, i) => n + qty[i], 0)
  const shown = ITEMS.filter((i) => qty[i] > 0 || PRINT_ITEMS[i].product === product)

  const choose = (p: PrintProduct) => {
    if (p !== product) setFrom(product)
    setProduct(p)
    setMessage("")
    if (!touched) setQty({ ...NONE, [items[p]]: 1 })
  }
  // Changer de variante change la ligne de commande, sauf si les deux y sont deja.
  const chooseVariant = (v: PrintItem) => {
    const old = items[product]
    if (v === old) return
    setItems((it) => ({ ...it, [product]: v }))
    setQty((q) => (q[old] && !q[v] ? { ...q, [old]: 0, [v]: q[old] } : q))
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
    setItems((it) => ({ ...it, [PRINT_ITEMS[i].product]: i }))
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
      setNames((n) => Object.fromEntries(Object.entries(n).map(([id, name]) => [id, added[id as SlotId] && !photos[id as SlotId] && name === START_NAMES[id as BaseSlot] ? "" : name])) as Names)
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
      const file = await previewFile(source, info.ink, info.onInk, `mahu-emotion-${product}.jpg`)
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
        <h2 key={item} aria-label={HEADLINES[item]}>
          {(HEADLINES[item] ?? "").split(" ").map((word, i) => (
            <span key={i} aria-hidden="true"><span style={{ animationDelay: `${i * 55}ms` }}>{word}</span> </span>
          ))}
        </h2>
        <p>Mettez vos photos, tournez l&apos;objet avec le doigt, commandez. C&apos;est imprimé à Dakar.</p>
        <div className={styles.tabs} role="radiogroup" aria-label="Le produit">
          {ORDER.map((p) => {
            const { price } = PRINT_ITEMS[items[p]]
            return (
              <label key={p}>
                <input type="radio" name="produit" value={p} checked={product === p} onChange={() => choose(p)} />
                <span>{TABS[p]}</span>
                {price === null ? <b><small>Sur devis</small></b> : <b>{prix(price)} <small>FCFA</small></b>}
              </label>
            )
          })}
        </div>
      </div>

      <div className={styles.work}>
        <div className={styles.stage} data-mode={mode} onPointerDown={() => setTurned(true)}>
          {mode !== "3d" && (
            <Stage key={product} svgRef={svgRef} label={`Aperçu : ${label}`}>
              {product === "tableau" && <TableauStage kind={item as TableauKind} photos={photos} names={names} active={slot.id} onPick={pick} qr={qrColor} uid={uid} />}
              {product === "mug" && <MugStage photo={photos.mug} phrase={phrase} qr={item === "mugqr" ? qrColor : null} uid={uid} />}
              {product === "cartes" && <CartesStage photos={photos} names={names} active={slot.id} onPick={pick} qr={item === "cartesqr" ? qrColor : null} />}
              {product === "dames" && <DamesStage photos={photos} names={names} onPick={pick} uid={uid} />}
              {product === "ludo" && <LudoStage photos={photos} names={names} active={slot.id} onPick={pick} uid={uid} />}
            </Stage>
          )}
          {(mode === "load" || mode === "3d") && (
            <Keep2D onFail={fail}>
              <div className={styles.scene} role="img" aria-label={`Aperçu en 3D : ${label}`}>
                <PrintScene
                  product={product} photos={photos} names={names} phrase={phrase} items={items} qrColor={qrColor} active={slot.id} ink={info.ink}
                  font={font} still={still} onPick={pick} onReady={ready} capture={capture}
                />
              </div>
            </Keep2D>
          )}
          {mode === "3d" && !turned && <p className={styles.hint} aria-hidden="true">Touchez et faites tourner</p>}
        </div>

        <div className={styles.panel}>
          <input ref={fileRef} type="file" accept="image/*" hidden aria-label="Choisir des photos" onChange={(e) => addPhotos(Array.from(e.target.files ?? []))} />
          {VARIANTS[product].length > 1 && (
            <div className={styles.choice} role="radiogroup" aria-label={`Le modèle : ${TABS[product].toLowerCase()}`} style={{ gridTemplateColumns: `repeat(${VARIANTS[product].length}, minmax(0, 1fr))` }}>
              {VARIANTS[product].map((v) => {
                const { price } = PRINT_ITEMS[v]
                return (
                  <label key={v}>
                    <input type="radio" name={`modele-${product}`} value={v} checked={item === v} onChange={() => chooseVariant(v)} />
                    <span>{VARIANT_LABEL[v]}</span>
                    {price !== null && <b>{prix(price)}</b>}
                  </label>
                )
              })}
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
                <button key={s.id} type="button" aria-pressed={slot.id === s.id || slot.parent === s.id} onClick={() => pick(s.id)}>
                  <svg viewBox="0 0 100 100" aria-hidden="true"><Portrait id={s.id} photo={photos[s.id]} w={100} h={100} /></svg>
                  {s.label}
                </button>
              ))}
            </div>
          )}

          {camp && (
            <div className={styles.pions}>
              <p>{product === "ludo" ? `Chaque pion des ${CAMPS[camp].label.toLowerCase()} peut avoir sa photo.` : `Une photo pour tous les pions des ${CAMPS[camp].label.toLowerCase()}, ou jusqu'à 4 : les pions se les partagent.`}</p>
              <div className={styles.slots} style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
                {pionSlots(camp).map((id, k) => (
                  <button key={id} type="button" aria-pressed={slot.id === id} data-shared={k > 0 && !photos[id]} onClick={() => pick(id)}>
                    <svg viewBox="0 0 100 100" aria-hidden="true"><Portrait id={camp} photo={pionPhoto(photos, camp, k)} w={100} h={100} /></svg>
                    Pion {k + 1}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className={styles.edit}>
            {slot.named ? (
              <div>
                <label htmlFor="prenom">{slot.ask}</label>
                <input
                  id="prenom" type="text" maxLength={slot.max ?? 14} value={names[slot.id as BaseSlot]} autoComplete="off"
                  placeholder={product === "tableau" ? TABLEAU_TITLE[item as TableauKind][slot.id === "tableau2" ? 1 : 0] : "Son prénom"}
                  onChange={(e) => setNames((n) => ({ ...n, [slot.id]: e.target.value }))}
                />
              </div>
            ) : product === "mug" ? (
              <div>
                <label htmlFor="phrase">La phrase sous la photo</label>
                <input id="phrase" type="text" maxLength={60} value={phrase} placeholder="Votre phrase" autoComplete="off" onChange={(e) => setPhrase(e.target.value)} />
              </div>
            ) : (
              <p className={styles.ask}>{slot.ask}</p>
            )}
            {(slots.length > 1 || slot.parent) && (
              <button type="button" className={styles.small} onClick={() => askPhotos(slot.id)} disabled={busy}>{photo ? "Changer la photo" : "Choisir sa photo"}</button>
            )}
            {slot.parent && photo && (
              <button type="button" className={styles.small} onClick={() => setPhotos((all) => ({ ...all, [slot.id]: undefined }))}>Reprendre la photo du camp</button>
            )}
          </div>

          {hasQr && (
            <div className={styles.story}>
              <label htmlFor="histoire">{STORY_LABEL[product]}</label>
              <textarea id="histoire" rows={3} maxLength={MAX_STORY} value={story} placeholder="Un souvenir, un merci, une longue lettre…" onChange={(e) => setStory(e.target.value)} />
              {product === "tableau" ? (
                <p className={styles.note}>
                  On scanne le QR code : votre mot s&apos;ouvre, puis la conversation privée du tableau dans Yes ABMCY.
                  {item === "duo" ? " Les deux tableaux ouvrent la même conversation." : ""} Seules les personnes du tableau y entrent, chacune avec son adresse e-mail.
                </p>
              ) : (
                <p className={styles.note}>La personne scanne, elle lit, elle peut vous répondre. Vous changez le texte quand vous voulez. <a href={`/m/${PRINT_DEMO.code}`}>Voir un exemple</a></p>
              )}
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
          {shown.map((i) => {
            const { name, price } = PRINT_ITEMS[i]
            return (
              <li key={i} data-on={qty[i] > 0}>
                <span>{name} <small>{priceText(price)}</small></span>
                <div className={styles.step}>
                  <button type="button" aria-label={`Enlever un ${name.toLowerCase()}`} disabled={!qty[i]} onClick={() => changeQty(i, -1)}>−</button>
                  <output aria-label={`Quantité : ${name.toLowerCase()}`}>{qty[i]}</output>
                  <button type="button" aria-label={`Ajouter un ${name.toLowerCase()}`} disabled={qty[i] >= MAX_QTY} onClick={() => changeQty(i, 1)}>+</button>
                </div>
                <b>{price === null ? (qty[i] ? "devis" : "0") : prix(qty[i] * price)}</b>
              </li>
            )
          })}
        </ul>
        <p className={styles.after}>Le message s&apos;écrit tout seul. Envoyez-le, puis envoyez vos photos dans la même discussion. Nous confirmons ensemble le délai et la livraison.</p>
      </div>
      <div className={styles.pay}>
        <p className={styles.total}><span>Total</span><b>{quoted ? (total ? `${prix(total)} FCFA + devis` : "Sur devis") : `${prix(total)} FCFA`}</b></p>
        {count > 0 ? (
          <div className={styles.orderWays}>
            <a className={styles.waLink} href={printWaLink(orderText(qty, photos, names, phrase, story, qrColor))} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            <button type="button" className={styles.order} onClick={() => orderOnline(qty, orderText(qty, photos, names, phrase, story, qrColor))}>Commander</button>
          </div>
        ) : (
          <span className={styles.order} aria-disabled="true">Ajoutez un produit</span>
        )}
      </div>
    </section>
  )
}
