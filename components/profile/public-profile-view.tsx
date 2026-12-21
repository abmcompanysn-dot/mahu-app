"use client"

import { useEffect, useRef, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { 
  Phone, Mail, MapPin, Download, Copy, Check, Send,
  Linkedin, Twitter, Instagram, Facebook, Globe, Github,
  MessageCircle, Youtube, Ghost, AtSign, Pin, Link2, Lock, KeyRound, ShoppingBag, Wallet
} from "lucide-react"
import { TikTokIcon } from "@/components/icons/brand-icons"
import Link from "next/link"
import { api } from "@/lib/api"
import { LEAD_CHANNELS, PHONE_PREFIXES, formatLeadContact, type LeadChannel } from "@/lib/lead-contact"
import { BlankCardActivation } from "@/components/profile/blank-card-activation"
import { RdvBooking } from "@/components/profile/rdv-booking"
import { Button } from "@/components/ui/button"
import { optimizedImage } from "@/lib/image"
import { linkHref } from "@/lib/link-href"

interface SocialLink {
  type: string
  url: string
  label?: string
}

export interface ProfileData {
  Nom_Complet: string
  Email: string
  Telephone: string
  Profession: string
  Compagnie: string
  Location: string
  URL_Photo: string
  URL_Couverture: string
  Liens_Sociaux_JSON: string
  Lead_Capture_Actif: string
  Mode_Confidentiel?: string
  Services_JSON: string
  Paiements_JSON?: string
  // "OUI" : prise de rendez-vous ouverte (admin) et horaires renseignes
  Rdv_Actif?: string
  Couleur_Theme: string
  Cacher_Marque: string
  error?: string
}

const socialIcons: Record<string, React.ElementType> = {
  linkedin: Linkedin,
  twitter: Twitter,
  instagram: Instagram,
  facebook: Facebook,
  github: Github,
  youtube: Youtube,
  tiktok: TikTokIcon,
  snapchat: Ghost,
  telegram: Send,
  threads: AtSign,
  pinterest: Pin,
  whatsapp: MessageCircle,
  phone: Phone,
  email: Mail,
  website: Globe,
  default: Link2,
}

function getSocialIcon(type: string) {
  return socialIcons[type.toLowerCase()] || socialIcons.default
}

// Nom affiche quand le lien n'a pas de libelle perso : « Instagram » plutot que « instagram ».
const socialNames: Record<string, string> = {
  linkedin: "LinkedIn",
  twitter: "X",
  instagram: "Instagram",
  facebook: "Facebook",
  github: "GitHub",
  youtube: "YouTube",
  tiktok: "TikTok",
  snapchat: "Snapchat",
  telegram: "Telegram",
  threads: "Threads",
  pinterest: "Pinterest",
  whatsapp: "WhatsApp",
  phone: "Téléphone",
  email: "Email",
  website: "Site web",
}

function getSocialName(type: string) {
  return socialNames[type.toLowerCase()] || type
}

// Le profil arrive deja rempli depuis le serveur (app/p/[username]/page.tsx),
// donc la carte s'affiche des le premier rendu, sans attendre le JS. Le
// chargement cote navigateur ne sert que de secours si le serveur a echoue.
export function PublicProfileView({
  username,
  initialProfile,
}: {
  username: string
  initialProfile: ProfileData | null
}) {
  const [profile, setProfile] = useState<ProfileData | null>(initialProfile)
  const [loading, setLoading] = useState(!initialProfile)
  const [error, setError] = useState("")
  const [copied, setCopied] = useState<string | null>(null)
  const [showLeadForm, setShowLeadForm] = useState(false)
  const leadFormRef = useRef<HTMLDivElement>(null)
  const [leadForm, setLeadForm] = useState({ name: "", contact: "", message: "", rating: 0 })
  const [leadChannel, setLeadChannel] = useState<LeadChannel>("whatsapp")
  const [leadPrefix, setLeadPrefix] = useState("221")
  // Profil introuvable mais adresse libre : on propose de l'activer.
  const [claimable, setClaimable] = useState(false)
  // Carte vierge (adresse imprimee) : formulaire d'activation direct.
  const [blankCard, setBlankCard] = useState(false)
  const [leadSubmitting, setLeadSubmitting] = useState(false)
  const [leadSuccess, setLeadSuccess] = useState(false)
  const [leadError, setLeadError] = useState("")

  useEffect(() => {
    async function loadProfile() {
      try {
        // Track the view
        const urlParams = new URLSearchParams(window.location.search)
        const source = urlParams.get("source") || "Lien"
        api.trackView(username, source)

        if (initialProfile) return

        // Load profile data
        const data = await api.getPublicProfile(username)
        
        if (data.error) {
          setError(data.error)
          const check = await api.checkProfileAvailability(username)
          setClaimable(!!check.available)
          setBlankCard(!!check.blankCard)
        } else {
          setProfile(data)
        }
      } catch {
        setError("Profil introuvable")
      } finally {
        setLoading(false)
      }
    }

    loadProfile()
  }, [username, initialProfile])

  const copyToClipboard = async (text: string, field: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(field)
    setTimeout(() => setCopied(null), 2000)
  }

  const downloadVCard = () => {
    if (!profile) return

    const socialLinks = parseSocialLinks(profile.Liens_Sociaux_JSON)
    const website = socialLinks.find(l => l.type === "website")?.url || ""

    const vcard = `BEGIN:VCARD
VERSION:3.0
FN:${profile.Nom_Complet}
ORG:${profile.Compagnie}
TITLE:${profile.Profession}
TEL:${profile.Telephone}
EMAIL:${profile.Email}
ADR:;;${profile.Location};;;
URL:${website}
PHOTO;TYPE=JPEG:${profile.URL_Photo}
END:VCARD`

    const blob = new Blob([vcard], { type: "text/vcard" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `${profile.Nom_Complet.replace(/\s+/g, "_")}.vcf`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const formatted = formatLeadContact(leadChannel, leadForm.contact, leadPrefix)
    if ("error" in formatted) {
      setLeadError(formatted.error)
      return
    }
    setLeadSubmitting(true)
    setLeadError("")

    try {
      const result = await api.handleLeadCapture({
        profileUrl: username,
        name: leadForm.name,
        contact: formatted.contact,
        message: leadForm.message,
        rating: leadForm.rating || undefined,
      })
      if (!result.success) throw new Error(result.error)
      setLeadSuccess(true)
      setLeadForm({ name: "", contact: "", message: "", rating: 0 })
    } catch {
      setLeadError("Le message n'a pas pu etre envoye. Verifiez votre connexion et reessayez.")
    }

    setLeadSubmitting(false)
  }

  const parseSocialLinks = (json: string): SocialLink[] => {
    try {
      return JSON.parse(json || "[]")
    } catch {
      return []
    }
  }

  const accentColor = profile?.Couleur_Theme || "#007AFF"

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: `linear-gradient(135deg, ${accentColor}, #dc3545)` }}>
        <div className="w-full max-w-md p-6">
          <div className="bg-card/80 backdrop-blur-xl rounded-2xl p-8 shadow-2xl animate-pulse">
            <div className="w-28 h-28 mx-auto rounded-full bg-muted mb-4" />
            <div className="h-6 bg-muted rounded w-3/4 mx-auto mb-2" />
            <div className="h-4 bg-muted rounded w-1/2 mx-auto" />
          </div>
        </div>
      </div>
    )
  }

  if ((error || !profile) && claimable && blankCard) {
    return <BlankCardActivation slug={username} />
  }

  if ((error || !profile) && claimable) {
    const address = `${typeof window !== "undefined" ? window.location.host : "call.mahu.cards"}/p/${username}`
    const q = `profil=${encodeURIComponent(username)}`
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-sm rounded-2xl border border-border/50 bg-card/60 p-8 text-center space-y-5"
        >
          <div className="w-20 h-20 mx-auto rounded-full bg-primary/15 flex items-center justify-center">
            <KeyRound className="w-9 h-9 text-primary" />
          </div>
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-foreground">Ce profil n&apos;est pas encore active</h1>
            <p className="text-muted-foreground text-sm">
              Cette adresse est libre. Activez-la pour en faire votre carte de visite numerique.
            </p>
            <p className="font-mono text-sm text-foreground break-all bg-muted/40 rounded-lg px-3 py-2">{address}</p>
          </div>
          <div className="space-y-3">
            <Button asChild className="w-full py-5">
              <Link href={`/register?${q}&mode=code`}>
                <KeyRound className="w-4 h-4 mr-2" />
                J&apos;ai un code d&apos;activation
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full py-5">
              <Link href={`/register?${q}&mode=order`}>
                <ShoppingBag className="w-4 h-4 mr-2" />
                Commander ma carte Mahu
              </Link>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Le code d&apos;activation est livre avec votre carte ou envoye par votre revendeur.
          </p>
        </motion.div>
      </div>
    )
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="text-center">
          <div className="w-24 h-24 mx-auto mb-6 rounded-full bg-destructive/20 flex items-center justify-center">
            <span className="text-4xl">?</span>
          </div>
          <h1 className="text-2xl font-bold text-foreground mb-2">Profil introuvable</h1>
          <p className="text-muted-foreground">Ce profil n&apos;existe pas ou a ete desactive.</p>
        </div>
      </div>
    )
  }

  const confidential = profile.Mode_Confidentiel === "OUI"
  const hasPayments = (() => {
    try {
      const list = JSON.parse(profile.Paiements_JSON || "[]")
      return Array.isArray(list) && list.length > 0
    } catch {
      return false
    }
  })()
  const socialLinks = parseSocialLinks(profile.Liens_Sociaux_JSON)
  const services = (() => {
    try {
      return JSON.parse(profile.Services_JSON || "[]")
    } catch {
      return []
    }
  })()

  return (
    <div 
      className="min-h-screen flex items-center justify-center p-4 py-8"
      style={{ background: `linear-gradient(135deg, ${accentColor}, #dc3545)` }}
    >
      <motion.div initial={false} className="w-full max-w-md">
        <div className="bg-card/85 backdrop-blur-xl rounded-2xl shadow-2xl overflow-hidden">
          {/* Cover Image */}
          {profile.URL_Couverture && (
            <div 
              className="h-36 bg-cover bg-center"
              style={{ backgroundImage: `url(${optimizedImage(profile.URL_Couverture, 900)})` }}
            />
          )}

          {/* Profile Content */}
          <div className="p-6 -mt-16 relative">
            {/* Avatar */}
            <div className="flex justify-center">
              <div 
                className="w-28 h-28 rounded-full border-4 bg-cover bg-center"
                style={{ 
                  backgroundImage: `url(${profile.URL_Photo ? optimizedImage(profile.URL_Photo, 240) : "/placeholder-user.jpg"})`,
                  borderColor: accentColor
                }}
              />
            </div>

            {/* Name & Title */}
            <div className="text-center mt-4">
              <h1 className="text-2xl font-bold text-foreground">{profile.Nom_Complet}</h1>
              <p className="text-muted-foreground">
                {profile.Profession}{profile.Compagnie && ` @ ${profile.Compagnie}`}
              </p>
              {profile.Location && (
                <p className="text-sm text-muted-foreground flex items-center justify-center gap-1 mt-1">
                  <MapPin className="w-3 h-3" /> {profile.Location}
                </p>
              )}
            </div>

            {/* Contact Info - Copyable */}
            <div className="space-y-3 mt-6">
              {profile.Telephone && (
                <div className="flex items-center justify-between bg-muted/30 rounded-xl p-3">
                  <span className="text-foreground">{profile.Telephone}</span>
                  <button
                    onClick={() => copyToClipboard(profile.Telephone, "phone")}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {copied === "phone" ? <Check className="w-5 h-5 text-green-500" /> : <Copy className="w-5 h-5" />}
                  </button>
                </div>
              )}
              {profile.Email && (
                <div className="flex items-center justify-between bg-muted/30 rounded-xl p-3">
                  <span className="text-foreground text-sm">{profile.Email}</span>
                  <button
                    onClick={() => copyToClipboard(profile.Email, "email")}
                    className="text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {copied === "email" ? <Check className="w-5 h-5 text-green-500" /> : <Copy className="w-5 h-5" />}
                  </button>
                </div>
              )}
            </div>

            {/* Mode confidentiel : ni coordonnees ni reseaux (le serveur ne les
                envoie pas), seulement le formulaire ci-dessous. */}
            {confidential ? (
              <div className="mt-6 flex items-start gap-3 p-4 rounded-xl bg-muted/30 border border-border/50 text-sm">
                <Lock className="w-5 h-5 shrink-0 mt-0.5" style={{ color: accentColor }} />
                <p className="text-muted-foreground">
                  <span className="font-semibold text-foreground">Profil confidentiel.</span> Laissez votre nom et
                  vos coordonnees ci-dessous : {profile.Nom_Complet?.split(" ")[0] || "je"} vous recontactera.
                </p>
              </div>
            ) : (
            <div className="grid grid-cols-2 gap-3 mt-6">
              <Button
                onClick={downloadVCard}
                className="flex items-center justify-center gap-2 py-4"
                style={{ backgroundColor: accentColor }}
              >
                <Download className="w-5 h-5" />
                Enregistrer
              </Button>
              {profile.Telephone && (
                <Button
                  variant="outline"
                  onClick={() => window.location.href = `tel:${profile.Telephone}`}
                  className="flex items-center justify-center gap-2 py-4"
                >
                  <Phone className="w-5 h-5" />
                  Appeler
                </Button>
              )}
              {profile.Email && (
                <Button
                  variant="outline"
                  onClick={() => window.location.href = `mailto:${profile.Email}`}
                  className="flex items-center justify-center gap-2 py-4"
                >
                  <Mail className="w-5 h-5" />
                  Email
                </Button>
              )}
              {/* Carte sans compte (pas d'email, formulaire coupe) : personne ne lirait le message */}
              {(profile.Email || profile.Lead_Capture_Actif === "OUI") && (
              <Button
                variant="outline"
                onClick={() => {
                  // Le formulaire est en bas de la carte : on l'ouvre et on y descend.
                  setShowLeadForm(true)
                  setTimeout(() => leadFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80)
                }}
                className="flex items-center justify-center gap-2 py-4"
              >
                <Send className="w-5 h-5" />
                Contact
              </Button>
              )}
            </div>
            )}

            {/* Carte MAHU PAYME : moyens de paiement sur /pay/<adresse> */}
            {hasPayments && (
              <Link
                href={`/pay/${encodeURIComponent(username)}`}
                className="mt-3 flex items-center justify-center gap-2 rounded-xl py-3 font-semibold text-white transition-opacity hover:opacity-90"
                style={{ background: `linear-gradient(90deg, ${accentColor}, #1DC8F2)` }}
              >
                <Wallet className="w-5 h-5" /> Payer
              </Link>
            )}

            {profile.Rdv_Actif === "OUI" && (
              <RdvBooking
                username={username}
                accentColor={accentColor}
                prenom={profile.Nom_Complet?.split(" ")[0] || "Votre contact"}
              />
            )}

            {/* Social Links */}
            {socialLinks.length > 0 && (
              <div className="mt-6 space-y-2">
                {socialLinks.map((link, idx) => {
                  const Icon = getSocialIcon(link.type)
                  const href = linkHref(link.type, link.url)
                  const external = /^https?:/i.test(href)
                  // un numero d'appel sans libelle affiche le numero lui-meme
                  const text = link.label || (link.type === "phone" && link.url.replace(/^tel:/i, "").trim()) || getSocialName(link.type)
                  return (
                    <a
                      key={idx}
                      href={href}
                      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                      className="flex items-center gap-4 p-3 rounded-xl bg-muted/20 hover:bg-muted/40 transition-colors"
                    >
                      <Icon className="w-5 h-5" style={{ color: accentColor }} />
                      <span className="text-foreground">{text}</span>
                    </a>
                  )
                })}
              </div>
            )}

            {/* Services */}
            {services.length > 0 && (
              <div className="mt-6">
                <h3 className="text-lg font-semibold text-foreground mb-3">Services</h3>
                <div className="space-y-2">
                  {services.map((service: { title: string; description?: string }, idx: number) => (
                    <div 
                      key={idx}
                      className="p-3 rounded-xl bg-muted/20"
                      style={{ borderLeft: `3px solid ${accentColor}` }}
                    >
                      <h4 className="font-medium text-foreground">{service.title}</h4>
                      {service.description && (
                        <p className="text-sm text-muted-foreground">{service.description}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Lead Capture Form */}
            <div ref={leadFormRef} className="scroll-mt-4" />
            <AnimatePresence>
              {(showLeadForm || profile.Lead_Capture_Actif === "OUI") && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-6 overflow-hidden"
                >
                  {leadSuccess ? (
                    <div className="text-center p-6 bg-green-500/10 rounded-xl border border-green-500/20">
                      <Check className="w-12 h-12 mx-auto text-green-500 mb-2" />
                      <p className="text-foreground font-medium">Message envoye !</p>
                      <p className="text-sm text-muted-foreground">Merci pour votre interet.</p>
                    </div>
                  ) : (
                    <form onSubmit={handleLeadSubmit} className="space-y-3">
                      <h3 className="text-lg font-semibold text-foreground">Entrons en contact</h3>
                      <input
                        type="text"
                        required
                        placeholder="Votre nom"
                        value={leadForm.name}
                        onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })}
                        className="w-full p-3 rounded-xl bg-muted/30 border border-border/50 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50"
                      />
                      <div>
                        <p className="text-sm text-muted-foreground mb-1">Comment vous joindre ?</p>
                        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Comment vous joindre">
                          {LEAD_CHANNELS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              role="radio"
                              aria-checked={leadChannel === c.id}
                              onClick={() => {
                                setLeadChannel(c.id)
                                setLeadError("")
                              }}
                              className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
                                leadChannel === c.id
                                  ? "text-white border-transparent"
                                  : "border-border/60 text-muted-foreground hover:text-foreground"
                              }`}
                              style={leadChannel === c.id ? { backgroundColor: accentColor } : undefined}
                            >
                              {c.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      {leadChannel === "whatsapp" || leadChannel === "telephone" ? (
                        <div className="flex gap-2">
                          <select
                            value={leadPrefix}
                            onChange={(e) => setLeadPrefix(e.target.value)}
                            aria-label="Pays"
                            className="w-32 shrink-0 p-3 rounded-xl bg-muted/30 border border-border/50 text-foreground text-sm focus:outline-none focus:border-primary/50"
                          >
                            {PHONE_PREFIXES.map((p) => (
                              <option key={p.code} value={p.code}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="tel"
                            inputMode="tel"
                            required
                            autoComplete="tel-national"
                            placeholder={LEAD_CHANNELS.find((c) => c.id === leadChannel)?.placeholder}
                            value={leadForm.contact}
                            onChange={(e) => setLeadForm({ ...leadForm, contact: e.target.value })}
                            className="min-w-0 flex-1 p-3 rounded-xl bg-muted/30 border border-border/50 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50"
                          />
                        </div>
                      ) : (
                        <input
                          type={leadChannel === "email" ? "email" : "text"}
                          required
                          autoComplete={leadChannel === "email" ? "email" : "off"}
                          placeholder={LEAD_CHANNELS.find((c) => c.id === leadChannel)?.placeholder}
                          value={leadForm.contact}
                          onChange={(e) => setLeadForm({ ...leadForm, contact: e.target.value })}
                          className="w-full p-3 rounded-xl bg-muted/30 border border-border/50 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50"
                        />
                      )}
                      <div>
                        <p className="text-sm text-muted-foreground mb-1">Votre avis (optionnel)</p>
                        <div className="flex gap-1" role="radiogroup" aria-label="Votre avis">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              role="radio"
                              aria-checked={leadForm.rating === n}
                              aria-label={`${n} sur 5`}
                              onClick={() => setLeadForm({ ...leadForm, rating: leadForm.rating === n ? 0 : n })}
                              className="text-2xl leading-none transition-transform hover:scale-110"
                              style={{ color: n <= leadForm.rating ? "#f5b301" : "rgba(128,128,128,.4)" }}
                            >
                              ★
                            </button>
                          ))}
                        </div>
                      </div>
                      <textarea
                        placeholder="Message ou avis sur nos produits (optionnel)"
                        value={leadForm.message}
                        onChange={(e) => setLeadForm({ ...leadForm, message: e.target.value })}
                        className="w-full p-3 rounded-xl bg-muted/30 border border-border/50 text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 min-h-[80px]"
                      />
                      {leadError && <p className="text-sm text-destructive">{leadError}</p>}
                      <Button
                        type="submit"
                        disabled={leadSubmitting}
                        className="w-full py-4"
                        style={{ backgroundColor: accentColor }}
                      >
                        {leadSubmitting ? "Envoi..." : "Envoyer"}
                      </Button>
                    </form>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Mahu Branding */}
            {profile.Cacher_Marque !== "OUI" && (
              <div className="mt-8 text-center">
                <a
                  href="/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors opacity-60"
                >
                  <span>Cree avec</span>
                  <span className="font-bold">Mahu</span>
                </a>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  )
}
