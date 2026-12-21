"use client"

// Mes rendez-vous : demandes recues depuis le profil public et horaires.
// L'option est ouverte compte par compte par l'admin (User.RdvEnabled).

import { useCallback, useEffect, useState } from "react"
import { motion } from "framer-motion"
import {
  Building2, CalendarDays, Check, Clock, ExternalLink, Loader2, Mail, MessageCircle, Phone, Save, X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/hooks/use-auth"
import { api, type RdvConfig, type RdvItem } from "@/lib/api"

const JOURS = [
  { wd: 1, nom: "Lundi" },
  { wd: 2, nom: "Mardi" },
  { wd: 3, nom: "Mercredi" },
  { wd: 4, nom: "Jeudi" },
  { wd: 5, nom: "Vendredi" },
  { wd: 6, nom: "Samedi" },
  { wd: 0, nom: "Dimanche" },
]
const DUREES = [15, 20, 30, 45, 60, 90, 120]
const PREVENANCES = [
  { v: 0, t: "Aucun" },
  { v: 1, t: "1 heure" },
  { v: 2, t: "2 heures" },
  { v: 4, t: "4 heures" },
  { v: 12, t: "12 heures" },
  { v: 24, t: "1 jour" },
  { v: 48, t: "2 jours" },
]
const AVANCES = [7, 14, 30, 60, 90]

const STATUTS: Record<RdvItem["statut"], { t: string; c: string }> = {
  en_attente: { t: "À confirmer", c: "bg-amber-500/15 text-amber-600 dark:text-amber-400" },
  confirme: { t: "Confirmé", c: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
  annule: { t: "Annulé", c: "bg-muted text-muted-foreground" },
}

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const champ =
  "rounded-lg border border-border/60 bg-background px-3 py-2 text-sm text-foreground focus:border-primary/50 focus:outline-none"

type Onglet = "avenir" | "passes" | "horaires"

function dureeTexte(minutes: number) {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h} h ${m}` : `${h} h`
}

function lienWhatsApp(r: RdvItem, texte: string) {
  if (!r.whatsapp) return ""
  return `${r.whatsapp}?text=${encodeURIComponent(texte)}`
}

export default function RendezVousPage() {
  const { token, user } = useAuth()
  const [onglet, setOnglet] = useState<Onglet>("avenir")
  const [liste, setListe] = useState<RdvItem[]>([])
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState("")
  const [enCours, setEnCours] = useState<string | null>(null)

  const [config, setConfig] = useState<RdvConfig | null>(null)
  const [configure, setConfigure] = useState(true)
  const [profileUrl, setProfileUrl] = useState("")
  const [enregistrement, setEnregistrement] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; t: string } | null>(null)

  const chargerListe = useCallback(
    async (scope: "avenir" | "passes") => {
      if (!token) return
      setChargement(true)
      setErreur("")
      const res = await api.listRdv(token, scope)
      if (res.success) setListe(res.rendezVous || [])
      else setErreur(res.error || "Impossible de charger les rendez-vous.")
      setChargement(false)
    },
    [token]
  )

  useEffect(() => {
    if (!token) return
    api.getRdvConfig(token).then((res) => {
      if (!res.success || !res.config) {
        setErreur(res.error || "Impossible de charger vos horaires.")
        return
      }
      setConfig({ ...res.config, plages: res.config.plages || [] })
      setConfigure(!!res.configure)
      setProfileUrl(res.profileUrl || "")
      if (!res.configure) setOnglet("horaires")
    })
  }, [token])

  useEffect(() => {
    if (onglet !== "horaires") chargerListe(onglet)
  }, [onglet, chargerListe])

  const changerStatut = async (r: RdvItem, statut: "confirme" | "annule") => {
    if (!token) return
    if (statut === "annule" && !confirm(`Annuler le rendez-vous de ${r.nom} (${r.quand}) ?`)) return
    setEnCours(r.id)
    const res = await api.updateRdvStatus(token, r.id, statut)
    setEnCours(null)
    if (res.success) {
      setListe((prev) => prev.map((x) => (x.id === r.id ? { ...x, statut } : x)))
    } else {
      setErreur(res.error || "L'opération a échoué.")
    }
  }

  const plageDu = (wd: number) => config?.plages.find((p) => p.weekday === wd)

  const basculerJour = (wd: number, actif: boolean) => {
    if (!config) return
    const autres = config.plages.filter((p) => p.weekday !== wd)
    setConfig({ ...config, plages: actif ? [...autres, { weekday: wd, start: "09:00", end: "17:00" }] : autres })
  }

  const changerPlage = (wd: number, champNom: "start" | "end", valeur: string) => {
    if (!config) return
    setConfig({ ...config, plages: config.plages.map((p) => (p.weekday === wd ? { ...p, [champNom]: valeur } : p)) })
  }

  const enregistrer = async () => {
    if (!token || !config) return
    setEnregistrement(true)
    setMessage(null)
    const res = await api.saveRdvConfig(token, config)
    setEnregistrement(false)
    if (res.success) {
      setConfigure(true)
      setMessage({
        ok: true,
        t: config.plages.length
          ? "Horaires enregistrés. Le bouton « Prendre rendez-vous » est sur votre profil."
          : "Enregistré. Aucun jour ouvert : le bouton est retiré de votre profil.",
      })
    } else {
      setMessage({ ok: false, t: res.error || "L'enregistrement a échoué." })
    }
  }

  if (user && !user.Rdv_Enabled) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <CalendarDays className="h-6 w-6 text-primary" /> Mes rendez-vous
        </h1>
        <p className="rounded-xl border border-border/60 bg-muted/20 p-4 text-sm text-muted-foreground">
          La prise de rendez-vous n&apos;est pas encore activée pour votre compte. Contactez MAHU pour l&apos;ouvrir.
        </p>
      </div>
    )
  }

  const profilPublic = profileUrl ? `${typeof window !== "undefined" ? window.location.origin : "https://call.mahu.cards"}/p/${profileUrl}` : ""
  const enAttente = liste.filter((r) => r.statut === "en_attente").length

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <CalendarDays className="h-6 w-6 text-primary" /> Mes rendez-vous
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Vos clients choisissent un créneau libre sur votre profil. Chaque demande arrive ici, par e-mail, et dans
          Mes Contacts. Heures de Dakar.
        </p>
      </motion.div>

      {!configure && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
          Choisissez vos jours et heures puis enregistrez : le bouton « Prendre rendez-vous » apparaîtra sur votre profil.
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ["avenir", `À venir${onglet === "avenir" && enAttente ? ` (${enAttente} à confirmer)` : ""}`],
            ["passes", "Passés"],
            ["horaires", "Mes horaires"],
          ] as [Onglet, string][]
        ).map(([id, t]) => (
          <Button key={id} size="sm" variant={onglet === id ? "default" : "outline"} onClick={() => setOnglet(id)}>
            {t}
          </Button>
        ))}
        {profilPublic && configure && (
          <Button size="sm" variant="ghost" asChild className="ml-auto">
            <a href={profilPublic} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-1 h-4 w-4" /> Voir mon profil
            </a>
          </Button>
        )}
      </div>

      {erreur && <p className="text-sm text-destructive">{erreur}</p>}

      {onglet !== "horaires" ? (
        chargement ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : liste.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border/60 p-8 text-center text-sm text-muted-foreground">
            {onglet === "avenir" ? "Aucun rendez-vous à venir." : "Aucun rendez-vous passé."}
          </p>
        ) : (
          <div className="space-y-3">
            {liste.map((r) => {
              const s = STATUTS[r.statut] || STATUTS.en_attente
              const prenom = r.nom.split(" ")[0]
              const waConfirmer = lienWhatsApp(r, `Bonjour ${prenom}, je vous confirme notre rendez-vous du ${r.quand}.`)
              const waContact = lienWhatsApp(r, `Bonjour ${prenom}, au sujet de votre rendez-vous du ${r.quand} : `)
              return (
                <div
                  key={r.id}
                  className={`rounded-xl border border-border/60 bg-card p-4 ${r.statut === "annule" ? "opacity-60" : ""}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{majuscule(r.quand)}</p>
                      <p className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" /> {dureeTexte(r.minutes)}
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${s.c}`}>{s.t}</span>
                  </div>
                  <div className="mt-3 space-y-1 text-sm">
                    <p className="font-medium">{r.nom}</p>
                    {r.entreprise && (
                      <p className="flex items-center gap-1.5 text-muted-foreground">
                        <Building2 className="h-4 w-4" /> {r.entreprise}
                      </p>
                    )}
                    <p className="flex items-center gap-1.5 text-muted-foreground">
                      <Phone className="h-4 w-4" /> {r.telephone}
                    </p>
                    {r.email && (
                      <p className="flex items-center gap-1.5 text-muted-foreground">
                        <Mail className="h-4 w-4" /> {r.email}
                      </p>
                    )}
                    {r.motif && <p className="mt-2 whitespace-pre-line rounded-lg bg-muted/30 p-2.5">{r.motif}</p>}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.statut === "en_attente" && onglet === "avenir" && (
                      <Button size="sm" disabled={enCours === r.id} onClick={() => changerStatut(r, "confirme")}>
                        {enCours === r.id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Check className="mr-1 h-4 w-4" />}
                        Confirmer
                      </Button>
                    )}
                    {r.whatsapp && r.statut !== "annule" && (
                      <Button size="sm" variant="outline" asChild>
                        <a href={r.statut === "confirme" ? waConfirmer : waContact} target="_blank" rel="noopener noreferrer">
                          <MessageCircle className="mr-1 h-4 w-4 text-[#25D366]" />
                          {r.statut === "confirme" && onglet === "avenir" ? "Confirmer sur WhatsApp" : "WhatsApp"}
                        </a>
                      </Button>
                    )}
                    {r.statut !== "annule" && onglet === "avenir" && (
                      <Button size="sm" variant="ghost" disabled={enCours === r.id} onClick={() => changerStatut(r, "annule")}>
                        <X className="mr-1 h-4 w-4" /> Annuler
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )
      ) : !config ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-6">
          <section className="rounded-xl border border-border/60 bg-card p-4">
            <h2 className="mb-3 font-semibold">Jours et heures de rendez-vous</h2>
            <div className="space-y-2">
              {JOURS.map(({ wd, nom }) => {
                const p = plageDu(wd)
                return (
                  <div key={wd} className="flex flex-wrap items-center gap-3">
                    <label className="flex w-32 cursor-pointer items-center gap-2 text-sm">
                      <input type="checkbox" checked={!!p} onChange={(e) => basculerJour(wd, e.target.checked)} className="h-4 w-4" />
                      {nom}
                    </label>
                    {p ? (
                      <div className="flex items-center gap-2 text-sm">
                        <input type="time" step={900} value={p.start} onChange={(e) => changerPlage(wd, "start", e.target.value)} className={champ} aria-label={`${nom} debut`} />
                        <span className="text-muted-foreground">à</span>
                        <input type="time" step={900} value={p.end} onChange={(e) => changerPlage(wd, "end", e.target.value)} className={champ} aria-label={`${nom} fin`} />
                      </div>
                    ) : (
                      <span className="text-sm text-muted-foreground">Fermé</span>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/50 pt-4 text-sm">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={!!(config.pauseStart && config.pauseEnd)}
                  onChange={(e) =>
                    setConfig({ ...config, pauseStart: e.target.checked ? "13:00" : "", pauseEnd: e.target.checked ? "14:00" : "" })
                  }
                />
                Pause
              </label>
              {config.pauseStart && config.pauseEnd && (
                <>
                  <input type="time" step={900} value={config.pauseStart} onChange={(e) => setConfig({ ...config, pauseStart: e.target.value })} className={champ} aria-label="Debut de la pause" />
                  <span className="text-muted-foreground">à</span>
                  <input type="time" step={900} value={config.pauseEnd} onChange={(e) => setConfig({ ...config, pauseEnd: e.target.value })} className={champ} aria-label="Fin de la pause" />
                  <span className="text-xs text-muted-foreground">(chaque jour)</span>
                </>
              )}
            </div>
          </section>

          <section className="grid gap-4 rounded-xl border border-border/60 bg-card p-4 sm:grid-cols-3">
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Durée d&apos;un rendez-vous</span>
              <select value={config.minutes} onChange={(e) => setConfig({ ...config, minutes: Number(e.target.value) })} className={`${champ} w-full`}>
                {DUREES.map((d) => (
                  <option key={d} value={d}>
                    {dureeTexte(d)}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Délai minimum avant</span>
              <select value={config.prevenance} onChange={(e) => setConfig({ ...config, prevenance: Number(e.target.value) })} className={`${champ} w-full`}>
                {PREVENANCES.map((p) => (
                  <option key={p.v} value={p.v}>
                    {p.t}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Réservable jusqu&apos;à</span>
              <select value={config.joursAvance} onChange={(e) => setConfig({ ...config, joursAvance: Number(e.target.value) })} className={`${champ} w-full`}>
                {AVANCES.map((a) => (
                  <option key={a} value={a}>
                    {a} jours à l&apos;avance
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section className="space-y-3 rounded-xl border border-border/60 bg-card p-4">
            <label className="block space-y-1 text-sm">
              <span className="text-muted-foreground">Lieu (affiché au visiteur)</span>
              <input
                maxLength={120}
                value={config.lieu}
                placeholder="Ex. : Dieuppeul 2, Villa 2447 E, Dakar - ou en visio"
                onChange={(e) => setConfig({ ...config, lieu: e.target.value })}
                className={`${champ} w-full`}
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span className="text-muted-foreground">Message au visiteur (optionnel)</span>
              <textarea
                maxLength={300}
                value={config.note}
                placeholder="Ex. : Premier échange gratuit de 30 minutes."
                onChange={(e) => setConfig({ ...config, note: e.target.value })}
                className={`${champ} min-h-[70px] w-full`}
              />
            </label>
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={enregistrer} disabled={enregistrement}>
              {enregistrement ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Enregistrer mes horaires
            </Button>
            {message && <span className={`text-sm ${message.ok ? "text-emerald-500" : "text-destructive"}`}>{message.t}</span>}
          </div>
        </div>
      )}
    </div>
  )
}
