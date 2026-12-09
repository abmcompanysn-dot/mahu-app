"use client"

import { useCallback, useEffect, useState } from "react"
import { Check, Copy, ExternalLink, Loader2, Pencil, Plus, QrCode, Search, Store } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useAdminAuth } from "@/contexts/admin-auth-context"
import { adminApi, type AdminUserRow, type UserDetails } from "@/lib/admin-api"
import { linkHref } from "@/lib/link-href"
import { DEFAULT_STYLE, buildQrSvg, downloadBlob, svgToPng } from "@/lib/qr-studio"
import { PUBLIC_PROFILE_URL, PUBLIC_PROFILE_HOST } from "@/lib/site"
import { UserDetailsDialog } from "@/components/admin/user-details-dialog"
import { UserProfileEditor } from "@/components/admin/user-profile-editor"

// Cartes sans compte : pour un artisan ou un commercant qui ne se sert pas d'internet.
// MAHU cree le profil ici (numeros, ce qu'il vend, adresse, logo, couverture, reseaux) ;
// le client n'a ni email ni mot de passe, personne ne peut se connecter, seul l'admin modifie.

type Form = { slug: string; nom: string; vend: string; lieu: string; whatsapp: string; appel: string; code: string }

const emptyForm = (): Form => ({ slug: "", nom: "", vend: "", lieu: "", whatsapp: "", appel: "", code: "" })

// « Afrique Couture » -> « afrique-couture » (adresse proposee tant qu'on ne l'a pas tapee)
const slugFromName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)

const profileUrl = (slug: string) => `${PUBLIC_PROFILE_URL}/p/${slug}`
// Adresse a programmer dans la puce NFC (stat « NFC ») et celle du QR imprime (stat « QR Code »)
const nfcUrl = (slug: string) => `${profileUrl(slug)}?source=NFC`
const qrUrl = (slug: string) => `${profileUrl(slug)}?source=${encodeURIComponent("QR Code")}`

async function downloadQr(slug: string) {
  const svg = buildQrSvg(qrUrl(slug), DEFAULT_STYLE)
  downloadBlob(await svgToPng(svg, 1200), `qr-${slug}.png`)
}

function CardLinks({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(nfcUrl(slug))
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      window.prompt("Lien a programmer dans la carte NFC :", nfcUrl(slug))
    }
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" onClick={copy}>
        {copied ? <Check className="w-4 h-4 mr-1" /> : <Copy className="w-4 h-4 mr-1" />}
        {copied ? "Copie" : "Lien NFC"}
      </Button>
      <Button size="sm" variant="outline" onClick={() => downloadQr(slug)}>
        <QrCode className="w-4 h-4 mr-1" /> QR code
      </Button>
      <Button size="sm" variant="outline" asChild>
        <a href={profileUrl(slug)} target="_blank" rel="noreferrer">
          <ExternalLink className="w-4 h-4 mr-1" /> Voir la carte
        </a>
      </Button>
    </div>
  )
}

export default function AdminManagedCardsPage() {
  const { token } = useAdminAuth()
  const [cards, setCards] = useState<AdminUserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [form, setForm] = useState<Form>(emptyForm)
  const [slugTouched, setSlugTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  // Carte qui vient d'etre creee : etape 2 (logo, couverture, reseaux) juste en dessous
  const [created, setCreated] = useState<{ userId: string; slug: string; profile: NonNullable<UserDetails["profile"]> } | null>(null)
  const [detailsId, setDetailsId] = useState<string | null>(null)

  const load = useCallback(
    async (q: string) => {
      if (!token) return
      setLoading(true)
      try {
        const res = await adminApi.listUsers(token, q, true)
        setCards(res.users || [])
      } catch (err) {
        setError(err instanceof Error ? err.message : "Erreur de chargement")
      } finally {
        setLoading(false)
      }
    },
    [token]
  )

  useEffect(() => {
    const t = setTimeout(() => load(search.trim()), search ? 400 : 0)
    return () => clearTimeout(t)
  }, [load, search])

  const set = (patch: Partial<Form>) =>
    setForm((f) => {
      const next = { ...f, ...patch }
      if (patch.nom !== undefined && !slugTouched) next.slug = slugFromName(patch.nom)
      return next
    })

  const create = async () => {
    if (!token) return
    setError("")
    if (!form.nom.trim()) return setError("Entrez le nom affiche sur la carte.")
    if (!form.slug.trim()) return setError("Entrez l'adresse du profil.")
    if (!form.whatsapp.trim() && !form.appel.trim()) return setError("Entrez au moins un numero (WhatsApp ou appel).")

    // Les numeros deviennent des boutons : WhatsApp ouvre la discussion, l'autre lance l'appel.
    const links = [
      form.whatsapp.trim() && { type: "whatsapp", url: linkHref("whatsapp", form.whatsapp), label: "WhatsApp" },
      form.appel.trim() && { type: "phone", url: linkHref("phone", form.appel), label: "Appeler" },
    ].filter(Boolean)
    const fields: Record<string, string> = {
      Nom_Complet: form.nom.trim(),
      Profession: form.vend.trim(),
      Location: form.lieu.trim(),
      Telephone: (form.whatsapp.trim() || form.appel.trim()),
      Liens_Sociaux_JSON: JSON.stringify(links),
    }
    setBusy(true)
    try {
      const res = await adminApi.createManagedProfile(token, {
        profileUrl: form.slug.trim().toLowerCase(),
        cardCode: form.code.trim(),
        fields,
      })
      const details = await adminApi.getUserDetails(token, res.userId)
      if (details.profile) setCreated({ userId: res.userId, slug: res.profileUrl, profile: details.profile })
      setForm(emptyForm())
      setSlugTouched(false)
      load(search.trim())
    } catch (err) {
      setError(err instanceof Error ? err.message : "Creation impossible")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="p-6 md:p-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Store className="w-6 h-6" /> Cartes sans compte
          </h1>
          <p className="text-sm text-muted-foreground">
            Pour un artisan ou un commercant qui ne se sert pas d&apos;internet : pas d&apos;email, pas de mot de passe.
            Vous creez sa carte ici et vous seul pouvez la modifier.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Nouvelle carte</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs text-muted-foreground">
                Nom affiche sur la carte *
                <Input value={form.nom} onChange={(e) => set({ nom: e.target.value })} placeholder="Afrique Couture" />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Adresse du profil *
                <div className="flex items-center rounded-md border border-input bg-background focus-within:ring-1 focus-within:ring-ring">
                  <span className="pl-3 text-sm text-muted-foreground whitespace-nowrap">{PUBLIC_PROFILE_HOST}/p/</span>
                  <input
                    value={form.slug}
                    onChange={(e) => {
                      setSlugTouched(true)
                      set({ slug: e.target.value.toLowerCase().replace(/\s+/g, "-") })
                    }}
                    placeholder="afrique-couture"
                    className="h-9 w-full bg-transparent pr-3 text-sm outline-none"
                  />
                </div>
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Ce qu&apos;il / elle vend
                <Input value={form.vend} onChange={(e) => set({ vend: e.target.value })} placeholder="Couture et mode africaine" />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Adresse (lieu)
                <Input value={form.lieu} onChange={(e) => set({ lieu: e.target.value })} placeholder="Marche HLM, Dakar" />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Numero WhatsApp
                <Input inputMode="tel" value={form.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} placeholder="+221 77 123 45 67" />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Autre numero (appel)
                <Input inputMode="tel" value={form.appel} onChange={(e) => set({ appel: e.target.value })} placeholder="+221 78 123 45 67" />
              </label>
              <label className="space-y-1 text-xs text-muted-foreground">
                Code de la carte NFC (facultatif)
                <Input value={form.code} onChange={(e) => set({ code: e.target.value.toUpperCase() })} placeholder="Laisser vide si la puce pointe deja sur l'adresse" />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={create} disabled={busy}>
                {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                Creer la carte
              </Button>
              {error && <span className="text-sm text-destructive">{error}</span>}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Logo, couverture et reseaux sociaux (Instagram, TikTok, Facebook...) : juste apres la creation.
            </p>
          </CardContent>
        </Card>

        {created && token && (
          <Card className="border-emerald-500/50">
            <CardHeader>
              <CardTitle className="text-base">
                Carte creee : /p/{created.slug} - ajoutez le logo, la couverture et les reseaux
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <CardLinks slug={created.slug} />
              <UserProfileEditor
                key={created.userId}
                token={token}
                userId={created.userId}
                profile={created.profile}
                managed
                onSaved={(p) => setCreated((c) => (c ? { ...c, profile: p } : c))}
              />
              <Button size="sm" variant="ghost" onClick={() => setCreated(null)}>
                Terminer
              </Button>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader className="space-y-3">
            <CardTitle className="text-base">{cards.length} carte(s) sans compte</CardTitle>
            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher par nom ou adresse..." className="pl-9" />
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            ) : cards.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune carte sans compte pour le moment.</p>
            ) : (
              <div className="divide-y divide-border/60">
                {cards.map((c) => (
                  <div key={c._id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-foreground truncate">{c.name || c.profileUrl}</div>
                      <div className="text-xs text-muted-foreground">
                        {PUBLIC_PROFILE_HOST}/p/{c.profileUrl} · creee le {new Date(c.createdAt).toLocaleDateString("fr-FR")}
                        {c.disabled && " · desactivee"}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" onClick={() => setDetailsId(c._id)}>
                        <Pencil className="w-4 h-4 mr-1" /> Modifier
                      </Button>
                      {c.profileUrl && <CardLinks slug={c.profileUrl} />}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      <UserDetailsDialog userId={detailsId} onClose={() => { setDetailsId(null); load(search.trim()) }} />
    </div>
  )
}
