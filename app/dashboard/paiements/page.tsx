"use client"

import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { Check, Copy, ExternalLink, Loader2, Save, Wallet } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PaymentsEditor } from "@/components/payments/payments-editor"
import { useAuth } from "@/hooks/use-auth"
import { useSiteOrigin } from "@/hooks/use-site-origin"
import { api } from "@/lib/api"
import { cleanPayments, parsePayments, type PaymentMethod } from "@/lib/payments"

type MyProfile = { profileUrl: string; name: string; primary: boolean }

// Carte MAHU PAYME : le client regroupe ses moyens de paiement (Wave, Orange
// Money, virement...) sur sa page /pay/<adresse>, ouverte par sa carte.
export default function PaiementsPage() {
  const { token, dashboardData, fetchDashboardData } = useAuth()
  const { origin } = useSiteOrigin()
  const [profiles, setProfiles] = useState<MyProfile[]>([])
  const [slug, setSlug] = useState<string | null>(null) // null = profil principal
  const [list, setList] = useState<PaymentMethod[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const mainUrl = dashboardData?.user?.URL_Profil || ""
  const currentUrl = slug || mainUrl
  const payUrl = currentUrl ? `${origin}/pay/${currentUrl}` : ""

  useEffect(() => {
    if (slug === null && dashboardData?.profile) setList(parsePayments(dashboardData.profile.Paiements_JSON))
  }, [dashboardData, slug])

  useEffect(() => {
    if (!token) return
    api.listMyProfiles(token).then((r) => r.success && r.profiles && setProfiles(r.profiles)).catch(() => {})
  }, [token])

  const switchTo = async (next: string | null) => {
    setMessage(null)
    setSlug(next)
    if (next === null) {
      setList(parsePayments(dashboardData?.profile?.Paiements_JSON))
      return
    }
    if (!token) return
    setLoading(true)
    try {
      const r = await api.getExtraProfile(token, next)
      if (r.success && r.profile) setList(parsePayments(r.profile.Paiements_JSON))
      else setMessage({ ok: false, text: r.error || "Profil introuvable." })
    } catch {
      setMessage({ ok: false, text: "Chargement impossible." })
    }
    setLoading(false)
  }

  const save = async () => {
    if (!token) return
    setSaving(true)
    setMessage(null)
    const clean = cleanPayments(list)
    const data = { Paiements_JSON: JSON.stringify(clean) }
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const r: any = slug ? await api.saveExtraProfile(token, slug, data) : await api.saveProfile(token, data)
      if (r.success) {
        setList(clean)
        setMessage({ ok: true, text: "Enregistre : votre page de paiement est a jour." })
        if (!slug) fetchDashboardData()
      } else {
        setMessage({ ok: false, text: r.error || "Enregistrement impossible." })
      }
    } catch {
      setMessage({ ok: false, text: "Enregistrement impossible." })
    }
    setSaving(false)
  }

  const copyLink = async () => {
    if (!payUrl) return
    await navigator.clipboard.writeText(payUrl).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Wallet className="h-6 w-6 text-primary" /> Mes moyens de paiement
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Carte <b>MAHU PAYME</b> : on approche votre carte et on voit tous vos moyens de paiement (Wave, Orange Money,
          virement...). L&apos;argent arrive directement chez vous.
        </p>
      </motion.div>

      {profiles.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {profiles.map((p) => {
            const active = p.primary ? slug === null : slug === p.profileUrl
            return (
              <Button key={p.profileUrl} size="sm" variant={active ? "default" : "outline"} onClick={() => switchTo(p.primary ? null : p.profileUrl)}>
                {p.name || p.profileUrl}
              </Button>
            )
          })}
        </div>
      )}

      {payUrl && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/60 bg-muted/20 p-3 text-sm">
          <span className="text-muted-foreground">Votre page de paiement :</span>
          <code className="break-all font-semibold">{payUrl}</code>
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="outline" onClick={copyLink}>
              {copied ? <Check className="mr-1 h-4 w-4" /> : <Copy className="mr-1 h-4 w-4" />} Copier
            </Button>
            <Button size="sm" variant="outline" asChild>
              <a href={payUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-1 h-4 w-4" /> Voir
              </a>
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <PaymentsEditor value={list} onChange={setList} />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={save} disabled={saving || loading}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Enregistrer
        </Button>
        {message && <span className={`text-sm ${message.ok ? "text-emerald-500" : "text-destructive"}`}>{message.text}</span>}
      </div>
    </div>
  )
}
