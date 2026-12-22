"use client"

import { useEffect, useState } from "react"
import { Loader2, MessageCircle, Phone } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useAdminAuth } from "@/contexts/admin-auth-context"
import { adminApi, type PrintOrder, type PrintOrderStatut } from "@/lib/admin-api"
import { EMOTION_NAME, prix } from "@/lib/print"

// Commandes passees sur /emotion (formulaire « Commander »). Les photos
// arrivent sur WhatsApp avec le numero de commande.

const STATUTS: { value: PrintOrderStatut; label: string; tone: string }[] = [
  { value: "nouvelle", label: "Nouvelle", tone: "bg-amber-100 text-amber-900" },
  { value: "confirmee", label: "Confirmée", tone: "bg-sky-100 text-sky-900" },
  { value: "livree", label: "Livrée", tone: "bg-emerald-100 text-emerald-900" },
  { value: "annulee", label: "Annulée", tone: "bg-zinc-200 text-zinc-700" },
]

/** Numero WhatsApp international (Senegal par defaut). */
function waNumber(phone: string) {
  const digits = phone.replace(/\D/g, "")
  if (phone.trim().startsWith("+") || digits.startsWith("00")) return digits.replace(/^00/, "")
  return digits.length === 9 ? `221${digits}` : digits
}

export default function AdminPrintOrdersPage() {
  const { token } = useAdminAuth()
  const [orders, setOrders] = useState<PrintOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [savingId, setSavingId] = useState<string | null>(null)
  const [filter, setFilter] = useState<PrintOrderStatut | "toutes">("toutes")
  const [notes, setNotes] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!token) return
    adminApi
      .listPrintOrders(token)
      .then((res) => setOrders(res.orders))
      .catch((err) => setError(err instanceof Error ? err.message : "Erreur de chargement"))
      .finally(() => setLoading(false))
  }, [token])

  const save = async (o: PrintOrder, data: { statut?: PrintOrderStatut; note?: string }) => {
    if (!token) return
    setSavingId(o._id)
    setError("")
    try {
      await adminApi.updatePrintOrder(token, o._id, data)
      setOrders((all) => all.map((x) => (x._id === o._id ? { ...x, ...data } : x)))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur")
    } finally {
      setSavingId(null)
    }
  }

  const shown = filter === "toutes" ? orders : orders.filter((o) => o.statut === filter)
  const count = (s: PrintOrderStatut) => orders.filter((o) => o.statut === s).length

  return (
    <div className="p-6 md:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Commandes {EMOTION_NAME}</h1>
          <p className="text-sm text-muted-foreground">Passées sur la page /emotion. Appelez le client, puis il envoie ses photos sur WhatsApp avec son numéro.</p>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setFilter("toutes")} className={`rounded-full px-4 py-2 text-sm font-medium border ${filter === "toutes" ? "bg-foreground text-background" : ""}`}>
            Toutes ({orders.length})
          </button>
          {STATUTS.map((s) => (
            <button key={s.value} type="button" onClick={() => setFilter(s.value)} className={`rounded-full px-4 py-2 text-sm font-medium border ${filter === s.value ? "bg-foreground text-background" : ""}`}>
              {s.label} ({count(s.value)})
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
        ) : shown.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">Aucune commande</p>
        ) : (
          <div className="grid gap-4">
            {shown.map((o) => {
              const statut = STATUTS.find((s) => s.value === o.statut)
              const wa = `https://wa.me/${waNumber(o.telephone)}?text=${encodeURIComponent(`Bonjour ${o.nom}, ici ${EMOTION_NAME}. Merci pour votre commande ${o.numero} !`)}`
              return (
                <Card key={o._id}>
                  <CardHeader className="pb-3">
                    <CardTitle className="flex flex-wrap items-center gap-3 text-lg">
                      <span className="font-mono">{o.numero}</span>
                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statut?.tone ?? ""}`}>{statut?.label ?? o.statut}</span>
                      <span className="text-sm font-normal text-muted-foreground">{new Date(o.createdAt).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
                    <div className="space-y-3">
                      <ul className="space-y-1 text-sm">
                        {o.lignes.map((l) => (
                          <li key={l.article} className="flex justify-between gap-4">
                            <span>{l.quantite} × {l.nom}</span>
                            <b>{l.prixUnitaire ? `${prix(l.prixUnitaire * l.quantite)} FCFA` : "devis"}</b>
                          </li>
                        ))}
                      </ul>
                      <p className="text-sm font-semibold">Total : {prix(o.total)} FCFA{o.devis ? " + devis" : ""}</p>
                      {o.message && <p className="whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{o.message}</p>}
                    </div>
                    <div className="space-y-3 text-sm">
                      <p className="font-semibold text-base">{o.nom}</p>
                      <div className="flex flex-wrap gap-2">
                        <a href={`tel:${o.telephone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 rounded-md border px-3 py-2"><Phone className="w-4 h-4" />{o.telephone}</a>
                        <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md border px-3 py-2"><MessageCircle className="w-4 h-4" />WhatsApp</a>
                      </div>
                      {o.ville && <p>Quartier : {o.ville}</p>}
                      {o.date && <p>Pour le : {o.date}</p>}
                      <label className="grid gap-1">
                        <span className="text-muted-foreground">Statut</span>
                        <select
                          className="rounded-md border bg-background px-3 py-2"
                          value={o.statut}
                          disabled={savingId === o._id}
                          onChange={(ev) => save(o, { statut: ev.target.value as PrintOrderStatut })}
                        >
                          {STATUTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                        </select>
                      </label>
                      <label className="grid gap-1">
                        <span className="text-muted-foreground">Note interne</span>
                        <textarea
                          className="min-h-[70px] rounded-md border bg-background px-3 py-2"
                          maxLength={1000}
                          value={notes[o._id] ?? o.note ?? ""}
                          onChange={(ev) => setNotes((n) => ({ ...n, [o._id]: ev.target.value }))}
                          onBlur={() => notes[o._id] !== undefined && notes[o._id] !== (o.note ?? "") && save(o, { note: notes[o._id] })}
                          placeholder="Photos reçues, prix du tableau, date de livraison…"
                        />
                      </label>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
