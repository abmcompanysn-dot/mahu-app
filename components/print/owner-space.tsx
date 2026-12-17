"use client"

import { useCallback, useEffect, useState } from "react"
import { MotsEditor } from "@/components/print/mots-editor"
import { letterFont } from "@/components/print/fonts"
import { PrintError, printColor, printDate, printFetch, type PrintMot, type PrintOwnerPage, type PrintReply } from "@/lib/print"
import styles from "./message.module.css"

const INPUT = "mt-1.5 block h-11 w-full rounded-md border border-[var(--line)] bg-white px-3 text-base font-normal text-[var(--ink)]"
const MOTS_CLASSES = {
  input: INPUT,
  textarea: "mt-1.5 block w-full rounded-md border border-[var(--line)] bg-white px-3 py-2.5 text-base font-normal leading-relaxed text-[var(--ink)]",
  icon: "grid h-11 w-10 shrink-0 place-items-center rounded-md text-[var(--soft)] hover:text-[var(--ink)] disabled:opacity-30",
  add: "inline-flex h-11 items-center gap-2 rounded-full border border-[var(--line)] bg-white px-5 text-sm font-semibold",
  item: "border-t border-[var(--line)] pt-4",
}
const SMALL = "inline-flex h-10 items-center rounded-full border border-[var(--line)] bg-white px-4 text-sm font-semibold disabled:opacity-50"

type Draft = { pour: string; de: string; titre: string; mots: PrintMot[]; reponsesOuvertes: boolean; enPause: boolean }

const toDraft = (p: PrintOwnerPage): Draft => ({
  pour: p.pour, de: p.de, titre: p.titre, reponsesOuvertes: p.reponsesOuvertes, enPause: p.statut === "pause",
  mots: p.mots?.length ? p.mots.map(({ titre, texte }) => ({ titre, texte })) : [{ titre: "", texte: "" }],
})

// Espace de la personne qui offre : ouvert avec le code secret donne par MAHU.
// Le jeton (2 h) reste dans l'onglet, il disparait quand on le ferme.
export function OwnerSpace({ code }: { code: string }) {
  const storageKey = `mahu_print_${code}`
  const [token, setToken] = useState("")
  const [page, setPage] = useState<PrintOwnerPage | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [secret, setSecret] = useState("")
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const close = useCallback((text?: string) => {
    sessionStorage.removeItem(storageKey)
    setToken("")
    setPage(null)
    // Session expiree : le texte en cours est garde, il revient apres le code secret.
    if (!text) setDraft(null)
    setMessage(text ? { ok: false, text } : null)
  }, [storageKey])

  const fail = useCallback((err: unknown) => {
    const text = err instanceof Error ? err.message : "Une erreur est survenue. Réessayez."
    if (err instanceof PrintError && err.status === 401) close(text)
    else setMessage({ ok: false, text })
  }, [close])

  const load = useCallback(async (t: string) => {
    const data = await printFetch<PrintOwnerPage>(`${code}/owner`, { token: t })
    setToken(t)
    setPage(data)
    setDraft((d) => d ?? toDraft(data))
    // Les reponses affichees ici sont lues : la pastille « Nouveau » reste pour cette visite.
    data.reponses.filter((r) => !r.lue).forEach((r) => {
      printFetch(`${code}/replies/${r.id}`, { method: "PATCH", token: t, body: { lue: true } }).catch(() => {})
    })
  }, [code])

  useEffect(() => {
    const saved = sessionStorage.getItem(storageKey)
    if (!saved) {
      setReady(true)
      return
    }
    load(saved).catch(fail).finally(() => setReady(true))
  }, [storageKey, load, fail])

  const login = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const { token: t } = await printFetch<{ token: string }>(`${code}/session`, { method: "POST", body: { secret } })
      sessionStorage.setItem(storageKey, t)
      await load(t)
      setSecret("")
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Réessayez." })
    } finally {
      setBusy(false)
    }
  }

  const save = async (extra: { retirerPhoto?: boolean } = {}) => {
    if (!draft) return
    setBusy(true)
    setMessage(null)
    try {
      const data = await printFetch<PrintOwnerPage>(`${code}/owner`, { method: "PATCH", token, body: { ...draft, ...extra } })
      setPage(data)
      setDraft(toDraft(data))
      setMessage({ ok: true, text: data.statut === "pause" ? "Enregistré. La page est en pause." : "Enregistré. La page est à jour." })
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  const changeReply = async (reply: PrintReply, action: "publier" | "retirer" | "supprimer") => {
    if (action === "supprimer" && !window.confirm("Supprimer cette réponse ? Elle sera perdue.")) return
    try {
      const path = `${code}/replies/${reply.id}`
      if (action === "supprimer") await printFetch(path, { method: "DELETE", token })
      else await printFetch(path, { method: "PATCH", token, body: { publiee: action === "publier" } })
      setPage((p) => p && {
        ...p,
        reponses: action === "supprimer"
          ? p.reponses.filter((r) => r.id !== reply.id)
          : p.reponses.map((r) => (r.id === reply.id ? { ...r, publiee: action === "publier" } : r)),
      })
    } catch (err) {
      fail(err)
    }
  }

  const style = { "--c": printColor(page?.couleurTheme) } as React.CSSProperties

  if (!page || !draft) {
    return (
      <main className={styles.page} style={style}>
        <div className={styles.col}>
          <form className={styles.letter} onSubmit={login}>
            <h1 className={`${styles.title} ${letterFont.className}`}>Votre espace</h1>
            <p className={styles.note}>
              Pour lire les réponses et changer le texte, entrez le code secret que MAHU vous a donné à la commande. Ne le donnez à personne.
            </p>
            <label className={styles.field}>
              Code secret
              <input
                className={`${INPUT} uppercase tracking-[0.18em]`}
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder="XXXXX-XXXXX"
                maxLength={20}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                required
              />
            </label>
            {message && <p className={styles.error} role="alert">{message.text}</p>}
            <button type="submit" className={`${styles.button} mt-6`} disabled={busy || !ready || !secret.trim()}>{busy ? "Ouverture…" : "Ouvrir mon espace"}</button>
          </form>
          <footer className={styles.foot}>
            <a href={`/m/${code}`}>Voir la page</a>
          </footer>
        </div>
      </main>
    )
  }

  const set = (patch: Partial<Draft>) => setDraft((d) => d && { ...d, ...patch })

  return (
    <main className={styles.page} style={style}>
      <div className={styles.col}>
        <section className={styles.letter}>
          <h1 className={`${styles.title} ${letterFont.className}`}>Réponses reçues</h1>
          {page.reponses.length === 0 && (
            <p className={styles.note}>Pas encore de réponse. Dès que {page.pour || "la personne"} écrit un mot depuis le QR code, il arrive ici.</p>
          )}
          {page.reponses.map((r) => (
            <article key={r.id} className={styles.reply}>
              <p className={letterFont.className}>{r.texte}</p>
              <footer>
                {[r.nom, printDate(r.createdAt)].filter(Boolean).join(", ")}
                {!r.lue && <strong className="ml-2 text-[var(--deep)]">Nouveau</strong>}
                {r.publiee && <span className="ml-2">· affichée sur la page</span>}
              </footer>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={SMALL} onClick={() => changeReply(r, r.publiee ? "retirer" : "publier")}>
                  {r.publiee ? "Retirer de la page" : "Afficher sur la page"}
                </button>
                <button type="button" className={SMALL} onClick={() => changeReply(r, "supprimer")}>Supprimer</button>
              </div>
            </article>
          ))}
        </section>

        <form
          className={styles.letter}
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <h2 className={`${styles.title} ${letterFont.className}`}>Modifier la lettre</h2>
          <div className="space-y-4">
            <label className="block text-sm font-medium">Pour<input className={INPUT} maxLength={80} value={draft.pour} onChange={(e) => set({ pour: e.target.value })} /></label>
            <label className="block text-sm font-medium">Titre<input className={INPUT} maxLength={120} value={draft.titre} onChange={(e) => set({ titre: e.target.value })} /></label>
            <MotsEditor value={draft.mots} onChange={(mots) => set({ mots })} classes={MOTS_CLASSES} />
            <label className="block border-t border-[var(--line)] pt-4 text-sm font-medium">De la part de<input className={INPUT} maxLength={80} value={draft.de} onChange={(e) => set({ de: e.target.value })} /></label>
            <label className="flex items-start gap-3 pt-2 text-base">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--c)]" checked={draft.reponsesOuvertes} onChange={(e) => set({ reponsesOuvertes: e.target.checked })} />
              <span>On peut répondre depuis la page</span>
            </label>
            <label className="flex items-start gap-3 text-base">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--c)]" checked={draft.enPause} onChange={(e) => set({ enPause: e.target.checked })} />
              <span>Mettre la page en pause<span className={`${styles.note} block`}>Le QR code n&apos;ouvre plus la lettre. Utile si l&apos;objet est perdu.</span></span>
            </label>
          </div>
          {message && (
            <p className={message.ok ? "mt-5 text-[0.95rem] text-emerald-800" : styles.error} role="status">{message.text}</p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button type="submit" className={styles.button} disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</button>
            {page.urlPhoto && <button type="button" className={SMALL} disabled={busy} onClick={() => save({ retirerPhoto: true })}>Retirer la photo</button>}
          </div>
        </form>

        <footer className={styles.foot}>
          <a href={`/m/${code}`}>Voir la page</a>
          <button type="button" className="py-2 underline underline-offset-4" onClick={() => close()}>Fermer mon espace</button>
        </footer>
      </div>
    </main>
  )
}
