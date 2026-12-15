"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Check, Copy, ExternalLink, Landmark, Loader2, Phone, QrCode, ShieldCheck, UserRound, Wallet } from "lucide-react"
import QRCode from "qrcode"
import { api } from "@/lib/api"
import { optimizedImage } from "@/lib/image"
import { PAYMENT_TYPES, dialHref, dialable, parsePayments, paymentTitle, type PaymentMethod } from "@/lib/payments"

export interface PaymeProfile {
  Nom_Complet?: string
  Compagnie?: string
  Profession?: string
  URL_Photo?: string
  Couleur_Theme?: string
  Cacher_Marque?: string
  Paiements_JSON?: string
  /** Page d'organisation creee par MAHU (pas de profil a voir). */
  Organisation?: boolean
  error?: string
}

const ease = [0.22, 1, 0.36, 1] as const
const QUICK_AMOUNTS = [1000, 2000, 5000, 10000]

// Texte lisible sur la couleur du client : blanc sur couleur foncee, encre sur claire.
function inkOn(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#14161f" : "#ffffff"
}

function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16)
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c * (1 + amount))))
  return `rgb(${f((n >> 16) & 255)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`
}

const formatAmount = (v: string) => v.replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, " ")

// Page publique de la carte MAHU PAYME (/pay/<adresse>) : tous les moyens de
// paiement de la personne ou de l'organisation, sur fond clair a sa couleur.
// Le visiteur paie directement sur le Wave, l'Orange Money ou la banque affiches.
export function PaymeView({ username, initialProfile }: { username: string; initialProfile: PaymeProfile | null }) {
  const [profile, setProfile] = useState<PaymeProfile | null>(initialProfile)
  const [loading, setLoading] = useState(!initialProfile)
  const [copied, setCopied] = useState<string | null>(null)
  const [amount, setAmount] = useState("")
  const reduce = !!useReducedMotion()

  useEffect(() => {
    const source = new URLSearchParams(window.location.search).get("source") || "PayMe"
    api.trackView(username, source).catch(() => {})
    if (initialProfile) return
    api
      .getPaymeData(username)
      .then((data) => setProfile(data.error ? null : (data as PaymeProfile)))
      .catch(() => setProfile(null))
      .finally(() => setLoading(false))
  }, [username, initialProfile])

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement("textarea")
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand("copy")
      ta.remove()
    }
    setCopied(key)
    setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800)
  }

  const accent = /^#[0-9a-f]{6}$/i.test(profile?.Couleur_Theme || "") ? profile!.Couleur_Theme! : "#5B4CF5"
  const ink = inkOn(accent)
  const methods = useMemo(() => parsePayments(profile?.Paiements_JSON), [profile?.Paiements_JSON])
  const name = profile?.Compagnie || profile?.Nom_Complet || ""
  const needsAmount = methods.some((m) => /MONTANT/i.test(m.code || ""))
  const digits = amount.replace(/\D/g, "")

  if (loading || !profile) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#F5F6FA] px-6 text-center text-[#14161f]">
        {loading ? (
          <Loader2 className="h-8 w-8 animate-spin text-black/30" />
        ) : (
          <>
            <Wallet className="mb-4 h-12 w-12 text-black/25" />
            <h1 className="text-xl font-semibold">Page de paiement introuvable</h1>
            <p className="mt-2 text-sm text-black/55">Cette carte n&apos;est pas (encore) activee.</p>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="min-h-[100dvh] bg-[#F5F6FA] text-[#14161f]">
      <Hero profile={profile} name={name} accent={accent} ink={ink} reduce={reduce} />

      <main className="relative z-10 mx-auto -mt-10 w-full max-w-md px-4 pb-12">
        {needsAmount && (
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.45, duration: 0.6, ease }}
            className="mb-4 rounded-3xl bg-white p-4 shadow-[0_12px_40px_-16px_rgba(20,22,31,0.25)]"
          >
            <label htmlFor="payme-amount" className="text-xs font-semibold uppercase tracking-[0.16em] text-black/45">
              Montant a payer
            </label>
            <div className="mt-1 flex items-baseline gap-2">
              <input
                id="payme-amount"
                inputMode="numeric"
                autoComplete="off"
                placeholder="0"
                value={formatAmount(amount)}
                onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 9))}
                className="w-full bg-transparent text-4xl font-extrabold tabular-nums outline-none placeholder:text-black/15"
              />
              <span className="text-lg font-bold text-black/40">FCFA</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {QUICK_AMOUNTS.map((v) => {
                const on = digits === String(v)
                return (
                  <motion.button
                    key={v}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => setAmount(String(v))}
                    className="rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors"
                    style={on ? { background: accent, color: ink, borderColor: accent } : { borderColor: "rgba(20,22,31,.12)" }}
                  >
                    {formatAmount(String(v))}
                  </motion.button>
                )
              })}
            </div>
            <p className="mt-2 text-[11px] text-black/45">Le montant se met tout seul dans les codes Orange Money ci-dessous.</p>
          </motion.section>
        )}

        {methods.length === 0 ? (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="rounded-3xl bg-white p-6 text-center text-sm text-black/55 shadow-sm"
          >
            Aucun moyen de paiement n&apos;a encore ete ajoute.
          </motion.p>
        ) : (
          <motion.ul
            className="space-y-4"
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.1, delayChildren: needsAmount ? 0.6 : 0.45 } } }}
          >
            {methods.map((m, i) => (
              <PaymentCard key={i} m={m} id={String(i)} amount={digits} copied={copied} onCopy={copy} reduce={reduce} />
            ))}
          </motion.ul>
        )}

        <motion.footer
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 + methods.length * 0.1, duration: 0.6, ease }}
          className="mt-8 space-y-4 text-center"
        >
          <p className="mx-auto max-w-xs text-xs leading-relaxed text-black/50">
            <ShieldCheck className="mr-1 inline h-4 w-4 align-[-3px]" style={{ color: accent }} />
            Vous payez directement {name ? <b className="font-semibold text-black/75">{name}</b> : "le titulaire"}. Verifiez le
            nom affiche par votre application avant de valider.
          </p>
          {!profile.Organisation && (
            <Link
              href={`/p/${encodeURIComponent(username)}`}
              className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2 text-sm font-medium text-black/70 shadow-sm transition hover:bg-black/5"
            >
              <UserRound className="h-4 w-4" /> Voir le profil
            </Link>
          )}
          {profile.Cacher_Marque !== "OUI" && (
            <p className="pt-1 text-[11px] tracking-[0.25em] text-black/35">
              CARTE <span className="font-bold text-black/55">MAHU PAYME</span>
            </p>
          )}
        </motion.footer>
      </main>
    </div>
  )
}

// En-tete a la couleur du client : formes qui flottent, ondes sans contact,
// photo ou initiales, nom qui apparait en fondu.
function Hero({ profile, name, accent, ink, reduce }: { profile: PaymeProfile; name: string; accent: string; ink: string; reduce: boolean }) {
  const initials = (name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase()
  const sub = profile.Compagnie && profile.Nom_Complet && profile.Compagnie !== profile.Nom_Complet ? profile.Nom_Complet : ""
  const shapes = [
    { size: 220, top: "-70px", left: "-60px", d: 14, x: [0, 30, 0], y: [0, 20, 0] },
    { size: 160, top: "30%", left: "72%", d: 17, x: [0, -25, 0], y: [0, 25, 0] },
    { size: 90, top: "62%", left: "8%", d: 12, x: [0, 18, 0], y: [0, -14, 0] },
  ]
  return (
    <header
      className="relative overflow-hidden rounded-b-[2.5rem] px-6 pb-20 pt-8 text-center"
      style={{ background: `linear-gradient(160deg, ${shade(accent, 0.18)} 0%, ${accent} 45%, ${shade(accent, -0.35)} 100%)`, color: ink }}
    >
      {shapes.map((s, i) => (
        <motion.span
          key={i}
          aria-hidden
          className="pointer-events-none absolute rounded-full"
          style={{ width: s.size, height: s.size, top: s.top, left: s.left, background: ink === "#ffffff" ? "rgba(255,255,255,.10)" : "rgba(0,0,0,.06)" }}
          animate={reduce ? undefined : { x: s.x, y: s.y }}
          transition={{ duration: s.d, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}

      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease }}
        className="relative mx-auto mb-7 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-bold tracking-[0.22em]"
        style={{ background: ink === "#ffffff" ? "rgba(255,255,255,.16)" : "rgba(0,0,0,.08)" }}
      >
        <NfcWaves color={ink} reduce={reduce} />
        MAHU PAYME
      </motion.div>

      <motion.div
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 170, damping: 15, delay: 0.1 }}
        className="relative mx-auto h-28 w-28"
      >
        {!reduce && (
          <motion.span
            aria-hidden
            className="absolute inset-0 rounded-full"
            style={{ border: `2px solid ${ink}` }}
            animate={{ scale: [1, 1.35], opacity: [0.5, 0] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: "easeOut" }}
          />
        )}
        <div className="absolute inset-0 overflow-hidden rounded-full border-4 bg-white shadow-xl" style={{ borderColor: "rgba(255,255,255,.95)" }}>
          {profile.URL_Photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={optimizedImage(profile.URL_Photo, 240)} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-3xl font-black" style={{ color: accent }}>
              {initials}
            </div>
          )}
        </div>
      </motion.div>

      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.75 }}
        transition={{ delay: 0.3, duration: 0.6 }}
        className="relative mt-5 text-xs font-semibold uppercase tracking-[0.35em]"
      >
        Payer
      </motion.p>
      <motion.h1
        initial={{ opacity: 0, y: 14, filter: "blur(8px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        transition={{ delay: 0.35, duration: 0.7, ease }}
        className="relative mx-auto mt-1 max-w-sm text-[1.75rem] font-extrabold leading-tight"
      >
        {name}
      </motion.h1>
      {sub && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 0.8 }} transition={{ delay: 0.5 }} className="relative mt-1 text-sm">
          {sub}
        </motion.p>
      )}
    </header>
  )
}

function NfcWaves({ color, reduce }: { color: string; reduce: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      {[
        "M6 9.5a4 4 0 0 1 0 5",
        "M10 7a7.5 7.5 0 0 1 0 10",
        "M14 4.5a11 11 0 0 1 0 15",
      ].map((d, i) => (
        <motion.path
          key={i}
          d={d}
          animate={reduce ? undefined : { opacity: [0.25, 1, 0.25] }}
          transition={{ duration: 1.6, repeat: Infinity, delay: i * 0.25 }}
        />
      ))}
    </svg>
  )
}

function CopyRow({
  label, value, k, copied, onCopy, big,
}: { label: string; value: string; k: string; copied: string | null; onCopy: (v: string, k: string) => void; big?: boolean }) {
  const done = copied === k
  return (
    <button
      type="button"
      onClick={() => onCopy(value, k)}
      className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#F3F4F8] px-3.5 py-2.5 text-left transition hover:bg-[#ECEDF3] active:scale-[0.99]"
    >
      <span className="min-w-0">
        <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-black/40">{label}</span>
        <span className={`block break-words font-bold tabular-nums ${big ? "text-[1.35rem]" : "text-[15px]"}`}>{value}</span>
      </span>
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
        <AnimatePresence mode="wait" initial={false}>
          {done ? (
            <motion.span key="ok" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }}>
              <Check className="h-4 w-4 text-emerald-500" />
            </motion.span>
          ) : (
            <motion.span key="cp" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
              <Copy className="h-4 w-4 text-black/50" />
            </motion.span>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {done && (
            <motion.span
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: -28 }}
              exit={{ opacity: 0 }}
              className="absolute whitespace-nowrap rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white"
            >
              Copie
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </button>
  )
}

function PaymentCard({
  m, id, amount, copied, onCopy, reduce,
}: {
  m: PaymentMethod
  id: string
  amount: string
  copied: string | null
  onCopy: (v: string, k: string) => void
  reduce: boolean
}) {
  const t = PAYMENT_TYPES[m.type]
  const [qr, setQr] = useState<string | null>(null)
  const [showQr, setShowQr] = useState(false)

  useEffect(() => {
    if (!showQr || qr || !m.lien) return
    QRCode.toDataURL(m.lien, { margin: 1, width: 360, color: { dark: "#14161f", light: "#ffffff" } }).then(setQr).catch(() => {})
  }, [showQr, qr, m.lien])

  // Le montant tape en haut remplace MONTANT dans le code a composer.
  const code = m.code ? (amount ? m.code.replace(/MONTANT/gi, amount) : m.code) : ""
  const canDial = !!code && dialable(code)
  const subtitle = [m.titre ? t.label : "", m.banque, m.titulaire].filter(Boolean).join(" · ")
  const lightBrand = inkOn(t.color) !== "#ffffff"

  return (
    <motion.li
      variants={{
        hidden: { opacity: 0, y: 30, scale: 0.96 },
        show: { opacity: 1, y: 0, scale: 1, transition: { type: "spring", stiffness: 140, damping: 18 } },
      }}
      whileHover={reduce ? undefined : { y: -3 }}
      className="relative overflow-hidden rounded-3xl bg-white p-4 shadow-[0_12px_40px_-18px_rgba(20,22,31,0.28)]"
    >
      {!reduce && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/70 to-transparent"
          initial={{ x: "0%" }}
          animate={{ x: "400%" }}
          transition={{ duration: 2.2, delay: 1.3 + Number(id) * 0.25, repeat: Infinity, repeatDelay: 7, ease: "easeInOut" }}
        />
      )}

      <div className="flex items-center gap-3">
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-sm font-black"
          style={{ background: t.color, color: t.ink, boxShadow: `0 8px 22px -8px ${t.color}` }}
        >
          {m.type === "banque" ? <Landmark className="h-5 w-5" /> : t.short}
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-[17px] font-extrabold">{paymentTitle(m)}</h2>
          {subtitle && <p className="truncate text-xs text-black/50">{subtitle}</p>}
        </div>
      </div>

      <div className="mt-3 space-y-2">
        {m.numero && <CopyRow label="Numero" value={m.numero} k={id + "n"} copied={copied} onCopy={onCopy} big />}
        {m.compte && <CopyRow label={m.type === "banque" ? "RIB / IBAN" : "Compte"} value={m.compte} k={id + "c"} copied={copied} onCopy={onCopy} />}
        {m.swift && <CopyRow label="SWIFT / BIC" value={m.swift} k={id + "s"} copied={copied} onCopy={onCopy} />}
        {code && !canDial && <CopyRow label="Code a composer" value={code} k={id + "u"} copied={copied} onCopy={onCopy} />}
      </div>

      {(m.lien || canDial) && (
        <div className="mt-3 flex gap-2">
          {m.lien && (
            <motion.a
              whileTap={{ scale: 0.97 }}
              href={m.lien}
              target="_blank"
              rel="noopener noreferrer"
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-[15px] font-extrabold shadow-sm"
              style={{ background: t.color, color: lightBrand ? "#14161f" : "#ffffff" }}
            >
              {m.type === "wave" ? "Payer avec Wave" : "Payer en ligne"} <ExternalLink className="h-4 w-4" />
            </motion.a>
          )}
          {canDial && (
            <motion.a
              whileTap={{ scale: 0.97 }}
              href={dialHref(code)}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-[15px] font-extrabold shadow-sm"
              style={m.lien ? { background: "#F3F4F8" } : { background: t.color, color: lightBrand ? "#14161f" : "#ffffff" }}
            >
              <Phone className="h-4 w-4" /> Composer {code}
            </motion.a>
          )}
          {m.lien && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => setShowQr((s) => !s)}
              aria-label="Afficher le QR code"
              className="flex w-12 items-center justify-center rounded-2xl bg-[#F3F4F8]"
            >
              <QrCode className="h-5 w-5" />
            </motion.button>
          )}
        </div>
      )}

      <AnimatePresence>
        {showQr && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease }}
            className="overflow-hidden"
          >
            <div className="mt-3 flex flex-col items-center gap-2 rounded-2xl border border-black/5 bg-white p-4">
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="QR code de paiement" className="h-48 w-48" />
              ) : (
                <Loader2 className="h-6 w-6 animate-spin text-black/30" />
              )}
              <span className="text-xs font-medium text-black/55">A scanner avec l&apos;application {t.label}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {m.note && <p className="mt-3 text-xs leading-relaxed text-black/55">{m.note}</p>}
      {code && !canDial && (
        <p className="mt-2 text-[11px] text-black/45">
          {/MONTANT/i.test(code) ? "Tapez le montant en haut de la page, " : ""}
          remplacez les mots en majuscules (code secret...) puis composez.
        </p>
      )}
    </motion.li>
  )
}
