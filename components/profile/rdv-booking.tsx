"use client"

// Prise de rendez-vous sur un profil public (option ouverte par l'admin).
// Jour -> heure -> coordonnees. Le serveur reverifie que le creneau est libre.

import { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { CalendarDays, Check, ChevronLeft, Clock, Loader2, MapPin } from "lucide-react"
import { Button } from "@/components/ui/button"
import { api, type RdvJour } from "@/lib/api"
import { PHONE_PREFIXES, fullPhone } from "@/lib/lead-contact"

const champ =
  "w-full p-3 rounded-xl bg-muted/30 border border-border/50 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50"

const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function dureeTexte(minutes: number) {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h} h ${m}` : `${h} h`
}

export function RdvBooking({ username, accentColor, prenom }: { username: string; accentColor: string; prenom: string }) {
  const [ouvert, setOuvert] = useState(false)
  const [chargement, setChargement] = useState(false)
  const [erreurChargement, setErreurChargement] = useState("")
  const [jours, setJours] = useState<RdvJour[]>([])
  const [infos, setInfos] = useState<{ minutes: number; lieu: string; note: string }>({ minutes: 60, lieu: "", note: "" })
  const [jour, setJour] = useState<RdvJour | null>(null)
  const [heure, setHeure] = useState("")
  const [form, setForm] = useState({ nom: "", telephone: "", entreprise: "", email: "", motif: "" })
  const [prefixe, setPrefixe] = useState("221")
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState("")
  const [confirme, setConfirme] = useState("")

  const charger = async (garderJour?: string) => {
    setChargement(true)
    setErreurChargement("")
    const res = await api.getRdvSlots(username)
    setChargement(false)
    if (!res.success) {
      setErreurChargement(res.error || "Impossible de charger les disponibilités.")
      return
    }
    const liste = res.jours || []
    setJours(liste)
    setInfos({ minutes: res.minutes || 60, lieu: res.lieu || "", note: res.note || "" })
    setJour(liste.find((j) => j.date === garderJour) || liste[0] || null)
    setHeure("")
  }

  const ouvrir = () => {
    setOuvert(true)
    if (jours.length === 0) charger()
  }

  const reserver = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!jour || !heure) return
    const numero = fullPhone(prefixe, form.telephone)
    if (numero.length < 8 || numero.length > 15) {
      setErreur("Numéro incomplet : vérifiez le pays et le numéro.")
      return
    }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setErreur("Adresse e-mail invalide.")
      return
    }
    setEnvoi(true)
    setErreur("")
    const res = await api.bookRdv({
      profileUrl: username,
      date: jour.date,
      heure,
      nom: form.nom.trim(),
      telephone: "+" + numero,
      entreprise: form.entreprise.trim(),
      email: form.email.trim(),
      motif: form.motif.trim(),
    })
    setEnvoi(false)
    if (res.success) {
      setConfirme(res.quand || `${jour.label} à ${heure}`)
      return
    }
    setErreur(res.error || "La demande n'a pas pu être envoyée. Réessayez.")
    // creneau pris entre-temps : on rafraichit les disponibilites
    if (res.error?.includes("créneau")) charger(jour.date)
  }

  if (!ouvert) {
    return (
      <Button onClick={ouvrir} className="mt-3 w-full gap-2 py-4" style={{ backgroundColor: accentColor }}>
        <CalendarDays className="h-5 w-5" /> Prendre rendez-vous
      </Button>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      className="mt-3 overflow-hidden rounded-2xl border border-border/60 bg-muted/10 p-4"
    >
      <div className="mb-3 flex items-center gap-2">
        <CalendarDays className="h-5 w-5" style={{ color: accentColor }} />
        <h3 className="text-lg font-semibold text-foreground">Prendre rendez-vous</h3>
      </div>

      {confirme ? (
        <div className="rounded-xl border border-green-500/20 bg-green-500/10 p-5 text-center">
          <Check className="mx-auto mb-2 h-10 w-10 text-green-500" />
          <p className="font-medium text-foreground">Demande envoyée !</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {majuscule(confirme)} (heure de Dakar). {prenom} vous confirmera le rendez-vous sur WhatsApp
            {form.email ? " ou par e-mail" : ""}.
          </p>
        </div>
      ) : chargement ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : erreurChargement ? (
        <p className="text-sm text-destructive">{erreurChargement}</p>
      ) : jours.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun créneau libre pour le moment. Revenez bientôt ou utilisez le formulaire de contact.</p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" /> {dureeTexte(infos.minutes)} · heure de Dakar
            </span>
            {infos.lieu && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" /> {infos.lieu}
              </span>
            )}
          </div>
          {infos.note && <p className="text-sm text-muted-foreground">{infos.note}</p>}

          <div>
            <p className="mb-1.5 text-sm text-muted-foreground">Choisissez un jour</p>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Jour">
              {jours.map((j) => {
                const [nomJour, num] = j.label.split(" ")
                const mois = MOIS_COURTS[Number(j.date.slice(5, 7)) - 1]
                const actif = jour?.date === j.date
                return (
                  <button
                    key={j.date}
                    type="button"
                    role="radio"
                    aria-checked={actif}
                    onClick={() => {
                      setJour(j)
                      setHeure("")
                    }}
                    className={`flex min-w-[64px] shrink-0 flex-col items-center rounded-xl border px-2 py-2 text-xs transition-colors ${
                      actif ? "border-transparent text-white" : "border-border/60 text-muted-foreground hover:text-foreground"
                    }`}
                    style={actif ? { backgroundColor: accentColor } : undefined}
                  >
                    <span className="capitalize">{nomJour?.slice(0, 3)}.</span>
                    <span className="text-lg font-bold leading-tight">{num}</span>
                    <span>{mois}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {jour && (
            <div>
              <p className="mb-1.5 text-sm text-muted-foreground">
                Heure · {majuscule(jour.label)}
              </p>
              <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Heure">
                {jour.creneaux.map((h) => (
                  <button
                    key={h}
                    type="button"
                    role="radio"
                    aria-checked={heure === h}
                    onClick={() => setHeure(h)}
                    className={`rounded-lg border py-2 text-sm font-medium transition-colors ${
                      heure === h ? "border-transparent text-white" : "border-border/60 text-foreground hover:bg-muted/40"
                    }`}
                    style={heure === h ? { backgroundColor: accentColor } : undefined}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
          )}

          <AnimatePresence>
            {jour && heure && (
              <motion.form
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                onSubmit={reserver}
                className="space-y-3 border-t border-border/50 pt-4"
              >
                <button
                  type="button"
                  onClick={() => setHeure("")}
                  className="flex items-center gap-1 text-sm font-medium"
                  style={{ color: accentColor }}
                >
                  <ChevronLeft className="h-4 w-4" />
                  {majuscule(jour.label)} à {heure}
                </button>
                <input
                  required
                  maxLength={80}
                  autoComplete="name"
                  placeholder="Votre nom et prénom *"
                  value={form.nom}
                  onChange={(e) => setForm({ ...form, nom: e.target.value })}
                  className={champ}
                />
                <div className="flex gap-2">
                  <select
                    value={prefixe}
                    onChange={(e) => setPrefixe(e.target.value)}
                    aria-label="Pays"
                    className="w-32 shrink-0 rounded-xl border border-border/50 bg-muted/30 p-3 text-sm text-foreground focus:border-primary/50 focus:outline-none"
                  >
                    {PHONE_PREFIXES.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    maxLength={20}
                    placeholder="WhatsApp ou téléphone *"
                    value={form.telephone}
                    onChange={(e) => setForm({ ...form, telephone: e.target.value })}
                    className={`${champ} min-w-0 flex-1`}
                  />
                </div>
                <input
                  maxLength={100}
                  autoComplete="organization"
                  placeholder="Votre entreprise"
                  value={form.entreprise}
                  onChange={(e) => setForm({ ...form, entreprise: e.target.value })}
                  className={champ}
                />
                <input
                  type="email"
                  maxLength={120}
                  autoComplete="email"
                  placeholder="E-mail (pour recevoir la confirmation)"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className={champ}
                />
                <textarea
                  maxLength={500}
                  placeholder="Objet du rendez-vous"
                  value={form.motif}
                  onChange={(e) => setForm({ ...form, motif: e.target.value })}
                  className={`${champ} min-h-[80px]`}
                />
                {erreur && <p className="text-sm text-destructive">{erreur}</p>}
                <Button type="submit" disabled={envoi} className="w-full py-4" style={{ backgroundColor: accentColor }}>
                  {envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : "Demander ce rendez-vous"}
                </Button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      )}
    </motion.div>
  )
}
