"use client"

import { useEffect, useRef, useState } from "react"
import {
  EMOTION_NAME, ORDER_EVENT, PRINT_ITEMS, prix, printFetch, printWaLink,
  type PrintItem, type PrintOrderDraft, type PrintOrderResult,
} from "@/lib/print"
import styles from "./emotion.module.css"

// Commande en ligne : le panier (rempli a la main ou par la boutique), le nom
// et le numero. Les photos ne passent pas par le site : le client les envoie
// sur WhatsApp avec le numero de commande.

const ITEMS = Object.keys(PRINT_ITEMS) as PrintItem[]
const PICTURES: Record<PrintItem, string> = {
  amour: "/emotion/tableau-couple.jpg",
  duo: "/emotion/tableau-anniversaire.jpg",
  union: "/emotion/tableau-famille.jpg",
  mug: "/emotion/mug-photo.jpg",
  mugqr: "/emotion/mug-photo.jpg",
  cartes: "/emotion/jeu-cartes.jpg",
  cartesqr: "/emotion/jeu-cartes.jpg",
  dames: "/emotion/jeu-dames.jpg",
  ludo: "/emotion/jeu-ludo.jpg",
}
const MAX = 50
const EMPTY = Object.fromEntries(ITEMS.map((i) => [i, 0])) as Record<PrintItem, number>

export function OrderForm() {
  const [qty, setQty] = useState(EMPTY)
  const [nom, setNom] = useState("")
  const [telephone, setTelephone] = useState("")
  const [ville, setVille] = useState("")
  const [date, setDate] = useState("")
  const [message, setMessage] = useState("")
  const [site, setSite] = useState("") // champ piege, invisible
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState<PrintOrderResult | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  // La boutique envoie son panier ici (bouton « Commander »).
  useEffect(() => {
    const take = (e: Event) => {
      const draft = (e as CustomEvent<PrintOrderDraft>).detail
      if (!draft?.lignes?.length) return
      const next = { ...EMPTY }
      for (const l of draft.lignes) if (l.article in next) next[l.article] = Math.min(MAX, Math.max(0, l.quantite))
      setQty(next)
      if (draft.details) setMessage(draft.details.slice(0, 1500))
      setDone(null)
      setError("")
      window.setTimeout(() => nameRef.current?.focus({ preventScroll: true }), 600)
    }
    window.addEventListener(ORDER_EVENT, take)
    return () => window.removeEventListener(ORDER_EVENT, take)
  }, [])

  const chosen = ITEMS.filter((i) => qty[i] > 0)
  const total = chosen.reduce((s, i) => s + qty[i] * (PRINT_ITEMS[i].price ?? 0), 0)
  const quoted = chosen.some((i) => PRINT_ITEMS[i].price === null)
  const change = (i: PrintItem, d: number) => setQty((q) => ({ ...q, [i]: Math.min(MAX, Math.max(0, q[i] + d)) }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!chosen.length) return setError("Choisissez au moins un article.")
    if (!nom.trim()) return setError("Écrivez votre nom.")
    if ((telephone.match(/\d/g) || []).length < 8) return setError("Écrivez votre numéro WhatsApp, avec l'indicatif si vous n'êtes pas au Sénégal.")
    setBusy(true)
    setError("")
    try {
      const res = await printFetch<PrintOrderResult>("orders", {
        method: "POST",
        body: { lignes: chosen.map((article) => ({ article, quantite: qty[article] })), nom, telephone, ville, date, message, site },
      })
      setDone(res)
      document.getElementById("commander")?.scrollIntoView({ behavior: "smooth", block: "start" })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Votre commande n'est pas partie. Réessayez.")
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    const wa = printWaLink(`Bonjour ${EMOTION_NAME}, voici les photos de ma commande ${done.numero}.`)
    return (
      <div className={styles.done} role="status">
        <p className={styles.kicker}>Commande reçue</p>
        <h3>Merci{nom.trim() ? ` ${nom.trim().split(/\s+/)[0]}` : ""} ! Votre numéro : <b>{done.numero}</b></h3>
        <p>
          {done.devis
            ? `Total des objets à prix fixe : ${prix(done.total)} FCFA. Nous vous donnons le prix des autres objets en vous appelant.`
            : `Total : ${prix(done.total)} FCFA.`}{" "}
          Nous vous appelons pour confirmer le délai et la livraison. Rien n&apos;est payé en ligne.
        </p>
        <ol>
          <li>Ouvrez WhatsApp avec le bouton ci-dessous.</li>
          <li>Envoyez vos photos en qualité HD, avec le numéro {done.numero}.</li>
        </ol>
        <div className={styles.doneActions}>
          <a className={styles.cta} href={wa} target="_blank" rel="noopener noreferrer">Envoyer mes photos sur WhatsApp</a>
          <button type="button" className={styles.ghost} onClick={() => { setDone(null); setQty(EMPTY); setMessage("") }}>Nouvelle commande</button>
        </div>
      </div>
    )
  }

  return (
    <form className={styles.orderForm} onSubmit={submit} noValidate>
      <fieldset className={styles.basket}>
        <legend>1. Vos objets</legend>
        <ul>
          {ITEMS.map((i) => {
            const { name, price } = PRINT_ITEMS[i]
            return (
              <li key={i} data-on={qty[i] > 0}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={PICTURES[i]} alt="" width="72" height="72" loading="lazy" />
                <span>{name}<small>{price === null ? "Sur devis" : `${prix(price)} FCFA`}</small></span>
                <div className={styles.stepper}>
                  <button type="button" aria-label={`Enlever : ${name}`} disabled={!qty[i]} onClick={() => change(i, -1)}>−</button>
                  <output aria-label={`Quantité : ${name}`}>{qty[i]}</output>
                  <button type="button" aria-label={`Ajouter : ${name}`} disabled={qty[i] >= MAX} onClick={() => change(i, 1)}>+</button>
                </div>
              </li>
            )
          })}
        </ul>
      </fieldset>

      <fieldset className={styles.who}>
        <legend>2. Vous</legend>
        <label>Votre nom<input ref={nameRef} value={nom} onChange={(e) => setNom(e.target.value)} maxLength={80} autoComplete="name" required /></label>
        <label>Numéro WhatsApp<input value={telephone} onChange={(e) => setTelephone(e.target.value)} maxLength={24} inputMode="tel" autoComplete="tel" placeholder="77 000 00 00" required /></label>
        <label>Quartier ou ville<input value={ville} onChange={(e) => setVille(e.target.value)} maxLength={80} autoComplete="address-level2" placeholder="Mermoz, Dakar" /></label>
        <label>Pour quand ?<input value={date} onChange={(e) => setDate(e.target.value)} maxLength={60} placeholder="Avant le 31 décembre" /></label>
        <label className={styles.wideField}>
          Textes, prénoms, occasion
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1500} rows={4} placeholder="Le texte du tableau, les prénoms sur les cartes, l'anniversaire de qui…" />
        </label>
        <div className={styles.trap} aria-hidden="true">
          <label>Site<input value={site} onChange={(e) => setSite(e.target.value)} tabIndex={-1} autoComplete="off" /></label>
        </div>
      </fieldset>

      <div className={styles.sum}>
        <p>
          <span>Total</span>
          <b>{!chosen.length ? "0 FCFA" : quoted ? (total ? `${prix(total)} FCFA + devis` : "Sur devis") : `${prix(total)} FCFA`}</b>
        </p>
        <button type="submit" className={styles.cta} disabled={busy}>{busy ? "Envoi…" : "Envoyer ma commande"}</button>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <p className={styles.small}>Rien n&apos;est payé en ligne. Nous vous appelons pour confirmer le prix, le délai et la livraison. Vos photos, vous nous les envoyez ensuite sur WhatsApp.</p>
    </form>
  )
}
