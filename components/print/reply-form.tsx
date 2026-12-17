"use client"

import { useState } from "react"
import { letterFont } from "@/components/print/fonts"
import { PRINT_LIMITS, printFetch } from "@/lib/print"
import styles from "./message.module.css"

export function ReplyForm({ code, to, demo }: { code: string; to: string; demo: boolean }) {
  const [texte, setTexte] = useState("")
  const [nom, setNom] = useState("")
  const [site, setSite] = useState("") // champ piege, invisible : seuls les robots le remplissent
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState("")

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!texte.trim()) {
      setError("Écrivez un petit mot avant d'envoyer.")
      return
    }
    setBusy(true)
    setError("")
    try {
      if (!demo) await printFetch(`${code}/replies`, { method: "POST", body: { nom, texte, site } })
      setSent(true)
      setTexte("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Votre réponse n'est pas partie. Réessayez.")
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <section className={styles.card} role="status">
        <h2 className={`${styles.h2} ${letterFont.className}`}>Votre réponse est partie</h2>
        <p className={styles.note}>
          {demo ? "Ceci est un exemple : rien n'a été enregistré." : `${to || "La personne qui vous offre ce cadeau"} pourra la lire.`}
        </p>
        <button type="button" className={`${styles.button} mt-5`} onClick={() => setSent(false)}>Écrire un autre mot</button>
      </section>
    )
  }

  return (
    <form className={styles.card} onSubmit={submit}>
      <h2 className={`${styles.h2} ${letterFont.className}`}>Répondre</h2>
      <p className={styles.note}>
        {to ? `Votre mot est envoyé à ${to}.` : "Votre mot est envoyé à la personne qui vous offre ce cadeau."} Il reste privé, sauf si
        cette personne choisit de l&apos;afficher sur cette page.
      </p>
      <label className={styles.field}>
        Votre mot
        <textarea
          className={`${styles.lined} ${letterFont.className}`}
          value={texte}
          maxLength={PRINT_LIMITS.reponse}
          onChange={(e) => setTexte(e.target.value)}
          rows={5}
        />
      </label>
      <label className={styles.field}>
        Votre prénom (facultatif)
        <input
          className={`${styles.input} ${letterFont.className}`}
          value={nom}
          maxLength={PRINT_LIMITS.nomReponse}
          autoComplete="given-name"
          onChange={(e) => setNom(e.target.value)}
        />
      </label>
      <div className={styles.trap} aria-hidden="true">
        <label>
          Ne pas remplir
          <input tabIndex={-1} autoComplete="off" value={site} onChange={(e) => setSite(e.target.value)} />
        </label>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button type="submit" className={`${styles.button} mt-6`} disabled={busy}>{busy ? "Envoi…" : "Envoyer ma réponse"}</button>
    </form>
  )
}
