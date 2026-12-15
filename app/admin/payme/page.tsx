"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Check, Copy, ExternalLink, ImagePlus, Loader2, Plus, Save, Trash2, Wallet } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PaymentsEditor } from "@/components/payments/payments-editor"
import { useAdminAuth } from "@/contexts/admin-auth-context"
import { adminApi, type PaymePage } from "@/lib/admin-api"
import { uploadToCloudinary } from "@/lib/cloudinary"
import { cleanPayments, parsePayments, type PaymentMethod } from "@/lib/payments"
import { PUBLIC_PROFILE_URL } from "@/lib/site"

type Draft = { slug: string; nom: string; sousTitre: string; urlPhoto: string; couleurTheme: string; payments: PaymentMethod[] }

const emptyDraft = (): Draft => ({ slug: "", nom: "", sousTitre: "", urlPhoto: "", couleurTheme: "#1E3A8A", payments: [] })

const toDraft = (p: PaymePage): Draft => ({
  slug: p.slug, nom: p.nom, sousTitre: p.sousTitre || "", urlPhoto: p.urlPhoto || "",
  couleurTheme: p.couleurTheme || "#1E3A8A", payments: parsePayments(p.paiementsJson),
})

const payUrl = (slug: string) => `${PUBLIC_PROFILE_URL}/pay/${slug}`

// Pages MAHU PAYME d'organisation (eglise, association, entreprise) : creees
// par MAHU sans compte client, servies sur /pay/<adresse> - l'adresse a
// programmer dans la puce de la carte.
export default function AdminPaymePage() {
  const { token } = useAdminAuth()
  const [pages, setPages] = useState<PaymePage[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<string | "new" | null>(null)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [copied, setCopied] = useState("")
  const photoInput = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    if (!token) return
    setLoading(true)
    try {
      const res = await adminApi.listPaymePages(token)
      setPages(res.pages || [])
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Erreur de chargement" })
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  const open = (p: PaymePage | null) => {
    setMessage(null)
    setEditing(p ? p.id : "new")
    setDraft(p ? toDraft(p) : emptyDraft())
  }

  const upload = async (file?: File) => {
    if (!file) return
    setBusy(true)
    const res = await uploadToCloudinary(file)
    setBusy(false)
    if (res.success && res.url) setDraft((d) => ({ ...d, urlPhoto: res.url! }))
    else setMessage({ ok: false, text: res.error || "Envoi de l'image impossible" })
  }

  const save = async () => {
    if (!token || !editing) return
    setBusy(true)
    setMessage(null)
    const data = {
      nom: draft.nom, sousTitre: draft.sousTitre, urlPhoto: draft.urlPhoto,
      couleurTheme: draft.couleurTheme, paiementsJson: JSON.stringify(cleanPayments(draft.payments)),
    }
    try {
      const res = editing === "new"
        ? await adminApi.createPaymePage(token, { ...data, slug: draft.slug.trim().toLowerCase() })
        : await adminApi.updatePaymePage(token, editing, data)
      setMessage({ ok: true, text: `Enregistre. Lien de la carte : ${payUrl(res.page.slug)}` })
      setEditing(res.page.id)
      setDraft(toDraft(res.page))
      await load()
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Erreur" })
    } finally {
      setBusy(false)
    }
  }

  const remove = async (p: PaymePage) => {
    if (!token || !window.confirm(`Supprimer la page PAYME de « ${p.nom} » ? Les cartes deja programmees sur ${payUrl(p.slug)} ne marcheront plus.`)) return
    try {
      await adminApi.deletePaymePage(token, p.id)
      if (editing === p.id) setEditing(null)
      await load()
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : "Erreur" })
    }
  }

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text).catch(() => {})
    setCopied(text)
    setTimeout(() => setCopied(""), 1500)
  }

  return (
    <div className="p-6 md:p-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              <Wallet className="w-6 h-6" /> MAHU PAYME - Organisations
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Page de paiement d&apos;une eglise, association ou entreprise, sans compte client. Le lien /pay/... est a
              programmer dans la puce de la carte. L&apos;argent va directement sur leurs comptes.
            </p>
          </div>
          <Button onClick={() => open(null)}>
            <Plus className="w-4 h-4 mr-1" /> Nouvelle organisation
          </Button>
        </div>

        {message && <p className={`text-sm ${message.ok ? "text-emerald-500" : "text-destructive"}`}>{message.text}</p>}

        {editing && (
          <Card>
            <CardHeader>
              <CardTitle>{editing === "new" ? "Nouvelle organisation" : draft.nom}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs text-muted-foreground">
                  Adresse (lien de la carte){editing !== "new" && " - ne change plus"}
                  <div className="flex items-center gap-1">
                    <span className="text-xs whitespace-nowrap">/pay/</span>
                    <Input
                      value={draft.slug}
                      disabled={editing !== "new"}
                      placeholder="eed-dakar"
                      onChange={(e) => setDraft((d) => ({ ...d, slug: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, "") }))}
                    />
                  </div>
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  Nom de l&apos;organisation
                  <Input value={draft.nom} placeholder="Eglise Evangelique de Dakar" onChange={(e) => setDraft((d) => ({ ...d, nom: e.target.value }))} />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  Sous-titre (optionnel)
                  <Input value={draft.sousTitre} placeholder="Offrandes et projets" onChange={(e) => setDraft((d) => ({ ...d, sousTitre: e.target.value }))} />
                </label>
                <label className="space-y-1 text-xs text-muted-foreground">
                  Couleur de la page
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={/^#[0-9a-f]{6}$/i.test(draft.couleurTheme) ? draft.couleurTheme : "#1E3A8A"}
                      onChange={(e) => setDraft((d) => ({ ...d, couleurTheme: e.target.value }))}
                      className="h-9 w-12 rounded border border-input bg-background"
                    />
                    <Input value={draft.couleurTheme} onChange={(e) => setDraft((d) => ({ ...d, couleurTheme: e.target.value }))} />
                  </div>
                </label>
              </div>

              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                {draft.urlPhoto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={draft.urlPhoto} alt="" className="h-14 w-14 rounded-full object-cover bg-muted" />
                ) : (
                  <div className="h-14 w-14 rounded-full bg-muted" />
                )}
                <input ref={photoInput} type="file" accept="image/*" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => photoInput.current?.click()}>
                  <ImagePlus className="w-4 h-4 mr-1" /> Logo
                </Button>
                {draft.urlPhoto && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => setDraft((d) => ({ ...d, urlPhoto: "" }))}>
                    Retirer
                  </Button>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">
                  Moyens de paiement - mettez un titre pour separer les caisses (ex. « Offrandes », « Projet domicile »)
                </div>
                <PaymentsEditor value={draft.payments} onChange={(payments) => setDraft((d) => ({ ...d, payments }))} compact />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button onClick={save} disabled={busy || !draft.nom.trim() || (editing === "new" && !draft.slug)}>
                  {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  {editing === "new" ? "Creer la page" : "Enregistrer"}
                </Button>
                <Button variant="ghost" onClick={() => setEditing(null)}>Fermer</Button>
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Pages ({pages.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            ) : pages.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune organisation pour l&apos;instant.</p>
            ) : (
              <ul className="divide-y divide-border/60">
                {pages.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                    <span className="h-8 w-8 rounded-full shrink-0" style={{ background: p.couleurTheme || "#1E3A8A" }} />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{p.nom}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {payUrl(p.slug)} · {parsePayments(p.paiementsJson).length} moyen(s) de paiement
                      </div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => copy(payUrl(p.slug))}>
                      {copied === payUrl(p.slug) ? <Check className="w-4 h-4 mr-1" /> : <Copy className="w-4 h-4 mr-1" />} Lien
                    </Button>
                    <Button size="sm" variant="outline" asChild>
                      <a href={payUrl(p.slug)} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="w-4 h-4 mr-1" /> Voir
                      </a>
                    </Button>
                    <Button size="sm" onClick={() => open(p)}>Modifier</Button>
                    <Button size="icon" variant="ghost" onClick={() => remove(p)} aria-label="Supprimer">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
