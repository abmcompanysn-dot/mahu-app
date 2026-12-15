"use client"

// Site MAHU Robotique System (robotique.mahu.cards -> /robotique).
// La 3D (three.js + React Three Fiber) est chargee seulement dans le navigateur.
import { useEffect, useRef, useState, type ReactNode } from "react"
import dynamic from "next/dynamic"
import { motion, MotionConfig } from "framer-motion"
import {
  ArrowRight, ArrowDown, MessageCircle, Loader2, Check, Landmark, Stethoscope, UtensilsCrossed, Pill, Building2,
  Factory, Ticket, QrCode, Server, LayoutDashboard, Bot, Wrench, MapPin, Cpu, RotateCw, Plus, Minus, Play,
  Hammer, Code, Nfc, Smartphone,
} from "lucide-react"
import { api } from "@/lib/api"
import type { PaintName, ProductKey } from "./_3d/kit"
import type { ViewKey } from "./_3d/scenes"
import { PRODUCTS, LEAD_PROFILE, SUBSCRIPTION_NOTE, WHATSAPP_LABEL, waLink } from "./data"

const Loading = () => <div className="absolute inset-0 grid place-items-center text-sm font-semibold text-white/40">Chargement de la 3D…</div>
const HeroScene = dynamic(() => import("./_3d/scenes").then((m) => m.HeroScene), { ssr: false, loading: Loading })
const ViewerScene = dynamic(() => import("./_3d/scenes").then((m) => m.ViewerScene), { ssr: false, loading: Loading })

const SWATCH: Record<PaintName, string> = { blanc: "#f2f4f8", noir: "#1a1e26", bleu: "#0b2a6f" }
const PAINT_LABEL: Record<PaintName, string> = { blanc: "Blanc", noir: "Noir", bleu: "Bleu" }
const VIEW_LABEL: [ViewKey, string][] = [["face", "Face"], ["tq", "3/4"], ["cote", "Côté"], ["dos", "Dos"]]
const ACCENT = "#5b9bff"

const reduceMotion = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches
const goTo = (id: string) => (e: React.MouseEvent) => {
  e.preventDefault()
  document.getElementById(id)?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth" })
}

function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.div>
  )
}

function SectionHead({ eyebrow, title, text, center }: { eyebrow: string; title: string; text?: string; center?: boolean }) {
  return (
    <Reveal className={center ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
      <p className="text-xs font-extrabold uppercase tracking-[0.2em]" style={{ color: ACCENT }}>{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">{title}</h2>
      {text && <p className="mt-4 text-base text-white/65 sm:text-lg">{text}</p>}
    </Reveal>
  )
}

const pill = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3.5 text-sm font-bold transition-colors"
const pillOn = "bg-white text-[#05080f]"
const pillOff = "text-white/80 hover:bg-white/10"
const group = "flex gap-0.5 rounded-full border border-white/10 bg-[#0b1120]/80 p-1 backdrop-blur-md"

export function RobotiqueView({ font, fontClass }: { font: string; fontClass: string }) {
  // Visionneuse
  const [product, setProduct] = useState<ProductKey>("b21")
  const [shown, setShown] = useState<ProductKey>("b21")
  const [fading, setFading] = useState(false)
  const [paints, setPaints] = useState<Record<ProductKey, PaintName>>({ b10: "blanc", b21: "blanc", at: "blanc" })
  const [view, setView] = useState<ViewKey | null>("tq")
  const [viewNonce, setViewNonce] = useState(0)
  const [auto, setAuto] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [drive, setDrive] = useState(true)
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Hauteur des boutons poses sur la vue 3D : la machine est cadree au-dessus.
  const controls = useRef<HTMLDivElement>(null)
  const [inset, setInset] = useState(130)
  useEffect(() => {
    const el = controls.current
    if (!el) return
    const ro = new ResizeObserver(() => setInset(el.offsetHeight + 28))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // Devis
  const [machine, setMachine] = useState<ProductKey | "">("")

  useEffect(() => () => { if (fadeTimer.current) clearTimeout(fadeTimer.current) }, [])

  const pick = (k: ProductKey) => {
    if (k === product) return
    setProduct(k)
    if (fadeTimer.current) clearTimeout(fadeTimer.current)
    if (reduceMotion()) {
      setShown(k)
      setZoom(1)
      return
    }
    setFading(true)
    fadeTimer.current = setTimeout(() => {
      setShown(k)
      setZoom(1)
      setFading(false)
    }, 200)
  }
  const quote = (k: ProductKey | "") => {
    setMachine(k)
    document.getElementById("devis")?.scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth" })
  }

  const p = PRODUCTS.find((x) => x.key === product) ?? PRODUCTS[1]
  const shownP = PRODUCTS.find((x) => x.key === shown) ?? PRODUCTS[1]

  return (
    <MotionConfig reducedMotion="user">
      <main className={`${fontClass} min-h-screen overflow-x-clip bg-[#05080f] text-white antialiased`} style={{ fontFamily: font }}>
        {/* Menu */}
        <header className="fixed inset-x-0 top-0 z-50 border-b border-white/5 bg-[#05080f]/70 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5">
            <a href="#top" onClick={goTo("top")} className="flex items-center gap-2.5 text-[15px] font-extrabold tracking-tight">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#1f5cf0] shadow-[0_0_24px_rgba(31,92,240,.6)]"><Bot className="h-[18px] w-[18px]" /></span>
              <span>MAHU <span style={{ color: ACCENT }}>Robotique</span></span>
            </a>
            <nav aria-label="Sections" className="hidden items-center gap-7 text-sm font-semibold text-white/70 md:flex">
              <a href="#machines" onClick={goTo("machines")} className="hover:text-white">Machines</a>
              <a href="#systeme" onClick={goTo("systeme")} className="hover:text-white">Le système</a>
              <a href="#prototypes" onClick={goTo("prototypes")} className="hover:text-white">Prototypes</a>
              <a href="#dakar" onClick={goTo("dakar")} className="hover:text-white">À propos</a>
            </nav>
            <a href="#devis" onClick={goTo("devis")} className="rounded-full bg-white px-4 py-2 text-sm font-bold text-[#05080f] hover:bg-white/90">Demander un devis</a>
          </div>
        </header>

        {/* Accueil */}
        <section id="top" className="relative h-[100svh] max-h-[1100px] min-h-[660px] overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(75%_55%_at_50%_72%,#16305f_0%,#0a1224_52%,#05080f_100%)]" />
          <HeroScene font={font} />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-gradient-to-b from-[#05080f] via-[#05080f]/70 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#05080f] to-transparent" />
          <div className="pointer-events-none relative z-10 mx-auto max-w-4xl px-5 pt-24 text-center sm:pt-28">
            <p className="animate-in fade-in slide-in-from-bottom-2 duration-700 fill-mode-both motion-reduce:animate-none inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#9cc2ff]">
              <MapPin className="h-3.5 w-3.5" /> Fabriqué à Dakar
            </p>
            <h1 className="animate-in fade-in slide-in-from-bottom-4 delay-100 duration-700 fill-mode-both motion-reduce:animate-none mt-5 text-[40px] font-extrabold leading-[1.02] tracking-tight sm:text-7xl">
              MAHU Robotique <span className="bg-gradient-to-r from-[#8fbcff] to-[#3d7bff] bg-clip-text text-transparent">System</span>
            </h1>
            <p className="animate-in fade-in slide-in-from-bottom-4 delay-200 duration-700 fill-mode-both motion-reduce:animate-none mx-auto mt-4 max-w-2xl text-base text-white/70 sm:text-lg">
              Des bornes et des robots fabriqués au Sénégal : ticket de file d’attente, commande, paiement, et un chariot qui livre tout seul dans l’atelier.
            </p>
            <div className="animate-in fade-in slide-in-from-bottom-4 delay-300 duration-700 fill-mode-both motion-reduce:animate-none pointer-events-auto mt-7 flex flex-wrap justify-center gap-3">
              <a href="#devis" onClick={goTo("devis")} className="inline-flex items-center gap-2 rounded-full bg-[#1f5cf0] px-6 py-3.5 font-bold shadow-[0_10px_40px_-8px_rgba(31,92,240,.8)] hover:bg-[#2a68ff]">
                Demander un devis <ArrowRight className="h-4 w-4" />
              </a>
              <a href="#machines" onClick={goTo("machines")} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-3.5 font-bold backdrop-blur hover:bg-white/10">
                Voir les machines en 3D
              </a>
            </div>
          </div>
        </section>

        {/* Machines */}
        <section id="machines" className="relative scroll-mt-16 py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5">
            <SectionHead eyebrow="La gamme" title="Trois machines, un seul système" text="Faites tourner chaque machine au doigt ou à la souris. Changez sa couleur, regardez-la de face, de côté ou de dos." />
            <Reveal delay={0.05}>
              <div role="group" aria-label="Machine" className={`${group} mt-8 w-max max-w-full overflow-x-auto [scrollbar-width:none]`}>
                {PRODUCTS.map((x) => (
                  <button key={x.key} type="button" aria-pressed={product === x.key} onClick={() => pick(x.key)} className={`${pill} whitespace-nowrap px-5 ${product === x.key ? pillOn : pillOff}`}>
                    {x.tab}
                  </button>
                ))}
              </div>
            </Reveal>
            <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
              <Reveal delay={0.1} className="relative h-[64vh] max-h-[720px] min-h-[460px] overflow-hidden rounded-3xl border border-white/10 bg-[radial-gradient(70%_80%_at_50%_42%,#1c2537,#0a0f19_76%)]">
                <div className={`absolute inset-0 transition-opacity duration-200 ${fading ? "opacity-0" : "opacity-100"}`}>
                  <ViewerScene
                    font={font}
                    product={shown}
                    paints={paints}
                    view={view}
                    viewNonce={viewNonce}
                    auto={auto}
                    zoom={zoom}
                    drive={drive}
                    inset={inset}
                    label={`${shownP.name} en 3D`}
                    onInteract={() => {
                      setAuto(false)
                      setView(null)
                    }}
                  />
                </div>
                <div ref={controls} className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-wrap justify-center gap-2 px-3">
                  <div role="group" aria-label="Vue" className={`${group} pointer-events-auto`}>
                    {VIEW_LABEL.map(([k, l]) => (
                      <button key={k} type="button" aria-pressed={view === k} onClick={() => { setView(k); setViewNonce((n) => n + 1); setAuto(false) }} className={`${pill} ${view === k ? pillOn : pillOff}`}>{l}</button>
                    ))}
                  </div>
                  <div role="group" aria-label="Couleur" className={`${group} pointer-events-auto`}>
                    {(Object.keys(SWATCH) as PaintName[]).map((c) => (
                      <button key={c} type="button" aria-pressed={paints[product] === c} onClick={() => setPaints((s) => ({ ...s, [product]: c }))} className={`${pill} ${paints[product] === c ? pillOn : pillOff}`}>
                        <i className="h-3.5 w-3.5 rounded-full border border-black/30" style={{ background: SWATCH[c] }} />
                        {PAINT_LABEL[c]}
                      </button>
                    ))}
                  </div>
                  <div role="group" aria-label="Zoom et mouvement" className={`${group} pointer-events-auto`}>
                    <button type="button" aria-label="Éloigner" onClick={() => setZoom((z) => Math.min(1.7, z / 0.85))} className={`${pill} w-11 px-0 ${pillOff}`}><Minus className="h-4 w-4" /></button>
                    <button type="button" aria-label="Rapprocher" onClick={() => setZoom((z) => Math.max(0.45, z * 0.85))} className={`${pill} w-11 px-0 ${pillOff}`}><Plus className="h-4 w-4" /></button>
                    <button type="button" aria-pressed={auto} onClick={() => setAuto((a) => !a)} className={`${pill} ${auto ? pillOn : pillOff}`}><RotateCw className="h-4 w-4" /> Rotation</button>
                    {shown === "at" && (
                      <button type="button" aria-pressed={drive} onClick={() => setDrive((d) => !d)} className={`${pill} ${drive ? pillOn : pillOff}`}><Play className="h-4 w-4" /> Rouler</button>
                    )}
                  </div>
                </div>
              </Reveal>

              <Reveal delay={0.15} className="flex flex-col rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
                <p className="text-sm font-bold" style={{ color: ACCENT }}>{p.tagline}</p>
                <h3 className="mt-1.5 text-3xl font-extrabold tracking-tight">{p.name}</h3>
                <p className="mt-3 text-white/70">{p.desc}</p>
                <dl className="mt-6 grid grid-cols-2 gap-3">
                  {p.specs.map(([a, b]) => (
                    <div key={a} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                      <dt className="text-2xl font-extrabold tracking-tight">{a}</dt>
                      <dd className="mt-1 text-sm leading-snug text-white/60">{b}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-5 text-sm text-white/60"><span className="font-bold text-white/85">Pour :</span> {p.uses}</p>
                <div className="mt-6 rounded-2xl border border-[#1f5cf0]/35 bg-gradient-to-br from-[#1f5cf0]/25 to-transparent p-5">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#9cc2ff]">Prix</p>
                  <p className="mt-1 text-2xl font-extrabold">{p.price ?? "Sur devis"}</p>
                  <p className="mt-1 text-sm text-white/60">{p.priceNote} {SUBSCRIPTION_NOTE}</p>
                </div>
                <div className="flex-1" />
                <button type="button" onClick={() => quote(p.key)} className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3.5 font-bold text-[#05080f] hover:bg-white/90">
                  Demander un devis pour cette machine <ArrowRight className="h-4 w-4" />
                </button>
              </Reveal>
            </div>
          </div>
        </section>

        {/* Systeme */}
        <section id="systeme" className="scroll-mt-16 border-y border-white/5 bg-[#070c18] py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5">
            <SectionHead eyebrow="Le système" title="Toutes les machines parlent au même serveur" text="Le serveur MAHU tourne déjà pour les cartes MAHU. Les bornes et les robots s’y branchent : vous n’avez pas de serveur à louer en plus." />
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { i: <Smartphone className="h-5 w-5" />, t: "Le client choisit", d: "Il touche l’écran, montre son QR code ou pose sa carte MAHU." },
                { i: <Ticket className="h-5 w-5" />, t: "Le ticket sort", d: "Le numéro s’imprime tout de suite ; la commande ou le paiement part au serveur." },
                { i: <LayoutDashboard className="h-5 w-5" />, t: "Vous suivez en direct", d: "Le tableau de bord montre la file, les ventes et l’état de chaque borne." },
                { i: <Bot className="h-5 w-5" />, t: "Le robot livre", d: "Si besoin, une commande envoie le Robot Atelier au bon poste." },
              ].map((s, n) => (
                <Reveal key={s.t} delay={n * 0.07} className="relative rounded-3xl border border-white/10 bg-white/[0.03] p-6">
                  <span className="absolute right-5 top-4 text-5xl font-extrabold text-white/[0.06]">{n + 1}</span>
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#1f5cf0]/20 text-[#9cc2ff]">{s.i}</span>
                  <h3 className="mt-4 text-lg font-extrabold">{s.t}</h3>
                  <p className="mt-1.5 text-sm text-white/60">{s.d}</p>
                </Reveal>
              ))}
            </div>
            <Reveal delay={0.1} className="mt-6 rounded-3xl border border-white/10 bg-[radial-gradient(60%_120%_at_50%_0%,rgba(31,92,240,.18),transparent)] p-6 sm:p-8">
              <div className="grid items-center gap-4 md:grid-cols-[1fr_auto_1.1fr_auto_1fr]">
                <Node icon={<QrCode className="h-5 w-5" />} title="Bornes MAHU" text="Ticket, commande, paiement" />
                <Arrow />
                <Node strong icon={<Server className="h-5 w-5" />} title="Serveur MAHU" text="Déjà en ligne pour les cartes MAHU" />
                <Arrow />
                <div className="grid gap-3">
                  <Node icon={<LayoutDashboard className="h-5 w-5" />} title="Tableau de bord" text="File, ventes, état des machines" />
                  <Node icon={<Bot className="h-5 w-5" />} title="Robot Atelier" text="Livre au poste demandé" />
                </div>
              </div>
              <div className="mt-6 flex flex-wrap gap-2 text-sm font-semibold text-white/75">
                {[
                  [<Smartphone key="a" className="h-4 w-4" />, "Paiement mobile money"],
                  [<Nfc key="b" className="h-4 w-4" />, "Carte MAHU sans contact"],
                  [<QrCode key="c" className="h-4 w-4" />, "QR code"],
                  [<Check key="d" className="h-4 w-4" />, "Le robot s’arrête seul si la connexion coupe"],
                ].map(([i, t]) => (
                  <span key={String(t)} className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-2">{i}{t}</span>
                ))}
              </div>
            </Reveal>
          </div>
        </section>

        {/* Usages */}
        <section className="py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5">
            <SectionHead eyebrow="Pour qui" title="Partout où les gens attendent, commandent ou transportent" />
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { i: <Landmark className="h-5 w-5" />, t: "Banques et assurances", d: "Ticket par service, file plus calme, clients servis dans l’ordre.", m: "Borne 21,5\"" },
                { i: <Stethoscope className="h-5 w-5" />, t: "Cliniques et hôpitaux", d: "Accueil des patients, ticket de consultation, livraisons entre services.", m: "Bornes + Robot" },
                { i: <UtensilsCrossed className="h-5 w-5" />, t: "Restaurants", d: "Le client commande et paie à la borne, la cuisine reçoit la commande.", m: "Borne 21,5\"" },
                { i: <Pill className="h-5 w-5" />, t: "Pharmacies", d: "Un numéro pour chacun, même aux heures de pointe.", m: "Borne 10\"" },
                { i: <Building2 className="h-5 w-5" />, t: "Mairies et administrations", d: "Ticket par guichet, rendez-vous par QR code.", m: "Borne 10\" ou 21,5\"" },
                { i: <Factory className="h-5 w-5" />, t: "Usines et entrepôts", d: "Le chariot porte les pièces d’un poste à l’autre, sans pousser.", m: "Robot Atelier" },
              ].map((u, n) => (
                <Reveal key={u.t} delay={(n % 3) * 0.07} className="group rounded-3xl border border-white/10 bg-white/[0.03] p-6 transition-colors hover:border-[#1f5cf0]/50 hover:bg-[#1f5cf0]/[0.06]">
                  <div className="flex items-center justify-between">
                    <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/5 text-[#9cc2ff]">{u.i}</span>
                    <span className="rounded-full bg-white/5 px-3 py-1 text-xs font-bold text-white/60">{u.m}</span>
                  </div>
                  <h3 className="mt-4 text-lg font-extrabold">{u.t}</h3>
                  <p className="mt-1.5 text-sm text-white/60">{u.d}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Prototypes */}
        <section id="prototypes" className="scroll-mt-16 border-y border-white/5 bg-[#070c18] py-20 sm:py-28">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 lg:grid-cols-[1fr_1.2fr]">
            <div>
              <SectionHead eyebrow="Nos prototypes" title="On construit étape par étape" text="Chaque machine passe par un prototype monté à Dakar, puis par un test chez un vrai client avant d’être vendue." />
              <Reveal delay={0.1}>
                <a href="#devis" onClick={(e) => { goTo("devis")(e); setMachine("") }} className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#1f5cf0] px-6 py-3.5 font-bold hover:bg-[#2a68ff]">
                  Devenir client pilote <ArrowRight className="h-4 w-4" />
                </a>
              </Reveal>
            </div>
            <ol className="relative space-y-4 before:absolute before:bottom-6 before:left-[22px] before:top-6 before:w-px before:bg-gradient-to-b before:from-[#1f5cf0] before:to-white/10">
              {[
                { s: "En montage", on: true, t: "Borne 10 pouces", d: "Un iPad comme écran, une carte ESP32 qui pilote le lecteur QR et l’imprimante de tickets." },
                { s: "Ensuite", t: "Borne 21,5 pouces", d: "Grand écran tactile assemblé à Dakar, console pour le QR code et la carte MAHU." },
                { s: "Mois 1 à 3", t: "Premier client pilote", d: "Une borne installée chez un client à Dakar et suivie de près pendant 12 semaines." },
                { s: "Mois 3 à 5", t: "Robot Atelier", d: "Le chariot à 2 étages qui suit une bande au sol, testé dans un atelier." },
              ].map((x, n) => (
                <Reveal key={x.t} delay={n * 0.08}>
                  <li className="relative flex gap-5 rounded-3xl border border-white/10 bg-white/[0.03] p-5">
                    <span className={`relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded-full border text-sm font-extrabold ${x.on ? "border-[#1f5cf0] bg-[#1f5cf0] shadow-[0_0_24px_rgba(31,92,240,.7)]" : "border-white/15 bg-[#0b1120] text-white/70"}`}>{n + 1}</span>
                    <div>
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${x.on ? "bg-[#1f5cf0]/25 text-[#9cc2ff]" : "bg-white/5 text-white/55"}`}>{x.s}</span>
                      <h3 className="mt-1.5 text-lg font-extrabold">{x.t}</h3>
                      <p className="mt-1 text-sm text-white/60">{x.d}</p>
                    </div>
                  </li>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* Fabrique a Dakar */}
        <section id="dakar" className="scroll-mt-16 py-20 sm:py-28">
          <div className="mx-auto max-w-7xl px-5">
            <SectionHead eyebrow="À propos" title="Fabriqué à Dakar, entretenu à Dakar" text="MAHU Robotique est la branche machines de MAHU, la marque des cartes de visite NFC. On importe l’électronique ; la caisse, le montage, le logiciel, l’installation et la maintenance se font ici." />
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {[
                { i: <Hammer className="h-5 w-5" />, t: "Moins cher qu’une borne importée", d: "Une borne 21,5 pouces assemblée ici revient moins cher qu’une borne finie commandée en Chine." },
                { i: <Wrench className="h-5 w-5" />, t: "Un technicien à côté", d: "Installation et dépannage sur place, sans attendre un colis pendant des semaines." },
                { i: <Code className="h-5 w-5" />, t: "Le logiciel MAHU", d: "Cartes sans contact, paiements et tableau de bord déjà utilisés par les clients MAHU." },
              ].map((x, n) => (
                <Reveal key={x.t} delay={n * 0.07} className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#1f5cf0]/20 text-[#9cc2ff]">{x.i}</span>
                  <h3 className="mt-4 text-lg font-extrabold">{x.t}</h3>
                  <p className="mt-1.5 text-sm text-white/60">{x.d}</p>
                </Reveal>
              ))}
            </div>
            <Reveal delay={0.05} className="mt-14">
              <h3 className="text-2xl font-extrabold tracking-tight">L’équipe</h3>
            </Reveal>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Reveal className="rounded-3xl border border-[#1f5cf0]/40 bg-gradient-to-br from-[#1f5cf0]/20 to-transparent p-6 sm:col-span-2 lg:col-span-1">
                <span className="grid h-12 w-12 place-items-center rounded-full bg-[#1f5cf0] text-lg font-extrabold">BA</span>
                <h4 className="mt-4 text-lg font-extrabold">Brunel Atekossi</h4>
                <p className="text-sm font-bold text-[#9cc2ff]">Fondateur de MAHU</p>
                <p className="mt-2 text-sm text-white/65">Mécatronique à l’ENSETP (UCAD), robotique et IA. Conception, électronique et tests.</p>
              </Reveal>
              {[
                { i: <Hammer className="h-5 w-5" />, t: "Soudeur-tôlier", d: "Pieds de borne, caisses et châssis." },
                { i: <Cpu className="h-5 w-5" />, t: "Développeur MAHU", d: "Application des bornes, serveur et tableau de bord." },
                { i: <Wrench className="h-5 w-5" />, t: "Technicien", d: "Installation et maintenance chez les clients." },
              ].map((x, n) => (
                <Reveal key={x.t} delay={(n + 1) * 0.07} className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
                  <span className="grid h-12 w-12 place-items-center rounded-full bg-white/5 text-[#9cc2ff]">{x.i}</span>
                  <h4 className="mt-4 text-lg font-extrabold">{x.t}</h4>
                  <p className="mt-2 text-sm text-white/60">{x.d}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Devis */}
        <section id="devis" className="scroll-mt-16 pb-24">
          <div className="mx-auto max-w-7xl px-5">
            <Reveal className="relative overflow-hidden rounded-[2rem] border border-[#1f5cf0]/40 bg-[radial-gradient(90%_120%_at_0%_0%,#1f5cf0_0%,#0d2160_45%,#0a1224_100%)] p-6 sm:p-12">
              <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#bcd5ff]">Devis gratuit</p>
                  <h2 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">Demander un devis</h2>
                  <p className="mt-4 text-white/75">Dites-nous quelle machine vous intéresse et combien il vous en faut. On vous répond sur WhatsApp avec un prix et un délai.</p>
                  <a href={waLink("Bonjour MAHU Robotique, je voudrais des informations sur vos bornes et robots.")} target="_blank" rel="noopener noreferrer" className="mt-8 flex items-center gap-4 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur hover:bg-white/15">
                    <span className="grid h-12 w-12 place-items-center rounded-full bg-[#25D366] text-white"><MessageCircle className="h-6 w-6" /></span>
                    <span>
                      <span className="block text-sm text-white/70">Écrire sur WhatsApp</span>
                      <span className="block text-lg font-extrabold">{WHATSAPP_LABEL}</span>
                    </span>
                  </a>
                  <p className="mt-4 flex items-center gap-2 text-sm text-white/65"><MapPin className="h-4 w-4" /> Dakar, Sénégal</p>
                </div>
                <QuoteForm machine={machine} setMachine={setMachine} />
              </div>
            </Reveal>
          </div>
        </section>

        <footer className="border-t border-white/5 py-10 text-sm text-white/50">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 sm:flex-row sm:items-center sm:justify-between">
            <p>© 2026 MAHU · MAHU Robotique System · Dakar, Sénégal</p>
            <p>Prix sur devis. Images 3D de présentation : formes et dimensions à confirmer au montage.</p>
          </div>
        </footer>
      </main>
    </MotionConfig>
  )
}

function Node({ icon, title, text, strong }: { icon: ReactNode; title: string; text: string; strong?: boolean }) {
  return (
    <div className={`flex items-center gap-3 rounded-2xl border p-4 ${strong ? "border-[#1f5cf0]/60 bg-[#1f5cf0]/15 shadow-[0_0_40px_-10px_rgba(31,92,240,.7)]" : "border-white/10 bg-[#0b1120]/70"}`}>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${strong ? "bg-[#1f5cf0] text-white" : "bg-white/5 text-[#9cc2ff]"}`}>{icon}</span>
      <span>
        <span className="block font-extrabold">{title}</span>
        <span className="block text-sm text-white/60">{text}</span>
      </span>
    </div>
  )
}

function Arrow() {
  return (
    <span className="grid place-items-center text-[#5b9bff]" aria-hidden="true">
      <ArrowRight className="hidden h-5 w-5 md:block" />
      <ArrowDown className="h-5 w-5 md:hidden" />
    </span>
  )
}

function QuoteForm({ machine, setMachine }: { machine: ProductKey | ""; setMachine: (k: ProductKey | "") => void }) {
  const [name, setName] = useState("")
  const [contact, setContact] = useState("")
  const [org, setOrg] = useState("")
  const [qty, setQty] = useState("1")
  const [msg, setMsg] = useState("")
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle")
  const label = PRODUCTS.find((x) => x.key === machine)?.name ?? "machine à définir"

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !contact.trim()) return
    setState("sending")
    try {
      const message = [
        `[Devis MAHU Robotique · ${label} · Quantité ${qty || "1"}]`,
        org.trim() && `Entreprise ou ville : ${org.trim()}`,
        msg.trim(),
      ].filter(Boolean).join("\n")
      const res = await api.handleLeadCapture({ profileUrl: LEAD_PROFILE, name: name.trim(), contact: contact.trim(), message })
      setState(res && (res as { success?: boolean }).success === false ? "error" : "sent")
    } catch {
      setState("error")
    }
  }

  if (state === "sent") {
    return (
      <div className="flex flex-col items-start justify-center rounded-3xl bg-white/10 p-8">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-white text-[#1f5cf0]"><Check className="h-6 w-6" /></span>
        <p className="mt-4 text-2xl font-extrabold">Merci, c’est bien reçu.</p>
        <p className="mt-2 text-white/75">Nous vous répondons très vite sur WhatsApp.</p>
        <a href={waLink(`Bonjour MAHU Robotique, je viens de demander un devis pour : ${label}.`)} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 font-bold text-[#0b1530]">
          <MessageCircle className="h-4 w-4" /> Écrire aussi sur WhatsApp
        </a>
      </div>
    )
  }

  const input = "mt-1.5 w-full rounded-xl border border-white/20 bg-white px-4 py-3 text-[#0b1020] placeholder:text-[#8a90a2] focus:outline-none focus:ring-2 focus:ring-white"
  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-bold sm:col-span-2">Machine
        <select value={machine} onChange={(e) => setMachine(e.target.value as ProductKey | "")} className={input}>
          <option value="">Je ne sais pas encore</option>
          {PRODUCTS.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
        </select>
      </label>
      <label className="text-sm font-bold">Votre nom
        <input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={input} />
      </label>
      <label className="text-sm font-bold">WhatsApp ou téléphone
        <input required value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="tel" inputMode="tel" placeholder="77 000 00 00" className={input} />
      </label>
      <label className="text-sm font-bold">Entreprise ou ville
        <input value={org} onChange={(e) => setOrg(e.target.value)} autoComplete="organization" className={input} />
      </label>
      <label className="text-sm font-bold">Combien de machines
        <input value={qty} onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, "").slice(0, 4))} inputMode="numeric" className={input} />
      </label>
      <label className="text-sm font-bold sm:col-span-2">Votre besoin <span className="font-semibold text-white/60">(facultatif)</span>
        <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} placeholder="Ex. : ticket de file d’attente pour 3 guichets" className={`${input} resize-none`} />
      </label>
      <button type="submit" disabled={state === "sending"} className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-4 font-extrabold text-[#0b1530] hover:bg-white/90 disabled:opacity-60 sm:col-span-2">
        {state === "sending" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />} Envoyer ma demande
      </button>
      {state === "error" && <p className="text-sm font-bold text-white sm:col-span-2">L’envoi n’a pas marché. Écrivez-nous sur WhatsApp au {WHATSAPP_LABEL}.</p>}
    </form>
  )
}
